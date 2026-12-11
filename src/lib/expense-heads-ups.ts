import { countWords, fillWords } from "./admin-fill";
import type { ExpensesMessages } from "./admin-messages/expenses.en";
import type { AttentionItem } from "./control-center";
import { expensesBase } from "./expense-paths";
import { standingOf, type CategoryLine, type Regular } from "./expenses";
import type { RecurringRow } from "./recurring-costs";

/**
 * Expenses' heads-ups for the owner's Home (D954): this month's categories over their budget (urgent) or heading over it by the forecast,
 * regular expenses whose charge is late, and those the bank last charged more than the register says, so the owner can change the amount.
 * Each says the store's name first and opens the page to act on. Pure: the server passes a store's month as Expenses' overview reads it.
 */

/** How much dearer than its amount a regular expense's last charge must be to be told (a share of the amount). */
export const DEARER_SHARE = 0.05;

/** Running regular expenses the bank last charged more than their amount by over `DEARER_SHARE`. */
export const dearerRegulars = <C extends Regular>(rows: readonly RecurringRow<C>[]): RecurringRow<C>[] =>
  rows.filter((r) => r.running && r.lastMinor !== null && r.lastMinor > r.cost.amountMinor * (1 + DEARER_SHARE));

export function expenseHeadsUps(input: {
  store: { name: string; slug: string };
  lines: readonly CategoryLine[];
  regulars: readonly RecurringRow<Regular>[];
  money: (minor: number) => string;
  words: ExpensesMessages;
}): AttentionItem[] {
  const { store, money, words } = input;
  const a = words.attention;
  const base = expensesBase(store.slug);
  const items: AttentionItem[] = [];
  const named = (lines: readonly CategoryLine[], forms: { one: string; many: string }) =>
    countWords(lines.length, forms, { store: store.name, category: lines.length === 1 ? words.categories[lines[0].category] : "" });
  const over = input.lines.filter((l) => standingOf(l) === "over");
  const heading = input.lines.filter((l) => standingOf(l) === "heading_over");
  if (over.length > 0) items.push({ text: named(over, a.over), href: base, action: a.seeExpenses, urgent: true });
  if (heading.length > 0) items.push({ text: named(heading, a.headingOver), href: base, action: a.seeExpenses });
  const late = input.regulars.filter((r) => r.late);
  if (late.length > 0) {
    items.push({ text: countWords(late.length, a.late, { store: store.name, name: late.length === 1 ? late[0].cost.name : "" }), href: `${base}/regular`, action: a.seeRegular });
  }
  for (const r of dearerRegulars(input.regulars)) {
    items.push({ text: fillWords(a.dearer, { store: store.name, name: r.cost.name, amount: money(r.lastMinor ?? 0), was: money(r.cost.amountMinor) }), href: `${base}/regular`, action: a.seeRegular });
  }
  return items;
}
