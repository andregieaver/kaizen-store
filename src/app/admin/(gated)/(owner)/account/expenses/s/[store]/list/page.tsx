import type { Metadata } from "next";

import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { field, hint, label } from "@/components/admin/data/ui";
import { CategorySelect, PeriodSwitch, sortName } from "@/components/admin/expenses/parts";
import { Card, EmptyState, PageHeader } from "@/components/admin/ui";
import { expensesBase, receiptHref } from "@/lib/expense-paths";
import { isExpenseSort, periodEnd, periodStart, sumOf } from "@/lib/expenses";
import { formatMoney } from "@/lib/money";
import { formatStoreDay } from "@/lib/return-time";
import { receiptsOf } from "@/server/expense-receipts";

import { periodArgs, storeExpenses } from "../../../store-view";
import { addExpenseAction, changeCategoryAction, removeExpenseAction } from "../actions";

export const metadata: Metadata = { title: "Expenses" };

/** An expense's receipt, after its other facts: none when it has none. */
function ReceiptLink({ href, word }: { href: string | null; word: string }) {
  if (!href) return null;
  return (
    <>
      {" · "}
      <a href={href} target="_blank" rel="noopener" className="underline underline-offset-2">
        {word}
      </a>
    </>
  );
}

/**
 * Every expense of a period (D953): from the bank (sorted by a rule, as a regular expense, or one by one) and those added by hand, newest
 * first, each with its category to change; a category from the overview narrows the list. Adding one paid some other way is a step away.
 */
export default async function ExpensesListPage({ params, searchParams }: PageProps<"/admin/account/expenses/s/[store]/list">) {
  const { store } = await params;
  const query = await searchParams;
  const { member, today, period, locale, w, view } = await storeExpenses(store, ...periodArgs(query));
  const slug = member.store.slug;
  const base = expensesBase(slug);
  const money = (minor: number) => formatMoney(minor, view.currency, locale);
  const l = w.list;
  const only = typeof query.category === "string" && isExpenseSort(query.category) ? query.category : null;
  const shown = view.expenses.filter((e) => e.day >= periodStart(period) && e.day <= periodEnd(period) && (only === null || e.category === only));
  const counted = shown.filter((e) => e.category !== "not_expense");
  // Each expense's receipt (D957): the one added as it, else the one on its bank payment.
  const places = await receiptsOf(
    member.store,
    view.regulars.map((r) => r.cost),
    view.own,
  );
  const receiptOf = (e: (typeof shown)[number]): string | null => {
    const receipt = (e.by === "own" ? places.byExpense.get(e.id) : undefined) ?? (e.bankLineId ? places.byLine.get(e.bankLineId) : undefined);
    return receipt ? receiptHref(slug, receipt.id) : null;
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={only ? sortName(only, w) : l.title} description={l.description} />
      <PeriodSwitch href={`${base}/list`} period={period} today={today} locale={locale} words={w.period} />

      <details id="add" className="rounded-card bg-card p-5 dark:border dark:border-line">
        <summary className="cursor-pointer text-body-strong text-ink">{l.add}</summary>
        <p className="mt-1 text-sm text-muted">{l.addHelp}</p>
        <ActionForm action={addExpenseAction.bind(null, slug)} className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className={label}>{l.amount}</span>
            <input name="amount" required inputMode="decimal" autoComplete="off" className={field} />
            <span className={hint}>{l.amountHelp}</span>
          </label>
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
            {shown.map((e) => (
              <li key={`${e.by}-${e.id}`} className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-3 last:border-b-0">
                <div className="flex min-w-0 flex-col">
                  <span className="text-body-strong text-ink [overflow-wrap:anywhere]">{e.payee}</span>
                  <span className="text-caption text-muted">
                    {formatStoreDay(e.day, locale)} · {e.by === "own" && !e.bankLineId ? l.by.own : e.by === "own" ? l.fromBank : l.by[e.by]}
                    {e.note ? ` · ${e.note}` : ""}
                    <ReceiptLink href={receiptOf(e)} word={l.receipt} />
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <ActionForm action={changeCategoryAction.bind(null, slug, e.by === "own" ? e.id : null, e.by === "own" ? null : e.bankLineId)} className="flex items-center gap-2">
                    <CategorySelect value={e.category} words={w} label={l.category} className="max-w-52" />
                    <SubmitButton variant="secondary">{l.change}</SubmitButton>
                  </ActionForm>
                  {e.by === "own" && (
                    <ActionForm action={removeExpenseAction.bind(null, slug, e.id)}>
                      <SubmitButton variant="secondary">{e.bankLineId ? l.unsort : l.remove}</SubmitButton>
                    </ActionForm>
                  )}
                  <span className={`w-28 text-right tabular-nums ${e.category === "not_expense" ? "text-faint line-through" : "text-ink"}`}>{money(e.amountMinor)}</span>
                </div>
              </li>
            ))}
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
