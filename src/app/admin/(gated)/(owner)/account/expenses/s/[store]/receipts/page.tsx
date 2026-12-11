import type { Metadata } from "next";

import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { field, hint, label } from "@/components/admin/data/ui";
import { CategorySelect } from "@/components/admin/expenses/parts";
import { Card, EmptyState, List, ListRow, PageHeader, RowFact, RowLead } from "@/components/admin/ui";
import { countWords, fillWords } from "@/lib/admin-fill";
import { receiptHref } from "@/lib/expense-paths";
import { receiptPayee, receiptTitle, type Receipt } from "@/lib/expense-receipts";
import { formatMoney } from "@/lib/money";
import { formatStoreDay } from "@/lib/return-time";
import { VENDORS } from "@/lib/vendor-bills";
import { receiptsOf } from "@/server/expense-receipts";
import { vendorConnections } from "@/server/vendor-bills";

import { storeExpenses } from "../../../store-view";
import { receiptsAction } from "./actions";
import { VendorRow } from "./vendor-row";

export const metadata: Metadata = { title: "Receipts" };

/**
 * A store's receipts in Expenses (D957): the address to forward invoices and receipts to, the vendors that send theirs by themselves
 * (Vercel's invoices, Vercel's and the Claude API's spend so far this month), the receipts no payment has yet (each finds its payment by
 * itself, or is added as an expense, or set aside) and those on their payments. The address is the main thing: forwarding works for every
 * supplier.
 */
export default async function ReceiptsPage({ params }: PageProps<"/admin/account/expenses/s/[store]/receipts">) {
  const { store } = await params;
  const { member, lang, locale, w, view } = await storeExpenses(store);
  const slug = member.store.slug;
  const r = w.receipts;
  const [places, connections] = await Promise.all([
    receiptsOf(
      member.store,
      view.regulars.map((row) => row.cost),
      view.own,
    ),
    vendorConnections(member.store.id),
  ]);
  const vendorMoney = (minor: number, currency: string) => formatMoney(minor, currency, locale);
  const sub = (receipt: Receipt) => {
    const from = fillWords(r.from, { from: receipt.from, day: formatStoreDay(receipt.receivedOn, locale) });
    return receipt.amountMinor !== null && receipt.currency ? `${from} · ${fillWords(r.invoiceTotal, { amount: vendorMoney(receipt.amountMinor, receipt.currency) })}` : from;
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={r.title} description={r.description} />

      <Card title={r.forwardTitle} description={r.forwardLead}>
        {places.address ? (
          <div className="flex flex-col gap-2">
            <code className="w-fit select-all rounded-md bg-sunken px-3 py-2 text-body-strong text-ink [overflow-wrap:anywhere]">{places.address}</code>
            <p className="text-caption text-muted">{r.forwardHow}</p>
          </div>
        ) : (
          <p className="text-sm text-muted">{r.notSetUp}</p>
        )}
      </Card>

      {places.waiting.length > 0 && (
        <Card title={countWords(places.waiting.length, r.waitingTitle)} description={r.waitingLead}>
          <ul className="flex flex-col">
            {places.waiting.map((receipt) => (
              <li key={receipt.id} className="flex flex-col gap-3 border-b border-line py-3 last:border-b-0">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-col">
                    <a href={receiptHref(slug, receipt.id)} target="_blank" rel="noopener" className="text-body-strong text-ink underline underline-offset-2 [overflow-wrap:anywhere]">
                      {receiptTitle(receipt)}
                    </a>
                    <span className="text-caption text-muted [overflow-wrap:anywhere]">{sub(receipt)}</span>
                  </div>
                  <ActionForm action={receiptsAction.bind(null, slug, { do: "aside", receipt: receipt.id })}>
                    <SubmitButton variant="secondary">{r.setAside}</SubmitButton>
                  </ActionForm>
                </div>
                <details>
                  <summary className="cursor-pointer text-sm font-medium text-ink">{r.addAsExpense}</summary>
                  <ActionForm action={receiptsAction.bind(null, slug, { do: "add", receipt: receipt.id })} className="mt-3 grid gap-3 sm:grid-cols-2">
                    <label className="flex flex-col gap-1">
                      <span className={label}>{w.list.amount}</span>
                      <input name="amount" required inputMode="decimal" autoComplete="off" className={field} />
                      <span className={hint}>{fillWords(r.addAmountHelp, { currency: view.currency })}</span>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className={label}>{w.list.payee}</span>
                      <input name="payee" required maxLength={80} defaultValue={receiptPayee(receipt)} className={field} />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className={label}>{w.list.category}</span>
                      <CategorySelect words={w} blank={w.sort.choose} label={w.list.category} value={receipt.source === "vercel" ? "software" : null} noExpense={false} />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className={label}>{w.list.day}</span>
                      <input type="date" name="day" required defaultValue={receipt.receivedOn} className={field} />
                    </label>
                    <div className="sm:col-span-2">
                      <SubmitButton>{r.addAsExpense}</SubmitButton>
                    </div>
                  </ActionForm>
                </details>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title={r.fetchedTitle} description={r.fetchedLead}>
        <ul className="flex flex-col">
          {VENDORS.map((vendor) => (
            <VendorRow key={vendor} slug={slug} vendor={vendor} connection={connections.find((c) => c.vendor === vendor) ?? null} store={member.store} lang={lang} locale={locale} words={r} overview={w.overview} />
          ))}
        </ul>
      </Card>

      {places.onPayments.length > 0 ? (
        <Card title={r.onPaymentsTitle}>
          <List label={r.onPaymentsTitle}>
            {places.onPayments.map((placed) => (
              <ListRow key={placed.receipt.id}>
                <RowLead
                  title={
                    <a href={receiptHref(slug, placed.receipt.id)} target="_blank" rel="noopener" className="underline underline-offset-2 [overflow-wrap:anywhere]">
                      {receiptTitle(placed.receipt)}
                    </a>
                  }
                  sub={fillWords(r.paidTo, { payee: placed.payee, day: formatStoreDay(placed.day, locale) })}
                />
                <RowFact className="ml-auto text-right">{formatMoney(placed.amountMinor, view.currency, locale)}</RowFact>
              </ListRow>
            ))}
          </List>
        </Card>
      ) : (
        places.waiting.length === 0 && <EmptyState title={r.none} />
      )}
    </div>
  );
}
