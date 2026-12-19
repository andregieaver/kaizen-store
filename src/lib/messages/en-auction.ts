/**
 * Bidding in a store that sells a showroom by auction (D1055, D1059, D1060, `docs/showroom.md` step S7): what a work on auction says and its bid form (`{date}` a moment, `{price}` an amount, `{n}` a number), and the page under My account where a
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
  state: {
    soon: "Bidding opens {date}",
    open: "Bidding is open until {date}. The first bid is the price shown.",
    liveOne: "Highest bid {price} ({n} bid). Bidding ends {date}",
    liveMany: "Highest bid {price} ({n} bids). Bidding ends {date}",
    closing: "Bidding has ended. Highest bid {price}",
    closingNone: "Bidding has ended",
    sold: "Sold for {price}",
    over: "Bidding has ended",
  },
  email: {
    outbidSubject: "You have been outbid on {work}",
    outbidHeading: "You have been outbid",
    outbidIntro: "Another bidder has placed a higher bid on {work} at {store}. The work now stands at {price}.",
    outbidEnds: "Bidding ends {date}.",
    bidAgain: "Place a new bid",
  },
  bid: {
    leading: "You have the highest bid.",
    outbid: "You have been outbid.",
    signIn: "Sign in to bid",
    getReady: "Save your address and card to bid",
    elsewhere: "Bids are placed in {currency}.",
    elsewhereLink: "Go to bidding",
    limit: "Your highest bid ({currency})",
    limitHelp: "Write the most you would pay. We bid for you, only as much as it takes to lead, up to this amount. Nobody else sees it.",
    least: "At least {price}",
    binding: "A bid is binding. If you win, your card ({card}) is charged your winning bid plus delivery when bidding ends.",
    place: "Place bid",
    placing: "One moment …",
    said: {
      leading: "You have the highest bid, at {price}.",
      raised: "Your highest bid is raised. The work stands at {price}.",
      outbid: "Another bidder's limit is higher. The work stands at {price}.",
      low: "Bid at least {price}.",
      over: "Bidding has ended.",
      soon: "Bidding has not opened yet.",
      notReady: "Save your address and card first.",
      unavailable: "This work cannot be bid on right now.",
      amount: "Write an amount, such as 5200.",
    },
  },
};

export type AuctionMessages = typeof enAuction;
