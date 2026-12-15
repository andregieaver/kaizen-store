import "server-only";

import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import {
  budgetFromHistory,
  EXPENSE_CATEGORIES,
  isExpenseCategory,
  isExpenseSort,
  itemsMonths,
  overviewOf,
  payeeOf,
  periodEnd,
  periodStart,
  ruleWordsOf,
  sortGroups,
  sortPayments,
  usualVatOf,
  type BankOut,
  type BudgetItem,
  type CategoryLine,
  type Expense,
  type ExpenseBudget,
  type ExpenseCategory,
  type ExpenseRule,
  type ExpenseSort,
  type Forecast,
  type OwnExpense,
  type Paid,
  type Period,
  type Regular,
  type SortGroup,
  type BillDue,
} from "@/lib/expenses";
import { moneyIn, moneyLeftOf, type BankIn, type MoneyInLine, type MoneyLeft } from "@/lib/money-left";
import { mainCurrency } from "@/lib/markets";
import { isPurchaseVatRate } from "@/lib/purchases";
import { likelySubscriptions, plainWords, recurringState, RECURRING_EVERY, type LikelySubscription, type RecurringEvery, type RecurringRow } from "@/lib/recurring-costs";

import { audit, type Membership } from "./auth";
import { openBookOf } from "./ledger";
import { owned } from "./owned";
import { col, typedRow, typedRows, type Executor } from "./typed-rows";

/**
 * A store's expenses (D953, `src/lib/expenses.ts`): the bank's lines paid out (from the statements uploaded under Books), the owner's own
 * expenses and one-by-one sorts, their rules, the regular expenses (the register of D503, `commerce.recurring_costs`, whose kind is the
 * category) and the budget per category and year. Owners only; every change audited. Nothing here posts to the books.
 */

/** The currency expenses are counted in: the books' where the store keeps them, else its main market's. */
export async function expenseCurrency(store: Membership["store"]): Promise<string> {
  return (await openBookOf(store.id))?.currency ?? mainCurrency(store);
}

const LINE = z.object({
  id: col.uuid,
  day: col.text,
  amount_minor: col.minor,
  currency: col.currency,
  text: col.text,
  counterparty: col.textOrNull,
  reference: col.textOrNull,
  paid_bill: z.boolean(),
});

/**
 * The store's bank lines paid out between two days, of every account its statements cover; each says whether the books matched it to a
 * supplier's bill it paid (D954), which the forecast then leaves out of the usual spending.
 */
async function bankOut(storeId: string, from: string, to: string): Promise<BankOut[]> {
  const rows = await typedRows(
    LINE,
    sql`select b.id, b.booked_on::text as day, b.amount_minor, b.currency, b.text, b.counterparty, b.reference,
               (b.entry_id is not null and exists (select 1 from commerce.supplier_invoices s where s.store_id = b.store_id and s.paid_entry_id = b.entry_id)) as paid_bill
          from commerce.bank_lines b
         where ${owned(storeId, sql`b.store_id`)} and b.amount_minor < 0 and b.booked_on between ${from}::date and ${to}::date
         order by b.booked_on desc, b.id`,
  );
  return rows.map((r) => ({
    id: r.id,
    day: r.day,
    amountMinor: r.amount_minor,
    currency: r.currency,
    text: r.text,
    counterparty: r.counterparty,
    reference: r.reference,
    paidBill: r.paid_bill,
  }));
}

const IN = z.object({ id: col.uuid, day: col.text, amount_minor: col.minor, currency: col.currency, text: col.text, counterparty: col.textOrNull });

/** The store's bank lines paid in between two days (D954), of every account its statements cover. */
async function bankIn(storeId: string, from: string, to: string): Promise<BankIn[]> {
  const rows = await typedRows(
    IN,
    sql`select id, booked_on::text as day, amount_minor, currency, text, counterparty from commerce.bank_lines
         where ${owned(storeId)} and amount_minor > 0 and booked_on between ${from}::date and ${to}::date
         order by booked_on desc, id`,
  );
  return rows.map((r) => ({ id: r.id, day: r.day, amountMinor: r.amount_minor, currency: r.currency, text: r.text, counterparty: r.counterparty }));
}

/** The payments in the owner said are no income (`commerce.not_income`, D954). */
async function notIncomeIds(storeId: string): Promise<Set<string>> {
  const rows = await typedRows(z.object({ bank_line_id: col.uuid }), sql`select bank_line_id from commerce.not_income where ${owned(storeId)}`);
  return new Set(rows.map((r) => r.bank_line_id));
}

const BILL = z.object({ id: col.uuid, issued_on: col.text, due_on: col.text, total_minor: col.minor, kind: col.text });

/**
 * The suppliers' bills the store's open books hold unpaid, in the currency expenses are counted in, with a day they fall due (D954); a
 * bill's kind is its category where it is one, else *Other*. None for a store without books.
 */
async function billsDue(storeId: string, currency: string): Promise<BillDue[]> {
  const rows = await typedRows(
    BILL,
    sql`select s.id, s.issued_on::text, s.due_on::text, s.total_minor, s.kind from commerce.supplier_invoices s
          join commerce.ledger_books k on k.id = s.book_id and k.store_id = s.store_id and k.closed_on is null
         where ${owned(storeId, sql`s.store_id`)} and s.paid_entry_id is null and s.due_on is not null and s.currency = ${currency}
         order by s.due_on, s.id`,
  );
  return rows.map((r) => ({ id: r.id, issuedOn: r.issued_on, dueOn: r.due_on, amountMinor: r.total_minor, category: isExpenseCategory(r.kind) ? r.kind : "other" }));
}

const OWN = z.object({
  id: col.uuid,
  day: col.text,
  amount_minor: col.minor,
  currency: col.currency,
  category: col.text,
  payee: col.text,
  note: col.textOrNull,
  bank_line_id: z.uuid().nullable(),
  paid_minor: col.minor.nullable(),
  paid_currency: col.currency.nullable(),
  paid_rate: col.textOrNull,
  rate_on: col.textOrNull,
});

/** Postgres gives `10.6500000000`; a rate is shown without trailing zeros. */
const plainRate = (rate: string): string => (rate.includes(".") ? rate.replace(/0+$/, "").replace(/\.$/, "") : rate);

/** The owner's own expenses between two days: added by hand, or bank lines sorted one by one; one paid in another currency says so (D1009). */
async function ownExpenses(storeId: string, from: string, to: string): Promise<OwnExpense[]> {
  const rows = await typedRows(
    OWN,
    sql`select id, spent_on::text as day, amount_minor, currency, category, payee, note, bank_line_id,
               paid_minor, paid_currency, paid_rate::text as paid_rate, rate_on::text as rate_on
          from commerce.expenses
         where ${owned(storeId)} and spent_on between ${from}::date and ${to}::date`,
  );
  return rows.flatMap((r) =>
    isExpenseSort(r.category)
      ? [
          {
            id: r.id,
            day: r.day,
            amountMinor: r.amount_minor,
            currency: r.currency,
            category: r.category,
            payee: r.payee,
            note: r.note,
            bankLineId: r.bank_line_id,
            paid:
              r.paid_minor !== null && r.paid_currency && r.paid_rate && r.rate_on
                ? { minor: r.paid_minor, currency: r.paid_currency, rate: plainRate(r.paid_rate), rateOn: r.rate_on }
                : null,
          },
        ]
      : [],
  );
}

const RULE = z.object({ id: col.uuid, match_text: col.text, category: col.text, by: col.text });

/** The owner's rules, and the AI's suggestions not accepted yet. */
export async function expenseRules(storeId: string): Promise<ExpenseRule[]> {
  const rows = await typedRows(RULE, sql`select id, match_text, category, by from commerce.expense_rules where ${owned(storeId)} order by match_text`);
  return rows.flatMap((r) => (isExpenseSort(r.category) && (r.by === "owner" || r.by === "ai") ? [{ id: r.id, matchText: r.match_text, category: r.category, by: r.by }] : []));
}

const REGULAR = z.object({
  id: col.uuid,
  name: col.text,
  match_text: col.text,
  kind: col.text,
  every: col.text,
  amount_minor: col.minor,
  started_on: col.text,
  ended_on: col.textOrNull,
  vat_rate: z.coerce.number(),
  reverse_charge: z.boolean(),
});

/** A regular expense with what the books read of it. */
export type RegularWithVat = Regular & { vatRate: number; abroad: boolean };

/** The store's regular expenses, every one it has had: the register of D503, whose kind is an expense's category. */
export async function expenseRegulars(storeId: string): Promise<RegularWithVat[]> {
  const rows = await typedRows(
    REGULAR,
    sql`select id, name, match_text, kind, every, amount_minor, started_on::text, ended_on::text, vat_rate, reverse_charge
          from commerce.recurring_costs where ${owned(storeId)} order by lower(name), id`,
  );
  return rows.flatMap((r) =>
    isExpenseCategory(r.kind) && (RECURRING_EVERY as readonly string[]).includes(r.every)
      ? [
          {
            id: r.id,
            name: r.name,
            matchText: r.match_text,
            category: r.kind,
            every: r.every as RecurringEvery,
            amountMinor: r.amount_minor,
            startedOn: r.started_on,
            endedOn: r.ended_on,
            vatRate: r.vat_rate,
            abroad: r.reverse_charge,
          },
        ]
      : [],
  );
}

const BUDGET = z.object({ category: col.text, months: z.array(col.minor) });

/** The store's budget for a year, per category. */
export async function expenseBudgets(storeId: string, year: number): Promise<ExpenseBudget[]> {
  const rows = await typedRows(BUDGET, sql`select category, months from commerce.expense_budgets where ${owned(storeId)} and year = ${year}`);
  const order = (c: ExpenseCategory) => EXPENSE_CATEGORIES.indexOf(c);
  return rows
    .flatMap((r) => (isExpenseCategory(r.category) && r.months.length === 12 ? [{ category: r.category, months: r.months }] : []))
    .sort((a, b) => order(a.category) - order(b.category));
}

/** Twelve amounts as a Postgres array: drizzle would send a list as a row. */
const monthsArray = (months: readonly number[]) => sql`array[${sql.join(months.map((m) => sql`${m}::bigint`), sql`, `)}]`;

const addMonths = (day: string, months: number) => {
  const d = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1 + months, 1));
  return d.toISOString().slice(0, 10);
};

export type ExpensesView = {
  currency: string;
  /** Every expense from thirteen months before today (or the period's start, the earlier) through the period's end, newest first. */
  expenses: Expense[];
  /** Bank lines paid out in that time and not sorted yet, newest first. */
  unsorted: BankOut[];
  groups: SortGroup[];
  rules: ExpenseRule[];
  regulars: RecurringRow<RegularWithVat>[];
  regularMonthlyMinor: number;
  likely: LikelySubscription[];
  budgets: ExpenseBudget[];
  overview: { lines: CategoryLine[]; total: Forecast & { budgetMinor: number | null } };
  own: OwnExpense[];
  /** The period's payments in, each saying whether it counts (D954). */
  moneyIn: MoneyInLine[];
  /** What the period leaves: payments in that count less what was spent; null while the store's statements hold no payment in at all. */
  moneyLeft: MoneyLeft | null;
  /** The unpaid bills the forecast reads (D954). */
  bills: BillDue[];
};

/**
 * Everything the pages of a period show, read once: the payments sorted and those to sort (in groups), the rules, the regular expenses
 * with their next charge, the charges that come back each month not on the list yet, the period's budget and its overview.
 */
export async function expensesView(store: Membership["store"], period: Period, today: string): Promise<ExpensesView> {
  const thirteenBack = addMonths(today, -13);
  const from = periodStart(period) < thirteenBack ? periodStart(period) : thirteenBack;
  const to = periodEnd(period) > today ? periodEnd(period) : today;
  const currency = await expenseCurrency(store);
  const [lines, own, rules, regulars, budgets, ins, notIncome, bills] = await Promise.all([
    bankOut(store.id, from, to),
    ownExpenses(store.id, from, to),
    expenseRules(store.id),
    expenseRegulars(store.id),
    expenseBudgets(store.id, period.year),
    bankIn(store.id, from, to),
    notIncomeIds(store.id),
    billsDue(store.id, currency),
  ]);
  const { expenses, unsorted } = sortPayments({ lines, own, rules, regulars }, currency);
  const state = recurringState(regulars, lines, today);
  const nextCharges = new Map(state.rows.map((r) => [r.cost.id, r.nextDay]));
  const overview = overviewOf(expenses, regulars, budgets, nextCharges, period, today, bills);
  const money = moneyIn({ lines: ins, expenses, notIncome }, currency, period);
  return {
    currency,
    expenses,
    unsorted,
    groups: sortGroups(unsorted, rules, own),
    rules,
    regulars: state.rows,
    regularMonthlyMinor: state.monthlyMinor,
    likely: likelySubscriptions(lines, regulars, today),
    budgets,
    overview,
    own,
    moneyIn: money.lines,
    moneyLeft: ins.some((l) => l.currency === currency) ? moneyLeftOf(money.inMinor, overview.total.spentMinor) : null,
    bills,
  };
}

/** What a change of Expenses answers: done, or why not. */
export type ExpenseResult = { ok: true; count?: number } | { ok: false; problem: "not_found" | "category" | "words" | "months" | "nothing" | "items" };

const LINE_ROW = z.object({ id: col.uuid, day: col.text, amount_minor: col.minor, currency: col.currency, text: col.text, counterparty: col.textOrNull });

/**
 * Sorts a group of bank lines that carry the same words: a rule for the words, so every payment with them is sorted now and later; where
 * the words are too short to know a payment again, each line on its own. An AI suggestion for the words becomes the owner's rule.
 */
export async function sortGroup(member: Membership, words: string, category: ExpenseSort, lineIds: readonly string[]): Promise<ExpenseResult> {
  if (!isExpenseSort(category)) return { ok: false, problem: "category" };
  const storeId = member.store.id;
  const matchText = ruleWordsOf(plainWords(words));
  if (matchText) {
    await db().execute(sql`
      insert into commerce.expense_rules (store_id, match_text, category, by, created_by)
      values (${storeId}::uuid, ${matchText}, ${category}, 'owner', ${member.account.id}::uuid)
      on conflict (store_id, match_text) do update set category = excluded.category, by = 'owner', updated_at = now()`);
    await audit(member.account.id, storeId, "expenses.rule_saved", { category, words: matchText.length });
    return { ok: true, count: lineIds.length };
  }
  let count = 0;
  for (const id of lineIds) if ((await sortLine(member, id, category)).ok) count++;
  return count > 0 ? { ok: true, count } : { ok: false, problem: "not_found" };
}

/**
 * Sorts one bank line on its own, over any rule: an own expense tied to the line, its amount, day and payee the line's. `note` (D956), where
 * given, is the line's note; left out, a note it has stays. Audited.
 */
export async function sortLine(member: Membership, lineId: string, category: ExpenseSort, note?: string | null): Promise<ExpenseResult> {
  if (!isExpenseSort(category)) return { ok: false, problem: "category" };
  const storeId = member.store.id;
  const line = await typedRow(
    LINE_ROW,
    sql`select id, booked_on::text as day, amount_minor, currency, text, counterparty from commerce.bank_lines
         where ${owned(storeId)} and id = ${lineId}::uuid and amount_minor < 0`,
  );
  if (!line) return { ok: false, problem: "not_found" };
  await db().execute(sql`
    insert into commerce.expenses (store_id, spent_on, amount_minor, currency, category, payee, note, bank_line_id, created_by)
    values (${storeId}::uuid, ${line.day}::date, ${-line.amount_minor}, ${line.currency}, ${category}, ${payeeOf(line)}, ${note ?? null}, ${line.id}::uuid,
            ${member.account.id}::uuid)
    on conflict (store_id, bank_line_id) do update
      set category = excluded.category, note = ${note === undefined ? sql`commerce.expenses.note` : sql`excluded.note`}, updated_at = now()`);
  await audit(member.account.id, storeId, "expenses.line_sorted", { bankLineId: line.id, category });
  return { ok: true, count: 1 };
}

/** Accepts every suggestion of the AI's: each becomes the owner's rule. Audited with how many. */
export async function acceptSuggestions(member: Membership): Promise<ExpenseResult> {
  const storeId = member.store.id;
  const accepted = await typedRows(
    z.object({ id: col.uuid }),
    sql`update commerce.expense_rules set by = 'owner', updated_at = now() where ${owned(storeId)} and by = 'ai' returning id`,
  );
  if (accepted.length === 0) return { ok: false, problem: "nothing" };
  await audit(member.account.id, storeId, "expenses.suggestions_accepted", { count: accepted.length });
  return { ok: true, count: accepted.length };
}

/** Keeps the AI's suggestions for groups of words, never over a rule of the owner's. Returns how many were kept. */
export async function keepSuggestions(storeId: string, guesses: readonly { words: string; category: ExpenseSort }[]): Promise<number> {
  let kept = 0;
  for (const g of guesses) {
    const matchText = ruleWordsOf(plainWords(g.words));
    if (!matchText || !isExpenseSort(g.category)) continue;
    const row = await typedRow(
      z.object({ id: col.uuid }),
      sql`insert into commerce.expense_rules (store_id, match_text, category, by)
          values (${storeId}::uuid, ${matchText}, ${g.category}, 'ai')
          on conflict (store_id, match_text) do update set category = excluded.category, updated_at = now() where commerce.expense_rules.by = 'ai'
          returning id`,
    );
    if (row) kept++;
  }
  return kept;
}

/**
 * Says whether a payment into the bank is income (D954): *Not income* keeps it out of money left (a loan, money the owner put in, a
 * refund); *Count it* takes the mark away. Audited.
 */
export async function markNotIncome(member: Membership, lineId: string, notIncome: boolean): Promise<ExpenseResult> {
  const storeId = member.store.id;
  const line = await typedRow(z.object({ id: col.uuid }), sql`select id from commerce.bank_lines where ${owned(storeId)} and id = ${lineId}::uuid and amount_minor > 0`);
  if (!line) return { ok: false, problem: "not_found" };
  if (notIncome) {
    await db().execute(sql`
      insert into commerce.not_income (store_id, bank_line_id, created_by) values (${storeId}::uuid, ${line.id}::uuid, ${member.account.id}::uuid)
      on conflict (store_id, bank_line_id) do nothing`);
  } else {
    await db().execute(sql`delete from commerce.not_income where ${owned(storeId)} and bank_line_id = ${line.id}::uuid`);
  }
  await audit(member.account.id, storeId, notIncome ? "expenses.not_income" : "expenses.income_counted", { bankLineId: line.id });
  return { ok: true, count: 1 };
}

/** An expense as the form sent it, checked; one paid in another currency carries what was paid and the rate (D1009). */
export type ExpenseInput = { day: string; amountMinor: number; category: ExpenseSort; payee: string; note: string | null; paid?: Paid | null };

/** The paid columns of an expense: all four, or all null. */
const paidValues = (paid: Paid | null | undefined) =>
  paid
    ? sql`${paid.minor}, ${paid.currency}, ${paid.rate}::numeric, ${paid.rateOn}::date`
    : sql`null, null, null, null`;

/** Adds an expense by hand, in the store's currency (one paid in another keeps what was paid, D1009). Audited. */
export async function addExpense(member: Membership, input: ExpenseInput, currency: string): Promise<{ ok: true; id: string }> {
  const id = randomUUID();
  await db().execute(sql`
    insert into commerce.expenses (id, store_id, spent_on, amount_minor, currency, category, payee, note, created_by, paid_minor, paid_currency, paid_rate, rate_on)
    values (${id}::uuid, ${member.store.id}::uuid, ${input.day}::date, ${input.amountMinor}, ${currency}, ${input.category}, ${input.payee}, ${input.note},
            ${member.account.id}::uuid, ${paidValues(input.paid)})`);
  await audit(member.account.id, member.store.id, "expenses.expense_added", {
    expenseId: id,
    category: input.category,
    amountMinor: input.amountMinor,
    ...(input.paid ? { paidCurrency: input.paid.currency, paidMinor: input.paid.minor, rate: input.paid.rate, rateOn: input.paid.rateOn } : {}),
  });
  return { ok: true, id };
}

/** Changes an own expense's category, and its note where given (D956): a bank line's amount, day and payee stay the bank's. Audited. */
export async function changeExpenseCategory(member: Membership, id: string, category: ExpenseSort, note?: string | null): Promise<ExpenseResult> {
  if (!isExpenseSort(category)) return { ok: false, problem: "category" };
  const changed = await typedRow(
    z.object({ id: col.uuid }),
    sql`update commerce.expenses set category = ${category}, note = ${note === undefined ? sql`note` : sql`${note}`}, updated_at = now()
         where ${owned(member.store.id)} and id = ${id}::uuid returning id`,
  );
  if (!changed) return { ok: false, problem: "not_found" };
  await audit(member.account.id, member.store.id, "expenses.expense_changed", { expenseId: id, category });
  return { ok: true };
}

/**
 * Changes an expense added by hand (D956): its day, amount, category, payee and note, as the form to add one checks them. One tied to a bank
 * line is the bank's and is not changed here (`changeExpenseCategory()`). Audited.
 */
export async function changeExpense(member: Membership, id: string, input: ExpenseInput, currency: string): Promise<ExpenseResult> {
  if (!isExpenseSort(input.category)) return { ok: false, problem: "category" };
  const changed = await typedRow(
    z.object({ id: col.uuid }),
    sql`update commerce.expenses
           set spent_on = ${input.day}::date, amount_minor = ${input.amountMinor}, currency = ${currency}, category = ${input.category},
               payee = ${input.payee}, note = ${input.note}, (paid_minor, paid_currency, paid_rate, rate_on) = (${paidValues(input.paid)}), updated_at = now()
         where ${owned(member.store.id)} and id = ${id}::uuid and bank_line_id is null
     returning id`,
  );
  if (!changed) return { ok: false, problem: "not_found" };
  await audit(member.account.id, member.store.id, "expenses.expense_changed", {
    expenseId: id,
    category: input.category,
    amountMinor: input.amountMinor,
    ...(input.paid ? { paidCurrency: input.paid.currency, paidMinor: input.paid.minor, rate: input.paid.rate, rateOn: input.paid.rateOn } : {}),
  });
  return { ok: true };
}

/** Removes an own expense: one added by hand is gone, a bank line sorted one by one is sorted by the rules again. Audited. */
export async function removeExpense(member: Membership, id: string): Promise<ExpenseResult> {
  const removed = await typedRow(
    z.object({ id: col.uuid, bank_line_id: z.uuid().nullable() }),
    sql`delete from commerce.expenses where ${owned(member.store.id)} and id = ${id}::uuid returning id, bank_line_id`,
  );
  if (!removed) return { ok: false, problem: "not_found" };
  await audit(member.account.id, member.store.id, "expenses.expense_removed", { expenseId: id, fromBank: removed.bank_line_id !== null });
  return { ok: true };
}

/** Ties a bank line to the expense added by hand that it is: the same payment, counted once. The amounts must be the same. Audited. */
export async function tieToExpense(member: Membership, lineId: string, expenseId: string): Promise<ExpenseResult> {
  const storeId = member.store.id;
  const tied = await typedRow(
    z.object({ id: col.uuid }),
    sql`update commerce.expenses e set bank_line_id = l.id, updated_at = now()
          from commerce.bank_lines l
         where e.store_id = ${storeId}::uuid and e.id = ${expenseId}::uuid and e.bank_line_id is null
           and l.store_id = ${storeId}::uuid and l.id = ${lineId}::uuid and -l.amount_minor = e.amount_minor and l.currency = e.currency
           and not exists (select 1 from commerce.expenses t where t.store_id = ${storeId}::uuid and t.bank_line_id = l.id)
         returning e.id`,
  );
  if (!tied) return { ok: false, problem: "not_found" };
  await audit(member.account.id, storeId, "expenses.line_tied", { bankLineId: lineId, expenseId });
  return { ok: true };
}

/** Sets a category's budget for a year (twelve amounts of nought or more); all nought removes it. Audited. */
export async function saveExpenseBudget(member: Membership, year: number, category: ExpenseCategory, months: readonly number[], currency: string): Promise<ExpenseResult> {
  if (!isExpenseCategory(category)) return { ok: false, problem: "category" };
  if (months.length !== 12 || months.some((m) => !Number.isSafeInteger(m) || m < 0)) return { ok: false, problem: "months" };
  const storeId = member.store.id;
  if (months.every((m) => m === 0)) {
    // Its items go with it (`expense_budget_items_budget_fk`, D956).
    await db().execute(sql`delete from commerce.expense_budgets where ${owned(storeId)} and year = ${year} and category = ${category}`);
  } else {
    // A category made of items has their sum as its budget (D956): its amount is changed through them.
    const saved = await typedRow(
      z.object({ id: col.uuid }),
      sql`insert into commerce.expense_budgets (store_id, year, category, months, currency, created_by)
          values (${storeId}::uuid, ${year}, ${category}, ${monthsArray(months)}, ${currency}, ${member.account.id}::uuid)
          on conflict (store_id, year, category) do update set months = excluded.months, currency = excluded.currency, updated_at = now()
           where not exists (select 1 from commerce.expense_budget_items i
                              where i.store_id = excluded.store_id and i.year = excluded.year and i.category = excluded.category)
          returning id`,
    );
    if (!saved) return { ok: false, problem: "items" };
  }
  await audit(member.account.id, storeId, "expenses.budget_saved", { year, category, yearMinor: months.reduce((s, m) => s + m, 0) });
  return { ok: true };
}

/**
 * Makes a year's budget from the twelve months behind (`budgetFromHistory()`), replacing the year's budget of every category it has a
 * figure for. Audited with how many categories.
 */
export async function makeExpenseBudget(member: Membership, year: number, today: string): Promise<ExpenseResult> {
  const store = member.store;
  const view = await expensesView(store, { year: Number(today.slice(0, 4)), month: null }, today);
  const lastCharges = new Map(view.regulars.flatMap((r) => (r.lastDay ? [[r.cost.id, r.lastDay] as const] : [])));
  const made = budgetFromHistory(
    view.expenses,
    view.regulars.map((r) => r.cost),
    lastCharges,
    year,
    today,
  );
  if (made.length === 0) return { ok: false, problem: "nothing" };
  // A category made of items keeps them (D956): its budget is theirs.
  const count = await db().transaction(async (tx) => {
    let written = 0;
    for (const b of made) {
      const rows = await tx.execute(sql`
        insert into commerce.expense_budgets (store_id, year, category, months, currency, created_by)
        values (${store.id}::uuid, ${year}, ${b.category}, ${monthsArray(b.months)}, ${view.currency}, ${member.account.id}::uuid)
        on conflict (store_id, year, category) do update set months = excluded.months, currency = excluded.currency, updated_at = now()
         where not exists (select 1 from commerce.expense_budget_items i
                            where i.store_id = excluded.store_id and i.year = excluded.year and i.category = excluded.category)
        returning id`);
      written += rows.length;
    }
    return written;
  });
  if (count === 0) return { ok: false, problem: "nothing" };
  await audit(member.account.id, store.id, "expenses.budget_made", { year, categories: count });
  return { ok: true, count };
}

/** A regular expense as the form sent it, checked. VAT is only the books' (`vat`: the category's usual, a rate, or bought abroad). */
export type RegularInput = { name: string; matchText: string; category: ExpenseCategory; every: RecurringEvery; amountMinor: number; startedOn: string; vat: "usual" | "abroad" | number };

const vatOf = (input: RegularInput): { rate: number; abroad: boolean } =>
  input.vat === "abroad" ? { rate: 0, abroad: true } : input.vat === "usual" || !isPurchaseVatRate(input.vat) ? { rate: usualVatOf(input.category), abroad: false } : { rate: input.vat, abroad: false };

/** Adds a regular expense, or changes one (`id`): a row of the register of D503, its category its kind. Audited. */
export async function saveRegular(member: Membership, input: RegularInput, currency: string, id?: string): Promise<{ ok: true; id: string } | { ok: false; problem: "not_found" }> {
  const storeId = member.store.id;
  const vat = vatOf(input);
  if (id) {
    const changed = await typedRow(
      z.object({ id: col.uuid }),
      sql`update commerce.recurring_costs
             set name = ${input.name}, match_text = ${input.matchText}, kind = ${input.category}, vat_rate = ${vat.rate}, reverse_charge = ${vat.abroad},
                 every = ${input.every}, amount_minor = ${input.amountMinor}, currency = ${currency}, started_on = ${input.startedOn}::date,
                 ended_on = case when ended_on is not null and ended_on < ${input.startedOn}::date then ${input.startedOn}::date else ended_on end,
                 updated_at = now()
           where ${owned(storeId)} and id = ${id}::uuid
       returning id`,
    );
    if (!changed) return { ok: false, problem: "not_found" };
    await audit(member.account.id, storeId, "expenses.regular_changed", { recurringCostId: id, category: input.category, every: input.every, amountMinor: input.amountMinor });
    return { ok: true, id };
  }
  const newId = randomUUID();
  await db().execute(sql`
    insert into commerce.recurring_costs (id, store_id, name, match_text, kind, vat_rate, reverse_charge, every, amount_minor, currency, started_on, created_by)
    values (${newId}::uuid, ${storeId}::uuid, ${input.name}, ${input.matchText}, ${input.category}, ${vat.rate}, ${vat.abroad}, ${input.every},
            ${input.amountMinor}, ${currency}, ${input.startedOn}::date, ${member.account.id}::uuid)`);
  await audit(member.account.id, storeId, "expenses.regular_added", { recurringCostId: newId, category: input.category, every: input.every, amountMinor: input.amountMinor });
  return { ok: true, id: newId };
}


/** Deletes a regular expense typed wrong (D956): it is gone, and its payments are sorted by the rules again or wait to be sorted. Audited. */
export async function removeRegular(member: Membership, id: string): Promise<ExpenseResult> {
  const removed = await typedRow(
    z.object({ id: col.uuid }),
    sql`delete from commerce.recurring_costs where ${owned(member.store.id)} and id = ${id}::uuid returning id`,
  );
  if (!removed) return { ok: false, problem: "not_found" };
  await audit(member.account.id, member.store.id, "expenses.regular_removed", { recurringCostId: id });
  return { ok: true };
}

const ITEM = z.object({ id: col.uuid, category: col.text, name: col.text, amount_minor: col.minor, every: col.text, paid_month: z.number().int().nullable() });

/** The items of the store's budget for a year (D956), by category in the categories' order, then by name. */
export async function expenseBudgetItems(storeId: string, year: number): Promise<BudgetItem[]> {
  const rows = await typedRows(
    ITEM,
    sql`select id, category, name, amount_minor, every, paid_month from commerce.expense_budget_items where ${owned(storeId)} and year = ${year} order by lower(name), id`,
  );
  const order = (c: ExpenseCategory) => EXPENSE_CATEGORIES.indexOf(c);
  return rows
    .flatMap((r) =>
      isExpenseCategory(r.category) && (r.every === "month" || r.every === "year")
        ? [{ id: r.id, category: r.category, name: r.name, amountMinor: r.amount_minor, every: r.every === "year" ? ("year" as const) : ("month" as const), paidMonth: r.paid_month }]
        : [],
    )
    .sort((a, b) => order(a.category) - order(b.category));
}

/** Writes a category's budget as the sum of its items (`itemsMonths()`); with none left, the category has no budget. */
async function budgetFromItems(tx: Executor, storeId: string, year: number, category: ExpenseCategory, currency: string): Promise<void> {
  const rows = await typedRows(
    z.object({ amount_minor: col.minor, every: col.text, paid_month: z.number().int().nullable() }),
    sql`select amount_minor, every, paid_month from commerce.expense_budget_items where store_id = ${storeId}::uuid and year = ${year} and category = ${category}`,
    tx,
  );
  if (rows.length === 0) {
    await tx.execute(sql`delete from commerce.expense_budgets where store_id = ${storeId}::uuid and year = ${year} and category = ${category}`);
    return;
  }
  const months = itemsMonths(rows.map((r) => ({ amountMinor: r.amount_minor, every: r.every === "year" ? ("year" as const) : ("month" as const), paidMonth: r.paid_month })));
  await tx.execute(sql`
    update commerce.expense_budgets set months = ${monthsArray(months)}, currency = ${currency}, updated_at = now()
     where store_id = ${storeId}::uuid and year = ${year} and category = ${category}`);
}

/**
 * Adds an item to a category's budget for a year, or changes one (`id`) (D956): the category's budget is then the sum of its items, and a
 * category an item leaves is the sum of the rest (none left, no budget). Audited.
 */
export async function saveBudgetItem(member: Membership, year: number, input: Omit<BudgetItem, "id">, currency: string, id?: string): Promise<ExpenseResult> {
  if (!isExpenseCategory(input.category)) return { ok: false, problem: "category" };
  const storeId = member.store.id;
  const paidMonth = input.every === "year" ? input.paidMonth : null;
  const saved = await db().transaction(async (tx) => {
    // The budget row the item belongs to (`expense_budget_items_budget_fk`); its amounts are written from the items below.
    await tx.execute(sql`
      insert into commerce.expense_budgets (store_id, year, category, months, currency, created_by)
      values (${storeId}::uuid, ${year}, ${input.category}, ${monthsArray(Array.from({ length: 12 }, () => 0))}, ${currency}, ${member.account.id}::uuid)
      on conflict (store_id, year, category) do nothing`);
    if (id) {
      const was = await typedRow(
        z.object({ category: col.text }),
        sql`select category from commerce.expense_budget_items where store_id = ${storeId}::uuid and id = ${id}::uuid and year = ${year} for update`,
        tx,
      );
      if (!was) return null;
      await tx.execute(sql`
        update commerce.expense_budget_items
           set category = ${input.category}, name = ${input.name}, amount_minor = ${input.amountMinor}, every = ${input.every}, paid_month = ${paidMonth},
               currency = ${currency}, updated_at = now()
         where store_id = ${storeId}::uuid and id = ${id}::uuid`);
      if (was.category !== input.category && isExpenseCategory(was.category)) await budgetFromItems(tx, storeId, year, was.category, currency);
      await budgetFromItems(tx, storeId, year, input.category, currency);
      return id;
    }
    const newId = randomUUID();
    await tx.execute(sql`
      insert into commerce.expense_budget_items (id, store_id, year, category, name, amount_minor, every, paid_month, currency, created_by)
      values (${newId}::uuid, ${storeId}::uuid, ${year}, ${input.category}, ${input.name}, ${input.amountMinor}, ${input.every}, ${paidMonth}, ${currency},
              ${member.account.id}::uuid)`);
    await budgetFromItems(tx, storeId, year, input.category, currency);
    return newId;
  });
  if (!saved) return { ok: false, problem: "not_found" };
  await audit(member.account.id, storeId, id ? "expenses.budget_item_changed" : "expenses.budget_item_added", {
    itemId: saved,
    year,
    category: input.category,
    every: input.every,
    amountMinor: input.amountMinor,
  });
  return { ok: true };
}

/** Removes an item of a category's budget (D956): the budget is the sum of the rest, or none when it was the last. Audited. */
export async function removeBudgetItem(member: Membership, id: string, currency: string): Promise<ExpenseResult> {
  const storeId = member.store.id;
  const removed = await db().transaction(async (tx) => {
    const row = await typedRow(
      z.object({ year: z.number().int(), category: col.text }),
      sql`delete from commerce.expense_budget_items where store_id = ${storeId}::uuid and id = ${id}::uuid returning year, category`,
      tx,
    );
    if (!row || !isExpenseCategory(row.category)) return null;
    await budgetFromItems(tx, storeId, row.year, row.category, currency);
    return { year: row.year, category: row.category };
  });
  if (!removed) return { ok: false, problem: "not_found" };
  await audit(member.account.id, storeId, "expenses.budget_item_removed", { itemId: id, year: removed.year, category: removed.category });
  return { ok: true };
}
