import { AdminLink } from "@/components/admin/ui/link";

import { formatCount } from "@/lib/analytics-core";
import { formatAmount } from "@/lib/analytics-format";
import { adminDate } from "@/lib/admin-date";
import { countWords, fillWords } from "@/lib/admin-fill";
import type { AnalyticsMessages } from "@/lib/admin-messages/analytics.en";
import type { SiteAnalyticsMessages } from "@/lib/admin-messages/site-analytics.en";
import type { LiveFigures } from "@/server/analytics-live";

import { DataTable, type Column } from "./data-table";
import { KpiCard, type KpiCardProps } from "./kpi-card";

/** A country's name in the admin's language; the code itself when the runtime does not know it. */
function countryName(code: string, locale: string, unknown: string): string {
  if (!/^[A-Z]{2}$/.test(code)) return unknown;
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * The Live page's body (wave 8 unit C, D347): who is in the store now, today so far, carts and checkouts in progress, and where the
 * visitors are by country (a visit keeps no place finer than that, so there is no map). Without visit counting the visitor figures say
 * what is missing and link to switching it on, never a zero. A website (D1026) shows who joined the list and who asked in place of the orders, and
 * the pages today's visitors came in on. Presentational: the page reads `liveFigures()` and hands them in.
 */
/** `timeZone`: the store's, so the last update reads on the store's clock (D812). */
/** `site`: a website's words (D1026). */
export function LiveView({ base, locale, timeZone, live, words, site }: { base: string; locale: string; timeZone: string; live: LiveFigures; words: AnalyticsMessages; site: SiteAnalyticsMessages["live"] }) {
  const w = words.live;
  const off = { text: w.countingOff, action: { label: w.countingLink, href: `${base}/analytics/settings#visits` } };
  const visitorCard = (label: string, value: number | null, help: string, emphasis = false): KpiCardProps =>
    value === null ? { label, value: null, state: "missing", missing: off, help } : { label, value: formatCount(value), help, emphasis };
  const visitors = [visitorCard(w.visitorsNow, live.visitorsNow, w.visitorsNowHelp, true), visitorCard(w.visitsToday, live.visitsToday, w.visitsTodayHelp)];
  // A website (D1026) has no orders, carts or checkouts: who joined the list and who asked take their place.
  const cards: KpiCardProps[] = live.site
    ? [
        ...visitors,
        { label: site.joined, value: formatCount(live.site.joined), help: site.joinedHelp },
        { label: site.enquiries, value: formatCount(live.site.enquiries), help: site.enquiriesHelp, emphasis: true },
      ]
    : [
        ...visitors,
        { label: w.ordersToday, value: formatCount(live.ordersToday), help: w.ordersTodayHelp, emphasis: true },
        {
          label: w.revenueToday,
          value: formatAmount(live.revenueTodayMinor, live.currency, locale),
          help: fillWords(w.revenueTodayHelp, { currency: live.currency }),
          hint: live.unconverted > 0 ? countWords(live.unconverted, w.unconverted, { n: formatCount(live.unconverted), currencies: live.missingCurrencies.join(", ") }) : undefined,
        },
        { label: w.carts, value: formatCount(live.cartsInUse), help: w.cartsHelp },
        { label: w.checkouts, value: formatCount(live.checkoutsInProgress), help: w.checkoutsHelp },
      ];
  const columns: Column<LiveFigures["byCountry"][number]>[] = [
    { key: "country", label: w.country, cell: (r) => countryName(r.code, locale, w.unknownCountry) },
    { key: "visitors", label: w.visitors, align: "right", cell: (r) => formatCount(r.visitors) },
  ];
  const pageColumns: Column<{ path: string; visitors: number }>[] = [
    { key: "page", label: site.page, cell: (r) => r.path },
    { key: "visitors", label: w.visitors, align: "right", cell: (r) => formatCount(r.visitors) },
  ];
  const time = adminDate(timeZone, live.at, "seconds", locale);
  return (
    <div className="flex flex-col gap-6" data-live>
      <p className="text-caption text-muted" aria-live="polite">
        {fillWords(w.updated, { time })}
      </p>
      {/* Round 53 (D798): on a phone visit counting is said once, above the figures, which share one card two by two. */}
      {live.counting ? null : (
        <div className="flex items-center justify-between gap-3 rounded-panel bg-card p-4 sm:hidden">
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-body text-ink">{w.phone.off}</span>
            <span className="text-caption text-ink-2">{w.phone.offSub}</span>
          </span>
          <AdminLink href={off.action.href} className="inline-flex min-h-10 shrink-0 items-center rounded-full border border-line px-4 text-sm text-ink no-underline">
            {w.phone.turnOn}
          </AdminLink>
        </div>
      )}
      <div className={`grid grid-cols-2 gap-px overflow-hidden rounded-panel border border-line bg-line sm:gap-3 sm:overflow-visible sm:rounded-none sm:border-0 sm:bg-transparent ${live.site ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
        {cards.map((c) => (
          <KpiCard key={c.label} {...c} phoneCompact />
        ))}
      </div>
      {live.counting ? (
        <div className="space-y-2">
          <h2 className="text-title text-ink">{w.countriesTitle}</h2>
          {live.byCountry.length === 0 ? (
            <p className="text-sm text-muted">{w.noVisitors}</p>
          ) : (
            <DataTable caption={w.countriesCaption} columns={columns} rows={live.byCountry} rowKey={(r) => r.code} exportable={false} exportReason="live.countries" />
          )}
        </div>
      ) : null}
      {live.counting && live.site ? (
        <div className="space-y-2">
          <h2 className="text-title text-ink">{site.pagesTitle}</h2>
          {live.site.pages.length === 0 ? (
            <p className="text-sm text-muted">{site.noPages}</p>
          ) : (
            <DataTable caption={site.pagesCaption} columns={pageColumns} rows={live.site.pages} rowKey={(r) => r.path} exportable={false} exportReason="live.pages" />
          )}
        </div>
      ) : null}
    </div>
  );
}
