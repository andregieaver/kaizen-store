import type { Metadata } from "next";

import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { field, hint, label } from "@/components/admin/data/ui";
import { CategorySelect } from "@/components/admin/expenses/parts";
import { Card, Chip, EmptyState, PageHeader, Select } from "@/components/admin/ui";
import { fillWords } from "@/lib/admin-fill";
import { usualVatOf } from "@/lib/expenses";
import { formatMoney, minorUnitDigits } from "@/lib/money";
import { formatStoreDay } from "@/lib/return-time";
import type { RegularWithVat } from "@/server/expenses";
import { openBookOf } from "@/server/ledger";

import { storeExpenses } from "../../../store-view";
import { endRegularAction, removeRegularAction, saveRegularAction } from "../actions";

export const metadata: Metadata = { title: "Regular expenses" };

/**
 * The regular expenses (D953; the register of D503, its kind the category): what the business pays again and again, each with its next
 * payment or how late it is, what they cost a month together, and the payments that come back each month in the bank offered to add in
 * one press. Their payments are sorted by themselves and make the forecast. VAT for the books is one step away, where the store keeps books.
 * Each opens to be changed, ended or deleted when it was typed wrong (D956).
 */
export default async function ExpensesRegularPage({ params }: PageProps<"/admin/account/expenses/s/[store]/regular">) {
  const { store } = await params;
  const { member, today, locale, w, view } = await storeExpenses(store);
  const slug = member.store.slug;
  const money = (minor: number) => formatMoney(minor, view.currency, locale);
  const digits = minorUnitDigits(view.currency);
  const plain = (minor: number) => (minor / 10 ** digits).toFixed(digits);
  const r = w.regular;
  const books = (await openBookOf(member.store.id)) !== null;
  const day = (d: string) => formatStoreDay(d, locale);
  const vatOf = (cost: RegularWithVat) => (cost.abroad ? "abroad" : cost.vatRate === usualVatOf(cost.category) ? "usual" : String(cost.vatRate));
  /** The fields of a regular expense, empty to add one or filled to change it. */
  const fields = (cost?: RegularWithVat) => (
    <>
      <label className="flex flex-col gap-1">
        <span className={label}>{r.name}</span>
        <input name="name" required maxLength={80} defaultValue={cost?.name} className={field} />
      </label>
      <label className="flex flex-col gap-1">
        <span className={label}>{r.words}</span>
        <input name="matchText" required minLength={3} maxLength={60} defaultValue={cost?.matchText} className={field} />
        <span className={hint}>{r.wordsHelp}</span>
      </label>
      <label className="flex flex-col gap-1">
        <span className={label}>{w.list.category}</span>
        <CategorySelect value={cost?.category} words={w} blank={w.sort.choose} label={w.list.category} noExpense={false} />
      </label>
      <label className="flex flex-col gap-1">
        <span className={label}>{r.everyLabel}</span>
        <Select name="every" defaultValue={cost?.every ?? "month"}>
          <option value="month">{r.every.month}</option>
          <option value="year">{r.every.year}</option>
        </Select>
      </label>
      <label className="flex flex-col gap-1">
        <span className={label}>{r.amount}</span>
        <input name="amount" required inputMode="decimal" defaultValue={cost ? plain(cost.amountMinor) : undefined} className={field} />
        <span className={hint}>{w.list.amountHelp}</span>
      </label>
      <label className="flex flex-col gap-1">
        <span className={label}>{r.from}</span>
        <input type="date" name="startedOn" required defaultValue={cost?.startedOn ?? today} className={field} />
      </label>
      {books && (
        <label className="flex flex-col gap-1">
          <span className={label}>{r.vat}</span>
          <Select name="vat" defaultValue={cost ? vatOf(cost) : "usual"}>
            <option value="usual">{r.vatUsual}</option>
            <option value="25">25 %</option>
            <option value="15">15 %</option>
            <option value="12">12 %</option>
            <option value="0">0 %</option>
            <option value="abroad">{r.vatAbroad}</option>
          </Select>
          <span className={hint}>{r.vatHelp}</span>
        </label>
      )}
    </>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={r.title} description={r.description} />

      {view.likely.length > 0 && (
        <Card title={r.found} description={r.foundHelp}>
          <ul className="flex flex-col">
            {view.likely.map((found) => (
              <li key={found.matchText} className="border-b border-line py-3 last:border-b-0">
                <ActionForm action={saveRegularAction.bind(null, slug, null)} className="flex flex-wrap items-center justify-between gap-3">
                  <input type="hidden" name="name" value={found.name} />
                  <input type="hidden" name="matchText" value={found.matchText} />
                  <input type="hidden" name="every" value="month" />
                  <input type="hidden" name="amount" value={plain(found.amountMinor)} />
                  <input type="hidden" name="startedOn" value={found.firstDay} />
                  <div className="flex min-w-0 flex-col">
                    <span className="text-body-strong text-ink">{found.name}</span>
                    <span className="text-caption text-muted">{fillWords(r.foundLine, { count: found.count, day: day(found.firstDay), amount: money(found.amountMinor) })}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CategorySelect words={w} blank={w.sort.choose} label={w.list.category} noExpense={false} className="max-w-52" />
                    <SubmitButton variant="secondary">{r.addFound}</SubmitButton>
                  </div>
                </ActionForm>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {view.regulars.length === 0 ? (
        <EmptyState title={r.none} />
      ) : (
        <Card title={fillWords(r.monthly, { amount: money(view.regularMonthlyMinor) })}>
          <ul className="flex flex-col">
            {view.regulars.map((row) => (
              <li key={row.cost.id} className="border-b border-line last:border-b-0">
                <details className="group">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 py-3 [&::-webkit-details-marker]:hidden">
                    <span className="flex min-w-0 flex-col">
                      <span className={`text-body-strong ${row.running ? "text-ink" : "text-muted"}`}>{row.cost.name}</span>
                      <span className="text-caption text-muted">
                        {w.categories[row.cost.category]} · {fillWords(row.cost.every === "month" ? r.perMonth : r.perYear, { amount: money(row.cost.amountMinor) })}
                      </span>
                    </span>
                    <span className="flex flex-wrap items-center gap-3">
                      {row.late && row.nextDay ? (
                        <Chip signal="warning">{fillWords(r.late, { day: day(row.nextDay) })}</Chip>
                      ) : row.running && row.nextDay ? (
                        <span className="text-sm text-ink-2">{fillWords(r.next, { day: day(row.nextDay) })}</span>
                      ) : row.cost.endedOn ? (
                        <span className="text-sm text-muted">{fillWords(r.ended, { day: day(row.cost.endedOn) })}</span>
                      ) : null}
                      <span className="inline-flex min-h-9 items-center rounded-pill border border-edge px-3 text-sm text-ink group-open:bg-sunken">{r.edit}</span>
                    </span>
                  </summary>
                  <div className="flex flex-col gap-3 pb-4">
                    <ActionForm action={saveRegularAction.bind(null, slug, row.cost.id)} className="grid gap-3 sm:grid-cols-2">
                      {fields(row.cost)}
                      <div className="sm:col-span-2">
                        <SubmitButton>{r.save}</SubmitButton>
                      </div>
                    </ActionForm>
                    <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                      {row.running && row.cost.endedOn === null && row.cost.startedOn <= today && (
                        <ActionForm action={endRegularAction.bind(null, slug, row.cost.id)}>
                          <SubmitButton variant="secondary">{r.end}</SubmitButton>
                        </ActionForm>
                      )}
                      <ActionForm action={removeRegularAction.bind(null, slug, row.cost.id)}>
                        <SubmitButton variant="secondary">{r.remove}</SubmitButton>
                      </ActionForm>
                    </div>
                    <p className="text-caption text-muted">{r.removeHelp}</p>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <details className="rounded-card bg-card p-5 dark:border dark:border-line">
        <summary className="cursor-pointer text-body-strong text-ink">{r.add}</summary>
        <ActionForm action={saveRegularAction.bind(null, slug, null)} className="mt-4 grid gap-3 sm:grid-cols-2">
          {fields()}
          <div className="sm:col-span-2">
            <SubmitButton>{r.save}</SubmitButton>
          </div>
        </ActionForm>
      </details>
    </div>
  );
}
