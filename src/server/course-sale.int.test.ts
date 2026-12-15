import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { courseText } from "@/lib/course-text";
import { lockText } from "@/lib/lock-text";
import { marketPath } from "@/lib/paths";

/**
 * A paid course (D998, `docs/courses.md` step C2) against a real database: its pass made from the course's price and the course's gate set
 * to it; who may take it (a paid order of theirs, not refunded in full); the course in their account before they start it; Buy now putting
 * the course's own pass in the cart; the consent sentence the cart asks; the order page's course; back on the course after paying; and the
 * course's students, buyers and learners, names only for a member who may see customers.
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
vi.mock("./shopper-emails", () => ({ sendSignInCode: async () => null }));

const courses = await import("./courses");
const site = await import("./course-site");
const { courseStudents } = await import("./course-students");
const { holdsKey } = await import("./content-lock");
const { startSession } = await import("./customers");
const { buyPass, orderPasses, savePagePass } = await import("./page-pass");
const { passConsent } = await import("./pass-consent");
const { getOpenStore } = await import("./stores");
const { GET } = await import("@/app/api/unlock/route");

type Row = Record<string, unknown>;

const run = Date.now().toString(36);
let ids = 0;
const id = () => `${run}-${(ids += 1)}`;
let storeId: string;
let slug: string;
let course: { id: string; slug: string; lessons: string[] };
let passId: string;
let variantId: string;

const store = async () => (await getOpenStore(slug))!;
const ok = <T extends { ok: boolean }>(result: T): Extract<T, { ok: true }> => {
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result as Extract<T, { ok: true }>;
};

async function customer(email: string, name = ""): Promise<string> {
  const [row] = await db().execute<Row>(sql`
    insert into commerce.customers (store_id, email, name, email_verified_at) values (${storeId}::uuid, ${email}, ${name}, now()) returning id
  `);
  return String(row.id);
}

/** A paid order of the course's pass for this customer (or a guest, null), its payment captured now. */
async function bought(customerId: string | null, email = `buyer-${id()}@example.com`): Promise<string> {
  const [order] = await db().execute<Row>(sql`
    insert into commerce.orders (store_id, number, market_code, currency, locale, email, status, customer_id,
      subtotal_minor, shipping_minor, tax_minor, total_minor, billing_address, shipping_address)
    values (${storeId}::uuid, ${`C-${id()}`}, 'NO', 'NOK', 'nb-NO', ${email}, 'paid', ${customerId}::uuid, 49000, 0, 9800, 49000, '{}', '{}')
    returning id
  `);
  const orderId = String(order.id);
  await db().execute(sql`
    insert into commerce.order_lines (store_id, order_id, variant_id, unit_price_minor, total_minor, tax_minor, tax_rate, quantity, sku, title, tax_code, delivery)
    values (${storeId}::uuid, ${orderId}::uuid, ${variantId}::uuid, 49000, 49000, 9800, 0.25, 1, 'PASS', 'The course', 'txcd_10000000', 'digital')
  `);
  await db().execute(sql`
    insert into commerce.payments (store_id, order_id, provider, provider_reference, amount_minor, currency, status)
    values (${storeId}::uuid, ${orderId}::uuid, 'stripe', ${`cs_test_${run}${(ids += 1)}`}, 49000, 'NOK', 'captured')
  `);
  return orderId;
}

async function refund(orderId: string, minor: number): Promise<void> {
  const [payment] = await db().execute<Row>(sql`select id from commerce.payments where store_id = ${storeId}::uuid and order_id = ${orderId}::uuid limit 1`);
  await db().execute(sql`
    insert into commerce.refunds (store_id, payment_id, amount_minor, reason, status, kind)
    values (${storeId}::uuid, ${String(payment.id)}::uuid, ${minor}, 'requested_by_customer', 'succeeded', 'money')
  `);
}

beforeAll(async () => {
  slug = `course-sale-${run}`;
  const [access] = await db().execute<Row>(sql`
    insert into commerce.access_requests (email, name, store_name) values (${`${slug}@example.com`}, 'Test', 'Test') returning id
  `);
  const [made] = await db().execute<Row>(sql`select commerce.approve_access_request(${String(access.id)}::uuid, ${slug}, 'Test', null) as id`);
  storeId = String(made.id);
  const [owner] = await db().execute<Row>(sql`select account_id from commerce.store_members where store_id = ${storeId}::uuid limit 1`);
  const made2 = ok(await courses.createCourse(storeId, String(owner.account_id), "Sourdough at home"));
  const lessons: string[] = [];
  for (const name of ["Welcome", "The starter", "Baking"]) lessons.push(ok(await courses.addLesson(storeId, made2.id, name)).id);
  ok(await courses.publishCourse(storeId, made2.id, true));
  const detail = (await courses.getCourse(storeId, made2.id))!;
  course = { id: made2.id, slug: detail.slug, lessons: detail.lessons.map((lesson) => lesson.id) };
});

beforeEach(() => {
  jar.clear();
});

afterAll(async () => {
  await closeDb();
});

describe("a paid course (D998)", () => {
  it("is sold through its own pass, at its price in the main country, and its gate names the pass", async () => {
    const s = await store();
    const main = s.keptMarkets[0];
    const saved = ok(await savePagePass(s, { productId: null, title: "Sourdough at home", locale: "nb-NO", prices: { [main.code]: 49000 }, days: null }, null));
    passId = saved.pass.productId;
    ok(await courses.setCourseGate(storeId, course.id, { keys: ["pass"], pass: passId }));
    const [variant] = await db().execute<Row>(sql`select id from commerce.product_variants where store_id = ${storeId}::uuid and product_id = ${passId}::uuid`);
    variantId = String(variant.id);
    const detail = (await courses.getCourse(storeId, course.id))!;
    expect(detail.gate).toEqual({ keys: ["pass"], pass: passId });
    expect((await courses.listCourses(storeId)).find((row) => row.id === course.id)?.access).toBe("pass");
    // The pass is a product of the kind `pass`: hidden from the catalogue, on sale at once.
    const [product] = await db().execute<Row>(sql`select kind from commerce.products where store_id = ${storeId}::uuid and id = ${passId}::uuid`);
    expect(product).toMatchObject({ kind: "pass" });
  });

  it("opens to a signed-in customer with a paid order of it, and closes again when it is refunded in full", async () => {
    const buyer = await customer(`buyer-${run}@example.com`);
    await startSession(storeId, buyer);
    const gate = { keys: ["pass" as const], pass: passId };
    expect(await holdsKey({ owner: storeId }, gate)).toBe(false);
    expect((await site.learnerCourses(storeId, buyer)).map((row) => row.slug)).not.toContain(course.slug);
    const order = await bought(buyer);
    expect(await holdsKey({ owner: storeId }, gate)).toBe(true);
    // In My account before the first lesson: nothing done, the first lesson next.
    const mine = (await site.learnerCourses(storeId, buyer)).find((row) => row.slug === course.slug);
    expect(mine).toMatchObject({ done: 0, total: 3 });
    expect(mine?.next).toBeTruthy();
    await refund(order, 49000);
    expect(await holdsKey({ owner: storeId }, gate)).toBe(false);
    expect((await site.learnerCourses(storeId, buyer)).map((row) => row.slug)).not.toContain(course.slug);
  });

  it("puts the course's own pass in the cart on Buy, and goes on to the cart where payment cannot start yet", async () => {
    const market = (await store()).keptMarkets[0];
    const inCart = async () =>
      Number((await db().execute<Row>(sql`select count(*)::int as n from commerce.cart_lines where store_id = ${storeId}::uuid and variant_id = ${variantId}::uuid`))[0].n);
    const form = (courseId: string) => {
      const data = new FormData();
      data.set("store", slug);
      data.set("market", market.slug);
      data.set("course", courseId);
      return data;
    };
    const before = await inCart();
    expect(await buyPass(form(course.id), "https://example.com")).toBe(marketPath(slug, market.slug, "/cart"));
    expect(await inCart()).toBe(before + 1);
    // A course that sells nothing, or none at all, adds nothing.
    expect(await buyPass(form(randomUUID()), "https://example.com")).toBe(marketPath(slug, market.slug, "/cart"));
    expect(await buyPass(form("not-a-course"), "https://example.com")).toBe("/");
    expect(await inCart()).toBe(before + 1);
  });

  it("asks the course's consent for a basket of its pass, both sentences beside a page's pass", async () => {
    expect(await passConsent(storeId, "nb", [variantId])).toBe(courseText("nb").buyConsent);
    expect(await passConsent(storeId, "en", [])).toBe(lockText("en").passConsent);
    const s = await store();
    const page = ok(await savePagePass(s, { productId: null, title: "A guide", locale: "nb-NO", prices: { [s.keptMarkets[0].code]: 4900 }, days: null }, null));
    const [pageVariant] = await db().execute<Row>(sql`select id from commerce.product_variants where store_id = ${storeId}::uuid and product_id = ${page.pass.productId}::uuid`);
    expect(await passConsent(storeId, "en", [String(pageVariant.id)])).toBe(lockText("en").passConsent);
    expect(await passConsent(storeId, "en", [String(pageVariant.id), variantId])).toBe(`${lockText("en").passConsent} ${courseText("en").buyConsent}`);
  });

  it("names the course an order's pass opens, for the order page", async () => {
    const order = await bought(null);
    const passes = await orderPasses(storeId, order);
    expect(passes.variantIds).toEqual([variantId]);
    expect(passes.pages).toEqual([{ id: course.id, title: "Sourdough at home", path: `/courses/${course.slug}`, course: true }]);
  });

  it("sends the browser Stripe brings back to the course, opened for it", async () => {
    const order = await bought(null);
    const [payment] = await db().execute<Row>(sql`select provider_reference as ref from commerce.payments where store_id = ${storeId}::uuid and order_id = ${order}::uuid`);
    const answer = await GET(new Request(`https://shop.test/api/unlock?paid=${order}&course=${course.id}&session_id=${String(payment.ref)}`));
    expect(answer.status).toBe(303);
    expect(answer.headers.get("Location")).toMatch(new RegExp(`/courses/${course.slug}$`));
    expect(await holdsKey({ owner: storeId }, { keys: ["pass"], pass: passId })).toBe(true);
    // Another course of the store is not the place the order goes back to: its order page instead.
    const other = await GET(new Request(`https://shop.test/api/unlock?paid=${order}&course=${randomUUID()}&session_id=${String(payment.ref)}`));
    expect(other.headers.get("Location")).toContain(`/order/${order}`);
  });

  it("lists the course's students, buyers and learners, the latest first, names only for a member who may see customers", async () => {
    const learner = await customer(`learner-${run}@example.com`, "Lena Learner");
    const buyer = await customer(`student-${run}@example.com`);
    await db().execute(sql`
      insert into commerce.course_progress (store_id, course_id, lesson_id, customer_id, done_at)
      values (${storeId}::uuid, ${course.id}::uuid, ${course.lessons[0]}::uuid, ${learner}::uuid, now() - interval '2 days'),
             (${storeId}::uuid, ${course.id}::uuid, ${course.lessons[1]}::uuid, ${learner}::uuid, now() - interval '1 day')
    `);
    await bought(buyer, `student-${run}@example.com`);
    const seen = await courseStudents(storeId, { id: course.id, pass: passId }, true);
    const byId = new Map(seen.students.map((student) => [student.customerId, student]));
    expect(byId.get(learner)).toMatchObject({ who: "Lena Learner", done: 2, lastLesson: "The starter", boughtAt: null });
    expect(byId.get(buyer)).toMatchObject({ who: `student-${run}@example.com`, done: 0, lastLesson: null });
    expect(byId.get(buyer)?.boughtAt).toBeTruthy();
    // The buyer bought just now: before the learner, whose last lesson was a day ago.
    expect(seen.students.findIndex((s) => s.customerId === buyer)).toBeLessThan(seen.students.findIndex((s) => s.customerId === learner));
    expect(seen.total).toBe(seen.students.length);
    const hidden = await courseStudents(storeId, { id: course.id, pass: passId }, false);
    expect(hidden.students.every((student) => student.who === null)).toBe(true);
    // A course that sells nothing lists its learners only.
    expect((await courseStudents(storeId, { id: course.id, pass: null }, true)).students.map((s) => s.customerId)).not.toContain(buyer);
  });
});
