import { describe, expect, it } from "vitest";

import {
  budgetFromHistory,
  EXPENSE_CATEGORIES,
  forecastOf,
  isExpenseCategory,
  isExpenseSort,
  itemMonths,
  itemsMonths,
  lineWords,
  NOT_EXPENSE,
  overviewOf,
  payeeOf,
  regularMonths,
  roundUp,
  ruleOf,
  ruleWordsOf,
  sameAsOf,
  sortGroups,
  sortPayments,
  spreadYear,
  standingOf,
  sumOf,
  usualVatOf,
  type BankOut,
  type BillDue,
  type Expense,
  type ExpenseRule,
  type OwnExpense,
  type Regular,
} from "./expenses";
import { PURCHASE_KINDS } from "./purchases";

let n = 0;
const out = (day: string, kroner: number, text: string, counterparty: string | null = null, currency = "NOK"): BankOut => ({
  id: `l${++n}`,
  day,
  amountMinor: -Math.round(kroner * 100),
  currency,
  text,
  counterparty,
  reference: null,
});
const rule = (matchText: string, category: ExpenseRule["category"], by: ExpenseRule["by"] = "owner"): ExpenseRule => ({ id: `r-${matchText}`, matchText, category, by });
const own = (day: string, kroner: number, category: OwnExpense["category"], bankLineId: string | null = null): OwnExpense => ({
  id: `o${++n}`,
  day,
  amountMinor: Math.round(kroner * 100),
  currency: "NOK",
  category,
  payee: "Shop",
  note: null,
  bankLineId,
});
const fiber: Regular = { id: "g1", name: "Fibre", matchText: "Viken Fiber", every: "month", amountMinor: 133_900, startedOn: "2025-01-01", endedOn: null, category: "phone" };
const insurance: Regular = { id: "g2", name: "Insurance", matchText: "Gjensidige", every: "year", amountMinor: 1_200_000, startedOn: "2024-03-15", endedOn: null, category: "insurance" };
const expense = (day: string, kroner: number, category: Expense["category"], regularId: string | null = null): Expense => ({
  id: `e${++n}`,
  day,
  amountMinor: Math.round(kroner * 100),
  category,
  payee: "x",
  note: null,
  bankLineId: null,
  by: "own",
  regularId,
});

describe("the categories", () => {
  it("hold every purchase kind the books know, so a regular expense of one can be posted, and a few a purchase never is", () => {
    for (const kind of Object.keys(PURCHASE_KINDS)) expect(isExpenseCategory(kind)).toBe(true);
    expect(usualVatOf("travel")).toBe(12);
    expect(usualVatOf("taxes")).toBe(0);
    expect(new Set(EXPENSE_CATEGORIES).size).toBe(EXPENSE_CATEGORIES.length);
  });

  it("know a payment that is no expense, which is no category", () => {
    expect(isExpenseCategory(NOT_EXPENSE)).toBe(false);
    expect(isExpenseSort(NOT_EXPENSE)).toBe(true);
    expect(isExpenseSort("rent")).toBe(true);
    expect(isExpenseSort("Rent")).toBe(false);
    expect(isExpenseSort("__proto__")).toBe(false);
  });
});

describe("a bank line's words and payee", () => {
  it("are its words without dates, KIDs or card numbers", () => {
    expect(lineWords({ text: "Giro 6219 Viken Fiber AS Efaktura", counterparty: null })).toBe("giro viken fiber as efaktura");
    expect(lineWords({ text: "*1234 03.11 NOK 59.00 SPOTIFY", counterparty: "Spotify AB" })).toBe("spotify ab nok spotify");
  });

  it("name who was paid: the party the bank named, else the words without the bank's own", () => {
    expect(payeeOf({ text: "Giro 6219 Viken Fiber AS Efaktura", counterparty: null })).toBe("Viken Fiber AS");
    expect(payeeOf({ text: "Overføring Innland 0107 Kari Nordmann Nettgiro", counterparty: null })).toBe("Kari Nordmann");
    expect(payeeOf({ text: "anything", counterparty: "Telenor Norge AS" })).toBe("Telenor Norge AS");
    // One short word left says less than the line's own words.
    expect(payeeOf({ text: "Kontoregulering 9802 Mobil Overføring", counterparty: null })).toBe("Kontoregulering Mobil Overføring");
    expect(payeeOf({ text: "12345", counterparty: null })).toBe("12345");
    // What is left after the bank's first word starts with a capital.
    expect(payeeOf({ text: "Overføring fra sparekonto 3013", counterparty: null })).toBe("Fra sparekonto");
    expect(payeeOf({ text: "x".repeat(200), counterparty: null })).toHaveLength(80);
  });
});

describe("the owner's rules", () => {
  it("sort a line carrying a rule's words as whole words, the rule with the most words winning", () => {
    const rules = [rule("Fiber", "office"), rule("Viken Fiber", "phone"), rule("vik", "rent")];
    expect(ruleOf({ text: "Giro 6219 Viken Fiber AS Efaktura", counterparty: null }, rules)?.category).toBe("phone");
    expect(ruleOf({ text: "Vikings", counterparty: null }, rules)).toBeNull();
  });

  it("leave a line to the owner while the rule is only the AI's suggestion", () => {
    expect(ruleOf({ text: "Viken Fiber", counterparty: null }, [rule("Viken Fiber", "phone", "ai")])).toBeNull();
  });

  it("keep whole words, at most 60 characters, and need three letters", () => {
    expect(ruleWordsOf("giro viken fiber as efaktura")).toBe("giro viken fiber as efaktura");
    expect(ruleWordsOf("ab")).toBeNull();
    const long = ruleWordsOf(Array.from({ length: 20 }, (_, i) => `word${"x".repeat(i % 3)}`).join(" "))!;
    expect(long.length).toBeLessThanOrEqual(60);
    expect(long.endsWith(" ")).toBe(false);
  });
});

describe("sorting the payments", () => {
  it("counts the owner's own, then the lines by rule, then by regular expense, and leaves the rest to sort", () => {
    const fibreLine = out("2026-11-03", 1339, "Giro 6219 Viken Fiber AS Efaktura");
    const sortedByHand = out("2026-11-04", 500, "Giro 1 Viken Fiber AS Efaktura");
    const transfer = out("2026-11-05", 2000, "Kontoregulering 9802 Overføring Mellom Egne Konti");
    const unknown = out("2026-11-06", 89, "Varekjøp Rema 1000 Tønsberg");
    const moneyIn = { ...out("2026-11-07", 100, "Innbetaling"), amountMinor: 10_000 };
    const euro = out("2026-11-08", 10, "Hetzner", null, "EUR");
    const { expenses, unsorted } = sortPayments(
      {
        lines: [fibreLine, sortedByHand, transfer, unknown, moneyIn, euro],
        own: [own("2026-11-04", 500, "office", sortedByHand.id), own("2026-11-01", 250, "meals")],
        rules: [rule("Overføring Mellom Egne Konti", NOT_EXPENSE)],
        regulars: [fiber],
      },
      "NOK",
    );
    expect(unsorted.map((l) => l.id)).toEqual([unknown.id]);
    const byLine = (id: string) => expenses.find((e) => e.bankLineId === id)!;
    expect(byLine(fibreLine.id)).toMatchObject({ category: "phone", by: "regular", regularId: "g1", amountMinor: 133_900, payee: "Viken Fiber AS" });
    // Sorted one by one, the owner's choice stands over the regular expense, and it is still its charge for the forecast.
    expect(byLine(sortedByHand.id)).toMatchObject({ category: "office", by: "own", regularId: "g1" });
    expect(byLine(transfer.id)).toMatchObject({ category: NOT_EXPENSE, by: "rule" });
    expect(expenses.map((e) => e.day)).toEqual(["2026-11-05", "2026-11-04", "2026-11-03", "2026-11-01"]);
  });

  it("lets a rule sort a regular expense's charge into another category, and keeps it the regular's charge", () => {
    const line = out("2026-11-03", 1339, "Viken Fiber");
    const { expenses } = sortPayments({ lines: [line], own: [], rules: [rule("Viken Fiber", "office")], regulars: [fiber] }, "NOK");
    expect(expenses[0]).toMatchObject({ category: "office", by: "rule", regularId: "g1" });
  });
});

describe("the lines to sort", () => {
  it("come in groups of the same words, the largest first, with the AI's suggestion for their words", () => {
    const lines = [
      out("2026-10-01", 1000, "Kontoregulering 1111 Mobil Overføring"),
      out("2026-11-01", 3000, "Kontoregulering 2222 Mobil Overføring"),
      out("2026-11-02", 3500, "Varekjøp Clas Ohlson"),
    ];
    const groups = sortGroups(lines, [rule("kontoregulering mobil overføring", "other", "ai")], []);
    expect(groups.map((g) => [g.words, g.lines.length, g.totalMinor, g.guess])).toEqual([
      ["kontoregulering mobil overføring", 2, 400_000, "other"],
      ["varekjøp clas ohlson", 1, 350_000, null],
    ]);
    expect(groups[0].lines[0].day).toBe("2026-11-01");
    expect(groups[1].payee).toBe("Clas Ohlson");
  });

  it("say which expense added by hand a single line may be: the same amount, within five days, the nearest", () => {
    const line = out("2026-11-10", 249, "Varekjøp Clas Ohlson");
    const near = own("2026-11-08", 249, "office");
    const nearer = own("2026-11-11", 249, "office");
    expect(sameAsOf(line, [own("2026-11-01", 249, "office"), near, nearer, own("2026-11-10", 250, "office")])).toEqual(nearer);
    expect(sameAsOf(line, [{ ...nearer, bankLineId: "taken" }])).toBeNull();
    expect(sortGroups([line], [], [near])[0].sameAs).toEqual(near);
  });
});

describe("months and budgets", () => {
  it("make a category's budget of its items (D956): monthly every month, a year's in its month or spread", () => {
    expect(itemMonths({ amountMinor: 42_900, every: "month", paidMonth: null })).toEqual(Array(12).fill(42_900));
    expect(itemMonths({ amountMinor: 1_200_000, every: "year", paidMonth: 3 })).toEqual([0, 0, 1_200_000, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(itemMonths({ amountMinor: 1_200_000, every: "year", paidMonth: null })).toEqual(spreadYear(1_200_000));
    // A month that is none of the twelve spreads the amount rather than losing it.
    expect(sumOf(itemMonths({ amountMinor: 1_200_000, every: "year", paidMonth: 13 }))).toBe(1_200_000);
    const sum = itemsMonths([
      { amountMinor: 42_900, every: "month", paidMonth: null },
      { amountMinor: 15_000, every: "month", paidMonth: null },
      { amountMinor: 600_000, every: "year", paidMonth: 12 },
    ]);
    expect(sum[0]).toBe(57_900);
    expect(sum[11]).toBe(657_900);
    expect(sumOf(sum)).toBe(57_900 * 12 + 600_000);
    expect(itemsMonths([])).toEqual(Array(12).fill(0));
  });

  it("spread a year over its months with the rest in December, and round a made budget up to ten units", () => {
    expect(spreadYear(1_000_001)).toEqual([...Array(11).fill(83_333), 83_338]);
    expect(sumOf(spreadYear(1_000_001))).toBe(1_000_001);
    expect([roundUp(0), roundUp(1), roundUp(123_450), roundUp(124_000)]).toEqual([0, 1000, 124_000, 124_000]);
  });

  it("charge a regular expense every month it runs, or a yearly one in the month it falls due", () => {
    expect(regularMonths({ ...fiber, startedOn: "2026-04-10", endedOn: "2026-09-01" }, 2026, null)).toEqual([0, 0, 0, 133_900, 133_900, 133_900, 133_900, 133_900, 133_900, 0, 0, 0]);
    expect(regularMonths(insurance, 2026, null)[2]).toBe(1_200_000);
    expect(regularMonths(insurance, 2026, "2025-06-02")).toEqual([0, 0, 0, 0, 0, 1_200_000, 0, 0, 0, 0, 0, 0]);
  });

  it("are made from the year behind: the regular expenses when due and a month's usual of the rest, over the months there are lines for", () => {
    const history = [
      // Six months of lines: 6 000 of meals is 1 000 a month.
      expense("2026-06-03", 2000, "meals"),
      expense("2026-09-14", 4000, "meals"),
      expense("2026-11-20", 1339, "phone", "g1"),
      expense("2026-10-20", 1339, "phone", "g1"),
      expense("2026-11-30", 5000, NOT_EXPENSE),
      // This month is not the year behind.
      expense("2026-12-02", 9000, "meals"),
    ];
    const budgets = budgetFromHistory(history, [fiber, insurance], new Map([["g2", "2026-03-15"]]), 2027, "2026-12-10");
    expect(budgets.find((b) => b.category === "meals")!.months).toEqual(Array(12).fill(100_000));
    expect(budgets.find((b) => b.category === "phone")!.months).toEqual(Array(12).fill(134_000));
    expect(budgets.find((b) => b.category === "insurance")!.months).toEqual([0, 0, 1_200_000, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(budgets.map((b) => b.category)).toEqual(["phone", "meals", "insurance"]);
  });
});

describe("the forecast", () => {
  const today = "2026-12-10";
  const next = new Map<string, string | null>([
    ["g1", "2026-12-20"],
    ["g2", "2027-03-15"],
  ]);

  it("adds to what was spent the regular expenses still to come and the usual spending for the days left", () => {
    const spent = [expense("2026-12-02", 1000, "meals"), expense("2026-11-20", 1339, "phone", "g1"), expense("2026-12-01", 99, NOT_EXPENSE)];
    // 3 000 of usual spending over the last ninety days is a hundred a day... over at least thirty days.
    const usual = [expense("2026-11-15", 2000, "meals"), ...spent];
    const f = forecastOf(usual, [fiber, insurance], next, { year: 2026, month: 12 }, today);
    expect(f.spentMinor).toBe(100_000);
    expect(f.regularDueMinor).toBe(133_900);
    // 3 000 over 30 days (the first expense is 26 days back, at least thirty are counted), 21 days left.
    expect(f.usualMinor).toBe(Math.round((300_000 / 30) * 21));
    expect(f.totalMinor).toBe(f.spentMinor + f.regularDueMinor + f.usualMinor);
    expect(forecastOf(usual, [fiber], next, { year: 2026, month: 12 }, today, "phone")).toMatchObject({ spentMinor: 0, regularDueMinor: 133_900, usualMinor: 0 });
  });

  it("counts every charge left in the year, and a late one once", () => {
    const year = forecastOf([], [fiber, insurance], new Map([["g1", "2026-11-20"], ["g2", "2027-03-15"]]), { year: 2026, month: null }, today);
    expect(year.regularDueMinor).toBe(133_900);
    const nextYear = forecastOf([], [fiber, insurance], next, { year: 2027, month: null }, today);
    expect(nextYear.regularDueMinor).toBe(12 * 133_900 + 1_200_000);
  });

  it("of a period that is over is what it spent", () => {
    expect(forecastOf([expense("2026-11-02", 10, "meals")], [fiber], next, { year: 2026, month: 11 }, today)).toEqual({
      spentMinor: 1000,
      regularDueMinor: 0,
      billsDueMinor: 0,
      usualMinor: 0,
      totalMinor: 1000,
    });
  });
});

describe("suppliers' bills in the forecast (D954)", () => {
  const today = "2026-12-10";
  const december = { year: 2026, month: 12 };
  const next = new Map<string, string | null>([["g1", "2026-12-20"]]);
  const bill = (dueOn: string, kroner: number, category: BillDue["category"] = "accounting", issuedOn = "2026-11-25"): BillDue => ({
    id: `b${++n}`,
    issuedOn,
    dueOn,
    amountMinor: Math.round(kroner * 100),
    category,
  });

  it("counts a bill that falls due in the period, one overdue from today, and none due after it", () => {
    const f = forecastOf([], [], next, december, today, null, [bill("2026-12-15", 7500), bill("2026-11-30", 2000), bill("2027-01-05", 9000)]);
    expect(f.billsDueMinor).toBe(950_000);
    expect(f.totalMinor).toBe(950_000);
    expect(forecastOf([], [], next, december, today, "accounting", [bill("2026-12-15", 7500, "office")]).billsDueMinor).toBe(0);
    // A month to come does not take an overdue bill: it is counted today.
    expect(forecastOf([], [], next, { year: 2027, month: 1 }, today, null, [bill("2026-11-30", 2000), bill("2027-01-05", 9000)]).billsDueMinor).toBe(900_000);
  });

  it("leaves out a bill that is a regular expense's charge, and one the bank shows paid", () => {
    // Fibre's 1 339 on the 20th: a bill of 1 339 due the 18th is that charge.
    expect(forecastOf([], [fiber], next, december, today, null, [bill("2026-12-18", 1339, "phone")]).billsDueMinor).toBe(0);
    // Twice the amount, or another category, is a bill of its own.
    expect(forecastOf([], [fiber], next, december, today, null, [bill("2026-12-18", 2678, "phone"), bill("2026-12-18", 1339, "office")]).billsDueMinor).toBe(401_700);
    // A payment from the bank of exactly the bill's amount since it was issued: paid, the books not told yet.
    const paid = { ...expense("2026-12-01", 7500, "accounting"), bankLineId: "l-paid", by: "rule" as const };
    expect(forecastOf([paid], [], next, december, today, null, [bill("2026-12-15", 7500)]).billsDueMinor).toBe(0);
    expect(forecastOf([paid], [], next, december, today, null, [bill("2026-12-15", 7500, "accounting", "2026-12-05")]).billsDueMinor).toBe(750_000);
  });

  it("keeps payments that paid a bill out of the usual spending", () => {
    const usual = [expense("2026-11-15", 3000, "meals"), { ...expense("2026-11-20", 6000, "accounting"), paidBill: true }];
    const f = forecastOf(usual, [], next, december, today);
    expect(f.usualMinor).toBe(Math.round((300_000 / 30) * 21));
  });

  it("marks a bank line that paid a bill, and an own expense sorted from one", () => {
    const line = { ...out("2026-12-01", 7500, "Regnskapsbyrå AS"), paidBill: true };
    const { expenses } = sortPayments({ lines: [line], own: [], rules: [{ id: "r", matchText: "Regnskapsbyrå", category: "accounting", by: "owner" }], regulars: [] }, "NOK");
    expect(expenses[0]).toMatchObject({ category: "accounting", paidBill: true });
    const own: OwnExpense = { id: "o", day: "2026-12-01", amountMinor: 750_000, currency: "NOK", category: "accounting", payee: "x", note: null, bankLineId: line.id };
    expect(sortPayments({ lines: [line], own: [own], rules: [], regulars: [] }, "NOK").expenses[0]).toMatchObject({ by: "own", paidBill: true });
  });
});

describe("the overview", () => {
  it("puts the categories over budget first, then heading over, then the largest, with the totals", () => {
    const expenses = [expense("2026-12-02", 5000, "meals"), expense("2026-12-03", 100, "office"), expense("2026-12-04", 800, "travel")];
    const budgets = [
      { category: "meals" as const, months: Array(12).fill(400_000) },
      { category: "travel" as const, months: Array(12).fill(100_000) },
    ];
    const { lines, total } = overviewOf(expenses, [], budgets, new Map(), { year: 2026, month: 12 }, "2026-12-10");
    expect(lines.map((l) => [l.category, standingOf(l)])).toEqual([
      ["meals", "over"],
      ["travel", "heading_over"],
      ["office", "on_track"],
    ]);
    expect(lines[2].budgetMinor).toBeNull();
    expect(total.budgetMinor).toBe(500_000);
    expect(total.spentMinor).toBe(590_000);
    const year = overviewOf(expenses, [], budgets, new Map(), { year: 2026, month: null }, "2026-12-10");
    expect(year.total.budgetMinor).toBe(12 * 500_000);
  });
});
