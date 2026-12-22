import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createTestDatabase } from "./testing";

/**
 * The dates a showroom's works can be bought between (D1053), against every migration applied to a real Postgres (PGlite):
 * `commerce.page_buy_windows()` reads them from a published page into `pages.buy_windows`, and `commerce.buying_dates()` says for a list of
 * products which a showroom with dates lists (as its grid does: its categories with those below them, and its tags) and whether one of those
 * showrooms' dates holds now. The cart, checkout and the stock read ask it, so a work outside its dates is bought nowhere.
 */

let db: PGlite;
let store: string;
let counter = 0;

async function one<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T> {
  return (await db.query<T>(sql, params)).rows[0];
}

type Dates = { product_id: string; open: boolean; opens: string | null; until: string | null };
async function dates(products: string[], of = store): Promise<Map<string, Dates>> {
  const { rows } = await db.query<Dates>("select * from commerce.buying_dates($1, $2::uuid[])", [of, `{${products.join(",")}}`]);
  return new Map(rows.map((row) => [row.product_id, row]));
}

/** A moment as the builder keeps it (`Date.toISOString()`), so many days from now. */
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

async function product(of = store): Promise<string> {
  counter += 1;
  return (await one<{ id: string }>("insert into commerce.products (store_id, handle, tax_code) values ($1, $2, 'txcd_99999999') returning id", [of, `work-${counter}`])).id;
}
/** What the database asks of a product before it is active (a maker, a title, a picture, a variant): a category filled by rules lists active products only. */
async function activate(productId: string): Promise<void> {
  const maker = await one<{ id: string }>(
    "insert into commerce.economic_operators (store_id, name, postal_address, electronic_address, country) values ($1, 'Maker', 'Street 1, 10115 Berlin', 'safety@maker.example', 'DE') returning id",
    [store],
  );
  await db.query("update commerce.products set manufacturer_id = $2 where id = $1", [productId, maker.id]);
  await db.query("insert into commerce.product_translations (store_id, product_id, locale, title) values ($1, $2, 'en-IE', 'A work')", [store, productId]);
  await db.query("insert into commerce.product_media (store_id, product_id, url) values ($1, $2, 'https://example.com/a.jpg')", [store, productId]);
  await db.query("insert into commerce.product_variants (store_id, product_id, sku) values ($1, $2, $3)", [store, productId, `SKU-${productId.slice(0, 8)}`]);
  await db.query("update commerce.products set status = 'active' where id = $1", [productId]);
}
async function term(kind: "category" | "tag", parentId: string | null = null, rules: unknown = null, of = store): Promise<string> {
  counter += 1;
  return (
    await one<{ id: string }>(
      "insert into commerce.terms (store_id, content_type, kind, name, slug, parent_id, rules) values ($1, 'product', $2, $3, $3, $4, $5::jsonb) returning id",
      [of, kind, `term-${counter}`, parentId, rules === null ? null : JSON.stringify(rules)],
    )
  ).id;
}
const place = (productId: string, termId: string, of = store) =>
  db.query("insert into commerce.product_terms (store_id, product_id, term_id) values ($1, $2, $3)", [of, productId, termId]);

type Showroom = { categories?: string[]; tags?: string[]; buyFrom?: string; buyUntil?: string };
const showroom = (id: string, s: Showroom) => ({ id, type: "showroom", categories: s.categories ?? [], tags: s.tags ?? [], sort: "newest", limit: 24, title: "", text: "", ...s });
const content = (...blocks: unknown[]) => ({ title: "Show", rows: [{ id: "r1", columns: [{ id: "c1", blocks }] }] });

/** A published page of the store holding the blocks. */
async function page(blocks: unknown[], { type = "page", published = true, of = store }: { type?: string; published?: boolean; of?: string } = {}): Promise<string> {
  counter += 1;
  const body = JSON.stringify(content(...blocks));
  return (
    await one<{ id: string }>(
      `insert into commerce.pages (store_id, type, slug, draft, published, published_at)
       values ($1, $2, $3, $4::jsonb, case when $5 then $4::jsonb end, case when $5 then now() end) returning id`,
      [of, type, `show-${counter}`, body, published],
    )
  ).id;
}
const republish = (pageId: string, blocks: unknown[]) =>
  db.query("update commerce.pages set published = $2::jsonb, published_at = now() where id = $1", [pageId, JSON.stringify(content(...blocks))]);
const drop = (pageId: string) => db.query("delete from commerce.pages where id = $1", [pageId]);
const windows = async (pageId: string) => (await one<{ buy_windows: unknown }>("select buy_windows from commerce.pages where id = $1", [pageId])).buy_windows;
const read = async (published: unknown) => (await one<{ w: unknown }>("select commerce.page_buy_windows($1::jsonb) as w", [JSON.stringify(published)])).w;

beforeAll(async () => {
  db = await createTestDatabase();
  store = (await one<{ id: string }>("insert into commerce.stores (slug, name, country) values ('buying-dates', 'Dates', 'NO') returning id")).id;
});

afterAll(async () => {
  await db.close();
});

describe("the dates a page's showrooms name (commerce.page_buy_windows, D1053)", () => {
  const from = "2026-12-20T17:00:00.000Z";
  const until = "2027-01-05T17:00:00.000Z";

  it("are none for a page without a showroom, a showroom without a date, and nothing at all", async () => {
    expect(await read(null)).toBeNull();
    expect(await read(content())).toBeNull();
    expect(await read(content(showroom("b1", { categories: ["c1"] })))).toBeNull();
    expect(await read("words")).toBeNull();
  });

  it("are each showroom's own, with the categories and tags that say which works", async () => {
    expect(await read(content(showroom("b2", { tags: ["t1"], buyUntil: until }), { id: "g", type: "grid", categories: ["c9"], buyFrom: from }, showroom("b1", { categories: ["c1"], buyFrom: from })))).toEqual([
      { block: "b1", categories: ["c1"], tags: [], opens: from, until: null },
      { block: "b2", categories: [], tags: ["t1"], opens: null, until },
    ]);
  });

  it("are none for a showroom of every product: a date there would close the whole store", async () => {
    expect(await read(content(showroom("b1", { buyFrom: from, buyUntil: until })))).toBeNull();
  });

  it("keep a date only as the builder writes it, so no page can hold one the cart cannot compare", async () => {
    expect(await read(content(showroom("b1", { categories: ["c1"], buyFrom: "20 December", buyUntil: until })))).toEqual([{ block: "b1", categories: ["c1"], tags: [], opens: null, until }]);
    expect(await read(content(showroom("b1", { categories: ["c1"], buyFrom: "2026-12-20T18:00:00+01:00" })))).toBeNull();
    expect(await read(content({ ...showroom("b1", { buyFrom: from }), categories: "c1", tags: ["t1"] }))).toEqual([{ block: "b1", categories: [], tags: ["t1"], opens: from, until: null }]);
    // What `Date.toISOString()` gives is that form.
    const now = new Date().toISOString();
    expect(await read(content(showroom("b1", { categories: ["c1"], buyFrom: now })))).toEqual([{ block: "b1", categories: ["c1"], tags: [], opens: now, until: null }]);
  });

  it("count a showroom once, however often the page repeats it (its translations do)", async () => {
    const block = showroom("b1", { categories: ["c1"], buyFrom: from });
    expect(await read({ ...content(block), translations: { nb: content(block), sv: content(block) } })).toEqual([{ block: "b1", categories: ["c1"], tags: [], opens: from, until: null }]);
  });

  it("follow what is published, never the draft", async () => {
    const block = showroom("b1", { categories: ["c1"], buyFrom: from });
    const draft = await page([block], { published: false });
    expect(await windows(draft)).toBeNull();
    await republish(draft, [block]);
    expect(await windows(draft)).toEqual([{ block: "b1", categories: ["c1"], tags: [], opens: from, until: null }]);
    await republish(draft, [showroom("b1", { categories: ["c1"] })]);
    expect(await windows(draft)).toBeNull();
    await drop(draft);
  });
});

describe("whether a work can be bought now (commerce.buying_dates, D1053)", () => {
  it("says nothing in a store whose showrooms name no dates", async () => {
    const category = await term("category");
    const work = await product();
    await place(work, category);
    const plain = await page([showroom("b1", { categories: [category] })]);
    expect((await dates([work])).size).toBe(0);
    await drop(plain);
  });

  it("holds the works in the showroom's category, and in a category below it, until the date; a work elsewhere is not its business", async () => {
    const category = await term("category");
    const below = await term("category", category);
    const deeper = await term("category", below);
    const [inIt, inBelow, inDeeper, elsewhere] = [await product(), await product(), await product(), await product()];
    await place(inIt, category);
    await place(inBelow, below);
    await place(inDeeper, deeper);
    await place(elsewhere, await term("category"));
    const opens = inDays(1);
    const show = await page([showroom("b1", { categories: [category], buyFrom: opens })]);
    const said = await dates([inIt, inBelow, inDeeper, elsewhere]);
    expect([...said.keys()].sort()).toEqual([inIt, inBelow, inDeeper].sort());
    expect(said.get(inIt)).toMatchObject({ open: false, opens, until: null });
    expect(said.get(inDeeper)).toMatchObject({ open: false, opens, until: null });
    await drop(show);
  });

  it("is open between the dates, and says the last one; open from the first with no last, until the last with no first", async () => {
    const category = await term("category");
    const work = await product();
    await place(work, category);
    const until = inDays(7);
    const show = await page([showroom("b1", { categories: [category], buyFrom: inDays(-1), buyUntil: until })]);
    expect((await dates([work])).get(work)).toMatchObject({ open: true, opens: null, until });
    await republish(show, [showroom("b1", { categories: [category], buyFrom: inDays(-1) })]);
    expect((await dates([work])).get(work)).toMatchObject({ open: true, opens: null, until: null });
    await republish(show, [showroom("b1", { categories: [category], buyUntil: until })]);
    expect((await dates([work])).get(work)).toMatchObject({ open: true, opens: null, until });
    await drop(show);
  });

  it("is closed after the last date, with no date to wait for", async () => {
    const category = await term("category");
    const work = await product();
    await place(work, category);
    const show = await page([showroom("b1", { categories: [category], buyFrom: inDays(-9), buyUntil: inDays(-1) })]);
    expect((await dates([work])).get(work)).toMatchObject({ open: false, opens: null, until: null });
    await drop(show);
  });

  it("lists a work only when it is in one of the categories and has one of the tags, as the showroom's grid does", async () => {
    const category = await term("category");
    const tag = await term("tag");
    const [both, categoryOnly, tagOnly] = [await product(), await product(), await product()];
    await place(both, category);
    await place(both, tag);
    await place(categoryOnly, category);
    await place(tagOnly, tag);
    const show = await page([showroom("b1", { categories: [category], tags: [tag], buyFrom: inDays(1) })]);
    expect([...(await dates([both, categoryOnly, tagOnly])).keys()]).toEqual([both]);
    // A showroom of a tag alone lists every work with it.
    await republish(show, [showroom("b1", { tags: [tag], buyFrom: inDays(1) })]);
    expect([...(await dates([both, categoryOnly, tagOnly])).keys()].sort()).toEqual([both, tagOnly].sort());
    await drop(show);
  });

  it("lists the works a category filled by rules matches", async () => {
    const tag = await term("tag");
    const byRules = await term("category", null, { match: "all", conditions: [{ kind: "term", termId: tag }] });
    const [matching, other] = [await product(), await product()];
    await place(matching, tag);
    await activate(matching);
    await activate(other);
    const show = await page([showroom("b1", { categories: [byRules], buyFrom: inDays(1) })]);
    expect([...(await dates([matching, other])).keys()]).toEqual([matching]);
    await drop(show);
  });

  it("lists nothing for a category deleted since, and never the whole store", async () => {
    const category = await term("category");
    const work = await product();
    await place(work, category);
    const show = await page([showroom("b1", { categories: [category], buyFrom: inDays(1) })]);
    expect((await dates([work])).size).toBe(1);
    await db.query("delete from commerce.product_terms where term_id = $1", [category]);
    await db.query("delete from commerce.terms where id = $1", [category]);
    expect((await dates([work])).size).toBe(0);
    await drop(show);
  });

  it("is open while any showroom that lists the work is, and waits for the nearest opening while none is", async () => {
    const category = await term("category");
    const work = await product();
    await place(work, category);
    const soon = inDays(2);
    const ended = await page([showroom("b1", { categories: [category], buyFrom: inDays(-9), buyUntil: inDays(-1) })]);
    const later = await page([showroom("b1", { categories: [category], buyFrom: inDays(30) })]);
    const sooner = await page([showroom("b1", { categories: [category], buyFrom: soon })]);
    expect((await dates([work])).get(work)).toMatchObject({ open: false, opens: soon });
    const until = inDays(3);
    const open = await page([showroom("b1", { categories: [category], buyFrom: inDays(-1), buyUntil: until })]);
    expect((await dates([work])).get(work)).toMatchObject({ open: true, until });
    // A second open one with no last date: nothing ends.
    const endless = await page([showroom("b1", { categories: [category], buyFrom: inDays(-1) })]);
    expect((await dates([work])).get(work)).toMatchObject({ open: true, until: null });
    for (const id of [ended, later, sooner, open, endless]) await drop(id);
  });

  it("reads only the store's own published pages: not a draft, a page test's variant or another store's", async () => {
    const category = await term("category");
    const work = await product();
    await place(work, category);
    const block = showroom("b1", { categories: [category], buyFrom: inDays(1) });
    const draft = await page([block], { published: false });
    const variant = await page([block], { type: "variant" });
    const other = (await one<{ id: string }>("insert into commerce.stores (slug, name, country) values ('buying-dates-other', 'Other', 'NO') returning id")).id;
    const theirs = await page([block], { of: other });
    expect((await dates([work])).size).toBe(0);
    expect((await dates([work], other)).size).toBe(0);
    for (const id of [draft, variant, theirs]) await drop(id);
  });

  it("answers each product once, however often it is asked for", async () => {
    const category = await term("category");
    const work = await product();
    await place(work, category);
    const show = await page([showroom("b1", { categories: [category], buyFrom: inDays(1) })]);
    const { rows } = await db.query("select * from commerce.buying_dates($1, $2::uuid[])", [store, `{${work},${work}}`]);
    expect(rows).toHaveLength(1);
    await drop(show);
  });
});

describe("bundles, and products sold only together (D1078)", () => {
  /** A bundle made of the products' own variants: active, or as it is left. */
  async function bundle(parts: string[], { together = false, active = true }: { together?: boolean; active?: boolean } = {}): Promise<string> {
    const id = await product();
    await db.query("update commerce.products set kind = 'bundle', bundle_pricing = 'fixed', bundle_together = $2 where id = $1", [id, together]);
    await activate(id);
    if (!active) await db.query("update commerce.products set status = 'draft' where id = $1", [id]);
    for (const part of parts) {
      await db.query(
        `insert into commerce.bundle_components (store_id, bundle_variant_id, component_variant_id, quantity)
         select $1, (select id from commerce.product_variants where product_id = $2), (select id from commerce.product_variants where product_id = $3), 1`,
        [store, id, part],
      );
    }
    return id;
  }
  async function work(): Promise<string> {
    const id = await product();
    await activate(id);
    return id;
  }
  const saying = async (id: string) => {
    const said = (await dates([id])).get(id);
    return said ? { open: said.open, opens: said.opens, until: said.until } : null;
  };
  const CLOSED = { open: false, opens: null, until: null };

  it("has no answer for a bundle whose products have none, nor for them", async () => {
    const [a, b] = [await work(), await work()];
    const set = await bundle([a, b]);
    expect((await dates([a, b, set])).size).toBe(0);
  });

  it("holds a bundle while a work in it is outside its showroom's dates, and opens it with the last of them", async () => {
    const [one, two] = [await term("category"), await term("category")];
    const [a, b, free] = [await work(), await work(), await work()];
    await place(a, one);
    await place(b, two);
    const set = await bundle([a, b, free]);
    const [soon, later, end] = [inDays(1), inDays(3), inDays(9)];
    const first = await page([showroom("b1", { categories: [one], buyFrom: soon })]);
    expect(await saying(set)).toEqual({ open: false, opens: soon, until: null });
    const second = await page([showroom("b1", { categories: [two], buyFrom: later })]);
    expect(await saying(set)).toEqual({ open: false, opens: later, until: null });
    // Each work still answers for itself, asked with the bundle or without it.
    const both = await dates([a, set, free]);
    expect([both.get(a)?.opens, both.get(set)?.opens, both.has(free)]).toEqual([soon, later, false]);
    // Both open: until the first of them ends.
    await republish(first, [showroom("b1", { categories: [one], buyFrom: inDays(-1), buyUntil: end })]);
    await republish(second, [showroom("b1", { categories: [two], buyUntil: inDays(20) })]);
    expect(await saying(set)).toEqual({ open: true, opens: null, until: end });
    // One that would have ended before the other opens: there is no day to promise.
    await republish(second, [showroom("b1", { categories: [two], buyFrom: inDays(12) })]);
    expect(await saying(set)).toEqual(CLOSED);
    await drop(first);
    await drop(second);
  });

  it("holds a bundle while a work in it is sold by auction", async () => {
    const category = await term("category");
    const [a, b] = [await work(), await work()];
    await place(a, category);
    const set = await bundle([a, b]);
    const sale = await page([{ ...showroom("b1", { categories: [category], buyFrom: inDays(-1), buyUntil: inDays(1) }), auction: true }]);
    expect(await saying(set)).toEqual(CLOSED);
    expect(await saying(b)).toBeNull();
    await drop(sale);
    expect(await saying(set)).toBeNull();
  });

  it("holds each product that an active bundle sells only together, and never the bundle", async () => {
    const [a, b, free] = [await work(), await work(), await work()];
    const set = await bundle([a, b], { together: true });
    expect(await saying(a)).toEqual(CLOSED);
    expect(await saying(b)).toEqual(CLOSED);
    expect(await saying(set)).toBeNull();
    expect(await saying(free)).toBeNull();
    const { rows } = await db.query("select product_id, bundle_id from commerce.sold_together($1, $2::uuid[])", [store, `{${[a, free].join(",")}}`]);
    expect(rows).toEqual([{ product_id: a, bundle_id: set }]);
    // With a showroom's dates in the store: one answer each, the bundle's by its works' dates.
    const category = await term("category");
    await place(a, category);
    const open = await page([showroom("b1", { categories: [category], buyFrom: inDays(-1) })]);
    const { rows: all } = await db.query<Dates>("select * from commerce.buying_dates($1, $2::uuid[])", [store, `{${[a, b, set].join(",")}}`]);
    expect(all).toHaveLength(3);
    expect(await saying(a)).toEqual(CLOSED);
    expect(await saying(set)).toEqual({ open: true, opens: null, until: null });
    await drop(open);
    // Taken off sale, or sold one by one again, the products are free.
    await db.query("update commerce.products set status = 'draft' where id = $1", [set]);
    expect(await saying(a)).toBeNull();
    await db.query("update commerce.products set status = 'active', bundle_together = false where id = $1", [set]);
    expect(await saying(a)).toBeNull();
  });

  it("keeps a bundle to its own store", async () => {
    const [a, b] = [await work(), await work()];
    await bundle([a, b], { together: true });
    const other = (await one<{ id: string }>("insert into commerce.stores (slug, name, country) values ('other-bundles', 'Other', 'NO') returning id")).id;
    expect((await dates([a], other)).size).toBe(0);
  });
});
