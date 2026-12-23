import "server-only";

import { auctionSentence, type AuctionState } from "@/lib/auction";
import { auctionText } from "@/lib/auction-text";
import { momentWords } from "@/lib/buying-dates";
import type { Market } from "@/lib/markets";
import { formatMoney } from "@/lib/money";

import { auctionStates } from "./auctions";

/**
 * What each work on auction says where a button to buy it would stand (D1060), by product, in a market's language and on the store's
 * clock. A file of its own, loaded with import() by the tiles and the product page only for a work its dates hold with no date to say:
 * every other store loads neither this nor bidding's words (the route-load budget).
 */
type Said = Pick<Market, "locale" | "lang"> & Partial<Pick<Market, "priceStyle">>;

export function saidOf(state: AuctionState, market: Said, timeZone: string): string {
  // An amount is said only of a lot, which names its own currency.
  const currency = state.currency;
  return auctionSentence(
    state,
    auctionText(market.lang).state,
    (minor) => (currency ? formatMoney(minor, currency, market.locale, market.priceStyle) : ""),
    (at) => momentWords(at, market.locale, timeZone),
  );
}

/**
 * What each of `productIds` that is on auction says, as every visitor is told it (nobody's own standing is in it), and whether it takes bids
 * now, on its own page.
 */
export async function auctionSaid(storeId: string, productIds: readonly string[], market: Said, timeZone: string): Promise<Map<string, { text: string; bids: boolean }>> {
  const states = await auctionStates(storeId, productIds, null);
  return new Map([...states].map(([productId, state]) => [productId, { text: saidOf(state, market, timeZone), bids: state.status === "live" }]));
}
