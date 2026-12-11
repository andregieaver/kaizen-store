"use server";

import { refresh } from "next/cache";

import type { FormState } from "@/components/admin/action-form";
import { countWords, fillWords } from "@/lib/admin-fill";
import { EXPENSES_WORDS } from "@/lib/admin-words/expenses";
import { todayIn } from "@/lib/analytics-period";
import { budgetInputOf, budgetItemInputOf, expenseInputOf, regularInputOf, sortInputOf } from "@/lib/expenses-form";
import { isExpenseSort } from "@/lib/expenses";
import { parseMoneyText } from "@/lib/work-calc";
import {
  acceptSuggestions,
  addExpense,
  changeExpense,
  changeExpenseCategory,
  expenseCurrency,
  makeExpenseBudget,
  markNotIncome,
  removeBudgetItem,
  removeExpense,
  removeRegular,
  saveBudgetItem,
  saveExpenseBudget,
  saveRegular,
  sortGroup,
  sortLine,
  tieToExpense,
  type ExpenseResult,
} from "@/server/expenses";
import { suggestExpenseCategories } from "@/server/expense-suggestions";
import { endRecurringCost } from "@/server/recurring-costs";
import { storeAction } from "@/server/store-action";
import type { Membership } from "@/server/auth";

/**
 * Expenses' actions (D953, D956): uploading a bank statement, sorting the bank's payments, adding and changing expenses, the budget and its
 * items, and the regular expenses. Each runs for the store's owner only, through `storeAction()`, and answers in the owner's language.
 */

type Words = (typeof EXPENSES_WORDS)["en"];

const refused = (messages: string[]): FormState => ({ status: "error", messages });
const done = (message: string): FormState => {
  refresh();
  return { status: "ok", messages: [message] };
};
const fields = (formData: FormData) => Object.fromEntries([...formData.keys()].map((k) => [k, formData.get(k)]));

/** Runs an Expenses action for the store's owner (`storeAction()`, key `owner`): anyone else is refused in their words, a failure logged. */
const asOwner = (slug: string, action: string, run: (member: Membership, w: Words) => Promise<FormState>): Promise<FormState> =>
  storeAction({ store: slug, key: "owner", action, answer: (message) => refused([message]) }, (member, lang) => run(member, EXPENSES_WORDS[lang]));

const problemOf = (result: ExpenseResult, w: Words): string =>
  result.ok
    ? ""
    : result.problem === "category"
      ? w.problems.category
      : result.problem === "months"
        ? w.problems.months
        : result.problem === "nothing"
          ? w.budget.nothingToMake
          : result.problem === "items"
            ? w.problems.items
            : w.problems.not_found;

/** Statements Expenses reads at most: as Books does (`STATEMENT_BYTES`, 3 MB). */
const STATEMENT_MAX = 3 * 1024 * 1024;

/**
 * *Upload a bank statement* in Expenses (D956): into the books where the store keeps them, as an upload under Books is (matched there, and a
 * payment that pays an invoice or a bill whole is recorded), else kept for Expenses alone. Loaded only when pressed.
 */
export async function uploadStatementAction(slug: string, _state: FormState, formData: FormData): Promise<FormState> {
  return asOwner(slug, "expenses.upload_statement", async (member, w) => {
    const u = w.upload;
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) return { status: "error", messages: [u.problems.empty], fields: { file: u.problems.empty } };
    if (file.size > STATEMENT_MAX) return { status: "error", messages: [u.problems.too_big], fields: { file: u.problems.too_big } };
    const currency = await expenseCurrency(member.store);
    const { importExpenseStatement } = await import("@/server/bank-statements");
    const result = await importExpenseStatement(member, { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }, currency);
    if (!result.ok) {
      const words = fillWords(u.problems[result.problem] ?? w.problems.failed, { currency: result.currency ?? "" });
      return { status: "error", messages: [words], fields: { file: words } };
    }
    if (result.books) {
      const [{ payCertainInvoices }, { payCertainBills }] = await Promise.all([import("@/server/bank-payments"), import("@/server/supplier-invoices")]);
      await payCertainInvoices(member);
      await payCertainBills(member);
    }
    const said = countWords(result.lines, u.read, { new: result.newLines });
    return done(result.books ? `${said} ${u.intoBooks}` : said);
  });
}

/** Sorts a group of payments with the same words: a rule for the words, or the lines one by one where the words are too short. */
export async function sortGroupAction(slug: string, groupWords: string, lineIds: readonly string[], _state: FormState, formData: FormData): Promise<FormState> {
  return asOwner(slug, "expenses.sort_group", async (member, w) => {
    const category = formData.get("category");
    if (!isExpenseSort(category)) return refused([w.problems.category]);
    const result = await sortGroup(member, groupWords, category, lineIds);
    return result.ok ? done(countWords(result.count ?? 1, w.sort.sorted)) : refused([problemOf(result, w)]);
  });
}

/** Every suggestion of the AI's accepted as the owner's rules. */
export async function acceptSuggestionsAction(slug: string): Promise<FormState> {
  return asOwner(slug, "expenses.accept_suggestions", async (member, w) => {
    const result = await acceptSuggestions(member);
    return result.ok ? done(countWords(result.count ?? 0, w.sort.acceptAll)) : refused([w.sort.aiNone]);
  });
}

/** Asks the AI to suggest a category for each group of payments without a rule. */
export async function suggestAction(slug: string): Promise<FormState> {
  return asOwner(slug, "expenses.suggest", async (member, w) => {
    const result = await suggestExpenseCategories(member);
    if (!result.ok) return refused([result.problem === "no_ai" ? w.problems.no_ai : w.problems.failed]);
    return result.count > 0 ? done(countWords(result.count, w.sort.aiAsked)) : done(w.sort.aiNone);
  });
}

/** A payment into the bank marked *Not income* (D954), or counted again. */
export async function notIncomeAction(slug: string, lineId: string, notIncome: boolean): Promise<FormState> {
  return asOwner(slug, notIncome ? "expenses.not_income" : "expenses.income_counted", async (member, w) => {
    const result = await markNotIncome(member, lineId, notIncome);
    return result.ok ? done(notIncome ? w.money.markedNot : w.money.counted) : refused([problemOf(result, w)]);
  });
}

/** A bank line is the expense added by hand: the same payment, counted once. */
export async function tieAction(slug: string, lineId: string, expenseId: string): Promise<FormState> {
  return asOwner(slug, "expenses.tie", async (member, w) => {
    const result = await tieToExpense(member, lineId, expenseId);
    return result.ok ? done(countWords(1, w.sort.sorted)) : refused([problemOf(result, w)]);
  });
}

/** Adds an expense by hand. */
export async function addExpenseAction(slug: string, _state: FormState, formData: FormData): Promise<FormState> {
  return asOwner(slug, "expenses.add_expense", async (member, w) => {
    const currency = await expenseCurrency(member.store);
    const parsed = expenseInputOf(fields(formData), currency, parseMoneyText);
    if (!parsed.ok) return refused(parsed.problems.map((p) => w.problems[p]));
    await addExpense(member, parsed.input, currency);
    return done(w.list.saved);
  });
}

/**
 * Changes an expense (D956). One added by hand (`typed`) is changed whole: day, amount, category, payee and note. One from the bank keeps the
 * bank's amount, day and payee: its category and note change, an own one's (`ownId`) in place, a line sorted by a rule or a regular expense
 * (`bankLineId`) on its own, over the rule.
 */
export async function editExpenseAction(
  slug: string,
  ref: { ownId: string | null; bankLineId: string | null; typed: boolean },
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return asOwner(slug, "expenses.change_expense", async (member, w) => {
    const raw = fields(formData);
    if (ref.typed && ref.ownId) {
      const currency = await expenseCurrency(member.store);
      const parsed = expenseInputOf(raw, currency, parseMoneyText);
      if (!parsed.ok) return refused(parsed.problems.map((p) => w.problems[p]));
      const result = await changeExpense(member, ref.ownId, parsed.input, currency);
      return result.ok ? done(w.list.changed) : refused([problemOf(result, w)]);
    }
    const parsed = sortInputOf(raw);
    if (!parsed.ok) return refused(parsed.problems.map((p) => w.problems[p]));
    const result = ref.ownId
      ? await changeExpenseCategory(member, ref.ownId, parsed.category, parsed.note)
      : ref.bankLineId
        ? await sortLine(member, ref.bankLineId, parsed.category, parsed.note)
        : ({ ok: false, problem: "not_found" } as const);
    return result.ok ? done(w.list.changed) : refused([problemOf(result, w)]);
  });
}

/** Removes an own expense: added by hand it is gone, a bank line sorted on its own is sorted by the rules again. */
export async function removeExpenseAction(slug: string, id: string): Promise<FormState> {
  return asOwner(slug, "expenses.remove_expense", async (member, w) => {
    const result = await removeExpense(member, id);
    return result.ok ? done(w.list.removed) : refused([problemOf(result, w)]);
  });
}

/** Saves a category's budget for a year. */
export async function saveBudgetAction(slug: string, year: number, _state: FormState, formData: FormData): Promise<FormState> {
  return asOwner(slug, "expenses.save_budget", async (member, w) => {
    if (!Number.isInteger(year) || year < 2000 || year > 2100) return refused([w.problems.year]);
    const currency = await expenseCurrency(member.store);
    const parsed = budgetInputOf(fields(formData), currency, parseMoneyText);
    if (!parsed.ok) return refused(parsed.problems.map((p) => w.problems[p]));
    const result = await saveExpenseBudget(member, year, parsed.category, parsed.months, currency);
    return result.ok ? done(w.budget.saved) : refused([problemOf(result, w)]);
  });
}

/** Removes a category's budget for a year. */
export async function removeBudgetAction(slug: string, year: number, category: string): Promise<FormState> {
  return asOwner(slug, "expenses.remove_budget", async (member, w) => {
    const currency = await expenseCurrency(member.store);
    const parsed = budgetInputOf({ category, amount: "" }, currency, parseMoneyText);
    if (!parsed.ok) return refused([w.problems.category]);
    const result = await saveExpenseBudget(member, year, parsed.category, parsed.months, currency);
    return result.ok ? done(w.list.removed) : refused([problemOf(result, w)]);
  });
}

/**
 * *Add* on the budget (D956): with *What for* written, an item of the category (the category's budget is then the sum of its items), else
 * the category's amount per month.
 */
export async function addToBudgetAction(slug: string, year: number, _state: FormState, formData: FormData): Promise<FormState> {
  const name = formData.get("name");
  if (typeof name === "string" && name.trim() !== "") {
    formData.set("every", formData.get("per") === "year" ? "year" : "month");
    return saveBudgetItemAction(slug, year, null, _state, formData);
  }
  return saveBudgetAction(slug, year, _state, formData);
}

/** Adds an item to a category's budget for a year, or changes one (`id`) (D956). */
export async function saveBudgetItemAction(slug: string, year: number, id: string | null, _state: FormState, formData: FormData): Promise<FormState> {
  return asOwner(slug, "expenses.save_budget_item", async (member, w) => {
    if (!Number.isInteger(year) || year < 2000 || year > 2100) return refused([w.problems.year]);
    const currency = await expenseCurrency(member.store);
    const parsed = budgetItemInputOf(fields(formData), currency, parseMoneyText);
    if (!parsed.ok) return refused(parsed.problems.map((p) => w.problems[p]));
    const result = await saveBudgetItem(member, year, parsed.input, currency, id ?? undefined);
    return result.ok ? done(w.budget.itemSaved) : refused([problemOf(result, w)]);
  });
}

/** Removes an item of a category's budget (D956). */
export async function removeBudgetItemAction(slug: string, id: string): Promise<FormState> {
  return asOwner(slug, "expenses.remove_budget_item", async (member, w) => {
    const result = await removeBudgetItem(member, id, await expenseCurrency(member.store));
    return result.ok ? done(w.budget.itemRemoved) : refused([problemOf(result, w)]);
  });
}

/** Makes a year's budget from the twelve months behind. */
export async function makeBudgetAction(slug: string, year: number): Promise<FormState> {
  return asOwner(slug, "expenses.make_budget", async (member, w) => {
    if (!Number.isInteger(year) || year < 2000 || year > 2100) return refused([w.problems.year]);
    const result = await makeExpenseBudget(member, year, todayIn(new Date(), member.store.timeZone));
    return result.ok ? done(countWords(result.count ?? 0, w.budget.made)) : refused([problemOf(result, w)]);
  });
}

/** Adds a regular expense, or changes one (`id`). */
export async function saveRegularAction(slug: string, id: string | null, _state: FormState, formData: FormData): Promise<FormState> {
  return asOwner(slug, "expenses.save_regular", async (member, w) => {
    const currency = await expenseCurrency(member.store);
    const parsed = regularInputOf(fields(formData), currency, parseMoneyText);
    if (!parsed.ok) return refused(parsed.problems.map((p) => (p === "day" ? w.problems.day : w.problems[p])));
    const result = await saveRegular(member, parsed.input, currency, id ?? undefined);
    return result.ok ? done(w.regular.saved) : refused([w.problems.not_found]);
  });
}

/** Ends a regular expense today: its payments before then stay known. */
export async function endRegularAction(slug: string, id: string): Promise<FormState> {
  return asOwner(slug, "expenses.end_regular", async (member, w) => {
    const result = await endRecurringCost(member, id, todayIn(new Date(), member.store.timeZone));
    return result.ok ? done(w.regular.saved) : refused([w.problems.not_found]);
  });
}

/** Deletes a regular expense typed wrong (D956): its payments go back to be sorted. */
export async function removeRegularAction(slug: string, id: string): Promise<FormState> {
  return asOwner(slug, "expenses.remove_regular", async (member, w) => {
    const result = await removeRegular(member, id);
    return result.ok ? done(w.regular.removed) : refused([problemOf(result, w)]);
  });
}
