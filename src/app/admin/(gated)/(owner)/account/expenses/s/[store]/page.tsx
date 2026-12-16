import type { Metadata } from "next";

import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { periodLabel, PeriodSwitch } from "@/components/admin/expenses/parts";
import {
  ButtonLink,
  Card,
  Chip,
  EmptyState,
  KpiTile,
  List,
  ListRow,
  MiniBar,
  PageHeader,
  RowFact,
  RowLead,
} from "@/components/admin/ui";
import { countWords, fillWords } from "@/lib/admin-fill";
import { budgetLeft } from "@/lib/budget-left";
import { expensesBase, periodQuery } from "@/lib/expense-paths";
import {
  periodEnd,
  periodStart,
  standingOf,
  sumOf,
  type Standing,
} from "@/lib/expenses";
import { formatMoney } from "@/lib/money";
import { VENDOR_NAMES } from "@/lib/vendor-bills";
import { expenseBudgetItems } from "@/server/expenses";
import { vendorConnections } from "@/server/vendor-bills";

import { periodArgs, storeExpenses } from "../../store-view";
import { makeBudgetAction } from "./actions";
import { spendWords } from "./receipts/vendor-row";

export const metadata: Metadata = { title: "Expenses" };

const SIGNAL: Record<Standing, "danger" | "warning" | "positive"> = {
  over: "danger",
  heading_over: "warning",
  on_track: "positive",
};

/**
 * A store's Expenses at a glance (D953): for the month (or the year) what was spent, the forecast and the budget, one sentence saying how
 * it goes, each category against its budget (its budget items under it, each with what is left of it, D1011's `budgetLeft()`), the payments
 * still to sort and the regular expenses. The one main action is whatever is missing: sorting the payments, else making a budget from last year.
 */
export default async function ExpensesOverviewPage({
  params,
  searchParams,
}: PageProps<"/admin/account/expenses/s/[store]">) {
  const { store } = await params;
  const { member, today, period, lang, locale, w, view } = await storeExpenses(
    store,
    ...periodArgs(await searchParams),
  );
  const base = expensesBase(member.store.slug);
  const vendors = (await vendorConnections(member.store.id)).filter(
    (c) => c.spend !== null,
  );
  const money = (minor: number) => formatMoney(minor, view.currency, locale);
  const o = w.overview;
  const { lines, total } = view.overview;
  const unsortedMinor = sumOf(
    view.unsorted
      .filter((l) => l.day >= periodStart(period) && l.day <= periodEnd(period))
      .map((l) => -l.amountMinor),
  );
  const late = view.regulars.filter((r) => r.late).length;
  const nothing = view.expenses.length === 0 && view.unsorted.length === 0;
  const sentence =
    total.budgetMinor === null
      ? o.noBudgetYet
      : total.spentMinor > total.budgetMinor
        ? fillWords(o.over, {
            amount: money(total.spentMinor - total.budgetMinor),
          })
        : total.totalMinor > total.budgetMinor
          ? fillWords(o.headingOver, {
              amount: money(total.totalMinor - total.budgetMinor),
            })
          : fillWords(o.onTrack, {
              amount: money(total.budgetMinor - total.totalMinor),
            });
  const due = [
    ...(total.regularDueMinor > 0
      ? [fillWords(o.dueRegular, { amount: money(total.regularDueMinor) })]
      : []),
    ...(total.billsDueMinor > 0
      ? [fillWords(o.dueBills, { amount: money(total.billsDueMinor) })]
      : []),
  ];
  const label = periodLabel(period, locale);
  const Label = label.charAt(0).toUpperCase() + label.slice(1);
  const left = view.moneyLeft;
  // Each category's budget items with what is left of them for the period (D1011), as Expenses shows them.
  const items =
    lines.length > 0 && view.budgets.length > 0
      ? await expenseBudgetItems(member.store.id, period.year)
      : [];
  const itemsOf = new Map(
    items.length > 0
      ? budgetLeft(view.expenses, view.budgets, items, period).categories.map(
          (c) => [c.category, c.items],
        )
      : [],
  );
  const l = w.list.left;
  const leftWords = (leftMinor: number) =>
    leftMinor < 0 ? (
      <span className="text-danger-text">
        {fillWords(l.over, { amount: money(-leftMinor) })}
      </span>
    ) : (
      `${l.left}: ${money(leftMinor)}`
    );
  // What is left of the whole year's budget (D1011), on the Budget tile: a month's view reads the year's expenses as Expenses does.
  const yearLeft =
    view.budgets.length === 0
      ? null
      : budgetLeft(
          period.month === null
            ? view.expenses
            : (await storeExpenses(store, undefined, String(period.year))).view
                .expenses,
          view.budgets,
          items,
          {
            year: period.year,
            month: null,
          },
        ).total;
  const budgetContext =
    yearLeft === null ? (
      total.budgetMinor === null ? (
        o.noBudget
      ) : undefined
    ) : yearLeft.leftMinor < 0 ? (
      <span className="text-danger-text">
        {fillWords(o.yearOver, {
          amount: money(-yearLeft.leftMinor),
          year: period.year,
        })}
      </span>
    ) : (
      fillWords(o.yearLeft, {
        amount: money(yearLeft.leftMinor),
        year: period.year,
      })
    );
  const standing: Standing | null =
    total.budgetMinor === null
      ? null
      : standingOf({
          budgetMinor: total.budgetMinor,
          spentMinor: total.spentMinor,
          forecastMinor: total.totalMinor,
        });

  if (nothing) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={w.title} description={w.description} />
        <EmptyState
          title={o.emptyTitle}
          action={
            <div className="flex flex-wrap gap-2">
              <ButtonLink kind="main" href={`${base}/sort#upload`}>
                {o.upload}
              </ButtonLink>
              <ButtonLink href={`${base}/list#add`}>{o.addExpense}</ButtonLink>
            </div>
          }
        >
          {o.emptyText}
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={w.title} description={w.description} />
      <PeriodSwitch
        href={base}
        period={period}
        today={today}
        locale={locale}
        words={w.period}
      />

      <div className="flex flex-wrap items-center gap-3">
        {standing && (
          <Chip signal={SIGNAL[standing]} dot>
            {o.standing[standing]}
          </Chip>
        )}
        <p className="text-body-strong text-ink">{sentence}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiTile
          label={o.spent}
          value={money(total.spentMinor)}
          context={label}
        />
        <KpiTile
          label={o.forecast}
          value={money(total.totalMinor)}
          context={due.length > 0 ? due.join(" · ") : undefined}
        />
        <KpiTile
          label={o.budget}
          value={total.budgetMinor === null ? null : money(total.budgetMinor)}
          context={budgetContext}
          href={`${base}/budget?year=${period.year}`}
        />
      </div>

      {left && (
        <Card
          title={
            left.leftMinor >= 0
              ? fillWords(w.money.left, {
                  period: Label,
                  amount: money(left.leftMinor),
                })
              : fillWords(w.money.short, {
                  period: Label,
                  amount: money(-left.leftMinor),
                })
          }
          description={fillWords(w.money.sum, {
            in: money(left.inMinor),
            out: money(left.outMinor),
          })}
          aside={
            <ButtonLink href={`${base}/in?${periodQuery(period)}`}>
              {w.money.seeIn}
            </ButtonLink>
          }
        />
      )}

      {view.unsorted.length > 0 && (
        <Card
          title={countWords(view.unsorted.length, o.toSort)}
          description={
            unsortedMinor > 0
              ? fillWords(o.toSortAmount, { amount: money(unsortedMinor) })
              : undefined
          }
          aside={
            <ButtonLink kind="main" href={`${base}/sort`}>
              {o.toSortButton}
            </ButtonLink>
          }
        />
      )}

      {view.budgets.length === 0 && view.expenses.length > 0 && (
        <Card title={o.makeBudget} description={o.makeBudgetHelp}>
          <ActionForm
            action={makeBudgetAction.bind(null, member.store.slug, period.year)}
          >
            <SubmitButton
              variant={view.unsorted.length > 0 ? "secondary" : "primary"}
            >
              {o.makeBudget}
            </SubmitButton>
          </ActionForm>
        </Card>
      )}

      {lines.length > 0 && (
        <Card title={o.category}>
          <List label={o.category}>
            {lines.flatMap((line) => [
              <ListRow key={line.category}>
                <RowLead
                  title={w.categories[line.category]}
                  href={`${base}/list?${periodQuery(period)}&category=${line.category}`}
                  sub={`${o.forecast}: ${money(line.forecastMinor)}${line.budgetMinor === null ? "" : ` · ${o.budget}: ${money(line.budgetMinor)}`}`}
                />
                {line.budgetMinor !== null && line.budgetMinor > 0 && (
                  <span className="hidden w-40 md:block">
                    <MiniBar
                      share={line.forecastMinor / line.budgetMinor}
                      signal={SIGNAL[standingOf(line)]}
                    />
                  </span>
                )}
                {/* What is left of the category's budget for the period (D1011), as each item under it says. */}
                <RowFact
                  className="ml-auto min-w-48 text-right"
                  sub={
                    line.budgetMinor === null
                      ? o.noBudget
                      : leftWords(line.budgetMinor - line.spentMinor)
                  }
                >
                  {money(line.spentMinor)}
                </RowFact>
              </ListRow>,
              ...(itemsOf.get(line.category) ?? []).map((i) => (
                <ListRow key={i.id}>
                  <span className="min-w-0 flex-1 basis-56 pl-4 text-sm text-ink-2 wrap-anywhere">
                    {i.name}
                  </span>
                  {i.budgetMinor > 0 && (
                    <span className="hidden w-40 md:block">
                      <MiniBar
                        share={i.spentMinor / i.budgetMinor}
                        signal={i.leftMinor < 0 ? "danger" : "positive"}
                      />
                    </span>
                  )}
                  <RowFact
                    className="ml-auto min-w-48 text-right text-sm"
                    sub={leftWords(i.leftMinor)}
                  >
                    {money(i.spentMinor)}
                  </RowFact>
                </ListRow>
              )),
            ])}
          </List>
          <p className="mt-4 text-caption text-muted">{o.forecastHow}</p>
        </Card>
      )}

      {vendors.length > 0 && (
        <Card
          title={o.vendorsTitle}
          description={o.vendorsLead}
          aside={
            <ButtonLink href={`${base}/receipts`}>{o.seeReceipts}</ButtonLink>
          }
        >
          <List label={o.vendorsTitle}>
            {vendors.map((c) => (
              <ListRow key={c.vendor}>
                <RowLead title={VENDOR_NAMES[c.vendor]} />
                <RowFact className="ml-auto text-right">
                  {c.spend
                    ? spendWords(c.spend, locale, lang, o)
                    : o.vendorNone}
                </RowFact>
              </ListRow>
            ))}
          </List>
        </Card>
      )}

      {view.regulars.some((r) => r.running) && (
        <Card
          title={fillWords(o.regularMonthly, {
            amount: money(view.regularMonthlyMinor),
          })}
          description={late > 0 ? countWords(late, o.regularLate) : undefined}
          aside={
            <ButtonLink href={`${base}/regular`}>{o.seeRegular}</ButtonLink>
          }
        />
      )}
    </div>
  );
}
