import { describe, expect, it } from "vitest";

import { creditSpent, prorationOrder, sameFamily, spreadCredit } from "./plan-changes";

/** Changing a running plan (D921): the rules that need no database. */
describe("a plan's family", () => {
  it("is every plan in none of the categories when the plan is in none", () => {
    expect(sameFamily([], [])).toBe(true);
    expect(sameFamily([], ["running"])).toBe(false);
  });

  it("is the plans sharing one of its own categories", () => {
    expect(sameFamily(["life"], ["life", "extra"])).toBe(true);
    expect(sameFamily(["life"], ["running"])).toBe(false);
    expect(sameFamily(["life"], [])).toBe(false);
  });
});

describe("a plan change's prorated invoice as an order", () => {
  it("shows the new plan's charge as the price and the old plan's unused part as the discount", () => {
    // Plus at 199 kr to Pro at 299 kr half-way through the month: 149.50 for Pro's half, less 99.50 Plus did not use.
    expect(prorationOrder([14950, -9950], 5000)).toEqual({ grossMinor: 14950, discountMinor: 9950, totalMinor: 5000 });
  });

  it("is what was paid when the lines say less (never a negative discount)", () => {
    expect(prorationOrder([4000], 5000)).toEqual({ grossMinor: 5000, discountMinor: 0, totalMinor: 5000 });
  });

  it("charges the whole new period, less the unused month, on a move to yearly", () => {
    expect(prorationOrder([199000, -9950], 189050)).toEqual({ grossMinor: 199000, discountMinor: 9950, totalMinor: 189050 });
  });
});

describe("the credit a renewal spent", () => {
  it("is what the invoice came to less what was due, when the balance held a credit", () => {
    expect(creditSpent({ total: 19900, amount_due: 9950, starting_balance: -9950 })).toBe(9950);
    expect(creditSpent({ total: 19900, amount_due: 0, starting_balance: -30000 })).toBe(19900);
  });

  it("is nothing for an invoice with no credit behind it", () => {
    expect(creditSpent({ total: 19900, amount_due: 19900, starting_balance: 0 })).toBe(0);
    expect(creditSpent({ total: 19900, amount_due: 19900 })).toBe(0);
    // A balance owed (positive) is no credit.
    expect(creditSpent({ total: 19900, amount_due: 25000, starting_balance: 5100 })).toBe(0);
  });
});

describe("a credit spread over lines", () => {
  it("goes by the lines' totals, the last taking what rounding leaves", () => {
    expect(spreadCredit(100, [300, 700])).toEqual([30, 70]);
    expect(spreadCredit(10, [5, 5, 5])).toEqual([3, 3, 4]);
  });

  it("is never more than the lines hold, nor anything without a credit", () => {
    expect(spreadCredit(5000, [1000, 2000])).toEqual([1000, 2000]);
    expect(spreadCredit(0, [1000])).toEqual([0]);
    expect(spreadCredit(100, [])).toEqual([]);
  });
});
