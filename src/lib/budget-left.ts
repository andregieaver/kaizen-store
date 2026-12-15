/**
 * What is left of the budget (D1011): for a period, each category's budget against what was spent, and inside it each budget item's, an
 * expense counting on the item whose name who was paid carries (whole words, letter case ignored; the longest name when two do), the rest
 * of the category's spending as *Other*. And the budget month by month: each category's need in each month and the year, with the totals.
 * Pure, in integer minor units; spending is what was spent, never the forecast.
 */
import {
  budgetFor,
  EXPENSE_CATEGORIES,
  itemMonths,
  NOT_EXPENSE,
  periodEnd,
  periodStart,
  sumOf,
  zeroMonths,
  type BudgetItem,
  type Expense,
  type ExpenseBudget,
  type ExpenseCategory,
  type Months,
  type Period,
} from "./expenses";

/** Letters and digits only, lower case, one space between words, a space at each end: whole words are found with `includes()`. */
export const wordsOf = (text: string): string =>
  ` ${text
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()} `;

/** The item an expense counts on: one of its category whose name's words who was paid carries, the longest name first. */
export function itemOfExpense(expense: Pick<Expense, "category" | "payee">, items: readonly Pick<BudgetItem, "id" | "category" | "name">[]): string | null {
  const payee = wordsOf(expense.payee);
  let best: { id: string; length: number } | null = null;
  for (const item of items) {
    if (item.category !== expense.category) continue;
    const name = wordsOf(item.name);
    if (name.trim() === "" || !payee.includes(name)) continue;
    if (!best || name.length > best.length) best = { id: item.id, length: name.length };
  }
  return best?.id ?? null;
}

export type LeftLine = { budgetMinor: number; spentMinor: number; leftMinor: number };
export type ItemLeft = LeftLine & { id: string; name: string };
export type CategoryLeft = LeftLine & { category: ExpenseCategory; items: ItemLeft[]; otherSpentMinor: number };

const line = (budgetMinor: number, spentMinor: number): LeftLine => ({ budgetMinor, spentMinor, leftMinor: budgetMinor - spentMinor });

/** An item's budget for a period: its month's part, or its year. */
export const itemBudgetFor = (item: Pick<BudgetItem, "amountMinor" | "every" | "paidMonth">, period: Period): number =>
  period.month === null ? sumOf(itemMonths(item)) : itemMonths(item)[period.month - 1];

/**
 * Each budgeted category's budget, spending and what is left in the period, in the order of the categories, with its items (in the order
 * given) and what it spent outside them; then the total. Spending of a category without a budget is not in it (the overview has it).
 */
export function budgetLeft(
  expenses: readonly Expense[],
  budgets: readonly ExpenseBudget[],
  items: readonly BudgetItem[],
  period: Period,
): { categories: CategoryLeft[]; total: LeftLine } {
  const from = periodStart(period);
  const to = periodEnd(period);
  const spent = expenses.filter((e) => e.category !== NOT_EXPENSE && e.day >= from && e.day <= to);
  const categories: CategoryLeft[] = [];
  for (const category of EXPENSE_CATEGORIES) {
    const budget = budgets.find((b) => b.category === category);
    if (!budget) continue;
    const its = items.filter((i) => i.category === category);
    const mine = spent.filter((e) => e.category === category);
    const byItem = new Map<string, number>();
    let otherSpentMinor = 0;
    for (const e of mine) {
      const id = itemOfExpense(e, its);
      if (id === null) otherSpentMinor += e.amountMinor;
      else byItem.set(id, (byItem.get(id) ?? 0) + e.amountMinor);
    }
    categories.push({
      category,
      ...line(budgetFor(budget, period), sumOf(mine.map((e) => e.amountMinor))),
      items: its.map((i) => ({ id: i.id, name: i.name, ...line(itemBudgetFor(i, period), byItem.get(i.id) ?? 0) })),
      otherSpentMinor,
    });
  }
  return { categories, total: line(sumOf(categories.map((c) => c.budgetMinor)), sumOf(categories.map((c) => c.spentMinor))) };
}

/** The budget month by month: each category's twelve months and year, in the order of the categories, and the totals of each month. */
export function budgetByMonth(budgets: readonly ExpenseBudget[]): { rows: { category: ExpenseCategory; months: Months; yearMinor: number }[]; months: Months; yearMinor: number } {
  const rows = EXPENSE_CATEGORIES.flatMap((category) => {
    const budget = budgets.find((b) => b.category === category);
    return budget ? [{ category, months: [...budget.months], yearMinor: sumOf(budget.months) }] : [];
  });
  const months = rows.reduce((sum, r) => sum.map((m, i) => m + r.months[i]), zeroMonths());
  return { rows, months, yearMinor: sumOf(months) };
}
