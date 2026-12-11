import "server-only";

import { todayIn } from "@/lib/analytics-period";
import { spentByMonth } from "@/lib/expenses";
import { salesAgainstCosts, type CostMonth } from "@/lib/platform-costs";
import type { SalesMonth } from "@/lib/platform-sales";

import { expensesView } from "./expenses";
import { platformBooks } from "./platform-books";
import { getStore } from "./stores";

export type PlatformCostsView = { store: { name: string; slug: string }; currency: string; months: CostMonth[]; total: Omit<CostMonth, "month"> };

/**
 * Kaizena Flow's sales against the costs of the business whose books hold its money (D954, D508): that store's Expenses for the year,
 * read once as its pages read them, beside the year's live sales the page has already read. Null while no such business is chosen.
 */
export async function platformCostsView(year: number, sales: readonly SalesMonth[]): Promise<PlatformCostsView | null> {
  const books = await platformBooks();
  const store = books ? await getStore(books.slug) : null;
  if (!store) return null;
  const today = todayIn(new Date(), store.timeZone);
  const view = await expensesView(store, { year, month: null }, today);
  const { months, total } = salesAgainstCosts(sales, spentByMonth(view.expenses, year), view.currency, year, today);
  return { store: { name: store.name, slug: store.slug }, currency: view.currency, months, total };
}
