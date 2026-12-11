import { describe, expect, it } from "vitest";

import { EXPENSES_WORDS } from "./admin-words/expenses";
import { dearerRegulars, expenseHeadsUps } from "./expense-heads-ups";
import type { CategoryLine, Regular } from "./expenses";
import type { RecurringRow } from "./recurring-costs";

const store = { name: "Human Web", slug: "humanweb" };
const money = (minor: number) => `${minor / 100} kr`;
const line = (category: CategoryLine["category"], budget: number | null, spent: number, forecast: number): CategoryLine => ({
  category,
  budgetMinor: budget,
  spentMinor: spent,
  forecastMinor: forecast,
  leftMinor: budget === null ? null : budget - forecast,
});
const regular = (name: string, amountMinor: number, extra: Partial<RecurringRow<Regular>> = {}): RecurringRow<Regular> => ({
  cost: { id: name, name, matchText: name, every: "month", amountMinor, startedOn: "2026-01-01", endedOn: null, category: "software" },
  running: true,
  lastDay: "2026-12-02",
  lastMinor: amountMinor,
  nextDay: "2027-01-02",
  late: false,
  ...extra,
});

describe("Expenses' heads-ups (D954)", () => {
  it("tells a category over its budget (urgent) or heading over it, with the store's name, and opens Expenses", () => {
    const items = expenseHeadsUps({
      store,
      lines: [line("software", 300_000, 350_000, 400_000), line("travel", 200_000, 100_000, 250_000), line("office", 200_000, 50_000, 150_000), line("meals", null, 90_000, 90_000)],
      regulars: [],
      money,
      words: EXPENSES_WORDS.en,
    });
    expect(items).toEqual([
      { text: "Human Web: Software and subscriptions is over its budget this month", href: "/admin/account/expenses/s/humanweb", action: "See Expenses", urgent: true },
      { text: "Human Web: Travel is heading over its budget this month", href: "/admin/account/expenses/s/humanweb", action: "See Expenses" },
    ]);
    const two = expenseHeadsUps({ store, lines: [line("software", 1, 2, 2), line("travel", 1, 2, 2)], regulars: [], money, words: EXPENSES_WORDS.nb });
    expect(two[0].text).toBe("Human Web: 2 kategorier er over budsjettet denne måneden");
  });

  it("tells regular expenses that are late, and one charged over five per cent more than its amount", () => {
    const rows = [regular("Office rent", 1_200_000, { late: true }), regular("Vercel", 21_400, { lastMinor: 25_000 }), regular("Linear", 10_000, { lastMinor: 10_400 })];
    expect(dearerRegulars(rows).map((r) => r.cost.name)).toEqual(["Vercel"]);
    expect(dearerRegulars([regular("Ended", 10_000, { lastMinor: 20_000, running: false })])).toEqual([]);
    const items = expenseHeadsUps({ store, lines: [], regulars: rows, money, words: EXPENSES_WORDS.en });
    expect(items.map((i) => [i.text, i.href])).toEqual([
      ["Human Web: Office rent has not been charged when it usually is", "/admin/account/expenses/s/humanweb/regular"],
      ["Human Web: Vercel was last charged 250 kr, not 214 kr", "/admin/account/expenses/s/humanweb/regular"],
    ]);
  });

  it("says nothing when all is well", () => {
    expect(expenseHeadsUps({ store, lines: [line("office", 200_000, 50_000, 150_000)], regulars: [regular("Linear", 10_000)], money, words: EXPENSES_WORDS.en })).toEqual([]);
  });
});
