import { Tv } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";

import { Stat, StatGrid } from "@/components/admin/overview-parts";
import { PhoneRow, PhoneRows } from "@/components/admin/phone-row";
import { ButtonLink, Card, EmptyState, List, ListRow, PageHeader, RowFact, RowLead } from "@/components/admin/ui";
import { ShareBar } from "@/components/admin/ui/bars";
import { adminDate, PLATFORM_TIME_ZONE } from "@/lib/admin-date";
import { countWords, fillWords } from "@/lib/admin-fill";
import { ADMIN_LANG_FACTS, adminLangOf } from "@/lib/admin-lang";
import { formatMoney } from "@/lib/money";
import { payoutFlagged } from "@/lib/payouts";
import { share, type CurrencyFigure, type MovementFigure, type PlanSummary } from "@/lib/plan-analytics";
import { OwnerChannelsCard, OwnerCohortsCard, PlatformAdsCard } from "@/components/admin/platform-owner-analytics";
import { platformAdConnections, platformAdConversionCounts } from "@/server/platform-ad-conversions";
import { platformCan, requirePlatformReader } from "@/server/auth";
import { listPlatformSpend, platformChannels, platformOwnerCohorts } from "@/server/platform-channels";
import { planAnalytics } from "@/server/plan-analytics";
import { platformBooksState, storesWithBooks } from "@/server/platform-books";
import { platformPayoutsView, type PlatformPayoutRow } from "@/server/platform-payouts";
import { platformBriefingSetting, platformSnapshot } from "@/server/platform-briefing";
import { BRIEFING_KINDS, monthOf, TARGET_METRICS } from "@/lib/platform-briefing";
import { platformSalesView } from "@/server/platform-sales";
import { platformCostsView } from "@/server/platform-costs";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import type { SalesMonth } from "@/lib/platform-sales";
import { addCalendarDays, todayIn } from "@/lib/work-dates";
import { CONSOLE_WORDS } from "@/lib/admin-words/console";
import { FINANCE_WORDS } from "@/lib/admin-words/finance";
import { MARKETING_WORDS } from "@/lib/admin-words/marketing";
import { PLATFORM_WORDS } from "@/lib/admin-words/platform";
import { REPORTS_WORDS } from "@/lib/admin-words/reports";
import { TV_BOARD_WORDS } from "@/lib/admin-words/tv-board";

import { postBooksAction, readSalesAction, removePlatformSpendAction, savePlatformSpendAction, setBooksStoreAction, setBriefingAction, setTargetAction } from "./actions";

export const metadata: Metadata = { title: "Plan analytics" };

const PERIODS = [30, 90, 365] as const;

/**
 * Analytics of Kaizena Flow's plans (C2 of `docs/platform-parity-plan.md`, D470): what the stores' plans earn every month, how that moved,
 * and the way from an application to a paying store. Homer reads the first row; Lisa chooses the period, reads each plan and the test mode.
 */
export default async function PlanAnalyticsPage({ searchParams }: PageProps<"/admin/platform/plans/analytics">) {
  await connection();
  const admin = await requirePlatformReader();
  const lang = adminLangOf(admin.adminLocale);
  const locale = ADMIN_LANG_FACTS[lang].locale;
  const w = CONSOLE_WORDS[lang].planAnalytics;
  const asked = Number((await searchParams).days);
  const days = (PERIODS as readonly number[]).includes(asked) ? asked : 30;
  const year = new Date().getUTCFullYear();
  // Where owners come from and what they are worth (C2, D522): the period's days in Oslo, to tomorrow.
  const todayOslo = todayIn(PLATFORM_TIME_ZONE);
  const tomorrow = addCalendarDays(todayOslo, 1);
  const periodFrom = addCalendarDays(tomorrow, -days);
  const [cohorts, channels, spend, adCounts, adConnections] = await Promise.all([
    platformOwnerCohorts(),
    platformChannels(periodFrom, tomorrow),
    listPlatformSpend(periodFrom, tomorrow),
    platformAdConversionCounts(),
    platformAdConnections(),
  ]);
  const [a, sales, books, bookStores, payouts, snapshot, briefing] = await Promise.all([
    planAnalytics(days),
    platformSalesView(year),
    platformBooksState(),
    storesWithBooks(),
    platformPayoutsView(year),
    platformSnapshot(),
    platformBriefingSetting(),
  ]);
  // Sales against the costs of the business whose books hold Kaizena Flow's money (D954): its Expenses, beside the live sales just read.
  const costs = await platformCostsView(year, sales.live.months);
  const cw = w.costs;
  const tw = PLATFORM_WORDS[lang].briefing;
  const thisMonth = monthOf(snapshot.today);
  const monthLabel = new Date(`${thisMonth}T12:00:00Z`).toLocaleDateString(locale, { month: "long", year: "numeric", timeZone: "UTC" });
  const currencies = [...new Set([...snapshot.mrr.map((m) => m.currency), ...snapshot.sales.map((x) => x.currency), "NOK"])];
  const sw = w.sales;
  const bw = w.books;
  const pw = w.payouts;
  const fw = FINANCE_WORDS[lang].payouts;
  const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(locale, { dateStyle: "medium", timeZone: "UTC" });
  // Kaizena Flow's own payouts (D509): newest first, each a link to what it carried.
  const payoutsTable = (rows: PlatformPayoutRow[]) => (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[36rem] border-collapse text-sm">
        <thead>
          <tr className="border-b border-line text-muted">
            <th scope="col" className="px-3 py-2 text-left font-normal">
              {pw.arrives}
            </th>
            <th scope="col" className="px-3 py-2 text-left font-normal">
              {pw.status}
            </th>
            <th scope="col" className={`${cell} font-normal`}>
              {pw.amount}
            </th>
            <th scope="col" className={`${cell} font-normal`}>
              {pw.fees}
            </th>
            <th scope="col" className={`${cell} font-normal`}>
              {pw.sales}
            </th>
            <th scope="col" className="px-3 py-2 text-left font-normal">
              {pw.reconciliation}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((p) => (
            <tr key={p.id}>
              <th scope="row" className="px-3 py-2 text-left font-normal whitespace-nowrap">
                <a href={`/admin/platform/plans/analytics/payouts/${p.id}`} className="underline underline-offset-2 hover:text-ink">
                  {day(p.arrivalOn)}
                </a>
              </th>
              <td className="px-3 py-2 whitespace-nowrap">{fw.status[p.status]}</td>
              <td className={cell}>{formatMoney(p.amountMinor, p.currency, locale)}</td>
              <td className={cell}>{p.feeMinor === 0 ? "" : formatMoney(p.feeMinor, p.currency, locale)}</td>
              <td className={cell}>{p.sales === 0 ? "" : p.sales}</td>
              <td className={`px-3 py-2 whitespace-nowrap ${payoutFlagged(p.state) ? "text-danger-text" : "text-ink-2"}`}>
                {p.status === "paid" ? (p.state === "untied" ? pw.untied : fw.states[p.state]) : ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  const monthName = (month: string) => new Date(`${month}-01T12:00:00Z`).toLocaleDateString(locale, { month: "long", timeZone: "UTC" });
  const cell = "px-3 py-2 text-right tabular-nums whitespace-nowrap";
  // What Kaizena Flow sold (D507): a month a row, each currency apart, the year's totals at the foot.
  const salesTable = (months: SalesMonth[], totals: SalesMonth[]) => {
    // Only the columns with something in the year; a nought is left blank.
    const columns = (
      [
        [sw.plans, (m: SalesMonth) => m.byKind.plan],
        [sw.themes, (m: SalesMonth) => m.byKind.theme],
        [sw.domains, (m: SalesMonth) => m.byKind.domain],
        [sw.other, (m: SalesMonth) => m.byKind.other],
        [sw.vat, (m: SalesMonth) => m.vat],
        [sw.total, (m: SalesMonth) => m.total],
        [sw.credited, (m: SalesMonth) => m.credited],
      ] as const
    ).filter(([, of], i) => i === 5 || totals.some((t) => of(t) !== 0));
    const amount = (v: number, currency: string) => (v === 0 ? "" : formatMoney(v, currency, locale));
    return (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[32rem] border-collapse text-sm">
          <thead>
            <tr className="border-b border-line text-muted">
              <th scope="col" className="px-3 py-2 text-left font-normal">
                {sw.month}
              </th>
              {columns.map(([h]) => (
                <th key={h} scope="col" className={`${cell} font-normal`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {months.map((m) => (
              <tr key={`${m.month}-${m.currency}`}>
                <th scope="row" className="px-3 py-2 text-left font-normal">
                  {monthName(m.month)}
                </th>
                {columns.map(([h, of]) => (
                  <td key={h} className={cell}>
                    {amount(of(m), m.currency)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t-2 border-line font-medium">
            {totals.map((t) => (
              <tr key={t.currency}>
                <th scope="row" className="px-3 py-2 text-left">
                  {sw.year}
                </th>
                {columns.map(([h, of]) => (
                  <td key={h} className={cell}>
                    {amount(of(t), t.currency)}
                  </td>
                ))}
              </tr>
            ))}
          </tfoot>
        </table>
      </div>
    );
  };
  const money = (list: CurrencyFigure[]) => (list.length === 0 ? formatMoney(0, "NOK", locale) : list.map((f) => formatMoney(f.mrrMinor, f.currency, locale)).join(" · "));
  // The tile's figure: each currency on a line of its own, in whole units (the lines below keep the øre).
  const whole = (f: CurrencyFigure) => formatMoney(Math.round(f.mrrMinor / 100) * 100, f.currency, locale, { decimals: "hide_whole" });
  const tile = (list: CurrencyFigure[]) =>
    list.length === 0 ? (
      formatMoney(0, "NOK", locale, { decimals: "hide_whole" })
    ) : (
      <span className="flex flex-col">
        {list.map((f) => (
          <span key={f.currency} className="whitespace-nowrap">
            {whole(f)}
          </span>
        ))}
      </span>
    );
  const moved = (list: MovementFigure[]) => list.filter((m) => m.count > 0);
  const since = a.since ? adminDate(PLATFORM_TIME_ZONE, a.since, "day", lang) : null;

  // Round 66 (D835): on a phone the four figures are a compact strip, their explanations from sm up.
  const summary = (s: PlanSummary) => (
    <div className="max-sm:[&>div]:gap-2 max-sm:[&>div>*]:gap-0.5 max-sm:[&>div>*]:p-3 max-sm:[&_.text-caption]:hidden max-sm:[&_.text-metric]:text-title">
    <StatGrid>
      <Stat label={w.mrr} value={tile(s.mrr)} sub={w.mrrSub} />
      <Stat label={w.paying} value={s.paying} sub={s.late > 0 ? fillWords(w.late, { n: s.late }) : undefined} />
      <Stat label={w.trialing} value={s.trialing} />
      <Stat label={w.cancelling} value={s.cancelling} sub={w.cancellingSub} />
    </StatGrid>
    </div>
  );

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={w.title}
        description={
          <>
            <span className="sm:hidden">{w.phoneLead}</span>
            <span className="max-sm:hidden">{w.description}</span>
          </>
        }
        actions={
          <ButtonLink href="/admin/platform/plans/tv" icon={<Tv aria-hidden className="size-4" />}>
            {TV_BOARD_WORDS[lang].showOnTv}
          </ButtonLink>
        }
      />

      <nav aria-label={w.period} className="flex flex-wrap gap-2">
        {PERIODS.map((d) => (
          <a
            key={d}
            href={`/admin/platform/plans/analytics?days=${d}`}
            aria-current={d === a.days ? "page" : undefined}
            className={`inline-flex min-h-10 items-center rounded-pill border px-4 text-sm ${d === a.days ? "border-ink bg-ink text-canvas" : "border-edge bg-card hover:bg-sunken"}`}
          >
            {fillWords(w.days, { n: d })}
          </a>
        ))}
      </nav>

      <section aria-labelledby="live-heading" className="flex flex-col gap-4">
        <h2 id="live-heading" className="text-title text-ink">
          {w.live}
        </h2>
        {summary(a.live)}
      </section>

      {/* Round 66 (D835): on a phone each report is a row of one card, opening it; from sm up the cards as before. */}
      <PhoneRows className="sm:gap-8">
      {/* Targets and the morning briefing (D513): this month's targets, their progress, and the briefing's setting. */}
      <PhoneRow flat title={`${tw.targetsTitle} · ${monthLabel}`} change={w.phoneOpen} done={w.phoneClose}>
      <Card title={`${tw.targetsTitle} · ${monthLabel}`} description={tw.targetsDescription}>
        <div className="flex flex-col gap-4">
          {snapshot.targets.length === 0 ? (
            <p className="text-sm text-muted">{tw.noTargets}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {snapshot.targets.map(({ target, progress }) => (
                <li key={target.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm">
                  <span>
                    {tw.metrics[target.metric]}
                    {target.currency ? ` (${target.currency})` : ""} · {tw.status[progress.status]}
                  </span>
                  <span className="tabular-nums text-ink-2">
                    {target.currency ? formatMoney(progress.actual, target.currency, locale) : progress.actual} / {target.currency ? formatMoney(target.targetValue, target.currency, locale) : target.targetValue} ({progress.pct} %)
                  </span>
                </li>
              ))}
            </ul>
          )}
          <ActionForm action={setTargetAction} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="month" value={thisMonth} />
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-ink-2">{tw.targetMetric}</span>
              <select name="metric" className="min-h-10 rounded-lg border border-edge bg-card px-3 text-sm">
                {TARGET_METRICS.map((m) => (
                  <option key={m} value={m}>
                    {tw.metrics[m]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-ink-2">{tw.targetCurrency}</span>
              <select name="currency" className="min-h-10 rounded-lg border border-edge bg-card px-3 text-sm" defaultValue={currencies[0]}>
                {currencies.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-ink-2">{tw.targetValue}</span>
              <input name="value" inputMode="decimal" required className="min-h-10 w-36 rounded-lg border border-edge bg-card px-3 text-sm tabular-nums" />
            </label>
            <SubmitButton variant="secondary">{tw.saveTarget}</SubmitButton>
            <span className="text-sm text-muted">{tw.removeHint}</span>
          </ActionForm>
          <ActionForm action={setBriefingAction} className="flex flex-wrap items-end gap-3 border-t border-edge pt-4">
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-ink-2">{tw.setting}</span>
              <select name="briefing" defaultValue={briefing.kind} className="min-h-10 rounded-lg border border-edge bg-card px-3 text-sm">
                {BRIEFING_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k === "off" ? tw.off : tw[k]}
                  </option>
                ))}
              </select>
            </label>
            <SubmitButton variant="secondary">{bw.save}</SubmitButton>
          </ActionForm>
        </div>
      </Card>
      </PhoneRow>

      <PhoneRow flat title={fillWords(w.funnelTitle, { n: a.days })} change={w.phoneOpen} done={w.phoneClose}>
      <Card title={fillWords(w.funnelTitle, { n: a.days })} description={w.funnelDescription}>
        <div className="flex flex-col gap-3">
          {(
            [
              [w.asked, a.funnel.asked],
              [w.approved, a.funnel.approved],
              [w.opened, a.funnel.opened],
              [w.payingStep, a.funnel.paying],
            ] as const
          ).map(([label, n]) => (
            <ShareBar key={label} label={label} figure={n} share={(share(n, a.funnel.asked) ?? 0) / 100} signal="positive" />
          ))}
        </div>
      </Card>
      </PhoneRow>

      <PhoneRow flat title={fillWords(w.channels.title, { n: days })} change={w.phoneOpen} done={w.phoneClose}>
      <OwnerChannelsCard
        days={days}
        currency={channels.currency}
        rows={channels.rows}
        spend={spend}
        canWrite={platformCan(admin, "plans")}
        today={todayOslo}
        locale={locale}
        words={w}
        channelNames={REPORTS_WORDS[lang].channels}
        save={savePlatformSpendAction}
        remove={removePlatformSpendAction}
      />
      </PhoneRow>

      {/* Sign-ups and first paid plans as ad conversions (C2, D523), connected in Kaizena Flow's store. */}
      <PhoneRow flat title={w.ads.title} change={w.phoneOpen} done={w.phoneClose}>
      <PlatformAdsCard
        counts={adCounts}
        connected={adConnections.on}
        connectHref={adConnections.houseSlug ? `/admin/${adConnections.houseSlug}/ads` : null}
        words={w}
        platformNames={MARKETING_WORDS[lang].ads.platforms}
      />
      </PhoneRow>

      <PhoneRow flat title={w.owners.title} change={w.phoneOpen} done={w.phoneClose}>
      <OwnerCohortsCard currency={cohorts.currency} rows={cohorts.rows} locale={locale} words={w} />
      </PhoneRow>

      <PhoneRow flat title={fillWords(w.movesTitle, { n: a.days })} change={w.phoneOpen} done={w.phoneClose}>
      <Card title={fillWords(w.movesTitle, { n: a.days })} description={since ? fillWords(w.movesSince, { date: since }) : w.movesNone}>
        {moved(a.moves.live).length === 0 ? (
          <p className="text-sm text-muted">{w.noMoves}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {moved(a.moves.live).map((m) => (
              <li key={m.kind} className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm">
                <span>
                  {w.kinds[m.kind]} · {m.count}
                </span>
                <span className="tabular-nums text-ink-2">
                  {m.byCurrency.map((c) => `${c.deltaMinor > 0 ? "+" : ""}${formatMoney(c.deltaMinor, c.currency, locale)}`).join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      </PhoneRow>

      <PhoneRow flat title={w.byPlanTitle} change={w.phoneOpen} done={w.phoneClose}>
      <Card title={w.byPlanTitle} description={w.byPlanDescription}>
        {a.live.byPlan.length === 0 ? (
          <p className="text-sm text-muted">{w.noPlans}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {a.live.byPlan.map((p) => (
              <li key={p.plan} className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm">
                <span>
                  {p.plan} · {countWords(p.stores, w.stores)}
                </span>
                <span className="tabular-nums text-ink-2">{money(p.mrr)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      </PhoneRow>

      <PhoneRow flat title={fillWords(sw.title, { year })} change={w.phoneOpen} done={w.phoneClose}>
      <Card title={fillWords(sw.title, { year })} description={sw.description}>
        <div className="flex flex-col gap-4">
          {sales.live.months.length === 0 ? <p className="text-sm text-muted">{sw.none}</p> : salesTable(sales.live.months, sales.live.totals)}
          {sales.test.months.length > 0 && (
            <details>
              <summary className="w-fit cursor-pointer text-sm text-muted underline underline-offset-2">{sw.testTitle}</summary>
              <div className="mt-2">{salesTable(sales.test.months, sales.test.totals)}</div>
            </details>
          )}
          <ActionForm action={readSalesAction} className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="year" value={year} />
            <SubmitButton variant="secondary">{sw.read}</SubmitButton>
            <span className="text-sm text-muted">{sw.readHelp}</span>
          </ActionForm>
          {/* In the books (D508): which business's books hold this money, how much of it is there, and a press to post now. */}
          <section aria-labelledby="books-heading" className="flex flex-col gap-3 border-t border-edge pt-4">
            <h3 id="books-heading" className="text-body-strong text-ink">
              {bw.title}
            </h3>
            <p className="max-w-prose text-sm text-muted">{bw.help}</p>
            <ActionForm action={setBooksStoreAction} className="flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-ink-2">{bw.store}</span>
                <select name="storeId" defaultValue={books.books?.storeId ?? ""} className="min-h-10 max-w-80 rounded-lg border border-edge bg-card px-3 text-sm">
                  <option value="">{bw.noStore}</option>
                  {bookStores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name === s.legalName ? s.name : `${s.name} (${s.legalName})`}
                    </option>
                  ))}
                </select>
              </label>
              <SubmitButton variant="secondary">{bw.save}</SubmitButton>
            </ActionForm>
            {books.books &&
              (books.books.bookId ? (
                <>
                  <p className="text-sm text-ink-2">
                    {fillWords(bw.state, { posted: books.posted, sales: books.sales, payoutsPosted: books.payoutsPosted, payouts: books.payouts, name: books.books.name })}
                  </p>
                  <ActionForm action={postBooksAction} className="flex flex-wrap items-center gap-3">
                    <SubmitButton variant="secondary">{bw.post}</SubmitButton>
                    <span className="text-sm text-muted">{bw.postHelp}</span>
                  </ActionForm>
                </>
              ) : (
                <p className="text-sm text-muted">{fillWords(bw.noBook, { name: books.books.name })}</p>
              ))}
          </section>
        </div>
      </Card>
      </PhoneRow>

      <PhoneRow flat title={fillWords(cw.title, { year })} change={w.phoneOpen} done={w.phoneClose}>
      <Card title={fillWords(cw.title, { year })} description={costs ? fillWords(cw.description, { store: costs.store.name }) : undefined}>
        {!costs ? (
          <EmptyState compact title={cw.none} />
        ) : (
          <div className="flex flex-col gap-4">
            <p className="text-body-strong text-ink">
              {fillWords(costs.total.leftMinor >= 0 ? cw.sentence : cw.short, {
                year,
                sold: formatMoney(costs.total.soldMinor, costs.currency, locale),
                spent: formatMoney(costs.total.spentMinor, costs.currency, locale),
                left: formatMoney(Math.abs(costs.total.leftMinor), costs.currency, locale),
              })}
            </p>
            <List label={fillWords(cw.title, { year })}>
              {[...costs.months].reverse().map((m) => (
                <ListRow key={m.month}>
                  <RowLead
                    title={<span className="first-letter:uppercase">{monthName(m.month)}</span>}
                    sub={`${cw.sold} ${formatMoney(m.soldMinor, costs.currency, locale)} · ${cw.spent} ${formatMoney(m.spentMinor, costs.currency, locale)}`}
                  />
                  <RowFact className="ml-auto text-right" sub={cw.left}>
                    <span className={m.leftMinor < 0 ? "text-danger-text" : undefined}>{formatMoney(m.leftMinor, costs.currency, locale)}</span>
                  </RowFact>
                </ListRow>
              ))}
            </List>
          </div>
        )}
      </Card>
      </PhoneRow>

      <PhoneRow flat last title={fillWords(pw.title, { year })} change={w.phoneOpen} done={w.phoneClose}>
      <Card title={fillWords(pw.title, { year })} description={pw.description}>
        <div className="flex flex-col gap-4">
          {payouts.live.length === 0 ? <p className="text-sm text-muted">{pw.none}</p> : payoutsTable(payouts.live)}
          {payouts.test.length > 0 && (
            <details>
              <summary className="w-fit cursor-pointer text-sm text-muted underline underline-offset-2">{pw.testTitle}</summary>
              <div className="mt-2">{payoutsTable(payouts.test)}</div>
            </details>
          )}
        </div>
      </Card>
      </PhoneRow>
      </PhoneRows>

      {(a.test.paying > 0 || a.test.trialing > 0) && (
        <section aria-labelledby="test-heading" className="flex flex-col gap-4">
          <h2 id="test-heading" className="text-title text-ink">
            {w.test}
          </h2>
          <p className="text-sm text-muted">{w.testText}</p>
          {summary(a.test)}
        </section>
      )}
    </div>
  );
}
