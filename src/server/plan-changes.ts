import "server-only";

import { sql } from "drizzle-orm";
import type Stripe from "stripe";
import { z } from "zod";

import { db } from "@/db/client";
import { vatIncluded } from "@/lib/checkout";
import { shownOptions, t } from "@/lib/i18n";
import { prorationOrder, sameFamily } from "@/lib/plan-changes";
import { variantLabel } from "@/lib/product-input";
import { planPrice, type PlanInterval } from "@/lib/subscriptions";

import { insertOrder } from "./order-insert";
import { changeSubscription, connected, getSubscription, logChange, type ChangeProblem, type SubscriptionView } from "./subscriptions";
import { col, typedRows } from "./typed-rows";

/**
 * Changing a running plan (D921, the owner on 29 November 2026): to another plan or billing period of its family (`sameFamily()`), at once,
 * prorated by Stripe on the store's own account. An upgrade charges the difference for the rest of the period now; a downgrade leaves the
 * unused part as a credit the next renewal spends (`renewSubscription()`). A free plan (D913) is a cancellation at the period's end, and
 * a free subscription moves up only through checkout (it has no card), its own ending once the paid one starts (`endFreePlansOf()`).
 */

export type PlanChoice = {
  productId: string;
  /** The plan's handle: its own address leads to the pricing page (`planPricingPath()`). */
  handle: string;
  variantId: string;
  sellingPlanId: string;
  sku: string;
  /** As a subscription's line names it (checkout's naming): the plan, with its billing period when the variant has one. */
  title: string;
  /** The plan's own name, without its period. */
  planTitle: string;
  interval: PlanInterval;
  intervalCount: number;
  /** One period's price with VAT, as the subscriber would pay it. */
  priceMinor: number;
  taxRate: number;
  taxCode: string;
  free: boolean;
  /** It is the plan and period the subscription runs on now. */
  current: boolean;
};

const CHOICE_ROW = z.object({
  product_id: col.uuid,
  handle: col.text,
  variant_id: col.uuid,
  selling_plan_id: col.uuid,
  sku: col.text,
  options: z.record(z.string(), z.string()).nullable(),
  title: col.text,
  // The query keeps monthly and yearly options only.
  interval: z.enum(["month", "year"]),
  interval_count: col.int,
  amount_minor: col.minor,
  discount_percent: col.decimal,
  tax_rate: col.decimal,
  tax_code: col.text,
  categories: z.array(col.uuid),
  locale: col.text,
  current: col.bool,
});

/**
 * The plans and billing periods a running plan subscription can move to: every plan of the store on sale in its market and currency,
 * renewing monthly or yearly (as the pricing table offers, D912), of the current plan's family. Empty when it is not a plan.
 */
export async function planChoices(storeId: string, subscriptionId: string): Promise<PlanChoice[]> {
  const rows = await typedRows(CHOICE_ROW, sql`
    with sub as (
      select s.id, s.store_id, s.market_code, coalesce(s.vat_country, s.market_code) as vat_country, s.currency, s.locale, l.variant_id as line_variant, l.selling_plan_id as line_plan, lv.product_id as line_product
      from commerce.subscriptions s
      join commerce.subscription_lines l on l.store_id = s.store_id and l.subscription_id = s.id
      join commerce.product_variants lv on lv.store_id = l.store_id and lv.id = l.variant_id
      join commerce.products lp on lp.store_id = lv.store_id and lp.id = lv.product_id and lp.kind = 'plan'
      where s.store_id = ${storeId}::uuid and s.id = ${subscriptionId}::uuid
        and (select count(*) from commerce.subscription_lines x where x.store_id = s.store_id and x.subscription_id = s.id) = 1
    )
    select p.id as product_id, p.handle, v.id as variant_id, sp.id as selling_plan_id, v.sku, v.options,
      coalesce(tl.title, tf.title, p.handle) as title, sp.interval::text as interval, sp.interval_count,
      cp.amount_minor, sp.discount_percent, commerce.vat_rate(sub.vat_country, p.vat_category) as tax_rate,
      coalesce(v.tax_code, p.tax_code) as tax_code, sub.locale,
      coalesce(array(
        select pt.term_id from commerce.product_terms pt
        join commerce.terms tm on tm.store_id = pt.store_id and tm.id = pt.term_id and tm.kind = 'category'
        where pt.store_id = p.store_id and pt.product_id = p.id
      ), '{}'::uuid[]) as categories,
      coalesce(v.id = sub.line_variant and sp.id = sub.line_plan, false) as current
    from sub
    join commerce.products p on p.store_id = sub.store_id and p.kind = 'plan' and p.status = 'active'
    join commerce.product_variants v on v.store_id = p.store_id and v.product_id = p.id and v.active
    join commerce.selling_plans sp on sp.store_id = v.store_id and sp.variant_id = v.id and sp.active
      and sp.interval_count = 1 and sp.interval in ('month', 'year')
    join commerce.current_prices cp on cp.variant_id = v.id and cp.market_code = sub.market_code and cp.currency = sub.currency
    left join commerce.product_translations tl on tl.product_id = p.id and tl.locale = sub.locale
    left join lateral (select title from commerce.product_translations where product_id = p.id order by locale limit 1) tf on true
    order by cp.amount_minor, p.handle, sp.interval desc
  `);
  const current = rows.find((row) => row.current);
  if (!current) return [];
  return rows
    .filter((row) => row.current || sameFamily(current.categories, row.categories))
    .map((row) => {
      // Named as checkout names a line, so Stripe's product for it is the one checkout made (found by its name).
      const options = shownOptions(t(row.locale.split("-")[0]), row.options ?? {});
      const named = Object.keys(options).length > 0;
      const priceMinor = planPrice(row.amount_minor, row.discount_percent);
      return {
        productId: row.product_id,
        handle: row.handle,
        variantId: row.variant_id,
        sellingPlanId: row.selling_plan_id,
        sku: row.sku,
        title: named ? `${row.title} (${variantLabel(options)})` : row.title,
        planTitle: row.title,
        interval: row.interval,
        intervalCount: row.interval_count,
        priceMinor,
        taxRate: row.tax_rate,
        taxCode: row.tax_code,
        free: priceMinor === 0,
        current: row.current,
      };
    });
}

export type PlanChangeProblem = ChangeProblem | "payment" | "checkout";
export type PlanChangeResult =
  | { ok: true; subscription: SubscriptionView; changed: boolean; when: "now" | "period_end" }
  | { ok: false; problem: PlanChangeProblem };

/** Whether a subscription can change plan now: running, not paused and not waiting on a failed payment. One that is ending can (it goes on). */
export function canChangePlan(sub: SubscriptionView): boolean {
  return sub.status === "active" && sub.pausedUntil === null;
}

/**
 * Moves a plan subscription to another plan or billing period (D921). A paid one changes at once: Stripe swaps the price, prorates and
 * invoices the difference straight away (`always_invoice`), and a charge that fails leaves the plan as it was (`error_if_incomplete`);
 * the invoice becomes an order through `recordPlanChange()`. A move to a free plan is a cancellation at the period's end. A free
 * subscription answers `checkout`: the paid plan is bought, and the free one ends once it starts.
 */
export async function changePlan(
  storeId: string,
  subscriptionId: string,
  target: { variantId: string; sellingPlanId: string },
  { actor = "shopper" }: { actor?: "shopper" | "staff" | "app" } = {},
): Promise<PlanChangeResult> {
  const sub = await getSubscription(storeId, subscriptionId);
  if (!sub) return { ok: false, problem: "not_found" };
  const choices = await planChoices(storeId, subscriptionId);
  const choice = choices.find((c) => c.variantId === target.variantId && c.sellingPlanId === target.sellingPlanId);
  if (!choice) return { ok: false, problem: "invalid" };
  if (choice.current) return { ok: true, subscription: sub, changed: false, when: "now" };
  if (!canChangePlan(sub)) return { ok: false, problem: "not_allowed" };

  if (choice.free) {
    const ended = await changeSubscription(storeId, subscriptionId, "cancel", { actor: actor === "app" ? "shopper" : actor });
    return ended.ok ? { ok: true, subscription: ended.subscription, changed: ended.changed, when: "period_end" } : ended;
  }
  if (sub.free) return { ok: false, problem: "checkout" };

  const c = await connected(storeId, subscriptionId);
  if (!c) return { ok: false, problem: "not_found" };
  const from = sub.lines[0]?.title ?? "";
  let periodEnd: string | null = null;
  try {
    const current = await c.stripe.subscriptions.retrieve(c.reference, { expand: ["items.data.price.product"] }, c.options);
    let product: string | null = null;
    for (const item of current.items.data) {
      const named = item.price.product;
      if (typeof named !== "string" && !named.deleted && named.name === choice.title) product = named.id;
    }
    product ??= (await c.stripe.products.create({ name: choice.title }, c.options)).id;
    const items: Stripe.SubscriptionUpdateParams.Item[] = current.items.data.map((item) => ({ id: item.id, deleted: true }));
    items.push({
      quantity: 1,
      price_data: {
        currency: sub.currency.toLowerCase(),
        product,
        unit_amount: choice.priceMinor,
        recurring: { interval: choice.interval, interval_count: choice.intervalCount },
      },
    });
    const updated = await c.stripe.subscriptions.update(
      c.reference,
      {
        items,
        proration_behavior: "always_invoice",
        payment_behavior: "error_if_incomplete",
        // Changing plan is going on with it: a cancellation that waited is taken back.
        cancel_at_period_end: false,
        ...(sub.endsAt ? { cancel_at: "" as const } : {}),
      },
      c.options,
    );
    const end = updated.items.data[0]?.current_period_end;
    periodEnd = end ? new Date(end * 1000).toISOString() : null;
  } catch (error) {
    const declined = (error as { type?: string; code?: string }).type === "StripeCardError" || (error as { code?: string }).code === "card_declined";
    return { ok: false, problem: declined ? "payment" : "stripe" };
  }

  const tax = vatIncluded(choice.priceMinor, choice.taxRate);
  await db().transaction(async (tx) => {
    await tx.execute(sql`
      update commerce.subscription_lines set
        variant_id = ${choice.variantId}::uuid, selling_plan_id = ${choice.sellingPlanId}::uuid, sku = ${choice.sku}, title = ${choice.title},
        quantity = 1, unit_price_minor = ${choice.priceMinor}, total_minor = ${choice.priceMinor},
        tax_rate = ${choice.taxRate}, tax_code = ${choice.taxCode}
      where store_id = ${storeId}::uuid and subscription_id = ${subscriptionId}::uuid
    `);
    await tx.execute(sql`
      update commerce.subscriptions set
        interval = ${choice.interval}::commerce.plan_interval, interval_count = ${choice.intervalCount},
        subtotal_minor = ${choice.priceMinor}, shipping_minor = 0, total_minor = ${choice.priceMinor}, tax_minor = ${tax},
        cancel_at_period_end = false, cancel_at = null,
        current_period_end = coalesce(${periodEnd}::timestamptz, current_period_end), updated_at = now()
      where store_id = ${storeId}::uuid and id = ${subscriptionId}::uuid
    `);
  });
  await logChange(storeId, c.firstOrderId, "subscription.plan_changed", { from, to: choice.title, priceMinor: choice.priceMinor }, actor);
  const fresh = await getSubscription(storeId, subscriptionId);
  return fresh ? { ok: true, subscription: fresh, changed: true, when: "now" } : { ok: false, problem: "not_found" };
}

const ID_ROW = z.object({ id: col.uuid });

const PLAN_SUB_ROW = z.object({
  id: col.uuid,
  provider_account: col.textOrNull,
  market_code: col.text,
  currency: col.currency,
  locale: col.text,
  email: col.text,
  customer_id: z.string().nullable(),
  billing_address: z.unknown(),
  digital_consent_at: z.union([z.date(), z.string()]).nullable(),
});

/**
 * A plan change's prorated invoice was paid (Stripe's `subscription_update`, D921): an order for what was charged, the new plan's line at
 * the rest of the period's price, the old plan's unused part as its discount. Once per invoice; nothing for one that charged nothing (a
 * downgrade's credit waits in the customer's balance for the next renewal, which shows it as that renewal's discount).
 */
export async function recordPlanChange(storeId: string, invoice: Stripe.Invoice): Promise<string | null> {
  if (invoice.billing_reason !== "subscription_update" || !invoice.id || (invoice.amount_paid ?? 0) <= 0) return null;
  const reference = typeof invoice.parent?.subscription_details?.subscription === "string"
    ? invoice.parent.subscription_details.subscription
    : invoice.parent?.subscription_details?.subscription?.id;
  if (!reference) return null;
  const invoiceId = invoice.id;
  const amounts = (invoice.lines?.data ?? []).map((line) => line.amount);
  const money = prorationOrder(amounts, invoice.amount_paid);

  return db().transaction(async (tx) => {
    const [sub] = await typedRows(PLAN_SUB_ROW, sql`
      select s.id, s.provider_account, s.market_code, s.currency, s.locale, s.email, s.customer_id, o.billing_address, o.digital_consent_at
      from commerce.subscriptions s
      join commerce.orders o on o.store_id = s.store_id and o.id = s.first_order_id
      where s.store_id = ${storeId}::uuid and s.provider = 'stripe' and s.provider_reference = ${reference}
      for update of s
    `, tx);
    if (!sub) return null;
    const [done] = await typedRows(z.object({ order_id: col.uuid }), sql`
      select order_id from commerce.payments where store_id = ${storeId}::uuid and provider = 'stripe' and provider_reference = ${invoiceId}
    `, tx);
    if (done) return done.order_id;
    const [line] = await typedRows(z.object({ id: col.uuid, tax_rate: col.decimal }), sql`
      select l.id, l.tax_rate from commerce.subscription_lines l where l.store_id = ${storeId}::uuid and l.subscription_id = ${sub.id}::uuid limit 1
    `, tx);
    if (!line) return null;
    const rate = line.tax_rate;
    const tax = vatIncluded(money.totalMinor, rate);
    const { orderId } = await insertOrder(tx, {
      storeId,
      marketCode: sub.market_code,
      currency: sub.currency,
      locale: sub.locale,
      email: sub.email,
      subtotalMinor: money.grossMinor,
      shippingMinor: 0,
      discountMinor: money.discountMinor,
      taxMinor: tax,
      totalMinor: money.totalMinor,
      billingAddress: (sub.billing_address ?? {}) as Record<string, unknown>,
      shippingAddress: {},
      digitalConsentAt: sub.digital_consent_at ? new Date(sub.digital_consent_at).toISOString() : null,
      subscriptionId: sub.id,
      customerId: sub.customer_id,
      returnCostPayer: null,
      standardShippingMinor: null,
      shippingTaxRate: null,
    });
    await tx.execute(sql`
      insert into commerce.order_lines (
        store_id, order_id, variant_id, sku, title, quantity, unit_price_minor, discount_minor,
        total_minor, tax_minor, tax_rate, tax_code, withdrawal_exclusion, delivery,
        selling_plan_id, plan_interval, plan_interval_count
      )
      select l.store_id, ${orderId}::uuid, l.variant_id, l.sku, l.title, 1, ${money.grossMinor}, ${money.discountMinor},
             ${money.totalMinor}, ${tax}, l.tax_rate, l.tax_code, 'none'::commerce.withdrawal_exclusion, l.delivery,
             l.selling_plan_id, s.interval, s.interval_count
      from commerce.subscription_lines l
      join commerce.subscriptions s on s.store_id = l.store_id and s.id = l.subscription_id
      where l.store_id = ${storeId}::uuid and l.id = ${line.id}::uuid
    `);
    await tx.execute(sql`
      insert into commerce.payments (store_id, order_id, provider, provider_reference, provider_account, amount_minor, currency, status)
      values (${storeId}::uuid, ${orderId}::uuid, 'stripe', ${invoiceId}, ${sub.provider_account}, ${money.totalMinor}, ${sub.currency}, 'captured')
    `);
    await tx.execute(sql`
      insert into commerce.order_events (store_id, order_id, type, data, actor)
      values (${storeId}::uuid, ${orderId}::uuid, 'subscription.plan_changed', ${JSON.stringify({ invoice: invoiceId })}::jsonb, 'stripe')
    `);
    await tx.execute(sql`select commerce.complete_order_payment(${orderId}::uuid, ${invoiceId})`);
    return orderId;
  });
}

/**
 * A paid plan started (D921): the subscriber's free plans in the same store end at once, so one plan runs. Matched by the customer, or by
 * the email when the free one has no customer.
 */
export async function endFreePlansOf(storeId: string, subscriptionId: string): Promise<void> {
  const rows = await typedRows(ID_ROW, sql`
    select other.id
    from commerce.subscriptions s
    join commerce.subscriptions other on other.store_id = s.store_id and other.id <> s.id and other.provider = 'none'
      and other.status in ('active', 'paused', 'past_due')
      and ((s.customer_id is not null and other.customer_id = s.customer_id) or lower(other.email) = lower(s.email))
    where s.store_id = ${storeId}::uuid and s.id = ${subscriptionId}::uuid and s.provider = 'stripe'
      and exists (
        select 1 from commerce.subscription_lines l join commerce.product_variants v on v.store_id = l.store_id and v.id = l.variant_id
        join commerce.products p on p.store_id = v.store_id and p.id = v.product_id and p.kind = 'plan'
        where l.store_id = s.store_id and l.subscription_id = s.id
      )
      and exists (
        select 1 from commerce.subscription_lines l join commerce.product_variants v on v.store_id = l.store_id and v.id = l.variant_id
        join commerce.products p on p.store_id = v.store_id and p.id = v.product_id and p.kind = 'plan'
        where l.store_id = other.store_id and l.subscription_id = other.id
      )
  `);
  for (const row of rows) await changeSubscription(storeId, row.id, "cancel", { actor: "shopper" });
}

/**
 * A running paid plan of the store's for this customer or email (D921): checkout of another plan is refused while it runs, as changing
 * plan is the way (no second subscription charged beside the first). Its id, or null.
 */
export async function runningPaidPlan(storeId: string, who: { customerId?: string; email?: string }): Promise<string | null> {
  const match = who.customerId ? sql`s.customer_id = ${who.customerId}::uuid` : who.email ? sql`lower(s.email) = lower(${who.email})` : null;
  if (!match) return null;
  const [row] = await typedRows(ID_ROW, sql`
    select s.id from commerce.subscriptions s
    where s.store_id = ${storeId}::uuid and ${match} and s.provider = 'stripe'
      and s.status in ('active', 'paused', 'past_due') and s.cancelled_at is null
      and exists (
        select 1 from commerce.subscription_lines l join commerce.product_variants v on v.store_id = l.store_id and v.id = l.variant_id
        join commerce.products p on p.store_id = v.store_id and p.id = v.product_id and p.kind = 'plan'
        where l.store_id = s.store_id and l.subscription_id = s.id
      )
    limit 1
  `);
  return row ? row.id : null;
}
