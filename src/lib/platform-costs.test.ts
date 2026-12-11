import { describe, expect, it } from "vitest";

import { spentByMonth, type Expense } from "./expenses";
import { salesAgainstCosts } from "./platform-costs";
import type { SalesMonth } from "./platform-sales";

const sale = (month: string, total: number, credited = 0, currency = "NOK"): SalesMonth => ({ month, currency, byKind: { plan: total, theme: 0, domain: 0, other: 0 }, vat: 0, total, credited });
const spent = (day: string, amountMinor: number, category: Expense["category"] = "software"): Expense => ({
  id: day + amountMinor,
  day,
  amountMinor,
  category,
  payee: "x",
  note: null,
  bankLineId: null,
  by: "own",
  regularId: null,
});

describe("Kaizena Flow's sales against its costs (D954)", () => {
  it("adds up what was spent each month of the year, never Not an expense or another year", () => {
    const months = spentByMonth([spent("2026-01-05", 1000), spent("2026-01-20", 500), spent("2026-03-01", 200), spent("2026-03-02", 9999, "not_expense"), spent("2025-12-31", 7000)], 2026);
    expect(months).toEqual([1500, 0, 200, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it("sets each month so far of the sales in the books' currency, less credit notes, against the costs, with the year's totals", () => {
    const sales = [sale("2026-01", 100_000, 10_000), sale("2026-02", 50_000), sale("2026-02", 9_000, 0, "EUR"), sale("2026-04", 70_000)];
    const costs = [40_000, 60_000, 5_000, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const { months, total } = salesAgainstCosts(sales, costs, "NOK", 2026, "2026-03-15");
    expect(months).toEqual([
      { month: "2026-01", soldMinor: 90_000, spentMinor: 40_000, leftMinor: 50_000 },
      { month: "2026-02", soldMinor: 50_000, spentMinor: 60_000, leftMinor: -10_000 },
      { month: "2026-03", soldMinor: 0, spentMinor: 5_000, leftMinor: -5_000 },
    ]);
    expect(total).toEqual({ soldMinor: 140_000, spentMinor: 105_000, leftMinor: 35_000 });
    expect(salesAgainstCosts(sales, costs, "NOK", 2025, "2026-03-15").months).toHaveLength(12);
    expect(salesAgainstCosts(sales, costs, "NOK", 2027, "2026-03-15").months).toEqual([]);
  });
});
