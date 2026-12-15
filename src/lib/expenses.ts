import { isPurchaseKind, PURCHASE_KINDS, type PurchaseKind } from "./purchases";
import { addPeriod, chargeOf, plainWords, type RecurringCost, type RecurringLine } from "./recurring-costs";

/**
 * Expenses beside Income (D953): what the business spends, sorted into a few plain categories, against a budget for each month and the
 * year, with a forecast of how the month and the year will end. Pure: the server reads the bank's lines (money out), the owner's own
 * expenses, rules and regular expenses and the budget; this file says what each payment is, what was spent, what a budget made from the
 * year behind would be and how the rest of the period is likely to go. Arithmetic happens here, never in a model; amounts are what left
 * the bank, VAT included, in minor units of the store's currency. Nothing here posts to the books.
 */

/**
 * The categories, in the order a person picks from: the purchase kinds the books know (D490: a regular expense's category is its `kind`,
 * so the books can post one that is a purchase) and those a purchase never is.
 */
export const EXPENSE_CATEGORIES = [
  "rent",
  "salaries",
  "goods",
  "software",
  "phone",
  "advertising",
  "travel",
  "meals",
  "office",
  "equipment",
  "insurance",
  "accounting",
  "courses",
  "postage",
  "bank_fees",
  "taxes",
  "loans",
  "other",
] as const satisfies readonly (PurchaseKind | string)[];
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

/** A payment that is no expense: money moved between the business's own accounts, savings, a refund passed on. Counted nowhere. */
export const NOT_EXPENSE = "not_expense";
/** What a payment is sorted as: a category, or no expense. */
export type ExpenseSort = ExpenseCategory | typeof NOT_EXPENSE;

export const isExpenseCategory = (value: unknown): value is ExpenseCategory => typeof value === "string" && (EXPENSE_CATEGORIES as readonly string[]).includes(value);
export const isExpenseSort = (value: unknown): value is ExpenseSort => value === NOT_EXPENSE || isExpenseCategory(value);


/** The VAT the books would take for a regular expense of a category: the purchase kind's usual, nought for the rest. */
export const usualVatOf = (category: ExpenseCategory): number => (isPurchaseKind(category) ? PURCHASE_KINDS[category].vat : 0);

/** A line of the bank's statement: money out is negative. `paidBill`: the books matched it to a supplier's bill it paid (D954). */
export type BankOut = RecurringLine & { currency: string; paidBill?: boolean };

/** A regular expense (the register of D503, `commerce.recurring_costs`): its category is its kind. */
export type Regular = Pick<RecurringCost, "id" | "name" | "matchText" | "every" | "amountMinor" | "startedOn" | "endedOn"> & { category: ExpenseCategory };

/** A rule of the owner's: a payment carrying these words is this. One the AI suggested (`by: "ai"`) sorts nothing until it is accepted. */
export type ExpenseRule = { id: string; matchText: string; category: ExpenseSort; by: "owner" | "ai" };

/** An expense of the owner's own (`commerce.expenses`): added by hand, or a bank line they sorted one by one (`bankLineId`). */
export type OwnExpense = {
  id: string;
  day: string;
  amountMinor: number;
  currency: string;
  category: ExpenseSort;
  payee: string;
  note: string | null;
  bankLineId: string | null;
  /** Added by hand in another currency (D1009): what was paid, and the ECB cross rate it was converted at. */
  paid?: Paid | null;
};

/** What an expense added by hand in another currency was paid (D1009): minor units of `currency`, at `rate` store currency a unit, of the ECB day `rateOn`. */
export type Paid = { minor: number; currency: string; rate: string; rateOn: string };

/** How a payment came to be what it is. */
export type SortedBy = "own" | "rule" | "regular";

/** An expense as the pages count it: an own one, or a bank line sorted by a rule or a regular expense. */
export type Expense = {
  /** The own expense's id, or the bank line's where it was sorted by a rule or a regular expense. */
  id: string;
  day: string;
  amountMinor: number;
  category: ExpenseSort;
  payee: string;
  note: string | null;
  bankLineId: string | null;
  by: SortedBy;
  /** The regular expense it is the charge of, where it is one. */
  regularId: string | null;
  /** It paid a supplier's bill the books hold (D954): such a payment is in the forecast as that bill, so not in the usual spending. */
  paidBill?: boolean;
  /** Added by hand in another currency (D1009). */
  paid?: Paid | null;
};

/** Words a bank puts before or after the other party's name, never the name itself. */
const BANK_WORDS = new Set([
  "giro",
  "nettgiro",
  "avtalegiro",
  "efaktura",
  "varekjøp",
  "varekjop",
  "kortkjøp",
  "kortkjop",
  "visa",
  "mastercard",
  "overføring",
  "overforing",
  "innland",
  "utland",
  "kontoregulering",
  "mobilbank",
  "reservert",
  "transaksjon",
  "betaling",
  "dato",
  "kurs",
]);

/** A line's words as payments are known by them: its other party and text, plain, without any word holding a digit (dates, KIDs, card numbers). */
export function lineWords(line: Pick<RecurringLine, "text" | "counterparty">): string {
  return plainWords([line.counterparty, line.text].filter(Boolean).join(" "))
    .split(" ")
    .filter((w) => w.length > 0 && !/\d/.test(w))
    .join(" ");
}

/** Whether a line carries these words, as whole words in a row. */
const carries = (words: string, match: string): boolean => {
  const plain = plainWords(match);
  return plain.length >= 3 && ` ${words} `.includes(` ${plain} `);
};

/**
 * Who was paid, as a person reads it: the other party the bank named, else the line's own words without digits and the bank's words, in
 * their own letters but the first a capital, else its text. At most 80 characters.
 */
export function payeeOf(line: Pick<RecurringLine, "text" | "counterparty">): string {
  const named = line.counterparty?.trim();
  if (named) return named.slice(0, 80);
  const tokens = line.text.split(/\s+/).filter((t) => t.length > 0 && !/\d/.test(t));
  const kept = tokens.filter((t) => !BANK_WORDS.has(plainWords(t)));
  // A single short word left (*Mobil* of *Kontoregulering Mobil Overføring*) says less than the line's own words.
  const name = (kept.length > 1 || (kept[0]?.length ?? 0) >= 6 ? kept : tokens).join(" ").trim();
  // A name left after the bank's first word (*fra sparekonto* of *Overføring fra sparekonto*) starts as a name does.
  return (name ? name.charAt(0).toLocaleUpperCase("nb") + name.slice(1) : line.text.trim() || "?").slice(0, 80);
}

/** Of the rules made by someone whose words a line carries, the one with the most words. */
function bestRule(line: Pick<RecurringLine, "text" | "counterparty">, rules: readonly ExpenseRule[], by: ExpenseRule["by"]): ExpenseRule | null {
  const words = lineWords(line);
  let found: ExpenseRule | null = null;
  for (const rule of rules) {
    if (rule.by !== by || !carries(words, rule.matchText)) continue;
    if (!found || plainWords(rule.matchText).length > plainWords(found.matchText).length) found = rule;
  }
  return found;
}

/** The owner's rule a line falls under: of those whose words it carries, the one with the most words. AI suggestions are not rules yet. */
export const ruleOf = (line: Pick<RecurringLine, "text" | "counterparty">, rules: readonly ExpenseRule[]): ExpenseRule | null => bestRule(line, rules, "owner");

/** The AI's suggestion for a line, when it made one for words the line carries (the owner's rules come first, in `sortPayments()`). */
export const guessOf = (line: Pick<RecurringLine, "text" | "counterparty">, rules: readonly ExpenseRule[]): ExpenseRule | null => bestRule(line, rules, "ai");

/**
 * Every expense of the period as the pages count it: the owner's own (added by hand or sorted one by one), then each bank line paid out
 * that has no own expense, sorted by the owner's rule for its words, else as the charge of a regular expense, else not sorted yet. A bank
 * line sorted one by one keeps that choice over any rule. Lines in another currency than the store's are left out.
 */
export function sortPayments(
  input: { lines: readonly BankOut[]; own: readonly OwnExpense[]; rules: readonly ExpenseRule[]; regulars: readonly Regular[] },
  currency: string,
): { expenses: Expense[]; unsorted: BankOut[] } {
  const taken = new Set(input.own.flatMap((e) => (e.bankLineId ? [e.bankLineId] : [])));
  const expenses: Expense[] = input.own
    .filter((e) => e.currency === currency)
    .map((e) => ({ id: e.id, day: e.day, amountMinor: e.amountMinor, category: e.category, payee: e.payee, note: e.note, bankLineId: e.bankLineId, by: "own", regularId: null, paid: e.paid ?? null }));
  const unsorted: BankOut[] = [];
  for (const line of input.lines) {
    if (line.amountMinor >= 0 || line.currency !== currency || taken.has(line.id)) continue;
    const base = { id: line.id, day: line.day, amountMinor: -line.amountMinor, payee: payeeOf(line), note: null, bankLineId: line.id, paidBill: line.paidBill === true };
    const rule = ruleOf(line, input.rules);
    const regular = chargeOf(line, input.regulars);
    if (rule) expenses.push({ ...base, category: rule.category, by: "rule", regularId: regular?.id ?? null });
    else if (regular) expenses.push({ ...base, category: regular.category, by: "regular", regularId: regular.id });
    else unsorted.push(line);
  }
  // Own expenses that are a regular's charge count as it too, for the forecast's usual spending.
  for (const e of expenses) {
    if (e.by !== "own" || !e.bankLineId) continue;
    const line = input.lines.find((l) => l.id === e.bankLineId);
    if (line) {
      e.regularId = chargeOf(line, input.regulars)?.id ?? null;
      e.paidBill = line.paidBill === true;
    }
  }
  expenses.sort((a, b) => b.day.localeCompare(a.day) || b.amountMinor - a.amountMinor);
  return { expenses, unsorted };
}

/** Bank lines not sorted yet that carry the same words, sorted together: the words, a name, the lines (newest first) and what they came to. */
export type SortGroup = {
  words: string;
  payee: string;
  lines: BankOut[];
  totalMinor: number;
  /** The AI's suggestion for the words, or the own expense added by hand that a single line most likely is. */
  guess: ExpenseSort | null;
  /** The own expense added by hand that the payment is, when the group is one line paying what one of them did, days apart. */
  sameAs: OwnExpense | null;
};

/** Days apart a bank line and an expense added by hand may be and still be the same payment. */
export const SAME_PAYMENT_DAYS = 5;

/** A day (YYYY-MM-DD) as a count of days, for distances between days. */
export const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86_400_000;

/** The expense added by hand a bank line most likely is: the same amount, within a few days, not tied to a bank line yet; the nearest day. */
export function sameAsOf(line: BankOut, own: readonly OwnExpense[]): OwnExpense | null {
  const paid = -line.amountMinor;
  const near = own.filter((e) => e.bankLineId === null && e.currency === line.currency && e.amountMinor === paid && Math.abs(dayNumber(e.day) - dayNumber(line.day)) <= SAME_PAYMENT_DAYS);
  near.sort((a, b) => Math.abs(dayNumber(a.day) - dayNumber(line.day)) - Math.abs(dayNumber(b.day) - dayNumber(line.day)));
  return near[0] ?? null;
}

/**
 * The lines to sort in groups of the same words, so a payment made many times is sorted once: the largest first (by what they came to),
 * each with the AI's suggestion for its words where it made one, and for a single line the expense added by hand that it may be.
 */
export function sortGroups(unsorted: readonly BankOut[], rules: readonly ExpenseRule[], own: readonly OwnExpense[]): SortGroup[] {
  const groups = new Map<string, BankOut[]>();
  for (const line of unsorted) {
    const words = lineWords(line) || line.id;
    groups.set(words, [...(groups.get(words) ?? []), line]);
  }
  return [...groups.entries()]
    .map(([words, lines]) => {
      const sorted = [...lines].sort((a, b) => b.day.localeCompare(a.day));
      const sameAs = sorted.length === 1 ? sameAsOf(sorted[0], own) : null;
      return {
        words,
        payee: payeeOf(sorted[0]),
        lines: sorted,
        totalMinor: sorted.reduce((sum, l) => sum - l.amountMinor, 0),
        guess: guessOf(sorted[0], rules)?.category ?? null,
        sameAs,
      };
    })
    .sort((a, b) => b.totalMinor - a.totalMinor || a.payee.localeCompare(b.payee));
}

/** The words a rule made from a group keeps: whole words, at most 60 characters; null when fewer than three letters are left. */
export function ruleWordsOf(words: string): string | null {
  let kept = "";
  for (const w of words.split(" ")) {
    const next = kept ? `${kept} ${w}` : w;
    if (next.length > 60) break;
    kept = next;
  }
  return plainWords(kept).length >= 3 ? kept : null;
}

const pad = (n: number) => String(n).padStart(2, "0");
const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();
const monthEnd = (year: number, month: number) => `${year}-${pad(month)}-${pad(daysIn(year, month))}`;

/** Twelve amounts of a year, January first. */
export type Months = number[];
export const zeroMonths = (): Months => Array.from({ length: 12 }, () => 0);
export const sumOf = (values: readonly number[]) => values.reduce((s, v) => s + v, 0);

/** A category's budget for a year: twelve amounts, January first. */
export type ExpenseBudget = { category: ExpenseCategory; months: Months };

/** A year's amount spread over its months: equal parts, what is left over in December. */
export function spreadYear(totalMinor: number): Months {
  const each = Math.floor(totalMinor / 12);
  const months = Array.from({ length: 12 }, () => each);
  months[11] += totalMinor - each * 12;
  return months;
}

/**
 * A named part of a category's budget (D956): an amount every month, or a year's, paid in one month (`paidMonth`, 1 to 12) or spread over
 * the twelve. A category with items has their sum as its budget (`itemsMonths()`).
 */
export type BudgetItem = { id: string; category: ExpenseCategory; name: string; amountMinor: number; every: "month" | "year"; paidMonth: number | null };

/** What one item puts in each month: its amount every month, a year's in the month it is paid, else spread. */
export function itemMonths(item: Pick<BudgetItem, "amountMinor" | "every" | "paidMonth">): Months {
  if (item.every === "month") return Array.from({ length: 12 }, () => item.amountMinor);
  if (item.paidMonth !== null && item.paidMonth >= 1 && item.paidMonth <= 12) return zeroMonths().map((_, i) => (i === item.paidMonth! - 1 ? item.amountMinor : 0));
  return spreadYear(item.amountMinor);
}

/** A category's budget made of its items: their months added up. */
export const itemsMonths = (items: readonly Pick<BudgetItem, "amountMinor" | "every" | "paidMonth">[]): Months =>
  items.reduce((sum, item) => itemMonths(item).map((m, i) => sum[i] + m), zeroMonths());

/** Up to the next ten whole units of the currency, so a budget made for the owner reads plainly (1 234,50 is 1 240). */
export const roundUp = (minor: number): number => (minor <= 0 ? 0 : Math.ceil(minor / 1000) * 1000);

/**
 * The months of a year in which a regular expense is charged, with its amount: a monthly one every month it runs, a yearly one in the
 * month it falls due (the month of its last charge, else of its start), counted from its start through its end.
 */
export function regularMonths(regular: Regular, year: number, lastCharge: string | null): Months {
  const months = zeroMonths();
  for (let m = 1; m <= 12; m++) {
    const first = `${year}-${pad(m)}-01`;
    if (regular.startedOn > monthEnd(year, m) || (regular.endedOn !== null && regular.endedOn < first)) continue;
    const due = Number((lastCharge ?? regular.startedOn).slice(5, 7));
    if (regular.every === "month" || m === due) months[m - 1] = regular.amountMinor;
  }
  return months;
}

/** The first day of the month a number of months before a day's month. */
const monthsBefore = (day: string, count: number) => {
  const d = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1 - count, 1));
  return d.toISOString().slice(0, 10);
};

/**
 * A budget for a year made from the year behind (the twelve whole months before today's month): per category, its regular expenses in
 * the months they fall due, and its other spending as a month's usual (what it came to over the months there are lines for) every month;
 * each month rounded up to ten whole units. Categories that cost nothing are left out. `lastCharges` says when each regular was last paid.
 */
export function budgetFromHistory(
  expenses: readonly Expense[],
  regulars: readonly Regular[],
  lastCharges: ReadonlyMap<string, string>,
  year: number,
  today: string,
): ExpenseBudget[] {
  const from = monthsBefore(today, 12);
  const to = monthsBefore(today, 0);
  const behind = expenses.filter((e) => e.category !== NOT_EXPENSE && e.day >= from && e.day < to);
  const firstDay = behind.reduce((min, e) => (e.day < min ? e.day : min), to);
  const covered = Math.max(1, Math.min(12, Math.round((dayNumber(to) - dayNumber(firstDay.slice(0, 8) + "01")) / 30.44)));
  const budgets: ExpenseBudget[] = [];
  for (const category of EXPENSE_CATEGORIES) {
    const own = regulars.filter((r) => r.category === category && (r.endedOn === null || r.endedOn >= `${year}-01-01`));
    const months = zeroMonths();
    for (const r of own) regularMonths(r, year, lastCharges.get(r.id) ?? null).forEach((v, i) => (months[i] += v));
    const usual = Math.round(sumOf(behind.filter((e) => e.category === category && e.regularId === null).map((e) => e.amountMinor)) / covered);
    const rounded = months.map((v) => roundUp(v + usual));
    if (sumOf(rounded) > 0) budgets.push({ category, months: rounded });
  }
  return budgets;
}

/** A period the pages look at: a month of a year, or the whole year. */
export type Period = { year: number; month: number | null };

export const periodStart = (p: Period) => `${p.year}-${pad(p.month ?? 1)}-01`;
export const periodEnd = (p: Period) => monthEnd(p.year, p.month ?? 12);

/**
 * How the period is likely to end: what was spent, what regular expenses will still be charged, the suppliers' bills still to pay (D954)
 * and the usual spending for the days left.
 */
export type Forecast = { spentMinor: number; regularDueMinor: number; billsDueMinor: number; usualMinor: number; totalMinor: number };

/**
 * A supplier's bill the books hold and have not seen paid (`commerce.supplier_invoices`, D954): when it was issued and falls due, what it
 * comes to, what it is.
 */
export type BillDue = { id: string; issuedOn: string; dueOn: string; amountMinor: number; category: ExpenseCategory };

/** How far a bill's amount may be from a regular expense's charge (a share of the bill) and still be that charge. */
export const BILL_IS_REGULAR_SHARE = 0.1;

/** Days of spending the usual is reckoned from. */
export const USUAL_DAYS = 90;

/**
 * The period's forecast, for one category or all: spent so far; each regular expense still to be charged before the period ends (from its
 * next charge, a late one counted once, every period after it within the period); each supplier's bill not paid that falls due within the
 * period (one overdue counted from today), unless the bank shows it paid or it is one of those charges (the same category, days apart,
 * nearly the same amount); and
 * the usual spending that is no regular expense and paid no bill, a day's worth of the last ninety days (or the days there are expenses
 * for) for each day left. A period over is what it spent.
 */
export function forecastOf(
  expenses: readonly Expense[],
  regulars: readonly Regular[],
  nextCharges: ReadonlyMap<string, string | null>,
  period: Period,
  today: string,
  category: ExpenseCategory | null = null,
  bills: readonly BillDue[] = [],
): Forecast {
  const start = periodStart(period);
  const end = periodEnd(period);
  const counts = (e: Expense) => e.category !== NOT_EXPENSE && (category === null || e.category === category);
  const spentMinor = sumOf(expenses.filter((e) => counts(e) && e.day >= start && e.day <= end).map((e) => e.amountMinor));
  if (today >= end) return { spentMinor, regularDueMinor: 0, billsDueMinor: 0, usualMinor: 0, totalMinor: spentMinor };
  let regularDueMinor = 0;
  const charges: { day: string; amountMinor: number; category: ExpenseCategory }[] = [];
  for (const r of regulars) {
    if (category !== null && r.category !== category) continue;
    let next = nextCharges.get(r.id) ?? null;
    if (next === null) continue;
    // A late charge is still to come: once, from today.
    if (next < today) next = today;
    while (next <= end && (r.endedOn === null || next <= r.endedOn)) {
      if (next >= start) {
        regularDueMinor += r.amountMinor;
        charges.push({ day: next, amountMinor: r.amountMinor, category: r.category });
      }
      next = addPeriod(next, r.every);
    }
  }
  let billsDueMinor = 0;
  for (const bill of bills) {
    if (category !== null && bill.category !== category) continue;
    // An overdue bill is still to pay: once, from today.
    const due = bill.dueOn < today ? today : bill.dueOn;
    if (due < start || due > end) continue;
    // Paid from the bank already, the books not told yet: a payment of exactly its amount since it was issued.
    if (expenses.some((e) => e.bankLineId !== null && e.paidBill !== true && e.amountMinor === bill.amountMinor && e.day >= bill.issuedOn)) continue;
    const isCharge = charges.some(
      (c) =>
        c.category === bill.category &&
        Math.abs(dayNumber(c.day) - dayNumber(due)) <= SAME_PAYMENT_DAYS &&
        Math.abs(c.amountMinor - bill.amountMinor) <= bill.amountMinor * BILL_IS_REGULAR_SHARE,
    );
    if (!isCharge) billsDueMinor += bill.amountMinor;
  }
  const since = new Date(Date.parse(`${today}T00:00:00Z`) - USUAL_DAYS * 86_400_000).toISOString().slice(0, 10);
  const recent = expenses.filter((e) => counts(e) && e.regularId === null && e.paidBill !== true && e.day > since && e.day <= today);
  const firstDay = recent.reduce((min, e) => (e.day < min ? e.day : min), today);
  const days = Math.max(30, Math.min(USUAL_DAYS, dayNumber(today) - dayNumber(firstDay) + 1));
  const perDay = sumOf(recent.map((e) => e.amountMinor)) / days;
  const left = dayNumber(end) - dayNumber(today < start ? start : today) + (today < start ? 1 : 0);
  const usualMinor = Math.round(perDay * left);
  return { spentMinor, regularDueMinor, billsDueMinor, usualMinor, totalMinor: spentMinor + regularDueMinor + billsDueMinor + usualMinor };
}

/** A category's line of the overview: its budget for the period, what was spent, the forecast and what is left (negative when over). */
export type CategoryLine = { category: ExpenseCategory; budgetMinor: number | null; spentMinor: number; forecastMinor: number; leftMinor: number | null };

/** Over budget already, heading over by the forecast, or on track (a category without budget is on track). */
export type Standing = "over" | "heading_over" | "on_track";

export const standingOf = (line: Pick<CategoryLine, "budgetMinor" | "spentMinor" | "forecastMinor">): Standing =>
  line.budgetMinor === null ? "on_track" : line.spentMinor > line.budgetMinor ? "over" : line.forecastMinor > line.budgetMinor ? "heading_over" : "on_track";

/** What was spent in each month of a year (D954): every expense but *Not an expense*, January first. */
export function spentByMonth(expenses: readonly Expense[], year: number): Months {
  const months = zeroMonths();
  for (const e of expenses) {
    if (e.category === NOT_EXPENSE || Number(e.day.slice(0, 4)) !== year) continue;
    months[Number(e.day.slice(5, 7)) - 1] += e.amountMinor;
  }
  return months;
}

/** A category's budget for the period: its month's amount, or the year's sum. */
export const budgetFor = (budget: ExpenseBudget, period: Period) => (period.month === null ? sumOf(budget.months) : budget.months[period.month - 1]);

/**
 * The overview of a period: a line for each category with a budget, money spent or a regular expense, those over budget first, then the
 * largest; and the totals (the budget's only where one is set).
 */
export function overviewOf(
  expenses: readonly Expense[],
  regulars: readonly Regular[],
  budgets: readonly ExpenseBudget[],
  nextCharges: ReadonlyMap<string, string | null>,
  period: Period,
  today: string,
  bills: readonly BillDue[] = [],
): { lines: CategoryLine[]; total: Forecast & { budgetMinor: number | null } } {
  const lines: CategoryLine[] = [];
  for (const category of EXPENSE_CATEGORIES) {
    const budget = budgets.find((b) => b.category === category);
    const f = forecastOf(expenses, regulars, nextCharges, period, today, category, bills);
    const budgetMinor = budget ? budgetFor(budget, period) : null;
    if (budgetMinor === null && f.totalMinor === 0) continue;
    lines.push({ category, budgetMinor, spentMinor: f.spentMinor, forecastMinor: f.totalMinor, leftMinor: budgetMinor === null ? null : budgetMinor - f.totalMinor });
  }
  const rank: Record<Standing, number> = { over: 0, heading_over: 1, on_track: 2 };
  lines.sort((a, b) => rank[standingOf(a)] - rank[standingOf(b)] || b.forecastMinor - a.forecastMinor);
  const total = forecastOf(expenses, regulars, nextCharges, period, today, null, bills);
  return { lines, total: { ...total, budgetMinor: budgets.length > 0 ? sumOf(budgets.map((b) => budgetFor(b, period))) : null } };
}
