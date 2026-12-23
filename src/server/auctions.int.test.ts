import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { toMarket } from "@/lib/markets";

type Row = Record<string, unknown>;

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));
vi.mock("next/server", () => ({ connection: async () => {}, after: () => {} }));

const auctions = await import("./auctions");
const auctionLots = await import("./auction-lots");
const { auctionSaid } = await import("./auction-said");
const { sendAuctionBidTakenOut, sendAuctionOutbid, sendAuctionRestarted } = await import("./shopper-emails");
const { tileFacts } = await import("./shop-tiles");

const run = Date.now().toString(36);
const slug = `bids-${run}`;
const no = toMarket({ code: "NO", currency: "NOK", defaultLocale: "nb-NO" });
let storeId: string;
let work: { id: string; variant: string; price: number };
let kari: string;
let ola: string;
let stranger: string;

const shop = () => ({ storeId, market: no });

async function bidder(name: string, ready: boolean): Promise<string> {
  const [made] = await db().execute<Row>(sql`
    insert into commerce.customers (store_id, email, name) values (${storeId}::uuid, ${`${name}-${run}@example.com`}, ${name}) returning id
  `);
  if (ready) {
    await db().execute(sql`
      insert into commerce.auction_bidders (store_id, customer_id, shipping_address, stripe_account, mode, stripe_customer, payment_method, card_label, consent_at)
      values (${storeId}::uuid, ${String(made.id)}::uuid, '{"name":"N","line1":"Storgata 1","postalCode":"0155","city":"Oslo","country":"NO"}'::jsonb,
        ${`acct_${run}`}, 'test', 'cus_x', ${`pm_${name}`}, 'Visa •••• 4242', now())
    `);
  }
  return String(made.id);
}

beforeAll(async () => {
  const [request] = await db().execute<Row>(sql`
    insert into commerce.access_requests (email, name, store_name) values (${`${slug}@example.com`}, 'Test', 'Test') returning id
  `);
  const [store] = await db().execute<Row>(sql`select commerce.approve_access_request(${String(request.id)}::uuid, ${slug}, 'Galleriet', null) as id`);
  storeId = String(store.id);
  await db().execute(sql`
    insert into commerce.stripe_accounts (store_id, mode, account_id, card_payments, requirements_due) values (${storeId}::uuid, 'test', ${`acct_${run}`}, 'active', false)
  `);
  await db().execute(sql`update commerce.payment_providers set enabled = true, active_mode = 'test' where store_id = ${storeId}::uuid`);
  // Bids are taken in the store's own country (`commerce.place_bid()`).
  await db().execute(sql`update commerce.stores set country = 'NO' where id = ${storeId}::uuid`);
  // A work the store sells as one thing in Norway: goods with one active variant, a price there and stock to send.
  const [found] = await db().execute<Row>(sql`
    select p.id, min(v.id::text) as variant, min(cp.amount_minor) as price
    from commerce.products p
    join commerce.product_variants v on v.store_id = p.store_id and v.product_id = p.id and v.active
    join commerce.current_prices cp on cp.variant_id = v.id and cp.market_code = 'NO'
    where p.store_id = ${storeId}::uuid and p.status = 'active' and p.kind = 'goods' and v.sku = 'DEMO-TOTE'
    group by p.id having count(*) = 1 order by p.id limit 1
  `);
  work = { id: String(found.id), variant: String(found.variant), price: Number(found.price) };
  const [term] = await db().execute<Row>(sql`
    insert into commerce.terms (store_id, content_type, kind, name, slug) values (${storeId}::uuid, 'product', 'category', 'Auksjon', ${`auksjon-${run}`}) returning id
  `);
  await db().execute(sql`insert into commerce.product_terms (store_id, product_id, term_id) values (${storeId}::uuid, ${work.id}::uuid, ${String(term.id)}::uuid)`);
  const showroom = { id: "b1", type: "showroom", categories: [String(term.id)], tags: [], auction: true, buyUntil: "2099-01-01T00:00:00.000Z" };
  const content = JSON.stringify({ title: "Show", rows: [{ id: "r1", columns: [{ id: "c1", blocks: [showroom] }] }] });
  await db().execute(sql`
    insert into commerce.pages (store_id, type, slug, draft, published, published_at) values (${storeId}::uuid, 'page', ${`auction-${run}`}, ${content}::jsonb, ${content}::jsonb, now())
  `);
  kari = await bidder("kari", true);
  ola = await bidder("ola", true);
  stranger = await bidder("ny", false);
});

afterAll(async () => {
  await closeDb();
});

describe("a bid from the storefront (D1060)", () => {
  it("says a work on auction is open before any bid, and nothing of a product no showroom sells that way", async () => {
    const states = await auctions.auctionStates(storeId, [work.id, "00000000-0000-4000-8000-000000000009"], null);
    expect([...states.keys()]).toEqual([work.id]);
    expect(states.get(work.id)).toMatchObject({ status: "live", priceMinor: null, bids: 0, mine: null });
    const said = await auctionSaid(storeId, [work.id], no, "Europe/Oslo");
    expect(said.get(work.id)?.bids).toBe(true);
    expect(said.get(work.id)?.text).toMatch(/^Budgivningen er åpen til 1\. januar 2099 kl\. 01:00 CET\. Første bud er prisen som vises\.$/);
  });

  it("takes no bid from a person with no address and card kept, and none in a currency that is not the country's own", async () => {
    expect(await auctions.placeBid(shop(), stranger, work.id, work.price * 2)).toMatchObject({ said: "not_ready", lotId: null });
    expect(await auctions.placeBid({ storeId, market: { ...no, currency: "EUR" } }, kari, work.id, work.price * 2)).toMatchObject({ said: "elsewhere" });
    expect(await auctions.placeBid(shop(), kari, "00000000-0000-4000-8000-000000000009", work.price)).toMatchObject({ said: "unavailable" });
    expect((await db().execute<Row>(sql`select 1 from commerce.auction_lots where store_id = ${storeId}::uuid`)).length).toBe(0);
  });

  it("starts at the work's own price, read from the market's current price: a lower bid is told the least", async () => {
    expect(await auctions.placeBid(shop(), kari, work.id, work.price - 1)).toMatchObject({ said: "low", minMinor: work.price, lotId: null });
    const first = await auctions.placeBid(shop(), kari, work.id, work.price + 100_000);
    expect(first).toMatchObject({ said: "leading", priceMinor: work.price, outbid: null });
    expect(first.lotId).toBeTruthy();
    // The leader is told they lead, and the least they could raise to; everyone else what the next bid must be.
    expect((await auctions.auctionStates(storeId, [work.id], kari)).get(work.id)).toMatchObject({ status: "live", currency: "NOK", priceMinor: work.price, bids: 1, mine: "leading", minMinor: work.price + 100_001 });
    const others = (await auctions.auctionStates(storeId, [work.id], null)).get(work.id)!;
    expect(others.mine).toBeNull();
    expect(others.minMinor).toBeGreaterThan(work.price);
    expect(others.minMinor).toBeLessThan(work.price + 100_000);
  });

  it("says a bid under the leader's limit is outbid, and a higher one leads and names who led for the email", async () => {
    const under = await auctions.placeBid(shop(), ola, work.id, work.price + 50_000);
    expect(under).toMatchObject({ said: "outbid", outbid: null });
    expect(under.priceMinor).toBeGreaterThanOrEqual(work.price + 50_000);
    expect((await auctions.auctionStates(storeId, [work.id], ola)).get(work.id)).toMatchObject({ mine: "outbid" });

    const over = await auctions.placeBid(shop(), ola, work.id, work.price + 300_000);
    expect(over).toMatchObject({ said: "leading", outbid: kari });
    expect((await auctions.auctionStates(storeId, [work.id], kari)).get(work.id)).toMatchObject({ mine: "outbid" });
    // The leader raising their own limit moves nothing and outbids nobody.
    expect(await auctions.placeBid(shop(), ola, work.id, work.price + 400_000)).toMatchObject({ said: "raised", priceMinor: over.priceMinor, outbid: null });

    // The email to the bidder who led: the work, what it stands at and a link to bid again; nobody's name or limit.
    expect(await sendAuctionOutbid(storeId, over.lotId!, kari)).toBeTruthy();
    const [email] = await db().execute<Row>(sql`
      select to_address, subject, text from commerce.email_messages where store_id = ${storeId}::uuid and kind = 'auction.outbid'
    `);
    expect(email.to_address).toBe(`kari-${run}@example.com`);
    expect(String(email.subject)).toMatch(/^Du er overbudt på /);
    expect(String(email.text)).toContain("Verket står nå i");
    expect(String(email.text)).not.toContain("ola");
    // The work's tile and its label in the room say the same, with nothing to press: no button buys a work on auction.
    const tile = (await tileFacts(storeId, no, [work.id])).facts[work.id];
    expect(tile.buy).toBeNull();
    // Its label leads to its page for a bid.
    expect(tile.buying).toMatchObject({ open: false, bids: true });
    expect(tile.buying?.text).toMatch(/^Høyeste bud .+kr \(3 bud\)\. Budgivningen slutter /);
    const said = await auctionSaid(storeId, [work.id], no, "Europe/Oslo");
    expect(said.get(work.id)?.text).toMatch(/^Høyeste bud .+kr \(3 bud\)\. Budgivningen slutter /);
  });
});

describe("open bidding, chosen by the owner (D1062)", () => {
  it("lists no bids of a lot with hidden limits, and says it is not open", async () => {
    const hidden = (await auctions.auctionStates(storeId, [work.id], null)).get(work.id)!;
    expect(hidden).toMatchObject({ open: false });
    expect(hidden.lotId).toBeTruthy();
    expect(await auctions.openBids(storeId, hidden.lotId!, kari)).toEqual([]);
  });

  it("takes each bid as the amount offered and lists every bid, bidders numbered and only the asker's own marked", async () => {
    // The demo lamp: one variant, as a work is; given stock to send.
    const [other] = await db().execute<Row>(sql`
      select p.id, v.id as variant, cp.amount_minor as price
      from commerce.products p
      join commerce.product_variants v on v.store_id = p.store_id and v.product_id = p.id and v.active
      join commerce.current_prices cp on cp.variant_id = v.id and cp.market_code = 'NO'
      where p.store_id = ${storeId}::uuid and v.sku = 'DEMO-LAMP'
    `);
    await db().execute(sql`update commerce.inventory_levels set on_hand = 3 where store_id = ${storeId}::uuid and variant_id = ${String(other.variant)}::uuid`);
    const open = { id: String(other.id), price: Number(other.price) };
    const [term] = await db().execute<Row>(sql`
      insert into commerce.terms (store_id, content_type, kind, name, slug) values (${storeId}::uuid, 'product', 'tag', 'Åpen', ${`apen-${run}`}) returning id
    `);
    await db().execute(sql`insert into commerce.product_terms (store_id, product_id, term_id) values (${storeId}::uuid, ${open.id}::uuid, ${String(term.id)}::uuid)`);
    const showroom = { id: "b2", type: "showroom", categories: [], tags: [String(term.id)], auction: true, bidding: "open", buyUntil: "2099-01-01T00:00:00.000Z" };
    const content = JSON.stringify({ title: "Open", rows: [{ id: "r1", columns: [{ id: "c1", blocks: [showroom] }] }] });
    await db().execute(sql`
      insert into commerce.pages (store_id, type, slug, draft, published, published_at) values (${storeId}::uuid, 'page', ${`open-${run}`}, ${content}::jsonb, ${content}::jsonb, now())
    `);
    expect((await auctions.auctionStates(storeId, [open.id], null)).get(open.id)).toMatchObject({ status: "live", open: true, lotId: null });

    expect(await auctions.placeBid(shop(), kari, open.id, open.price + 50_000)).toMatchObject({ said: "leading", priceMinor: open.price + 50_000 });
    const second = await auctions.placeBid(shop(), ola, open.id, open.price + 70_000);
    expect(second).toMatchObject({ said: "leading", priceMinor: open.price + 70_000, outbid: kari });
    const state = (await auctions.auctionStates(storeId, [open.id], kari)).get(open.id)!;
    expect(state).toMatchObject({ open: true, mine: "outbid", priceMinor: open.price + 70_000, bids: 2 });
    const bids = await auctions.openBids(storeId, state.lotId!, kari);
    expect(bids.map(({ bidder, amountMinor, mine }) => ({ bidder, amountMinor, mine }))).toEqual([
      { bidder: 2, amountMinor: open.price + 70_000, mine: false },
      { bidder: 1, amountMinor: open.price + 50_000, mine: true },
    ]);
    // Everyone else sees the same bids, none of them their own.
    expect((await auctions.openBids(storeId, state.lotId!, null)).every((bid) => !bid.mine)).toBe(true);
  });
});

describe("the store's auctions as its owner sees them (D1062)", () => {
  it("lists each lot with its bids, a hidden limit never shown, and lets the owner take out a bid and start a work again", async () => {
    const lots = await auctionLots.listLots(storeId, "nb-NO");
    const hidden = lots.find((l) => !l.open)!;
    const open = lots.find((l) => l.open)!;
    expect(hidden).toMatchObject({ status: "open", currency: "NOK" });
    expect(hidden.bids.length).toBeGreaterThan(0);
    expect(hidden.bids.every((b) => b.amountMinor === null)).toBe(true);
    expect(hidden.bids.map((b) => b.name)).toEqual(expect.arrayContaining(["kari", "ola"]));
    expect(open.bids.map((b) => b.amountMinor)).toEqual(open.bids.map((b) => b.amountMinor).filter((a) => a !== null));
    expect(open.bids.filter((b) => b.leading)).toHaveLength(1);

    // Ola leads the open lot; taking his bid out gives it back to Kari at her own amount.
    const olas = open.bids.find((b) => b.leading)!;
    expect(olas.name).toBe("ola");
    expect(await auctionLots.takeOutBid(storeId, olas.id)).toBe("done");
    expect(await auctionLots.takeOutBid(storeId, olas.id)).toBe("gone");
    const after = (await auctionLots.listLots(storeId, "nb-NO")).find((l) => l.id === open.id)!;
    expect(after.bids.find((b) => b.id === olas.id)).toMatchObject({ takenOut: true, leading: false });
    expect(after.bids.find((b) => b.leading)?.name).toBe("kari");
    expect(after.bidCount).toBe(1);
    // Ola is emailed that his bid no longer counts, with a link to bid again; once for that bid (D1064).
    const emailsOf = async (kind: string) =>
      db().execute<Row>(sql`select to_address, subject, text from commerce.email_messages where store_id = ${storeId}::uuid and kind = ${kind}`);
    expect(await sendAuctionBidTakenOut(storeId, olas.id)).toBeTruthy();
    const [out] = await emailsOf("auction.bid_taken_out");
    expect(out.to_address).toBe(`ola-${run}@example.com`);
    expect(String(out.subject)).toMatch(/^Budet ditt på .+ er tatt ut$/);
    expect(String(out.text)).toContain("teller ikke lenger");
    expect(String(out.text)).not.toContain("kari");
    // No email for a bid still standing.
    expect(await sendAuctionBidTakenOut(storeId, after.bids.find((b) => b.leading)!.id)).toBeNull();

    expect(await auctionLots.cancelLot(storeId, open.id)).toBe("done");
    expect(await auctionLots.cancelLot(storeId, open.id)).toBe("closed");
    // Started again: each bidder whose bid still stood is told, Kari only (Ola's was taken out and he was told then).
    expect(await sendAuctionRestarted(storeId, open.id)).toBe(1);
    const restarted = await emailsOf("auction.restarted");
    expect(restarted.map((e) => e.to_address)).toEqual([`kari-${run}@example.com`]);
    expect(String(restarted[0].subject)).toMatch(/^Budgivningen på .+ har startet på nytt$/);
    // A lot still taking bids is not one started again.
    expect(await sendAuctionRestarted(storeId, hidden.id)).toBe(0);
    expect((await auctionLots.listLots(storeId, "nb-NO")).find((l) => l.id === open.id)).toMatchObject({ status: "cancelled" });
    // Another store reaches none of it.
    expect(await auctionLots.cancelLot("00000000-0000-4000-8000-000000000001", hidden.id)).toBe("gone");
    expect(await auctionLots.listLots("00000000-0000-4000-8000-000000000001", "nb-NO")).toEqual([]);
  });
});
