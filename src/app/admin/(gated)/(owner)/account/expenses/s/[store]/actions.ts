"use server";

import { refresh } from "next/cache";

import type { FormState } from "@/components/admin/action-form";
import { countWords } from "@/lib/admin-fill";
import { EXPENSES_WORDS } from "@/lib/admin-words/expenses";
import { todayIn } from "@/lib/analytics-period";
import { budgetInputOf, expenseInputOf, regularInputOf } from "@/lib/expenses-form";
import { isExpenseSort } from "@/lib/expenses";
import { parseMoneyText } from "@/lib/work-calc";
import {
  acceptSuggestions,
  addExpense,
  changeExpenseCategory,
  expenseCurrency,
  makeExpenseBudget,
  markNotIncome,
  removeExpense,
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
 * Expenses' actions (D953): sorting the bank's payments, adding and changing expenses, the budget and the regular expenses. Each runs for
 * the store's owner only, through `storeAction()`, and answers in the owner's language.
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
  result.ok ? "" : result.problem === "category" ? w.problems.category : result.problem === "months" ? w.problems.months : result.problem === "nothing" ? w.budget.nothingToMake : w.problems.not_found;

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

/** Changes an expense's category: an own one's, or a bank line's on its own, over its rule (`bankLineId`, when it is no own expense). */
export async function changeCategoryAction(slug: string, ownId: string | null, bankLineId: string | null, _state: FormState, formData: FormData): Promise<FormState> {
  return asOwner(slug, "expenses.change_category", async (member, w) => {
    const category = formData.get("category");
    if (!isExpenseSort(category)) return refused([w.problems.category]);
    const result = ownId ? await changeExpenseCategory(member, ownId, category) : bankLineId ? await sortLine(member, bankLineId, category) : ({ ok: false, problem: "not_found" } as const);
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
