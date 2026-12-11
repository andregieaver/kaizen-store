import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { storesOf } from "@/components/admin/admin-shell-parts";
import { ButtonLink, Card, EmptyState, PageHeader } from "@/components/admin/ui";
import { countWords, fillWords } from "@/lib/admin-fill";
import { ADMIN_LANG_FACTS, adminLangOf } from "@/lib/admin-lang";
import { EXPENSES_WORDS } from "@/lib/admin-words/expenses";
import { expensesBase } from "@/lib/expense-paths";
import { formatMoney } from "@/lib/money";
import { requireAccount } from "@/server/auth";

import { storeExpenses } from "./store-view";

export const metadata: Metadata = { title: "Expenses" };

/**
 * Expenses at the owner's level (D953): every store the person owns with this month's spending, forecast and budget, and how many of its
 * bank's payments wait to be sorted; each opens the store's Expenses. An owner of one store goes straight to it.
 */
export default async function ExpensesPage() {
  await connection();
  const account = await requireAccount();
  const w = EXPENSES_WORDS[adminLangOf(account.adminLocale)];
  const locale = ADMIN_LANG_FACTS[adminLangOf(account.adminLocale)].locale;
  const owned = (await storesOf(account)).filter((s) => s.role === "owner");
  if (owned.length === 1) redirect(expensesBase(owned[0].slug));
  const views = await Promise.all(owned.map((s) => storeExpenses(s.slug)));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={w.owner.title} description={w.owner.description} />
      {owned.length === 0 ? (
        <EmptyState title={w.owner.none} />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {views.map(({ member, view }) => {
            const money = (minor: number) => formatMoney(minor, view.currency, locale);
            const t = view.overview.total;
            return (
              <li key={member.store.slug}>
                <Card
                  title={member.store.name}
                  aside={
                    <ButtonLink href={expensesBase(member.store.slug)} kind="secondary">
                      {w.owner.open}
                    </ButtonLink>
                  }
                >
                  <dl className="grid grid-cols-3 gap-3 text-sm">
                    <div>
                      <dt className="text-muted">{w.overview.spent}</dt>
                      <dd className="text-body-strong tabular-nums">{money(t.spentMinor)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">{w.overview.forecast}</dt>
                      <dd className="text-body-strong tabular-nums">{money(t.totalMinor)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">{w.overview.budget}</dt>
                      <dd className="text-body-strong tabular-nums">{t.budgetMinor === null ? "–" : money(t.budgetMinor)}</dd>
                    </div>
                  </dl>
                  {view.unsorted.length > 0 && <p className="mt-3 text-sm text-ink-2">{countWords(view.unsorted.length, w.overview.toSort)}</p>}
                  {t.budgetMinor !== null && t.totalMinor > t.budgetMinor && (
                    <p className="mt-1 text-sm text-danger-text">{fillWords(w.overview.headingOver, { amount: money(t.totalMinor - t.budgetMinor) })}</p>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
