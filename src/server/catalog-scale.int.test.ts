import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import type { Market } from "@/lib/markets";

import { makeStore, type Fixture } from "./invoice-test-fixture";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));
vi.mock("next/server", () => ({ connection: async () => {}, after: () => {} }));

const { getStore } = await import("./stores");
const { listGridProducts, listProducts } = await import("./catalog");

type Row = Record<string, unknown>;

/**
 * A listing of a large store (bloat review step 2.19, D1030): one `listProducts()` of 2,000 products asks each VAT rate once, not once per
 * product (before, `commerce.vat_rate()` ran per row and scanned `commerce.countries` at least 2,000 times), and the picture's alt text,
 * width and 800 px copy come from one lateral read of the library. The cards of twenty fixed products keep their VAT rate, alt text,
 * picture and price exactly as they were before the statement changed. Whether a price of nothing says Free is asked once for the store
 * (D1036): `commerce.zero_shows_free()` per card read the store's settings once each; every card still gets its answer.
 */
const PRODUCTS = 2_000;
const handle = (n: number) => `scale-p-${String(n).padStart(4, "0")}`;
/** A picture's address, under the run's own store (addresses are unique across the library). */
let base = "/scale";
const url = (n: number, end = "") => `${base}/p-${String(n).padStart(4, "0")}${end}.jpg`;

let fx: Fixture;
let market: Market;
let storeId: string;

beforeAll(async () => {
  fx = await makeStore("catalog-scale");
  storeId = fx.storeId;
  base = `/scale/${fx.slug}`;
  // A store that sells to businesses shows each product's VAT rate on its card (D178, B2B), so the rate is part of what the cards compare.
  await db().execute(sql`
    update commerce.stores
    set audience = 'businesses',
        features = (select array(select distinct f from unnest(features || array['business'] || commerce.feature_needs('business')) f))
    where id = ${storeId}::uuid
  `);
  market = (await getStore(fx.slug))!.markets[0];
  const locale = market.locale;
  await db().transaction(async (tx) => {
    const [model] = await tx.execute<Row>(sql`
      select manufacturer_id, responsible_person_id, tax_code from commerce.products
      where store_id = ${storeId}::uuid and manufacturer_id is not null and responsible_person_id is not null order by created_at limit 1
    `);
    await tx.execute(sql`
      insert into commerce.products (store_id, handle, manufacturer_id, responsible_person_id, tax_code)
      select ${storeId}::uuid, 'scale-p-' || lpad(n::text, 4, '0'), ${model?.manufacturer_id ?? null}, ${model?.responsible_person_id ?? null}, ${model?.tax_code ?? null}
      from generate_series(1, ${PRODUCTS}::int) n
    `);
    await tx.execute(sql`
      insert into commerce.product_translations (store_id, product_id, locale, title, description)
      select p.store_id, p.id, ${locale}, 'Skala ' || p.handle, 'En vare i en stor butikk.'
      from commerce.products p where p.store_id = ${storeId}::uuid and p.handle like 'scale-p-%'
    `);
    await tx.execute(sql`
      insert into commerce.product_media (store_id, product_id, url, position, alt)
      select p.store_id, p.id, ${base} || '/p-' || substr(p.handle, 9) || '.jpg', 0, '{}'::jsonb
      from commerce.products p where p.store_id = ${storeId}::uuid and p.handle like 'scale-p-%'
    `);
    await tx.execute(sql`
      insert into commerce.product_variants (store_id, product_id, sku, options)
      select p.store_id, p.id, upper(p.handle), '{}'::jsonb
      from commerce.products p where p.store_id = ${storeId}::uuid and p.handle like 'scale-p-%'
    `);
    // Prices only through commerce.set_price (CLAUDE.md): 100.00 and one krone more for each product.
    await tx.execute(sql`
      select commerce.set_price(v.id, ${market.code}, 10000 + 100 * substr(v.sku, 9)::int)
      from commerce.product_variants v where v.store_id = ${storeId}::uuid and v.sku like 'SCALE-P-%'
    `);
    await tx.execute(sql`update commerce.products set status = 'active' where store_id = ${storeId}::uuid and handle like 'scale-p-%'`);
  });

  // The pictures of the twenty fixed products: alt text of their own, from the library (in the market's language or not), none, a large
  // picture with its width and 800 px copy, and a picture known to the library only as another picture's small copy.
  const own = (n: number, alt: Record<string, string>) =>
    db().execute(sql`update commerce.product_media set alt = ${JSON.stringify(alt)}::jsonb where store_id = ${storeId}::uuid and url = ${url(n)}`);
  const small = (n: number) =>
    db().execute(sql`update commerce.product_media set thumbnail_url = ${url(n, "-s")} where store_id = ${storeId}::uuid and url = ${url(n)}`);
  const library = (row: { url: string; thumbnail?: string; alt?: string; alts?: Record<string, string>; width?: number; medium?: string }) =>
    db().execute(sql`
      insert into commerce.media (store_id, kind, url, thumbnail_url, bucket, path, file_name, content_type, alt, alt_translations, alt_source, width, height, medium_url)
      values (${storeId}::uuid, 'image', ${row.url}, ${row.thumbnail ?? null}, 'media', ${`scale${row.url}`}, 'p.jpg', 'image/jpeg',
              ${row.alt ?? ""}, ${JSON.stringify(row.alts ?? {})}::jsonb, ${row.alt || row.alts ? "staff" : null}, ${row.width ?? null}, ${row.width ? Math.round(row.width * 0.75) : null}, ${row.medium ?? null})
    `);
  await own(1, { [locale]: "Own alt" });
  await library({ url: url(1), alt: "Library alt" });
  await library({ url: url(2), alt: "Library alt" });
  await library({ url: url(3), alt: "Main alt", alts: { [locale]: "Local alt" } });
  await library({ url: url(4), alt: "Main alt", alts: { xx: "Other alt" } });
  await own(6, { [locale]: "" });
  await library({ url: url(6), alt: "Library alt" });
  await small(7);
  await library({ url: url(7), alt: "Large alt", width: 1600, medium: url(7, "-m") });
  await small(8);
  await library({ url: `${base}/orig-0008.jpg`, thumbnail: url(8), alt: "Thumb alt", width: 3000, medium: `${base}/orig-0008-m.jpg` });
  await small(9);
  await library({ url: url(9), alt: "Exact alt", width: 800 });
  await library({ url: `${base}/other-0009.jpg`, thumbnail: url(9), alt: "Thumb alt" });
  await library({ url: url(10) });
  for (const [n, category] of [[11, "accommodation"], [12, "accommodation"], [13, "accommodation"], [14, "exempt"], [15, "books"]] as const) {
    await db().execute(sql`update commerce.products set vat_category = ${category} where store_id = ${storeId}::uuid and handle = ${handle(n)}`);
  }

  // Whether a price of nothing says Free (D913), decided at each level: the product (16), a tag (17), a subcategory's parent (18 to 20,
  // with 19 also in a category saying Free, so the amount wins), the store for the rest.
  const term = async (kind: "category" | "tag", slug: string, zeroFree: boolean | null, parent: string | null = null) => {
    const [row] = await db().execute<Row>(sql`
      insert into commerce.terms (store_id, content_type, kind, name, slug, parent_id, zero_free)
      values (${storeId}::uuid, 'product', ${kind}, ${slug}, ${slug}, ${parent}::uuid, ${zeroFree}) returning id
    `);
    return String(row.id);
  };
  const place = (n: number, termId: string) =>
    db().execute(sql`
      insert into commerce.product_terms (store_id, product_id, term_id)
      select store_id, id, ${termId}::uuid from commerce.products where store_id = ${storeId}::uuid and handle = ${handle(n)}
    `);
  await db().execute(sql`update commerce.products set zero_free = false where store_id = ${storeId}::uuid and handle = ${handle(16)}`);
  await place(17, await term("tag", "scale-amount", false));
  const parent = await term("category", "scale-parent", false);
  const child = await term("category", "scale-child", null, parent);
  for (const n of [18, 19, 20]) await place(n, child);
  await place(19, await term("category", "scale-free", true));
}, 180_000);

afterAll(async () => {
  await closeDb();
});

/** Scans of a table since the server started, once every backend has flushed what it counted (at most about ten seconds after it went idle). */
async function scans(table: string): Promise<number> {
  const [row] = await db().execute<Row>(sql`
    select coalesce(seq_scan, 0) + coalesce(idx_scan, 0) as n from pg_stat_user_tables where schemaname = 'commerce' and relname = ${table}
  `);
  return Number(row?.n ?? 0);
}

/** Runs a read and gives the scans of a table it caused, read once `commerce.product_media` (which only the listing reads) shows it. */
async function scansOf(table: string, read: () => Promise<unknown>): Promise<number> {
  const sentinel = await scans("product_media");
  const before = await scans(table);
  await read();
  for (let i = 0; i < 60 && (await scans("product_media")) === sentinel; i++) await new Promise((r) => setTimeout(r, 250));
  expect(await scans("product_media"), "the listing's statistics were flushed").toBeGreaterThan(sentinel);
  return (await scans(table)) - before;
}
const countriesScansOf = (read: () => Promise<unknown>) => scansOf("countries", read);

/** What a card shows of the fields the statement change touches. */
const shown = (card: { handle: string; image: unknown; price: { amountMinor: number; vat: unknown } }) => ({
  handle: card.handle,
  image: card.image,
  amountMinor: card.price.amountMinor,
  vat: card.price.vat,
});

async function rateOf(category: string): Promise<number> {
  const [row] = await db().execute<Row>(sql`select commerce.vat_rate(${market.code}, ${category}) as rate`);
  return Number(row.rate);
}

async function expected() {
  const standard = await rateOf("standard");
  const vat = (rate: number) => ({ rate, shown: "excl" });
  const alt: Record<number, string> = { 1: "Own alt", 2: "Library alt", 3: "Local alt", 4: "Main alt", 6: "Library alt", 7: "Large alt", 8: "Thumb alt", 9: "Exact alt" };
  const image: Record<number, object> = {
    7: { url: url(7, "-s"), alt: "Large alt", large: url(7), width: 1600, medium: url(7, "-m") },
    8: { url: url(8, "-s"), alt: "Thumb alt", large: url(8) },
    9: { url: url(9, "-s"), alt: "Exact alt", large: url(9), width: 800 },
  };
  const rates: Record<number, number> = { 11: await rateOf("accommodation"), 12: await rateOf("accommodation"), 13: await rateOf("accommodation"), 14: 0, 15: await rateOf("books") };
  return Array.from({ length: 20 }, (_, i) => i + 1).map((n) => ({
    handle: handle(n),
    image: image[n] ?? { url: url(n), alt: alt[n] ?? "" },
    amountMinor: 10_000 + 100 * n,
    vat: vat(rates[n] ?? standard),
  }));
}

describe("a listing of 2,000 products", () => {
  it("asks each VAT rate once: one listProducts() scans commerce.countries at most 10 times", async () => {
    let cards: Awaited<ReturnType<typeof listProducts>> = [];
    let took = 0;
    const n = await countriesScansOf(async () => {
      const started = performance.now();
      cards = await listProducts(storeId, market);
      took = performance.now() - started;
    });
    console.log(`listProducts: ${cards.length} cards, ${n} scans of countries, ${Math.round(took)} ms`);
    expect(cards.filter((c) => c.handle.startsWith("scale-p-"))).toHaveLength(PRODUCTS);
    expect(n).toBeLessThanOrEqual(10);
  }, 60_000);

  it("asks each VAT rate once in a grid of 960 cards too", async () => {
    const n = await countriesScansOf(() => listGridProducts(storeId, market, { categoryIds: [], tagIds: [], sort: "oldest", limit: 960 }));
    expect(n).toBeLessThanOrEqual(10);
  }, 60_000);

  it("asks the store once whether a price of nothing says Free: one listProducts() reads its settings at most 10 times (D1036)", async () => {
    const n = await scansOf("product_settings", () => listProducts(storeId, market));
    expect(n).toBeLessThanOrEqual(10);
  }, 60_000);

  it("gives every card the answer commerce.zero_shows_free() gives for its product, at each level (D1036)", async () => {
    const rows = await db().execute<Row>(sql`
      select handle, commerce.zero_shows_free(store_id, id) as free from commerce.products where store_id = ${storeId}::uuid and status = 'active'
    `);
    const want = new Map(rows.map((r) => [String(r.handle), Boolean(r.free)]));
    const cards = await listProducts(storeId, market);
    expect(cards.length).toBeGreaterThanOrEqual(PRODUCTS);
    expect(cards.filter((c) => c.price.free !== want.get(c.handle)).map((c) => c.handle)).toEqual([]);
    expect([16, 17, 18, 19, 20, 21].map((n) => want.get(handle(n)))).toEqual([false, false, false, false, false, true]);
    const grid = await listGridProducts(storeId, market, { categoryIds: [], tagIds: [], sort: "oldest", limit: 24 });
    expect(grid.filter((c) => c.price.free !== want.get(c.handle)).map((c) => c.handle)).toEqual([]);
  }, 60_000);

  it("keeps each card's VAT rate, alt text, picture and price", async () => {
    const want = await expected();
    const fixed = new Set(want.map((w) => w.handle));
    const list = (await listProducts(storeId, market)).filter((c) => fixed.has(c.handle)).map(shown);
    expect(list).toEqual(want);
    const [rows] = [await db().execute<Row>(sql`select id, handle from commerce.products where store_id = ${storeId}::uuid and handle = any(${`{${[...fixed].join(",")}}`}::text[]) order by handle`)];
    const grid = await listGridProducts(storeId, market, { categoryIds: [], tagIds: [], sort: "given", limit: 20, ids: rows.map((r) => String(r.id)) });
    expect(grid.map(shown)).toEqual(want);
  });
});
