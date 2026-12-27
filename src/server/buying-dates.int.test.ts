import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { buyingSentence } from "@/lib/buying-dates";
import { nbShowroom } from "@/lib/messages/nb-showroom";

import { makeStore, no, paidOrder, type Fixture } from "./invoice-test-fixture";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));
vi.mock("next/server", () => ({ connection: async () => {}, after: () => {} }));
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

const { changeLine, getCart } = await import("./cart");
const { cartSummary } = await import("./cart-summary");
const { bundleForEdit } = await import("./bundles");
const { getBuyingDates, getVariantStock } = await import("./catalog");
const { tileFacts } = await import("./shop-tiles");
const { showroomFacts } = await import("./showroom");
const { togetherSaid } = await import("./sold-together");

type Row = Record<string, unknown>;

/**
 * The dates a showroom's works can be bought between (D1053), through the app's own readers and writers: a work a published showroom with
 * dates lists is refused alike by the cart's add, the cart's lines and `placeOrder()` outside them, and sold inside them; its tile and its
 * label are told the sentence and get no button; its stock is said as before (a held work is never "sold"); a product the showroom does
 * not list, another store and a page taken down are not held. What the database decides is in `src/db/buying-dates.test.ts`.
 */

let fx: Fixture;
let other: Fixture;
let work: { productId: string; variantId: string };
let mug: { productId: string; variantId: string };
let category: string;
let pageId: string;
let zone: string;

// The work is a product of one variant, which a tile can buy; the mug is what the showroom does not list.
const WORK = "DEMO-TOTE";
const MUG = "DEMO-MUG-WHITE";

const variantOf = async (f: Fixture, sku: string) => {
  const [row] = await db().execute<Row>(sql`select product_id, id from commerce.product_variants where store_id = ${f.storeId}::uuid and sku = ${sku}`);
  return { productId: String(row.product_id), variantId: String(row.id) };
};
/** A moment as the builder keeps it (`Date.toISOString()`), so many days from now. */
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
type Dates = { buyFrom?: string; buyUntil?: string };
const showroom = (dates: Dates) =>
  JSON.stringify({
    title: "Show",
    rows: [{ id: "r1", columns: [{ id: "c1", blocks: [{ id: "b1", type: "showroom", categories: [category], tags: [], sort: "newest", limit: 24, title: "", text: "", ...dates }] }] }],
  });
/** The showroom as published now with these dates: what the builder's Publish writes. */
const publish = (dates: Dates) => db().execute(sql`update commerce.pages set published = ${showroom(dates)}::jsonb, published_at = now() where id = ${pageId}::uuid`);
const shop = () => ({ storeId: fx.storeId, market: no });
const tile = async (productId: string) => (await tileFacts(fx.storeId, no, [productId])).facts[productId];

beforeAll(async () => {
  fx = await makeStore("dates");
  other = await makeStore("dates-other");
  work = await variantOf(fx, WORK);
  mug = await variantOf(fx, MUG);
  const [store] = await db().execute<Row>(sql`select time_zone from commerce.stores where id = ${fx.storeId}::uuid`);
  zone = String(store.time_zone);
  const [term] = await db().execute<Row>(sql`
    insert into commerce.terms (store_id, content_type, kind, name, slug) values (${fx.storeId}::uuid, 'product', 'category', 'Works', 'works') returning id
  `);
  category = String(term.id);
  await db().execute(sql`insert into commerce.product_terms (store_id, product_id, term_id) values (${fx.storeId}::uuid, ${work.productId}::uuid, ${category}::uuid)`);
  const [page] = await db().execute<Row>(sql`
    insert into commerce.pages (store_id, type, slug, draft, published, published_at)
    values (${fx.storeId}::uuid, 'page', 'show', ${showroom({})}::jsonb, ${showroom({})}::jsonb, now()) returning id
  `);
  pageId = String(page.id);
}, 120_000);

afterAll(async () => {
  await closeDb();
});

describe("a showroom without dates", () => {
  it("holds nothing: its works are bought as any product", async () => {
    expect((await getBuyingDates(fx.storeId, [work.variantId])).size).toBe(0);
    const fact = await tile(work.productId);
    expect(fact.buy).not.toBeNull();
    expect(fact).not.toHaveProperty("buying");
    jar.clear();
    expect(await changeLine(shop(), work.variantId, 1, "add")).toMatchObject({ outcome: "added" });
    expect(await changeLine(shop(), mug.variantId, 1, "add")).toMatchObject({ outcome: "added" });
    expect((await getCart(shop())).lines.map((l) => l.status)).toEqual(["ok", "ok"]);
  });
});

describe("before the first moment the works can be bought", () => {
  it("refuses the work in the cart's add, in the cart's lines and in placeOrder(), and sells what the showroom does not list", async () => {
    const stockBefore = (await getVariantStock(fx.storeId, [work.variantId])).get(work.variantId);
    const from = inDays(2);
    await publish({ buyFrom: from });
    expect((await getBuyingDates(fx.storeId, [work.variantId, mug.variantId])).get(work.variantId)).toEqual({ open: false, opens: from, until: null });
    expect((await getBuyingDates(fx.storeId, [work.variantId, mug.variantId])).has(mug.variantId)).toBe(false);

    // The line put in the cart while the work could be bought is unavailable now, and the cart cannot go to checkout with it.
    const cart = await getCart(shop());
    expect(Object.fromEntries(cart.lines.map((l) => [l.variantId, l.status]))).toEqual({ [work.variantId]: "unavailable", [mug.variantId]: "ok" });
    expect((await cartSummary(shop(), cart)).blocked).toBe(true);
    expect(await changeLine(shop(), work.variantId, 1, "add")).toMatchObject({ outcome: "unavailable" });
    await expect(paidOrder(fx, [[WORK, 1]])).rejects.toThrow(/placeOrder: unavailable/);
    expect((await paidOrder(fx, [[MUG, 1]])).lines.map((l) => l.sku)).toEqual([MUG]);

    // Its tile, and its label in the room, are told when it opens and get no button; its stock is said as it was: held is not sold.
    const fact = await tile(work.productId);
    expect(fact.buy).toBeNull();
    expect(fact.buying).toEqual({ open: false, text: buyingSentence({ open: false, opens: from, until: null }, nbShowroom, "nb-NO", zone) });
    expect(fact.buying?.text).toMatch(/^Kan kjøpes fra \d/);
    expect((await getVariantStock(fx.storeId, [work.variantId])).get(work.variantId)).toEqual(stockBefore);
    expect(await tile(mug.productId)).not.toHaveProperty("buying");
  });

  it("holds only its own store's works", async () => {
    const theirs = await variantOf(other, WORK);
    jar.clear();
    expect(await changeLine({ storeId: other.storeId, market: no }, theirs.variantId, 1, "add")).toMatchObject({ outcome: "added" });
    expect((await getBuyingDates(other.storeId, [theirs.variantId])).size).toBe(0);
  });
});

describe("while the dates hold", () => {
  it("sells the work, and says the last moment to buy beside the button", async () => {
    const until = inDays(2);
    await publish({ buyFrom: inDays(-1), buyUntil: until });
    jar.clear();
    expect(await changeLine(shop(), work.variantId, 1, "add")).toMatchObject({ outcome: "added" });
    const cart = await getCart(shop());
    expect(cart.lines.map((l) => l.status)).toEqual(["ok"]);
    expect((await cartSummary(shop(), cart)).blocked).toBe(false);
    const fact = await tile(work.productId);
    expect(fact.buy).not.toBeNull();
    expect(fact.buying).toEqual({ open: true, text: buyingSentence({ open: true, opens: null, until }, nbShowroom, "nb-NO", zone) });
    expect(fact.buying?.text).toMatch(/^Kan kjøpes til \d/);
    expect((await paidOrder(fx, [[WORK, 1]])).lines.map((l) => l.sku)).toEqual([WORK]);
  });
});

describe("after the last moment", () => {
  it("refuses the work again, and says it is no longer for sale", async () => {
    await publish({ buyFrom: inDays(-3), buyUntil: inDays(-1) });
    expect((await getCart(shop())).lines.map((l) => l.status)).toEqual(["unavailable"]);
    expect(await changeLine(shop(), work.variantId, 1, "add")).toMatchObject({ outcome: "unavailable" });
    await expect(paidOrder(fx, [[WORK, 1]])).rejects.toThrow(/placeOrder: unavailable/);
    expect(await tile(work.productId)).toMatchObject({ buy: null, buying: { open: false, text: nbShowroom.buyEnded } });
  });

  it("opens the work again when the page is taken down: only a published showroom holds", async () => {
    await db().execute(sql`update commerce.pages set published = null, published_at = null where id = ${pageId}::uuid`);
    expect((await getBuyingDates(fx.storeId, [work.variantId])).size).toBe(0);
    expect((await getCart(shop())).lines.map((l) => l.status)).toEqual(["ok"]);
    expect((await tile(work.productId)).buy).not.toBeNull();
  });
});

/** The demo catalogue's coffee set (`demo-kaffepakke`) sells the white mug and the tote together. */
describe("works sold together (D1078)", () => {
  let set: { productId: string; variantId: string };
  const together = (on: boolean) => db().execute(sql`update commerce.products set bundle_together = ${on} where id = ${set.productId}::uuid`);

  beforeAll(async () => {
    const [row] = await db().execute<Row>(sql`
      select p.id as product_id, v.id from commerce.products p join commerce.product_variants v on v.product_id = p.id
       where p.store_id = ${fx.storeId}::uuid and p.kind = 'bundle' and p.handle = 'demo-kaffepakke'`);
    set = { productId: String(row.product_id), variantId: String(row.id) };
    await db().execute(sql`update commerce.inventory_levels set on_hand = on_hand + 100 where store_id = ${fx.storeId}::uuid`);
  });

  // Two mugs and a tote: three goods, two works.
  it("sells a set beside its works, and the room's facts name it for the works that hang there", async () => {
    jar.clear();
    expect(await changeLine(shop(), set.variantId, 1, "add")).toMatchObject({ outcome: "added" });
    expect(await changeLine(shop(), work.variantId, 1, "add")).toMatchObject({ outcome: "added" });
    const both = await showroomFacts(fx.storeId, false, [], [work.productId, mug.productId]);
    expect(both.sets).toEqual([{ id: set.productId, works: [work.productId, mug.productId].sort(), units: 3, only: false, tagId: expect.any(String) }]);
    // What a product says of how its work is made (D1080): in its category's numbers, and in the words of the store's first language, whatever tags they are set in.
    await db().execute(sql`update commerce.products set standard_category = 'hg-3-4-2-4', standard_attributes = '{"4":[605]}'::jsonb where id = ${work.productId}::uuid`);
    await db().execute(sql`update commerce.product_translations set description = '<p>Oil, painted in <b>1889</b></p>' where product_id = ${work.productId}::uuid`);
    expect((await showroomFacts(fx.storeId, false, [], [work.productId, mug.productId])).made[work.productId]).toEqual({ on: "canvas", year: 1889 });
    // One of its works alone in the room is no set to offer there.
    expect((await showroomFacts(fx.storeId, false, [], [work.productId])).sets).toEqual([]);
    expect(await togetherSaid(fx.storeId, no, [work.productId])).toEqual(new Map());
  });

  it("refuses a set while a work in it is outside its showroom's dates, as the work is refused", async () => {
    const from = inDays(2);
    await db().execute(sql`update commerce.pages set published = ${showroom({ buyFrom: from })}::jsonb, published_at = now() where id = ${pageId}::uuid`);
    jar.clear();
    expect(await changeLine(shop(), set.variantId, 1, "add")).toMatchObject({ outcome: "unavailable" });
    expect(await tile(set.productId)).toMatchObject({ buy: null, buying: { open: false, text: buyingSentence({ open: false, opens: from, until: null }, nbShowroom, "nb-NO", zone) } });
    await db().execute(sql`update commerce.pages set published = null, published_at = null where id = ${pageId}::uuid`);
    expect(await changeLine(shop(), set.variantId, 1, "add")).toMatchObject({ outcome: "added" });
  });

  it("refuses each work sold only so, says which set sells it, and sells the set", async () => {
    await together(true);
    try {
      jar.clear();
      expect(await changeLine(shop(), work.variantId, 1, "add")).toMatchObject({ outcome: "unavailable" });
      await expect(paidOrder(fx, [[WORK, 1]])).rejects.toThrow(/placeOrder: unavailable/);
      const said = (await togetherSaid(fx.storeId, no, [work.productId])).get(work.productId)!;
      expect(said.handle).toBe("demo-kaffepakke");
      expect(said.text).toBe(nbShowroom.onlyInSet.replace("{title}", said.title));
      expect(await tile(work.productId)).toMatchObject({ buy: null, buying: { open: false, text: said.text } });
      expect((await tile(set.productId)).buy).not.toBeNull();
      expect(await changeLine(shop(), set.variantId, 1, "add")).toMatchObject({ outcome: "added" });
      expect((await getCart(shop())).lines.map((l) => l.status)).toEqual(["ok"]);
      // The room offers it on its one work there too: nothing else sells the work.
      expect((await showroomFacts(fx.storeId, false, [], [work.productId])).sets).toMatchObject([{ id: set.productId, only: true }]);
      expect(await bundleForEdit(db(), fx.storeId, set.productId)).toMatchObject({ together: true });
    } finally {
      await together(false);
    }
    expect((await tile(work.productId)).buy).not.toBeNull();
  });
});
