import { storesOf } from "@/components/admin/admin-shell-parts";
import { ExpensesNav } from "@/components/admin/expenses/expenses-nav";

import { storeExpenses } from "../../store-view";

/**
 * One store's Expenses screens (D953): only its owner opens them (`storeExpenses()` asks `requirePermission(…, "owner")`), with the
 * sub-navigation, the number of payments waiting to be sorted and a switch to the other stores the person owns. Every page and action
 * still checks for itself.
 */
export default async function ExpensesStoreLayout({ children, params }: LayoutProps<"/admin/account/expenses/s/[store]">) {
  const { store } = await params;
  const { member, w, view } = await storeExpenses(store);
  const owned = (await storesOf(member.account)).filter((s) => s.role === "owner").map(({ slug, name }) => ({ slug, name }));
  const waiting = view.unsorted.length;
  return (
    <>
      <ExpensesNav stores={owned} words={{ ...w.nav }} toSort={{ [member.store.slug]: waiting }} />
      {children}
    </>
  );
}
