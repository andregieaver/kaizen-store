import { randomBytes } from "node:crypto";

import { sql } from "drizzle-orm";
import type Stripe from "stripe";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { toMarket } from "@/lib/markets";

type Row = Record<string, unknown>;

/**
 * Access in the store's own app (D922): a hand-off from the app marks the cart, the order and the subscription with the app's reference;
 * the subscription's access is queued to the app's endpoint as it starts, changes plan, fails a payment and ends, and never to an
 * owner's endpoint; the app reads it by its reference or the subscription's id, for its own plans only. Stripe is a stand-in.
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

process.env.SETTINGS_ENCRYPTION_KEY ??= randomBytes(32).toString("base64");

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));
vi.mock("./stripe", () => ({ platformStripe: () => fake.client, WEBHOOK_EVENTS: [] }));

const { placeOrder } = await import("./checkout");
const { applySession } = await import("./stripe-webhooks");
const { changePlan } = await import("./plan-changes");
const { syncSubscription } = await import("./subscriptions");
const apps = await import("./store-apps");
const { encryptSecret } = await import("@/lib/secret-box");
const { handoffSignature } = await import("@/lib/access-handoff");

const run = Date.now().toString(36);
const no = toMarket({ code: "NO", currency: "NOK", defaultLocale: "nb-NO" });
const accountId = `acct_app${run}`;
const DAY = 86_400;
let storeId: string;
let customerId: string;
/** Each plan option: its variant and its purchase option, by SKU. */
const options = new Map<string, { variant: string; plan: string }>();

beforeAll(async () => {
  const [request] = await db().execute<Row>(sql`
    insert into commerce.access_requests (email, name, store_name) values (${`app-${run}@example.com`}, 'Test', 'Test') returning id
  `);
  const [store] = await db().execute<Row>(sql`select commerce.approve_access_request(${String(request.id)}::uuid, ${`app-${run}`}, 'Test', null) as id`);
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
async function subscribe(cartId: string, reference: string): Promise<string> {
  const result = await placeOrder({ storeId, market: no }, cartId, { subscription: true }, { customerId });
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


const productOf = async (handle: string) =>
  String((await db().execute<Row>(sql`select id from commerce.products where store_id = ${storeId}::uuid and handle = ${handle}`))[0].id);

/** What is queued for an endpoint, oldest first. */
const queued = async (endpointId: string) =>
  (await db().execute<Row>(sql`select event, subject_id from commerce.integration_deliveries where endpoint_id = ${endpointId}::uuid order by created_at, id`)).map(
    (r) => `${String(r.event)}:${String(r.subject_id)}`,
  );

describe("access in the store's own app", () => {
  const secret = `whsec_${run}`;
  const ref = `life-user-${run}`;
  const reference = `sub_app_${run}`;
  let appId: string;
  let endpointId: string;
  let ownerEndpointId: string;
  let subscriptionId: string;

  beforeAll(async () => {
    const key = Buffer.from(process.env.SETTINGS_ENCRYPTION_KEY!, "base64");
    const [app] = await db().execute<Row>(sql`
      insert into commerce.store_apps (store_id, name, app_url, app_paths) values (${storeId}::uuid, 'Kaizena Life', 'https://app.example.com', '{/app}') returning id
    `);
    appId = String(app.id);
    const [endpoint] = await db().execute<Row>(sql`
      insert into commerce.webhook_endpoints (store_id, name, url_encrypted, hint, secret_encrypted, topics, store_app_id)
      values (${storeId}::uuid, 'Kaizena Life', ${encryptSecret("https://app.example.com/api/flow", key)}, 'app.example.com/…', ${encryptSecret(secret, key)},
        '{access.granted,access.changed,access.ended}', ${appId}::uuid)
      returning id
    `);
    endpointId = String(endpoint.id);
    // An owner's own endpoint that asks for every subscription event: it is never sent access.
    const [owner] = await db().execute<Row>(sql`
      insert into commerce.webhook_endpoints (store_id, name, url_encrypted, hint, secret_encrypted, topics)
      values (${storeId}::uuid, 'Zap', ${encryptSecret("https://hooks.example.com/x", key)}, 'hooks.example.com/…', ${encryptSecret("whsec_o", key)},
        '{subscription.started,subscription.cancelled,access.granted}')
      returning id
    `);
    ownerEndpointId = String(owner.id);
    for (const handle of ["plus", "pro"]) {
      await db().execute(sql`insert into commerce.plan_apps (store_id, product_id, app_id) values (${storeId}::uuid, ${await productOf(handle)}::uuid, ${appId}::uuid)`);
    }
  });

  it("takes a hand-off signed with the app's secret, and refuses one that is not or has run out", async () => {
    const ts = Math.floor(Date.now() / 1000);
    const good = { app: appId, ref, ts: String(ts), sig: handoffSignature(secret, appId, ref, ts) };
    expect(await apps.checkedHandoff(storeId, good)).toMatchObject({ appId, ref, appName: "Kaizena Life", appUrl: "https://app.example.com" });
    expect(await apps.checkedHandoff(storeId, { ...good, sig: handoffSignature("whsec_other", appId, ref, ts) })).toBeNull();
    expect(await apps.checkedHandoff(storeId, { ...good, ref: "someone-else" })).toBeNull();
    const old = ts - 3600;
    expect(await apps.checkedHandoff(storeId, { ...good, ts: String(old), sig: handoffSignature(secret, appId, ref, old) })).toBeNull();
  });

  it("carries the app's reference from the cart into the order and the subscription, and gives access when it is paid", async () => {
    const cartId = await cart("pro-monthly");
    await apps.markCartForApp(storeId, cartId, { appId, ref });
    subscriptionId = await subscribe(cartId, reference);
    const [sub] = await db().execute<Row>(sql`select app_id, app_ref, first_order_id from commerce.subscriptions where id = ${subscriptionId}::uuid`);
    expect(sub).toMatchObject({ app_id: appId, app_ref: ref });
    const [order] = await db().execute<Row>(sql`select app_id, app_ref from commerce.orders where id = ${String(sub.first_order_id)}::uuid`);
    expect(order).toMatchObject({ app_id: appId, app_ref: ref });
    expect(await queued(endpointId)).toEqual([`access.granted:${subscriptionId}`]);
    expect((await queued(ownerEndpointId)).filter((e) => e.startsWith("access."))).toEqual([]);
  });

  it("answers the access as the app sees it: by the subscription's id, by its reference, and the page of who has access", async () => {
    const access = await apps.accessFor(storeId, appId, subscriptionId);
    expect(access).toMatchObject({ id: subscriptionId, ref, active: true, state: "active", renews: true, plan: { handle: "pro", sku: "pro-monthly", interval: "month", interval_count: 1 } });
    expect(access!.until).toBeTruthy();
    const page = await apps.accessList(storeId, appId, { ref }, { where: sql`true`, limit: 10 });
    expect(page.map((r) => r.access.id)).toEqual([subscriptionId]);
    expect(await apps.accessList(storeId, appId, { ref: "nobody" }, { where: sql`true`, limit: 10 })).toEqual([]);
    expect(await apps.accessForEndpoint(storeId, endpointId, subscriptionId)).toMatchObject({ access: { id: subscriptionId, ref } });
    // An owner's endpoint is no app's: it is built no access.
    expect(await apps.accessForEndpoint(storeId, ownerEndpointId, subscriptionId)).toBeNull();
  });

  it("sends a subscriber with a paid plan to their subscription's page, and shows where the plan is used", async () => {
    const [sub] = await db().execute<Row>(sql`select manage_token from commerce.subscriptions where id = ${subscriptionId}::uuid`);
    expect(await apps.runningPlanPageOf(storeId, appId, ref)).toBe(String(sub.manage_token));
    expect(await apps.runningPlanPageOf(storeId, appId, "nobody")).toBeNull();
    expect(await apps.appOfSubscription(storeId, subscriptionId)).toEqual({ name: "Kaizena Life", url: "https://app.example.com" });
  });

  it("says a change of plan once, as changed, while the new plan is the app's too", async () => {
    await db().execute(sql`update commerce.integration_deliveries set status = 'delivered' where endpoint_id = ${endpointId}::uuid`);
    const plus = options.get("plus-monthly")!;
    expect(await changePlan(storeId, subscriptionId, { variantId: plus.variant, sellingPlanId: plus.plan })).toMatchObject({ ok: true, when: "now" });
    expect(await queued(endpointId)).toEqual([`access.granted:${subscriptionId}`, `access.changed:${subscriptionId}`]);
    expect(await apps.accessFor(storeId, appId, subscriptionId)).toMatchObject({ plan: { handle: "plus", sku: "plus-monthly" } });
  });

  it("ends access when a payment fails, and gives it again when it is paid", async () => {
    await db().execute(sql`update commerce.subscriptions set status = 'past_due' where id = ${subscriptionId}::uuid`);
    expect(await apps.accessFor(storeId, appId, subscriptionId)).toMatchObject({ active: false, state: "payment_due", until: null });
    await db().execute(sql`update commerce.subscriptions set status = 'active' where id = ${subscriptionId}::uuid`);
    expect((await queued(endpointId)).slice(-2)).toEqual([`access.ended:${subscriptionId}`, `access.granted:${subscriptionId}`]);
  });

  it("ends access in the app when the plan is no longer linked to it, and then says nothing of that plan", async () => {
    await db().execute(sql`update commerce.integration_deliveries set status = 'delivered' where endpoint_id = ${endpointId}::uuid`);
    const runner = options.get("runner-monthly")!;
    await db().execute(sql`update commerce.subscription_lines set variant_id = ${runner.variant}::uuid, selling_plan_id = ${runner.plan}::uuid where subscription_id = ${subscriptionId}::uuid`);
    expect((await queued(endpointId)).at(-1)).toBe(`access.ended:${subscriptionId}`);
    expect(await apps.accessFor(storeId, appId, subscriptionId)).toMatchObject({ active: false, state: "ended", plan: null });
    expect(await apps.accessFor(storeId, appId, subscriptionId, { linkedOnly: true })).toBeNull();
    expect(await apps.accessList(storeId, appId, { ref }, { where: sql`true`, limit: 10 })).toEqual([]);
  });

  it("is kept on the subscription when the app is removed, which takes its endpoint and links with it", async () => {
    await db().execute(sql`delete from commerce.store_apps where id = ${appId}::uuid`);
    const [sub] = await db().execute<Row>(sql`select app_id, app_ref from commerce.subscriptions where id = ${subscriptionId}::uuid`);
    expect(sub).toMatchObject({ app_id: null, app_ref: ref });
    expect(await db().execute(sql`select 1 from commerce.webhook_endpoints where id = ${endpointId}::uuid`)).toHaveLength(0);
    expect(await db().execute(sql`select 1 from commerce.plan_apps where app_id = ${appId}::uuid`)).toHaveLength(0);
  });
});

describe("purchases in the store's own app (D923)", () => {
  const ref = `life-buyer-${run}`;
  let appId: string;
  let endpointId: string;
  let ownerEndpointId: string;
  let creditsProduct: string;
  /** A one-off product's variants, by SKU. */
  const variants = new Map<string, string>();

  beforeAll(async () => {
    const key = Buffer.from(process.env.SETTINGS_ENCRYPTION_KEY!, "base64");
    const [app] = await db().execute<Row>(sql`
      insert into commerce.store_apps (store_id, name, app_url) values (${storeId}::uuid, 'Kaizena Life', 'https://app.example.com') returning id
    `);
    appId = String(app.id);
    const [endpoint] = await db().execute<Row>(sql`
      insert into commerce.webhook_endpoints (store_id, name, url_encrypted, hint, secret_encrypted, topics, store_app_id)
      values (${storeId}::uuid, 'Kaizena Life', ${encryptSecret("https://app.example.com/api/flow", key)}, 'app.example.com/…', ${encryptSecret(`whsec_p${run}`, key)},
        '{access.granted,access.changed,access.ended,purchase.paid,purchase.refunded}', ${appId}::uuid)
      returning id
    `);
    endpointId = String(endpoint.id);
    // An owner's own endpoint that asks for orders: it gets order.paid, never a purchase.
    const [owner] = await db().execute<Row>(sql`
      insert into commerce.webhook_endpoints (store_id, name, url_encrypted, hint, secret_encrypted, topics)
      values (${storeId}::uuid, 'Orders', ${encryptSecret("https://hooks.example.com/o", key)}, 'hooks.example.com/…', ${encryptSecret("whsec_o2", key)},
        '{order.paid,order.refunded,purchase.paid}')
      returning id
    `);
    ownerEndpointId = String(owner.id);
    // AI credits, bought once (linked to the app), and a mug that is not.
    for (const [handle, title, skus] of [
      ["ai-credits", "AI-kreditter", [["AI-CREDITS-5", 5900], ["AI-CREDITS-10", 11900]]],
      ["mug", "Krus", [["MUG", 19900]]],
    ] as [string, string, [string, number][]][]) {
      await db().transaction(async (tx) => {
        const [product] = await tx.execute<Row>(sql`
          insert into commerce.products (store_id, handle, tax_code, status, delivery)
          values (${storeId}::uuid, ${handle}, 'txcd_10103000', 'draft', 'digital') returning id
        `);
        await tx.execute(sql`insert into commerce.product_translations (store_id, product_id, locale, title) values (${storeId}::uuid, ${String(product.id)}::uuid, 'nb-NO', ${title})`);
        await tx.execute(sql`insert into commerce.product_media (store_id, product_id, url) values (${storeId}::uuid, ${String(product.id)}::uuid, 'https://example.com/m.webp')`);
        for (const [sku, price] of skus) {
          const [variant] = await tx.execute<Row>(sql`
            insert into commerce.product_variants (store_id, product_id, sku, delivery, options)
            values (${storeId}::uuid, ${String(product.id)}::uuid, ${sku}, 'digital', ${JSON.stringify(skus.length > 1 ? { Beløp: sku } : {})}::jsonb)
            returning id
          `);
          variants.set(sku, String(variant.id));
          await tx.execute(sql`select commerce.set_price(${String(variant.id)}::uuid, 'NO', ${price})`);
        }
        await tx.execute(sql`update commerce.products set status = 'active' where id = ${String(product.id)}::uuid`);
        if (handle === "ai-credits") creditsProduct = String(product.id);
      });
    }
    await db().execute(sql`insert into commerce.plan_apps (store_id, product_id, app_id) values (${storeId}::uuid, ${creditsProduct}::uuid, ${appId}::uuid)`);
  });

  /** A cart of one-off lines, `[sku, quantity]`. */
  async function oneOffCart(lines: [string, number][]): Promise<string> {
    const [row] = await db().execute<Row>(sql`
      insert into commerce.carts (store_id, market_code, currency, locale, expires_at)
      values (${storeId}::uuid, 'NO', 'NOK', 'nb-NO', now() + interval '1 day') returning id
    `);
    for (const [sku, quantity] of lines) {
      await db().execute(sql`
        insert into commerce.cart_lines (store_id, cart_id, variant_id, quantity) values (${storeId}::uuid, ${String(row.id)}::uuid, ${variants.get(sku)!}::uuid, ${quantity})
      `);
    }
    return String(row.id);
  }

  /** Places the cart's order and pays it: its payment captured, the order paid. */
  async function buy(cartId: string): Promise<{ orderId: string; paymentId: string; totalMinor: number }> {
    const result = await placeOrder({ storeId, market: no }, cartId, { digital: true }, { customerId });
    if (!result.ok) throw new Error(result.problem);
    const { orderId, totalMinor } = result.order;
    await db().execute(sql`update commerce.orders set email = ${`kari-${run}@example.com`} where id = ${orderId}::uuid`);
    const [payment] = await db().execute<Row>(sql`
      insert into commerce.payments (store_id, order_id, provider, provider_reference, provider_account, amount_minor, currency, status)
      values (${storeId}::uuid, ${orderId}::uuid, 'stripe', ${`pi_${orderId.slice(0, 8)}`}, ${accountId}, ${totalMinor}, 'NOK', 'captured')
      returning id
    `);
    await db().execute(sql`update commerce.orders set status = 'paid' where id = ${orderId}::uuid`);
    return { orderId, paymentId: String(payment.id), totalMinor };
  }

  it("tells the app when its product is paid for, with the app's reference from the cart, and no one else", async () => {
    const cartId = await oneOffCart([["AI-CREDITS-5", 2], ["MUG", 1]]);
    await apps.markCartForApp(storeId, cartId, { appId, ref });
    const { orderId } = await buy(cartId);
    const [order] = await db().execute<Row>(sql`select app_id, app_ref from commerce.orders where id = ${orderId}::uuid`);
    expect(order).toMatchObject({ app_id: appId, app_ref: ref });
    expect(await queued(endpointId)).toEqual([`purchase.paid:${orderId}`]);
    expect((await queued(ownerEndpointId)).filter((q) => q.startsWith("purchase."))).toEqual([]);

    const sent = await apps.purchaseForEndpoint(storeId, endpointId, orderId);
    expect(sent?.purchase).toMatchObject({ id: orderId, ref, email: `kari-${run}@example.com`, currency: "NOK", refunded: 0 });
    expect(sent?.purchase.paid_at).toEqual(expect.any(String));
    // Only the app's product: the mug is the order's, not the app's.
    expect(sent?.purchase.lines).toEqual([
      expect.objectContaining({ product_id: creditsProduct, handle: "ai-credits", title: "AI-kreditter", sku: "AI-CREDITS-5", quantity: 2, total: 118 }),
    ]);
    expect(sent?.purchase.total).toBe(317);
    // Another app sees neither the lines nor the reference.
    const [other] = await db().execute<Row>(sql`insert into commerce.store_apps (store_id, name, app_url) values (${storeId}::uuid, 'Other', 'https://other.example.com') returning id`);
    expect(await apps.purchaseFor(storeId, String(other.id), orderId)).toBeNull();
    await db().execute(sql`delete from commerce.store_apps where id = ${String(other.id)}::uuid`);
  });

  it("tells the app of each refund that goes through, with what has been refunded so far", async () => {
    await db().execute(sql`update commerce.integration_deliveries set status = 'delivered' where endpoint_id = ${endpointId}::uuid`);
    const { orderId, paymentId, totalMinor } = await buy(await oneOffCart([["AI-CREDITS-10", 1]]));
    expect((await queued(endpointId)).at(-1)).toBe(`purchase.paid:${orderId}`);
    // Pending says nothing; succeeded does.
    const [refund] = await db().execute<Row>(sql`
      insert into commerce.refunds (store_id, payment_id, amount_minor, reason, provider_reference, status)
      values (${storeId}::uuid, ${paymentId}::uuid, ${totalMinor}, 'Angret', ${`re_${orderId.slice(0, 8)}`}, 'pending') returning id
    `);
    expect((await queued(endpointId)).at(-1)).toBe(`purchase.paid:${orderId}`);
    await db().execute(sql`update commerce.refunds set status = 'succeeded' where id = ${String(refund.id)}::uuid`);
    expect((await queued(endpointId)).at(-1)).toBe(`purchase.refunded:${orderId}`);
    expect((await apps.purchaseFor(storeId, appId, orderId))?.refunded).toBe(119);
    // No reference without a hand-off: the app matches by email.
    expect((await apps.purchaseFor(storeId, appId, orderId))?.ref).toBeNull();
  });

  it("says nothing of an order without the app's products, or of a product no longer linked", async () => {
    await db().execute(sql`update commerce.integration_deliveries set status = 'delivered' where endpoint_id = ${endpointId}::uuid`);
    const before = (await queued(endpointId)).length;
    await buy(await oneOffCart([["MUG", 1]]));
    await db().execute(sql`delete from commerce.plan_apps where app_id = ${appId}::uuid and product_id = ${creditsProduct}::uuid`);
    await buy(await oneOffCart([["AI-CREDITS-5", 1]]));
    expect(await queued(endpointId)).toHaveLength(before);
  });
});
