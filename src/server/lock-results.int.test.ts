import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { WEBSITE_WORDS } from "@/lib/admin-words/website";
import { gateIndex } from "@/lib/content-lock";
import { gateRow } from "@/lib/content-lock-edits";
import { newPageContent, pageInput, type PageRow } from "@/lib/page-content";

/**
 * What a locked page brings in and the AI manager's lock (D988, `docs/locked-content.md` 7): readers who opened it over the last 30 days, a
 * paid page's passes sold and their total (paid, not refunded in full, within the 30 days); a page whose lock is only in its draft counts
 * nothing yet. `edit_page` locks and unlocks a page's draft, makes a paid lock's pass at the owner's price once, and refuses what the store
 * cannot do; `list_pages` gives each locked page's results.
 */

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));
vi.mock("next/server", () => ({ connection: async () => {}, after: () => {} }));

const { closeDb, db } = await import("@/db/client");
const { newStore } = await import("./inventory-test-support");
const { LOCK_RESULT_DAYS, lockLineFor, lockResults } = await import("./lock-results");
const { runOwnerTool } = await import("./owner-tools");
const { savePagePass } = await import("./page-pass");
const pages = await import("./pages");
const stores = await import("./stores");

type Row = Record<string, unknown>;
type TestStore = Awaited<ReturnType<typeof newStore>>;

let s: TestStore;
const ids: Record<string, string> = {};
const newId = () => randomUUID();
const store = async () => (await stores.currentStore(s.slug))!;
const ctx = async () => ({ account: s.member.account, store: await store(), invalidate: () => {}, holder: { role: "owner" as const } });
const text = (words: string): PageRow => ({ id: newId(), type: "row", layout: "1", columns: [{ id: newId(), blocks: [{ id: newId(), type: "heading", text: words, level: 2 }] }] });

/** A page of three rows, published with `gate` under the second (or open), its draft the same. */
async function page(slug: string, gate: PageRow | null, published = true): Promise<string> {
  const rows = [text("One"), text("Two"), ...(gate ? [gate] : []), text("Three")];
  const parsed = pageInput.safeParse({ ...newPageContent(), title: `Guide ${slug}`, slug, rows });
  if (!parsed.success) throw new Error(JSON.stringify(parsed.error.issues.slice(0, 3)));
  const json = JSON.stringify(parsed.data);
  const [row] = await db().execute<Row>(sql`
    insert into commerce.pages (store_id, type, slug, draft, published, published_at, first_published_at)
    values (${s.storeId}::uuid, 'page', ${slug}, ${json}::jsonb, ${published ? json : null}::jsonb, ${published ? sql`now()` : null}, ${published ? sql`now()` : null})
    returning id
  `);
  return (ids[slug] = String(row.id));
}

/** Readers who opened `pageId` on the store's day `daysAgo` days back. */
async function opened(pageId: string, daysAgo: number, unlocks: number): Promise<void> {
  const zone = (await store()).timeZone;
  await db().execute(sql`
    insert into commerce.page_unlocks (page_id, store_id, day, unlocks)
    values (${pageId}::uuid, ${s.storeId}::uuid, (now() at time zone ${zone})::date - ${daysAgo}::int, ${unlocks})
  `);
}

/** An order of the pass's variant placed `daysAgo` days back, paid (captured) or not, in the main country's currency. */
async function passOrder(variantId: string, minor: number, paid: boolean, daysAgo = 0): Promise<string> {
  const main = (await store()).keptMarkets[0];
  const [order] = await db().execute<Row>(sql`
    insert into commerce.orders (store_id, number, market_code, currency, locale, email, status,
      subtotal_minor, shipping_minor, tax_minor, total_minor, billing_address, shipping_address, placed_at)
    values (${s.storeId}::uuid, ${`L-${newId().slice(0, 8)}`}, ${main.code}, ${main.nativeCurrency}, 'nb-NO', 'reader@example.com',
      ${paid ? "paid" : "pending_payment"}, ${minor}, 0, ${Math.round(minor / 5)}, ${minor}, '{}', '{}', now() - make_interval(days => ${daysAgo}))
    returning id
  `);
  const orderId = String(order.id);
  await db().execute(sql`
    insert into commerce.order_lines (store_id, order_id, variant_id, unit_price_minor, total_minor, tax_minor, tax_rate, quantity, sku, title, tax_code, delivery)
    values (${s.storeId}::uuid, ${orderId}::uuid, ${variantId}::uuid, ${minor}, ${minor}, ${Math.round(minor / 5)}, 0.25, 1, 'PASS', 'The guide', 'txcd_10000000', 'digital')
  `);
  if (paid) {
    await db().execute(sql`
      insert into commerce.payments (store_id, order_id, provider, provider_reference, amount_minor, currency, status)
      values (${s.storeId}::uuid, ${orderId}::uuid, 'stripe', ${`pi_${newId()}`}, ${minor}, ${main.nativeCurrency}, 'captured')
    `);
  }
  return orderId;
}

async function refundAll(orderId: string, minor: number): Promise<void> {
  const [payment] = await db().execute<Row>(sql`select id from commerce.payments where store_id = ${s.storeId}::uuid and order_id = ${orderId}::uuid limit 1`);
  await db().execute(sql`
    insert into commerce.refunds (store_id, payment_id, amount_minor, reason, status, kind)
    values (${s.storeId}::uuid, ${String(payment.id)}::uuid, ${minor}, 'requested_by_customer', 'succeeded', 'money')
  `);
}

beforeAll(async () => {
  s = await newStore("locks");
});

afterAll(async () => {
  await closeDb();
});

describe("what a locked page brought in (D988)", () => {
  it("counts the readers who opened an email page in the last 30 days, on the store's clock", async () => {
    const id = await page("free-guide", gateRow(newId, "nb-NO", ["email"]));
    await opened(id, 0, 5);
    await opened(id, LOCK_RESULT_DAYS - 1, 2);
    await opened(id, LOCK_RESULT_DAYS, 7);
    await page("open-page", null);
    await page("draft-lock", gateRow(newId, "nb-NO", ["email"]), false);
    const results = await lockResults(await store(), "page");
    expect(results[id]).toEqual({ kind: "email", opened: 7, sold: 0, earned: null, free: 0 });
    expect(results[ids["open-page"]]).toBeUndefined();
    expect(results[ids["draft-lock"]]).toBeUndefined();
    expect(Object.keys(await lockResults(await store(), "page", [ids["open-page"], "not-an-id"]))).toEqual([]);
    expect(await lockLineFor(await store(), "page", id, WEBSITE_WORDS.en.list.lock, "en-GB")).toBe("Free with email · 7 opened in 30 days");
    // Kaizena Flow's own pages are counted apart from every store's.
    expect((await lockResults(null, "page"))[id]).toBeUndefined();
  });

  it("counts a paid page's passes paid in the last 30 days and not refunded in full, and what they came to", async () => {
    const st = await store();
    const main = st.keptMarkets[0];
    const saved = await savePagePass(st, { productId: null, title: "The guide", locale: "nb-NO", prices: { [main.code]: 4900 }, days: null }, null);
    if (!saved.ok) throw new Error(saved.problem);
    const pass = saved.pass.productId;
    const [variant] = await db().execute<Row>(sql`select id from commerce.product_variants where store_id = ${s.storeId}::uuid and product_id = ${pass}::uuid`);
    const variantId = String(variant.id);
    const id = await page("paid-guide", gateRow(newId, "nb-NO", ["pass"], undefined, pass));
    await passOrder(variantId, 4900, true);
    await passOrder(variantId, 4900, true, 3);
    await passOrder(variantId, 4900, false);
    await passOrder(variantId, 4900, true, LOCK_RESULT_DAYS + 5);
    await refundAll(await passOrder(variantId, 4900, true), 4900);
    await opened(id, 1, 1);
    const result = (await lockResults(st, "page", [id]))[id];
    expect(result).toEqual({ kind: "pass", opened: 1, sold: 2, earned: { minor: 9800, currency: main.nativeCurrency }, free: 0 });
    expect(await lockLineFor(st, "page", id, WEBSITE_WORDS.en.list.lock, "en-GB")).toMatch(/^Pay to read · 2 sold for .*98.* in 30 days$/);
  });
});

describe("the AI manager's lock (D988)", () => {
  it("locks a page's draft under the row asked, leaves the site as it was, and takes the lock away again", async () => {
    await page("ai-guide", null);
    const c = await ctx();
    const locked = (await runOwnerTool(c, "edit_page", { page: "ai-guide", changes: [{ do: "lock", who: "email", after: 1 }] })) as { done: string };
    expect(locked.done).toMatch(/^Locked the page under row 1: readers give their email/);
    const draft = (await pages.getPageForEdit(s.storeId, ids["ai-guide"], "page"))!;
    expect(gateIndex(draft.draft.rows)).toBe(1);
    expect(draft.state).toBe("changed");
    expect((await lockResults(c.store, "page", [ids["ai-guide"]]))[ids["ai-guide"]]).toBeUndefined();
    const open = (await runOwnerTool(c, "edit_page", { page: "ai-guide", changes: [{ do: "unlock" }] })) as { done: string };
    expect(open.done).toMatch(/^Took the lock away/);
    expect(gateIndex((await pages.getPageForEdit(s.storeId, ids["ai-guide"], "page"))!.draft.rows)).toBe(-1);
  });

  it("sells a page at the owner's price once, and leaves a price the page has to the builder", async () => {
    await page("ai-paid", null);
    const c = await ctx();
    const main = c.store.keptMarkets[0];
    await expect(runOwnerTool(c, "edit_page", { page: "ai-paid", changes: [{ do: "lock", who: "pay" }] })).rejects.toThrow(/Give the page its price/);
    await runOwnerTool(c, "edit_page", { page: "ai-paid", changes: [{ do: "lock", who: "pay", price: 49 }] });
    const draft = (await pages.getPageForEdit(s.storeId, ids["ai-paid"], "page"))!.draft;
    const pass = draft.rows[gateIndex(draft.rows)].gate!.pass!;
    const [product] = await db().execute<Row>(sql`
      select p.kind, cp.amount_minor from commerce.products p
      join commerce.product_variants v on v.store_id = p.store_id and v.product_id = p.id
      join commerce.current_prices cp on cp.variant_id = v.id and cp.market_code = ${main.code}
      where p.store_id = ${s.storeId}::uuid and p.id = ${pass}::uuid
    `);
    expect({ kind: product.kind, minor: Number(product.amount_minor) }).toEqual({ kind: "pass", minor: 4900 });
    await expect(runOwnerTool(c, "edit_page", { page: "ai-paid", changes: [{ do: "lock", who: "pay", price: 59 }] })).rejects.toThrow(/has its price already/);
    // Locked again for pay without a price: the page's pass stays.
    await runOwnerTool(c, "edit_page", { page: "ai-paid", changes: [{ do: "lock", who: "pay", after: 4 }] });
    const again = (await pages.getPageForEdit(s.storeId, ids["ai-paid"], "page"))!.draft;
    expect(gateIndex(again.rows)).toBe(3);
    expect(again.rows[3].gate).toEqual({ keys: ["pass"], pass });
  });

  it("refuses what the store cannot do: members with no plans, and any lock with customer accounts off", async () => {
    await page("ai-refused", null);
    const c = await ctx();
    await expect(runOwnerTool(c, "edit_page", { page: "ai-refused", changes: [{ do: "lock", who: "members" }] })).rejects.toThrow(/sells no plans yet/);
    await expect(runOwnerTool({ ...c, store: { ...c.store, customerAccounts: "off" } }, "edit_page", { page: "ai-refused", changes: [{ do: "lock", who: "email" }] })).rejects.toThrow(
      /turn customer accounts on/,
    );
    // A member who writes the site (the Content role) but may not change products sets no price.
    const content = { ...c, holder: { role: "admin" as const, permissions: ["website:write", "products:read"] } };
    await expect(runOwnerTool(content, "edit_page", { page: "ai-refused", changes: [{ do: "lock", who: "pay", price: 10 }] })).rejects.toThrow(/may change products/);
  });

  it("gives each locked page's results in list_pages", async () => {
    const answer = (await runOwnerTool(await ctx(), "list_pages", { type: "page" })) as { pages: { address: string; lock?: unknown }[] };
    const by = new Map(answer.pages.map((p) => [p.address, p.lock]));
    expect(by.get("free-guide")).toEqual({ key: "email", opened_30_days: 7 });
    expect(by.get("paid-guide")).toMatchObject({ key: "pay", opened_30_days: 1, sold_30_days: 2, earned_30_days: expect.stringMatching(/98/) });
    expect(by.get("open-page")).toBeUndefined();
  });
});
