import { sql } from "drizzle-orm";
import type Stripe from "stripe";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { toMarket } from "@/lib/markets";

type Row = Record<string, unknown>;

/**
 * Changing a running plan (D921): Plus to Pro at once and prorated, monthly to yearly, down to Free at the period's end, a declined charge
 * leaving the plan as it was; the prorated invoice as an order, a downgrade's credit as the next renewal's discount, a free plan ending
 * when a paid one starts, and no second paid plan for a signed-in customer. Stripe is a stand-in on the store's account.
 */
const fake = vi.hoisted(() => {
  const calls: { method: string; params: Record<string, unknown> }[] = [];
  let products = 0;
  const state = {
    id: "",
    status: "active",
    metadata: {} as Record<string, string>,
    cancel_at_period_end: false,
    cancel_at: null as number | null,
    pause_collection: null as { behavior: string; resumes_at: number | null } | null,
    trial_end: null as number | null,
    ended_at: null as number | null,
    items: { data: [] as { id: string; quantity: number; current_period_end: number; price: Record<string, unknown> }[] },
  };
  let decline = false;
  const client = {
    subscriptions: {
      retrieve: async (id: string, params: Record<string, unknown>) => {
        calls.push({ method: "retrieve", params: { id, ...params } });
        return structuredClone(state);
      },
      update: async (_id: string, params: Record<string, unknown>, options: { stripeAccount?: string }) => {
        if (!options?.stripeAccount) throw new Error("no connected account");
        calls.push({ method: "update", params });
        if (decline && params.items) throw Object.assign(new Error("Your card was declined."), { type: "StripeCardError", code: "card_declined" });
        if ("cancel_at_period_end" in params) {
          state.cancel_at_period_end = Boolean(params.cancel_at_period_end);
          state.cancel_at = null;
        }
        if (params.items) {
          const yearly = (params.items as Record<string, unknown>[]).some(
            (item) => (item.price_data as { recurring?: { interval?: string } } | undefined)?.recurring?.interval === "year",
          );
          const periodEnd = yearly ? Math.floor(Date.now() / 1000) + 365 * 86_400 : (state.items.data[0]?.current_period_end ?? 0);
          state.items.data = (params.items as Record<string, unknown>[])
            .filter((item) => !item.deleted)
            .map((item, i) => ({
              id: `si_new_${calls.length}_${i}`,
              quantity: Number(item.quantity),
              current_period_end: periodEnd,
              price: { unit_amount: (item.price_data as Record<string, unknown>).unit_amount, product: { id: String((item.price_data as Record<string, unknown>).product), name: "", deleted: false } },
            }));
        }
        return structuredClone(state);
      },
      cancel: async () => {
        calls.push({ method: "cancel", params: {} });
        state.status = "canceled";
        return structuredClone(state);
      },
    },
    products: {
      create: async (params: { name: string }) => {
        calls.push({ method: "products.create", params });
        return { id: `prod_${++products}`, name: params.name };
      },
    },
  };
  return { client, calls, state, setDecline: (value: boolean) => (decline = value) };
});

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));
vi.mock("./stripe", () => ({ platformStripe: () => fake.client, WEBHOOK_EVENTS: [] }));

const { placeOrder } = await import("./checkout");
const { applySession } = await import("./stripe-webhooks");
const { changePlan, planChoices, recordPlanChange } = await import("./plan-changes");
const { getSubscription, renewSubscription, syncSubscription } = await import("./subscriptions");

const run = Date.now().toString(36);
const no = toMarket({ code: "NO", currency: "NOK", defaultLocale: "nb-NO" });
const accountId = `acct_plan${run}`;
const DAY = 86_400;
let storeId: string;
let customerId: string;
/** Each plan option: its variant and its purchase option, by SKU. */
const options = new Map<string, { variant: string; plan: string }>();

beforeAll(async () => {
  const [request] = await db().execute<Row>(sql`
    insert into commerce.access_requests (email, name, store_name) values (${`plan-${run}@example.com`}, 'Test', 'Test') returning id
  `);
  const [store] = await db().execute<Row>(sql`select commerce.approve_access_request(${String(request.id)}::uuid, ${`plan-${run}`}, 'Test', null) as id`);
  storeId = String(store.id);
  await db().execute(sql`update commerce.stores set features = features || array['subscriptions']::text[] where id = ${storeId}::uuid`);
  await db().execute(sql`
    insert into commerce.stripe_accounts (store_id, mode, account_id, card_payments, requirements_due)
    values (${storeId}::uuid, 'test', ${accountId}, 'active', false)
  `);
  const [category] = await db().execute<Row>(sql`
    insert into commerce.terms (store_id, content_type, kind, slug, name) values (${storeId}::uuid, 'product', 'category', 'life', 'Life') returning id
  `);
  const [other] = await db().execute<Row>(sql`
    insert into commerce.terms (store_id, content_type, kind, slug, name) values (${storeId}::uuid, 'product', 'category', 'running', 'Running') returning id
  `);
  // Free, Plus and Pro in the Life family (monthly and yearly), and a plan of another family.
  const plans: [string, string, string, [string, string, number][]][] = [
    ["free", "Free", String(category.id), [["plan-free", "month", 0]]],
    ["plus", "Plus", String(category.id), [["plus-monthly", "month", 19900], ["plus-yearly", "year", 199000]]],
    ["pro", "Pro", String(category.id), [["pro-monthly", "month", 29900], ["pro-yearly", "year", 299000]]],
    ["runner", "Runner", String(other.id), [["runner-monthly", "month", 5000]]],
  ];
  for (const [handle, title, term, variants] of plans) {
    await db().transaction(async (tx) => {
      const [product] = await tx.execute<Row>(sql`
        insert into commerce.products (store_id, handle, tax_code, kind, status, subscription_only, delivery)
        values (${storeId}::uuid, ${handle}, 'txcd_10103000', 'plan', 'draft', true, 'service') returning id
      `);
      await tx.execute(sql`insert into commerce.product_translations (store_id, product_id, locale, title) values (${storeId}::uuid, ${String(product.id)}::uuid, 'nb-NO', ${title})`);
      await tx.execute(sql`insert into commerce.product_terms (store_id, product_id, term_id) values (${storeId}::uuid, ${String(product.id)}::uuid, ${term}::uuid)`);
      for (const [i, [sku, interval, price]] of variants.entries()) {
        const [variant] = await tx.execute<Row>(sql`
          insert into commerce.product_variants (store_id, product_id, sku, delivery, options)
          values (${storeId}::uuid, ${String(product.id)}::uuid, ${sku}, 'service', ${JSON.stringify(variants.length > 1 ? { Periode: interval === "year" ? "Årlig" : "Månedlig" } : {})}::jsonb)
          returning id
        `);
        const [plan] = await tx.execute<Row>(sql`
          insert into commerce.selling_plans (store_id, product_id, variant_id, interval, interval_count, discount_percent, position)
          values (${storeId}::uuid, ${String(product.id)}::uuid, ${String(variant.id)}::uuid, ${interval}, 1, 0, ${i}) returning id
        `);
        options.set(sku, { variant: String(variant.id), plan: String(plan.id) });
        await tx.execute(sql`select commerce.set_price(${String(variant.id)}::uuid, 'NO', ${price})`);
      }
      // Published once it has its title, options and prices.
      await tx.execute(sql`update commerce.products set status = 'active' where id = ${String(product.id)}::uuid`);
    });
  }
  const [customer] = await db().execute<Row>(sql`
    insert into commerce.customers (store_id, email) values (${storeId}::uuid, ${`kari-${run}@example.com`}) returning id
  `);
  customerId = String(customer.id);
});

afterAll(async () => {
  await closeDb();
});

async function cart(sku: string): Promise<string> {
  const [row] = await db().execute<Row>(sql`
    insert into commerce.carts (store_id, market_code, currency, locale, expires_at)
    values (${storeId}::uuid, 'NO', 'NOK', 'nb-NO', now() + interval '1 day') returning id
  `);
  await db().execute(sql`
    insert into commerce.cart_lines (store_id, cart_id, variant_id, quantity, selling_plan_id)
    values (${storeId}::uuid, ${String(row.id)}::uuid, ${options.get(sku)!.variant}::uuid, 1, ${options.get(sku)!.plan}::uuid)
  `);
  return String(row.id);
}

/** Buys a plan and starts it as Stripe would: the order paid, the subscription on the store's account. */
async function subscribe(sku: string, reference: string): Promise<string> {
  const result = await placeOrder({ storeId, market: no }, await cart(sku), { subscription: true }, { customerId });
  if (!result.ok) throw new Error(result.problem);
  const subscriptionId = result.order.subscription!.id;
  const session = `cs_${reference}`;
  await db().execute(sql`
    insert into commerce.payments (store_id, order_id, provider, provider_reference, provider_account, amount_minor, currency)
    values (${storeId}::uuid, ${result.order.orderId}::uuid, 'stripe', ${session}, ${accountId}, ${result.order.totalMinor}, 'NOK')
  `);
  await applySession(storeId, {
    id: session,
    object: "checkout.session",
    mode: "subscription",
    status: "complete",
    payment_status: "paid",
    subscription: reference,
    customer_details: { email: `kari-${run}@example.com`, name: "Kari Nordmann", address: { country: "NO" } },
  } as unknown as Stripe.Checkout.Session);
  Object.assign(fake.state, { id: reference, status: "active", metadata: { subscription_id: subscriptionId }, cancel_at_period_end: false });
  fake.state.items.data = [
    { id: "si_plan", quantity: 1, current_period_end: Math.floor(Date.now() / 1000) + 15 * DAY, price: { product: { id: "prod_plus", name: "Plus (Månedlig)", deleted: false } } },
  ];
  await syncSubscription(storeId, structuredClone(fake.state) as unknown as Stripe.Subscription);
  return subscriptionId;
}

const lastUpdate = () => fake.calls.filter((c) => c.method === "update").at(-1)!.params;

describe("changing a running plan", () => {
  let subscriptionId: string;
  const reference = `sub_plan_${run}`;

  beforeAll(async () => {
    subscriptionId = await subscribe("plus-monthly", reference);
  });

  it("offers the family's other plans and periods, never another family's", async () => {
    const choices = await planChoices(storeId, subscriptionId);
    expect(choices.map((c) => [c.sku, c.current, c.free])).toEqual([
      ["plan-free", false, true],
      ["plus-monthly", true, false],
      ["pro-monthly", false, false],
      ["plus-yearly", false, false],
      ["pro-yearly", false, false],
    ]);
    expect(choices.find((c) => c.sku === "pro-monthly")).toMatchObject({ title: "Pro (Månedlig)", priceMinor: 29900, interval: "month" });
  });

  it("moves Plus to Pro at once: Stripe swaps the price, prorates and invoices now, and the plan is Pro", async () => {
    const pro = options.get("pro-monthly")!;
    const result = await changePlan(storeId, subscriptionId, { variantId: pro.variant, sellingPlanId: pro.plan });
    expect(result).toMatchObject({ ok: true, changed: true, when: "now" });
    const update = lastUpdate();
    expect(update).toMatchObject({ proration_behavior: "always_invoice", payment_behavior: "error_if_incomplete", cancel_at_period_end: false });
    expect(update.items).toEqual([
      { id: "si_plan", deleted: true },
      { quantity: 1, price_data: expect.objectContaining({ currency: "nok", unit_amount: 29900, recurring: { interval: "month", interval_count: 1 } }) },
    ]);
    const sub = await getSubscription(storeId, subscriptionId);
    expect(sub).toMatchObject({ totalMinor: 29900, interval: "month" });
    expect(sub!.lines).toEqual([expect.objectContaining({ sku: "pro-monthly", title: "Pro (Månedlig)", unitPriceMinor: 29900 })]);
  });

  it("books the prorated invoice as an order: Pro's charge, less Plus's unused part, paid once", async () => {
    const invoice = {
      id: `in_upgrade_${run}`,
      billing_reason: "subscription_update",
      amount_paid: 5000,
      parent: { subscription_details: { subscription: reference } },
      lines: { data: [{ amount: 14950 }, { amount: -9950 }] },
    } as unknown as Stripe.Invoice;
    const orderId = await recordPlanChange(storeId, invoice);
    expect(orderId).toBeTruthy();
    expect(await recordPlanChange(storeId, invoice)).toBe(orderId);
    const [order] = await db().execute<Row>(sql`select subtotal_minor, discount_minor, total_minor, status from commerce.orders where id = ${orderId}::uuid`);
    expect(order).toMatchObject({ subtotal_minor: "14950", discount_minor: "9950", total_minor: "5000" });
    const lines = await db().execute<Row>(sql`select sku, unit_price_minor, discount_minor, total_minor from commerce.order_lines where order_id = ${orderId}::uuid`);
    expect(lines).toEqual([{ sku: "pro-monthly", unit_price_minor: "14950", discount_minor: "9950", total_minor: "5000" }]);
    const [payment] = await db().execute<Row>(sql`select amount_minor, status from commerce.payments where order_id = ${orderId}::uuid`);
    expect(payment).toMatchObject({ amount_minor: "5000", status: "captured" });
  });

  it("shows a downgrade's credit as the next renewal's discount, and records what was charged", async () => {
    const plus = options.get("plus-monthly")!;
    expect(await changePlan(storeId, subscriptionId, { variantId: plus.variant, sellingPlanId: plus.plan })).toMatchObject({ ok: true, when: "now" });
    const orderId = await renewSubscription(storeId, {
      id: `in_renewal_${run}`,
      billing_reason: "subscription_cycle",
      total: 19900,
      amount_due: 9950,
      amount_paid: 9950,
      starting_balance: -9950,
      parent: { subscription_details: { subscription: reference } },
      lines: { data: [{ period: { end: Math.floor(Date.now() / 1000) + 45 * DAY } }] },
    } as unknown as Stripe.Invoice);
    const [order] = await db().execute<Row>(sql`select discount_minor, total_minor from commerce.orders where id = ${orderId}::uuid`);
    expect(order).toMatchObject({ discount_minor: "9950", total_minor: "9950" });
    const [line] = await db().execute<Row>(sql`select discount_minor, total_minor from commerce.order_lines where order_id = ${orderId}::uuid`);
    expect(line).toMatchObject({ discount_minor: "9950", total_minor: "9950" });
    const [payment] = await db().execute<Row>(sql`select amount_minor from commerce.payments where order_id = ${orderId}::uuid`);
    expect(payment).toMatchObject({ amount_minor: "9950" });
  });

  it("leaves the plan as it was when the card is declined", async () => {
    fake.setDecline(true);
    const pro = options.get("pro-monthly")!;
    const result = await changePlan(storeId, subscriptionId, { variantId: pro.variant, sellingPlanId: pro.plan });
    fake.setDecline(false);
    expect(result).toEqual({ ok: false, problem: "payment" });
    expect((await getSubscription(storeId, subscriptionId))!.lines[0]).toMatchObject({ sku: "plus-monthly" });
  });

  it("moves to yearly on a new period", async () => {
    const yearly = options.get("plus-yearly")!;
    expect(await changePlan(storeId, subscriptionId, { variantId: yearly.variant, sellingPlanId: yearly.plan })).toMatchObject({ ok: true, when: "now" });
    const sub = await getSubscription(storeId, subscriptionId);
    expect(sub).toMatchObject({ interval: "year", totalMinor: 199000 });
    expect(new Date(sub!.currentPeriodEnd!).getTime()).toBeGreaterThan(Date.now() + 300 * DAY * 1000);
  });

  it("refuses another family's plan and a second paid plan for the signed-in customer", async () => {
    const runner = options.get("runner-monthly")!;
    expect(await changePlan(storeId, subscriptionId, { variantId: runner.variant, sellingPlanId: runner.plan })).toEqual({ ok: false, problem: "invalid" });
    const again = await placeOrder({ storeId, market: no }, await cart("pro-monthly"), { subscription: true }, { customerId });
    expect(again).toEqual({ ok: false, problem: "has_plan" });
  });

  it("goes down to Free at the period's end, as a cancellation", async () => {
    const free = options.get("plan-free")!;
    const result = await changePlan(storeId, subscriptionId, { variantId: free.variant, sellingPlanId: free.plan });
    expect(result).toMatchObject({ ok: true, when: "period_end" });
    expect(lastUpdate()).toMatchObject({ cancel_at_period_end: true });
    expect((await getSubscription(storeId, subscriptionId))!.endsAt).not.toBeNull();
  });
});
