import { dayNumber, NOT_EXPENSE, payeeOf, periodEnd, periodStart, SAME_PAYMENT_DAYS, type Expense, type Period } from "./expenses";

/**
 * Money left (D954): what came into the bank in a period less what Expenses counts as spent in it, so an owner sees what the month and
 * the year leave. Both sides are the same statements' lines, cash as it moved, VAT included, in the store's currency. Money in that is no
 * income stays out: a transfer from one of the business's own accounts (the payment out it answers was sorted *Not an expense*) by
 * itself, and a loan, a deposit or a refund when the owner marks it *Not income* (`commerce.not_income`). Pure; arithmetic in minor units.
 */

/** A line of the bank's statement paid in (`amountMinor` positive). */
export type BankIn = { id: string; day: string; amountMinor: number; currency: string; text: string; counterparty: string | null };

/** Why a payment in counts or not: income, marked *Not income* by the owner, or money back from the business's own account. */
export type MoneyInWhy = "counted" | "not_income" | "own_transfer";

/** A payment in as the page shows it: who paid, and whether it counts. */
export type MoneyInLine = BankIn & { payee: string; why: MoneyInWhy };

/**
 * The payments in that answer a payment out sorted *Not an expense*: the same amount within a few days, each payment out answered once,
 * the nearest first. Money moved to savings and back, or between two accounts whose statements are both uploaded, is then no income.
 */
export function ownTransfers(lines: readonly BankIn[], expenses: readonly Expense[]): Set<string> {
  const outs = expenses.filter((e) => e.category === NOT_EXPENSE && e.bankLineId !== null);
  const used = new Set<string>();
  const transfers = new Set<string>();
  const ordered = [...lines].sort((a, b) => a.day.localeCompare(b.day) || a.id.localeCompare(b.id));
  for (const line of ordered) {
    const near = outs
      .filter((o) => !used.has(o.id) && o.amountMinor === line.amountMinor && Math.abs(dayNumber(o.day) - dayNumber(line.day)) <= SAME_PAYMENT_DAYS)
      .sort((a, b) => Math.abs(dayNumber(a.day) - dayNumber(line.day)) - Math.abs(dayNumber(b.day) - dayNumber(line.day)) || a.id.localeCompare(b.id));
    if (near[0]) {
      used.add(near[0].id);
      transfers.add(line.id);
    }
  }
  return transfers;
}

/**
 * The period's payments in, newest first, each saying whether it counts, and what those that count came to. Lines in another currency
 * than the store's are left out, as Expenses leaves out payments out in one.
 */
export function moneyIn(
  input: { lines: readonly BankIn[]; expenses: readonly Expense[]; notIncome: ReadonlySet<string> },
  currency: string,
  period: Period,
): { lines: MoneyInLine[]; inMinor: number } {
  const ours = input.lines.filter((l) => l.amountMinor > 0 && l.currency === currency);
  const transfers = ownTransfers(ours, input.expenses);
  const start = periodStart(period);
  const end = periodEnd(period);
  const lines: MoneyInLine[] = ours
    .filter((l) => l.day >= start && l.day <= end)
    .map((l) => ({ ...l, payee: payeeOf(l), why: input.notIncome.has(l.id) ? ("not_income" as const) : transfers.has(l.id) ? ("own_transfer" as const) : ("counted" as const) }))
    .sort((a, b) => b.day.localeCompare(a.day) || b.amountMinor - a.amountMinor || a.id.localeCompare(b.id));
  return { lines, inMinor: lines.reduce((sum, l) => (l.why === "counted" ? sum + l.amountMinor : sum), 0) };
}

/** What the period leaves: money in less money spent (negative when more went out than came in). */
export type MoneyLeft = { inMinor: number; outMinor: number; leftMinor: number };

export const moneyLeftOf = (inMinor: number, outMinor: number): MoneyLeft => ({ inMinor, outMinor, leftMinor: inMinor - outMinor });
