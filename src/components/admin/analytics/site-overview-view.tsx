import { change, changePoints, formatChange, formatCount, formatPercent, formatPoints, verdictOf } from "@/lib/analytics-core";
import { channelLabel } from "@/lib/analytics-channels";
import { bucketFor, type AnalyticsParams } from "@/lib/analytics-period";
import { countWords, fillWords } from "@/lib/admin-fill";
import type { AnalyticsMessages } from "@/lib/admin-messages/analytics.en";
import type { SiteAnalyticsMessages } from "@/lib/admin-messages/site-analytics.en";
import type { SiteOverview, SitePeriodFigures, SiteSource } from "@/server/analytics-site";
import { ButtonLink } from "@/components/admin/ui";

import { LineChart } from "./charts";
import { DataTable, type Column, type DeltaView } from "./data-table";
import { KpiCard, type KpiCardProps } from "./kpi-card";
import { AnalyticsSection, ChartCard } from "./section";

const share = (part: number | null, whole: number | null): number | null => (part === null || whole === null || whole === 0 ? null : part / whole);

/** A website's four figures (D1026, D1027): one shared card on a phone, four in a row on a wide screen. */
export function SiteFigures({ label, cards }: { label: string; cards: KpiCardProps[] }) {
  return (
    <section
      aria-label={label}
      className="grid grid-cols-2 gap-px overflow-hidden rounded-panel border border-line bg-line sm:gap-3 sm:overflow-visible sm:rounded-none sm:border-0 sm:bg-transparent lg:grid-cols-4"
    >
      {cards.map((c) => (
        <KpiCard key={c.label} {...c} phoneCompact />
      ))}
    </section>
  );
}

/** The words of the answer above the figures: "1,240 visitors brought 18 enquiries and 6 new on the list." */
export function siteLead(figures: SitePeriodFigures, w: SiteAnalyticsMessages["overview"]): string {
  const n = (count: number, words: { one: string; many: string }) => countWords(count, words, { n: formatCount(count) });
  const values = { enquiries: n(figures.enquiries, w.count.enquiries), joined: n(figures.joined, w.count.joined) };
  return figures.visitors === null ? fillWords(w.lead, values) : fillWords(w.leadVisitors, { ...values, visitors: n(figures.visitors, w.count.visitors) });
}

/**
 * A website's Overview (D1026): the period's visitors, enquiries, the share of visitors who asked and the list's new people against the
 * comparison, the visitors and enquiries per day, and which channels and landing pages brought the visitors who asked. Presentational: the
 * page reads `siteOverview()` and hands it in. Without visit counting the visitor figures say what is missing, never a zero.
 */
export function SiteOverviewView({ base, params, site, words, analytics }: { base: string; params: AnalyticsParams; site: SiteOverview; words: SiteAnalyticsMessages["overview"]; analytics: AnalyticsMessages }) {
  const w = words;
  const { current, comparison, counting } = site;
  const lastYear = params.compare.mode === "year";
  const off = { text: analytics.live.countingOff, action: { label: analytics.live.countingLink, href: `${base}/analytics/settings#visits` } };
  const against = (now: number | null, then: number | null | undefined, points = false): Pick<KpiCardProps, "deltaPrevious" | "deltaLastYear"> => {
    if (!comparison || now === null || then === null || then === undefined) return {};
    const view: DeltaView | null = points
      ? ((p) => (p === null ? null : { text: formatPoints(p), abs: p, verdict: verdictOf(p, "up") }))(changePoints(now, then))
      : ((d) => (d ? { text: formatChange(d), abs: d.abs, verdict: verdictOf(d.abs, "up") } : null))(change(now, then));
    return lastYear ? { deltaLastYear: view } : { deltaPrevious: view };
  };
  const visitorCard = (label: string, value: number | null, help: string, extra: Partial<KpiCardProps>): KpiCardProps =>
    value === null ? { label, value: null, state: "missing", missing: off, help } : { label, help, ...extra, value: extra.value ?? formatCount(value) };
  const rate = share(current.asked, current.visitors);
  const readOn = share(current.readOn, current.visitors);
  const cards: KpiCardProps[] = [
    visitorCard(w.visitors, current.visitors, w.visitorsHelp, {
      ...against(current.visitors, comparison?.visitors),
      ...(readOn === null ? {} : { hint: fillWords(w.readOn, { share: formatPercent(readOn, 0) }) }),
    }),
    { label: w.enquiries, value: formatCount(current.enquiries), help: w.enquiriesHelp, emphasis: true, ...against(current.enquiries, comparison?.enquiries) },
    visitorCard(w.rate, rate, w.rateHelp, { value: formatPercent(rate), ...against(rate, comparison ? share(comparison.asked, comparison.visitors) : null, true) }),
    { label: w.joined, value: formatCount(current.joined), help: w.joinedHelp, ...against(current.joined, comparison?.joined) },
  ];
  const per = w.per[bucketFor(params.period)];
  const sourceColumns = (label: string, cell: (r: SiteSource) => string): Column<SiteSource>[] => [
    { key: "key", label, cell },
    { key: "visitors", label: analytics.live.visitors, align: "right", cell: (r) => formatCount(r.visitors) },
    { key: "asked", label: w.asked, align: "right", cell: (r) => formatCount(r.asked) },
    { key: "rate", label: w.rate, align: "right", cell: (r) => formatPercent(share(r.asked, r.visitors)) },
  ];
  return (
    <div className="flex flex-col gap-8" data-site-overview>
      <SiteFigures label={analytics.overview.figuresLabel} cards={cards} />
      <ChartCard title={w.chartTitle}>
        <LineChart
          label={fillWords(w.chartLabel, { per })}
          labels={site.series.map((p) => p.label)}
          series={[
            ...(counting ? [{ key: "visitors", label: w.visitors, values: site.series.map((p) => p.visitors) }] : []),
            { key: "enquiries", label: w.enquiries, values: site.series.map((p) => p.enquiries) },
          ]}
          format={(v) => formatCount(v)}
          integer
          exportable={false}
          exportReason="site.series"
        />
      </ChartCard>
      {counting ? (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <AnalyticsSection id="site-channels" title={w.channelsTitle} description={w.channelsDescription} level={3}>
            <DataTable caption={w.channelsCaption} columns={sourceColumns(w.channel, (r) => channelLabel(r.key))} rows={site.channels} rowKey={(r) => r.key} empty={w.noVisits} exportable={false} exportReason="site.channels" />
          </AnalyticsSection>
          <AnalyticsSection id="site-pages" title={w.pagesTitle} description={w.pagesDescription} level={3}>
            <DataTable caption={w.pagesCaption} columns={sourceColumns(w.page, (r) => r.key)} rows={site.pages} rowKey={(r) => r.key} empty={w.noVisits} exportable={false} exportReason="site.pages" />
          </AnalyticsSection>
        </div>
      ) : null}
      <p className="flex flex-wrap items-center gap-3 text-sm text-muted">
        {w.more}
        <ButtonLink href={`${base}/analytics/traffic`}>{w.moreLink}</ButtonLink>
      </p>
    </div>
  );
}
