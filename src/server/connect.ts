import "server-only";

import { sql } from "drizzle-orm";
import { headers } from "next/headers";
import Stripe from "stripe";
import { z } from "zod";

import { db } from "@/db/client";
import { capabilityStates, PAYMENT_CAPABILITIES as ALL_CAPABILITIES } from "@/lib/payment-methods";
import { decryptSecret, encryptSecret, parseKey } from "@/lib/secret-box";
import { accountStatus, requirementNotes, type AccountStatus, type PaymentModeName } from "@/lib/stripe-account";

import { audit, type Account, type Membership } from "./auth";
import type { SaveResult } from "./settings";
import { createPlatformWebhooks, platformStripe, retirePlatformWebhooks, type WebhookKind } from "./stripe";
import { refreshBuyFacts, refreshBuyPlatform } from "./buy-facts";
import { log } from "./log";
import { perRequest } from "./request-memo";
import { col, typedRow } from "./typed-rows";

type Row = Record<string, unknown>;

const encryptionKey = () => parseKey(process.env.SETTINGS_ENCRYPTION_KEY);

export type StripeAccount = AccountStatus & { mode: PaymentModeName; accountId: string };

const toAccount = (row: Row): StripeAccount => ({
  mode: row.mode as PaymentModeName,
  accountId: String(row.account_id),
  cardPayments: String(row.card_payments),
  requirementsDue: Boolean(row.requirements_due),
});

/** The store's connected Stripe accounts, by mode. */
export async function getStripeAccounts(
  storeId: string,
): Promise<Partial<Record<PaymentModeName, StripeAccount>>> {
  const rows = await db().execute<Row>(sql`
    select mode, account_id, card_payments, requirements_due from commerce.stripe_accounts
    where store_id = ${storeId}::uuid
  `);
  return Object.fromEntries(rows.map((row) => [row.mode, toAccount(row)]));
}

/** The store a connected account belongs to: its own, or one of its hosts' (D71, with the host). */
export async function storeForAccount(
  mode: PaymentModeName,
  accountId: string,
): Promise<{ storeId: string; slug: string; hostId: string | null } | null> {
  const [row] = await db().execute<Row>(sql`
    select a.store_id, s.slug, a.host_id from commerce.connected_accounts a
    join commerce.stores s on s.id = a.store_id
    where a.mode = ${mode} and a.account_id = ${accountId}
  `);
  return row ? { storeId: String(row.store_id), slug: String(row.slug), hostId: row.host_id ? String(row.host_id) : null } : null;
}

export const INCLUDE: Stripe.V2.Core.AccountRetrieveParams.Include[] = ["configuration.merchant", "requirements"];

export function stripeProblem(error: unknown): string {
  return error instanceof Stripe.errors.StripeError ? error.message : "Stripe could not be reached.";
}

/**
 * Creates the store's own Stripe account for a mode, the way Stripe advises
 * for Shopify-like platforms: the store has the full Stripe Dashboard, pays
 * Stripe's fees itself, and Stripe carries negative balances. Payments are
 * direct charges on it (the store is the seller). Does nothing if the store
 * already has one.
 */
export async function createStripeAccount(
  { account, store }: Pick<Membership, "account" | "store">,
  mode: PaymentModeName,
  storeUrl: string,
): Promise<SaveResult> {
  // Test accounts are set up by Kaizen with Stripe's test values (D20).
  if (mode === "test") {
    const test = await ensureTestAccount(store.id, account.id, await requestIp());
    return test.ok ? { ok: true } : { ok: false, problems: [test.problem] };
  }
  const stripe = platformStripe(mode);
  if (!stripe) return { ok: false, problems: [`Payments in ${mode} mode are not available yet.`] };
  if ((await getStripeAccounts(store.id))[mode]) return { ok: true };

  const d = store.details;
  const currency = store.markets[0]?.currency.toLowerCase();
  let created: Stripe.V2.Core.Account;
  try {
    created = await stripe.v2.core.accounts.create(
      {
        display_name: store.name,
        contact_email: d.contactEmail ?? account.email,
        dashboard: "full",
        ...(d.country && {
          identity: {
            country: d.country.toLowerCase(),
            ...(d.legalName && { business_details: { registered_name: d.legalName } }),
          },
        }),
        configuration: {
          // Customer: so Kaizen can bill the store for its plan later.
          customer: {},
          merchant: { capabilities: requestedCapabilities() },
        },
        defaults: {
          ...(currency && { currency }),
          responsibilities: { fees_collector: "stripe", losses_collector: "stripe" },
          // Stripe only accepts a public address (not localhost).
          ...(storeUrl.startsWith("https://") && { profile: { business_url: storeUrl } }),
        },
        metadata: { store_id: store.id, store_slug: store.slug },
        include: INCLUDE,
      },
      // Two clicks, or a retry, within the same minute must not create two accounts (a press after a saved account asks Stripe nothing,
      // above). The minute is in the key because Stripe keeps its answer to a key, a refusal too: with the store alone in it, a press
      // after Kaizena Flow's own account was activated got back the "must be activated" Stripe kept from a press before.
      { idempotencyKey: `kaizen-account-${store.id}-${mode}-${Math.floor(Date.now() / 60_000)}` },
    );
  } catch (error) {
    return { ok: false, problems: [stripeProblem(error)] };
  }

  const status = accountStatus(created);
  const inserted = await typedRow(
    z.object({ account_id: col.text }),
    sql`
      insert into commerce.stripe_accounts
        (store_id, mode, account_id, card_payments, requirements_due, payment_methods_requested, created_by)
      values (${store.id}::uuid, ${mode}, ${created.id}, ${status.cardPayments}, ${status.requirementsDue},
              ${BASE_LIST}::text[], ${account.id}::uuid)
      on conflict do nothing
      returning account_id
    `,
  );
  // Two presses at once: Stripe answered both with one account (the idempotency key), and the other press recorded it. No conflict
  // target: two inserts racing can meet on the account's own key (mode, account_id) before the store's, which would throw.
  if (!inserted) return { ok: true };
  refreshBuyFacts(store.id);
  await audit(account.id, store.id, "payments.stripe_account_created", { mode, accountId: created.id });
  return { ok: true };
}

/** Where the person making this request is, as the host reports it. */
export async function requestIp(): Promise<string> {
  try {
    return (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
  } catch {
    return "127.0.0.1"; // Not in a request (scripts, tests).
  }
}

/**
 * The payment methods an account is made with (D23): cards (with Apple Pay and
 * Google Pay), Klarna, Link and MobilePay. A host's account (D71) keeps these.
 * Swish and Vipps follow once Stripe opens them to Kaizen.
 */
export const BASE_CAPABILITIES = ["card_payments", "klarna_payments", "link_payments", "mobilepay_payments"] as const;

/**
 * Every capability asked for on a store's account (D291, `PAYMENT_METHODS`): the base ones and the European bank methods, requested after the
 * account is made, one at a time when Stripe refuses them together, so a method Stripe does not offer a store never stops its account.
 */
export const PAYMENT_CAPABILITIES = ALL_CAPABILITIES;

/** The same, as Postgres array literals for queries: what a new account was made with, and everything a store's account is asked for. */
const BASE_LIST = `{${BASE_CAPABILITIES.join(",")}}`;
const CAPABILITY_LIST = `{${PAYMENT_CAPABILITIES.join(",")}}`;

const requestedCapabilities = () =>
  Object.fromEntries(BASE_CAPABILITIES.map((capability) => [capability, { requested: true }])) as Record<
    (typeof BASE_CAPABILITIES)[number],
    { requested: true }
  >;

/**
 * Stripe's test values that pass verification at once (docs.stripe.com/connect/testing):
 * a matching date of birth and address, a verified website, a Norwegian test
 * bank account whose payouts succeed.
 */
const TEST_IDENTITY = {
  dateOfBirth: { day: 1, month: 1, year: 1901 },
  address: { line1: "address_full_match", city: "Oslo", postal_code: "0150", country: "no" },
  website: "https://accessible.stripe.com",
  iban: "NO9386011117947",
  /** A business ID that matches at once; MobilePay asks for a Norwegian org number. */
  orgnr: "222222222",
} as const;

const testBusinessDetails = { id_numbers: [{ type: "no_orgnr" as const, value: TEST_IDENTITY.orgnr }] };

/**
 * A connected account Kaizen fills in with Stripe's test values (D20), with
 * a test bank account: for a store's test mode, or a host's (D71).
 */
export async function makeTestAccount(
  stripe: Stripe,
  input: {
    displayName: string;
    email: string;
    currency: string;
    description: string;
    metadata: Record<string, string>;
    idempotencyKey: string;
    minute: number;
    ip: string;
  },
): Promise<Stripe.V2.Core.Account> {
  const created = await stripe.v2.core.accounts.create(
    {
      display_name: input.displayName,
      contact_email: input.email,
      // Kaizen collects the (test) details, so there is no Stripe login.
      dashboard: "none",
      identity: {
        country: "no",
        entity_type: "individual",
        business_details: testBusinessDetails,
        individual: {
          given_name: "Kaizena Flow",
          surname: "Test",
          email: input.email,
          phone: "+4722222222",
          date_of_birth: TEST_IDENTITY.dateOfBirth,
          address: TEST_IDENTITY.address,
        },
        attestations: {
          terms_of_service: {
            account: { date: new Date(input.minute).toISOString(), ip: input.ip, user_agent: "Kaizena Flow test setup" },
          },
        },
      },
      configuration: {
        customer: {},
        merchant: { mcc: "5999", capabilities: requestedCapabilities() },
      },
      defaults: {
        currency: input.currency.toLowerCase(),
        responsibilities: { fees_collector: "application", losses_collector: "application" },
        profile: { business_url: TEST_IDENTITY.website, product_description: input.description },
      },
      metadata: input.metadata,
      include: INCLUDE,
    },
    { idempotencyKey: input.idempotencyKey },
  );
  await stripe.accounts.createExternalAccount(
    created.id,
    {
      external_account: {
        object: "bank_account",
        country: "NO",
        currency: "nok",
        account_number: TEST_IDENTITY.iban,
      },
    },
    { idempotencyKey: `kaizen-test-bank-${created.id}` },
  );
  return created;
}

/**
 * What this server instance already found settled (bloat review step 2.32): stores whose test account is active, and stores whose
 * payment methods were all asked for and shown. The store admin's layout asks `needsTestAccountCheck()` and `needsMethodsCheck()` before
 * it queues the two set-ups after a render, so a settled store costs no statement after the response. A store is added only on those
 * answers, so what Stripe refused is tried again; a new deploy starts with empty sets, so a payment method added to the platform is
 * still asked for at the first admin visit after it (D23). Checkout's own calls of the two functions do not read the sets.
 */
const testAccountActive = new Set<string>();
const methodsSettled = new Set<string>();

/** Whether the admin should still queue `ensureTestAccount()` for the store on this instance. */
export const needsTestAccountCheck = (storeId: string): boolean => !testAccountActive.has(storeId);

/** Whether the admin should still queue `ensureStorePaymentMethods()` for the store on this instance. */
export const needsMethodsCheck = (storeId: string): boolean => !methodsSettled.has(storeId);

/** Look at one store again (an account webhook saved a status that is not active), or every store (tests). */
export function forgetPaymentChecks(storeId?: string): void {
  if (storeId) {
    testAccountActive.delete(storeId);
    methodsSettled.delete(storeId);
  } else {
    testAccountActive.clear();
    methodsSettled.clear();
  }
}

/**
 * The store's test Stripe account, set up by Kaizen with no questions to the
 * owner (decision D20): Kaizen fills in Stripe's test values and accepts the
 * service agreement, so test purchases land in the store's own test account
 * straight away. Stripe's real checks come only with the live account.
 * An older test account that waits for the owner's details is replaced.
 *
 * `ip` is where the owner is (the service agreement needs one); without it
 * (checkout) an account Kaizen made is only brought up to date, not created.
 */
export async function ensureTestAccount(
  storeId: string,
  actorId: string | null = null,
  ip: string | null = null,
): Promise<{ ok: true; accountId: string; ready: boolean } | { ok: false; problem: string }> {
  const stripe = platformStripe("test");
  if (!stripe) return { ok: false, problem: "Test payments are not available yet." };

  const [saved] = await db().execute<Row>(sql`
    select account_id, card_payments, managed_by_kaizen from commerce.stripe_accounts
    where store_id = ${storeId}::uuid and mode = 'test'
  `);
  if (saved?.card_payments === "active") {
    testAccountActive.add(storeId);
    return { ok: true, accountId: String(saved.account_id), ready: true };
  }
  if (saved?.managed_by_kaizen) {
    // Ours: Stripe checks the test details within a minute or two.
    try {
      const existing = await stripe.v2.core.accounts.retrieve(String(saved.account_id), { include: INCLUDE });
      const status = await saveStatus(storeId, "test", existing);
      if (status.cardPayments === "active") testAccountActive.add(storeId);
      return { ok: true, accountId: existing.id, ready: status.cardPayments === "active" };
    } catch (error) {
      return { ok: false, problem: stripeProblem(error) };
    }
  }
  if (!ip) return { ok: false, problem: "The store's test account is not set up yet." };

  const [store] = await db().execute<Row>(sql`
    select s.id, s.slug, s.name, s.country, coalesce(s.contact_email, (
      select a.email from commerce.store_members m join commerce.accounts a on a.id = m.account_id
      where m.store_id = s.id and m.role = 'owner' and m.disabled_at is null order by m.created_at limit 1
    )) as email,
    (select m.currency from commerce.markets m where m.store_id = s.id and m.active
      order by (m.code = s.country) desc nulls last, m.created_at limit 1) as currency
    from commerce.stores s where s.id = ${storeId}::uuid
  `);
  if (!store) return { ok: false, problem: "Unknown store." };
  if (!store.currency) return { ok: false, problem: "The store sells to no country yet, so its test account has no currency." };
  const email = store.email ? String(store.email) : "test@kaizenaflow.com";
  // Admin pages opened together ask at the same time: the same minute and
  // place give the same request, which Stripe answers with one account.
  const minute = Math.floor(Date.now() / 60_000) * 60_000;

  let created: Stripe.V2.Core.Account;
  try {
    created = await makeTestAccount(stripe, {
      displayName: `${String(store.name)} (test)`,
      email,
      currency: String(store.currency),
      description: `Test store for ${String(store.name)} on Kaizena Flow`,
      metadata: { store_id: storeId, store_slug: String(store.slug), kaizen_test_account: "true" },
      idempotencyKey: `kaizen-test-account-${storeId}-${minute}-${ip}`,
      minute,
      ip,
    });
  } catch (error) {
    return { ok: false, problem: stripeProblem(error) };
  }

  const fresh = await stripe.v2.core.accounts.retrieve(created.id, { include: INCLUDE }).catch(() => created);
  const status = accountStatus(fresh);
  await db().execute(sql`
    insert into commerce.stripe_accounts
      (store_id, mode, account_id, card_payments, requirements_due, requirements, managed_by_kaizen,
       payment_methods_requested, created_by)
    values (${storeId}::uuid, 'test', ${created.id}, ${status.cardPayments}, ${status.requirementsDue},
            ${JSON.stringify(requirementNotes(fresh))}::jsonb, true,
            ${BASE_LIST}::text[], ${actorId}::uuid)
    on conflict (store_id, mode) do update set
      account_id = excluded.account_id, card_payments = excluded.card_payments,
      requirements_due = excluded.requirements_due, requirements = excluded.requirements,
      managed_by_kaizen = true, payment_methods_requested = excluded.payment_methods_requested,
      -- A new account has no domains registered and no display settings changed yet.
      payment_domains = '{}', payment_methods_shown = false, updated_at = now()
  `);
  refreshBuyFacts(storeId);
  const replaced = saved && saved.account_id !== created.id ? String(saved.account_id) : null;
  await audit(actorId, storeId, "payments.test_account_created", { accountId: created.id, replaced });
  return { ok: true, accountId: created.id, ready: status.cardPayments === "active" };
}

async function saveStatus(storeId: string, mode: PaymentModeName, account: Stripe.V2.Core.Account) {
  const status = accountStatus(account);
  // The buy facts read card_payments (the account) and Klarna's status; webhooks and every admin visit of a test store land here, so
  // the cache is refreshed only when one of the two changed.
  const before = await typedRow(
    z.object({ card_payments: col.textOrNull, klarna: col.textOrNull }),
    sql`select card_payments, method_states -> 'klarna_payments' ->> 'status' as klarna from commerce.stripe_accounts
        where store_id = ${storeId}::uuid and mode = ${mode} and account_id = ${account.id}`,
  );
  await db().execute(sql`
    update commerce.stripe_accounts
       set card_payments = ${status.cardPayments}, requirements_due = ${status.requirementsDue},
           requirements = ${JSON.stringify(requirementNotes(account))}::jsonb,
           method_states = ${JSON.stringify(capabilityStates(account.configuration?.merchant?.capabilities as Record<string, never> | undefined))}::jsonb,
           updated_at = now()
     where store_id = ${storeId}::uuid and mode = ${mode} and account_id = ${account.id}
  `);
  const states = capabilityStates(account.configuration?.merchant?.capabilities as Record<string, never> | undefined) as Record<string, { status?: string } | undefined>;
  if (!before || before.card_payments !== status.cardPayments || (before.klarna ?? null) !== (states?.klarna_payments?.status ?? null)) refreshBuyFacts(storeId);
  return status;
}

/**
 * Reads the account's state from Stripe and saves it. Null if the store has
 * no account in that mode or Stripe could not be asked.
 */
export async function refreshStripeAccount(
  storeId: string,
  mode: PaymentModeName,
): Promise<StripeAccount | null> {
  const stripe = platformStripe(mode);
  const saved = (await getStripeAccounts(storeId))[mode];
  if (!stripe || !saved) return null;
  let status: AccountStatus;
  try {
    status = await saveStatus(storeId, mode, await stripe.v2.core.accounts.retrieve(saved.accountId, { include: INCLUDE }));
  } catch (error) {
    // Null also means "no account": a Stripe that could not be asked is said apart from that.
    log("warn", "connect.account_refresh_failed", { storeId, mode }, error);
    return null;
  }
  return { ...saved, ...status };
}

/**
 * A short-lived secret for Stripe's embedded components (onboarding, account
 * details, notices) for the store's account. Owners only: it opens the
 * account's business and bank details.
 */
export async function createAccountSession(
  storeId: string,
  mode: PaymentModeName,
): Promise<{ ok: true; clientSecret: string } | { ok: false; problem: string }> {
  const stripe = platformStripe(mode);
  const saved = (await getStripeAccounts(storeId))[mode];
  if (!stripe || !saved) return { ok: false, problem: "Set up your Stripe account first." };
  try {
    const session = await stripe.accountSessions.create({
      account: saved.accountId,
      components: {
        account_onboarding: { enabled: true },
        account_management: { enabled: true },
        notification_banner: { enabled: true },
      },
    });
    return { ok: true, clientSecret: session.client_secret };
  } catch (error) {
    return { ok: false, problem: stripeProblem(error) };
  }
}

// ---------------------------------------------------------------------------
// Platform: webhooks and fee
// ---------------------------------------------------------------------------

export type PlatformWebhook = { mode: PaymentModeName; kind: WebhookKind; url: string; updatedAt: string };

export async function listPlatformWebhooks(): Promise<PlatformWebhook[]> {
  const rows = await db().execute<Row>(sql`
    select mode, kind, url, updated_at from commerce.platform_webhooks where provider = 'stripe'
    order by mode, kind
  `);
  return rows.map((row) => ({
    mode: row.mode as PaymentModeName,
    kind: row.kind as WebhookKind,
    url: String(row.url),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
  }));
}

/** The signing secret for one of Kaizen's Connect webhooks, or null. */
export async function getPlatformWebhookSecret(mode: PaymentModeName, kind: WebhookKind): Promise<string | null> {
  const key = encryptionKey();
  if (!key) return null;
  const [row] = await db().execute<Row>(sql`
    select secret_ciphertext from commerce.platform_webhooks
    where provider = 'stripe' and mode = ${mode} and kind = ${kind}
  `);
  return row ? decryptSecret(String(row.secret_ciphertext), key) : null;
}

/**
 * Creates Kaizena Flow's webhooks in its Stripe account and saves their secrets, then retires the earlier ones (D815): new first, so a
 * Stripe failure part way leaves the webhooks that already work, and the old endpoints go only once every new secret is saved.
 */
export async function connectPlatformWebhooks(
  account: Account,
  mode: PaymentModeName,
  origin: string,
): Promise<SaveResult> {
  const key = encryptionKey();
  if (!key) return { ok: false, problems: ["SETTINGS_ENCRYPTION_KEY is not set on the server."] };
  const created = await createPlatformWebhooks(mode, origin);
  if (!created.ok) return { ok: false, problems: [created.problem] };
  for (const hook of created.webhooks) {
    await db().execute(sql`
      insert into commerce.platform_webhooks (provider, mode, kind, endpoint_id, url, secret_ciphertext, updated_by)
      values ('stripe', ${mode}, ${hook.kind}, ${hook.endpointId}, ${hook.url},
              ${encryptSecret(hook.secret, key)}, ${account.id}::uuid)
      on conflict (provider, mode, kind) do update set
        endpoint_id = excluded.endpoint_id, url = excluded.url,
        secret_ciphertext = excluded.secret_ciphertext,
        updated_at = now(), updated_by = excluded.updated_by
    `);
  }
  const left = await retirePlatformWebhooks(mode, created.earlier);
  if (left > 0) log("warn", "stripe.webhooks_left", { mode, left });
  await audit(account.id, null, "platform.stripe_webhooks_connected", { mode, origin });
  return { ok: true };
}

/** Kaizen's fee on each sale, in basis points. */
export async function getSaleFeeBps(): Promise<number> {
  const [row] = await db().execute<Row>(sql`select sale_fee_bps from commerce.platform_settings`);
  return Number(row?.sale_fee_bps ?? 0);
}

export async function setSaleFeeBps(account: Account, bps: number): Promise<SaveResult> {
  if (!Number.isInteger(bps) || bps < 0 || bps > 2000) {
    return { ok: false, problems: ["The fee must be between 0 and 20 %."] };
  }
  await db().execute(sql`
    update commerce.platform_settings set sale_fee_bps = ${bps}, updated_at = now(), updated_by = ${account.id}::uuid
  `);
  await audit(account.id, null, "platform.sale_fee_updated", { bps });
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Kaizen's checkout page (decision D22)
// ---------------------------------------------------------------------------

export type CheckoutUi = "custom" | "hosted";

/** Where shoppers pay: Kaizen's own checkout page, or Stripe's page as a fallback. */
export async function getCheckoutUi(): Promise<CheckoutUi> {
  return perRequest("checkout-ui", async () => {
    const [row] = await db().execute<Row>(sql`select checkout_ui from commerce.platform_settings`);
    return row?.checkout_ui === "hosted" ? "hosted" : "custom";
  });
}

export async function setCheckoutUi(account: Account, ui: CheckoutUi): Promise<SaveResult> {
  await db().execute(sql`
    update commerce.platform_settings set checkout_ui = ${ui}, updated_at = now(), updated_by = ${account.id}::uuid
  `);
  refreshBuyPlatform();
  await audit(account.id, null, "platform.checkout_ui_updated", { ui });
  return { ok: true };
}

/**
 * Registers the site's domain on the Stripe account taking the payment
 * (the store's own, or a host's, D71), once, so Apple Pay, Google Pay, Link
 * and Klarna can show in Stripe's form on Kaizen's checkout page (Stripe
 * needs this per account for direct charges). A failure only hides those
 * methods; the checkout goes on.
 */
export async function ensurePaymentDomain(
  storeId: string,
  mode: PaymentModeName,
  accountId: string,
  domain: string,
): Promise<boolean> {
  const stripe = platformStripe(mode);
  if (!stripe || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) return false;
  const where = sql`store_id = ${storeId}::uuid and mode = ${mode} and account_id = ${accountId}`;
  const [row] = await db().execute<Row>(sql`
    select ${domain} = any(payment_domains) as done, false as host from commerce.stripe_accounts where ${where}
    union all
    select ${domain} = any(payment_domains), true from commerce.host_stripe_accounts where ${where}
  `);
  if (!row) return false;
  if (row.done) return true;
  try {
    await stripe.paymentMethodDomains.create({ domain_name: domain }, { stripeAccount: accountId });
  } catch {
    // Already registered (Stripe refuses a second time), or Stripe is away.
    const found = await stripe.paymentMethodDomains
      .list({ domain_name: domain, limit: 1 }, { stripeAccount: accountId })
      .catch(() => null);
    if (!found?.data.length) return false;
  }
  const table = row.host ? sql`commerce.host_stripe_accounts` : sql`commerce.stripe_accounts`;
  await db().execute(sql`
    update ${table} set payment_domains = array_append(payment_domains, ${domain})
    where ${where} and not ${domain} = any(payment_domains)
  `);
  return true;
}

/** Shown to shoppers on Kaizen-made test accounts; owners of live accounts choose in their own Stripe Dashboard. */
const SHOWN_METHODS = ["card", "apple_pay", "google_pay", "klarna", "link", "mobilepay"] as const;

/**
 * Asks Stripe for any of Kaizen's payment methods that the store's accounts
 * do not have yet (accounts made before a method was added), and on the
 * test accounts Kaizen made, switches them on in the account's display
 * settings (which otherwise follow the platform's defaults). Runs in the
 * background; what Stripe refuses is tried again next time.
 */
export async function ensureStorePaymentMethods(storeId: string): Promise<void> {
  const rows = await db().execute<Row>(sql`
    select mode, account_id, payment_methods_requested, managed_by_kaizen, payment_methods_shown
    from commerce.stripe_accounts
    where store_id = ${storeId}::uuid
      and (not payment_methods_requested @> ${CAPABILITY_LIST}::text[]
           or (managed_by_kaizen and not payment_methods_shown))
  `);
  // Settled on this instance (`needsMethodsCheck()`) when nothing was left to ask, or every row was handled without Stripe refusing.
  let refusedAny = false;
  for (const row of rows) {
    const mode = row.mode as PaymentModeName;
    const accountId = String(row.account_id);
    const stripe = platformStripe(mode);
    if (!stripe) {
      refusedAny = true;
      continue;
    }
    const where = sql`store_id = ${storeId}::uuid and mode = ${mode} and account_id = ${accountId}`;

    const asked = new Set(row.payment_methods_requested as string[]);
    const missing = PAYMENT_CAPABILITIES.filter((capability) => !asked.has(capability));
    if (missing.length > 0) {
      const ask = (capabilities: readonly string[]) =>
        stripe.v2.core.accounts
          .update(accountId, {
            configuration: { merchant: { capabilities: Object.fromEntries(capabilities.map((capability) => [capability, { requested: true }])) } },
          })
          .then(
            () => true,
            () => false,
          );
      // Together first; when Stripe refuses (one it does not offer this account, D291), one at a time, so the others are still asked for.
      let granted: string[] = [];
      const refused: string[] = [];
      if (await ask(missing)) granted = [...missing];
      else
        for (const capability of missing) {
          if (await ask([capability])) granted.push(capability);
          else refused.push(capability);
        }
      if (refused.length > 0) refusedAny = true;
      // Stripe took some: the ones it refused are ones it does not offer this account, kept as asked so they are not asked again every time
      // (Stripe's answer, read back below, says they are not on). It took none: Stripe may be down, and all are asked again next time.
      if (granted.length > 0) {
        await db().execute(sql`
          update commerce.stripe_accounts set payment_methods_requested = ${CAPABILITY_LIST}::text[], updated_at = now()
          where ${where}
        `);
        await audit(null, storeId, "payments.methods_requested", { mode, capabilities: granted, ...(refused.length ? { refused } : {}) });
      }
    }

    if (row.managed_by_kaizen && !row.payment_methods_shown) {
      // Test accounts made before MobilePay lack the org number it asks for.
      await stripe.v2.core.accounts
        .update(accountId, { identity: { business_details: testBusinessDetails } })
        .catch((error: unknown) => {
          refusedAny = true;
          return audit(null, storeId, "payments.test_details_refused", { mode, problem: stripeProblem(error) });
        });
      const shown = await showPaymentMethods(stripe, accountId);
      if (shown.methods.length > 0) {
        await db().execute(sql`update commerce.stripe_accounts set payment_methods_shown = true where ${where}`);
        await audit(null, storeId, "payments.methods_shown", { mode, methods: shown.methods, held: shown.held });
      } else refusedAny = true;
    }

    // Read the account back, so what Stripe still wants for the new methods is on record.
    const account = await stripe.v2.core.accounts.retrieve(accountId, { include: INCLUDE }).catch(() => null);
    if (account) await saveStatus(storeId, mode, account);
  }
  if (!refusedAny) methodsSettled.add(storeId);
}

/**
 * Turns Kaizen's payment methods on in the account's default display
 * settings. Returns those it could, and those still not shown with why
 * (e.g. blocked in the platform's defaults, or the capability not active).
 */
async function showPaymentMethods(
  stripe: Stripe,
  stripeAccount: string,
): Promise<{ methods: string[]; held: Record<string, string> }> {
  const configs = await stripe.paymentMethodConfigurations.list({ limit: 20 }, { stripeAccount }).catch(() => null);
  const config = configs?.data.find((c) => c.is_default) ?? configs?.data[0];
  if (!config) return { methods: [], held: {} };
  const on = { display_preference: { preference: "on" as const } };
  const heldBack = (updated: Stripe.PaymentMethodConfiguration) =>
    Object.fromEntries(
      SHOWN_METHODS.flatMap((method) => {
        const state = (updated as unknown as Record<string, { available?: boolean; display_preference?: { value?: string; overridable?: boolean | null } } | undefined>)[method];
        if (!state || state.available) return [];
        const shown = state.display_preference;
        return [[method, shown?.value === "on" ? "capability not active" : shown?.overridable === false ? "blocked by platform default" : "off"]];
      }),
    );
  try {
    const updated = await stripe.paymentMethodConfigurations.update(
      config.id,
      Object.fromEntries(SHOWN_METHODS.map((method) => [method, on])),
      { stripeAccount },
    );
    return { methods: [...SHOWN_METHODS], held: heldBack(updated) };
  } catch {
    // One method may not be offered to this account: turn on the others one by one.
    const shown: string[] = [];
    for (const method of SHOWN_METHODS) {
      const ok = await stripe.paymentMethodConfigurations
        .update(config.id, { [method]: on }, { stripeAccount })
        .then(
          () => true,
          () => false,
        );
      if (ok) shown.push(method);
    }
    return { methods: shown, held: {} };
  }
}
