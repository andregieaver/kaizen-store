import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { marketPath } from "@/lib/paths";

import type { Account, Membership } from "./auth";

/**
 * Selling courses from a workspace's course site (D1008, `docs/courses.md` C4.2) against a real database: who may set a course's price in a
 * workspace and in a store; Buy on the course site putting the course's pass alone in its unseen cart and coming back to the course when
 * payment cannot start; Course sales listing each order that bought a course (paid back, test, names only for those who may see customers);
 * and its refund, which repays the whole order of passes and refuses an order that holds anything else.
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
const sent = vi.hoisted(() => ({ refunded: [] as unknown[][] }));
vi.mock("./shopper-emails", () => ({ sendSignInCode: async () => null, sendRefunded: async (...args: unknown[]) => void sent.refunded.push(args) }));
// Stripe is not asked here: the refund is taken as made, and what it was asked is checked.
const refunds = vi.hoisted(() => ({ asked: [] as unknown[][] }));
vi.mock("./order-admin", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./order-admin")>()),
  refundOrder: async (...args: unknown[]) => {
    refunds.asked.push(args);
    return { ok: true, refundId: randomUUID(), amountMinor: (args[2] as { amountMinor: number }).amountMinor };
  },
}));

const courses = await import("./courses");
const selling = await import("./course-selling");
const { buyPass, savePagePass } = await import("./page-pass");
const { getStore } = await import("./stores");

type Row = Record<string, unknown>;

const run = Date.now().toString(36);
let ids = 0;
const id = () => `${run}-${(ids += 1)}`;
let ownerId: string;
let slug: string;
let storeId: string;
let course: { id: string; slug: string };
let variantId: string;

const ok = <T extends { ok: boolean }>(result: T): Extract<T, { ok: true }> => {
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result as Extract<T, { ok: true }>;
};
const member = async (storeSlug: string, extra: Partial<Membership> = {}): Promise<Membership> => ({
  account: { id: ownerId } as Account,
  store: (await getStore(storeSlug))!,
  role: "owner",
  ...extra,
});

/**
 * A paid order of a course's pass (and, `goods`, a line that is no pass, as a store's order may hold), its payment captured now on the given Stripe account;
 * in the workspace unless another store and its pass's variant are given.
 */
async function sold(customerId: string | null, options: { goods?: boolean; account?: string; store?: string; variant?: string } = {}): Promise<string> {
  const store = options.store ?? storeId;
  const [order] = await db().execute<Row>(sql`
    insert into commerce.orders (store_id, number, market_code, currency, locale, email, status, customer_id,
      subtotal_minor, shipping_minor, tax_minor, total_minor, billing_address, shipping_address)
    values (${store}::uuid, ${`S-${id()}`}, 'NO', 'NOK', 'nb-NO', ${`guest-${id()}@example.com`}, 'paid', ${customerId}::uuid, 49000, 0, 9800, 49000, '{}', '{}')
    returning id
  `);
  const orderId = String(order.id);
  await db().execute(sql`
    insert into commerce.order_lines (store_id, order_id, variant_id, unit_price_minor, total_minor, tax_minor, tax_rate, quantity, sku, title, tax_code, delivery)
    values (${store}::uuid, ${orderId}::uuid, ${options.variant ?? variantId}::uuid, 49000, 49000, 9800, 0.25, 1, 'PASS', 'Morning yoga', 'txcd_10000000', 'digital')
  `);
  if (options.goods) {
    await db().execute(sql`
      insert into commerce.order_lines (store_id, order_id, variant_id, unit_price_minor, total_minor, tax_minor, tax_rate, quantity, sku, title, tax_code, delivery)
      values (${store}::uuid, ${orderId}::uuid, null, 0, 0, 0, 0.25, 1, 'MAT', 'A yoga mat', 'txcd_99999999', 'digital')
    `);
  }
  await db().execute(sql`
    insert into commerce.payments (store_id, order_id, provider, provider_reference, provider_account, amount_minor, currency, status)
    values (${store}::uuid, ${orderId}::uuid, 'stripe', ${`pi_${run}${(ids += 1)}`}, ${options.account ?? null}, 49000, 'NOK', 'captured')
  `);
  return orderId;
}

async function refunded(orderId: string, minor: number): Promise<void> {
  const [payment] = await db().execute<Row>(sql`select id from commerce.payments where store_id = ${storeId}::uuid and order_id = ${orderId}::uuid limit 1`);
  await db().execute(sql`
    insert into commerce.refunds (store_id, payment_id, amount_minor, reason, status, kind)
    values (${storeId}::uuid, ${String(payment.id)}::uuid, ${minor}, 'requested_by_customer', 'succeeded', 'money')
  `);
}

beforeAll(async () => {
  const [account] = await db().execute<Row>(sql`insert into commerce.accounts (email, name) values (${`teacher-${run}@example.com`}, 'Anna') returning id`);
  ownerId = String(account.id);
  const [made] = await db().execute<Row>(sql`select commerce.make_workspace(${ownerId}::uuid, 'Morning yoga', 'NO', 'NOK', 'nb-NO') as id`);
  storeId = String(made.id);
  const [row] = await db().execute<Row>(sql`select slug from commerce.stores where id = ${storeId}::uuid`);
  slug = String(row.slug);
  const made2 = ok(await courses.createCourse(storeId, ownerId, "Morning yoga"));
  for (const name of ["Breathing", "Sun salutation"]) ok(await courses.addLesson(storeId, made2.id, name));
  ok(await courses.publishCourse(storeId, made2.id, true));
  course = { id: made2.id, slug: (await courses.getCourse(storeId, made2.id))!.slug };
});

beforeEach(() => {
  jar.clear();
});

afterAll(async () => {
  await closeDb();
});

describe("who may sell a course (D1008)", () => {
  it("a workspace's owner, with Courses' key: it has no products and no shop", async () => {
    const owner = await member(slug);
    expect(owner.store.workspace).toBe(true);
    expect(selling.courseSaleOff(owner)).toBeNull();
    expect(selling.courseSaleOff(await member(slug, { role: "admin", permissions: ["courses:read"] }))).toBe("rights");
    expect(selling.courseSaleOff(await member(slug, { role: "admin", permissions: ["courses:write"] }))).toBeNull();
    // Course sales: Courses' keys in a workspace, which has no Orders.
    expect(selling.canSeeCourseSales(await member(slug, { role: "admin", permissions: ["courses:read"] }))).toBe(true);
    expect(selling.canSeeCourseSales(await member(slug, { role: "admin", permissions: ["courses:read"] }), true)).toBe(false);
  });

  it("a store's with its shop and the products' key, and its sales with the orders' key too", async () => {
    const storeSlug = `course-shop-${run}`;
    const [access] = await db().execute<Row>(sql`insert into commerce.access_requests (email, name, store_name) values (${`${storeSlug}@example.com`}, 'Test', 'Test') returning id`);
    await db().execute(sql`select commerce.approve_access_request(${String(access.id)}::uuid, ${storeSlug}, 'Test', null)`);
    expect(selling.courseSaleOff(await member(storeSlug))).toBeNull();
    expect(selling.courseSaleOff(await member(storeSlug, { role: "admin", permissions: ["courses:write"] }))).toBe("rights");
    expect(selling.canSeeCourseSales(await member(storeSlug, { role: "admin", permissions: ["courses:write"] }))).toBe(false);
    expect(selling.canSeeCourseSales(await member(storeSlug, { role: "admin", permissions: ["courses:write", "orders:write"] }), true)).toBe(true);
    await db().execute(sql`update commerce.stores set features = array_remove(features, 'shop') where slug = ${storeSlug}`);
    expect(selling.courseSaleOff(await member(storeSlug))).toBe("shop");
  });
});

describe("a workspace's course site sells a course (D1008)", () => {
  it("sells it through its own pass, and says where its payments stand", async () => {
    const store = (await getStore(slug))!;
    const saved = ok(await savePagePass(store, { productId: null, title: "Morning yoga", locale: "nb-NO", prices: { NO: 49000 }, days: null }, null));
    ok(await courses.setCourseGate(storeId, course.id, { keys: ["pass"], pass: saved.pass.productId }));
    const [variant] = await db().execute<Row>(sql`select id from commerce.product_variants where store_id = ${storeId}::uuid and product_id = ${saved.pass.productId}::uuid`);
    variantId = String(variant.id);
    // A workspace takes test payments from the start (D748 E7), while Kaizena Flow has its test keys: the course's page asks the same.
    vi.stubEnv("STRIPE_SECRET_KEY_TEST", "sk_test_stub");
    vi.stubEnv("STRIPE_PUBLISHABLE_KEY_TEST", "pk_test_stub");
    expect(await selling.salePaymentMode(storeId, "NO")).toBe("test");
    await db().execute(sql`update commerce.payment_providers set enabled = false where store_id = ${storeId}::uuid`);
    expect(await selling.salePaymentMode(storeId, "NO")).toBeNull();
    await db().execute(sql`update commerce.payment_providers set enabled = true where store_id = ${storeId}::uuid`);
    vi.unstubAllEnvs();
  });

  it("puts the course's pass alone in its unseen cart on Buy, and comes back to the course where payment cannot start", async () => {
    const store = (await getStore(slug))!;
    const market = store.keptMarkets[0];
    const form = (courseId: string) => {
      const data = new FormData();
      data.set("store", slug);
      data.set("market", market.slug);
      data.set("course", courseId);
      return data;
    };
    const lines = async () =>
      (await db().execute<Row>(sql`select variant_id from commerce.cart_lines where store_id = ${storeId}::uuid`)).map((row) => String(row.variant_id));
    // Another pass left from a payment not finished goes when this course is bought.
    const other = ok(await savePagePass(store, { productId: null, title: "Evening yoga", locale: "nb-NO", prices: { NO: 29000 }, days: null }, null));
    const [otherVariant] = await db().execute<Row>(sql`select id from commerce.product_variants where store_id = ${storeId}::uuid and product_id = ${other.pass.productId}::uuid`);
    const { changeLine } = await import("./cart");
    const { resolveCoursePassShop } = await import("./shop");
    const shop = (await resolveCoursePassShop(slug, market.slug))!;
    expect(shop.store.slug).toBe(slug);
    expect((await changeLine({ storeId, market: shop.market }, String(otherVariant.id), 1, "set")).outcome).toBe("added");
    expect(await lines()).toEqual([String(otherVariant.id)]);
    // No Stripe here: payment cannot start, and the buyer is back on the course (a workspace has no cart page).
    expect(await buyPass(form(course.id), "https://example.com")).toBe(marketPath(slug, market.slug, `/courses/${course.slug}`));
    expect(await lines()).toEqual([variantId]);
    // Its cart offers nothing but passes: goods, even priced, are no workspace's to sell.
    const [mat] = await db().execute<Row>(sql`
      insert into commerce.products (store_id, handle, tax_code, kind, status) values (${storeId}::uuid, ${`guide-${run}`}, 'txcd_10000000', 'goods', 'draft') returning id`);
    const matId = String(mat.id);
    await db().execute(sql`insert into commerce.product_translations (store_id, product_id, locale, title) values (${storeId}::uuid, ${matId}::uuid, 'nb-NO', 'A yoga guide')`);
    await db().execute(sql`insert into commerce.product_media (store_id, product_id, url) values (${storeId}::uuid, ${matId}::uuid, 'https://example.com/g.webp')`);
    const [matVariant] = await db().execute<Row>(sql`
      insert into commerce.product_variants (store_id, product_id, sku, options, delivery) values (${storeId}::uuid, ${matId}::uuid, ${`GUIDE-${run}`}, '{}'::jsonb, 'digital')
      returning id`);
    await db().execute(sql`select commerce.set_price(${String(matVariant.id)}::uuid, ${market.code}, 19900)`);
    await db().execute(sql`update commerce.products set status = 'active' where store_id = ${storeId}::uuid and id = ${matId}::uuid`);
    expect((await changeLine({ storeId, market: shop.market }, String(matVariant.id), 1, "set")).outcome).not.toBe("added");
    expect(await lines()).toEqual([variantId]);
    // A course that sells nothing goes back to the courses, and a workspace's other buys are no shop's.
    expect(await buyPass(form(randomUUID()), "https://example.com")).toBe(marketPath(slug, market.slug, "/courses"));
    const page = new FormData();
    page.set("store", slug);
    page.set("market", market.slug);
    page.set("page", randomUUID());
    expect(await buyPass(page, "https://example.com")).toBe("/");
  });
});

describe("Course sales (D1008)", () => {
  it("lists each order that bought a course, the latest first: what was paid back, a test sale, names only for who may see customers", async () => {
    const [buyer] = await db().execute<Row>(sql`
      insert into commerce.customers (store_id, email, name, email_verified_at) values (${storeId}::uuid, ${`kari-${run}@example.com`}, 'Kari', now()) returning id
    `);
    await db().execute(sql`insert into commerce.stripe_accounts (store_id, mode, account_id) values (${storeId}::uuid, 'test', ${`acct_t${run}`})`);
    const paid = await sold(String(buyer.id));
    const test = await sold(null, { account: `acct_t${run}` });
    const back = await sold(null);
    await refunded(back, 49000);
    const part = await sold(null);
    await refunded(part, 9000);
    const { sales, total } = await selling.courseSales(storeId, true);
    const by = new Map(sales.map((sale) => [sale.orderId, sale]));
    expect(by.get(paid)).toMatchObject({ who: "Kari", totalMinor: 49000, refundedMinor: 0, test: false, passesOnly: true, course: { id: course.id, title: "Morning yoga" } });
    expect(by.get(test)).toMatchObject({ test: true });
    expect(by.get(back)).toMatchObject({ refundedMinor: 49000 });
    expect(by.get(part)).toMatchObject({ refundedMinor: 9000 });
    expect(total).toBe(sales.length);
    expect(sales.map((sale) => sale.orderId).slice(0, 4)).toEqual([part, back, test, paid]);
    expect((await selling.courseSales(storeId, false)).sales.every((sale) => sale.who === null)).toBe(true);
  });

  it("refunds the whole of what is left of an order of passes, and tells the buyer", async () => {
    const order = await sold(null);
    await refunded(order, 9000);
    refunds.asked.length = 0;
    sent.refunded.length = 0;
    const answer = await selling.refundCourseSale(storeId, order, ownerId);
    expect(answer).toEqual({ ok: true, amountMinor: 40000, currency: "NOK" });
    expect(refunds.asked).toHaveLength(1);
    expect(refunds.asked[0].slice(0, 3)).toEqual([storeId, order, { amountMinor: 40000, reason: "Course refunded", restock: [] }]);
    expect(sent.refunded).toHaveLength(1);
  });

  it("refuses an order paid back already, and one that bought no course", async () => {
    const back = await sold(null);
    await refunded(back, 49000);
    expect(await selling.refundCourseSale(storeId, back, ownerId)).toEqual({ ok: false, problem: "nothing" });
    expect(await selling.refundCourseSale(storeId, randomUUID(), ownerId)).toEqual({ ok: false, problem: "gone" });
  });

  it("leaves a store's order that holds goods too to its own page", async () => {
    const storeSlug = `course-shop-${run}`;
    // Its shop back on (the test above switched it off).
    await db().execute(sql`update commerce.stores set features = array_append(features, 'shop') where slug = ${storeSlug} and not ('shop' = any (features))`);
    const shop = (await getStore(storeSlug))!;
    const made = ok(await courses.createCourse(shop.id, ownerId, "Pottery"));
    const pass = ok(await savePagePass(shop, { productId: null, title: "Pottery", locale: "nb-NO", prices: { [shop.keptMarkets[0].code]: 49000 }, days: null }, null));
    ok(await courses.setCourseGate(shop.id, made.id, { keys: ["pass"], pass: pass.pass.productId }));
    const [variant] = await db().execute<Row>(sql`select id from commerce.product_variants where store_id = ${shop.id}::uuid and product_id = ${pass.pass.productId}::uuid`);
    const order = await sold(null, { goods: true, store: shop.id, variant: String(variant.id) });
    expect(await selling.refundCourseSale(shop.id, order, ownerId)).toEqual({ ok: false, problem: "mixed" });
    expect((await selling.courseSales(shop.id, true)).sales).toEqual([expect.objectContaining({ orderId: order, passesOnly: false, course: { id: made.id, title: "Pottery" } })]);
  });
});
