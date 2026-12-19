/**
 * Bidding in a store that sells a showroom by auction (D1055, D1059, `docs/showroom.md` step S7): the page under My account where a
 * bidder keeps the card and the address a won work is charged and sent to. Not in `t()`: only a page about bidding loads them
 * (`auctionText()`). Written by hand in nb, sv, da and en; another language's come from its AI translation, key by key (`ui:auction.*`).
 */
export const enAuction = {
  title: "Bidding",
  accountCard: "Your card and address for the store's auctions.",
  intro: "To bid in this store's auctions you keep a delivery address and a card here. When a bid of yours wins, the card is charged and the work is sent to this address.",
  ready: "You are ready to bid.",
  setUp: "Your address and card",
  consent: "I agree that this card is charged the price of a work I win, plus delivery, when its auction ends.",
  submit: "Continue to save my card",
  cardHeading: "Your card",
  cardOld: "The store has changed how it takes payment. Save your card again to bid.",
  cardSaved: "Your card is saved. You can bid now.",
  change: "Change my card",
  remove: "Remove my card",
  removeAsk: "Remove your card? You cannot bid until you save one again.",
  removed: "Your card is removed.",
  removeBidding: "Your card stays while a bid of yours stands. You can remove it when the auction is settled.",
  removeTryAgain: "The card could not be removed just now. Try again in a moment.",
  addressHeading: "Where a work you win is sent",
};

export type AuctionMessages = typeof enAuction;
