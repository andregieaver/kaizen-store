import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { gateRow } from "@/lib/content-lock-edits";
import { t } from "@/lib/i18n";
import type { RowGate } from "@/lib/content-lock";
import { newPageContent, pageInput, type PageRow } from "@/lib/page-content";

/**
 * Locked content (D974, `docs/locked-content.md`): who holds the email key (a signed-in customer whose email is proven, never a guest or
 * an unproven account), opening a lock by the store's sign-in code, the newsletter consent kept only when ticked and offered, the counts,
 * the derived `lock_keys` and the published locked pages that keep customer accounts on. A members lock (D979): opened by a code only for a
 * customer holding one of the store's plans, of those the lock names when it names some; on Kaizena Flow's own pages, for an account on a
 * live store with a Kaizena Flow plan. A lock for a whole company (D993): opened for a company's people by its main account's plan. Back from paying (D994): opened in
 * the browser that paid for the plan, by the order it keeps.
 */

vi.mock("server-only", () => ({}));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), connection: async () => {} }));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
  headers: async () => new Headers(),
}));
// The code email is not sent: the code is read from what would have been.
const sent = vi.hoisted(() => [] as string[]);
vi.mock("./shopper-emails", () => ({
  sendSignInCode: async (_store: string, _market: string, _locale: string, _to: string, code: string) => {
    sent.push(code);
    return null;
  },
}));

const { holdsKey, platformMember } = await import("./content-lock");
const { unlockStep } = await import("./content-unlock");
const { startSession } = await import("./customers");

type Row = Record<string, unknown>;

const run = Date.now().toString(36);
let storeId: string;
let lockedId: string;
let openId: string;
let membersId: string;
let ids = 0;
const id = () => `${run}-${(ids += 1)}`;

const text = (words: string): PageRow => ({
  id: id(),
  type: "row",
  layout: "1",
  columns: [{ id: id(), blocks: [{ id: id(), type: "heading", text: words, level: 2 }] }],
});

async function page(slug: string, rows: PageRow[]): Promise<string> {
  const parsed = pageInput.safeParse({ ...newPageContent(), title: slug, slug, rows });
  if (!parsed.success) throw new Error(JSON.stringify(parsed.error.issues.slice(0, 3)));
  const json = JSON.stringify(parsed.data);
  const [row] = await db().execute<Row>(sql`
    insert into commerce.pages (store_id, type, slug, draft, published, published_at, first_published_at)
    values (${storeId}::uuid, 'article', ${slug}, ${json}::jsonb, ${json}::jsonb, now(), now())
    returning id
  `);
  return String(row.id);
}

/** The unlocks counted for a page, all days together. */
async function unlocks(pageId: string): Promise<number> {
  const [row] = await db().execute<Row>(sql`select coalesce(sum(unlocks), 0)::int as n from commerce.page_unlocks where page_id = ${pageId}::uuid`);
  return Number(row.n);
}

const request = (step: "email" | "code", more: Record<string, unknown> = {}) => ({
  store: storeId,
  market: null,
  page: lockedId,
  step,
  email: `reader-${run}@example.com`,
  ...more,
});

beforeAll(async () => {
  const slug = `lock-${run}`;
  const [access] = await db().execute<Row>(sql`
    insert into commerce.access_requests (email, name, store_name) values (${`${slug}@example.com`}, 'Test', 'Test') returning id
  `);
  const [store] = await db().execute<Row>(sql`select commerce.approve_access_request(${String(access.id)}::uuid, ${slug}, 'Test', null) as id`);
  storeId = String(store.id);
  lockedId = await page(`locked-${run}`, [text("The free start"), gateRow(id, "nb-NO"), text("The locked rest")]);
  openId = await page(`open-${run}`, [text("All free")]);
  membersId = await page(`members-${run}`, [text("The members' start"), gateRow(id, "en", ["members"]), text("For members only")]);
});

beforeEach(() => {
  jar.clear();
  sent.length = 0;
});

afterAll(async () => {
  await closeDb();
});

describe("a locked page (D974)", () => {
  it("is known to the database by its derived keys", async () => {
    const rows = await db().execute<Row>(sql`select id, lock_keys from commerce.pages where id in (${lockedId}::uuid, ${openId}::uuid)`);
    const keys = Object.fromEntries(rows.map((row) => [String(row.id), row.lock_keys]));
    expect(keys[lockedId]).toEqual(["email"]);
    expect(keys[openId]).toBeNull();
    const [count] = await db().execute<Row>(sql`select count(*)::int as n from commerce.pages where store_id = ${storeId}::uuid and lock_keys is not null`);
    expect(count.n).toBe(2); // this one and the members lock's (D979)
  });

  it("is closed to a guest and to a customer whose email is not proven", async () => {
    expect(await holdsKey({ owner: storeId }, { keys: ["email"] })).toBe(false);
    const [unproven] = await db().execute<Row>(sql`
      insert into commerce.customers (store_id, email) values (${storeId}::uuid, ${`unproven-${run}@example.com`}) returning id
    `);
    await startSession(storeId, String(unproven.id), { verified: false });
    expect(await holdsKey({ owner: storeId }, { keys: ["email"] })).toBe(false);
  });

  it("opens with the code sent to the reader's email, and keeps the newsletter only when ticked", async () => {
    const asked = await unlockStep(request("email"));
    expect(asked.status).toBe(200);
    expect(asked.answer).toMatchObject({ step: "code" });
    expect(sent).toHaveLength(1);

    const wrong = await unlockStep(request("code", { code: sent[0] === "000000" ? "111111" : "000000" }));
    expect(wrong.status).toBe(400);
    expect(await holdsKey({ owner: storeId }, { keys: ["email"] })).toBe(false);

    const opened = await unlockStep(request("code", { code: sent[0], news: true }));
    expect(opened).toEqual({ status: 200, answer: { step: "open" } });
    expect(await holdsKey({ owner: storeId }, { keys: ["email"] })).toBe(true);

    const [subscriber] = await db().execute<Row>(sql`
      select status, source, consent_text from commerce.marketing_subscribers
      where store_id = ${storeId}::uuid and lower(email) = ${`reader-${run}@example.com`}
    `);
    expect(subscriber).toMatchObject({ status: "subscribed", source: "form" });
    expect(subscriber.consent_text).toBe(t("nb").news.consent("Test"));
    expect(await unlocks(lockedId)).toBe(1);
  });

  it("subscribes nobody who left the newsletter box unticked", async () => {
    const email = `quiet-${run}@example.com`;
    await unlockStep(request("email", { email }));
    const opened = await unlockStep(request("code", { email, code: sent[0] }));
    expect(opened.answer).toEqual({ step: "open" });
    const subscribers = await db().execute<Row>(sql`
      select 1 from commerce.marketing_subscribers where store_id = ${storeId}::uuid and lower(email) = ${email}
    `);
    expect(subscribers).toHaveLength(0);
    expect(await unlocks(lockedId)).toBe(2);
  });

  it("opens nothing on a page that is not locked, another store's or no page at all", async () => {
    expect((await unlockStep(request("email", { page: openId }))).status).toBe(404);
    expect((await unlockStep(request("email", { page: randomUUID() }))).status).toBe(404);
    expect((await unlockStep(request("email", { store: null }))).status).toBe(404);
    expect(sent).toHaveLength(0);
  });
});

/** A plan product of the store (D912) with one variant: its id and its variant's. */
async function planProduct(handle: string): Promise<{ id: string; variant: string }> {
  const [product] = await db().execute<Row>(sql`
    insert into commerce.products (store_id, handle, tax_code, kind, subscription_only) values (${storeId}::uuid, ${handle}, 'standard', 'plan', true)
    returning id
  `);
  const [variant] = await db().execute<Row>(sql`
    insert into commerce.product_variants (store_id, product_id, sku, delivery)
    values (${storeId}::uuid, ${String(product.id)}::uuid, ${`${handle}-sku`}, 'service') returning id
  `);
  return { id: String(product.id), variant: String(variant.id) };
}

/** A verified customer with a subscription in this state to one plan's variant. */
async function subscriber(email: string, variant: string, status: "active" | "cancelled"): Promise<string> {
  const [customer] = await db().execute<Row>(sql`
    insert into commerce.customers (store_id, email, email_verified_at) values (${storeId}::uuid, ${email}, now()) returning id
  `);
  const customerId = String(customer.id);
  const number = `M-${email}`;
  const [order] = await db().execute<Row>(sql`
    insert into commerce.orders (store_id, number, market_code, currency, locale, email, status, customer_id,
      subtotal_minor, shipping_minor, tax_minor, total_minor, billing_address, shipping_address)
    values (${storeId}::uuid, ${number}, 'NO', 'NOK', 'nb-NO', ${email}, 'paid', ${customerId}::uuid, 10000, 0, 2000, 10000, '{}', '{}')
    returning id
  `);
  const [subscription] = await db().execute<Row>(sql`
    insert into commerce.subscriptions (store_id, number, status, market_code, currency, locale, email, customer_id,
      interval, interval_count, subtotal_minor, shipping_minor, total_minor, tax_minor, first_order_id, manage_token)
    values (${storeId}::uuid, ${number}, ${status}, 'NO', 'NOK', 'nb-NO', ${email}, ${customerId}::uuid,
      'month', 1, 10000, 0, 10000, 2000, ${String(order.id)}::uuid, ${`manage-${email}`})
    returning id
  `);
  await db().execute(sql`
    insert into commerce.subscription_lines (store_id, subscription_id, variant_id, unit_price_minor, total_minor, tax_rate, quantity, sku, title, tax_code)
    values (${storeId}::uuid, ${String(subscription.id)}::uuid, ${variant}::uuid, 10000, 10000, 0.25, 1, 'plan', 'Plan', 'standard')
  `);
  return customerId;
}

describe("a members lock (D979)", () => {
  let gold: { id: string; variant: string };
  let silver: { id: string; variant: string };
  const member = `member-${run}@example.com`;
  const lapsed = `lapsed-${run}@example.com`;

  beforeAll(async () => {
    gold = await planProduct(`gold-${run}`);
    silver = await planProduct(`silver-${run}`);
    await subscriber(member, gold.variant, "active");
    await subscriber(lapsed, gold.variant, "cancelled");
  });

  it("is known to the database by its derived keys", async () => {
    const [row] = await db().execute<Row>(sql`select lock_keys from commerce.pages where id = ${membersId}::uuid`);
    expect(row.lock_keys).toEqual(["members"]);
  });

  it("opens with the code to a customer holding one of the store's plans, of those the lock names", async () => {
    await unlockStep(request("email", { page: membersId, email: member }));
    const opened = await unlockStep(request("code", { page: membersId, email: member, code: sent[0] }));
    expect(opened).toEqual({ status: 200, answer: { step: "open" } });
    expect(await holdsKey({ owner: storeId }, { keys: ["members"] })).toBe(true);
    expect(await holdsKey({ owner: storeId }, { keys: ["members"], plans: [gold.id] })).toBe(true);
    expect(await holdsKey({ owner: storeId }, { keys: ["members"], plans: [silver.id] })).toBe(false);
  });

  it("signs in a reader without a live plan and says so, opening nothing and subscribing nobody", async () => {
    for (const email of [lapsed, `stranger-${run}@example.com`]) {
      sent.length = 0;
      jar.clear();
      await unlockStep(request("email", { page: membersId, email }));
      const answer = await unlockStep(request("code", { page: membersId, email, code: sent[0], news: true }));
      expect(answer).toMatchObject({ status: 200, answer: { step: "member" } });
      expect(await holdsKey({ owner: storeId }, { keys: ["members"] })).toBe(false);
      const subscribers = await db().execute<Row>(sql`select 1 from commerce.marketing_subscribers where store_id = ${storeId}::uuid and lower(email) = ${email}`);
      expect(subscribers).toHaveLength(0);
    }
    expect(await unlocks(membersId)).toBe(1);
  });
});

/** A company of the store (D108), switched on, with these customers in it: the first its main account, the rest employees. */
async function company(name: string, owner: string, ...employees: string[]): Promise<string> {
  const [row] = await db().execute<Row>(sql`insert into commerce.customer_companies (store_id, name) values (${storeId}::uuid, ${name}) returning id`);
  const companyId = String(row.id);
  await db().execute(sql`update commerce.customers set company_id = ${companyId}::uuid, company_role = 'owner' where store_id = ${storeId}::uuid and id = ${owner}::uuid`);
  for (const employee of employees) {
    await db().execute(sql`
      update commerce.customers set company_id = ${companyId}::uuid, company_role = 'employee' where store_id = ${storeId}::uuid and id = ${employee}::uuid
    `);
  }
  return companyId;
}

describe("a members lock for a whole company (D993)", () => {
  let team: { id: string; variant: string };
  let companyPage: string;
  let companyId: string;
  let employee: string;
  const head = `head-${run}@example.com`;
  const worker = `worker-${run}@example.com`;
  const gate = (more: Partial<RowGate> = {}): RowGate => ({ keys: ["members"], company: true, ...more });

  beforeAll(async () => {
    team = await planProduct(`team-${run}`);
    const owner = await subscriber(head, team.variant, "active");
    const [row] = await db().execute<Row>(sql`
      insert into commerce.customers (store_id, email, email_verified_at) values (${storeId}::uuid, ${worker}, now()) returning id
    `);
    employee = String(row.id);
    companyId = await company(`Fjord ${run}`, owner, employee);
    companyPage = await page(`company-${run}`, [text("The team's start"), gateRow(id, "en", ["members"], undefined, undefined, { company: true }), text("For the team")]);
  });

  it("keeps the company on the page's lock", async () => {
    const [row] = await db().execute<{ published: { rows: PageRow[] } }>(sql`select published from commerce.pages where id = ${companyPage}::uuid`);
    expect(row.published.rows.find((r) => r.gate)?.gate).toEqual({ keys: ["members"], company: true });
  });

  it("opens with the code to an employee whose company's main account holds the plan, and only when the lock lets companies in", async () => {
    await unlockStep(request("email", { page: companyPage, email: worker }));
    const opened = await unlockStep(request("code", { page: companyPage, email: worker, code: sent[0] }));
    expect(opened).toEqual({ status: 200, answer: { step: "open" } });
    expect(await holdsKey({ owner: storeId }, gate())).toBe(true);
    expect(await holdsKey({ owner: storeId }, gate({ plans: [team.id] }))).toBe(true);
    expect(await holdsKey({ owner: storeId }, { keys: ["members"] })).toBe(false);
    expect(await holdsKey({ owner: storeId }, gate({ plans: [randomUUID()] }))).toBe(false);
    // The members page that does not let companies in stays shut to them, and says so.
    sent.length = 0;
    jar.clear();
    await unlockStep(request("email", { page: membersId, email: worker }));
    const shut = await unlockStep(request("code", { page: membersId, email: worker, code: sent[0] }));
    expect(shut).toMatchObject({ status: 200, answer: { step: "member" } });
  });

  it("gives nothing once the company is switched off, or the employee has left it", async () => {
    await startSession(storeId, employee);
    expect(await holdsKey({ owner: storeId }, gate())).toBe(true);
    await db().execute(sql`update commerce.customer_companies set active = false where store_id = ${storeId}::uuid and id = ${companyId}::uuid`);
    expect(await holdsKey({ owner: storeId }, gate())).toBe(false);
    await db().execute(sql`update commerce.customer_companies set active = true where store_id = ${storeId}::uuid and id = ${companyId}::uuid`);
    expect(await holdsKey({ owner: storeId }, gate())).toBe(true);
    await db().execute(sql`update commerce.customers set company_id = null, company_role = null where store_id = ${storeId}::uuid and id = ${employee}::uuid`);
    expect(await holdsKey({ owner: storeId }, gate())).toBe(false);
  });

  it("opens nothing for the main account's company when the main account's plan has lapsed", async () => {
    const lapsedHead = await subscriber(`lapsed-head-${run}@example.com`, team.variant, "cancelled");
    const [row] = await db().execute<Row>(sql`
      insert into commerce.customers (store_id, email, email_verified_at) values (${storeId}::uuid, ${`lapsed-worker-${run}@example.com`}, now()) returning id
    `);
    await company(`Lapsed ${run}`, lapsedHead, String(row.id));
    await startSession(storeId, String(row.id));
    expect(await holdsKey({ owner: storeId }, gate())).toBe(false);
  });
});

describe("a members lock opened in the browser that paid for the plan (D994)", () => {
  let gold: { id: string; variant: string };
  let silver: { id: string; variant: string };

  /** The plan's first order, kept in this browser's paid cookie with its payment's reference, as `/api/unlock?paid=` keeps it. */
  async function paidInBrowser(email: string, status: "active" | "cancelled", reference = `cs_test_${run}${(ids += 1)}`): Promise<void> {
    await subscriber(email, gold.variant, status);
    const [order] = await db().execute<Row>(sql`select first_order_id from commerce.subscriptions where store_id = ${storeId}::uuid and email = ${email}`);
    await db().execute(sql`
      insert into commerce.payments (store_id, order_id, provider, provider_reference, amount_minor, currency, status)
      values (${storeId}::uuid, ${String(order.first_order_id)}::uuid, 'stripe', ${reference}, 10000, 'NOK', 'captured')
    `);
    jar.set(`kaizen_paid_${storeId}`, `${String(order.first_order_id)}~${reference}`);
  }

  beforeAll(async () => {
    gold = await planProduct(`paid-gold-${run}`);
    silver = await planProduct(`paid-silver-${run}`);
  });

  it("opens for the plan the order started, without signing in, and only for the plans the lock names", async () => {
    await paidInBrowser(`paid-member-${run}@example.com`, "active");
    expect(await holdsKey({ owner: storeId }, { keys: ["members"] })).toBe(true);
    expect(await holdsKey({ owner: storeId }, { keys: ["members"], plans: [gold.id] })).toBe(true);
    expect(await holdsKey({ owner: storeId }, { keys: ["members"], plans: [silver.id] })).toBe(false);
    expect(await holdsKey({ owner: storeId }, { keys: ["email"] })).toBe(false);
  });

  it("stays shut once the plan has ended, and for a reference that is not the order's payment", async () => {
    await paidInBrowser(`paid-lapsed-${run}@example.com`, "cancelled");
    expect(await holdsKey({ owner: storeId }, { keys: ["members"] })).toBe(false);
    jar.clear();
    await paidInBrowser(`paid-forged-${run}@example.com`, "active");
    const [order] = (jar.get(`kaizen_paid_${storeId}`) ?? "").split("~");
    jar.set(`kaizen_paid_${storeId}`, `${order}~cs_test_notthisone123`);
    expect(await holdsKey({ owner: storeId }, { keys: ["members"] })).toBe(false);
  });
});

describe("a members lock on Kaizena Flow's own pages (D979)", () => {
  const plans: Record<string, string> = {};
  const accounts: Record<string, string> = {};
  const email = (who: string) => `d979-${who}-${run}@example.com`;

  beforeAll(async () => {
    for (const name of ["Starter", "Growth"]) {
      const [plan] = await db().execute<Row>(sql`insert into commerce.plans (name, position) values (${`D979 ${name} ${run}`}, 99) returning id`);
      plans[name] = String(plan.id);
    }
    // Paying owns a store on Starter; Trial's store is on a trial of Growth; Ended's plan was cancelled; Closed's store is closed.
    for (const [who, status, storeStatus] of [
      ["paying", "active", "active"],
      ["trial", "trialing", "active"],
      ["ended", "canceled", "active"],
      ["closed", "active", "closed"],
    ] as const) {
      const [account] = await db().execute<Row>(sql`insert into commerce.accounts (email, name) values (${email(who)}, ${who}) returning id`);
      accounts[who] = String(account.id);
      const [store] = await db().execute<Row>(sql`insert into commerce.stores (slug, name) values (${`d979-${who}-${run}`}, ${who}) returning id`);
      await db().execute(sql`insert into commerce.store_members (store_id, account_id, role) values (${String(store.id)}::uuid, ${accounts[who]}::uuid, 'owner')`);
      const plan = who === "trial" ? plans.Growth : plans.Starter;
      await db().execute(sql`insert into commerce.store_billing (store_id, plan_id, status) values (${String(store.id)}::uuid, ${plan}::uuid, ${status})`);
      if (storeStatus === "closed") await db().execute(sql`update commerce.stores set status = 'closed', status_reason = 'Asked to close' where id = ${String(store.id)}::uuid`);
    }
  });

  it("opens for an account on a live store whose plan is active or on trial, found by its id or its email in any case", async () => {
    expect(await platformMember({ account: accounts.paying }, undefined)).toBe(true);
    expect(await platformMember({ email: email("paying").toUpperCase() }, undefined)).toBe(true);
    expect(await platformMember({ account: accounts.trial }, undefined)).toBe(true);
  });

  it("opens only for the plans the lock names, when it names some", async () => {
    expect(await platformMember({ account: accounts.paying }, [plans.Starter])).toBe(true);
    expect(await platformMember({ account: accounts.paying }, [plans.Growth])).toBe(false);
    expect(await platformMember({ account: accounts.trial }, [plans.Starter, plans.Growth])).toBe(true);
  });

  it("stays shut for a cancelled plan, a closed store and an email with no account", async () => {
    expect(await platformMember({ account: accounts.ended }, undefined)).toBe(false);
    expect(await platformMember({ account: accounts.closed }, undefined)).toBe(false);
    expect(await platformMember({ email: email("nobody") }, undefined)).toBe(false);
  });
});
