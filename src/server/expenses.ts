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
  overviewOf,
  payeeOf,
  periodEnd,
  periodStart,
  ruleWordsOf,
  sortGroups,
  sortPayments,
  usualVatOf,
  type BankOut,
  type CategoryLine,
  type Expense,
  type ExpenseBudget,
  type ExpenseCategory,
  type ExpenseRule,
  type ExpenseSort,
  type Forecast,
  type OwnExpense,
  type Period,
  type Regular,
  type SortGroup,
} from "@/lib/expenses";
import { mainCurrency } from "@/lib/markets";
import { isPurchaseVatRate } from "@/lib/purchases";
import { likelySubscriptions, plainWords, recurringState, RECURRING_EVERY, type LikelySubscription, type RecurringEvery, type RecurringRow } from "@/lib/recurring-costs";

import { audit, type Membership } from "./auth";
import { openBookOf } from "./ledger";
import { owned } from "./owned";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * A store's expenses (D953, `src/lib/expenses.ts`): the bank's lines paid out (from the statements uploaded under Books), the owner's own
 * expenses and one-by-one sorts, their rules, the regular expenses (the register of D503, `commerce.recurring_costs`, whose kind is the
 * category) and the budget per category and year. Owners only; every change audited. Nothing here posts to the books.
 */

/** The currency expenses are counted in: the books' where the store keeps them, else its main market's. */
export async function expenseCurrency(store: Membership["store"]): Promise<string> {
  return (await openBookOf(store.id))?.currency ?? mainCurrency(store);
}

const LINE = z.object({ id: col.uuid, day: col.text, amount_minor: col.minor, currency: col.currency, text: col.text, counterparty: col.textOrNull, reference: col.textOrNull });

/** The store's bank lines paid out between two days, of every account its statements cover. */
async function bankOut(storeId: string, from: string, to: string): Promise<BankOut[]> {
  const rows = await typedRows(
    LINE,
    sql`select id, booked_on::text as day, amount_minor, currency, text, counterparty, reference from commerce.bank_lines
         where ${owned(storeId)} and amount_minor < 0 and booked_on between ${from}::date and ${to}::date
         order by booked_on desc, id`,
  );
  return rows.map((r) => ({ id: r.id, day: r.day, amountMinor: r.amount_minor, currency: r.currency, text: r.text, counterparty: r.counterparty, reference: r.reference }));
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
});

/** The owner's own expenses between two days: added by hand, or bank lines sorted one by one. */
async function ownExpenses(storeId: string, from: string, to: string): Promise<OwnExpense[]> {
  const rows = await typedRows(
    OWN,
    sql`select id, spent_on::text as day, amount_minor, currency, category, payee, note, bank_line_id from commerce.expenses
         where ${owned(storeId)} and spent_on between ${from}::date and ${to}::date`,
  );
  return rows.flatMap((r) =>
    isExpenseSort(r.category)
      ? [{ id: r.id, day: r.day, amountMinor: r.amount_minor, currency: r.currency, category: r.category, payee: r.payee, note: r.note, bankLineId: r.bank_line_id }]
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
};

/**
 * Everything the pages of a period show, read once: the payments sorted and those to sort (in groups), the rules, the regular expenses
 * with their next charge, the charges that come back each month not on the list yet, the period's budget and its overview.
 */
export async function expensesView(store: Membership["store"], period: Period, today: string): Promise<ExpensesView> {
  const thirteenBack = addMonths(today, -13);
  const from = periodStart(period) < thirteenBack ? periodStart(period) : thirteenBack;
  const to = periodEnd(period) > today ? periodEnd(period) : today;
  const [currency, lines, own, rules, regulars, budgets] = await Promise.all([
    expenseCurrency(store),
    bankOut(store.id, from, to),
    ownExpenses(store.id, from, to),
    expenseRules(store.id),
    expenseRegulars(store.id),
    expenseBudgets(store.id, period.year),
  ]);
  const { expenses, unsorted } = sortPayments({ lines, own, rules, regulars }, currency);
  const state = recurringState(regulars, lines, today);
  const nextCharges = new Map(state.rows.map((r) => [r.cost.id, r.nextDay]));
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
    overview: overviewOf(expenses, regulars, budgets, nextCharges, period, today),
    own,
  };
}

/** What a change of Expenses answers: done, or why not. */
export type ExpenseResult = { ok: true; count?: number } | { ok: false; problem: "not_found" | "category" | "words" | "months" | "nothing" };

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

/** Sorts one bank line on its own, over any rule: an own expense tied to the line, its amount, day and payee the line's. Audited. */
export async function sortLine(member: Membership, lineId: string, category: ExpenseSort): Promise<ExpenseResult> {
  if (!isExpenseSort(category)) return { ok: false, problem: "category" };
  const storeId = member.store.id;
  const line = await typedRow(
    LINE_ROW,
    sql`select id, booked_on::text as day, amount_minor, currency, text, counterparty from commerce.bank_lines
         where ${owned(storeId)} and id = ${lineId}::uuid and amount_minor < 0`,
  );
  if (!line) return { ok: false, problem: "not_found" };
  await db().execute(sql`
    insert into commerce.expenses (store_id, spent_on, amount_minor, currency, category, payee, bank_line_id, created_by)
    values (${storeId}::uuid, ${line.day}::date, ${-line.amount_minor}, ${line.currency}, ${category}, ${payeeOf(line)}, ${line.id}::uuid, ${member.account.id}::uuid)
    on conflict (store_id, bank_line_id) do update set category = excluded.category, updated_at = now()`);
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

/** An expense as the form sent it, checked. */
export type ExpenseInput = { day: string; amountMinor: number; category: ExpenseSort; payee: string; note: string | null };

/** Adds an expense by hand, in the store's currency. Audited. */
export async function addExpense(member: Membership, input: ExpenseInput, currency: string): Promise<{ ok: true; id: string }> {
  const id = randomUUID();
  await db().execute(sql`
    insert into commerce.expenses (id, store_id, spent_on, amount_minor, currency, category, payee, note, created_by)
    values (${id}::uuid, ${member.store.id}::uuid, ${input.day}::date, ${input.amountMinor}, ${currency}, ${input.category}, ${input.payee}, ${input.note},
            ${member.account.id}::uuid)`);
  await audit(member.account.id, member.store.id, "expenses.expense_added", { expenseId: id, category: input.category, amountMinor: input.amountMinor });
  return { ok: true, id };
}

/** Changes an own expense's category. Audited. */
export async function changeExpenseCategory(member: Membership, id: string, category: ExpenseSort): Promise<ExpenseResult> {
  if (!isExpenseSort(category)) return { ok: false, problem: "category" };
  const changed = await typedRow(
    z.object({ id: col.uuid }),
    sql`update commerce.expenses set category = ${category}, updated_at = now() where ${owned(member.store.id)} and id = ${id}::uuid returning id`,
  );
  if (!changed) return { ok: false, problem: "not_found" };
  await audit(member.account.id, member.store.id, "expenses.expense_changed", { expenseId: id, category });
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
    await db().execute(sql`delete from commerce.expense_budgets where ${owned(storeId)} and year = ${year} and category = ${category}`);
  } else {
    await db().execute(sql`
      insert into commerce.expense_budgets (store_id, year, category, months, currency, created_by)
      values (${storeId}::uuid, ${year}, ${category}, ${monthsArray(months)}, ${currency}, ${member.account.id}::uuid)
      on conflict (store_id, year, category) do update set months = excluded.months, currency = excluded.currency, updated_at = now()`);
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
  await db().transaction(async (tx) => {
    for (const b of made) {
      await tx.execute(sql`
        insert into commerce.expense_budgets (store_id, year, category, months, currency, created_by)
        values (${store.id}::uuid, ${year}, ${b.category}, ${monthsArray(b.months)}, ${view.currency}, ${member.account.id}::uuid)
        on conflict (store_id, year, category) do update set months = excluded.months, currency = excluded.currency, updated_at = now()`);
    }
  });
  await audit(member.account.id, store.id, "expenses.budget_made", { year, categories: made.length });
  return { ok: true, count: made.length };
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

