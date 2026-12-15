import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { gateRow } from "@/lib/content-lock-edits";
import { lockText } from "@/lib/lock-text";
import { newPageContent, pageInput, type PageRow } from "@/lib/page-content";
import { marketPath } from "@/lib/paths";

/**
 * A paid page (D981, `docs/locked-content.md`): its pass made and priced from the lock's field, hidden from every list, sold at its price in
 * each country; who holds it (a paid order of theirs, within its days, not refunded in full, a guest's claimed at sign-in); opening the lock
 * with the code; and the pages an order's passes open.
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
const sent = vi.hoisted(() => [] as string[]);
vi.mock("./shopper-emails", () => ({
  sendSignInCode: async (_store: string, _market: string, _locale: string, _to: string, code: string) => {
    sent.push(code);
    return null;
  },
}));

const { holdsKey, storePass } = await import("./content-lock");
const { unlockStep } = await import("./content-unlock");
const { startSession } = await import("./customers");
const { buyPass, orderPasses, passPriceIn, passProblem, readPagePass, savePagePass } = await import("./page-pass");
const { OFFERED } = await import("./product-conditions");
const { getOpenStore } = await import("./stores");
const { GET } = await import("@/app/api/unlock/route");

type Row = Record<string, unknown>;

const run = Date.now().toString(36);
let ids = 0;
const id = () => `${run}-${(ids += 1)}`;
let storeId: string;
let slug: string;
let passId: string;
let variantId: string;
let pageId: string;

const store = async () => (await getOpenStore(slug))!;
const text = (words: string): PageRow => ({ id: id(), type: "row", layout: "1", columns: [{ id: id(), blocks: [{ id: id(), type: "heading", text: words, level: 2 }] }] });

async function page(pageSlug: string, rows: PageRow[], type: "page" | "article" = "page"): Promise<string> {
  const parsed = pageInput.safeParse({ ...newPageContent(), title: `Guide ${pageSlug}`, slug: pageSlug, rows });
  if (!parsed.success) throw new Error(JSON.stringify(parsed.error.issues.slice(0, 3)));
  const json = JSON.stringify(parsed.data);
  const [row] = await db().execute<Row>(sql`
    insert into commerce.pages (store_id, type, slug, draft, published, published_at, first_published_at)
    values (${storeId}::uuid, ${type}, ${pageSlug}, ${json}::jsonb, ${json}::jsonb, now(), now()) returning id
  `);
  return String(row.id);
}

/** An order of the pass's variant, in this state, for this email (a customer's when one is given), its payment captured `daysAgo` days ago. */
async function passOrder(email: string, status: "pending_payment" | "paid", customerId: string | null, daysAgo = 0): Promise<string> {
  const [order] = await db().execute<Row>(sql`
    insert into commerce.orders (store_id, number, market_code, currency, locale, email, status, customer_id,
      subtotal_minor, shipping_minor, tax_minor, total_minor, billing_address, shipping_address)
    values (${storeId}::uuid, ${`P-${id()}`}, 'NO', 'NOK', 'nb-NO', ${email}, ${status}, ${customerId}::uuid, 4900, 0, 980, 4900, '{}', '{}')
    returning id
  `);
  const orderId = String(order.id);
  await db().execute(sql`
    insert into commerce.order_lines (store_id, order_id, variant_id, unit_price_minor, total_minor, tax_minor, tax_rate, quantity, sku, title, tax_code, delivery)
    values (${storeId}::uuid, ${orderId}::uuid, ${variantId}::uuid, 4900, 4900, 980, 0.25, 1, 'PASS', 'The guide', 'txcd_10000000', 'digital')
  `);
  if (status === "paid") {
    await db().execute(sql`
      insert into commerce.payments (store_id, order_id, provider, provider_reference, amount_minor, currency, status, created_at)
      values (${storeId}::uuid, ${orderId}::uuid, 'stripe', ${`pi_${id()}`}, 4900, 'NOK', 'captured', now() - make_interval(days => ${daysAgo}))
    `);
  }
  return orderId;
}

async function customer(email: string): Promise<string> {
  const [row] = await db().execute<Row>(sql`
    insert into commerce.customers (store_id, email, email_verified_at) values (${storeId}::uuid, ${email}, now()) returning id
  `);
  return String(row.id);
}

async function refund(orderId: string, minor: number): Promise<void> {
  const [payment] = await db().execute<Row>(sql`select id from commerce.payments where store_id = ${storeId}::uuid and order_id = ${orderId}::uuid limit 1`);
  await db().execute(sql`
    insert into commerce.refunds (store_id, payment_id, amount_minor, reason, status, kind)
    values (${storeId}::uuid, ${String(payment.id)}::uuid, ${minor}, 'requested_by_customer', 'succeeded', 'money')
  `);
}

beforeAll(async () => {
  slug = `pass-${run}`;
  const [access] = await db().execute<Row>(sql`
    insert into commerce.access_requests (email, name, store_name) values (${`${slug}@example.com`}, 'Test', 'Test') returning id
  `);
  const [made] = await db().execute<Row>(sql`select commerce.approve_access_request(${String(access.id)}::uuid, ${slug}, 'Test', null) as id`);
  storeId = String(made.id);
});

beforeEach(() => {
  jar.clear();
  sent.length = 0;
});

afterAll(async () => {
  await closeDb();
});

describe("a page's pass (D981)", () => {
  it("asks for a price in the main country and days within ten years", async () => {
    const s = await store();
    const main = s.keptMarkets[0].code;
    expect(passProblem(s, { productId: null, title: "Guide", locale: "nb-NO", prices: {}, days: null })).toMatch(/Give the page its price/);
    expect(passProblem(s, { productId: null, title: "Guide", locale: "nb-NO", prices: { [main]: 4900 }, days: 0 })).toMatch(/1 to 3650 days/);
    expect(passProblem(s, { productId: null, title: "Guide", locale: "nb-NO", prices: { [main]: 4900 }, days: null })).toBeNull();
  });

  it("is made as a hidden digital product, priced in each country it keeps prices in, and on sale at once", async () => {
    const s = await store();
    const [main, other] = s.keptMarkets;
    const saved = await savePagePass(s, { productId: null, title: "The guide", locale: "nb-NO", prices: { [main.code]: 4900, [other.code]: 5900 }, days: null }, null);
    expect(saved.ok).toBe(true);
    if (!saved.ok || !saved.pass) throw new Error("not saved");
    passId = saved.pass.productId;
    expect(saved.pass.prices[main.code]).toEqual({ minor: 4900, derived: false });
    expect(saved.pass.prices[other.code]).toEqual({ minor: 5900, derived: false });
    const [product] = await db().execute<Row>(sql`
      select p.kind, p.delivery, p.status, p.skip_cart, p.download_days, v.id as variant_id, v.delivery as variant_delivery, v.max_quantity,
        (select title from commerce.product_translations t where t.product_id = p.id and t.locale = 'nb-NO') as title,
        exists (select 1 from commerce.products p2 where p2.id = p.id and ${OFFERED}) as listed
      from commerce.products p join commerce.product_variants v on v.product_id = p.id
      where p.store_id = ${storeId}::uuid and p.id = ${passId}::uuid
    `);
    variantId = String(product.variant_id);
    expect(product).toMatchObject({ kind: "pass", delivery: "digital", status: "active", skip_cart: true, download_days: null, variant_delivery: "digital", max_quantity: 1, title: "The guide", listed: false });
  });

  it("changes its price and its days, and refuses a product that is not a pass of the store's", async () => {
    const s = await store();
    const main = s.keptMarkets[0].code;
    const changed = await savePagePass(s, { productId: passId, title: "The guide", locale: "nb-NO", prices: { [main]: 4900 }, days: 30 }, null);
    expect(changed.ok && changed.pass?.days).toBe(30);
    const read = await readPagePass(storeId, passId);
    expect(read?.days).toBe(30);
    expect(read?.prices[main]).toEqual({ minor: 4900, derived: false });
    const [plain] = await db().execute<Row>(sql`insert into commerce.products (store_id, handle, tax_code) values (${storeId}::uuid, ${`mug-${run}`}, 'standard') returning id`);
    const refused = await savePagePass(s, { productId: String(plain.id), title: "Mug", locale: "nb-NO", prices: { [main]: 4900 }, days: null }, null);
    expect(refused.ok).toBe(false);
    await savePagePass(s, { productId: passId, title: "The guide", locale: "nb-NO", prices: { [main]: 4900 }, days: null }, null);
  });

  it("is sold at its price in the reader's country, and not where it has none", async () => {
    const s = await store();
    const main = s.keptMarkets[0];
    const price = await passPriceIn(storeId, passId, main);
    expect(price).toEqual({ minor: 4900, currency: main.currency, days: null, variantId });
    const unsold = s.keptMarkets.find((m) => m.currency !== main.currency && m.code !== s.keptMarkets[1].code);
    if (unsold) expect(await passPriceIn(storeId, passId, unsold)).toBeNull();
  });
});

describe("who holds a page's pass (D981)", () => {
  it("is a customer with a paid order of it, not a pending one, nor a guest", async () => {
    const email = `buyer-${run}@example.com`;
    const buyer = await customer(email);
    await passOrder(email, "pending_payment", buyer);
    expect(await storePass(storeId, buyer, passId)).toBe(false);
    await passOrder(email, "paid", buyer);
    expect(await storePass(storeId, buyer, passId)).toBe(true);
    expect(await holdsKey({ owner: storeId }, { keys: ["pass"], pass: passId })).toBe(false);
    await startSession(storeId, buyer);
    expect(await holdsKey({ owner: storeId }, { keys: ["pass"], pass: passId })).toBe(true);
    expect(await holdsKey({ owner: null }, { keys: ["pass"], pass: passId })).toBe(false);
  });

  it("opens a whole company's lock (D993) to its people when its main account bought the page", async () => {
    const headEmail = `head-${run}@example.com`;
    const head = await customer(headEmail);
    const worker = await customer(`worker-${run}@example.com`);
    const [row] = await db().execute<Row>(sql`insert into commerce.customer_companies (store_id, name) values (${storeId}::uuid, 'Fjord AS') returning id`);
    await db().execute(sql`update commerce.customers set company_id = ${String(row.id)}::uuid, company_role = 'owner' where store_id = ${storeId}::uuid and id = ${head}::uuid`);
    await db().execute(sql`update commerce.customers set company_id = ${String(row.id)}::uuid, company_role = 'employee' where store_id = ${storeId}::uuid and id = ${worker}::uuid`);
    await startSession(storeId, worker);
    const lock = { keys: ["pass" as const], pass: passId, company: true as const };
    expect(await holdsKey({ owner: storeId }, lock)).toBe(false);
    await passOrder(headEmail, "paid", head);
    expect(await holdsKey({ owner: storeId }, lock)).toBe(true);
    expect(await holdsKey({ owner: storeId }, { keys: ["pass"], pass: passId })).toBe(false);
  });

  it("ends with a refund of the whole order, not of a part", async () => {
    const email = `refunded-${run}@example.com`;
    const buyer = await customer(email);
    const order = await passOrder(email, "paid", buyer);
    await refund(order, 1000);
    expect(await storePass(storeId, buyer, passId)).toBe(true);
    await refund(order, 3900);
    expect(await storePass(storeId, buyer, passId)).toBe(false);
  });

  it("ends when its days since payment are over", async () => {
    const s = await store();
    await savePagePass(s, { productId: passId, title: "The guide", locale: "nb-NO", prices: { [s.keptMarkets[0].code]: 4900 }, days: 30 }, null);
    const email = `old-${run}@example.com`;
    const buyer = await customer(email);
    await passOrder(email, "paid", buyer, 40);
    expect(await storePass(storeId, buyer, passId)).toBe(false);
    await passOrder(email, "paid", buyer, 10);
    expect(await storePass(storeId, buyer, passId)).toBe(true);
    await savePagePass(s, { productId: passId, title: "The guide", locale: "nb-NO", prices: { [s.keptMarkets[0].code]: 4900 }, days: null }, null);
  });
});

describe("a paid lock opened with the code (D981)", () => {
  beforeAll(async () => {
    pageId = await page(`guide-${run}`, [text("The free start"), gateRow(id, "nb-NO", ["pass"], undefined, passId), text("The paid rest")]);
  });

  const request = (step: "email" | "code", email: string, more: Record<string, unknown> = {}) => ({ store: storeId, market: null, page: pageId, step, email, ...more });

  it("is known to the database by its derived keys", async () => {
    const [row] = await db().execute<Row>(sql`select lock_keys from commerce.pages where id = ${pageId}::uuid`);
    expect(row.lock_keys).toEqual(["pass"]);
  });

  it("opens for a guest who paid, once they sign in with the order's email", async () => {
    const email = `guest-${run}@example.com`;
    await passOrder(email, "paid", null);
    await unlockStep(request("email", email));
    const opened = await unlockStep(request("code", email, { code: sent[0], news: true }));
    expect(opened).toEqual({ status: 200, answer: { step: "open" } });
    expect(await holdsKey({ owner: storeId }, { keys: ["pass"], pass: passId })).toBe(true);
    const subscribers = await db().execute<Row>(sql`select 1 from commerce.marketing_subscribers where store_id = ${storeId}::uuid and lower(email) = ${email}`);
    expect(subscribers).toHaveLength(0);
  });

  it("signs in a reader who has not bought it and says so", async () => {
    const email = `browser-${run}@example.com`;
    await unlockStep(request("email", email));
    const answer = await unlockStep(request("code", email, { code: sent[0] }));
    expect(answer).toEqual({ status: 200, answer: { step: "member", message: lockText("nb").noPass } });
    expect(await holdsKey({ owner: storeId }, { keys: ["pass"], pass: passId })).toBe(false);
  });

  it("puts the page's own pass in the cart on Pay, and goes on to the cart where payment cannot start yet", async () => {
    const market = (await store()).keptMarkets[0];
    const inCart = async () =>
      Number((await db().execute<Row>(sql`select count(*)::int as n from commerce.cart_lines where store_id = ${storeId}::uuid and variant_id = ${variantId}::uuid`))[0].n);
    const form = (page: string) => {
      const data = new FormData();
      data.set("store", slug);
      data.set("market", market.slug);
      data.set("page", page);
      return data;
    };
    const before = await inCart();
    // A store with no payments connected: Buy now stops at the cart, with the pass in it.
    expect(await buyPass(form(pageId), "https://example.com")).toBe(marketPath(slug, market.slug, "/cart"));
    expect(await inCart()).toBe(before + 1);
    // A page with no paid lock sells nothing, whatever the form says.
    const plain = await page(`plain-${run}`, [text("Free for all")]);
    expect(await buyPass(form(plain), "https://example.com")).toBe(marketPath(slug, market.slug, "/cart"));
    expect(await inCart()).toBe(before + 1);
    expect(await buyPass(new FormData(), "https://example.com")).toBe("/");
  });

  it("names the page an order's pass opens, and the pass lines that download nothing", async () => {
    const order = await passOrder(`receipt-${run}@example.com`, "paid", null);
    const passes = await orderPasses(storeId, order);
    expect(passes.variantIds).toEqual([variantId]);
    expect(passes.pages).toEqual([{ id: pageId, title: `Guide guide-${run}`, path: `/guide-${run}`, course: false }]);
  });
});

describe("back on the page after paying (D994)", () => {
  const back = (order: string, ref: string, page = pageId) => GET(new Request(`https://shop.test/api/unlock?paid=${order}&page=${page}&session_id=${ref}`));
  const lock = () => ({ keys: ["pass" as const], pass: passId });

  /** A guest's order of the pass, its payment's reference the session Stripe returned them with. */
  async function paidByBrowser(status: "paid" | "pending_payment", provider = "stripe"): Promise<{ order: string; ref: string }> {
    const email = `browser-${id()}@example.com`;
    const order = await passOrder(email, "pending_payment", null);
    const ref = `cs_test_${run}${(ids += 1)}`;
    await db().execute(sql`
      insert into commerce.payments (store_id, order_id, provider, provider_reference, amount_minor, currency, status)
      values (${storeId}::uuid, ${order}::uuid, ${provider}, ${ref}, 4900, 'NOK', ${status === "paid" ? "captured" : "pending"})
    `);
    if (status === "paid") await db().execute(sql`update commerce.orders set status = 'paid' where store_id = ${storeId}::uuid and id = ${order}::uuid`);
    return { order, ref };
  }

  it("keeps a paid order for the browser Stripe brought back and goes on to the page, which opens for it without signing in", async () => {
    const paid = await paidByBrowser("paid");
    expect(await holdsKey({ owner: storeId }, lock())).toBe(false);
    const answer = await back(paid.order, paid.ref);
    expect(answer.status).toBe(303);
    expect(answer.headers.get("Location")).toMatch(new RegExp(`/guide-${run}$`));
    expect(answer.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(jar.get(`kaizen_paid_${storeId}`)).toBe(`${paid.order}~${paid.ref}`);
    expect(await holdsKey({ owner: storeId }, lock())).toBe(true);
    // Another store's page, and a lock that is not the page's pass, stay shut.
    expect(await holdsKey({ owner: storeId }, { keys: ["pass"], pass: randomUUID() })).toBe(false);
    expect(await holdsKey({ owner: storeId }, { keys: ["email"] })).toBe(false);
  });

  it("closes again when the order is refunded in full", async () => {
    const paid = await paidByBrowser("paid");
    await back(paid.order, paid.ref);
    expect(await holdsKey({ owner: storeId }, lock())).toBe(true);
    await refund(paid.order, 4900);
    expect(await holdsKey({ owner: storeId }, lock())).toBe(false);
  });

  it("keeps nothing for a reference that is not the order's, and sends an order not paid yet to its order page", async () => {
    const paid = await paidByBrowser("paid");
    expect((await back(paid.order, "cs_test_someoneelse123")).status).toBe(404);
    expect((await back(randomUUID(), paid.ref)).status).toBe(404);
    expect(jar.size).toBe(0);
    // A cookie written by hand with another order's reference opens nothing.
    jar.set(`kaizen_paid_${storeId}`, `${paid.order}~cs_test_someoneelse123`);
    expect(await holdsKey({ owner: storeId }, lock())).toBe(false);
    jar.clear();
    const waiting = await paidByBrowser("pending_payment", "venue");
    const answer = await back(waiting.order, waiting.ref);
    expect(answer.status).toBe(303);
    expect(answer.headers.get("Location")).toContain(`/order/${waiting.order}?session_id=${waiting.ref}`);
    expect(jar.size).toBe(0);
  });

  it("sends a paid order to its order page when the page is gone, and still keeps it", async () => {
    const paid = await paidByBrowser("paid");
    const answer = await back(paid.order, paid.ref, randomUUID());
    expect(answer.headers.get("Location")).toContain(`/order/${paid.order}?session_id=${paid.ref}`);
    expect(jar.get(`kaizen_paid_${storeId}`)).toBe(`${paid.order}~${paid.ref}`);
  });
});
