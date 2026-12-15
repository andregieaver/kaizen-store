import { describe, expect, it } from "vitest";

import { convertPaid, crossRateOf, currenciesUsed, currencyChoices, isPaidCurrency, lastPublicationDay, quickPayees } from "./expense-currency";
import type { OwnExpense } from "./expenses";

const rate = (date: string, currency: string, r: string) => ({ date, currency, rate: r });

describe("the currencies an expense can be paid in (D1009)", () => {
  it("offers the store's first, then those used before, then the common ones, each once", () => {
    const choices = currencyChoices("NOK", ["USD", "NOK", "CHF"]);
    expect(choices.slice(0, 6)).toEqual(["NOK", "USD", "CHF", "EUR", "GBP", "SEK"]);
    expect(new Set(choices).size).toBe(choices.length);
    expect(choices).not.toContain("RUB");
    expect(choices).toContain("USD");
  });

  it("takes the store's own currency and those the ECB publishes", () => {
    expect(isPaidCurrency("USD", "NOK")).toBe(true);
    expect(isPaidCurrency("EUR", "NOK")).toBe(true);
    expect(isPaidCurrency("XYZ", "XYZ")).toBe(true);
    expect(isPaidCurrency("XYZ", "NOK")).toBe(false);
    expect(isPaidCurrency(undefined, "NOK")).toBe(false);
  });
});

describe("the rate of a day", () => {
  const rates = [
    rate("2026-12-11", "USD", "1.05"),
    rate("2026-12-11", "NOK", "11.70"),
    rate("2026-12-14", "USD", "1.06"),
    rate("2026-12-14", "NOK", "11.75"),
    rate("2026-12-15", "USD", "1.07"),
  ];

  it("is the day's, from one ECB day for both currencies", () => {
    expect(crossRateOf(rates, "USD", "NOK", "2026-12-14")).toEqual({ rateOn: "2026-12-14", paidPerEur: "1.06", bookPerEur: "11.75" });
  });

  it("is the last one published before when the day has none: a weekend, or this morning", () => {
    expect(crossRateOf(rates, "USD", "NOK", "2026-12-13")).toMatchObject({ rateOn: "2026-12-11" });
    // The 15th has no NOK rate yet: both come from the 14th.
    expect(crossRateOf(rates, "USD", "NOK", "2026-12-15")).toMatchObject({ rateOn: "2026-12-14", paidPerEur: "1.06" });
  });

  it("needs no rate for the euro, and none from more than a week back", () => {
    expect(crossRateOf(rates, "EUR", "NOK", "2026-12-14")).toEqual({ rateOn: "2026-12-14", paidPerEur: "1", bookPerEur: "11.75" });
    expect(crossRateOf(rates, "USD", "EUR", "2026-12-15")).toEqual({ rateOn: "2026-12-15", paidPerEur: "1.07", bookPerEur: "1" });
    expect(crossRateOf(rates, "USD", "NOK", "2026-12-30")).toBeNull();
    expect(crossRateOf(rates, "USD", "NOK", "2026-12-01")).toBeNull();
  });
});

describe("the day a rate should be of", () => {
  it("is the day, or the last working day before it the ECB publishes", () => {
    expect(lastPublicationDay("2026-12-14")).toBe("2026-12-14");
    expect(lastPublicationDay("2026-12-13")).toBe("2026-12-11");
    // Christmas and Boxing Day: the 24th.
    expect(lastPublicationDay("2026-12-26")).toBe("2026-12-24");
    expect(lastPublicationDay("2027-01-01")).toBe("2026-12-31");
  });
});

describe("converting what was paid", () => {
  it("goes through the euro and rounds once, half up, to the store's minor units", () => {
    // 20.00 USD at 11.75 / 1.06 = 11.0849056604 NOK a dollar: 221.698… NOK.
    expect(convertPaid(2_000, { rateOn: "2026-12-14", paidPerEur: "1.06", bookPerEur: "11.75" }, { paid: 2, book: 2 })).toEqual({ amountMinor: 22_170, rate: "11.0849056604" });
    expect(convertPaid(2_500, { rateOn: "2026-12-14", paidPerEur: "1", bookPerEur: "11.75" }, { paid: 2, book: 2 })).toEqual({ amountMinor: 29_375, rate: "11.75" });
  });

  it("minds currencies without decimals (should the platform count in one)", () => {
    // 1 500 JPY at 11.75 / 163.5 NOK a yen: 107.80 NOK.
    expect(convertPaid(1_500, { rateOn: "2026-12-14", paidPerEur: "163.5", bookPerEur: "11.75" }, { paid: 0, book: 2 }).amountMinor).toBe(10_780);
    // 100.00 NOK in a store that counts in yen: 1 391 JPY.
    expect(convertPaid(10_000, { rateOn: "2026-12-14", paidPerEur: "11.75", bookPerEur: "163.5" }, { paid: 2, book: 0 }).amountMinor).toBe(1_391);
  });

  it("takes only a whole amount above nought", () => {
    expect(() => convertPaid(0, { rateOn: "2026-12-14", paidPerEur: "1", bookPerEur: "11" }, { paid: 2, book: 2 })).toThrow(RangeError);
    expect(() => convertPaid(1.5, { rateOn: "2026-12-14", paidPerEur: "1", bookPerEur: "11" }, { paid: 2, book: 2 })).toThrow(RangeError);
  });
});

describe("same as before", () => {
  const own = (id: string, day: string, payee: string, extra: Partial<OwnExpense> = {}): OwnExpense => ({
    id,
    day,
    amountMinor: 20_000,
    currency: "NOK",
    category: "software",
    payee,
    note: null,
    bankLineId: null,
    ...extra,
  });

  it("is the payees added by hand, most often first, each with last time's category, currency and amount", () => {
    const list = quickPayees([
      own("1", "2026-10-03", "vercel", { paid: { minor: 2_000, currency: "USD", rate: "10.5", rateOn: "2026-10-03" } }),
      own("2", "2026-11-03", "Vercel", { paid: { minor: 2_400, currency: "USD", rate: "10.6", rateOn: "2026-11-03" } }),
      own("3", "2026-12-01", "Supabase", { category: "equipment" }),
      own("4", "2026-12-02", "Bank line", { bankLineId: "line" }),
      own("5", "2026-12-03", "Savings", { category: "not_expense" }),
    ]);
    expect(list.map((q) => q.payee)).toEqual(["Vercel", "Supabase"]);
    expect(list[0]).toMatchObject({ currency: "USD", lastMinor: 2_400, lastDay: "2026-11-03", times: 2 });
    expect(list[1]).toMatchObject({ currency: "NOK", lastMinor: 20_000, times: 1 });
  });

  it("keeps last time's even when an older one comes after it", () => {
    const list = quickPayees([own("2", "2026-11-03", "Vercel", { amountMinor: 30_000 }), own("1", "2026-10-03", "Vercel", { amountMinor: 10_000 })]);
    expect(list[0]).toMatchObject({ lastMinor: 30_000, times: 2 });
  });

  it("offers the currencies used before, newest first", () => {
    expect(
      currenciesUsed([
        own("1", "2026-10-03", "a", { paid: { minor: 1, currency: "GBP", rate: "13", rateOn: "2026-10-03" } }),
        own("2", "2026-12-03", "b", { paid: { minor: 1, currency: "USD", rate: "10", rateOn: "2026-12-03" } }),
        own("3", "2026-11-03", "c"),
      ]),
    ).toEqual(["USD", "NOK", "GBP"]);
  });
});
