import { describe, expect, it } from "vitest";

import { auctionSentence, myBidSentence, myBidStanding, parseBid, type AuctionState } from "./auction";
import { enAuction } from "./messages/en-auction";

const money = (minor: number) => `${minor / 100} kr`;
const moment = (at: string | null) => (at ? `<${at.slice(0, 10)}>` : "");
const state = (over: Partial<AuctionState>): AuctionState => ({ status: "live", currency: "NOK", opensAt: null, endsAt: "2026-12-20T17:00:00.000Z", priceMinor: null, minMinor: null, bids: 0, mine: null, open: false, lotId: null, ...over });
const say = (over: Partial<AuctionState>) => auctionSentence(state(over), enAuction.state, money, moment);

describe("what a work on auction says (D1060)", () => {
  it("says when bidding opens, and until then nothing of a price", () => {
    expect(say({ status: "soon", opensAt: "2026-12-19T09:00:00.000Z" })).toBe("Bidding opens <2026-12-19>");
  });

  it("says bidding is open and where it starts before a first bid, then what it stands at with its bids", () => {
    expect(say({})).toBe("Bidding is open until <2026-12-20>. The first bid is the price shown.");
    expect(say({ priceMinor: 500000, bids: 1 })).toBe("Highest bid 5000 kr (1 bid). Bidding ends <2026-12-20>");
    expect(say({ priceMinor: 520000, bids: 4 })).toBe("Highest bid 5200 kr (4 bids). Bidding ends <2026-12-20>");
  });

  it("says how it ended: being settled, sold, or over with no sale", () => {
    expect(say({ status: "closing", priceMinor: 520000, bids: 4 })).toBe("Bidding has ended. Highest bid 5200 kr");
    expect(say({ status: "closing" })).toBe("Bidding has ended");
    expect(say({ status: "sold", priceMinor: 520000, bids: 4 })).toBe("Sold for 5200 kr");
    expect(say({ status: "over" })).toBe("Bidding has ended");
    expect(say({ status: "over", priceMinor: 520000 })).toBe("Bidding has ended");
  });
});

describe("the amount a bidder wrote", () => {
  it("reads whole amounts and the currency's decimals, with a comma or a point and spaces between thousands", () => {
    expect(parseBid("5200", "NOK")).toBe(520000);
    expect(parseBid("5 200", "NOK")).toBe(520000);
    expect(parseBid("5\u00a0200,50", "NOK")).toBe(520050);
    expect(parseBid("5200.5", "EUR")).toBe(520050);
  });

  it("refuses what is not an amount, rather than guess", () => {
    for (const text of ["", "abc", "-5", "0", "5.200,50", "5200,505", "1e5", "5200 kr"]) expect(parseBid(text, "NOK"), text).toBeNull();
  });
});

describe("a person's own bids on the Bidding page (D1061)", () => {
  it("says where each stands from the lot's status, who leads it and whether the order is paid", () => {
    expect(myBidStanding("open", true, false)).toBe("leading");
    expect(myBidStanding("open", false, false)).toBe("outbid");
    expect(myBidStanding("settling", true, false)).toBe("ending");
    expect(myBidStanding("unpaid", true, false)).toBe("pay");
    expect(myBidStanding("unpaid", true, true)).toBe("won");
    expect(myBidStanding("sold", true, false)).toBe("won");
    expect(myBidStanding("sold", false, false)).toBe("lost");
    expect(myBidStanding("lapsed", true, false)).toBe("ended");
    expect(myBidStanding("cancelled", false, false)).toBe("ended");
  });

  it("says the price and the date in the person's words", () => {
    expect(myBidSentence({ standing: "pay", priceMinor: 520_00, at: "2026-12-22T17:00:00.000Z" }, enAuction.mine, money, moment)).toBe("You won at 520 kr. Pay with the link in your email by <2026-12-22>.");
    expect(myBidSentence({ standing: "lost", priceMinor: 520_00, at: null }, enAuction.mine, money, moment)).toBe("Bidding has ended. Another bidder won.");
  });
});
