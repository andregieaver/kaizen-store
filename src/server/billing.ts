import "server-only";

import { sql, type SQL } from "drizzle-orm";
import Stripe from "stripe";
import { z } from "zod";

import { db } from "@/db/client";
import { PLATFORM_TIME_ZONE } from "@/lib/admin-date";
import type { PlatformDiscount } from "@/lib/discounts";
import { escapeLike } from "@/lib/order-search";
import { effectiveFeeBps, isOnPlan, type PlanInterval } from "@/lib/plans";
import { STORE_SEARCH_MAX, type StoreBillingFilter, type StoreListFilter, type StoreState } from "@/lib/platform-stores";
import { storeBase, storeOrigin } from "@/lib/paths";
import type { PaymentModeName } from "@/lib/stripe-account";

import { audit, type Account } from "./auth";
import { createStripeAccount, getSaleFeeBps, getStripeAccounts } from "./connect";
import { log } from "./log";
import { campaignPromotion, findPlatformDiscount } from "./platform-discounts";
import { capturePlanCheckout, markPlanCheckoutRecovered, planRemindersOn, planRemindersOptedOut } from "./plan-reminders";
import type { SaveResult } from "./settings";
import { platformModes, platformStripe } from "./stripe";
import { getStore } from "./stores";
import { col, typedRow, typedRows } from "./typed-rows";

type Row = Record<string, unknown>;

const PLAN_ROW = z.object({
  id: col.uuid,
  name: col.text,
  description: col.text,
  sale_fee_bps: col.int,
  position: col.int,
  active: col.bool,
  stores: col.int,
});

const PLAN_PRICE_ROW = z.object({
  id: col.uuid,
  plan_id: col.uuid,
  currency: col.currency,
  interval: col.text,
  amount_minor: col.minor,
  active: col.bool,
  stores: col.int,
});

const SYNC_ROW = z.object({
  mode: col.text,
  kind: col.text,
  local_id: col.text,
  stripe_id: col.textOrNull,
  error: col.textOrNull,
});

const ID_ROW = z.object({ id: col.uuid });

const ACTIVE_PRICE_ROW = z.object({ id: col.uuid, currency: col.currency, interval: col.text, amount_minor: col.minor });

/** A store's billing (`billingQuery`): wide, read as `Row` by `toBilling()`; the id and the price described. */
const BILLING_ROW = z.looseObject({
  store_id: col.uuid,
  currency: col.currency.nullable(),
  amount_minor: col.minorOrNull,
});

const PRICE_PLAN_ROW = z.object({ id: col.uuid, plan_id: col.uuid });

/** The Stripe mode Kaizen bills stores in: live once live keys are set. */
export function billingMode(): PaymentModeName | null {
  if (platformStripe("live")) return "live";
  return platformStripe("test") ? "test" : null;
}

function stripeProblem(error: unknown): string {
  return error instanceof Stripe.errors.StripeError ? error.message : "Stripe could not be reached.";
}

// ---------------------------------------------------------------------------
// Plans
// ---------------------------------------------------------------------------

export type PlanPrice = {
  id: string;
  currency: string;
  interval: PlanInterval;
  amountMinor: number;
  active: boolean;
  /** Stores whose subscription is on this price. */
  stores: number;
};

export type SyncState = { synced: boolean; error: string | null };

export type Plan = {
  id: string;
  name: string;
  description: string;
  saleFeeBps: number;
  position: number;
  active: boolean;
  prices: PlanPrice[];
  stores: number;
  /** Whether the plan and its prices exist in Kaizen's Stripe account, per mode. */
  sync: Partial<Record<PaymentModeName, SyncState>>;
};

export async function listPlans(): Promise<Plan[]> {
  const [plans, prices, syncs] = await Promise.all([
    typedRows(PLAN_ROW, sql`
      select p.id, p.name, p.description, p.sale_fee_bps, p.position, p.active,
             (select count(*)::int from commerce.store_billing b
               where b.plan_id = p.id and b.status in ('trialing', 'active', 'past_due')) as stores
      from commerce.plans p order by p.active desc, p.position, lower(p.name)
    `),
    typedRows(PLAN_PRICE_ROW, sql`
      select pp.id, pp.plan_id, pp.currency, pp.interval, pp.amount_minor, pp.active,
             (select count(*)::int from commerce.store_billing b
               where b.price_id = pp.id and b.status in ('trialing', 'active', 'past_due')) as stores
      from commerce.plan_prices pp order by pp.currency, pp.interval, pp.created_at desc
    `),
    typedRows(SYNC_ROW, sql`
      select s.mode, s.kind, s.local_id, s.stripe_id, s.error from commerce.stripe_sync s
      where s.kind in ('product', 'price')
    `),
  ]);
  const modes = platformModes();
  return plans.map((plan) => {
    const id = String(plan.id);
    const planPrices = prices.filter((price) => price.plan_id === plan.id);
    const sync: Plan["sync"] = {};
    for (const mode of modes) {
      const rows = syncs.filter(
        (row) =>
          row.mode === mode &&
          ((row.kind === "product" && row.local_id === id) ||
            (row.kind === "price" && planPrices.some((price) => price.id === row.local_id && price.active))),
      );
      const needed = 1 + planPrices.filter((price) => price.active).length;
      const error = rows.find((row) => row.error)?.error;
      sync[mode] = {
        synced: rows.filter((row) => row.stripe_id).length >= needed && !error,
        error: error ? String(error) : null,
      };
    }
    return {
      id,
      name: String(plan.name),
      description: String(plan.description),
      saleFeeBps: Number(plan.sale_fee_bps),
      position: Number(plan.position),
      active: Boolean(plan.active),
      stores: Number(plan.stores),
      sync,
      prices: planPrices.map((price) => ({
        id: String(price.id),
        currency: String(price.currency),
        interval: price.interval as PlanInterval,
        amountMinor: Number(price.amount_minor),
        active: Boolean(price.active),
        stores: Number(price.stores),
      })),
    };
  });
}

export type PlanInput = {
  name: string;
  description: string;
  saleFeeBps: number;
  position: number;
  active: boolean;
  /** The prices the plan should offer; any other active price is switched off. */
  prices: { currency: string; interval: PlanInterval; amountMinor: number }[];
};

/**
 * Creates or updates a plan and its prices, then copies it to Stripe. A
 * changed amount becomes a new price (Stripe prices cannot change); stores on
 * the old one keep it until moved.
 */
export async function savePlan(
  actor: Account,
  planId: string | null,
  input: PlanInput,
): Promise<SaveResult & { planId?: string }> {
  const id = await db().transaction(async (tx) => {
    let id = planId;
    if (id) {
      await tx.execute(sql`
        update commerce.plans set name = ${input.name}, description = ${input.description},
          sale_fee_bps = ${input.saleFeeBps}, position = ${input.position}, active = ${input.active},
          updated_at = now(), updated_by = ${actor.id}::uuid
        where id = ${id}::uuid
      `);
    } else {
      const row = await typedRow(
        ID_ROW,
        sql`
        insert into commerce.plans (name, description, sale_fee_bps, position, active, updated_by)
        values (${input.name}, ${input.description}, ${input.saleFeeBps}, ${input.position}, ${input.active},
                ${actor.id}::uuid)
        returning id
      `,
        tx,
      );
      if (!row) throw new Error("The plan was not written.");
      id = row.id;
    }

    const current = await typedRows(
      ACTIVE_PRICE_ROW,
      sql`
      select id, currency, interval, amount_minor from commerce.plan_prices
      where plan_id = ${id}::uuid and active
    `,
      tx,
    );
    const wanted = new Map(input.prices.map((p) => [`${p.currency}:${p.interval}`, p]));
    for (const row of current) {
      const want = wanted.get(`${row.currency}:${row.interval}`);
      if (want && Number(row.amount_minor) === want.amountMinor) {
        wanted.delete(`${row.currency}:${row.interval}`);
      } else {
        await tx.execute(sql`update commerce.plan_prices set active = false where id = ${String(row.id)}::uuid`);
      }
    }
    for (const price of wanted.values()) {
      await tx.execute(sql`
        insert into commerce.plan_prices (plan_id, currency, interval, amount_minor)
        values (${id}::uuid, ${price.currency}, ${price.interval}, ${price.amountMinor})
      `);
    }
    return id as string;
  });

  await audit(actor.id, null, planId ? "platform.plan_updated" : "platform.plan_created", {
    planId: id,
    name: input.name,
    saleFeeBps: input.saleFeeBps,
    prices: input.prices,
    active: input.active,
  });

  const problems: string[] = [];
  for (const mode of platformModes()) {
    const result = await syncPlans(mode);
    if (!result.ok) problems.push(`Stripe (${mode}): ${result.problems.join(" ")}`);
  }
  return {
    ok: true,
    planId: id,
    note: problems.length > 0 ? `Saved, but not yet in Stripe. ${problems.join(" ")}` : undefined,
  };
}

export async function recordSync(
  mode: PaymentModeName,
  kind: "product" | "price" | "tax_rate" | "portal",
  localId: string,
  outcome: { stripeId: string } | { error: string },
) {
  const stripeId = "stripeId" in outcome ? outcome.stripeId : null;
  const error = "error" in outcome ? outcome.error : null;
  await db().execute(sql`
    insert into commerce.stripe_sync (mode, kind, local_id, stripe_id, synced_at, error)
    values (${mode}, ${kind}, ${localId}, ${stripeId}, ${stripeId ? sql`now()` : null}, ${error})
    on conflict (mode, kind, local_id) do update set
      stripe_id = coalesce(excluded.stripe_id, commerce.stripe_sync.stripe_id),
      synced_at = coalesce(excluded.synced_at, commerce.stripe_sync.synced_at),
      error = excluded.error, updated_at = now()
  `);
}

export async function syncedId(mode: PaymentModeName, kind: string, localId: string): Promise<string | null> {
  const row = await typedRow(z.object({ stripe_id: col.textOrNull }), sql`
    select stripe_id from commerce.stripe_sync where mode = ${mode} and kind = ${kind} and local_id = ${localId}
  `);
  return row?.stripe_id ? String(row.stripe_id) : null;
}

async function isArchived(mode: PaymentModeName, localId: string): Promise<boolean> {
  const row = await typedRow(z.object({ archived: col.bool }), sql`
    select archived from commerce.stripe_sync where mode = ${mode} and kind = 'price' and local_id = ${localId}
  `);
  return Boolean(row?.archived);
}

/**
 * One recurring price in Kaizena Flow's Stripe account, as a plan's (`syncPlans()`) or an extension size's (`syncExtensions()`): made once
 * while it is offered, switched off in Stripe once it is not. Prices never change in place: a new amount is a new row, so a new price.
 */
export async function syncRecurringPrice(
  stripe: Stripe,
  mode: PaymentModeName,
  productId: string,
  price: { id: string; active: boolean; currency: string; interval: PlanInterval; amountMinor: number },
  made: { name: string; metadata: Record<string, string>; idempotencyKey: string },
): Promise<void> {
  const priceId = await syncedId(mode, "price", price.id);
  if (priceId) {
    if (!price.active && !(await isArchived(mode, price.id))) {
      await stripe.prices.update(priceId, { active: false });
      await db().execute(sql`
        update commerce.stripe_sync set archived = true, updated_at = now()
        where mode = ${mode} and kind = 'price' and local_id = ${price.id}
      `);
    }
    return;
  }
  if (!price.active) return;
  const created = await stripe.prices.create(
    {
      product: productId,
      nickname: `${made.name} · ${price.currency} · ${price.interval === "month" ? "monthly" : "yearly"}`,
      currency: price.currency.toLowerCase(),
      unit_amount: price.amountMinor,
      recurring: { interval: price.interval },
      tax_behavior: "exclusive",
      metadata: made.metadata,
    },
    { idempotencyKey: made.idempotencyKey },
  );
  await recordSync(mode, "price", price.id, { stripeId: created.id });
}

/**
 * Makes Kaizen's Stripe account match its plans: a Product per plan and a
 * Price per plan price (switched off when the price is), plus the Norwegian
 * VAT rate and the customer portal settings stores use. Safe to repeat.
 */
export async function syncPlans(mode: PaymentModeName): Promise<SaveResult> {
  const stripe = platformStripe(mode);
  if (!stripe) return { ok: false, problems: [`No ${mode} key is configured.`] };
  const problems: string[] = [];

  for (const plan of await listPlans()) {
    try {
      let productId = await syncedId(mode, "product", plan.id);
      const fields = { name: plan.name, description: plan.description || undefined, active: plan.active };
      if (productId) {
        await stripe.products.update(productId, { ...fields, description: plan.description });
      } else {
        const product = await stripe.products.create(
          { ...fields, metadata: { kaizen_plan_id: plan.id } },
          { idempotencyKey: `kaizen-plan-${plan.id}-${mode}` },
        );
        productId = product.id;
      }
      await recordSync(mode, "product", plan.id, { stripeId: productId });

      for (const price of plan.prices) {
        await syncRecurringPrice(stripe, mode, productId, price, {
          name: plan.name,
          metadata: { kaizen_plan_id: plan.id, kaizen_price_id: price.id },
          idempotencyKey: `kaizen-price-${price.id}-${mode}`,
        });
      }
    } catch (error) {
      const problem = stripeProblem(error);
      await recordSync(mode, "product", plan.id, { error: problem });
      problems.push(`${plan.name}: ${problem}`);
    }
  }

  try {
    await norwegianVatRate(stripe, mode);
    await reverseChargeRate(stripe, mode);
    await portalConfiguration(stripe, mode);
  } catch (error) {
    problems.push(stripeProblem(error));
  }
  return problems.length > 0 ? { ok: false, problems } : { ok: true };
}

/** Kaizen's 25 % Norwegian VAT, added to plans for stores in Norway. */
async function norwegianVatRate(stripe: Stripe, mode: PaymentModeName): Promise<string> {
  const existing = await syncedId(mode, "tax_rate", "NO-VAT-25");
  if (existing) return existing;
  const rate = await stripe.taxRates.create(
    {
      display_name: "MVA",
      description: "Merverdiavgift (Norway)",
      percentage: 25,
      inclusive: false,
      country: "NO",
      tax_type: "vat",
    },
    { idempotencyKey: `kaizen-tax-no-25-${mode}` },
  );
  await recordSync(mode, "tax_rate", "NO-VAT-25", { stripeId: rate.id });
  return rate.id;
}

/**
 * No VAT for a business outside Norway, said on the invoice (30 November 2026, the accountant's answer): a 0 % rate whose name prints on
 * each line, so the buyer sees they account for the VAT themselves (reverse charge) and Kaizena Flow's books see why none was charged.
 */
async function reverseChargeRate(stripe: Stripe, mode: PaymentModeName): Promise<string> {
  const existing = await syncedId(mode, "tax_rate", "REVERSE-CHARGE");
  if (existing) return existing;
  const rate = await stripe.taxRates.create(
    {
      display_name: "VAT reverse charge",
      description: "No VAT charged: the business buying accounts for VAT where it is established (reverse charge)",
      percentage: 0,
      inclusive: false,
      tax_type: "vat",
    },
    { idempotencyKey: `kaizen-tax-reverse-charge-${mode}` },
  );
  await recordSync(mode, "tax_rate", "REVERSE-CHARGE", { stripeId: rate.id });
  return rate.id;
}

/** Stripe's customer portal as stores see it: their invoices and how they pay. */
export async function portalConfiguration(stripe: Stripe, mode: PaymentModeName): Promise<string> {
  const existing = await syncedId(mode, "portal", "stores");
  if (existing) return existing;
  const configuration = await stripe.billingPortal.configurations.create(
    {
      name: "Kaizena Flow stores",
      business_profile: { headline: "Your Kaizena Flow plan: invoices and payment details" },
      features: {
        invoice_history: { enabled: true },
        payment_method_update: { enabled: true },
      },
    },
    { idempotencyKey: `kaizen-portal-${mode}` },
  );
  await recordSync(mode, "portal", "stores", { stripeId: configuration.id });
  return configuration.id;
}

// ---------------------------------------------------------------------------
// Stores' subscriptions
// ---------------------------------------------------------------------------

export type StoreBilling = {
  storeId: string;
  slug: string;
  name: string;
  country: string | null;
  status: string | null;
  /** The store's time zone: its billing days are shown on the store's day, on its own billing page and in the platform's lists (D786). */
  timeZone: string;
  /** The store's own status (D171): open, suspended or closed. */
  storeStatus: "active" | "suspended" | "closed";
  /** A demo store (D1045): left out of the platform's figures; its billing is not changed. */
  demo: boolean;
  /**
   * The store's account is billed through its account (D748 step E4): the plan, price, subscription and trial here are the account's, and
   * the store's own plan actions refuse (`ACCOUNT_BILLED`).
   */
  byAccount: boolean;
  /**
   * An owner of the platform owns the store's account (D1046): it is on the largest plan, billed for nothing (no price, mode, subscription
   * or trial), with every extension, and its plan actions refuse (`COMPLIMENTARY`).
   */
  complimentary: boolean;
  planId: string | null;
  planName: string | null;
  priceId: string | null;
  price: { currency: string; interval: PlanInterval; amountMinor: number } | null;
  mode: PaymentModeName | null;
  subscriptionId: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  saleFeeBpsOverride: number | null;
  /** Kaizen's fee on the store's sales right now. */
  feeBps: number;
  ownerEmail: string | null;
  /** The owner's name, when they have given one. */
  ownerName: string | null;
  /**
   * Kaizen's discount code on the plan (D31): applied (Stripe gives it on
   * the invoices), or waiting for the plan to be chosen.
   */
  discount: (Pick<PlatformDiscount, "id" | "code" | "kind" | "percent" | "amounts" | "duration" | "durationMonths"> & {
    appliedAt: string | null;
  }) | null;
};

/** The stores' billing rows, ordered by name and id; `extra` adds columns after the owner's (the Stores page's count). */
const billingQuery = (where: SQL, extra: SQL = sql``) => sql`
  select s.id as store_id, s.slug, s.name, s.country, s.time_zone, s.status as store_status, s.demo, b.by_account,
         coalesce(b.complimentary, false) as complimentary,
         b.plan_id, p.name as plan_name, p.sale_fee_bps as plan_fee_bps, b.price_id,
         pp.currency, pp.interval, pp.amount_minor, b.mode, b.subscription_id, b.status,
         b.current_period_end, coalesce(b.cancel_at_period_end, false) as cancel_at_period_end,
         b.sale_fee_bps_override, b.discount_applied_at,
         case when d.id is null then null else jsonb_build_object(
           'id', d.id, 'code', d.code, 'kind', d.kind, 'percent', d.percent, 'amounts', d.amounts,
           'duration', d.duration, 'durationMonths', d.duration_months) end as discount,
         o.email as owner_email, o.name as owner_name${extra}
  from commerce.stores s
  left join commerce.store_plans b on b.store_id = s.id
  left join commerce.plans p on p.id = b.plan_id
  left join commerce.plan_prices pp on pp.id = b.price_id
  left join commerce.platform_discount_codes d on d.id = b.platform_discount_id
  left join lateral (
    select a.email, a.name from commerce.store_members m join commerce.accounts a on a.id = m.account_id
    where m.store_id = s.id and m.role = 'owner' and m.disabled_at is null
    order by m.created_at limit 1
  ) o on true
  where ${where}
  order by s.is_template desc, lower(s.name), s.id
`;

function toBilling(row: Row, defaultBps: number): StoreBilling {
  const override = row.sale_fee_bps_override == null ? null : Number(row.sale_fee_bps_override);
  const planFee = row.plan_fee_bps == null ? null : Number(row.plan_fee_bps);
  const status = row.status ? String(row.status) : null;
  return {
    storeId: String(row.store_id),
    slug: String(row.slug),
    name: String(row.name),
    country: row.country ? String(row.country) : null,
    timeZone: row.time_zone ? String(row.time_zone) : PLATFORM_TIME_ZONE,
    status,
    storeStatus: row.store_status === "closed" ? "closed" : row.store_status === "suspended" ? "suspended" : "active",
    demo: row.demo === true,
    byAccount: row.by_account === true,
    complimentary: row.complimentary === true,
    planId: row.plan_id ? String(row.plan_id) : null,
    planName: row.plan_name ? String(row.plan_name) : null,
    priceId: row.price_id ? String(row.price_id) : null,
    price: row.currency
      ? {
          currency: String(row.currency),
          interval: row.interval as PlanInterval,
          amountMinor: Number(row.amount_minor),
        }
      : null,
    mode: (row.mode as PaymentModeName) ?? null,
    subscriptionId: row.subscription_id ? String(row.subscription_id) : null,
    currentPeriodEnd: row.current_period_end ? new Date(String(row.current_period_end)).toISOString() : null,
    cancelAtPeriodEnd: Boolean(row.cancel_at_period_end),
    saleFeeBpsOverride: override,
    feeBps: effectiveFeeBps({ overrideBps: override, planFeeBps: planFee, status, defaultBps }),
    ownerEmail: row.owner_email ? String(row.owner_email) : null,
    ownerName: row.owner_name ? String(row.owner_name) : null,
    discount: row.discount
      ? {
          ...(row.discount as Omit<NonNullable<StoreBilling["discount"]>, "appliedAt">),
          appliedAt: row.discount_applied_at ? new Date(String(row.discount_applied_at)).toISOString() : null,
        }
      : null,
  };
}

/**
 * The stores the billing lists hold, so the list and its count cannot drift. Store templates (D175) have no plan: they are listed
 * under Store templates, not here. Nor has Kaizena Flow's own store (D466), nor a workspace (D748 E7), which is billed with its account.
 */
const billingWhere = (includeClosed: boolean) =>
  includeClosed
    ? sql`not s.starter and not s.sandbox and not s.house and not s.workspace`
    : sql`s.status <> 'closed' and not s.starter and not s.sandbox and not s.house and not s.workspace`;

/**
 * Every store's billing, as the AI manager's tool and the account's billing page read it; closed stores only with `includeClosed`. The
 * platform's Stores page reads a page of them with its filters (`storeBillingPage()`).
 */
export async function listStoreBilling({ includeClosed = false }: { includeClosed?: boolean } = {}): Promise<StoreBilling[]> {
  const [rows, defaultBps] = await Promise.all([typedRows(BILLING_ROW, billingQuery(billingWhere(includeClosed))), getSaleFeeBps()]);
  return rows.map((row) => toBilling(row, defaultBps));
}

/** The subscription filters of the Stores page (D847), read from the plan the store counts (`store_plans`, its account's or its own). */
const BILLING_FILTERS: Record<StoreBillingFilter, SQL> = {
  trialing: sql`b.status = 'trialing'`,
  // A complimentary store (D1046) is on its plan but pays nothing.
  paying: sql`b.status = 'active' and not coalesce(b.complimentary, false)`,
  overdue: sql`b.status in ('past_due', 'unpaid')`,
  cancelling: sql`b.cancel_at_period_end and b.status not in ('canceled', 'incomplete_expired')`,
  cancelled: sql`b.status = 'canceled'`,
};

const BILLING_PAGE_ROW = BILLING_ROW.extend({ total: col.int });

/**
 * A page of the platform's Stores list (code review step 2.10, D847; the shape of D834): every store the list holds, closed ones too (D171),
 * matching a search by the store's name or address, an owner's name or email, or one of its domains (those it serves, pending or active,
 * and those Kaizena Flow registered for it), case-insensitively; and its own state, its plan (`none`: no plan) and its subscription. `limit`
 * from `offset`, and how many match in all, counted in the same statement; the order ends on the store's id, so a page's edge never loses
 * or repeats one. Every value a person typed is a bound parameter, `%`, `_` and `\` in it literal.
 */
export async function storeBillingPage({
  q = "",
  state = null,
  plan = null,
  billing = null,
  limit = 100,
  offset = 0,
}: Partial<StoreListFilter> & { limit?: number; offset?: number } = {}): Promise<{ rows: StoreBilling[]; total: number }> {
  const filters: SQL[] = [billingWhere(true)];
  const search = q.trim().toLowerCase().slice(0, STORE_SEARCH_MAX);
  if (search) {
    const like = `%${escapeLike(search)}%`;
    filters.push(sql`(lower(s.name) like ${like} or s.slug like ${like}
      or exists (select 1 from commerce.store_members m join commerce.accounts a on a.id = m.account_id
                 where m.store_id = s.id and m.role = 'owner' and m.disabled_at is null
                   and (lower(a.email) like ${like} or lower(coalesce(a.name, '')) like ${like}))
      or exists (select 1 from commerce.store_domains d where d.store_id = s.id and d.hostname like ${like})
      or exists (select 1 from commerce.domain_registrations r
                 where r.store_id = s.id and r.status <> 'transferred_out' and r.apex like ${like}))`);
  }
  if (state) filters.push(sql`s.status::text = ${state}`);
  if (plan === "none") filters.push(sql`b.plan_id is null`);
  else if (plan) filters.push(sql`b.plan_id = ${plan}::uuid`);
  if (billing) filters.push(BILLING_FILTERS[billing]);
  const where = sql.join(filters, sql` and `);
  const [rows, defaultBps] = await Promise.all([
    typedRows(BILLING_PAGE_ROW, sql`${billingQuery(where, sql`, count(*) over ()::int as total`)} limit ${limit} offset ${offset}`),
    getSaleFeeBps(),
  ]);
  return { rows: rows.map((row) => toBilling(row, defaultBps)), total: rows[0]?.total ?? 0 };
}

/**
 * What the Stores page's chips and filters show (D847), in one statement: how many stores the list holds in all and in each state, and the
 * plans to filter by, those on sale first.
 */
export async function storeListFacts(): Promise<{ counts: Record<"all" | StoreState, number>; plans: { id: string; name: string }[] }> {
  const row = await typedRow(
    z.object({ stores: col.int, active: col.int, suspended: col.int, closed: col.int, plans: z.array(z.object({ id: col.uuid, name: col.text })) }),
    sql`
      select count(*)::int as stores,
             count(*) filter (where s.status = 'active')::int as active,
             count(*) filter (where s.status = 'suspended')::int as suspended,
             count(*) filter (where s.status = 'closed')::int as closed,
             (select coalesce(json_agg(json_build_object('id', p.id, 'name', p.name) order by p.active desc, p.position, lower(p.name), p.id), '[]')
                from commerce.plans p) as plans
      from commerce.stores s where ${billingWhere(true)}
    `,
  );
  return {
    counts: { all: row?.stores ?? 0, active: row?.active ?? 0, suspended: row?.suspended ?? 0, closed: row?.closed ?? 0 },
    plans: row?.plans ?? [],
  };
}

export async function getStoreBilling(storeId: string): Promise<StoreBilling | null> {
  const [[row], defaultBps] = await Promise.all([
    typedRows(BILLING_ROW, billingQuery(sql`s.id = ${storeId}::uuid`)),
    getSaleFeeBps(),
  ]);
  return row ? toBilling(row, defaultBps) : null;
}

/** Kaizen's fee on a store's sales right now, for checkout. */
export async function storeFeeBps(storeId: string): Promise<number> {
  return (await getStoreBilling(storeId))?.feeBps ?? (await getSaleFeeBps());
}

/**
 * Kaizen's code an owner typed on Stripe's payment page (D38): Stripe
 * reports only its own promotion code, which Kaizen made from the code.
 * Events name a subscription's discounts by id, so Stripe is asked for them.
 */
async function codeTypedAtStripe(subscription: Stripe.Subscription, mode: PaymentModeName): Promise<string | null> {
  const promotionOf = (discount: string | Stripe.Discount) =>
    typeof discount === "string"
      ? null
      : typeof discount.promotion_code === "string"
        ? discount.promotion_code
        : (discount.promotion_code?.id ?? null);
  let promotions = (subscription.discounts ?? []).map(promotionOf);
  if (promotions.length > 0 && promotions.every((id) => id === null)) {
    const stripe = platformStripe(mode);
    if (!stripe) return null;
    try {
      const full = await stripe.subscriptions.retrieve(subscription.id, { expand: ["discounts"] });
      promotions = (full.discounts ?? []).map(promotionOf);
    } catch {
      return null;
    }
  }
  const ids = promotions.filter((id): id is string => id !== null);
  if (ids.length === 0) return null;
  const row = await typedRow(z.object({ local_id: col.text }), sql`
    select local_id from commerce.stripe_sync
    where mode = ${mode} and kind = 'promotion_code' and stripe_id in (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})
    limit 1
  `);
  return row ? String(row.local_id) : null;
}

/**
 * The end of a billing row's upsert from a Stripe subscription (a store's here, an account's in `account-billing.ts`, both aliased `b`):
 * the subscription's fields taken, unless the event is about an older subscription that has ended while the row holds another.
 */
export const SUBSCRIPTION_KEPT = sql`
      mode = excluded.mode,
      subscription_id = excluded.subscription_id,
      status = excluded.status,
      current_period_end = excluded.current_period_end,
      cancel_at_period_end = excluded.cancel_at_period_end,
      updated_at = now(),
      updated_by = coalesce(excluded.updated_by, b.updated_by)
    where b.subscription_id is null
       or b.subscription_id = excluded.subscription_id
       or excluded.status not in ('canceled', 'incomplete_expired')`;

/**
 * Records a subscription as Stripe reports it. An event about an older,
 * cancelled subscription never replaces the store's current one.
 */
export async function applySubscription(
  subscription: Stripe.Subscription,
  mode: PaymentModeName,
  actor?: Account,
): Promise<boolean> {
  let storeId: string | null = subscription.metadata?.kaizen_store_id ?? null;
  if (!storeId) {
    const row = await typedRow(z.object({ store_id: col.uuid }), sql`
      select store_id from commerce.store_billing where mode = ${mode} and subscription_id = ${subscription.id}
    `);
    storeId = row ? String(row.store_id) : null;
  }
  if (!storeId) return false;

  const item = subscription.items.data[0];
  const price = item
    ? await typedRow(PRICE_PLAN_ROW, sql`
        select pp.id, pp.plan_id from commerce.stripe_sync s
        join commerce.plan_prices pp on pp.id::text = s.local_id
        where s.mode = ${mode} and s.kind = 'price' and s.stripe_id = ${item.price.id}
      `)
    : null;
  const periodEnd = item?.current_period_end ? new Date(item.current_period_end * 1000).toISOString() : null;
  // Kaizen's code on the plan (D31): set when a code was applied, and gone
  // once Stripe no longer gives the discount. A code still waiting for a
  // plan to be chosen is left alone.
  const hasDiscounts = Array.isArray(subscription.discounts) ? subscription.discounts.length > 0 : null;
  const discountId =
    subscription.metadata?.kaizen_discount_id || (hasDiscounts ? await codeTypedAtStripe(subscription, mode) : null);
  const applies = discountId !== null && hasDiscounts !== false;

  await db().execute(sql`
    insert into commerce.store_billing as b (
      store_id, plan_id, price_id, mode, subscription_id, status, current_period_end, cancel_at_period_end,
      updated_by, platform_discount_id, discount_applied_at
    ) values (
      ${storeId}::uuid, ${price ? String(price.plan_id) : null}, ${price ? String(price.id) : null}, ${mode},
      ${subscription.id}, ${subscription.status}, ${periodEnd}, ${subscription.cancel_at_period_end},
      ${actor?.id ?? null}, ${applies ? discountId : null}::uuid, ${applies ? sql`now()` : null}
    )
    on conflict (store_id) do update set
      platform_discount_id = case
        when ${applies} then ${discountId}::uuid
        when ${hasDiscounts}::boolean = false and b.discount_applied_at is not null then null
        else b.platform_discount_id end,
      discount_applied_at = case
        when ${applies} then coalesce(
          case when b.platform_discount_id = ${discountId}::uuid then b.discount_applied_at end, now())
        when ${hasDiscounts}::boolean = false and b.discount_applied_at is not null then null
        else b.discount_applied_at end,
      plan_id = coalesce(excluded.plan_id, b.plan_id),
      price_id = coalesce(excluded.price_id, b.price_id),
      ${SUBSCRIPTION_KEPT}
  `);
  // On a plan: no more reminders about paying for one (D33).
  if (isOnPlan(subscription.status)) await markPlanCheckoutRecovered(storeId);
  await refreshPlanFacts(storeId);
  return true;
}

/**
 * What a store's plan includes is part of its account's extension facts (D748 E3), which every store of the account caches for a week
 * (`getStore()`, D1024): a plan's change or its status refreshes them. A store no account owns has no facts of its plan.
 */
async function refreshPlanFacts(storeId: string): Promise<void> {
  const row = await typedRow(z.object({ organisation_id: col.uuid.nullable() }), sql`select organisation_id from commerce.stores where id = ${storeId}::uuid`);
  if (!row?.organisation_id) return;
  // Imported here: extensions.ts reads this module's plan currencies.
  const { refreshExtensionFacts } = await import("./extensions");
  await refreshExtensionFacts({ organisationId: row.organisation_id });
}

/** Why a store's plan actions refuse when its account is complimentary (D1046): it is on the largest plan already, for nothing. */
export const COMPLIMENTARY = "This store's account is complimentary: it is on the largest plan with every extension, and pays nothing.";

/** Why a store's own plan actions refuse once its account is billed through its account (D748 step E4). */
export const ACCOUNT_BILLED = "This store is billed through its account: its plan is the account's, changed on the account's Billing page.";

/** The store's own subscription; a store billed through its account has none of its own (its actions refuse before asking). */
async function currentSubscription(storeId: string) {
  const billing = await getStoreBilling(storeId);
  const live =
    !billing?.byAccount && billing?.subscriptionId && billing.mode && !["canceled", "incomplete_expired"].includes(billing.status ?? "");
  return { billing, live: Boolean(live) };
}

type Prepared = {
  mode: PaymentModeName;
  stripe: Stripe;
  store: NonNullable<Awaited<ReturnType<typeof getStore>>>;
  price: { id: string; planId: string; planName: string };
  stripePrice: string;
  accountId: string;
  metadata: Record<string, string>;
};

/**
 * Everything a plan needs in Stripe before a store can be put on it: the
 * price synced, and the store's own Stripe account (created if missing) as
 * the customer.
 */
async function prepare(
  actor: Account,
  storeSlug: string,
  priceId: string,
  origin: string,
): Promise<{ ok: true; prepared: Prepared } | { ok: false; problems: string[] }> {
  const mode = billingMode();
  const stripe = mode && platformStripe(mode);
  if (!mode || !stripe) return { ok: false, problems: ["Plans cannot be chosen right now."] };
  const store = await getStore(storeSlug);
  if (!store) return { ok: false, problems: ["Unknown store."] };
  const billing = await getStoreBilling(store.id);
  if (billing?.complimentary) return { ok: false, problems: [COMPLIMENTARY] };
  if (billing?.byAccount) return { ok: false, problems: [ACCOUNT_BILLED] };
  // The country decides the plan's VAT: never assumed (a store gives it with its business details).
  if (!store.details.country) return { ok: false, problems: [NO_COUNTRY] };

  const price = await typedRow(z.object({ id: col.uuid, plan_id: col.uuid, plan_name: col.text }), sql`
    select pp.id, pp.plan_id, p.name as plan_name from commerce.plan_prices pp
    join commerce.plans p on p.id = pp.plan_id
    where pp.id = ${priceId}::uuid and pp.active and p.active
  `);
  if (!price) return { ok: false, problems: ["That price is no longer offered."] };

  let stripePrice = await syncedId(mode, "price", priceId);
  if (!stripePrice) {
    await syncPlans(mode);
    stripePrice = await syncedId(mode, "price", priceId);
  }
  if (!stripePrice) return { ok: false, problems: ["The plan is not in Stripe yet. Try again in a moment."] };

  const created = await createStripeAccount({ account: actor, store }, mode, storeOrigin(store.slug) ?? `${origin}${storeBase(store.slug)}`);
  if (!created.ok) return created;
  const account = (await getStripeAccounts(store.id))[mode];
  if (!account) return { ok: false, problems: ["The store's Stripe account could not be created."] };

  return {
    ok: true,
    prepared: {
      mode,
      stripe,
      store,
      price: { id: priceId, planId: String(price.plan_id), planName: String(price.plan_name) },
      stripePrice,
      accountId: account.accountId,
      metadata: { kaizen_store_id: store.id, kaizen_plan_id: String(price.plan_id), kaizen_price_id: priceId },
    },
  };
}

/** Norwegian stores pay 25 % MVA on their plan; others are invoiced without VAT. */
async function vatRatesFor(p: Prepared): Promise<string[]> {
  return billingTaxRates(p.stripe, p.mode, p.store.details.country);
}

/**
 * Why Kaizena Flow bills nothing to a store without its country: the country decides the VAT on what it bills (25 % MVA in Norway, none
 * elsewhere), so it is never assumed. A plan, a premium theme and a domain all wait for it (`prepare()`, `invoiceOne()`, `billTo()`).
 */
export const NO_COUNTRY = "Add the country your business is registered in under Settings, Company first: it decides the VAT on what Kaizena Flow bills.";

/**
 * The VAT on anything Kaizena Flow bills a store (its plan, a premium theme, D286, a domain): 25 % MVA for a store in Norway, and for any
 * other a 0 % rate that says the VAT is reverse-charged. A store without its country is refused (`NO_COUNTRY`), never billed as Norwegian;
 * its callers ask for the country first. A subscription takes them as its `default_tax_rates` too, so an item a later change adds is taxed
 * the same.
 */
export async function billingTaxRates(stripe: Stripe, mode: PaymentModeName, country: string | null): Promise<string[]> {
  if (!country) throw new Error(NO_COUNTRY);
  return [country === "NO" ? await norwegianVatRate(stripe, mode) : await reverseChargeRate(stripe, mode)];
}

/**
 * A Checkout for Kaizena Flow's own plans, asking for the buyer's VAT number (optional: Stripe's "purchasing as a business" box; it is saved
 * on the store's Stripe account as a tax ID and printed on the invoices). Never `customer_update`: that would write the name typed here
 * over the store's own Stripe account's names. Should Stripe refuse the VAT number field, the Checkout opens without it, and that is
 * logged; a purchase is never stopped for it.
 */
export async function planCheckout(stripe: Stripe, params: Stripe.Checkout.SessionCreateParams): Promise<Stripe.Checkout.Session> {
  try {
    return await stripe.checkout.sessions.create({ ...params, tax_id_collection: { enabled: true } });
  } catch (error) {
    const refused = error instanceof Stripe.errors.StripeInvalidRequestError && /tax_id_collection|customer_update/.test(`${error.param ?? ""} ${error.message}`);
    if (!refused) throw error;
    log("warn", "billing.tax_id_collection_refused", { param: error.param ?? "", code: error.code ?? "" });
    return stripe.checkout.sessions.create(params);
  }
}

/**
 * The code an owner saved before choosing a plan (D31), checked again for
 * the price chosen. None is fine; one that no longer works stops the
 * choice, so the owner is not charged more than they expected. Without a
 * saved code, a campaign running for the plan gives its coupon (D524): the
 * owner's own code wins over a campaign.
 */
async function waitingDiscount(
  p: Prepared,
): Promise<{ ok: true; promotionCode: string | null; metadata: Record<string, string> } | { ok: false; problem: string }> {
  const billing = await getStoreBilling(p.store.id);
  const price = await typedRow(z.object({ currency: col.currency, interval: col.text }), sql`select currency, interval::text as interval from commerce.plan_prices where id = ${p.price.id}::uuid`);
  const currency = price ? String(price.currency).trim() : null;
  // A code or campaign for monthly or yearly plans only (D927) gives nothing on the other.
  const interval = price?.interval ?? null;
  if (!billing?.discount || billing.discount.appliedAt) {
    // No code saved: a campaign running for the plan (D524) gives its coupon without one being typed.
    const campaign = currency ? await campaignPromotion(p.price.planId, currency, p.mode, interval) : null;
    return campaign
      ? { ok: true, promotionCode: campaign.promotionCode, metadata: { kaizen_discount_id: campaign.discountId } }
      : { ok: true, promotionCode: null, metadata: {} };
  }
  const found = await findPlatformDiscount(billing.discount.code, p.mode, currency, interval);
  if (!found.ok) return { ok: false, problem: `${found.problem} Remove the code to choose the plan without it.` };
  return { ok: true, promotionCode: found.promotionCode, metadata: { kaizen_discount_id: found.discount.id } };
}

/**
 * Puts one of Kaizen's codes on a store's plan (D31): at once on a running
 * plan, where Stripe gives it on the next invoices; otherwise saved for when
 * the plan is chosen. Owners use it on their Plan page, platform admins on
 * the store's page.
 */
export async function applyPlanDiscount(actor: Account, storeId: string, text: string): Promise<SaveResult> {
  const mode = billingMode();
  const stripe = mode && platformStripe(mode);
  if (!mode || !stripe) return { ok: false, problems: ["Discount codes cannot be used right now."] };
  const { billing, live } = await currentSubscription(storeId);
  if (billing?.complimentary) return { ok: false, problems: [COMPLIMENTARY] };
  if (billing?.byAccount) return { ok: false, problems: [ACCOUNT_BILLED] };
  const running = live && billing?.mode === mode && billing.subscriptionId ? billing.subscriptionId : null;
  const found = await findPlatformDiscount(text, mode, running ? (billing?.price?.currency ?? null) : null, running ? (billing?.price?.interval ?? null) : null);
  if (!found.ok) return { ok: false, problems: [found.problem] };

  if (running) {
    let subscription: Stripe.Subscription;
    try {
      const current = await stripe.subscriptions.retrieve(running);
      subscription = await stripe.subscriptions.update(running, {
        discounts: [{ promotion_code: found.promotionCode }],
        metadata: { ...current.metadata, kaizen_discount_id: found.discount.id },
      });
    } catch (error) {
      return { ok: false, problems: [stripeProblem(error)] };
    }
    await applySubscription(subscription, mode, actor);
  } else {
    await db().execute(sql`
      insert into commerce.store_billing as b (store_id, platform_discount_id, discount_applied_at, updated_by)
      values (${storeId}::uuid, ${found.discount.id}::uuid, null, ${actor.id}::uuid)
      on conflict (store_id) do update set
        platform_discount_id = excluded.platform_discount_id, discount_applied_at = null,
        updated_at = now(), updated_by = excluded.updated_by
    `);
  }
  await audit(actor.id, storeId, "billing.discount_applied", { code: found.discount.code, running: Boolean(running) });
  return { ok: true, note: running ? "Applied. It shows on your next invoice." : "Saved. It applies when you choose a plan." };
}

/** Takes off a code saved for a plan not chosen yet (one on a running plan stays, as Stripe gives it). */
export async function removeWaitingDiscount(actor: Account, storeId: string): Promise<SaveResult> {
  await db().execute(sql`
    update commerce.store_billing set platform_discount_id = null, updated_at = now(), updated_by = ${actor.id}::uuid
    where store_id = ${storeId}::uuid and discount_applied_at is null
  `);
  return { ok: true };
}

/** Moves a store's running subscription to another price, with prorated charges or credits. */
async function changeSubscription(actor: Account, p: Prepared, subscriptionId: string): Promise<SaveResult> {
  let subscription: Stripe.Subscription;
  try {
    const current = await p.stripe.subscriptions.retrieve(subscriptionId);
    subscription = await p.stripe.subscriptions.update(subscriptionId, {
      items: [{ id: current.items.data[0]?.id, price: p.stripePrice }],
      proration_behavior: "create_prorations",
      cancel_at_period_end: false,
      metadata: p.metadata,
    });
  } catch (error) {
    return { ok: false, problems: [stripeProblem(error)] };
  }
  await applySubscription(subscription, p.mode, actor);
  await audit(actor.id, p.store.id, "billing.plan_changed", {
    priceId: p.price.id,
    planId: p.price.planId,
    subscriptionId: subscription.id,
  });
  return { ok: true };
}

/** The store's running subscription in the mode Kaizen bills in, if any. */
async function runningSubscription(storeId: string, mode: PaymentModeName): Promise<string | null> {
  const { billing, live } = await currentSubscription(storeId);
  return live && billing?.mode === mode && billing.subscriptionId ? billing.subscriptionId : null;
}

/**
 * For platform admins: puts a store on a plan price. A new subscription is
 * invoiced (Stripe emails an invoice each period, due in 14 days); a running
 * one is moved, with prorated charges.
 */
export async function assignPlan(
  actor: Account,
  storeSlug: string,
  priceId: string,
  trialDays: number,
  origin: string,
): Promise<SaveResult> {
  return oneAtATime(storeSlug, async () => {
    const prepared = await prepare(actor, storeSlug, priceId, origin);
    if (!prepared.ok) return prepared;
    return startOrChangePlan(actor, prepared.prepared, priceId, trialDays);
  });
}

/**
 * One plan change at a time per store (code review FV11): a second call in flight waits here, then finds the store's Stripe account
 * and the first one's subscription, and changes it instead of making another of either. Keyed by the address, which names one store;
 * the lock is held on its own connection until `work` is done, so `prepare()` (which makes the account) is inside it.
 */
function oneAtATime<T>(storeSlug: string, work: () => Promise<T>): Promise<T> {
  return db().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('plan_subscribe'), hashtext(${storeSlug}))`);
    return work();
  });
}

/** The work of `assignPlan()`, under its lock. */
async function startOrChangePlan(actor: Account, p: Prepared, priceId: string, trialDays: number): Promise<SaveResult> {
  const running = await runningSubscription(p.store.id, p.mode);
  if (running) return changeSubscription(actor, p, running);
  const waiting = await waitingDiscount(p);
  if (!waiting.ok) return { ok: false, problems: [waiting.problem] };

  let subscription: Stripe.Subscription;
  try {
    const vatRates = await vatRatesFor(p);
    subscription = await p.stripe.subscriptions.create(
      {
        customer_account: p.accountId,
        items: [{ price: p.stripePrice }],
        ...(waiting.promotionCode && { discounts: [{ promotion_code: waiting.promotionCode }] }),
        collection_method: "send_invoice",
        days_until_due: 14,
        ...(trialDays > 0 && { trial_period_days: trialDays }),
        ...(vatRates.length > 0 && { default_tax_rates: vatRates }),
        description: `Kaizena Flow ${p.price.planName}: ${p.store.name}`,
        metadata: { ...p.metadata, ...waiting.metadata },
      },
      // A double click must not start two subscriptions.
      { idempotencyKey: `kaizen-subscribe-${p.store.id}-${priceId}-${Math.floor(Date.now() / 60_000)}` },
    );
  } catch (error) {
    return { ok: false, problems: [stripeProblem(error)] };
  }

  await applySubscription(subscription, p.mode, actor);
  await audit(actor.id, p.store.id, "billing.plan_started", {
    priceId,
    planId: p.price.planId,
    subscriptionId: subscription.id,
    trialDays,
  });
  return { ok: true };
}

/**
 * For store owners: chooses a plan price. Without a plan, the owner is sent
 * to Stripe Checkout to pay by card (the subscription starts there); with
 * one, it is moved to the new price at once, with prorated charges.
 */
export async function choosePlan(
  owner: Account,
  storeSlug: string,
  priceId: string,
  origin: string,
): Promise<{ ok: true; checkoutUrl?: string } | { ok: false; problems: string[] }> {
  return oneAtATime(storeSlug, () => chooseUnderLock(owner, storeSlug, priceId, origin));
}

/** The work of `choosePlan()`, under its lock: a second press waits, then finds the account the first one made. */
async function chooseUnderLock(
  owner: Account,
  storeSlug: string,
  priceId: string,
  origin: string,
): Promise<{ ok: true; checkoutUrl?: string } | { ok: false; problems: string[] }> {
  const prepared = await prepare(owner, storeSlug, priceId, origin);
  if (!prepared.ok) return prepared;
  const p = prepared.prepared;

  const running = await runningSubscription(p.store.id, p.mode);
  if (running) return changeSubscription(owner, p, running);
  const waiting = await waitingDiscount(p);
  if (!waiting.ok) return { ok: false, problems: [waiting.problem] };

  const back = `${origin}/admin/${p.store.slug}/billing`;
  try {
    const vatRates = await vatRatesFor(p);
    // Reminders if the owner does not finish (D33): said on Stripe's page too.
    const reminders = (await planRemindersOn()) && !(await planRemindersOptedOut(owner.id));
    // A self-serve store's trial (D359): its first plan costs nothing until the trial ends (Stripe takes a trial end two days away or more).
    const trialEnd = await trialEndFor(p.store.id);
    const session = await planCheckout(p.stripe, {
      mode: "subscription",
      ...(reminders && {
        custom_text: {
          submit: {
            message:
              "If you do not finish, Kaizena Flow may email you a reminder about this plan. You can turn reminders off on your Billing page or in any reminder.",
          },
        },
      }),
      customer_account: p.accountId,
      line_items: [{ price: p.stripePrice, quantity: 1, ...(vatRates.length > 0 && { tax_rates: vatRates }) }],
      // A code saved on the Plan page goes along; without one, Stripe's page has a field for Kaizen's codes (D38).
      ...(waiting.promotionCode ? { discounts: [{ promotion_code: waiting.promotionCode }] } : { allow_promotion_codes: true }),
      subscription_data: {
        description: `Kaizena Flow ${p.price.planName}: ${p.store.name}`,
        metadata: { ...p.metadata, ...waiting.metadata },
        ...(trialEnd && { trial_end: trialEnd }),
        ...(vatRates.length > 0 && { default_tax_rates: vatRates }),
      },
      metadata: p.metadata,
      locale: "auto",
      success_url: `${back}?checkout={CHECKOUT_SESSION_ID}`,
      cancel_url: back,
    });
    if (!session.url) return { ok: false, problems: ["Stripe did not return a payment page."] };
    if (reminders) await capturePlanCheckout(owner, p.store.id, priceId);
    await audit(owner.id, p.store.id, "billing.checkout_started", { priceId, planId: p.price.planId });
    return { ok: true, checkoutUrl: session.url };
  } catch (error) {
    return { ok: false, problems: [stripeProblem(error)] };
  }
}

/** A store's trial end (D359) in Unix seconds while it is at least two days away (Stripe's least for Checkout), else null. */
export async function trialEndFor(storeId: string): Promise<number | null> {
  // A `bigint` of seconds, not money: read as a finite number.
  const row = await typedRow(z.object({ at: col.decimal }), sql`
    select extract(epoch from trial_ends_at)::bigint as at from commerce.store_billing
    where store_id = ${storeId}::uuid and trial_ends_at > now() + interval '2 days'
  `);
  return row?.at ? Number(row.at) : null;
}

/**
 * When an owner returns from Stripe Checkout: records the new subscription
 * straight away, so the page shows the plan without waiting for the webhook.
 * Only a session for this store counts.
 */
export async function completePlanCheckout(storeId: string, sessionId: string): Promise<boolean> {
  const mode = billingMode();
  const stripe = mode && platformStripe(mode);
  if (!mode || !stripe || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return false;
  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ["subscription"] });
    if (session.metadata?.kaizen_store_id !== storeId || typeof session.subscription !== "object" || !session.subscription) {
      return false;
    }
    return applySubscription(session.subscription, mode);
  } catch {
    return false; // The webhook will follow.
  }
}

/** Ends a store's plan now, or at the end of the period it has paid for; or undoes that. */
export async function cancelPlan(
  actor: Account,
  storeId: string,
  when: "period_end" | "now" | "undo",
): Promise<SaveResult> {
  const { billing, live } = await currentSubscription(storeId);
  if (billing?.byAccount) return { ok: false, problems: [ACCOUNT_BILLED] };
  const stripe = billing?.mode && platformStripe(billing.mode);
  if (!live || !billing?.subscriptionId || !billing.mode || !stripe) {
    return { ok: false, problems: ["The store has no plan to cancel."] };
  }
  let subscription: Stripe.Subscription;
  try {
    subscription =
      when === "now"
        ? await stripe.subscriptions.cancel(billing.subscriptionId, { invoice_now: false, prorate: false })
        : await stripe.subscriptions.update(billing.subscriptionId, {
            cancel_at_period_end: when === "period_end",
          });
  } catch (error) {
    return { ok: false, problems: [stripeProblem(error)] };
  }
  await applySubscription(subscription, billing.mode, actor);
  await audit(actor.id, storeId, `billing.plan_cancel_${when}`, { subscriptionId: subscription.id });
  return { ok: true };
}

/** Sets or clears a store's own fee per sale, which overrides its plan's. */
export async function setStoreFee(actor: Account, storeId: string, bps: number | null): Promise<SaveResult> {
  if (bps !== null && (!Number.isInteger(bps) || bps < 0 || bps > 2000)) {
    return { ok: false, problems: ["The fee must be between 0 and 20 %."] };
  }
  await db().execute(sql`
    insert into commerce.store_billing (store_id, sale_fee_bps_override, updated_by)
    values (${storeId}::uuid, ${bps}, ${actor.id}::uuid)
    on conflict (store_id) do update set
      sale_fee_bps_override = excluded.sale_fee_bps_override, updated_at = now(), updated_by = excluded.updated_by
  `);
  await audit(actor.id, storeId, "billing.fee_override_set", { bps });
  return { ok: true };
}

/** A link into Stripe's customer portal, where the store sees Kaizen's invoices and how it pays. */
export async function portalUrl(
  storeId: string,
  returnUrl: string,
): Promise<{ ok: true; url: string } | { ok: false; problem: string }> {
  const billing = await getStoreBilling(storeId);
  if (billing?.byAccount) return { ok: false, problem: ACCOUNT_BILLED };
  const mode = billing?.mode ?? billingMode();
  const stripe = mode && platformStripe(mode);
  if (!mode || !stripe || !billing?.subscriptionId) return { ok: false, problem: "Your store has no plan with Kaizena Flow yet." };
  try {
    // The Stripe account the plan is billed to (a store's test account can
    // have been replaced since the plan started).
    const subscription = await stripe.subscriptions.retrieve(billing.subscriptionId);
    const customerAccount = subscription.customer_account ?? (await getStripeAccounts(storeId))[mode]?.accountId;
    if (!customerAccount) return { ok: false, problem: "Your store has no plan with Kaizena Flow yet." };
    const configuration = await portalConfiguration(stripe, mode);
    const session = await stripe.billingPortal.sessions.create({
      customer_account: customerAccount,
      return_url: returnUrl,
      configuration,
    });
    return { ok: true, url: session.url };
  } catch (error) {
    return { ok: false, problem: stripeProblem(error) };
  }
}

/** The currencies plans can be priced in: those of the markets Kaizen launched, its own country's first. */
export async function planCurrencies(): Promise<string[]> {
  const rows = await typedRows(z.object({ currency: col.currency, own: col.bool.nullable() }), sql`
    select m.currency, bool_or(m.code = s.country) as own from commerce.markets m
    join commerce.stores s on s.id = m.store_id
    where s.is_template and m.active
    group by m.currency order by own desc, m.currency
  `);
  return rows.map((row) => String(row.currency));
}

// ---------------------------------------------------------------------------
// Invoices (D35): Kaizen's invoices to a store for its plan, read from Stripe
// ---------------------------------------------------------------------------

export type PlanInvoice = {
  id: string;
  number: string | null;
  status: string;
  totalMinor: number;
  paidMinor: number;
  currency: string;
  createdAt: string;
  dueAt: string | null;
  paidAt: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  hostedUrl: string | null;
  pdfUrl: string | null;
  lines: { description: string; amountMinor: number }[];
  mode: PaymentModeName;
};

const when = (seconds: number | null | undefined) => (seconds ? new Date(seconds * 1000).toISOString() : null);

export function toInvoice(invoice: Stripe.Invoice, mode: PaymentModeName): PlanInvoice {
  return {
    id: invoice.id ?? "",
    number: invoice.number ?? null,
    status: invoice.status ?? "draft",
    totalMinor: invoice.total,
    paidMinor: invoice.amount_paid,
    currency: invoice.currency.toUpperCase(),
    createdAt: new Date(invoice.created * 1000).toISOString(),
    dueAt: when(invoice.due_date),
    paidAt: when(invoice.status_transitions?.paid_at),
    periodStart: when(invoice.period_start),
    periodEnd: when(invoice.period_end),
    hostedUrl: invoice.hosted_invoice_url ?? null,
    pdfUrl: invoice.invoice_pdf ?? null,
    lines: invoice.lines.data.map((line) => ({ description: line.description ?? "", amountMinor: line.amount })),
    mode,
  };
}

/** The store's Stripe account as Kaizen's customer, in the mode Kaizen bills in now. */
async function billedAccount(storeId: string) {
  const mode = billingMode();
  const stripe = mode && platformStripe(mode);
  const accountId = mode ? (await getStripeAccounts(storeId))[mode]?.accountId : null;
  return mode && stripe && accountId ? { mode, stripe, accountId } : null;
}

/**
 * The store's latest plan invoices, newest first: none when it has never
 * been billed, null when Stripe cannot be asked.
 */
export async function listStoreInvoices(storeId: string, limit = 12): Promise<PlanInvoice[] | null> {
  const billed = await billedAccount(storeId);
  if (!billed) return [];
  try {
    const page = await billed.stripe.invoices.list({ customer_account: billed.accountId, limit });
    return page.data.map((invoice) => toInvoice(invoice, billed.mode));
  } catch {
    return null;
  }
}

/** One plan invoice, only if it is this store's. */
export async function getStoreInvoice(storeId: string, invoiceId: string): Promise<PlanInvoice | null> {
  if (!/^in_[A-Za-z0-9]+$/.test(invoiceId)) return null;
  const billed = await billedAccount(storeId);
  if (!billed) return null;
  try {
    const invoice = await billed.stripe.invoices.retrieve(invoiceId);
    return invoice.customer_account === billed.accountId ? toInvoice(invoice, billed.mode) : null;
  } catch {
    return null;
  }
}
