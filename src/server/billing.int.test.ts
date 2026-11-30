import { randomBytes } from "node:crypto";

import { sql } from "drizzle-orm";
import Stripe from "stripe";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { PAYMENT_CAPABILITIES } from "@/lib/payment-methods";
import { encryptSecret } from "@/lib/secret-box";

import type { Account } from "./auth";

type Row = Record<string, unknown>;

/** A stand-in for Kaizen's own Stripe account that records what it is asked. */
const fake = vi.hoisted(() => {
  let next = 0;
  // Unique per run, so the tests can run again on the same database.
  const tag = Date.now().toString(36);
  const id = (prefix: string) => `${prefix}_fake${tag}n${++next}`;
  const calls: { method: string; params: Record<string, unknown> }[] = [];
  const refuseUpdates = { on: false };
  const record =
    (method: string, make: (params: Record<string, unknown>) => Record<string, unknown>) =>
    async (...args: unknown[]) => {
      const params = (typeof args[0] === "string" ? { id: args[0], ...(args[1] as object) } : args[0]) as Record<
        string,
        unknown
      >;
      calls.push({ method, params });
      return make(params);
    };
  const subscription = (params: Record<string, unknown>, status = "active") => ({
    id: (params.id as string) ?? id("sub"),
    object: "subscription",
    status: params.trial_period_days ? "trialing" : status,
    cancel_at_period_end: Boolean(params.cancel_at_period_end),
    metadata: params.metadata ?? {},
    items: {
      data: [
        {
          id: "si_fake",
          price: { id: ((params.items as { price: string }[] | undefined)?.[0]?.price as string) ?? "price_unknown" },
          current_period_end: 1_800_000_000,
        },
      ],
    },
  });
  /** A plan invoice for the given Stripe account (D35). */
  const invoiceAccount = { id: "" };
  const invoice = (invoiceId: string, account: string) => ({
    id: invoiceId,
    number: "KZ-0001",
    status: "paid",
    total: 43625,
    amount_paid: 43625,
    currency: "nok",
    created: 1_790_000_000,
    due_date: null,
    status_transitions: { paid_at: 1_790_000_100 },
    period_start: 1_790_000_000,
    period_end: 1_792_600_000,
    hosted_invoice_url: "https://invoice.stripe.test/i/1",
    invoice_pdf: "https://invoice.stripe.test/i/1.pdf",
    customer_account: account,
    lines: { data: [{ description: "Kaizena Flow Standard", amount: 34900 }, { description: "MVA 25 %", amount: 8725 }] },
  });
  /** What the fake Checkout session hands back on return. */
  const sessions = { storeId: "", stripePrice: "" };
  const client = {
    products: {
      create: record("products.create", () => ({ id: id("prod") })),
      update: record("products.update", (p) => ({ id: p.id })),
    },
    prices: {
      create: record("prices.create", () => ({ id: id("price") })),
      update: record("prices.update", (p) => ({ id: p.id })),
    },
    taxRates: { create: record("taxRates.create", () => ({ id: id("txr") })) },
    invoices: {
      list: record("invoices.list", (p) => ({ data: [invoice("in_fake1", String(p.customer_account))] })),
      retrieve: record("invoices.retrieve", (p) => invoice(String(p.id), p.id === "in_other" ? "acct_someone_else" : invoiceAccount.id)),
    },
    billingPortal: {
      configurations: { create: record("portal.configurations.create", () => ({ id: id("bpc") })) },
      sessions: { create: record("portal.sessions.create", () => ({ url: "https://billing.stripe.test/session" })) },
    },
    checkout: {
      sessions: {
        create: record("checkout.sessions.create", () => ({ id: "cs_plan_1", url: "https://checkout.stripe.test/plan" })),
        retrieve: record("checkout.sessions.retrieve", (p) => ({
          id: p.id,
          metadata: { kaizen_store_id: sessions.storeId },
          subscription: subscription({
            id: `sub_checkout${tag}`,
            items: [{ price: sessions.stripePrice }],
            metadata: { kaizen_store_id: sessions.storeId },
          }),
        })),
      },
    },
    subscriptions: {
      create: record("subscriptions.create", (p) => subscription(p)),
      retrieve: record("subscriptions.retrieve", (p) => subscription(p)),
      update: record("subscriptions.update", (p) => subscription(p)),
      cancel: record("subscriptions.cancel", (p) => subscription(p, "canceled")),
    },
    v2: {
      core: {
        accounts: {
          // Like Stripe with its test values: verified at once.
          create: record("accounts.create", (p) => ({
            id: id("acct"),
            dashboard: p.dashboard,
            configuration: { merchant: { capabilities: { card_payments: { status: "active" } } } },
            requirements: { entries: [] },
          })),
          update: record("accounts.update", (p) => {
            if (refuseUpdates.on) throw new Error("Stripe said no");
            return { id: p.id };
          }),
          retrieve: record("accounts.retrieve", (p) => ({
            id: p.id,
            dashboard: "none",
            configuration: { merchant: { capabilities: { card_payments: { status: "active" } } } },
            requirements: { entries: [] },
          })),
        },
      },
    },
    paymentMethodConfigurations: {
      list: record("pmc.list", () => ({ data: [{ id: "pmc_child", is_default: true }] })),
      update: record("pmc.update", (p) => ({ id: p.id })),
    },
    accounts: {
      createExternalAccount: record("accounts.createExternalAccount", () => ({ id: id("ba") })),
    },
  };
  return { client, calls, sessions, tag, refuseUpdates, invoiceAccount };
});

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, refresh: () => {} }));
vi.mock("./stripe", async (importActual) => ({
  ...(await importActual<typeof import("./stripe")>()),
  platformStripe: (mode: string) => (mode === "test" ? fake.client : null),
  platformModes: () => ["test"],
}));
vi.mock("./stripe-keys", () => ({ platformModes: () => ["test"], platformPublishableKey: () => "pk_test_x", platformSecretKey: () => "sk_test_x" }));

const billing = await import("./billing");
const planReminders = await import("./plan-reminders");
const { POST: billingWebhook } = await import("@/app/api/stripe/billing/[mode]/route");

const run = Date.now().toString(36);
const slug = `billing-${run}`;
let storeId: string;
let admin: Account;

beforeAll(async () => {
  process.env.SETTINGS_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  const [account] = await db().execute<Row>(sql`
    insert into commerce.accounts (email, name, platform_admin) values (${`admin-${run}@example.com`}, 'Admin', true)
    returning id, email
  `);
  admin = { id: String(account.id), email: String(account.email), name: "Admin", platformAdmin: true };
  const [request] = await db().execute<Row>(sql`
    insert into commerce.access_requests (email, name, store_name)
    values (${`${slug}@example.com`}, 'Test', 'Billing test') returning id
  `);
  const [store] = await db().execute<Row>(sql`
    select commerce.approve_access_request(${String(request.id)}::uuid, ${slug}, 'Billing test', null) as id
  `);
  storeId = String(store.id);
  await db().execute(sql`update commerce.stores set country = 'NO' where id = ${storeId}::uuid`);
});

afterAll(async () => {
  await db().execute(sql`update commerce.platform_settings set sale_fee_bps = 0`);
  await closeDb();
});

const calls = (method: string) => fake.calls.filter((call) => call.method === method);

describe("plans", () => {
  let planId: string;

  it("creates a plan with its prices, and copies it to Stripe", async () => {
    const result = await billing.savePlan(admin, null, {
      name: `Basic ${run}`,
      description: "For new stores",
      saleFeeBps: 200,
      position: 1,
      active: true,
      prices: [
        { currency: "NOK", interval: "month", amountMinor: 29_900 },
        { currency: "NOK", interval: "year", amountMinor: 299_000 },
      ],
    });
    expect(result).toMatchObject({ ok: true, note: undefined });
    planId = result.planId as string;

    const plan = (await billing.listPlans()).find((p) => p.id === planId);
    expect(plan?.prices.filter((p) => p.active)).toHaveLength(2);
    expect(plan?.sync.test).toEqual({ synced: true, error: null });
    expect(calls("prices.create").map((c) => c.params)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          nickname: `Basic ${run} · NOK · monthly`,
          currency: "nok",
          unit_amount: 29_900,
          recurring: { interval: "month" },
          tax_behavior: "exclusive",
        }),
      ]),
    );
    const [vat] = await db().execute<Row>(sql`
      select stripe_id from commerce.stripe_sync where mode = 'test' and kind = 'tax_rate'
    `);
    expect(String(vat.stripe_id)).toMatch(/^txr_/);
  });

  it("turns a changed amount into a new price and switches the old one off", async () => {
    const before = calls("prices.create").length;
    await billing.savePlan(admin, planId, {
      name: `Basic ${run}`,
      description: "For new stores",
      saleFeeBps: 150,
      position: 1,
      active: true,
      prices: [{ currency: "NOK", interval: "month", amountMinor: 34_900 }],
    });
    const plan = (await billing.listPlans()).find((p) => p.id === planId);
    expect(plan?.saleFeeBps).toBe(150);
    expect(plan?.prices.filter((p) => p.active).map((p) => p.amountMinor)).toEqual([34_900]);
    expect(plan?.prices.filter((p) => !p.active)).toHaveLength(2);
    expect(calls("prices.create")).toHaveLength(before + 1);

    // Both old prices are switched off in Stripe, once: a later sync leaves them alone.
    const old = await db().execute<Row>(sql`
      select s.stripe_id from commerce.stripe_sync s
      join commerce.plan_prices pp on pp.id::text = s.local_id
      where s.mode = 'test' and s.kind = 'price' and pp.plan_id = ${planId}::uuid and not pp.active and s.archived
    `);
    const switchedOff = (id: unknown) =>
      calls("prices.update").filter((c) => c.params.id === id && c.params.active === false).length;
    expect(old.map((row) => switchedOff(row.stripe_id))).toEqual([1, 1]);
    await billing.syncPlans("test");
    expect(old.map((row) => switchedOff(row.stripe_id))).toEqual([1, 1]);
  });

  it("puts a store on a plan: its Stripe account is created, and it pays the plan's fee", async () => {
    await db().execute(sql`update commerce.platform_settings set sale_fee_bps = 300`);
    expect(await billing.storeFeeBps(storeId)).toBe(300);

    const plan = (await billing.listPlans()).find((p) => p.id === planId);
    const price = plan?.prices.find((p) => p.active);
    const result = await billing.assignPlan(admin, slug, price?.id as string, 14, "https://kaizen.test");
    expect(result).toEqual({ ok: true });

    // In test mode Kaizen sets up the store's test account itself, with
    // Stripe's test values: nothing is asked of the owner.
    expect(calls("accounts.create")).toHaveLength(1);
    expect(calls("accounts.create")[0].params).toMatchObject({
      dashboard: "none",
      identity: {
        country: "no",
        entity_type: "individual",
        // MobilePay asks for an org number: Stripe's test value that matches at once.
        business_details: { id_numbers: [{ type: "no_orgnr", value: "222222222" }] },
        individual: {
          date_of_birth: { day: 1, month: 1, year: 1901 },
          address: { line1: "address_full_match" },
        },
        attestations: { terms_of_service: { account: { date: expect.any(String), ip: "127.0.0.1" } } },
      },
      configuration: {
        merchant: {
          mcc: "5999",
          // Kaizen's payment methods (D23): cards, Klarna, Link and MobilePay.
          capabilities: {
            card_payments: { requested: true },
            klarna_payments: { requested: true },
            link_payments: { requested: true },
            mobilepay_payments: { requested: true },
          },
        },
      },
      defaults: {
        responsibilities: { fees_collector: "application", losses_collector: "application" },
        profile: { business_url: "https://accessible.stripe.com" },
      },
    });
    expect(calls("accounts.createExternalAccount")[0].params).toMatchObject({
      external_account: { object: "bank_account", country: "NO", account_number: "NO9386011117947" },
    });
    const created = calls("subscriptions.create")[0].params;
    expect(created).toMatchObject({
      customer_account: expect.stringMatching(/^acct_/),
      collection_method: "send_invoice",
      days_until_due: 14,
      trial_period_days: 14,
      default_tax_rates: [expect.stringMatching(/^txr_/)],
      metadata: { kaizen_store_id: storeId, kaizen_plan_id: planId, kaizen_price_id: price?.id },
    });

    const state = await billing.getStoreBilling(storeId);
    expect(state).toMatchObject({ planId, priceId: price?.id, status: "trialing", mode: "test", feeBps: 150 });
    expect(await billing.storeFeeBps(storeId)).toBe(150);
  });

  it("starts one subscription when the same store is put on a plan twice at once (code review FV11)", async () => {
    const [request] = await db().execute<Row>(sql`
      insert into commerce.access_requests (email, name, store_name) values (${`${slug}-twice@example.com`}, 'Test', 'Billing twice') returning id
    `);
    const [store] = await db().execute<Row>(sql`select commerce.approve_access_request(${String(request.id)}::uuid, ${`${slug}-twice`}, 'Billing twice', null) as id`);
    const twiceId = String(store.id);
    await db().execute(sql`update commerce.stores set country = 'NO' where id = ${twiceId}::uuid`);
    const price = (await billing.listPlans()).find((p) => p.id === planId)?.prices.find((p) => p.active);
    const startedFor = () => calls("subscriptions.create").filter((call) => (call.params.metadata as Record<string, unknown>)?.kaizen_store_id === twiceId);

    const accountsBefore = calls("accounts.create").length;
    // Two presses in flight together: the second waits for the first's lock, then finds its subscription and changes it.
    const results = await Promise.all([
      billing.assignPlan(admin, `${slug}-twice`, price?.id as string, 0, "https://kaizen.test"),
      billing.assignPlan(admin, `${slug}-twice`, price?.id as string, 0, "https://kaizen.test"),
    ]);
    expect(results).toEqual([{ ok: true }, { ok: true }]);
    expect(startedFor()).toHaveLength(1);
    // And one Stripe account for the store: the second call found the first one's.
    expect(calls("accounts.create").length - accountsBefore).toBe(1);
    expect((await billing.getStoreBilling(twiceId))?.planId).toBe(planId);
  });

  it("brings Kaizena Flow's own test account up to date instead of making another", async () => {
    const { ensureTestAccount } = await import("./connect");
    await db().execute(sql`
      update commerce.stripe_accounts set card_payments = 'pending' where store_id = ${storeId}::uuid and mode = 'test'
    `);
    const made = calls("accounts.create").length;
    // As at checkout: no owner at hand, so only Stripe's latest state is read.
    const result = await ensureTestAccount(storeId);
    expect(result).toMatchObject({ ok: true, ready: true });
    expect(calls("accounts.create")).toHaveLength(made);
    const [row] = await db().execute<Row>(sql`
      select card_payments, managed_by_kaizen, requirements from commerce.stripe_accounts
      where store_id = ${storeId}::uuid and mode = 'test'
    `);
    expect(row).toMatchObject({ card_payments: "active", managed_by_kaizen: true, requirements: [] });
  });

  it("asks for payment methods added since an account was made, once, and again after a refusal", async () => {
    const { ensureStorePaymentMethods } = await import("./connect");
    await db().execute(sql`
      update commerce.stripe_accounts set payment_methods_requested = '{card_payments}'
      where store_id = ${storeId}::uuid and mode = 'test'
    `);
    // Requests for capabilities, apart from other account updates.
    const capabilityRequests = () => calls("accounts.update").filter((c) => "configuration" in c.params);
    fake.refuseUpdates.on = true;
    await ensureStorePaymentMethods(storeId);
    fake.refuseUpdates.on = false;
    // Refused together, then each on its own (D291): nine missing, ten asks, none kept, so all are asked again.
    expect(capabilityRequests()).toHaveLength(10);

    await ensureStorePaymentMethods(storeId);
    await ensureStorePaymentMethods(storeId);
    const updates = capabilityRequests();
    expect(updates).toHaveLength(11);
    expect(updates.at(-1)?.params).toMatchObject({
      configuration: {
        merchant: {
          capabilities: {
            klarna_payments: { requested: true },
            link_payments: { requested: true },
            mobilepay_payments: { requested: true },
            ideal_payments: { requested: true },
            sepa_debit_payments: { requested: true },
          },
        },
      },
    });
    expect(updates.at(-1)?.params).not.toHaveProperty("configuration.merchant.capabilities.card_payments");
    const [row] = await db().execute<Row>(sql`
      select payment_methods_requested from commerce.stripe_accounts where store_id = ${storeId}::uuid and mode = 'test'
    `);
    expect(row.payment_methods_requested).toEqual(PAYMENT_CAPABILITIES);

    // Kaizen's own test account also gets the test org number MobilePay asks for …
    expect(calls("accounts.update").some((c) => JSON.stringify(c.params).includes('"no_orgnr"'))).toBe(true);
    // … and shows the methods to shoppers, set once.
    const shown = calls("pmc.update");
    expect(shown).toHaveLength(1);
    expect(shown[0].params).toMatchObject({
      id: "pmc_child",
      mobilepay: { display_preference: { preference: "on" } },
      klarna: { display_preference: { preference: "on" } },
      apple_pay: { display_preference: { preference: "on" } },
      google_pay: { display_preference: { preference: "on" } },
    });
  });

  it("asks no more about a settled store on the same instance: the admin's two checks send no statement (bloat review step 2.32)", async () => {
    const { ensureStorePaymentMethods, ensureTestAccount, forgetPaymentChecks, needsMethodsCheck, needsTestAccountCheck } = await import("./connect");
    const { countStatements } = await import("@/db/statement-count");
    forgetPaymentChecks(storeId);
    expect(needsTestAccountCheck(storeId)).toBe(true);
    expect(needsMethodsCheck(storeId)).toBe(true);
    // The test account is active and every method was asked for and shown (the cases above): one pass of each finds it settled.
    expect(await ensureTestAccount(storeId)).toMatchObject({ ok: true, ready: true });
    await ensureStorePaymentMethods(storeId);
    expect(needsTestAccountCheck(storeId)).toBe(false);
    expect(needsMethodsCheck(storeId)).toBe(false);
    // The layout's two conditions, a second time: nothing is queued, so nothing is sent after the response.
    const { count } = await countStatements(async () => {
      if (needsTestAccountCheck(storeId)) await ensureTestAccount(storeId);
      if (needsMethodsCheck(storeId)) await ensureStorePaymentMethods(storeId);
    });
    expect(count).toBe(0);
  });

  it("asks again after the checks are forgotten, as a fresh instance does, and keeps asking after a refusal", async () => {
    const { ensureStorePaymentMethods, forgetPaymentChecks, needsMethodsCheck, needsTestAccountCheck } = await import("./connect");
    forgetPaymentChecks();
    expect(needsTestAccountCheck(storeId)).toBe(true);
    expect(needsMethodsCheck(storeId)).toBe(true);
    // What Stripe refuses is tried again: the store is not marked settled.
    await db().execute(sql`
      update commerce.stripe_accounts set payment_methods_requested = '{card_payments}' where store_id = ${storeId}::uuid and mode = 'test'
    `);
    fake.refuseUpdates.on = true;
    await ensureStorePaymentMethods(storeId);
    fake.refuseUpdates.on = false;
    expect(needsMethodsCheck(storeId)).toBe(true);
    // Put back as the cases after this one find it.
    await ensureStorePaymentMethods(storeId);
    expect(needsMethodsCheck(storeId)).toBe(false);
  });

  it("lets a store's own fee win, and falls back to the default after cancelling", async () => {
    await billing.setStoreFee(admin, storeId, 50);
    expect(await billing.storeFeeBps(storeId)).toBe(50);
    await billing.setStoreFee(admin, storeId, null);

    expect(await billing.cancelPlan(admin, storeId, "now")).toEqual({ ok: true });
    expect(await billing.getStoreBilling(storeId)).toMatchObject({ status: "canceled", feeBps: 300 });
  });

  it("opens Stripe's billing page for the store's own account", async () => {
    const result = await billing.portalUrl(storeId, "https://kaizen.test/admin/x/billing");
    expect(result).toEqual({ ok: true, url: "https://billing.stripe.test/session" });
    expect(calls("portal.sessions.create")[0].params).toMatchObject({
      customer_account: expect.stringMatching(/^acct_/),
      configuration: expect.stringMatching(/^bpc_/),
    });
  });
});

describe("the billing webhook", () => {
  const secret = `whsec_billing_${run}`;
  const signer = new Stripe("sk_test_signing_only");

  beforeAll(async () => {
    const key = Buffer.from(process.env.SETTINGS_ENCRYPTION_KEY as string, "base64");
    await db().execute(sql`
      insert into commerce.platform_webhooks (provider, mode, kind, endpoint_id, url, secret_ciphertext)
      values ('stripe', 'test', 'billing', 'we_billing', 'https://kaizen.test/billing', ${encryptSecret(secret, key)})
      on conflict (provider, mode, kind) do update set secret_ciphertext = excluded.secret_ciphertext
    `);
  });

  const post = (body: string, signature: string) =>
    billingWebhook(
      new Request("http://localhost/api/stripe/billing/test", {
        method: "POST",
        headers: { "stripe-signature": signature },
        body,
      }),
      { params: Promise.resolve({ mode: "test" }) },
    );

  it("records a store's subscription as Stripe reports it, and refuses bad signatures", async () => {
    const body = JSON.stringify({
      id: `evt_sub_${run}`,
      object: "event",
      type: "customer.subscription.updated",
      data: {
        object: {
          id: `sub_hook_${run}`,
          object: "subscription",
          status: "past_due",
          cancel_at_period_end: false,
          metadata: { kaizen_store_id: storeId },
          items: { data: [{ id: "si_1", price: { id: "price_not_kaizen" }, current_period_end: 1_900_000_000 }] },
        },
      },
    });
    const response = await post(body, signer.webhooks.generateTestHeaderString({ payload: body, secret }));
    expect(response.status).toBe(200);
    expect(await billing.getStoreBilling(storeId)).toMatchObject({
      subscriptionId: `sub_hook_${run}`,
      status: "past_due",
      currentPeriodEnd: new Date(1_900_000_000 * 1000).toISOString(),
    });

    const forged = signer.webhooks.generateTestHeaderString({ payload: body, secret: "whsec_other" });
    expect((await post(body, forged)).status).toBe(400);
  });

  it("does not let a late event about an old, cancelled subscription replace the current one", async () => {
    const body = JSON.stringify({
      id: `evt_old_${run}`,
      object: "event",
      type: "customer.subscription.deleted",
      data: {
        object: {
          id: `sub_old_${run}`,
          object: "subscription",
          status: "canceled",
          cancel_at_period_end: false,
          metadata: { kaizen_store_id: storeId },
          items: { data: [] },
        },
      },
    });
    await post(body, signer.webhooks.generateTestHeaderString({ payload: body, secret }));
    expect(await billing.getStoreBilling(storeId)).toMatchObject({
      subscriptionId: `sub_hook_${run}`,
      status: "past_due",
    });
  });
});

describe("owners choosing their own plan", () => {
  let ownerStore: string;
  const ownerSlug = `owner-${run}`;
  let owner: Account;

  beforeAll(async () => {
    const [request] = await db().execute<Row>(sql`
      insert into commerce.access_requests (email, name, store_name)
      values (${`${ownerSlug}@example.com`}, 'Owner', 'Owner test') returning id
    `);
    const [store] = await db().execute<Row>(sql`
      select commerce.approve_access_request(${String(request.id)}::uuid, ${ownerSlug}, 'Owner test', null) as id
    `);
    ownerStore = String(store.id);
    const [account] = await db().execute<Row>(sql`
      select a.id, a.email from commerce.accounts a where lower(a.email) = ${`${ownerSlug}@example.com`}
    `);
    owner = { id: String(account.id), email: String(account.email), name: "Owner", platformAdmin: false };
  });

  it("asks for the store's country before a plan, never billing a store without one as Norwegian", async () => {
    const plan = (await billing.listPlans()).find((p) => p.active && p.prices.some((x) => x.active && x.currency === "NOK"));
    const price = plan?.prices.find((x) => x.active && x.currency === "NOK");
    expect(price).toBeDefined();
    // A new store has no country until its owner gives one with the business details.
    expect(await billing.choosePlan(owner, ownerSlug, price?.id as string, "https://kaizen.test")).toEqual({ ok: false, problems: [billing.NO_COUNTRY] });
    await db().execute(sql`update commerce.stores set country = 'NO' where id = ${ownerStore}::uuid`);
  });

  const activePrice = async (interval: "month" | "year") => {
    const plan = (await billing.listPlans()).find((p) => p.active && p.prices.some((x) => x.active && x.interval === interval));
    return plan?.prices.find((x) => x.active && x.interval === interval && x.currency === "NOK");
  };

  it("says on the invoice that VAT is reverse-charged for a business outside Norway, and charges 25 % MVA in Norway (30 November 2026)", async () => {
    const client = (await import("./stripe")).platformStripe("test") as Stripe;
    // Made afresh here, so what Stripe is asked for is seen on a database the tests ran on before.
    await db().execute(sql`delete from commerce.stripe_sync where mode = 'test' and kind = 'tax_rate' and local_id = 'REVERSE-CHARGE'`);
    const [sweden] = await billing.billingTaxRates(client, "test", "SE");
    const [norway] = await billing.billingTaxRates(client, "test", "NO");
    expect(calls("taxRates.create").at(-1)?.params).toMatchObject({ display_name: "VAT reverse charge", percentage: 0, inclusive: false, tax_type: "vat" });
    expect(await billing.billingTaxRates(client, "test", "DE")).toEqual([sweden]);
    const kept = await db().execute<Row>(sql`
      select local_id, stripe_id from commerce.stripe_sync where mode = 'test' and kind = 'tax_rate' and stripe_id in (${sweden}, ${norway}) order by local_id
    `);
    expect(kept).toEqual([
      { local_id: "NO-VAT-25", stripe_id: norway },
      { local_id: "REVERSE-CHARGE", stripe_id: sweden },
    ]);
  });

  it("opens Checkout without the VAT number field when Stripe refuses that field, and never hides another refusal", async () => {
    const sent: Record<string, unknown>[] = [];
    const refusing = (param: string) => ({
      checkout: {
        sessions: {
          create: async (params: Record<string, unknown>) => {
            sent.push(params);
            if (params.tax_id_collection || param !== "tax_id_collection") {
              throw new Stripe.errors.StripeInvalidRequestError({ type: "invalid_request_error", message: `Invalid ${param}`, param });
            }
            return { id: "cs_without_vat_number", url: "https://checkout.stripe.test/plain" };
          },
        },
      },
    });
    await expect(billing.planCheckout(refusing("tax_id_collection") as never, { mode: "subscription" })).resolves.toMatchObject({ id: "cs_without_vat_number" });
    expect(sent).toEqual([{ mode: "subscription", tax_id_collection: { enabled: true } }, { mode: "subscription" }]);
    sent.length = 0;
    await expect(billing.planCheckout(refusing("line_items") as never, { mode: "subscription" })).rejects.toThrow("Invalid line_items");
    expect(sent).toHaveLength(1);
  });

  it("sends a store without a plan to Stripe Checkout, paid by card, with VAT for Norway", async () => {
    const price = await activePrice("month");
    // Kaizen's plan reminders (D33) are on: Stripe's page says so, and the attempt is kept.
    await planReminders.setPlanRemindersEnabled(admin, true);
    const result = await billing.choosePlan(owner, ownerSlug, price?.id as string, "https://kaizen.test");
    expect(result).toEqual({ ok: true, checkoutUrl: "https://checkout.stripe.test/plan" });
    const params = calls("checkout.sessions.create").at(-1)?.params;
    expect(params).toMatchObject({
      mode: "subscription",
      customer_account: expect.stringMatching(/^acct_/),
      line_items: [{ quantity: 1, tax_rates: [expect.stringMatching(/^txr_/)] }],
      // The rates on the subscription too, so an item a later change adds pays them as well; and the buyer's VAT number, optional.
      subscription_data: { metadata: { kaizen_store_id: ownerStore, kaizen_price_id: price?.id }, default_tax_rates: [expect.stringMatching(/^txr_/)] },
      tax_id_collection: { enabled: true },
      success_url: `https://kaizen.test/admin/${ownerSlug}/billing?checkout={CHECKOUT_SESSION_ID}`,
      custom_text: { submit: { message: expect.stringContaining("Kaizena Flow may email you a reminder") } },
      // No code saved on the Plan page: Stripe's page has a field for one (D38).
      allow_promotion_codes: true,
    });
    expect(params).not.toHaveProperty("discounts");
    // Nothing is recorded until the owner has paid.
    expect((await billing.getStoreBilling(ownerStore))?.status).toBeNull();
    // The stores list names each store's owner.
    expect((await billing.listStoreBilling()).find((s) => s.storeId === ownerStore)).toMatchObject({ ownerEmail: owner.email, ownerName: "Owner" });
    const [kept] = await db().execute<Row>(sql`
      select email, price_id, amount_minor from commerce.abandoned_plan_checkouts where store_id = ${ownerStore}::uuid
    `);
    expect(kept).toMatchObject({ email: owner.email.toLowerCase(), price_id: price?.id, amount_minor: String(price?.amountMinor) });
  });

  it("lists the stores a page at a time, and counts the same stores the list holds (D847: search and filters in platform-stores.int.test.ts)", async () => {
    const everyone = await billing.listStoreBilling({ includeClosed: true });
    const first = await billing.storeBillingPage({ limit: 1 });
    expect(first.rows).toHaveLength(1);
    expect(first.total).toBe(everyone.length);
    // A page past the first starts where the last one ended, in the list's own order.
    expect(first.rows[0].storeId).toBe(everyone[0].storeId);
    if (everyone.length > 1) expect((await billing.storeBillingPage({ limit: 1, offset: 1 })).rows[0].storeId).toBe(everyone[1].storeId);
    expect(await billing.storeBillingPage({ limit: 5, offset: everyone.length })).toEqual({ rows: [], total: 0 });
  });

  it("reminds an owner who did not finish paying (D33), once per reminder, and stops when they say no", async () => {
    const reminders = () => db().execute<Row>(sql`
      select subject, html from commerce.email_messages where kind = 'plan_reminder' and to_address = ${owner.email.toLowerCase()}
    `);
    await db().execute(sql`
      update commerce.abandoned_plan_checkouts set captured_at = now() - interval '2 hours' where store_id = ${ownerStore}::uuid
    `);
    await planReminders.sendDuePlanReminders();
    await planReminders.sendDuePlanReminders();
    const sent = await reminders();
    expect(sent).toHaveLength(1);
    const [{ token }] = await db().execute<Row>(sql`select token from commerce.abandoned_plan_checkouts where store_id = ${ownerStore}::uuid`);
    expect(String(sent[0].html)).toContain(`/admin/${ownerSlug}/billing/resume/${token}`);
    expect(String(sent[0].html)).toContain(`/unsubscribe/${token}`);

    expect(await planReminders.openPlanReminderLink(String(token))).toMatchObject({ storeId: ownerStore });
    expect(await planReminders.unsubscribeFromPlanReminders(String(token))).toBe(true);
    expect(await planReminders.planRemindersOptedOut(owner.id)).toBe(true);
    await db().execute(sql`
      update commerce.abandoned_plan_checkouts set captured_at = now() - interval '5 days' where store_id = ${ownerStore}::uuid
    `);
    await planReminders.sendDuePlanReminders();
    expect(await reminders()).toHaveLength(1);

    // Reminders again, and a new attempt starts the reminders over.
    await planReminders.setPlanRemindersOptOut(owner.id, false);
    const price = await activePrice("month");
    await billing.choosePlan(owner, ownerSlug, price?.id as string, "https://kaizen.test");
    const [again] = await db().execute<Row>(sql`
      select email, reminders_sent, opted_out_at from commerce.abandoned_plan_checkouts where store_id = ${ownerStore}::uuid
    `);
    expect(again).toMatchObject({ email: owner.email.toLowerCase(), reminders_sent: 0, opted_out_at: null });
  });

  it("records the plan when the owner returns from Checkout, and only for their own store", async () => {
    const price = await activePrice("month");
    const [synced] = await db().execute<Row>(sql`
      select stripe_id from commerce.stripe_sync where mode = 'test' and kind = 'price' and local_id = ${price?.id as string}
    `);
    fake.sessions.stripePrice = String(synced.stripe_id);

    fake.sessions.storeId = storeId; // A session for another store: ignored.
    expect(await billing.completePlanCheckout(ownerStore, "cs_plan_1")).toBe(false);

    fake.sessions.storeId = ownerStore;
    expect(await billing.completePlanCheckout(ownerStore, "cs_plan_1")).toBe(true);
    expect(await billing.getStoreBilling(ownerStore)).toMatchObject({
      subscriptionId: `sub_checkout${fake.tag}`,
      status: "active",
      priceId: price?.id,
    });
    // On a plan: no more plan reminders (D33).
    const [paid] = await db().execute<Row>(sql`
      select recovered_at from commerce.abandoned_plan_checkouts where store_id = ${ownerStore}::uuid
    `);
    expect(paid.recovered_at).not.toBeNull();
    await planReminders.setPlanRemindersEnabled(admin, false);
  });

  it("changes a running plan at once instead of opening Checkout again", async () => {
    // Offer the store's plan yearly too, then switch to that.
    const planId = (await billing.getStoreBilling(ownerStore))?.planId;
    const plan = (await billing.listPlans()).find((p) => p.id === planId);
    const monthly = plan?.prices.find((p) => p.active && p.interval === "month");
    await billing.savePlan(admin, planId as string, {
      name: plan?.name as string,
      description: plan?.description ?? "",
      saleFeeBps: plan?.saleFeeBps ?? 0,
      position: plan?.position ?? 0,
      active: true,
      prices: [
        { currency: "NOK", interval: "month", amountMinor: monthly?.amountMinor as number },
        { currency: "NOK", interval: "year", amountMinor: 349_000 },
      ],
    });
    const yearly = (await billing.listPlans())
      .find((p) => p.id === planId)
      ?.prices.find((p) => p.active && p.interval === "year");
    const checkouts = calls("checkout.sessions.create").length;
    const result = await billing.choosePlan(owner, ownerSlug, yearly?.id as string, "https://kaizen.test");
    expect(result).toEqual({ ok: true });
    expect(calls("checkout.sessions.create")).toHaveLength(checkouts);
    expect(calls("subscriptions.update").at(-1)?.params).toMatchObject({
      id: `sub_checkout${fake.tag}`,
      proration_behavior: "create_prorations",
    });
  });

  it("reads the store's plan invoices from Stripe, and refuses another store's (D35)", async () => {
    const [account] = await db().execute<Row>(sql`
      select account_id from commerce.stripe_accounts where store_id = ${ownerStore}::uuid and mode = 'test'
    `);
    fake.invoiceAccount.id = String(account.account_id);
    const invoices = await billing.listStoreInvoices(ownerStore);
    expect(invoices).toEqual([
      expect.objectContaining({ id: "in_fake1", number: "KZ-0001", status: "paid", totalMinor: 43625, currency: "NOK", mode: "test" }),
    ]);
    expect(fake.calls.filter((c) => c.method === "invoices.list").at(-1)?.params).toMatchObject({
      customer_account: String(account.account_id),
    });
    expect(await billing.getStoreInvoice(ownerStore, "in_fake2")).toMatchObject({
      lines: [
        { description: "Kaizena Flow Standard", amountMinor: 34900 },
        { description: "MVA 25 %", amountMinor: 8725 },
      ],
    });
    expect(await billing.getStoreInvoice(ownerStore, "in_other")).toBeNull();
    expect(await billing.getStoreInvoice(ownerStore, "not-an-invoice")).toBeNull();
    // A store never billed has no invoices, rather than Stripe being unreachable.
    expect(await billing.listStoreInvoices("00000000-0000-4000-8000-000000000000")).toEqual([]);
  });

  it("shows the account's plan for a store billed through its account, and refuses the store's own plan actions (D748 E4)", async () => {
    const own = await billing.getStoreBilling(ownerStore);
    expect(own).toMatchObject({ byAccount: false });
    const plan = (await billing.listPlans()).find((p) => p.active && p.prices.some((x) => x.active));
    const price = plan?.prices.find((x) => x.active);
    expect(price).toBeDefined();
    const [org] = await db().execute<Row>(sql`select organisation_id from commerce.stores where id = ${ownerStore}::uuid`);
    await db().execute(sql`
      insert into commerce.organisation_billing (organisation_id, plan_id, price_id, status, sale_fee_bps_override)
      values (${String(org.organisation_id)}::uuid, ${plan?.id as string}::uuid, ${price?.id as string}::uuid, 'active', 111)`);
    try {
      const billed = await billing.getStoreBilling(ownerStore);
      expect(billed).toMatchObject({ byAccount: true, planId: plan?.id, status: "active", subscriptionId: null, feeBps: 111 });
      const updates = calls("subscriptions.update").length;
      expect(await billing.choosePlan(owner, ownerSlug, price?.id as string, "https://kaizen.test")).toEqual({ ok: false, problems: [billing.ACCOUNT_BILLED] });
      expect(await billing.cancelPlan(owner, ownerStore, "now")).toEqual({ ok: false, problems: [billing.ACCOUNT_BILLED] });
      expect(await billing.applyPlanDiscount(owner, ownerStore, "ANY")).toEqual({ ok: false, problems: [billing.ACCOUNT_BILLED] });
      expect(await billing.portalUrl(ownerStore, "https://kaizen.test")).toEqual({ ok: false, problem: billing.ACCOUNT_BILLED });
      expect(calls("subscriptions.update")).toHaveLength(updates);
    } finally {
      await db().execute(sql`delete from commerce.organisation_billing where organisation_id = ${String(org.organisation_id)}::uuid`);
    }
    expect(await billing.getStoreBilling(ownerStore)).toMatchObject({ byAccount: false, planId: own?.planId, subscriptionId: own?.subscriptionId });
  });
});
