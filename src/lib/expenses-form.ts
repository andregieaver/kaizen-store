import { isExpenseCategory, isExpenseSort, spreadYear, type BudgetItem, type ExpenseCategory, type ExpenseSort, type Months } from "./expenses";
import { isPaidCurrency } from "./expense-currency";
import { isPurchaseVatRate } from "./purchases";
import { plainWords, RECURRING_EVERY, type RecurringEvery } from "./recurring-costs";

/**
 * Expenses' forms as they are sent (D953): an expense added by hand, a category's budget (per month, per year, or each month on its own)
 * and a regular expense. Pure: each says what it is, or which fields are wrong, by the keys of `problems` in the area's words.
 */

type Parse = (text: string, currency: string) => number | null;
type Raw = Record<string, unknown>;

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const isDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

export type ExpenseFormProblem = "day" | "amount" | "category" | "payee" | "note" | "currency";

/**
 * An expense added by hand: a day, an amount above nought, a category (or no expense), who was paid, a note. The amount is in the currency
 * chosen (`currency` of the form, D1009), the store's when none is: `paidIn` says which, and the caller converts one in another currency.
 */
export function expenseInputOf(
  raw: Raw,
  currency: string,
  parse: Parse,
):
  | { ok: true; input: { day: string; amountMinor: number; category: ExpenseSort; payee: string; note: string | null }; paidIn: string }
  | { ok: false; problems: ExpenseFormProblem[] } {
  const problems: ExpenseFormProblem[] = [];
  const day = text(raw.day);
  if (!isDay(day)) problems.push("day");
  const chosen = text(raw.currency).toUpperCase() || currency;
  const paidIn = isPaidCurrency(chosen, currency) ? chosen : null;
  if (paidIn === null) problems.push("currency");
  const amountMinor = parse(text(raw.amount), paidIn ?? currency);
  if (amountMinor === null || amountMinor <= 0) problems.push("amount");
  const category = raw.category;
  if (!isExpenseSort(category)) problems.push("category");
  const payee = text(raw.payee);
  if (payee.length < 1 || payee.length > 80) problems.push("payee");
  const note = text(raw.note);
  if (note.length > 500) problems.push("note");
  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, input: { day, amountMinor: amountMinor!, category: category as ExpenseSort, payee, note: note || null }, paidIn: paidIn! };
}

/** A payment from the bank changed (D956): its category and a note; the amount, day and who was paid stay the bank's. */
export function sortInputOf(raw: Raw): { ok: true; category: ExpenseSort; note: string | null } | { ok: false; problems: ("category" | "note")[] } {
  const problems: ("category" | "note")[] = [];
  const category = raw.category;
  if (!isExpenseSort(category)) problems.push("category");
  const note = text(raw.note);
  if (note.length > 500) problems.push("note");
  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, category: category as ExpenseSort, note: note || null };
}

export type BudgetItemProblem = "category" | "name" | "amount" | "every" | "month";

/**
 * An item of a category's budget as the form sent it (D956): a category, a name, an amount above nought, every month or year, and for a
 * year's the month it is paid (`paidMonth`, 1 to 12; empty spreads it over the year).
 */
export function budgetItemInputOf(
  raw: Raw,
  currency: string,
  parse: Parse,
): { ok: true; input: Omit<BudgetItem, "id"> } | { ok: false; problems: BudgetItemProblem[] } {
  const problems: BudgetItemProblem[] = [];
  const category = raw.category;
  if (!isExpenseCategory(category)) problems.push("category");
  const name = text(raw.name);
  if (name.length < 1 || name.length > 80) problems.push("name");
  const amountMinor = parse(text(raw.amount), currency);
  if (amountMinor === null || amountMinor <= 0) problems.push("amount");
  const every = raw.every === "year" ? "year" : raw.every === "month" || raw.every === undefined ? "month" : null;
  if (every === null) problems.push("every");
  const month = text(raw.paidMonth);
  const paidMonth = every === "year" && month !== "" ? Number(month) : null;
  if (paidMonth !== null && !(Number.isInteger(paidMonth) && paidMonth >= 1 && paidMonth <= 12)) problems.push("month");
  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, input: { category: category as ExpenseCategory, name, amountMinor: amountMinor!, every: every!, paidMonth } };
}

/**
 * A category's budget as the form sent it: `each` set means twelve amounts (`month-1` … `month-12`), else one amount `per` a month or a
 * year (a year's spread over its months, `spreadYear()`). Empty is nought; amounts of nought or more.
 */
export function budgetInputOf(raw: Raw, currency: string, parse: Parse): { ok: true; category: ExpenseCategory; months: Months } | { ok: false; problems: ("category" | "months")[] } {
  const category = raw.category;
  if (!isExpenseCategory(category)) return { ok: false, problems: ["category"] };
  const amount = (value: unknown) => {
    const t = text(value);
    if (t === "") return 0;
    const minor = parse(t, currency);
    return minor !== null && minor >= 0 ? minor : null;
  };
  if (raw.each === "on") {
    const months = Array.from({ length: 12 }, (_, i) => amount(raw[`month-${i + 1}`]));
    return months.every((m): m is number => m !== null) ? { ok: true, category, months } : { ok: false, problems: ["months"] };
  }
  const value = amount(raw.amount);
  if (value === null) return { ok: false, problems: ["months"] };
  return { ok: true, category, months: raw.per === "year" ? spreadYear(value) : Array.from({ length: 12 }, () => value) };
}

export type RegularFormProblem = "name" | "words" | "category" | "every" | "amount" | "day";

/**
 * A regular expense as the form sent it: a name, the words its payments carry (three letters or more once plain, at most 60), a
 * category, every month or year, about what it costs (above nought), from when; its VAT for the books (`usual`, a rate or `abroad`),
 * the category's usual when the form has none.
 */
export function regularInputOf(
  raw: Raw,
  currency: string,
  parse: Parse,
):
  | { ok: true; input: { name: string; matchText: string; category: ExpenseCategory; every: RecurringEvery; amountMinor: number; startedOn: string; vat: "usual" | "abroad" | number } }
  | { ok: false; problems: RegularFormProblem[] } {
  const problems: RegularFormProblem[] = [];
  const name = text(raw.name);
  if (name.length < 1 || name.length > 80) problems.push("name");
  const matchText = text(raw.matchText);
  if (plainWords(matchText).length < 3 || matchText.length > 60) problems.push("words");
  const category = raw.category;
  if (!isExpenseCategory(category)) problems.push("category");
  const every = raw.every;
  if (!(RECURRING_EVERY as readonly unknown[]).includes(every)) problems.push("every");
  const amountMinor = parse(text(raw.amount), currency);
  if (amountMinor === null || amountMinor <= 0) problems.push("amount");
  const startedOn = text(raw.startedOn);
  if (!isDay(startedOn)) problems.push("day");
  if (problems.length > 0) return { ok: false, problems };
  const vatRaw = text(raw.vat);
  const vat = vatRaw === "abroad" ? "abroad" : isPurchaseVatRate(vatRaw) && vatRaw !== "" ? Number(vatRaw) : "usual";
  return { ok: true, input: { name, matchText, category: category as ExpenseCategory, every: every as RecurringEvery, amountMinor: amountMinor!, startedOn, vat } };
}
