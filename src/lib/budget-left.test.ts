import { describe, expect, it } from "vitest";

import { budgetByMonth, budgetLeft, itemOfExpense, wordsOf } from "./budget-left";
import type { BudgetItem, Expense, ExpenseBudget } from "./expenses";

const expense = (day: string, payee: string, amountMinor: number, category: Expense["category"] = "software"): Expense => ({
  id: `${day}-${payee}`,
  day,
  amountMinor,
  category,
  payee,
  note: null,
  bankLineId: null,
  by: "own",
  regularId: null,
});
const item = (id: string, name: string, amountMinor: number, extra: Partial<BudgetItem> = {}): BudgetItem => ({ id, category: "software", name, amountMinor, every: "month", paidMonth: null, ...extra });
const months = (each: number): number[] => Array.from({ length: 12 }, () => each);

describe("which budget item an expense counts on (D1011)", () => {
  const items = [item("v", "Vercel", 90_000), item("g", "Google", 10_000), item("gw", "Google Workspace", 20_000)];

  it("is the item whose name who was paid carries, as whole words in any letter case", () => {
    expect(wordsOf("VERCEL INC.")).toBe(" vercel inc ");
    expect(itemOfExpense({ category: "software", payee: "VERCEL INC." }, items)).toBe("v");
    expect(itemOfExpense({ category: "software", payee: "Vercelli Ltd" }, items)).toBeNull();
  });

  it("is the longest name when two match, and only an item of the expense's own category", () => {
    expect(itemOfExpense({ category: "software", payee: "Google Workspace Ireland" }, items)).toBe("gw");
    expect(itemOfExpense({ category: "software", payee: "Google Cloud" }, items)).toBe("g");
    expect(itemOfExpense({ category: "office", payee: "Vercel" }, items)).toBeNull();
  });
});

describe("what is left of the budget", () => {
  const budgets: ExpenseBudget[] = [
    { category: "software", months: months(100_000) },
    { category: "rent", months: months(500_000) },
  ];
  const items = [item("v", "Vercel", 90_000), item("s", "Supabase", 10_000)];
  const expenses = [
    expense("2026-12-02", "Vercel Inc", 95_000),
    expense("2026-12-03", "Supabase", 4_000),
    expense("2026-12-04", "Figma", 7_000),
    expense("2026-11-02", "Vercel Inc", 80_000),
    expense("2026-12-05", "Savings", 1_000_000, "not_expense"),
    expense("2026-12-06", "Taxi", 30_000, "travel"),
  ];

  it("gives each budgeted category and its items their budget, spending and what is left in a month, the rest as Other", () => {
    const { categories, total } = budgetLeft(expenses, budgets, items, { year: 2026, month: 12 });
    expect(categories.map((c) => c.category)).toEqual(["rent", "software"]);
    const software = categories.find((c) => c.category === "software")!;
    expect(software).toMatchObject({ budgetMinor: 100_000, spentMinor: 106_000, leftMinor: -6_000, otherSpentMinor: 7_000 });
    expect(software.items).toEqual([
      { id: "v", name: "Vercel", budgetMinor: 90_000, spentMinor: 95_000, leftMinor: -5_000 },
      { id: "s", name: "Supabase", budgetMinor: 10_000, spentMinor: 4_000, leftMinor: 6_000 },
    ]);
    // Travel has no budget and not_expense is no expense: neither is in the total.
    expect(total).toEqual({ budgetMinor: 600_000, spentMinor: 106_000, leftMinor: 494_000 });
  });

  it("gives the year's: twelve months of budget against the year's spending, a yearly item whole", () => {
    const yearly = [...items, item("f", "Figma", 120_000, { every: "year", paidMonth: 3 })];
    const { categories, total } = budgetLeft(expenses, budgets, yearly, { year: 2026, month: null });
    const software = categories.find((c) => c.category === "software")!;
    expect(software.items.find((i) => i.id === "v")).toMatchObject({ budgetMinor: 1_080_000, spentMinor: 175_000 });
    expect(software.items.find((i) => i.id === "f")).toMatchObject({ budgetMinor: 120_000, spentMinor: 7_000 });
    expect(software.otherSpentMinor).toBe(0);
    expect(total).toEqual({ budgetMinor: 7_200_000, spentMinor: 186_000, leftMinor: 7_014_000 });
  });
});

describe("the budget month by month", () => {
  it("is each category's months and year, and the total of each month and the year", () => {
    const grid = budgetByMonth([
      { category: "software", months: months(100) },
      { category: "rent", months: [...months(0).slice(0, 11), 1_200] },
    ]);
    expect(grid.rows.map((r) => [r.category, r.yearMinor])).toEqual([
      ["rent", 1_200],
      ["software", 1_200],
    ]);
    expect(grid.months[0]).toBe(100);
    expect(grid.months[11]).toBe(1_300);
    expect(grid.yearMinor).toBe(2_400);
  });
});
