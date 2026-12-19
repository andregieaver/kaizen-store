import type { Widen } from "./common.en";

/**
 * The words of the store's auctions screen (D1062, `docs/showroom.md` S7.5): each work's lot, what it stands at, who bid, the order it
 * made, and the owner's two acts on a lot still taking bids. `{name}`-style places are filled by `fillWords()`; a count is a
 * `{ one, many }` pair read by `countWords()`, with `{n}` the number.
 */
export const auctionsEn = {
  title: "Auctions",
  orders: "Orders",
  description: "The works your showrooms sell by auction: what each stands at, who bid, and the order the winner gets.",
  none: "No auction yet",
  noneHint: "Switch on Sell by auction in a showroom's Selling settings. Each work gets a lot here with its first bid.",
  status: { open: "Taking bids", settling: "Ending", unpaid: "Waiting for payment", sold: "Sold", lapsed: "Not sold", cancelled: "Cancelled" },
  bidding: { open: "Open bidding", hidden: "Hidden limits" },
  standsAt: "Stands at {price}",
  bids: { one: "{n} bid", many: "{n} bids" },
  ends: "Ends {date}",
  ended: "Ended {date}",
  order: "Order {number}",
  bidder: "Bidder",
  forgotten: "A bidder who was forgotten",
  leading: "Leading",
  takenOut: "Taken out",
  hiddenLimit: "Hidden limits: what each bidder offered stays theirs, as in a sealed bid.",
  takeOut: "Take out",
  takeOutQuestion: "Take out {name}'s bid? The work's highest bid is worked out again from the others. They are emailed that it no longer counts.",
  takenOutSaid: "The bid is taken out and its bidder emailed.",
  startAgain: "Start bidding again",
  startAgainQuestion: "Start bidding on {work} again? Every bid on it is set aside and nobody wins them; the next bid starts at the work's price. Its bidders are emailed to bid again.",
  startedAgain: "Bidding starts again with the next bid. Its bidders are emailed.",
  closed: "Bidding on this work has ended, so it cannot change. Its order is changed as any order is.",
  gone: "That is no longer here. The list is up to date now.",
} as const;

export type AuctionsMessages = Widen<typeof auctionsEn>;
