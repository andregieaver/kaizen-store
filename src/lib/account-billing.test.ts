import { describe, expect, it } from "vitest";

import { endedExtensions, itemChanges, itemProblems } from "./account-billing";

/** An account's one subscription (D748 E4 part two): what it may hold, its item changes, and what ends. */

const plan = { id: "plan-eur-m", currency: "EUR", interval: "month" as const };
const work = { id: "work-eur-m", currency: "EUR", interval: "month" as const, extensionId: "work" as const };
const deals = { id: "deals-eur-m", currency: "EUR", interval: "month" as const, extensionId: "deals" as const };

describe("itemProblems", () => {
  it("takes a plan, an extension alone, or both in one currency and interval", () => {
    expect(itemProblems(plan, [work, deals], [])).toEqual([]);
    expect(itemProblems(null, [work], [])).toEqual([]);
  });

  it("refuses nothing chosen, mixed currencies or intervals, an extension twice, and one the plan includes", () => {
    expect(itemProblems(null, [], [])).toEqual(["Choose a plan or an extension."]);
    expect(itemProblems(plan, [{ ...work, currency: "NOK" }], [])).toEqual(["Everything on the account's plan is billed in one currency."]);
    expect(itemProblems(plan, [{ ...work, interval: "year" }], [])).toEqual(["Everything on the account's plan is billed monthly or yearly, not both."]);
    expect(itemProblems(null, [work, work], [])).toEqual(["Income is chosen twice."]);
    expect(itemProblems(plan, [work], ["work"])).toEqual(["Income is in the plan already."]);
    // Without the plan, the plan's grants do not count.
    expect(itemProblems(null, [work], ["work"])).toEqual([]);
  });

  it("takes a bundle, and refuses one holding an extension bought on its own too, or one the plan includes (E6)", () => {
    const customers = { id: "customers-eur-m", currency: "EUR", interval: "month" as const, bundleId: "customers", members: ["support_desk", "email_automation", "deals"] as const };
    expect(itemProblems(plan, [work], [], [customers])).toEqual([]);
    expect(itemProblems(plan, [deals], [], [customers])).toEqual(["Deals and contracts is chosen twice."]);
    expect(itemProblems(plan, [], ["support_desk"], [customers])).toEqual(["A bundle holds AI support desk, which is in the plan already."]);
    expect(itemProblems(plan, [], [], [{ ...customers, currency: "NOK" }])).toEqual(["Everything on the account's plan is billed in one currency."]);
  });
});

describe("itemChanges", () => {
  it("keeps what is wanted, adds what is new and deletes the rest", () => {
    const running = [
      { id: "si_plan", price: "price_basic" },
      { id: "si_work", price: "price_work" },
    ];
    expect(itemChanges(running, ["price_grow", "price_work", "price_deals"])).toEqual([
      { id: "si_plan", deleted: true },
      { price: "price_grow" },
      { price: "price_deals" },
    ]);
    expect(itemChanges(running, ["price_basic", "price_work"])).toEqual([]);
  });

  it("gives an added item the account's VAT, so a Norwegian account pays MVA on a plan it moves to (30 November 2026)", () => {
    const running = [{ id: "si_plan", price: "price_basic" }];
    expect(itemChanges(running, ["price_grow"], ["txr_mva"])).toEqual([
      { id: "si_plan", deleted: true },
      { price: "price_grow", tax_rates: ["txr_mva"] },
    ]);
    // A kept item keeps its own rates: nothing is sent for it.
    expect(itemChanges(running, ["price_basic"], ["txr_mva"])).toEqual([]);
  });
});

describe("endedExtensions", () => {
  it("ends every bought extension when the subscription stops paying, else those taken off it", () => {
    expect(endedExtensions(["work", "deals"], ["work"], "active")).toEqual(["deals"]);
    expect(endedExtensions(["work", "deals"], ["work", "deals"], "past_due")).toEqual([]);
    expect(endedExtensions(["work", "deals"], ["work", "deals"], "canceled")).toEqual(["work", "deals"]);
    expect(endedExtensions(["work"], ["work"], "unpaid")).toEqual(["work"]);
  });
});
