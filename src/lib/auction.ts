import { minorUnitDigits } from "./money";

/**
 * A work a showroom sells by auction (D1055, D1060), as a page says it. Pure.
 *
 * Nothing here decides a bid: the database does (`commerce.place_bid()`), and it tells a page what a work stands at
 * (`commerce.auction_state()`). These are the shapes that answer arrives in and the words it is said with.
 */

export type AuctionStatus = "soon" | "live" | "closing" | "sold" | "over";

/** The database's answer for a work on auction; a work no showroom sells that way has none. */
export type AuctionState = {
  status: AuctionStatus;
  /** Its lot's currency, once a first bid has made one; before that the store's own. */
  currency: string | null;
  /** When bidding opens, said only until it has. An ISO moment. */
  opensAt: string | null;
  endsAt: string | null;
  /** What the lot stands at; null before a first bid, when the work's own price is where it starts. */
  priceMinor: number | null;
  /** The least the next bid must be, while bids are taken on a lot. */
  minMinor: number | null;
  bids: number;
  /** What the asker is to the lot: never said of anyone else. */
  mine: "leading" | "outbid" | null;
  /** Open bidding (D1062): each bid is the amount offered and every bid is listed; false, each bid is a hidden limit. */
  open: boolean;
  /** Its lot, once a first bid has made one. */
  lotId: string | null;
};

/** A bid on a lot with open bidding (D1062), as every visitor sees it: bidders by number in the order they first bid, never by name. */
export type OpenBid = { bidder: number; amountMinor: number; at: string; mine: boolean };

/** The sentences a work on auction is said with: `{date}` a moment, `{price}` an amount, `{n}` a number of bids. */
export type AuctionWords = { soon: string; open: string; liveOne: string; liveMany: string; closing: string; closingNone: string; sold: string; over: string };

/** A sentence with its `{name}` places filled. */
export const fill = (sentence: string, values: Record<string, string>) => sentence.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);

/**
 * What a shopper is told of a work on auction, where a button to buy it would stand: when bidding opens, what it stands at and when it ends,
 * or how it ended. `money` writes an amount of the lot's currency and `moment` a time on the store's clock.
 */
export function auctionSentence(state: AuctionState, words: AuctionWords, money: (minor: number) => string, moment: (at: string | null) => string): string {
  const price = state.priceMinor === null ? "" : money(state.priceMinor);
  switch (state.status) {
    case "soon":
      return fill(words.soon, { date: moment(state.opensAt) });
    case "live":
      if (state.priceMinor === null || state.bids === 0) return fill(words.open, { date: moment(state.endsAt) });
      return fill(state.bids === 1 ? words.liveOne : words.liveMany, { price, n: String(state.bids), date: moment(state.endsAt) });
    case "closing":
      return price ? fill(words.closing, { price }) : words.closingNone;
    case "sold":
      return price ? fill(words.sold, { price }) : words.over;
    default:
      return words.over;
  }
}

/**
 * The amount a bidder wrote, in the currency's smallest unit: digits with at most the currency's decimals after a comma or a point, spaces
 * between thousands allowed. Null for anything else, so a slip of the hand is asked again and never guessed.
 */
export function parseBid(text: string, currency: string): number | null {
  const digits = minorUnitDigits(currency);
  const plain = text.replace(/[\s\u00a0\u202f]/g, "");
  const found = /^(\d{1,12})(?:[.,](\d+))?$/.exec(plain);
  if (!found) return null;
  const decimals = found[2] ?? "";
  if (decimals.length > digits) return null;
  const minor = Number(found[1]) * 10 ** digits + Number(decimals.padEnd(digits, "0") || "0");
  return Number.isSafeInteger(minor) && minor > 0 ? minor : null;
}

/** Where one of a person's bids stands (D1061), from their side: `won` once their order is paid, `pay` while it waits for them. */
export type MyBid = {
  standing: "leading" | "outbid" | "ending" | "pay" | "won" | "lost" | "ended";
  priceMinor: number | null;
  /** When bidding ends while it is open; until when the work is kept for them while they `pay`. An ISO moment. */
  at: string | null;
};

/** The sentences a person's own bids are said with on the Bidding page: `{price}` an amount, `{date}` a moment. */
export type MyBidWords = Record<MyBid["standing"], string>;

/** What the Bidding page says of one of the person's bids, from the lot's status, who leads it and whose order it made. */
export function myBidStanding(status: string, leading: boolean, paid: boolean): MyBid["standing"] {
  if (status === "open") return leading ? "leading" : "outbid";
  if (status === "settling") return "ending";
  if (status === "unpaid" || status === "sold") return !leading ? "lost" : paid || status === "sold" ? "won" : "pay";
  return "ended";
}

/** One of a person's bids as the Bidding page says it. */
export function myBidSentence(bid: MyBid, words: MyBidWords, money: (minor: number) => string, moment: (at: string | null) => string): string {
  return fill(words[bid.standing], { price: bid.priceMinor === null ? "" : money(bid.priceMinor), date: moment(bid.at) });
}
