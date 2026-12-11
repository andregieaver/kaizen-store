import "server-only";

import { ADMIN_LANG_FACTS, type AdminLang } from "@/lib/admin-lang";
import { EXPENSES_WORDS } from "@/lib/admin-words/expenses";
import { todayIn } from "@/lib/analytics-period";
import type { AttentionItem } from "@/lib/control-center";
import { expenseHeadsUps } from "@/lib/expense-heads-ups";
import { formatMoney } from "@/lib/money";

import { expensesView } from "./expenses";
import { log } from "./log";
import { getStore } from "./stores";

/**
 * Expenses' heads-ups for the owner's Home (D954, `src/lib/expense-heads-ups.ts`): for each store Home found keeping Expenses (a budget
 * this year or a regular expense running, `keeps_expenses` in Home's store query), this month's categories over or heading over their
 * budget, late regular expenses and those charged more than their amount, read as Expenses' overview reads them. A store whose Expenses
 * cannot be read is left out of Home and logged, never Home's failure. Home loads this module with import(), so the admin's layouts and
 * Home carry none of Expenses, its words or its sums (bloat review 1.8 and 2.25).
 */
export async function expenseAttention(stores: readonly { id: string; slug: string }[], lang: AdminLang): Promise<Map<string, AttentionItem[]>> {
  const result = new Map<string, AttentionItem[]>();
  const words = EXPENSES_WORDS[lang];
  const locale = ADMIN_LANG_FACTS[lang].locale;
  await Promise.all(
    stores.map(async (row) => {
      try {
        const store = await getStore(row.slug);
        if (!store) return;
        const today = todayIn(new Date(), store.timeZone);
        const view = await expensesView(store, { year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) }, today);
        const items = expenseHeadsUps({ store, lines: view.overview.lines, regulars: view.regulars, money: (minor) => formatMoney(minor, view.currency, locale), words });
        if (items.length > 0) result.set(row.id, items);
      } catch (error) {
        log("warn", "expenses.attention_failed", { storeId: row.id }, error);
      }
    }),
  );
  return result;
}
