import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { myBidStanding, type AuctionState, type AuctionStatus, type MyBid, type OpenBid } from "@/lib/auction";
import type { Market } from "@/lib/markets";
import { canOffer } from "@/lib/stock-words";

import { getBidder } from "./auction-bidders";
import { stockAndDatesOf } from "./catalog";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * A showroom's works sold by auction, as the storefront asks (D1055, D1060, `docs/showroom.md` step S7). The database decides everything
 * about a bid (`commerce.place_bid()`) and says what a page may show (`commerce.auction_state()`); here a bid is let through only from a
 * person who can be charged and sent the work, for a work the store could sell them.
 */

const stateRow = z.object({
  product_id: col.uuid,
  lot_id: col.uuid.nullable(),
  status: col.text,
  currency: col.textOrNull,
  opens_at: col.timestampOrNull,
  ends_at: col.timestampOrNull,
  price_minor: col.minorOrNull,
  min_minor: col.minorOrNull,
  bid_count: col.int,
  mine: col.textOrNull,
  open: col.bool,
});

/**
 * What each work on auction stands at, by product: none for a product no showroom sells that way, which is nearly every product. `mine`
 * is said only to `customerId`; pass null where nobody is known (a read that answers every visitor alike).
 */
export async function auctionStates(storeId: string, productIds: readonly string[], customerId: string | null): Promise<Map<string, AuctionState>> {
  if (productIds.length === 0) return new Map();
  const rows = await typedRows(
    stateRow,
    sql`
      select a.product_id, a.lot_id, a.status, trim(a.currency) as currency, a.opens_at, a.ends_at, a.price_minor, a.min_minor, a.bid_count, a.mine, a.open
      from commerce.auction_state(${storeId}::uuid, ${`{${productIds.join(",")}}`}::uuid[], ${customerId}::uuid) a
    `,
  );
  return new Map(
    rows.map((r) => [
      r.product_id,
      {
        status: r.status as AuctionStatus,
        currency: r.currency || null,
        opensAt: r.opens_at,
        endsAt: r.ends_at,
        priceMinor: r.price_minor,
        minMinor: r.min_minor,
        bids: r.bid_count,
        mine: r.mine === "leading" || r.mine === "outbid" ? r.mine : null,
        open: r.open,
        lotId: r.lot_id,
      },
    ]),
  );
}

const openBidRow = z.object({ bidder: col.int, amount_minor: col.minor, placed_at: col.timestamp, mine: col.bool });

/**
 * Every bid on a lot with open bidding (D1062), newest first, as `commerce.auction_bid_list()` says them: bidders numbered, never named,
 * and `mine` only for `customerId`. None for a lot with hidden limits, whose bids nobody sees.
 */
export async function openBids(storeId: string, lotId: string, customerId: string | null): Promise<OpenBid[]> {
  const rows = await typedRows(
    openBidRow,
    sql`select b.bidder, b.amount_minor, b.placed_at, b.mine from commerce.auction_bid_list(${storeId}::uuid, ${lotId}::uuid, ${customerId}::uuid) b`,
  );
  return rows.map((r) => ({ bidder: r.bidder, amountMinor: r.amount_minor, at: r.placed_at, mine: r.mine }));
}

/**
 * How a bid went. `leading`, `raised` and `outbid` are bids taken; `low` names the least that is taken now; `not_ready` is a person with no
 * address or card kept; `unavailable` a work the store could not sell them now (sold out, no price here, more than one variant to choose);
 * `elsewhere` a market bids are not taken in.
 */
export type BidSaid = "leading" | "raised" | "outbid" | "low" | "soon" | "over" | "not_ready" | "unavailable" | "elsewhere";
export type BidResult = { said: BidSaid; lotId: string | null; priceMinor: number | null; minMinor: number | null; outbid: string | null };

const nothing = (said: BidSaid): BidResult => ({ said, lotId: null, priceMinor: null, minMinor: null, outbid: null });

/**
 * Takes a bid of `maxMinor`, the most the customer will pay, in the market's own currency. The work must be one the store sells as one
 * thing (goods with a single active variant, or a set of works auctioned as one lot (D1079), a bundle; with a price in this market, read as
 * every reader that sells reads it, `current_prices`) and can send now; the person must keep an address here and a card the store can charge. `outbid` is the customer who led until this bid.
 */
export async function placeBid(shop: { storeId: string; market: Market }, customerId: string, productId: string, maxMinor: number): Promise<BidResult> {
  const { storeId, market } = shop;
  if (market.currency !== market.nativeCurrency) return nothing("elsewhere");
  const work = await typedRow(
    z.object({ variant_id: col.uuid, variants: col.int, amount_minor: col.minor, currency: col.currency }),
    sql`
      select v.id as variant_id, (count(*) over ())::int as variants, cp.amount_minor, cp.currency
      from commerce.products p
      join commerce.product_variants v on v.store_id = p.store_id and v.product_id = p.id and v.active
      join commerce.current_prices cp on cp.variant_id = v.id and cp.market_code = ${market.code}
      where p.store_id = ${storeId}::uuid and p.id = ${productId}::uuid and p.status = 'active' and p.kind in ('goods', 'bundle')
        and not p.subscription_only and not p.price_on_request
      limit 1
    `,
  );
  if (!work || work.variants !== 1 || work.currency !== market.nativeCurrency) return nothing("unavailable");
  const [bidder, { stock }] = await Promise.all([getBidder(storeId, customerId, market.code), stockAndDatesOf(db(), storeId, [work.variant_id])]);
  if (!bidder.ready) return nothing("not_ready");
  if (!canOffer(stock.get(work.variant_id))) return nothing("unavailable");
  const row = await typedRow(
    z.object({ outcome: col.text, lot_id: col.uuid.nullable(), price_minor: col.minorOrNull, min_minor: col.minorOrNull, outbid: col.uuid.nullable() }),
    sql`
      select b.outcome, b.lot_id, b.price_minor, b.min_minor, b.outbid
      from commerce.place_bid(${storeId}::uuid, ${productId}::uuid, ${work.variant_id}::uuid, ${market.code}, ${work.currency}, ${work.amount_minor}::bigint,
                              ${customerId}::uuid, ${maxMinor}::bigint) b
    `,
  );
  if (!row || row.outcome === "none") return nothing("unavailable");
  if (row.outcome === "market") return nothing("elsewhere");
  return { said: row.outcome as BidSaid, lotId: row.lot_id, priceMinor: row.price_minor, minMinor: row.min_minor, outbid: row.outbid };
}

const myBidRow = z.object({
  lot_id: col.uuid,
  handle: col.text,
  title: col.text,
  status: col.text,
  currency: col.currency,
  price_minor: col.minorOrNull,
  ends_at: col.timestamp,
  leading: z.boolean(),
  paid: z.boolean(),
  kept_until: col.timestampOrNull,
});

export type MyBidRow = { lotId: string; handle: string; title: string; currency: string; bid: MyBid };

/**
 * The works a person has bid on in this store (D1061), newest first: where each stands from their side, the amount it stands at or was won
 * at, and the date that matters to them (when bidding ends, or until when a won work waits for their payment). Never anyone else's bid.
 */
export async function myBids(storeId: string, customerId: string, locale: string, limit = 20): Promise<MyBidRow[]> {
  const rows = await typedRows(
    myBidRow,
    sql`
      select l.id as lot_id, p.handle, l.status, l.currency, l.price_minor, l.ends_at,
        coalesce((select t.title from commerce.product_translations t where t.product_id = p.id order by (t.locale = ${locale}) desc, t.locale limit 1), p.handle) as title,
        coalesce(lb.customer_id = ${customerId}::uuid, false) as leading,
        coalesce(o.status in ('paid', 'fulfilled', 'closed'), false) as paid,
        d.expires_at as kept_until
      from commerce.auction_lots l
      join commerce.products p on p.store_id = l.store_id and p.id = l.product_id
      left join commerce.auction_bids lb on lb.store_id = l.store_id and lb.id = l.leader_bid_id and lb.removed_at is null
      left join commerce.orders o on o.store_id = l.store_id and o.id = l.order_id
      left join commerce.draft_orders d on d.store_id = l.store_id and d.order_id = l.order_id and d.source = 'auction'
      where l.store_id = ${storeId}::uuid
        and exists (select 1 from commerce.auction_bids b where b.store_id = l.store_id and b.lot_id = l.id and b.customer_id = ${customerId}::uuid and b.removed_at is null)
      order by l.ends_at desc
      limit ${limit}
    `,
  );
  return rows.map((r) => {
    const standing = myBidStanding(r.status, r.leading, r.paid);
    return {
      lotId: r.lot_id,
      handle: r.handle,
      title: r.title,
      currency: r.currency,
      bid: { standing, priceMinor: r.price_minor, at: standing === "pay" ? r.kept_until : r.ends_at },
    };
  });
}
