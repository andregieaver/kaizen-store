import "server-only";

import { isInternational } from "@/lib/markets";
import { sql } from "drizzle-orm";

import { db } from "@/db/client";
import { featuresForAnswers, targetFeatures, type OnboardingAnswers } from "@/lib/onboarding";
import { featureOn, normaliseFeatures } from "@/lib/store-features";
import { featureBlockers } from "@/lib/feature-words";

import { audit, type Membership } from "./auth";
import { isDemoProduct, isUntouchedDemo } from "./demo-content";
import { openToEveryone } from "./private-mode";
import { refreshTag } from "./refresh";
import { featureFacts, setFeatures, type SetFeaturesResult } from "./store-features";
import { getPaymentSettings, type SaveResult } from "./settings";
import type { Store, StoreDetails } from "./stores";
import { storeTag } from "./stores";

type Row = Record<string, unknown>;

// The wizard's steps follow the store's features (D178 step 6): `src/lib/setup-steps.ts`.
export { isSetupStep, setupStepsFor, type SetupStepId } from "@/lib/setup-steps";

/**
 * The audit action written when the owner answers the wizard's question "What will you sell?" (D178 step 6). The answers themselves are the
 * store's features; this entry is how the wizard knows the question was answered, read from the activity log rather than stored apart.
 */
export const FEATURES_CHOSEN = "store.features_chosen";

export type SetupProgress = {
  /** The owner answered "What will you sell?" (an entry of `FEATURES_CHOSEN` in the store's activity log). */
  features: boolean;
  details: boolean;
  countries: boolean;
  payments: boolean;
  /** With Appointments on, staff to book; with Stays and rentals on, a room or an item (only asked while either is on). */
  bookings: boolean;
  /** Stripe switched on, so shoppers can pay. */
  paymentsOn: boolean;
  /** Every country the store sells to has a shipping price. */
  shipping: boolean;
  products: boolean;
  /** The store is on a plan with Kaizen. */
  plan: boolean;
  /** Its free trial has ended and no plan was chosen (D420): it opens again only with a plan. */
  trialOver: boolean;
  /** Everything the store needs before it can open. */
  readyToOpen: boolean;
  /** `untouchedDemo` (D941): the products the admin labels *Demo*, known to be as the store got them (`isUntouchedDemo()`), on sale or not. */
  counts: { demoProducts: number; ownProducts: number; untouchedDemo: number; staff: number; units: number };
};

/**
 * What is done, read from the store's data rather than stored separately, so
 * the checklist stays right whichever page a change was made on.
 */
export async function getSetupProgress(store: Store): Promise<SetupProgress> {
  const [[counts], payments, [shippingRow], [planRow], [facts]] = await Promise.all([
    db().execute<Row>(sql`
      select
        count(*) filter (where ${isDemoProduct(sql`p`)} and p.status = 'active')::int as demo,
        count(*) filter (where not ${isDemoProduct(sql`p`)} and p.status <> 'archived')::int as own,
        count(*) filter (where ${isUntouchedDemo(sql`p`)} and p.status <> 'archived')::int as untouched
      from commerce.products p where p.store_id = ${store.id}::uuid
    `),
    getPaymentSettings(store),
    db().execute<Row>(sql`
      select count(*)::int as priced from commerce.shipping_rates r
      join commerce.markets m on m.store_id = r.store_id and m.code = r.market_code and m.active
      where r.store_id = ${store.id}::uuid
    `),
    db().execute<Row>(sql`
      select status in ('trialing', 'active', 'past_due') as on_plan, trial_ends_at <= now() as trial_over from commerce.store_plans
      where store_id = ${store.id}::uuid
    `),
    db().execute<Row>(sql`
      select
        exists (select 1 from commerce.audit_log a where a.store_id = ${store.id}::uuid and a.action = ${FEATURES_CHOSEN}) as chosen,
        (select count(*)::int from commerce.booking_resources r where r.store_id = ${store.id}::uuid and r.kind = 'staff' and r.active) as staff,
        (select count(*)::int from commerce.booking_resources r where r.store_id = ${store.id}::uuid and r.kind in ('unit', 'item') and r.active) as units
    `),
  ]);
  const d = store.details;
  const details = Boolean(d.legalName && d.contactEmail && d.postalAddress && d.country);
  const countries = store.keptMarkets.length > 0;
  const demoProducts = Number(counts?.demo ?? 0);
  const ownProducts = Number(counts?.own ?? 0);
  const bookings =
    (!featureOn(store, "appointments") || Number(facts?.staff ?? 0) > 0) && (!featureOn(store, "bookings") || Number(facts?.units ?? 0) > 0);
  return {
    features: Boolean(facts?.chosen),
    details,
    countries,
    bookings,
    // Test payments need no setup (D20): this is the store's real, live account.
    payments: payments.accounts.live?.cardPayments === "active",
    paymentsOn: payments.stripe.enabled,
    shipping: Number(shippingRow?.priced ?? 0) >= store.keptMarkets.length && store.keptMarkets.length > 0,
    products: ownProducts > 0 || demoProducts === 0,
    // Kaizena Flow's own store needs no plan (D466): its Billing says so.
    plan: store.house || Boolean(planRow?.on_plan),
    trialOver: Boolean(planRow?.trial_over) && !planRow?.on_plan,
    readyToOpen: details && countries,
    counts: { demoProducts, ownProducts, untouchedDemo: Number(counts?.untouched ?? 0), staff: Number(facts?.staff ?? 0), units: Number(facts?.units ?? 0) },
  };
}

export type DetailsInput = StoreDetails & { name: string };

export async function saveStoreDetails(
  { account, store }: Membership,
  input: DetailsInput,
): Promise<SaveResult> {
  await db().execute(sql`
    update commerce.stores set
      name = ${input.name},
      legal_name = ${input.legalName},
      organisation_number = ${input.organisationNumber},
      contact_email = ${input.contactEmail},
      postal_address = ${input.postalAddress},
      country = ${input.country}
    where id = ${store.id}::uuid
  `);
  await audit(account.id, store.id, "store.details_updated", {
    changed: Object.entries(input)
      .filter(([key, value]) => value !== (key === "name" ? store.name : store.details[key as keyof StoreDetails]))
      .map(([key]) => key),
  });
  refreshTag(storeTag(store.slug));
  // An invoice that waited for these details is issued by the save itself (docs/wave-1b-invoices.md 2.7), not by the next run of the job; never throws. Twenty at once, the job takes the rest. Imported here so the setup pages do not load the invoice job's modules.
  const { issueWaitingInvoices } = await import("./invoice-issue");
  await issueWaitingInvoices(store.id, 20);
  return { ok: true };
}

/**
 * Makes exactly these countries the store's active markets. Countries sold
 * to before keep their settings and prices, and come back as they were if
 * switched on again. With Several countries off (D178) the store sells in
 * one country: choosing the one it already sells in changes nothing (the
 * other countries it keeps for when the feature is on again stay as they
 * are), choosing another makes that the only one on the list.
 */
export async function setMarkets(
  { account, store }: Membership,
  codes: string[],
): Promise<SaveResult> {
  codes = [...new Set(codes)];
  if (codes.length === 0) return { ok: false, problems: ["Choose at least one country."] };
  // The international market (D926) is never a store's home: its own country is (VAT, the company, the home market).
  if (codes.every(isInternational)) return { ok: false, problems: [INTERNATIONAL_ALONE] };
  // Kaizena Flow's own store (D926 step 6) bills businesses through the platform, not shoppers through its checkout, and keeps its addresses.
  if (store.house && codes.some(isInternational)) return { ok: false, problems: [INTERNATIONAL_HOUSE] };
  if (!featureOn(store, "countries")) {
    if (codes.length > 1) return { ok: false, problems: ["Several countries is switched off under Settings, Features: choose one country, or switch it on first."] };
    if (codes[0] === store.keptMarkets[0]?.code) return { ok: true, note: "Nothing changed." };
  }

  const known = await db().execute<Row>(sql`
    select code from commerce.countries
    where code in (${sql.join(codes.map((c) => sql`${c}`), sql`, `)})
  `);
  if (known.length !== codes.length) return { ok: false, problems: ["Unknown country."] };

  await db().transaction(async (tx) => {
    await tx.execute(sql`
      insert into commerce.markets (store_id, code, currency, default_locale, locales, active)
      select ${store.id}::uuid, code, currency, default_locale, locales, true
      from commerce.countries
      where code in (${sql.join(codes.map((c) => sql`${c}`), sql`, `)})
      on conflict (store_id, code) do update set active = true
    `);
    await tx.execute(sql`
      update commerce.markets set active = false
      where store_id = ${store.id}::uuid
        and code not in (${sql.join(codes.map((c) => sql`${c}`), sql`, `)})
    `);
  });
  await audit(account.id, store.id, "store.markets_updated", { active: codes });
  return { ok: true };
}

/** Why Kaizena Flow's own store has no international market (D926 step 6). */
export const INTERNATIONAL_HOUSE = "Kaizena Flow's own store bills businesses through the platform, in every currency already: it has no international market.";

/** Why the international market cannot be a store's only one (D926). */
export const INTERNATIONAL_ALONE = "International sells beside a country: choose the country your store is in too.";

/**
 * Takes the demo products out of the store (archived, never deleted): those the wizard counts, or with `untouched` only those known to be
 * as the store got them (D941: the ones labelled *Demo*, so the Products page's step takes out what it shows and nothing the owner changed).
 */
export async function archiveDemoProducts({ account, store }: Membership, untouched = false): Promise<number> {
  const rows = await db().execute<Row>(sql`
    update commerce.products p set status = 'archived', updated_at = now()
    where p.store_id = ${store.id}::uuid and ${untouched ? isUntouchedDemo(sql`p`) : isDemoProduct(sql`p`)} and p.status <> 'archived'
    returning handle
  `);
  await audit(account.id, store.id, "products.demo_archived", { count: rows.length });
  return rows.length;
}

/** Why a store whose trial ended cannot open (D420); the setup tools say the same. */
export const TRIAL_OVER = "The free trial has ended: choose a plan on the Billing page to open the store.";

/** Why a store without its business details or a country cannot open. */
export const NOT_READY = "Add your business details and at least one country first.";

export async function completeSetup({ account, store }: Membership): Promise<SaveResult> {
  const progress = await getSetupProgress(store);
  if (!progress.readyToOpen) {
    return { ok: false, problems: [NOT_READY] };
  }
  if (progress.trialOver) return { ok: false, problems: [TRIAL_OVER] };
  await db().execute(sql`
    update commerce.stores set setup_completed_at = coalesce(setup_completed_at, now())
    where id = ${store.id}::uuid
  `);
  await audit(account.id, store.id, "store.setup_completed");
  // Opening makes the store public (D339, decision 5): it was private while it was being set up.
  await openToEveryone(account.id, store);
  refreshTag(storeTag(store.slug));
  return { ok: true };
}

/** `kind`: goods, an appointment, a stay or a rental (the wizard says when a kind's feature is off, D178). */
export type ProductRow = { handle: string; title: string; status: string; kind: string };

/** The store's products, for the wizard's product step. */
export async function listStoreProducts(store: Store): Promise<ProductRow[]> {
  const locale = store.markets[0]?.locale ?? "en";
  const rows = await db().execute<Row>(sql`
    select p.handle, p.status, p.kind, coalesce(tl.title, tf.title, p.handle) as title
    from commerce.products p
    left join commerce.product_translations tl on tl.product_id = p.id and tl.locale = ${locale}
    left join lateral (
      select title from commerce.product_translations where product_id = p.id order by locale limit 1
    ) tf on true
    where p.store_id = ${store.id}::uuid and p.status <> 'archived'
    order by p.created_at, p.handle
  `);
  return rows.map((row) => ({
    handle: String(row.handle),
    title: String(row.title),
    status: String(row.status),
    kind: String(row.kind),
  }));
}

/**
 * The owner's answer to "What will you sell?" (D178 step 6): the answers become the store's features through `setFeatures()` (owners only,
 * each feature with what it needs, nothing switched off while customers would be hit, warnings only once `confirmed`, every switch audited as
 * `store.feature`), keeping the bonus and referral programs as they are kept. The answer itself is one `store.features_chosen` entry in the
 * activity log, which is how the wizard knows it was answered (`getSetupProgress().features`); nothing else is stored, and the owner changes
 * everything later on the Features page.
 */
export async function answerFeatureQuestion(member: Membership, answers: OnboardingAnswers, options: { confirmed?: boolean } = {}): Promise<SetFeaturesResult> {
  const answered = featuresForAnswers(answers);
  if (!answered.ok) return { ok: false, problems: answered.problems };
  let target = targetFeatures(member.store.features, answered.features);
  // Ship goods (D1025) goes with the answers only when nothing stands in its way: a store made from a template keeps it while the
  // template's goods are there (the owner switches it off on the Features page once they are gone).
  if (target.includes("shop") && !target.includes("shipping") && featureOn(member.store, "shipping")) {
    if (featureBlockers("shipping", await featureFacts(member.store.id)).length > 0) target = normaliseFeatures([...target, "shipping"]);
  }
  const result = await setFeatures(member, target, { confirmed: options.confirmed, via: "setup" });
  if (!result.ok) return result;
  // The action is `FEATURES_CHOSEN`, written out so the audit scan sees it.
  await audit(member.account.id, member.store.id, "store.features_chosen", { sells: answers.sells, extras: answers.extras, features: result.features }, {
    area: "settings",
    target: { type: "store", id: member.store.id },
  });
  return result;
}

/** The store template a store was made from (D175), by its title, for the wizard's question; null for a Standard store. */
export async function starterTitleOf(store: Store): Promise<string | null> {
  const [row] = await db().execute<Row>(sql`
    select st.title from commerce.stores s join commerce.store_starters st on st.id = s.made_from_starter where s.id = ${store.id}::uuid
  `);
  return row ? String(row.title) : null;
}
