import "server-only";

import { cache } from "react";

import { ADMIN_LANG_FACTS, adminLangOf } from "@/lib/admin-lang";
import { EXPENSES_WORDS } from "@/lib/admin-words/expenses";
import { todayIn } from "@/lib/analytics-period";
import { periodOf } from "@/lib/expense-paths";
import { expensesView } from "@/server/expenses";
import { requirePermission } from "@/server/permissions";

/**
 * One store's Expenses for a page (D953), read once a request: its owner (`requirePermission(…, "owner")`, the guard every page of the
 * store asks), the day in the store's time zone, the period the address asks for, the words and the view. The layout's count of payments
 * to sort and the overview share it.
 */
export const storeExpenses = cache(async (slug: string, month?: string, year?: string) => {
  const member = await requirePermission(slug, "owner");
  const today = todayIn(new Date(), member.store.timeZone);
  const period = periodOf({ month, year }, today);
  const lang = adminLangOf(member.account.adminLocale);
  const view = await expensesView(member.store, period, today);
  return { member, today, period, lang, locale: ADMIN_LANG_FACTS[lang].locale, w: EXPENSES_WORDS[lang], view };
});

/** The query of an Expenses page as `storeExpenses()` reads it. */
export const periodArgs = (query: Record<string, string | string[] | undefined>): [string | undefined, string | undefined] => [
  typeof query.month === "string" ? query.month : undefined,
  typeof query.year === "string" ? query.year : undefined,
];
