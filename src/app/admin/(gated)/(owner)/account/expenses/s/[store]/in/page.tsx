import type { Metadata } from "next";

import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { periodLabel, PeriodSwitch } from "@/components/admin/expenses/parts";
import { Card, Chip, EmptyState, List, ListRow, PageHeader, RowFact, RowLead } from "@/components/admin/ui";
import { fillWords } from "@/lib/admin-fill";
import { expensesBase } from "@/lib/expense-paths";
import { formatMoney } from "@/lib/money";
import { formatStoreDay } from "@/lib/return-time";

import { periodArgs, storeExpenses } from "../../../store-view";
import { notIncomeAction } from "../actions";

export const metadata: Metadata = { title: "Money in" };

/**
 * The period's payments into the bank (D954), newest first: what money left counts as income. A loan, money the owner put in or a refund
 * is one press from *Not income*; money back from the business's own account is left out by itself and says so.
 */
export default async function MoneyInPage({ params, searchParams }: PageProps<"/admin/account/expenses/s/[store]/in">) {
  const { store } = await params;
  const { member, today, period, locale, w, view } = await storeExpenses(store, ...periodArgs(await searchParams));
  const slug = member.store.slug;
  const money = (minor: number) => formatMoney(minor, view.currency, locale);
  const m = w.money;
  const left = view.moneyLeft;
  const label = periodLabel(period, locale);
  const Label = label.charAt(0).toUpperCase() + label.slice(1);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={m.title} description={m.description} />
      <PeriodSwitch href={`${expensesBase(slug)}/in`} period={period} today={today} locale={locale} words={w.period} />

      {left && (
        <p className="text-body-strong text-ink">
          {left.leftMinor >= 0 ? fillWords(m.left, { period: Label, amount: money(left.leftMinor) }) : fillWords(m.short, { period: Label, amount: money(-left.leftMinor) })}{" "}
          <span className="font-normal text-muted">{fillWords(m.sum, { in: money(left.inMinor), out: money(left.outMinor) })}</span>
        </p>
      )}

      {view.moneyIn.length === 0 ? (
        <EmptyState title={m.none}>{m.noneText}</EmptyState>
      ) : (
        <Card>
          <List label={m.title}>
            {view.moneyIn.map((line) => (
              <ListRow key={line.id}>
                <RowLead
                  title={<span className="[overflow-wrap:anywhere]">{line.payee}</span>}
                  sub={line.why === "own_transfer" ? `${formatStoreDay(line.day, locale)} · ${m.ownHelp}` : formatStoreDay(line.day, locale)}
                />
                {line.why !== "counted" && <Chip>{m.why[line.why]}</Chip>}
                <div className="ml-auto flex flex-wrap items-center gap-3">
                  {line.why !== "own_transfer" && (
                    <ActionForm action={notIncomeAction.bind(null, slug, line.id, line.why === "counted")}>
                      <SubmitButton variant="secondary">{line.why === "counted" ? m.notIncome : m.countIt}</SubmitButton>
                    </ActionForm>
                  )}
                  <RowFact className={`w-28 text-right ${line.why === "counted" ? "" : "text-faint line-through"}`}>{money(line.amountMinor)}</RowFact>
                </div>
              </ListRow>
            ))}
          </List>
          {left && (
            <p className="mt-4 flex justify-between border-t border-line pt-3 text-body-strong">
              <span>{m.total}</span>
              <span className="tabular-nums">{money(left.inMinor)}</span>
            </p>
          )}
        </Card>
      )}
    </div>
  );
}
