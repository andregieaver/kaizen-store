import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createTestDatabase } from "./testing";

/**
 * A showroom sold by auction (D1055), against every migration applied to a real Postgres (PGlite): which showrooms sell by auction
 * (`commerce.page_buy_windows()`), how a bid is judged (`commerce.place_bid()`, `commerce.replay_lot()`, `commerce.bid_step()`), that a work
 * on auction is bought nowhere else (`commerce.buying_dates()`), what the storefront is told (`commerce.auction_state()`), what is left
 * of a bidder who is erased (`commerce.forget_bidder()`), and what a bidder keeps with the store to bid (`commerce.auction_bidders`, D1058).
 */

let db: PGlite;
let store: string;
let counter = 0;
let anna: string;
let bjorn: string;
let cecilie: string;

async function one<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T> {
  return (await db.query<T>(sql, params)).rows[0];
}

/** A moment as the builder keeps it (`Date.toISOString()`), so many days from now. */
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
/** 3 000 kr in øre: what the works here cost. */
const START = 300_000;
/** A bid in a lot's last three minutes moves its end three minutes from the bid: what `commerce.place_bid()` writes on a lot it makes. */
const SOFT_SECONDS = 180;
/**
 * The step written a second time, to hold `commerce.bid_step()` to: the largest of 1, 2 or 5 times a power of ten that is at most a
 * twentieth of what the work stands at, and never less than 1.
 */
function bidStep(minor: number): number {
  let step = 1;
  for (let unit = 1; unit * 20 <= minor; unit *= 10) {
    for (const times of [1, 2, 5]) if (times * unit * 20 <= minor) step = times * unit;
  }
  return step;
}

async function customer(of = store): Promise<string> {
  counter += 1;
  return (await one<{ id: string }>("insert into commerce.customers (store_id, email) values ($1, $2) returning id", [of, `bidder-${counter}@example.com`])).id;
}
/** A work with the one variant it is sold as. */
async function work(of = store): Promise<{ id: string; variant: string }> {
  counter += 1;
  const { id } = await one<{ id: string }>("insert into commerce.products (store_id, handle, tax_code) values ($1, $2, 'txcd_99999999') returning id", [of, `lot-${counter}`]);
  const variant = await one<{ id: string }>("insert into commerce.product_variants (store_id, product_id, sku) values ($1, $2, $3) returning id", [of, id, `LOT-${counter}`]);
  return { id, variant: variant.id };
}
async function category(of = store): Promise<string> {
  counter += 1;
  return (
    await one<{ id: string }>("insert into commerce.terms (store_id, content_type, kind, name, slug) values ($1, 'product', 'category', $2, $2) returning id", [of, `sale-${counter}`])
  ).id;
}
const place = (productId: string, termId: string, of = store) =>
  db.query("insert into commerce.product_terms (store_id, product_id, term_id) values ($1, $2, $3)", [of, productId, termId]);

type Showroom = { categories?: string[]; tags?: string[]; buyFrom?: string; buyUntil?: string; auction?: unknown; bidding?: string };
const showroom = (id: string, s: Showroom) => ({ id, type: "showroom", categories: s.categories ?? [], tags: s.tags ?? [], sort: "newest", limit: 24, title: "", text: "", ...s });
const content = (...blocks: unknown[]) => ({ title: "Show", rows: [{ id: "r1", columns: [{ id: "c1", blocks }] }] });
async function page(blocks: unknown[], of = store): Promise<string> {
  counter += 1;
  return (
    await one<{ id: string }>(
      "insert into commerce.pages (store_id, type, slug, draft, published, published_at) values ($1, 'page', $2, $3::jsonb, $3::jsonb, now()) returning id",
      [of, `auction-${counter}`, JSON.stringify(content(...blocks))],
    )
  ).id;
}
const republish = (pageId: string, blocks: unknown[]) =>
  db.query("update commerce.pages set published = $2::jsonb, published_at = now() where id = $1", [pageId, JSON.stringify(content(...blocks))]);
const unpublish = (pageId: string) => db.query("update commerce.pages set published = null, published_at = null where id = $1", [pageId]);
const read = async (published: unknown) => (await one<{ w: unknown }>("select commerce.page_buy_windows($1::jsonb) as w", [JSON.stringify(published)])).w;

/** A work in a category of its own, and the page whose showroom sells that category by auction between the days given. */
async function onAuction({ from = -1, until = 7, open = false }: { from?: number | null; until?: number; open?: boolean } = {}) {
  const termId = await category();
  const made = await work();
  await place(made.id, termId);
  const ends = inDays(until);
  const block = showroom("b1", { categories: [termId], ...(from === null ? {} : { buyFrom: inDays(from) }), buyUntil: ends, auction: true, ...(open ? { bidding: "open" } : {}) });
  return { ...made, category: termId, ends, block, page: await page([block]) };
}

type Bid = { outcome: string; lot_id: string | null; price: number | null; min: number | null; ends_at: Date | null; bids: number | null; outbid: string | null };
type BidOptions = { market?: string; currency?: string; start?: number; of?: string };
async function bid(made: { id: string; variant: string }, who: string, max: number, { market = "NO", currency = "NOK", start = START, of = store }: BidOptions = {}): Promise<Bid> {
  return one<Bid>(
    `select outcome, lot_id, price_minor::float8 as price, min_minor::float8 as min, ends_at, bid_count as bids, outbid
       from commerce.place_bid($1, $2, $3, $4, $5, $6, $7, $8)`,
    [of, made.id, made.variant, market, currency, start, who, max],
  );
}

type State = {
  product_id: string;
  lot_id: string | null;
  status: string;
  market_code: string | null;
  currency: string | null;
  opens_at: Date | null;
  ends_at: Date | null;
  price: number | null;
  min: number | null;
  bids: number;
  mine: string | null;
  open: boolean;
};
async function state(products: string[], who: string | null = null, of = store): Promise<Map<string, State>> {
  const { rows } = await db.query<State>(
    `select product_id, lot_id, status, market_code, currency, opens_at, ends_at, price_minor::float8 as price, min_minor::float8 as min, bid_count as bids, mine, open
       from commerce.auction_state($1, $2::uuid[], $3)`,
    [of, `{${products.join(",")}}`, who],
  );
  return new Map(rows.map((row) => [row.product_id, row]));
}

type Lot = { id: string; status: string; price: number; start: number; bids: number; leader: string | null; ends_at: Date; soft_seconds: number; market_code: string; currency: string; page_id: string | null };
const lotOf = (productId: string) =>
  one<Lot>(
    `select l.id, l.status, l.price_minor::float8 as price, l.start_minor::float8 as start, l.bid_count as bids, l.ends_at, l.soft_seconds, l.market_code, l.currency, l.page_id,
            (select b.customer_id from commerce.auction_bids b where b.id = l.leader_bid_id) as leader
       from commerce.auction_lots l where l.product_id = $1 order by l.created_at desc limit 1`,
    [productId],
  );
const setLot = (lotId: string, status: string) => db.query("update commerce.auction_lots set status = $2 where id = $1", [lotId, status]);
/** Moves a lot's end to so many seconds from now. */
const endIn = (lotId: string, seconds: number) =>
  db.query("update commerce.auction_lots set ends_at = clock_timestamp() + make_interval(secs => $2) where id = $1", [lotId, seconds]);
const secondsLeft = async (lotId: string) =>
  (await one<{ left: number }>("select extract(epoch from ends_at - clock_timestamp())::float8 as \"left\" from commerce.auction_lots where id = $1", [lotId])).left;

type Dates = { product_id: string; open: boolean; opens: string | null; until: string | null };
async function dates(products: string[], of = store): Promise<Map<string, Dates>> {
  const { rows } = await db.query<Dates>("select * from commerce.buying_dates($1, $2::uuid[])", [of, `{${products.join(",")}}`]);
  return new Map(rows.map((row) => [row.product_id, row]));
}

beforeAll(async () => {
  db = await createTestDatabase();
  store = (await one<{ id: string }>("insert into commerce.stores (slug, name, country) values ('auction-house', 'Auctions', 'NO') returning id")).id;
  await db.query(
    `insert into commerce.markets (store_id, code, currency, default_locale, locales, active)
     select $1, code, currency, default_locale, locales, true from commerce.countries where code in ('NO', 'SE')`,
    [store],
  );
  [anna, bjorn, cecilie] = [await customer(), await customer(), await customer()];
});

afterAll(async () => {
  await db.close();
});

describe("which showrooms sell by auction (commerce.page_buy_windows, D1055)", () => {
  const from = "2026-12-20T17:00:00.000Z";
  const until = "2027-01-05T17:00:00.000Z";

  it("is one that says so, names its end and says which works", async () => {
    expect(await read(content(showroom("b1", { categories: ["c1"], buyFrom: from, buyUntil: until, auction: true })))).toEqual([
      { block: "b1", categories: ["c1"], tags: [], opens: from, until, auction: true },
    ]);
    expect(await read(content(showroom("b1", { tags: ["t1"], buyUntil: until, auction: true })))).toEqual([{ block: "b1", categories: [], tags: ["t1"], opens: null, until, auction: true }]);
  });

  it("is not one without an end: its dates stay ordinary dates", async () => {
    expect(await read(content(showroom("b1", { categories: ["c1"], buyFrom: from, auction: true })))).toEqual([{ block: "b1", categories: ["c1"], tags: [], opens: from, until: null }]);
    expect(await read(content(showroom("b1", { categories: ["c1"], buyFrom: from, buyUntil: "5 January", auction: true })))).toEqual([
      { block: "b1", categories: ["c1"], tags: [], opens: from, until: null },
    ]);
  });

  it("is not one of every product, and not one that says anything but yes", async () => {
    expect(await read(content(showroom("b1", { buyUntil: until, auction: true })))).toBeNull();
    for (const auction of [false, "true", 1, null]) {
      expect(await read(content(showroom("b1", { categories: ["c1"], buyUntil: until, auction })))).toEqual([{ block: "b1", categories: ["c1"], tags: [], opens: null, until }]);
    }
  });
});

describe("how far a bid must raise (commerce.bid_step, D1055)", () => {
  it("is the largest of 1, 2 or 5 times a power of ten that is at most a twentieth", async () => {
    // 100 kr at 3 000 kr, 200 kr at 4 200 kr, 2 000 kr at 50 000 kr: said in øre, by the database itself.
    const said = await one<{ a: number; b: number; c: number; d: number }>(
      "select commerce.bid_step(300000)::float8 as a, commerce.bid_step(420000)::float8 as b, commerce.bid_step(5000000)::float8 as c, commerce.bid_step(19)::float8 as d",
    );
    expect(said).toEqual({ a: 10_000, b: 20_000, c: 200_000, d: 1 });
    const amounts = [0, 1, 19, 20, 39, 40, 99, 100, 199, 200, 999, 1_000, 1_999, 2_000, 3_999, 4_000, 9_999, 10_000, 99_999, 100_000, 300_000, 420_000, 999_999, 5_000_000, 123_456_789, 20_000_000_000];
    const { rows } = await db.query<{ amount: number; step: number }>(
      "select a::float8 as amount, commerce.bid_step(a)::float8 as step from unnest($1::bigint[]) as a order by a",
      [`{${amounts.join(",")}}`],
    );
    expect(rows.map((row) => [row.amount, row.step])).toEqual(amounts.map((amount) => [amount, bidStep(amount)]));
    for (const { amount, step } of rows) {
      expect(step).toBeGreaterThanOrEqual(1);
      if (amount >= 20) expect(step * 20).toBeLessThanOrEqual(amount);
    }
  });
});

describe("a bid (commerce.place_bid, D1055)", () => {
  it("is taken on no work that no showroom sells by auction", async () => {
    const termId = await category();
    const made = await work();
    await place(made.id, termId);
    const plain = await page([showroom("b1", { categories: [termId], buyUntil: inDays(7) })]);
    expect(await bid(made, anna, START)).toMatchObject({ outcome: "none", lot_id: null });
    expect(await bid(await work(), anna, START)).toMatchObject({ outcome: "none", lot_id: null });
    await unpublish(plain);
  });

  it("is not taken before the bidding opens, or after it ended", async () => {
    const early = await onAuction({ from: 1, until: 7 });
    const soon = await bid(early, anna, START);
    expect(soon).toMatchObject({ outcome: "soon", lot_id: null, min: START });
    expect(soon.ends_at?.toISOString()).toBe(early.ends);
    const late = await onAuction({ from: -9, until: -1 });
    expect(await bid(late, anna, START)).toMatchObject({ outcome: "over", lot_id: null });
    expect((await db.query("select 1 from commerce.auction_lots where product_id = any($1::uuid[])", [`{${early.id},${late.id}}`])).rows).toHaveLength(0);
    await unpublish(early.page);
    await unpublish(late.page);
  });

  it("goes to the showroom whose bidding is open, before one still to open, before one that ended", async () => {
    const termId = await category();
    const made = await work();
    await place(made.id, termId);
    const ended = await page([showroom("b1", { categories: [termId], buyFrom: inDays(-9), buyUntil: inDays(-1), auction: true })]);
    const next = showroom("b1", { categories: [termId], buyFrom: inDays(2), buyUntil: inDays(9), auction: true });
    const later = await page([showroom("b1", { categories: [termId], buyFrom: inDays(4), buyUntil: inDays(8), auction: true })]);
    const coming = await page([next]);
    // One ended and two to come: the work is said to open with the first of the two, not to be over.
    const soon = await bid(made, anna, START);
    expect(soon).toMatchObject({ outcome: "soon", lot_id: null });
    expect(soon.ends_at?.toISOString()).toBe(next.buyUntil);
    const told = (await state([made.id], anna)).get(made.id);
    expect(told).toMatchObject({ status: "soon", lot_id: null });
    expect(told?.opens_at?.toISOString()).toBe(next.buyFrom);
    // Two open at once: the one that ends first takes the bid, and the lot is that page's.
    const first = showroom("b1", { categories: [termId], buyFrom: inDays(-1), buyUntil: inDays(3), auction: true });
    const open = await page([first]);
    const last = await page([showroom("b1", { categories: [termId], buyUntil: inDays(5), auction: true })]);
    expect((await state([made.id], anna)).get(made.id)?.ends_at?.toISOString()).toBe(first.buyUntil);
    const taken = await bid(made, anna, START);
    expect(taken).toMatchObject({ outcome: "leading" });
    expect(taken.ends_at?.toISOString()).toBe(first.buyUntil);
    expect((await lotOf(made.id)).page_id).toBe(open);
    for (const pageId of [ended, later, coming, open, last]) await unpublish(pageId);
  });

  it("with only ended showrooms says the last of them ended", async () => {
    const termId = await category();
    const made = await work();
    await place(made.id, termId);
    const long = await page([showroom("b1", { categories: [termId], buyUntil: inDays(-5), auction: true })]);
    const recent = showroom("b1", { categories: [termId], buyUntil: inDays(-2), auction: true });
    const short = await page([recent]);
    const over = await bid(made, anna, START);
    expect(over).toMatchObject({ outcome: "over", lot_id: null });
    expect(over.ends_at?.toISOString()).toBe(recent.buyUntil);
    expect((await state([made.id])).get(made.id)?.ends_at?.toISOString()).toBe(recent.buyUntil);
    await unpublish(long);
    await unpublish(short);
  });

  it("is refused with nobody on it, with no price to start at, or for a variant of another work: its caller's mistakes, never a lot", async () => {
    const made = await onAuction();
    const other = await work();
    const call = (variant: string, start: number | null, who: string | null) =>
      db.query("select * from commerce.place_bid($1, $2, $3, 'NO', 'NOK', $4, $5, $6)", [store, made.id, variant, start, who, START]);
    await expect(call(made.variant, START, null)).rejects.toThrow(/a bid needs its bidder/);
    await expect(call(made.variant, null, anna)).rejects.toThrow(/the price the work starts at/);
    await expect(call(made.variant, 0, anna)).rejects.toThrow(/the price the work starts at/);
    await expect(call(other.variant, START, anna)).rejects.toThrow(/not one of the work's/);
    expect((await db.query("select 1 from commerce.auction_lots where product_id = $1", [made.id])).rows).toHaveLength(0);
    await unpublish(made.page);
  });

  it("is taken in the store's own country and its currency only", async () => {
    const made = await onAuction();
    expect(await bid(made, anna, START, { market: "SE", currency: "SEK" })).toMatchObject({ outcome: "market", lot_id: null });
    expect(await bid(made, anna, START, { market: "NO", currency: "SEK" })).toMatchObject({ outcome: "market", lot_id: null });
    expect(await bid(made, anna, START)).toMatchObject({ outcome: "leading" });
    // Once the work has a lot, the lot says where its bids are taken.
    expect(await bid(made, bjorn, START * 2, { market: "SE", currency: "SEK" })).toMatchObject({ outcome: "market" });
    expect((await lotOf(made.id)).leader).toBe(anna);
    await unpublish(made.page);
  });

  it("is not taken under the work's price; the first one taken makes the lot, at that price", async () => {
    const made = await onAuction();
    expect(await bid(made, anna, START - 1)).toMatchObject({ outcome: "low", lot_id: null, min: START });
    const first = await bid(made, anna, 500_000);
    expect(first).toMatchObject({ outcome: "leading", price: START, min: START + bidStep(START), bids: 1, outbid: null });
    expect(first.ends_at?.toISOString()).toBe(made.ends);
    const lot = await lotOf(made.id);
    expect(lot).toMatchObject({ id: first.lot_id, status: "open", price: START, start: START, bids: 1, leader: anna, soft_seconds: SOFT_SECONDS, market_code: "NO", currency: "NOK", page_id: made.page });
    expect(lot.ends_at.toISOString()).toBe(made.ends);
    await unpublish(made.page);
  });

  it("raises the work by a step over the lower limit, and whoever offers more leads", async () => {
    const made = await onAuction();
    await bid(made, anna, 500_000);
    // Bjørn offers less than Anna's limit: she still leads, a step over his offer.
    expect(await bid(made, bjorn, 400_000)).toMatchObject({ outcome: "outbid", price: 420_000, min: 440_000, bids: 2, outbid: null });
    expect(await lotOf(made.id)).toMatchObject({ price: 420_000, bids: 2, leader: anna });
    // Under the least that is taken now: refused, and it says the least.
    expect(await bid(made, bjorn, 439_999)).toMatchObject({ outcome: "low", price: 420_000, min: 440_000, bids: 2 });
    // More than her limit: he leads a step over it, and she is the one to tell.
    expect(await bid(made, bjorn, 600_000)).toMatchObject({ outcome: "leading", price: 520_000, min: 540_000, bids: 3, outbid: anna });
    expect(await lotOf(made.id)).toMatchObject({ price: 520_000, bids: 3, leader: bjorn });
    // A step over would pass the leader's limit: the work stands at the limit.
    expect(await bid(made, cecilie, 590_000)).toMatchObject({ outcome: "outbid", price: 600_000, bids: 4, outbid: null });
    await unpublish(made.page);
  });

  it("loses to an equal limit that came first", async () => {
    const made = await onAuction();
    await bid(made, anna, 500_000);
    expect(await bid(made, bjorn, 500_000)).toMatchObject({ outcome: "outbid", price: 500_000, min: 520_000, bids: 2, outbid: null });
    expect((await lotOf(made.id)).leader).toBe(anna);
    await unpublish(made.page);
  });

  it("of the leader's own raises their limit and nothing anyone sees", async () => {
    const made = await onAuction();
    await bid(made, anna, 500_000);
    await bid(made, bjorn, 400_000);
    expect(await bid(made, anna, 900_000)).toMatchObject({ outcome: "raised", price: 420_000, min: 440_000, bids: 2, outbid: null });
    // The limit is hers alone: a raise must pass it, and what she is told to pass is hers.
    expect(await bid(made, anna, 900_000)).toMatchObject({ outcome: "low", min: 900_001 });
    // It holds: an offer under it only raises the work.
    expect(await bid(made, bjorn, 800_000)).toMatchObject({ outcome: "outbid", price: 820_000, bids: 3 });
    expect((await lotOf(made.id)).leader).toBe(anna);
    await unpublish(made.page);
  });

  it("in the lot's last minutes moves its end, a leader's own raise does not", async () => {
    const made = await onAuction();
    const first = await bid(made, anna, 500_000);
    const lotId = first.lot_id as string;
    // With time to spare the end stays where the showroom put it.
    await bid(made, bjorn, 400_000);
    expect((await lotOf(made.id)).ends_at.toISOString()).toBe(made.ends);
    await endIn(lotId, 60);
    await bid(made, anna, 950_000);
    expect(await secondsLeft(lotId)).toBeLessThan(61);
    const late = await bid(made, bjorn, 450_000);
    expect(late.outcome).toBe("outbid");
    const left = await secondsLeft(lotId);
    expect(left).toBeGreaterThan(SOFT_SECONDS - 30);
    expect(left).toBeLessThanOrEqual(SOFT_SECONDS);
    // A bid that is refused moves nothing.
    await endIn(lotId, 60);
    expect((await bid(made, bjorn, 1)).outcome).toBe("low");
    expect(await secondsLeft(lotId)).toBeLessThan(61);
    await unpublish(made.page);
  });

  it("is not taken once the lot has ended, or while it is settled", async () => {
    const made = await onAuction();
    const first = await bid(made, anna, 500_000);
    const lotId = first.lot_id as string;
    await endIn(lotId, -1);
    expect(await bid(made, bjorn, 900_000)).toMatchObject({ outcome: "over", lot_id: lotId, price: START, bids: 1 });
    await endIn(lotId, 3600);
    for (const status of ["settling", "unpaid"]) {
      await setLot(lotId, status);
      expect(await bid(made, bjorn, 900_000)).toMatchObject({ outcome: "over", lot_id: lotId });
    }
    expect(await lotOf(made.id)).toMatchObject({ price: START, bids: 1, leader: anna });
    await unpublish(made.page);
  });

  it("follows its lot, whatever became of the page: bidders are held to what they were told", async () => {
    const made = await onAuction();
    await bid(made, anna, 500_000);
    await republish(made.page, [showroom("b1", { categories: [made.category], buyUntil: inDays(30), auction: true })]);
    expect((await lotOf(made.id)).ends_at.toISOString()).toBe(made.ends);
    await unpublish(made.page);
    expect(await bid(made, bjorn, 600_000)).toMatchObject({ outcome: "leading", price: 520_000, outbid: anna });
  });

  it("makes one lot a work while a lot holds it, and a new one once it is let go", async () => {
    const made = await onAuction();
    const first = await bid(made, anna, 500_000);
    await expect(
      db.query(
        `insert into commerce.auction_lots (store_id, product_id, variant_id, market_code, currency, start_minor, price_minor, soft_seconds, ends_at)
         values ($1, $2, $3, 'NO', 'NOK', 1, 1, 180, now() + interval '1 day')`,
        [store, made.id, made.variant],
      ),
    ).rejects.toThrow(/auction_lots_holding_idx/);
    await setLot(first.lot_id as string, "lapsed");
    const again = await bid(made, bjorn, START);
    expect(again).toMatchObject({ outcome: "leading", price: START, bids: 1 });
    expect(again.lot_id).not.toBe(first.lot_id);
    await unpublish(made.page);
  });
});

describe("a lot worked out again (commerce.replay_lot, D1055)", () => {
  it("passes over a bid the owner took out", async () => {
    const made = await onAuction();
    const first = await bid(made, anna, 500_000);
    await bid(made, bjorn, 400_000);
    await bid(made, cecilie, 450_000);
    expect(await lotOf(made.id)).toMatchObject({ price: 470_000, bids: 3, leader: anna });
    await db.query("update commerce.auction_bids set removed_at = now() where lot_id = $1 and customer_id = $2", [first.lot_id, cecilie]);
    await db.query("select commerce.replay_lot($1)", [first.lot_id]);
    expect(await lotOf(made.id)).toMatchObject({ price: 420_000, bids: 2, leader: anna });
    // With the leader's bid out, the next one leads, a step over the one below it.
    await db.query("update commerce.auction_bids set removed_at = now() where lot_id = $1 and customer_id = $2", [first.lot_id, anna]);
    await db.query("update commerce.auction_bids set removed_at = null where lot_id = $1 and customer_id = $2", [first.lot_id, cecilie]);
    await db.query("select commerce.replay_lot($1)", [first.lot_id]);
    expect(await lotOf(made.id)).toMatchObject({ price: 420_000, bids: 2, leader: cecilie });
    // With every bid out the lot stands at its start with nobody leading, and the next bid starts it again.
    await db.query("update commerce.auction_bids set removed_at = now() where lot_id = $1", [first.lot_id]);
    await db.query("select commerce.replay_lot($1)", [first.lot_id]);
    expect(await lotOf(made.id)).toMatchObject({ price: START, bids: 0, leader: null });
    expect(await bid(made, bjorn, START)).toMatchObject({ outcome: "leading", price: START, bids: 1, lot_id: first.lot_id });
    await unpublish(made.page);
  });
});

describe("a work on auction is bought nowhere else (commerce.buying_dates, D1055)", () => {
  it("is held before, during and after the bidding, with no dates to say", async () => {
    for (const days of [
      { from: 1, until: 7 },
      { from: -1, until: 7 },
      { from: -9, until: -1 },
      { from: null, until: 7 },
    ]) {
      const made = await onAuction(days);
      expect((await dates([made.id])).get(made.id)).toEqual({ product_id: made.id, open: false, opens: null, until: null });
      await unpublish(made.page);
      expect((await dates([made.id])).size).toBe(0);
    }
  });

  it("is held by its lot while the lot holds it, whatever became of the page, and let go after", async () => {
    const made = await onAuction();
    const first = await bid(made, anna, 500_000);
    await unpublish(made.page);
    for (const status of ["open", "settling", "unpaid"]) {
      await setLot(first.lot_id as string, status);
      expect((await dates([made.id])).get(made.id)).toEqual({ product_id: made.id, open: false, opens: null, until: null });
    }
    for (const status of ["sold", "lapsed", "cancelled"]) {
      await setLot(first.lot_id as string, status);
      expect((await dates([made.id])).size).toBe(0);
    }
  });

  it("is held though another showroom would sell it now, and holds no work beside it", async () => {
    const made = await onAuction();
    const other = await work();
    const termId = await category();
    await place(other.id, termId);
    const until = inDays(3);
    const open = await page([showroom("b1", { categories: [made.category, termId], buyFrom: inDays(-1), buyUntil: until })]);
    const said = await dates([made.id, other.id]);
    expect(said.get(made.id)).toMatchObject({ open: false, opens: null, until: null });
    expect(said.get(other.id)).toMatchObject({ open: true, opens: null, until });
    await unpublish(open);
    await unpublish(made.page);
  });

  it("answers each work once, with a lot and a showroom both holding it", async () => {
    const made = await onAuction();
    await bid(made, anna, 500_000);
    const { rows } = await db.query("select * from commerce.buying_dates($1, $2::uuid[])", [store, `{${made.id},${made.id}}`]);
    expect(rows).toHaveLength(1);
    await unpublish(made.page);
  });
});

describe("what the storefront is told (commerce.auction_state, D1055)", () => {
  it("says nothing of a work on no auction", async () => {
    const made = await work();
    expect((await state([made.id], anna)).size).toBe(0);
  });

  it("says when the bidding opens, then that bids are taken, with no lot before a first bid", async () => {
    const early = await onAuction({ from: 1, until: 7 });
    const soon = (await state([early.id], anna)).get(early.id);
    expect(soon).toMatchObject({ status: "soon", lot_id: null, price: null, min: null, bids: 0, mine: null, market_code: null, currency: null });
    expect(soon?.opens_at?.toISOString()).toBe(early.block.buyFrom);
    expect(soon?.ends_at?.toISOString()).toBe(early.ends);
    const made = await onAuction();
    const live = (await state([made.id], anna)).get(made.id);
    expect(live).toMatchObject({ status: "live", lot_id: null, price: null, min: null, bids: 0, mine: null, opens_at: null });
    expect(live?.ends_at?.toISOString()).toBe(made.ends);
    await unpublish(early.page);
    await unpublish(made.page);
  });

  it("says what a lot stands at, and to each bidder what they are to it: never a limit, never a name", async () => {
    const made = await onAuction();
    const first = await bid(made, anna, 500_000);
    await bid(made, bjorn, 400_000);
    const shown = { status: "live", lot_id: first.lot_id, price: 420_000, bids: 2, market_code: "NO", currency: "NOK", opens_at: null };
    expect((await state([made.id])).get(made.id)).toMatchObject({ ...shown, min: 440_000, mine: null });
    expect((await state([made.id], cecilie)).get(made.id)).toMatchObject({ ...shown, min: 440_000, mine: null });
    expect((await state([made.id], bjorn)).get(made.id)).toMatchObject({ ...shown, min: 440_000, mine: "outbid" });
    // The leader is told the least that raises her own limit, which is hers to know.
    expect((await state([made.id], anna)).get(made.id)).toMatchObject({ ...shown, min: 500_001, mine: "leading" });
    const row = (await db.query("select * from commerce.auction_state($1, $2::uuid[], $3)", [store, `{${made.id}}`, bjorn])).rows[0] as Record<string, unknown>;
    expect(Object.keys(row).sort()).toEqual(["bid_count", "currency", "ends_at", "lot_id", "market_code", "min_minor", "mine", "open", "opens_at", "price_minor", "product_id", "status"]);
    expect(JSON.stringify(row)).not.toContain("500000");
    expect(JSON.stringify(row)).not.toContain(anna);
    await unpublish(made.page);
  });

  it("says a lot is closing from its end until it is settled, then sold, or over with no sale", async () => {
    const made = await onAuction();
    const first = await bid(made, anna, 500_000);
    const lotId = first.lot_id as string;
    await endIn(lotId, -1);
    expect((await state([made.id], anna)).get(made.id)).toMatchObject({ status: "closing", lot_id: lotId, price: START, min: null, mine: "leading" });
    for (const status of ["settling", "unpaid"]) {
      await setLot(lotId, status);
      expect((await state([made.id], anna)).get(made.id)).toMatchObject({ status: "closing", min: null });
    }
    await setLot(lotId, "sold");
    // The showroom's own bidding is still open, so the work is up again; once it has ended too, the lot's result stands.
    expect((await state([made.id], anna)).get(made.id)).toMatchObject({ status: "live", lot_id: null, mine: null });
    await republish(made.page, [showroom("b1", { categories: [made.category], buyUntil: inDays(-1), auction: true })]);
    expect((await state([made.id], anna)).get(made.id)).toMatchObject({ status: "sold", lot_id: lotId, price: START, min: null, mine: "leading" });
    for (const status of ["lapsed", "cancelled"]) {
      await setLot(lotId, status);
      expect((await state([made.id], bjorn)).get(made.id)).toMatchObject({ status: "over", lot_id: lotId, min: null, mine: null });
    }
    // With the page gone nothing holds the work, so nothing is said of it: it is sold as any other again.
    await unpublish(made.page);
    expect((await state([made.id])).size).toBe(0);
    expect((await dates([made.id])).size).toBe(0);
  });

  it("says a finished lot's result for the bidding it ended in, not for a later one", async () => {
    const made = await onAuction();
    const first = await bid(made, anna, 500_000);
    await endIn(first.lot_id as string, -3600);
    await setLot(first.lot_id as string, "sold");
    // The owner puts the work up again in the same showroom, and nobody bids this time.
    const again = (from: number, until: number) => [showroom("b1", { categories: [made.category], buyFrom: inDays(from), buyUntil: inDays(until), auction: true })];
    await republish(made.page, again(1, 2));
    expect((await state([made.id], anna)).get(made.id)).toMatchObject({ status: "soon", lot_id: null, price: null, mine: null });
    await db.query("update commerce.auction_lots set ends_at = now() - interval '3 days', created_at = now() - interval '9 days' where id = $1", [first.lot_id]);
    await republish(made.page, again(-2, -1));
    expect((await state([made.id], anna)).get(made.id)).toMatchObject({ status: "over", lot_id: null, price: null, bids: 0, mine: null });
    // The lot of that bidding (it ended after the bidding opened) is the one that speaks.
    await republish(made.page, again(-4, -1));
    expect((await state([made.id], anna)).get(made.id)).toMatchObject({ status: "sold", lot_id: first.lot_id, price: START, mine: "leading" });
    await unpublish(made.page);
  });

  it("answers for the works the gate holds as on auction, and no other", async () => {
    const live = await onAuction();
    const early = await onAuction({ from: 1, until: 7 });
    const late = await onAuction({ from: -9, until: -1 });
    const held = await onAuction();
    const heldBid = await bid(held, anna, START);
    await unpublish(held.page);
    const let_go = await onAuction();
    const goneBid = await bid(let_go, anna, START);
    await setLot(goneBid.lot_id as string, "lapsed");
    await unpublish(let_go.page);
    const plainTerm = await category();
    const plain = await work();
    await place(plain.id, plainTerm);
    const plainPage = await page([showroom("b1", { categories: [plainTerm], buyUntil: inDays(7) })]);
    const all = [live.id, early.id, late.id, held.id, let_go.id, plain.id];
    const said = await state(all, anna);
    const gate = await dates(all);
    expect([...said.keys()].sort()).toEqual([live.id, early.id, late.id, held.id].sort());
    // The gate also answers for a showroom with ordinary dates; of the works on auction it holds every one, with no dates to say.
    expect([...gate.keys()].sort()).toEqual([live.id, early.id, late.id, held.id, plain.id].sort());
    for (const id of said.keys()) expect(gate.get(id)).toMatchObject({ open: false, opens: null, until: null });
    expect(gate.get(plain.id)).toMatchObject({ open: true });
    expect(heldBid.lot_id).toBe(said.get(held.id)?.lot_id);
    for (const pageId of [live.page, early.page, late.page, plainPage]) await unpublish(pageId);
    await setLot(heldBid.lot_id as string, "cancelled");
  });

  it("says a showroom's bidding is over for a work nobody bid on", async () => {
    const made = await onAuction({ from: -9, until: -1 });
    expect((await state([made.id], anna)).get(made.id)).toMatchObject({ status: "over", lot_id: null, price: null, bids: 0, mine: null });
    await unpublish(made.page);
  });

  it("answers each work once, and only this store's", async () => {
    const made = await onAuction();
    await bid(made, anna, 500_000);
    const { rows } = await db.query("select * from commerce.auction_state($1, $2::uuid[], $3)", [store, `{${made.id},${made.id}}`, null]);
    expect(rows).toHaveLength(1);
    const other = (await one<{ id: string }>("insert into commerce.stores (slug, name, country) values ('auction-other', 'Other', 'NO') returning id")).id;
    expect((await state([made.id], null, other)).size).toBe(0);
    expect(await bid(made, anna, 900_000, { of: other })).toMatchObject({ outcome: "none", lot_id: null });
    await unpublish(made.page);
  });
});

describe("two accounts of one person made one (commerce.move_bidder, D1055)", () => {
  const move = async (from: string, to: string) => (await one<{ lots: number }>("select commerce.move_bidder($1, $2, $3) as lots", [store, from, to])).lots;

  it("gives the kept account the bids, and works an open lot out again: nobody bids against themself", async () => {
    const [kept, removed, other] = [await customer(), await customer(), await customer()];
    const made = await onAuction();
    await bid(made, kept, 500_000);
    await bid(made, removed, 600_000);
    expect(await lotOf(made.id)).toMatchObject({ price: 520_000, bids: 2, leader: removed });
    const second = await onAuction();
    await bid(second, removed, 500_000);
    await bid(second, other, 400_000);
    expect(await move(removed, kept)).toBe(2);
    // Their two bids were one person's: the work is back at its start, with their higher limit leading.
    expect(await lotOf(made.id)).toMatchObject({ price: START, bids: 1, leader: kept });
    expect((await state([made.id], kept)).get(made.id)).toMatchObject({ mine: "leading", min: 600_001 });
    // Against somebody else nothing changes but the name on the bid.
    expect(await lotOf(second.id)).toMatchObject({ price: 420_000, bids: 2, leader: kept });
    await db.query("delete from commerce.customers where id = $1", [removed]);
    await unpublish(made.page);
    await unpublish(second.page);
  });

  it("keeps the result of a lot that has ended", async () => {
    const [kept, removed] = [await customer(), await customer()];
    const made = await onAuction();
    const first = await bid(made, kept, 500_000);
    await bid(made, removed, 600_000);
    await setLot(first.lot_id as string, "sold");
    expect(await move(removed, kept)).toBe(1);
    expect(await lotOf(made.id)).toMatchObject({ status: "sold", price: 520_000, bids: 2, leader: kept });
    await unpublish(made.page);
  });
});

describe("a bidder who is erased (commerce.forget_bidder, D1055)", () => {
  const forget = async (who: string) => (await one<{ lots: number }>("select commerce.forget_bidder($1, $2) as lots", [store, who])).lots;
  const bidsOf = async (lotId: string) =>
    (await db.query<{ customer_id: string | null; removed: boolean; max: number }>("select customer_id, removed_at is not null as removed, max_minor::float8 as max from commerce.auction_bids where lot_id = $1 order by placed_at, id", [lotId])).rows;

  it("leaves their bids with nobody on them, and an open lot worked out without them", async () => {
    const [dag, eva] = [await customer(), await customer()];
    const made = await onAuction();
    const first = await bid(made, dag, 500_000);
    await bid(made, eva, 400_000);
    expect(await lotOf(made.id)).toMatchObject({ price: 420_000, bids: 2, leader: dag });
    expect(await forget(dag)).toBe(1);
    expect(await lotOf(made.id)).toMatchObject({ price: START, bids: 1, leader: eva });
    expect(await bidsOf(first.lot_id as string)).toEqual([
      { customer_id: null, removed: true, max: 500_000 },
      { customer_id: eva, removed: false, max: 400_000 },
    ]);
    expect(await forget(dag)).toBe(0);
    // The customer's own row can go now: nothing of the auction points at it.
    await db.query("delete from commerce.customers where id = $1", [dag]);
    await unpublish(made.page);
  });

  it("keeps the result of a lot that has ended", async () => {
    const [dag, eva] = [await customer(), await customer()];
    const made = await onAuction();
    const first = await bid(made, dag, 500_000);
    await bid(made, eva, 400_000);
    await setLot(first.lot_id as string, "sold");
    expect(await forget(eva)).toBe(1);
    expect(await lotOf(made.id)).toMatchObject({ status: "sold", price: 420_000, bids: 2, leader: dag });
    expect((await bidsOf(first.lot_id as string)).map((row) => row.customer_id)).toEqual([dag, null]);
    await unpublish(made.page);
  });

  it("holds a customer who has bids: they are forgotten first", async () => {
    const dag = await customer();
    const made = await onAuction();
    await bid(made, dag, 500_000);
    await expect(db.query("delete from commerce.customers where id = $1", [dag])).rejects.toThrow(/auction_bids_customer_fk/);
    await unpublish(made.page);
  });
});

describe("what a bidder keeps with the store (commerce.auction_bidders, D1058)", () => {
  const ADDRESS = JSON.stringify({ name: "Dag Berg", line1: "Storgata 1", postalCode: "0155", city: "Oslo", country: "NO" });
  /** A saved card as the store's Stripe account holds it; `without` leaves one of the things a card needs out. */
  const withCard = (who: string, without: "stripe_account" | "mode" | "stripe_customer" | "consent_at" | null = null, mode = "test") => {
    const card = { stripe_account: "acct_1", mode, stripe_customer: "cus_1", consent_at: new Date().toISOString() };
    const value = (key: keyof typeof card) => (key === without ? null : card[key]);
    return db.query(
      `insert into commerce.auction_bidders (store_id, customer_id, shipping_address, stripe_account, mode, stripe_customer, payment_method, card_label, consent_at)
       values ($1, $2, $3::jsonb, $4, $5, $6, 'pm_1', 'Visa •••• 4242', $7)`,
      [store, who, ADDRESS, value("stripe_account"), value("mode"), value("stripe_customer"), value("consent_at")],
    );
  };

  it("is one row a person and store, and an address needs no card", async () => {
    const dag = await customer();
    await db.query("insert into commerce.auction_bidders (store_id, customer_id, shipping_address) values ($1, $2, $3::jsonb)", [store, dag, ADDRESS]);
    const kept = await one<{ card: string | null; label: string; consent: string | null }>(
      "select payment_method as card, card_label as label, consent_at as consent from commerce.auction_bidders where store_id = $1 and customer_id = $2",
      [store, dag],
    );
    expect(kept).toEqual({ card: null, label: "", consent: null });
    await expect(db.query("insert into commerce.auction_bidders (store_id, customer_id) values ($1, $2)", [store, dag])).rejects.toThrow(/auction_bidders_store_id_customer_id_pk/);
  });

  it("keeps no card without the account it is on, its mode, the person at Stripe and their consent", async () => {
    const dag = await customer();
    for (const missing of ["stripe_account", "mode", "stripe_customer", "consent_at"] as const) {
      await expect(withCard(dag, missing), missing).rejects.toThrow(/auction_bidders_card/);
    }
    await expect(withCard(dag, null, "sandbox")).rejects.toThrow(/auction_bidders_mode/);
    await withCard(dag);
    expect((await one<{ n: number }>("select count(*)::int as n from commerce.auction_bidders where customer_id = $1 and payment_method = 'pm_1'", [dag])).n).toBe(1);
  });

  it("is a customer of this store's, and holds them: the card is detached at Stripe before the person goes", async () => {
    const elsewhere = (await one<{ id: string }>("insert into commerce.stores (slug, name, country) values ('bidders-elsewhere', 'Elsewhere', 'NO') returning id")).id;
    const theirs = await customer(elsewhere);
    await expect(withCard(theirs)).rejects.toThrow(/auction_bidders_customer_fk/);
    const dag = await customer();
    await withCard(dag);
    await expect(db.query("delete from commerce.customers where id = $1", [dag])).rejects.toThrow(/auction_bidders_customer_fk/);
    await db.query("delete from commerce.auction_bidders where store_id = $1 and customer_id = $2", [store, dag]);
    await db.query("delete from commerce.customers where id = $1", [dag]);
  });
});

describe("open bidding, chosen by the owner (D1062)", () => {
  type Listed = { bidder: number; amount: number; mine: boolean };
  const list = async (lotId: string, who: string | null = null) =>
    (await db.query<Listed>("select bidder, amount_minor::float8 as amount, mine from commerce.auction_bid_list($1, $2, $3)", [store, lotId, who])).rows;

  it("is said before a first bid, from the showroom, and kept by the lot its first bid makes", async () => {
    const made = await onAuction({ open: true });
    expect((await state([made.id])).get(made.id)).toMatchObject({ status: "live", open: true, lot_id: null });
    const first = await bid(made, anna, START + 50_000);
    expect(first).toMatchObject({ outcome: "leading", price: START + 50_000, bids: 1 });
    expect((await state([made.id])).get(made.id)).toMatchObject({ open: true, price: START + 50_000 });
    // The owner switching the page to hidden limits changes nothing for the lot its bidders were told was open.
    await republish(made.page, [{ ...made.block, bidding: undefined }]);
    expect((await state([made.id])).get(made.id)).toMatchObject({ open: true });
    await unpublish(made.page);
  });

  it("takes each bid at the amount offered: the highest leads at its own amount, and a lower one is refused", async () => {
    const made = await onAuction({ open: true });
    await bid(made, anna, START);
    const over = await bid(made, bjorn, START + 100_000);
    expect(over).toMatchObject({ outcome: "leading", price: START + 100_000, bids: 2, outbid: anna });
    // Not a step over what it stands at: refused, and told the least.
    const low = await bid(made, cecilie, START + 100_000 + bidStep(START + 100_000) - 1);
    expect(low).toMatchObject({ outcome: "low", min: START + 100_000 + bidStep(START + 100_000) });
    // The leader does not bid against themself.
    expect(await bid(made, bjorn, START + 900_000)).toMatchObject({ outcome: "leading", price: START + 100_000, bids: 2 });
    expect((await lotOf(made.id)).leader).toBe(bjorn);
    await unpublish(made.page);
  });

  it("lists every bid, newest first, its bidders numbered and never named; nothing of a lot with hidden limits", async () => {
    const made = await onAuction({ open: true });
    const first = await bid(made, anna, START);
    await bid(made, bjorn, START + 20_000);
    await bid(made, anna, START + 40_000);
    expect(await list(first.lot_id!, anna)).toEqual([
      { bidder: 1, amount: START + 40_000, mine: true },
      { bidder: 2, amount: START + 20_000, mine: false },
      { bidder: 1, amount: START, mine: true },
    ]);
    expect(JSON.stringify(await list(first.lot_id!))).not.toContain(anna);
    const hidden = await onAuction();
    const kept = await bid(hidden, anna, START + 500_000);
    expect(await list(kept.lot_id!, anna)).toEqual([]);
    expect((await state([hidden.id])).get(hidden.id)).toMatchObject({ open: false });
    await unpublish(made.page);
    await unpublish(hidden.page);
  });

  it("keeps that order for bids that carry the same moment: the higher one is the later one", async () => {
    const made = await onAuction({ open: true });
    const first = await bid(made, anna, START);
    await bid(made, bjorn, START + 20_000);
    await bid(made, anna, START + 40_000);
    await db.query("update commerce.auction_bids set placed_at = (select min(placed_at) from commerce.auction_bids where lot_id = $1) where lot_id = $1", [first.lot_id]);
    expect(await list(first.lot_id!, bjorn)).toEqual([
      { bidder: 1, amount: START + 40_000, mine: false },
      { bidder: 2, amount: START + 20_000, mine: true },
      { bidder: 1, amount: START, mine: false },
    ]);
    await unpublish(made.page);
  });
});

describe("what the store's owner may do to a lot (commerce.take_out_bid, commerce.cancel_lot, D1062)", () => {
  const takeOut = async (bidId: string, of = store) => (await one<{ said: string }>("select commerce.take_out_bid($1, $2) as said", [of, bidId])).said;
  const cancel = async (lotId: string, of = store) => (await one<{ said: string }>("select commerce.cancel_lot($1, $2) as said", [of, lotId])).said;
  const bidOf = async (lotId: string, who: string) =>
    (await one<{ id: string }>("select id from commerce.auction_bids where lot_id = $1 and customer_id = $2 order by placed_at desc limit 1", [lotId, who])).id;

  it("takes out a bid, works the lot out again from the bids left, and does it once", async () => {
    const made = await onAuction();
    const first = await bid(made, anna, 500_000);
    await bid(made, bjorn, 400_000);
    const annas = await bidOf(first.lot_id!, anna);
    // Another store's owner reaches no bid of this one.
    expect(await takeOut(annas, "00000000-0000-4000-8000-000000000001")).toBe("gone");
    expect(await takeOut(annas)).toBe("done");
    expect(await lotOf(made.id)).toMatchObject({ price: START, bids: 1, leader: bjorn });
    expect(await takeOut(annas)).toBe("gone");
    await unpublish(made.page);
  });

  it("touches no lot whose bidding has ended", async () => {
    const made = await onAuction();
    const first = await bid(made, anna, 500_000);
    await setLot(first.lot_id!, "settling");
    expect(await takeOut(await bidOf(first.lot_id!, anna))).toBe("closed");
    expect(await cancel(first.lot_id!)).toBe("closed");
    expect(await lotOf(made.id)).toMatchObject({ status: "settling", bids: 1, leader: anna });
    await setLot(first.lot_id!, "lapsed");
    await unpublish(made.page);
  });

  it("cancels a lot: nobody wins it, and while its showroom still sells the work the next bid starts again at its price", async () => {
    const made = await onAuction();
    const first = await bid(made, anna, 500_000);
    await bid(made, bjorn, 600_000);
    expect(await cancel(first.lot_id!, "00000000-0000-4000-8000-000000000001")).toBe("gone");
    expect(await cancel(first.lot_id!)).toBe("done");
    expect(await cancel(first.lot_id!)).toBe("closed");
    expect((await state([made.id])).get(made.id)).toMatchObject({ status: "live", lot_id: null, bids: 0 });
    const again = await bid(made, cecilie, START);
    expect(again).toMatchObject({ outcome: "leading", price: START, bids: 1 });
    expect(again.lot_id).not.toBe(first.lot_id);
    await unpublish(made.page);
  });
});

describe("a set of works auctioned as one lot (commerce.auction_sets, D1079)", () => {
  /** A bundle of the works given, on sale, with the one variant it is sold as. */
  async function setOf(works: { id: string }[], { together = true }: { together?: boolean } = {}): Promise<{ id: string; variant: string }> {
    const made = await work();
    const maker = await one<{ id: string }>(
      "insert into commerce.economic_operators (store_id, name, postal_address, electronic_address, country) values ($1, 'Maker', 'Street 1, 10115 Berlin', 'safety@maker.example', 'DE') returning id",
      [store],
    );
    await db.query("insert into commerce.product_translations (store_id, product_id, locale, title) values ($1, $2, 'nb-NO', 'A set')", [store, made.id]);
    await db.query("insert into commerce.product_media (store_id, product_id, url) values ($1, $2, 'https://example.com/set.jpg')", [store, made.id]);
    await db.query("update commerce.products set kind = 'bundle', bundle_pricing = 'fixed', bundle_together = $2, manufacturer_id = $3 where id = $1", [made.id, together, maker.id]);
    await db.query("update commerce.products set status = 'active' where id = $1", [made.id]);
    for (const part of works) {
      await db.query(
        `insert into commerce.bundle_components (store_id, bundle_variant_id, component_variant_id, quantity)
         select $1, $2, v.id, 1 from commerce.product_variants v where v.product_id = $3`,
        [store, made.variant, part.id],
      );
    }
    return made;
  }
  const inOne = async (ids: string[]) =>
    (await db.query<{ bundle_id: string; product_id: string }>("select bundle_id, product_id from commerce.auction_sets($1, $2::uuid[]) order by 1, 2", [store, `{${ids.join(",")}}`])).rows;
  /** Two works in one category that a page sells by auction. */
  async function pairOnAuction(options: { from?: number | null; until?: number; open?: boolean } = {}) {
    const first = await onAuction(options);
    const second = await work();
    await place(second.id, first.category);
    return { first, second, works: [first, second] };
  }

  it("is its bundle's own lot, sold by the showroom its works hang in; the works take no bids of their own", async () => {
    const { first, second, works } = await pairOnAuction({ open: true });
    const set = await setOf(works);
    expect(await inOne([first.id])).toEqual([first.id, second.id].sort().map((product_id) => ({ bundle_id: set.id, product_id })));
    const before = await state([set.id, first.id, second.id]);
    expect([...before.keys()]).toEqual([set.id]);
    expect(before.get(set.id)).toMatchObject({ status: "live", lot_id: null, open: true });

    expect((await bid(first, anna, START)).outcome).toBe("none");
    const taken = await bid(set, anna, 2 * START, { start: 2 * START });
    expect(taken).toMatchObject({ outcome: "leading", price: 2 * START });
    expect(await lotOf(set.id)).toMatchObject({ status: "open", leader: anna, page_id: first.page });
    expect((await lotOf(first.id)) as Lot | undefined).toBeUndefined();
    // None of the three is bought anywhere else meanwhile, and none has a date to say.
    for (const [, said] of await dates([set.id, first.id, second.id])) expect(said).toMatchObject({ open: false, opens: null, until: null });
    expect((await dates([set.id, first.id, second.id])).size).toBe(3);
  });

  it("is not one where its works may be sold alone: they are auctioned one by one, and the set is not", async () => {
    const { first, second, works } = await pairOnAuction();
    const set = await setOf(works, { together: false });
    await place(set.id, first.category);
    expect(await inOne([set.id])).toEqual([]);
    expect([...(await state([set.id, first.id, second.id])).keys()].sort()).toEqual([first.id, second.id].sort());
    expect((await bid(set, anna, 2 * START)).outcome).toBe("none");
    expect((await bid(first, anna, START)).outcome).toBe("leading");
    expect((await dates([set.id])).get(set.id)).toMatchObject({ open: false });
  });

  it("is one where it hangs in the auction itself and no work of it does; its works are held with it, and let go with it", async () => {
    const works = [await work(), await work()];
    const set = await setOf(works, { together: false });
    expect((await dates(works.map((one) => one.id))).size).toBe(0);
    const termId = await category();
    await place(set.id, termId);
    const shown = await page([showroom("b1", { categories: [termId], buyFrom: inDays(-1), buyUntil: inDays(5), auction: true })]);
    expect((await state([set.id])).get(set.id)).toMatchObject({ status: "live" });
    for (const one of works) expect((await dates([one.id])).get(one.id)).toMatchObject({ open: false, opens: null });
    // Another bundle with a work of it waits too.
    const other = await setOf([works[0], await work()], { together: false });
    expect((await dates([other.id])).get(other.id)).toMatchObject({ open: false });
    await unpublish(shown);
    expect((await dates([...works.map((one) => one.id), other.id])).size).toBe(0);
  });

  it("stays one while a lot holds it, whatever its bundle or its page says since", async () => {
    const { first, second, works } = await pairOnAuction();
    const set = await setOf(works);
    const { lot_id } = await bid(set, anna, START);
    await db.query("update commerce.products set bundle_together = false where id = $1", [set.id]);
    expect((await bid(first, bjorn, START)).outcome).toBe("none");
    await db.query("update commerce.products set status = 'archived' where id = $1", [set.id]);
    await unpublish(first.page);
    expect((await dates([first.id, second.id])).size).toBe(2);
    expect((await bid(set, bjorn, 2 * START)).outcome).toBe("leading");
    await setLot(lot_id!, "sold");
    expect((await dates([first.id, second.id])).size).toBe(0);
  });

  it("waits while a work of it is a lot by itself, so nothing is sold twice", async () => {
    const { first, second, works } = await pairOnAuction();
    const alone = await bid(first, anna, START);
    const set = await setOf(works);
    expect(await inOne([set.id])).toEqual([]);
    expect((await bid(set, bjorn, 2 * START)).outcome).toBe("none");
    expect((await bid(first, bjorn, 2 * START)).outcome).toBe("leading");
    expect((await dates([set.id])).get(set.id)).toMatchObject({ open: false });
    await setLot(alone.lot_id!, "lapsed");
    expect((await bid(second, bjorn, 2 * START)).outcome).toBe("none");
    expect((await bid(set, bjorn, 2 * START)).outcome).toBe("leading");
  });

  it("goes to the older of two sets that share a work, unless a lot holds the other", async () => {
    const { first, works } = await pairOnAuction();
    const older = await setOf(works);
    const { lot_id } = await bid(older, anna, START);
    await setLot(lot_id!, "lapsed");
    const third = await work();
    const newer = await setOf([first, third]);
    await db.query("update commerce.products set created_at = created_at + interval '1 minute' where id = $1", [newer.id]);
    expect((await bid(newer, bjorn, START)).outcome).toBe("none");
    expect([...new Set((await inOne([first.id])).map((row) => row.bundle_id))]).toEqual([older.id]);
    await db.query("update commerce.products set status = 'draft' where id = $1", [older.id]);
    expect((await bid(newer, bjorn, START)).outcome).toBe("leading");
    await db.query("update commerce.products set status = 'active' where id = $1", [older.id]);
    expect((await bid(older, anna, START)).outcome).toBe("none");
    expect([...new Set((await inOne([first.id])).map((row) => row.bundle_id))]).toEqual([newer.id]);
  });

  it("is a store's own: nothing of another store's products", async () => {
    const { works } = await pairOnAuction();
    const set = await setOf(works);
    const elsewhere = await one<{ id: string }>("insert into commerce.stores (slug, name, country) values ('auction-elsewhere', 'Elsewhere', 'NO') returning id");
    const { rows } = await db.query("select * from commerce.auction_sets($1, $2::uuid[])", [elsewhere.id, `{${set.id},${works[0].id}}`]);
    expect(rows).toEqual([]);
  });
});
