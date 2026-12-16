import type { Metadata } from "next";

import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { field, hint, label } from "@/components/admin/data/ui";
import { DataTable } from "@/components/admin/analytics/data-table";
import { PeriodSwitch } from "@/components/admin/expenses/parts";
import { buttonClass, Card, EmptyState, PageHeader, Select } from "@/components/admin/ui";
import { ConfirmButton } from "@/components/admin/ui/confirm-button";
import { fillWords } from "@/lib/admin-fill";
import { expensesBase } from "@/lib/expense-paths";
import { budgetByMonth } from "@/lib/budget-left";
import { EXPENSE_CATEGORIES, itemMonths, sumOf, type BudgetItem, type ExpenseBudget, type ExpenseCategory } from "@/lib/expenses";
import { formatMoney, minorUnitDigits } from "@/lib/money";
import { expenseBudgetItems } from "@/server/expenses";

import { storeExpenses } from "../../../store-view";
import { makeBudgetAction, removeBudgetAction, removeBudgetItemAction, saveBudgetAction, saveBudgetItemAction } from "../actions";

export const metadata: Metadata = { title: "Budget" };

/**
 * A year's budget per category (D953): one amount a month for each (Homer), each month on its own one step away (Lisa), the year's sum
 * beside it and the total; made from last year's spending in one press. No books needed. A category can be made of named items (D956), such
 * as Shopify and Figma under software: its budget is then their sum, and each item opens to be changed or removed. A category is added by
 * choosing it alone (`?add=`): it opens in the list with its first item's form, and is kept once that item is (its budget is its items'
 * sum, so it asks no amount of its own). Removing a category, and its items with it, asks first: it cannot be undone.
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
  /** A table's figure: whole units of the currency, grouped as the locale groups them, no symbol (the card says the currency). */
  const whole = (minor: number) => Math.round(minor / 10 ** digits).toLocaleString(locale);
  const b = w.budget;
  const budgets = view.budgets;
  const absent = EXPENSE_CATEGORIES.filter((c) => !budgets.some((x) => x.category === c));
  // A category chosen under *Add a category*, shown with its first item's form until that item is saved.
  const adding = absent.find((c) => c === query.add);
  const missing = absent.filter((c) => c !== adding);
  const yearMinor = sumOf(budgets.map((x) => sumOf(x.months)));
  const even = (x: ExpenseBudget) => x.months.every((m) => m === x.months[0]);
  const items = await expenseBudgetItems(member.store.id, period.year);
  const monthName = (m: number) => new Date(Date.UTC(2026, m - 1, 1)).toLocaleDateString(locale, { month: "long", timeZone: "UTC" });
  // What an item adds up to (D1011): a month's and the year's, or a year's paid in one month.
  const itemLine = (i: BudgetItem) => {
    const yearOf = sumOf(itemMonths(i));
    return i.every === "year" && i.paidMonth
      ? fillWords(b.itemYearIn, { amount: money(i.amountMinor), month: monthName(i.paidMonth) })
      : fillWords(b.itemAdds, { month: money(Math.round(yearOf / 12)), year: money(yearOf) });
  };
  const grid = budgetByMonth(budgets);
  /** *Remove category*, on the category's own line, away from its items: it asks first, as its items go with it. */
  const removeCategory = (category: ExpenseCategory) => (
    <ConfirmButton
      action={removeBudgetAction.bind(null, slug, period.year, category)}
      question={fillWords(b.removeAsk, { category: w.categories[category], year: period.year })}
      confirm={b.removeConfirm}
      kind="none"
      className="min-h-8 whitespace-nowrap text-caption text-muted underline hover:text-danger-text"
    >
      {b.removeCategory}
    </ConfirmButton>
  );
  /** An item's fields, empty to add one to `category` or filled to change it. */
  const itemFields = (category: ExpenseCategory, item?: BudgetItem) => (
    <>
      <input type="hidden" name="category" value={category} />
      <label className="flex flex-col gap-1 sm:col-span-2">
        <span className={label}>{b.itemName}</span>
        <input name="name" required maxLength={80} defaultValue={item?.name} className={field} />
        {!item && <span className={hint}>{b.itemNameHelp}</span>}
      </label>
      <label className="flex flex-col gap-1">
        <span className={label}>{w.list.amount}</span>
        <input name="amount" required inputMode="decimal" defaultValue={item ? plain(item.amountMinor) : undefined} className={`${field} text-right tabular-nums`} />
      </label>
      <label className="flex flex-col gap-1">
        <span className={label}>{b.everyLabel}</span>
        <Select name="every" defaultValue={item?.every ?? "month"}>
          <option value="month">{b.every.month}</option>
          <option value="year">{b.every.year}</option>
        </Select>
      </label>
      <label className="flex flex-col gap-1">
        <span className={label}>{b.paidIn}</span>
        <Select name="paidMonth" defaultValue={item?.paidMonth ? String(item.paidMonth) : ""}>
          <option value="">{b.spread}</option>
          {b.months.map((_, m) => (
            <option key={m} value={String(m + 1)}>
              {monthName(m + 1)}
            </option>
          ))}
        </Select>
      </label>
    </>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={b.title} description={b.description} />
      <PeriodSwitch href={`${expensesBase(slug)}/budget`} period={{ year: period.year, month: null }} today={today} locale={locale} words={w.period} yearOnly />

      {budgets.length === 0 && !adding ? (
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
            {budgets.map((x) => {
              const its = items.filter((i) => i.category === x.category);
              return (
                <li key={x.category} className="border-b border-line py-3 last:border-b-0">
                  {its.length === 0 ? (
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
                      {removeCategory(x.category)}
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
                  ) : (
                    <div className="flex flex-wrap items-end gap-3">
                      <span className="min-w-48 flex-1 text-body-strong text-ink">{w.categories[x.category]}</span>
                      <span className="flex flex-col gap-1 text-right">
                        <span className="text-caption text-muted">{b.fromItems}</span>
                        <span className="text-body-strong text-ink tabular-nums">{fillWords(b.itemMonth, { amount: money(Math.round(sumOf(x.months) / 12)) })}</span>
                      </span>
                      <span className="w-44 whitespace-nowrap text-right text-sm text-muted tabular-nums">{fillWords(b.yearTotal, { amount: money(sumOf(x.months)) })}</span>
                      {removeCategory(x.category)}
                    </div>
                  )}
                  {its.length > 0 && (
                    <ul className="mt-2 flex flex-col rounded-card bg-sunken px-3">
                      {its.map((i) => (
                        <li key={i.id} className="border-b border-line last:border-b-0">
                          <details className="group">
                            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 py-2 [&::-webkit-details-marker]:hidden">
                              <span className="min-w-0 text-sm text-ink wrap-anywhere">{i.name}</span>
                              <span className="flex items-center gap-3">
                                <span className="text-sm text-ink-2 tabular-nums">{itemLine(i)}</span>
                                <span className="inline-flex min-h-8 items-center rounded-pill border border-edge bg-card px-3 text-caption text-ink">{b.edit}</span>
                              </span>
                            </summary>
                            <div className="flex flex-col gap-3 pb-3">
                              <ActionForm action={saveBudgetItemAction.bind(null, slug, period.year, i.id)} className="grid gap-3 sm:grid-cols-3">
                                {itemFields(x.category, i)}
                                <div className="sm:col-span-3">
                                  <SubmitButton>{b.save}</SubmitButton>
                                </div>
                              </ActionForm>
                              <ActionForm action={removeBudgetItemAction.bind(null, slug, i.id)}>
                                <SubmitButton variant="secondary">{b.removeItem}</SubmitButton>
                              </ActionForm>
                            </div>
                          </details>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-2 flex flex-wrap items-start gap-x-4 gap-y-1 text-sm">
                    <details className="basis-full">
                      <summary className="cursor-pointer text-muted">{b.addItem}</summary>
                      <ActionForm action={saveBudgetItemAction.bind(null, slug, period.year, null)} className="mt-2 grid gap-3 sm:grid-cols-3">
                        {itemFields(x.category)}
                        <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
                          <SubmitButton variant="secondary">{b.addItem}</SubmitButton>
                          {its.length === 0 && <span className={hint}>{b.itemsHelp}</span>}
                        </div>
                      </ActionForm>
                    </details>
                  </div>
                </li>
              );
            })}
            {adding && (
              <li className="border-b border-line py-3 last:border-b-0">
                <span className="text-body-strong text-ink">{w.categories[adding]}</span>
                <p className={hint}>{b.newCategoryHelp}</p>
                <ActionForm action={saveBudgetItemAction.bind(null, slug, period.year, null)} className="mt-2 grid gap-3 text-sm sm:grid-cols-3">
                  {itemFields(adding)}
                  <div className="sm:col-span-3">
                    <SubmitButton>{b.addItem}</SubmitButton>
                  </div>
                </ActionForm>
              </li>
            )}
          </ul>
          <p className="mt-4 flex justify-between border-t border-line pt-3 text-body-strong">
            <span>{b.total}</span>
            <span className="tabular-nums">{fillWords(b.itemAdds, { month: money(Math.round(yearMinor / 12)), year: money(yearMinor) })}</span>
          </p>
        </Card>
      )}

      {grid.rows.length > 0 && (
        <Card title={b.byMonth} description={`${b.byMonthHelp} (${view.currency})`}>
          <DataTable
            caption={b.byMonth}
            rows={grid.rows}
            rowKey={(row) => row.category}
            columns={[
              { key: "category", label: w.list.category, cell: (row) => w.categories[row.category] },
              ...b.months.map((name, i) => ({ key: `m${i + 1}`, label: name, align: "right" as const, cell: (row: (typeof grid.rows)[number]) => whole(row.months[i]) })),
              { key: "year", label: b.year, align: "right" as const, cell: (row) => <strong className="font-medium text-ink">{whole(row.yearMinor)}</strong> },
            ]}
            footer={
              <tr>
                <th scope="row" className="px-1 py-1.5 text-left">
                  {b.total}
                </th>
                {grid.months.map((m, i) => (
                  <td key={i} className="px-1 py-1.5 text-right tabular-nums">
                    {whole(m)}
                  </td>
                ))}
                <td className="px-1 py-1.5 text-right tabular-nums">{whole(grid.yearMinor)}</td>
              </tr>
            }
          />
        </Card>
      )}

      {missing.length > 0 && (
        <Card title={b.add} compact>
          {/* Only the category: its budget is the sum of the items it opens with (D1011), so there is no amount to ask here. */}
          <form method="get" action={`${expensesBase(slug)}/budget`} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="year" value={period.year} />
            <label className="flex flex-col gap-1">
              <span className={label}>{w.list.category}</span>
              <Select name="add" required defaultValue="">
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
            <button type="submit" className={buttonClass("secondary", "card")}>
              {b.addButton}
            </button>
          </form>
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

