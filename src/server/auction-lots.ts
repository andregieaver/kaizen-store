import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { log } from "./log";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * A store's auctions as its owner sees them (D1062, `docs/showroom.md` step S7.5): each work's lot, what it stands at, who bid and the
 * order it made; and the owner's two acts on a lot still taking bids, each the database's under the lot's lock (`commerce.take_out_bid()`,
 * `commerce.cancel_lot()`). The owner sees who bid and when; what a bidder offered only where the bidding is open, as every visitor does:
 * a hidden limit stays its bidder's own (D1055), so nobody running the store can bid just under it.
 */

export type LotStatus = "open" | "settling" | "unpaid" | "sold" | "lapsed" | "cancelled";

export type LotBid = {
  id: string;
  /** The bidder's name and email; null once they are forgotten (`commerce.forget_bidder()`). */
  name: string | null;
  email: string | null;
  at: string;
  /** The amount offered, for open bidding only. */
  amountMinor: number | null;
  leading: boolean;
  takenOut: boolean;
};

export type Lot = {
  id: string;
  handle: string;
  title: string;
  status: LotStatus;
  open: boolean;
  currency: string;
  priceMinor: number | null;
  bidCount: number;
  endsAt: string;
  order: { id: string; number: string } | null;
  bids: LotBid[];
};

const LOTS_SHOWN = 50;
const BIDS_SHOWN = 30;

const lotRow = z.object({
  id: col.uuid,
  handle: col.text,
  title: col.text,
  status: col.text,
  open_bids: col.bool,
  currency: col.currency,
  price_minor: col.minorOrNull,
  bid_count: col.int,
  ends_at: col.timestamp,
  order_id: col.uuid.nullable(),
  order_number: col.textOrNull,
});

const bidRow = z.object({
  id: col.uuid,
  lot_id: col.uuid,
  name: col.textOrNull,
  email: col.textOrNull,
  placed_at: col.timestamp,
  amount_minor: col.minorOrNull,
  leading: col.bool,
  taken_out: col.bool,
});

/** The store's lots, those still taking bids first, then the newest; each with its latest bids, newest first. */
export async function listLots(storeId: string, locale: string): Promise<Lot[]> {
  const lots = await typedRows(
    lotRow,
    sql`
      select l.id, p.handle, l.status, l.open_bids, l.currency, l.price_minor, l.bid_count, l.ends_at, l.order_id, o.number as order_number,
        coalesce((select t.title from commerce.product_translations t where t.product_id = p.id order by (t.locale = ${locale}) desc, t.locale limit 1), p.handle) as title
      from commerce.auction_lots l
      join commerce.products p on p.store_id = l.store_id and p.id = l.product_id
      left join commerce.orders o on o.store_id = l.store_id and o.id = l.order_id
      where l.store_id = ${storeId}::uuid
      order by (l.status = 'open') desc, l.ends_at desc
      limit ${LOTS_SHOWN}
    `,
  );
  if (lots.length === 0) return [];
  const bids = await typedRows(
    bidRow,
    sql`
      select b.id, b.lot_id, c.name, c.email, b.placed_at, case when l.open_bids then b.max_minor end as amount_minor,
        (b.id = l.leader_bid_id) as leading, (b.removed_at is not null) as taken_out
      from commerce.auction_lots l
      cross join lateral (
        select x.* from commerce.auction_bids x where x.store_id = l.store_id and x.lot_id = l.id order by x.placed_at desc limit ${BIDS_SHOWN}
      ) b
      left join commerce.customers c on c.store_id = b.store_id and c.id = b.customer_id
      where l.store_id = ${storeId}::uuid and l.id = any(${`{${lots.map((l) => l.id).join(",")}}`}::uuid[])
      order by b.placed_at desc
    `,
  );
  return lots.map((l) => ({
    id: l.id,
    handle: l.handle,
    title: l.title,
    status: l.status as LotStatus,
    open: l.open_bids,
    currency: l.currency,
    priceMinor: l.price_minor,
    bidCount: l.bid_count,
    endsAt: l.ends_at,
    order: l.order_id && l.order_number ? { id: l.order_id, number: l.order_number } : null,
    bids: bids
      .filter((b) => b.lot_id === l.id)
      .map((b) => ({ id: b.id, name: b.name, email: b.email, at: b.placed_at, amountMinor: b.amount_minor, leading: b.leading, takenOut: b.taken_out })),
  }));
}

/** done: taken out and the lot worked out again; gone: no such bid here, or out already; closed: its lot's bidding has ended. */
export type LotActSaid = "done" | "gone" | "closed";

const said = (value: string | null | undefined): LotActSaid => (value === "done" || value === "closed" ? value : "gone");

/** Takes a bid out of a lot still taking bids (D1062): the lot is worked out again from the bids left. */
export async function takeOutBid(storeId: string, bidId: string): Promise<LotActSaid> {
  const row = await typedRow(z.object({ said: col.textOrNull }), sql`select commerce.take_out_bid(${storeId}::uuid, ${bidId}::uuid) as said`);
  const answer = said(row?.said);
  log("info", "auction.bid_taken_out", { storeId, bidId, said: answer });
  return answer;
}

/** Cancels a lot still taking bids (D1062): nobody wins it, and while its showroom still sells the work, the next bid starts again. */
export async function cancelLot(storeId: string, lotId: string): Promise<LotActSaid> {
  const row = await typedRow(z.object({ said: col.textOrNull }), sql`select commerce.cancel_lot(${storeId}::uuid, ${lotId}::uuid) as said`);
  const answer = said(row?.said);
  log("info", "auction.lot_cancelled", { storeId, lotId, said: answer });
  return answer;
}
