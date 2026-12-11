import type { Metadata } from "next";

import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { field, label } from "@/components/admin/data/ui";
import { PeriodSwitch } from "@/components/admin/expenses/parts";
import { Card, EmptyState, PageHeader, Select } from "@/components/admin/ui";
import { fillWords } from "@/lib/admin-fill";
import { expensesBase } from "@/lib/expense-paths";
import { EXPENSE_CATEGORIES, sumOf, type ExpenseBudget } from "@/lib/expenses";
import { formatMoney, minorUnitDigits } from "@/lib/money";

import { storeExpenses } from "../../../store-view";
import { makeBudgetAction, removeBudgetAction, saveBudgetAction } from "../actions";

export const metadata: Metadata = { title: "Budget" };

/**
 * A year's budget per category (D953): one amount a month for each (Homer), each month on its own one step away (Lisa), the year's sum
 * beside it and the total; made from last year's spending in one press. No books needed.
 */
export default async function ExpensesBudgetPage({ params, searchParams }: PageProps<"/admin/account/expenses/s/[store]/budget">) {
  const { store } = await params;
  const query = await searchParams;
  const year = typeof query.year === "string" ? query.year : undefined;
  const { member, today, period, locale, w, view } = await storeExpenses(store, undefined, year);
  const slug = member.store.slug;
  const money = (minor: number) => formatMoney(minor, view.currency, locale);
  const digits = minorUnitDigits(view.currency);
  const plain = (minor: number) => (minor / 10 ** digits).toFixed(digits);
  const b = w.budget;
  const budgets = view.budgets;
  const missing = EXPENSE_CATEGORIES.filter((c) => !budgets.some((x) => x.category === c));
  const yearMinor = sumOf(budgets.map((x) => sumOf(x.months)));
  const even = (x: ExpenseBudget) => x.months.every((m) => m === x.months[0]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={b.title} description={b.description} />
      <PeriodSwitch href={`${expensesBase(slug)}/budget`} period={{ year: period.year, month: null }} today={today} locale={locale} words={w.period} yearOnly />

      {budgets.length === 0 ? (
        <EmptyState
          title={fillWords(b.none, { year: period.year })}
          action={
            <ActionForm action={makeBudgetAction.bind(null, slug, period.year)}>
              <SubmitButton>{b.make}</SubmitButton>
            </ActionForm>
          }
        >
          {w.overview.makeBudgetHelp}
        </EmptyState>
      ) : (
        <Card>
          <ul className="flex flex-col">
            {budgets.map((x) => (
              <li key={x.category} className="border-b border-line py-3 last:border-b-0">
                <ActionForm action={saveBudgetAction.bind(null, slug, period.year)} className="flex flex-wrap items-end gap-3">
                  <input type="hidden" name="category" value={x.category} />
                  <input type="hidden" name="per" value="month" />
                  <span className="min-w-48 flex-1 text-body-strong text-ink">{w.categories[x.category]}</span>
                  <label className="flex flex-col gap-1">
                    <span className="text-caption text-muted">{b.perMonth}</span>
                    <input name="amount" inputMode="decimal" defaultValue={plain(even(x) ? x.months[0] : Math.round(sumOf(x.months) / 12))} className={`${field} w-32 text-right tabular-nums`} />
                  </label>
                  <span className="w-44 whitespace-nowrap text-right text-sm text-muted tabular-nums">{fillWords(b.yearTotal, { amount: money(sumOf(x.months)) })}</span>
                  <SubmitButton variant="secondary">{b.save}</SubmitButton>
                  <details className="basis-full text-sm" open={!even(x)}>
                    <summary className="cursor-pointer text-muted">{b.eachMonth}</summary>
                    <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
                      {x.months.map((m, i) => (
                        <label key={i} className="flex flex-col gap-1">
                          <span className="text-caption text-muted">{b.months[i]}</span>
                          <input name={`month-${i + 1}`} inputMode="decimal" defaultValue={plain(m)} className={`${field} text-right tabular-nums`} />
                        </label>
                      ))}
                    </div>
                    <label className="mt-2 flex items-center gap-2 text-caption text-muted">
                      <input type="checkbox" name="each" defaultChecked={!even(x)} /> {b.eachMonth}
                    </label>
                  </details>
                </ActionForm>
                <ActionForm action={removeBudgetAction.bind(null, slug, period.year, x.category)} className="mt-1">
                  <SubmitButton variant="secondary" className="text-caption text-muted underline">
                    {b.remove}
                  </SubmitButton>
                </ActionForm>
              </li>
            ))}
          </ul>
          <p className="mt-4 flex justify-between border-t border-line pt-3 text-body-strong">
            <span>{b.total}</span>
            <span className="tabular-nums">
              {money(Math.round(yearMinor / 12))} · {fillWords(b.yearTotal, { amount: money(yearMinor) })}
            </span>
          </p>
        </Card>
      )}

      {missing.length > 0 && (
        <Card title={b.add} compact>
          <ActionForm action={saveBudgetAction.bind(null, slug, period.year)} className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1">
              <span className={label}>{w.list.category}</span>
              <Select name="category" required defaultValue="">
                <option value="" disabled>
                  {w.sort.choose}
                </option>
                {missing.map((c) => (
                  <option key={c} value={c}>
                    {w.categories[c]}
                  </option>
                ))}
              </Select>
            </label>
            <label className="flex flex-col gap-1">
              <span className={label}>{b.perMonth}</span>
              <input name="amount" required inputMode="decimal" className={`${field} w-32 text-right`} />
            </label>
            <input type="hidden" name="per" value="month" />
            <SubmitButton variant="secondary">{b.addButton}</SubmitButton>
          </ActionForm>
        </Card>
      )}

      {budgets.length > 0 && (
        <Card title={b.replace} description={b.replaceHelp} compact>
          <ActionForm action={makeBudgetAction.bind(null, slug, period.year)}>
            <SubmitButton variant="secondary">{b.replace}</SubmitButton>
          </ActionForm>
        </Card>
      )}
      <p className="text-caption text-muted">{b.books}</p>
    </div>
  );
}

