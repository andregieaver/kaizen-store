import type { Metadata } from "next";

import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { field, hint, label } from "@/components/admin/data/ui";
import { BudgetLeftCard } from "@/components/admin/expenses/budget-left-card";
import { CategorySelect, CurrencySelect, PeriodSwitch, sortName } from "@/components/admin/expenses/parts";
import { SameAsBefore } from "@/components/admin/expenses/same-as-before";
import { Card, EmptyState, PageHeader } from "@/components/admin/ui";
import { fillWords } from "@/lib/admin-fill";
import { budgetLeft } from "@/lib/budget-left";
import { expensesBase, receiptHref } from "@/lib/expense-paths";
import { currenciesUsed, currencyChoices, quickPayees, rateText } from "@/lib/expense-currency";
import { isExpenseSort, periodEnd, periodStart, sumOf, type Paid } from "@/lib/expenses";
import { formatMoney, minorUnitDigits } from "@/lib/money";
import { formatStoreDay } from "@/lib/return-time";
import { receiptsOf } from "@/server/expense-receipts";
import { expenseBudgetItems } from "@/server/expenses";

import { periodArgs, storeExpenses } from "../../../store-view";
import { addExpenseAction, editExpenseAction, removeExpenseAction } from "../actions";

export const metadata: Metadata = { title: "Expenses" };

/**
 * Every expense of a period (D953): from the bank (sorted by a rule, as a regular expense, or one by one) and those added by hand, newest
 * first; a category from the overview narrows the list. Each opens to be changed (D956): one added by hand whole, one from the bank its
 * category and note. Adding one paid some other way is a step away.
 */
export default async function ExpensesListPage({ params, searchParams }: PageProps<"/admin/account/expenses/s/[store]/list">) {
  const { store } = await params;
  const query = await searchParams;
  const { member, today, period, locale, w, view } = await storeExpenses(store, ...periodArgs(query));
  const slug = member.store.slug;
  const base = expensesBase(slug);
  const money = (minor: number) => formatMoney(minor, view.currency, locale);
  const plain = (minor: number, currency = view.currency) => (minor / 10 ** minorUnitDigits(currency)).toFixed(minorUnitDigits(currency));
  const l = w.list;
  // Another currency (D1009): the store's first, then those used before; *Same as before* from the payees added by hand.
  const currencies = currencyChoices(view.currency, currenciesUsed(view.own));
  const again = quickPayees(view.own).map((q) => ({
    payee: q.payee,
    category: q.category,
    currency: q.currency,
    last: fillWords(l.last, { amount: formatMoney(q.lastMinor, q.currency, locale) }),
  }));
  const paidAs = (paid: Paid) => fillWords(l.paidAs, { paid: formatMoney(paid.minor, paid.currency, locale), rate: rateText(paid.rate, locale) });
  const only = typeof query.category === "string" && isExpenseSort(query.category) ? query.category : null;
  const shown = view.expenses.filter((e) => e.day >= periodStart(period) && e.day <= periodEnd(period) && (only === null || e.category === only));
  const counted = shown.filter((e) => e.category !== "not_expense");
  // Each expense's receipt (D957): the one added as it, else the one on its bank payment.
  const places = await receiptsOf(
    member.store,
    view.regulars.map((r) => r.cost),
    view.own,
  );
  // What is left of the budget (D1011): the period's, a category from the overview alone; for a month also the year's, from the year's view.
  const items = await expenseBudgetItems(member.store.id, period.year);
  const left = budgetLeft(view.expenses, view.budgets, items, period);
  const leftShown = only ? left.categories.filter((c) => c.category === only) : left.categories;
  const yearLeft =
    period.month === null || only
      ? null
      : budgetLeft((await storeExpenses(store, undefined, String(period.year))).view.expenses, view.budgets, items, { year: period.year, month: null }).total;
  const receiptOf = (e: (typeof shown)[number]): string | null => {
    const receipt = (e.by === "own" ? places.byExpense.get(e.id) : undefined) ?? (e.bankLineId ? places.byLine.get(e.bankLineId) : undefined);
    return receipt ? receiptHref(slug, receipt.id) : null;
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={only ? sortName(only, w) : l.title} description={l.description} />
      <PeriodSwitch href={`${base}/list`} period={period} today={today} locale={locale} words={w.period} />

      {(left.categories.length > 0 || !only) && (
        <BudgetLeftCard
          categories={leftShown}
          total={only ? (leftShown[0] ?? left.total) : left.total}
          year={yearLeft}
          money={money}
          words={w}
          budgetHref={`${base}/budget?year=${period.year}`}
        />
      )}

      <details id="add" className="rounded-card bg-card p-5 dark:border dark:border-line">
        <summary className="cursor-pointer text-body-strong text-ink">{l.add}</summary>
        <p className="mt-1 text-sm text-muted">{l.addHelp}</p>
        <ActionForm action={addExpenseAction.bind(null, slug)} className="mt-4 grid gap-3 sm:grid-cols-2">
          <SameAsBefore items={again} title={l.again} help={l.againHelp} />
          <div className="flex flex-col gap-1">
            <label htmlFor="expense-amount" className={label}>
              {l.amount}
            </label>
            <span className="flex gap-2">
              <input id="expense-amount" name="amount" required inputMode="decimal" autoComplete="off" className={`${field} min-w-0 flex-1`} />
              <CurrencySelect choices={currencies} value={view.currency} label={l.currency} className="w-24" />
            </span>
            <span className={hint}>
              {l.amountHelp} {l.foreignHelp}
            </span>
          </div>
          <label className="flex flex-col gap-1">
            <span className={label}>{l.payee}</span>
            <input name="payee" required maxLength={80} className={field} />
          </label>
          <label className="flex flex-col gap-1">
            <span className={label}>{l.category}</span>
            <CategorySelect words={w} blank={w.sort.choose} label={l.category} />
          </label>
          <label className="flex flex-col gap-1">
            <span className={label}>{l.day}</span>
            <input type="date" name="day" required defaultValue={today} className={field} />
          </label>
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className={label}>{l.note}</span>
            <input name="note" maxLength={500} className={field} />
          </label>
          <div className="sm:col-span-2">
            <SubmitButton>{l.save}</SubmitButton>
          </div>
        </ActionForm>
      </details>

      {shown.length === 0 ? (
        <EmptyState title={l.none} />
      ) : (
        <Card>
          <ul className="flex flex-col">
            {shown.map((e) => {
              const typed = e.by === "own" && !e.bankLineId;
              const source = typed ? l.by.own : e.by === "own" ? l.fromBank : l.by[e.by];
              const ref = { ownId: e.by === "own" ? e.id : null, bankLineId: e.by === "own" ? null : e.bankLineId, typed };
              const receipt = receiptOf(e);
              return (
                <li key={`${e.by}-${e.id}`} className="border-b border-line last:border-b-0">
                  <details className="group">
                    <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 py-3 [&::-webkit-details-marker]:hidden">
                      <span className="flex min-w-0 flex-col">
                        <span className="text-body-strong text-ink [overflow-wrap:anywhere]">{e.payee}</span>
                        <span className="text-caption text-muted">
                          {formatStoreDay(e.day, locale)} · {sortName(e.category, w)} · {source}
                          {e.paid ? ` · ${paidAs(e.paid)}` : ""}
                          {e.note ? ` · ${e.note}` : ""}
                          {receipt ? ` · ${l.receipt}` : ""}
                        </span>
                      </span>
                      <span className="flex items-center gap-3">
                        <span className={`text-right tabular-nums ${e.category === "not_expense" ? "text-faint line-through" : "text-ink"}`}>{money(e.amountMinor)}</span>
                        <span className="inline-flex min-h-9 items-center rounded-pill border border-edge px-3 text-sm text-ink group-open:bg-sunken">{l.edit}</span>
                      </span>
                    </summary>
                    <div className="flex flex-col gap-3 pb-4">
                      {receipt && (
                        <a href={receipt} target="_blank" rel="noopener" className="self-start text-sm text-ink underline underline-offset-2">
                          {l.openReceipt}
                        </a>
                      )}
                      {!typed && <p className="text-caption text-muted">{l.fromBankHelp}</p>}
                      <ActionForm action={editExpenseAction.bind(null, slug, ref)} className="grid gap-3 sm:grid-cols-2">
                        {typed && (
                          <>
                            <div className="flex flex-col gap-1">
                              <label htmlFor={`amount-${e.id}`} className={label}>
                                {l.amount}
                              </label>
                              <span className="flex gap-2">
                                <input
                                  id={`amount-${e.id}`}
                                  name="amount"
                                  required
                                  inputMode="decimal"
                                  autoComplete="off"
                                  defaultValue={e.paid ? plain(e.paid.minor, e.paid.currency) : plain(e.amountMinor)}
                                  className={`${field} min-w-0 flex-1`}
                                />
                                <CurrencySelect choices={currencies} value={e.paid?.currency ?? view.currency} label={l.currency} className="w-24" />
                              </span>
                            </div>
                            <label className="flex flex-col gap-1">
                              <span className={label}>{l.payee}</span>
                              <input name="payee" required maxLength={80} defaultValue={e.payee} className={field} />
                            </label>
                          </>
                        )}
                        <label className="flex flex-col gap-1">
                          <span className={label}>{l.category}</span>
                          <CategorySelect value={e.category} words={w} label={l.category} />
                        </label>
                        {typed && (
                          <label className="flex flex-col gap-1">
                            <span className={label}>{l.day}</span>
                            <input type="date" name="day" required defaultValue={e.day} className={field} />
                          </label>
                        )}
                        <label className="flex flex-col gap-1 sm:col-span-2">
                          <span className={label}>{l.note}</span>
                          <input name="note" maxLength={500} defaultValue={e.note ?? ""} className={field} />
                        </label>
                        <div className="sm:col-span-2">
                          <SubmitButton>{l.saveChanges}</SubmitButton>
                        </div>
                      </ActionForm>
                      {e.by === "own" && (
                        <ActionForm action={removeExpenseAction.bind(null, slug, e.id)}>
                          <SubmitButton variant="secondary">{e.bankLineId ? l.unsort : l.remove}</SubmitButton>
                        </ActionForm>
                      )}
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 flex justify-between border-t border-line pt-3 text-body-strong">
            <span>{l.total}</span>
            <span className="tabular-nums">{money(sumOf(counted.map((e) => e.amountMinor)))}</span>
          </p>
        </Card>
      )}
    </div>
  );
}
