import type { Metadata } from "next";
import { Suspense } from "react";

import { AnalyticsHeader } from "@/components/admin/analytics/analytics-header";
import { SiteOverviewView, siteLead } from "@/components/admin/analytics/site-overview-view";
import { ExportScope } from "@/components/admin/analytics/export-scope";
import { AnswerSection, ChartsSection, SalesPerDaySection, SectionSkeleton, SeeMoreSection, type OverviewFrame } from "@/components/admin/analytics/overview-sections";
import { moneyLines, moneyWriter, noSales } from "@/components/admin/analytics/overview-text";
import { staffStoreHref } from "@/lib/paths";
import { fillWords } from "@/lib/admin-fill";
import { CARD_CLASS } from "@/components/admin/ui";
import { AlertsStream, ChannelsStream, DiagnosisStream, ForecastStream, FunnelStream, ProductsStream, TargetStream, type StreamProps } from "@/components/admin/analytics/overview-streams";
import { queryText } from "@/lib/analytics-export";
import { analyticsWords } from "@/lib/analytics-words";
import { areaTexts } from "@/lib/admin-area";
import { ANALYTICS_EXPORT_WORDS } from "@/lib/admin-words/analytics-export";
import { ANALYTICS_WORDS } from "@/lib/admin-words/analytics";
import { SITE_ANALYTICS_WORDS } from "@/lib/admin-words/site-analytics";
import { featureOn } from "@/lib/store-features";
import { AdminTextScope } from "@/components/admin/admin-text";
import { analyticsContext, type AnalyticsContext } from "@/server/analytics-context";
import { siteOverview } from "@/server/analytics-site";
import { analyticsCaptions } from "@/server/analytics-say";
import { overviewReads } from "@/server/analytics-overview-reads";
import { overviewHead } from "@/server/analytics-totals";
import { sessionTotals } from "@/server/analytics-traffic-data";

export const metadata: Metadata = { title: "Analytics" };

/** Round 3 (D603): the figures the page leads with, those of them that have a value. */
const HEADLINE = ["netRevenue", "orders", "aov", "newCustomers"] as const;

/**
 * The store's first screen of analytics (D152): are we making money, why are sales moving, is there anything to act on today.
 *
 * The page itself reads only the first screen (the figures, the cards and the net revenue and profit charts: `overviewHead()`, with the
 * visits it needs as one cheap read of the sessions) and draws it as soon as that is in. Every other section is an async component in
 * its own `<Suspense>`, reading its own data side by side with the rest, so none waits for one it does not need and a slow one never
 * holds the page back (docs/analytics.md). What two sections both read (the daily history, the funnel's and the channels' reports,
 * which the diagnosis uses too) is read once, through `reads`.
 */
export default async function AnalyticsOverviewPage({ params, searchParams }: PageProps<"/admin/[store]/analytics">) {
  const query = await searchParams;
  const ctx = await analyticsContext((await params).store, query);
  // Sales analytics are part of the online shop (D178 step 5); a website's Overview is its visitors, enquiries and sign-ups (D1026).
  if (!featureOn(ctx.store, "shop")) return <SiteOverviewPage ctx={ctx} />;
  const { store, now } = ctx;

  const data = await overviewHead(store, query, now, { sessions: (period) => sessionTotals(store, period), settings: ctx.settings });

  const frame: OverviewFrame = { base: ctx.base, currency: data.currency, locale: store.markets[0]?.locale ?? "en", isOwner: ctx.owner, params: data.params };
  const stream: StreamProps = { ctx, frame, reads: overviewReads(store, now, ctx.settings) };
  const w = analyticsWords().overview;
  const loading = w.loading;

  return (
    <AdminTextScope texts={areaTexts(ctx.lang, { analyticsExport: ANALYTICS_EXPORT_WORDS })}>
    <ExportScope base={ctx.base} query={queryText(query)} owner={ctx.owner} canExport={ctx.canExport} captions={analyticsCaptions(ctx.lang)}>
      <div className="flex flex-col gap-8">
        {/* Round 3 (D603): the answer in a sentence, the period as one button, then what needs doing, four figures, the chart and what sells;
            every other figure and section is one fold away. */}
        <AnalyticsHeader ctx={ctx} path="/analytics" title={w.answerTitle} lead={moneyLines(data, moneyWriter(data.currency, frame.locale))[0]} compact />
        <Suspense fallback={<SectionSkeleton kind="alerts" label={loading.alerts} />}>
          <AlertsStream {...stream} />
        </Suspense>
        <AnswerSection frame={frame} data={data} visitCounting={store.visitCounting} pick={HEADLINE} />
        {/* The chart beside what is not set up yet: the chart is drawn at a size its labels read at. */}
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <SalesPerDaySection frame={frame} data={data} />
          <SeeMoreSection
            frame={frame}
            data={data}
            visitCounting={store.visitCounting}
            testStore={store.paymentsOn && store.paymentsTest ? staffStoreHref(store) : null}
          />
        </div>
        <Suspense fallback={null}>
          <TargetStream {...stream} quiet />
        </Suspense>
        {/* Nothing sold in the period (D941): no list of best sellers to read, so none is asked for or drawn. */}
        {!noSales(data.current) && (
          <Suspense fallback={<SectionSkeleton kind="products" label={loading.products} />}>
            <ProductsStream {...stream} />
          </Suspense>
        )}
        <details className={`group px-5 py-4 ${CARD_CLASS}`}>
          <summary className="cursor-pointer">
            <span className="text-title text-ink">{w.everything}</span>
            <span className="mt-1 block text-caption text-muted">{w.everythingSub}</span>
          </summary>
          <div className="mt-6 flex flex-col gap-8">
            <AnswerSection frame={frame} data={data} visitCounting={store.visitCounting} />
            <Suspense fallback={<SectionSkeleton kind="why" label={loading.why} />}>
              <DiagnosisStream {...stream} />
            </Suspense>
            <ChartsSection frame={frame} data={data} />
            <Suspense fallback={<SectionSkeleton kind="funnel" label={loading.funnel} />}>
              <FunnelStream {...stream} />
            </Suspense>
            <Suspense fallback={<SectionSkeleton kind="channels" label={loading.channels} />}>
              <ChannelsStream {...stream} />
            </Suspense>
            <Suspense fallback={<SectionSkeleton kind="forecast" label={loading.forecast} />}>
              <ForecastStream {...stream} />
            </Suspense>
          </div>
        </details>
        <p className="text-xs text-muted">{fillWords(w.footer, { currency: data.currency })}</p>
      </div>
    </ExportScope>
    </AdminTextScope>
  );
}

/** A website's Overview (D1026): what its visitors led to, as enquiries and sign-ups, with the period picker and the comparison. */
async function SiteOverviewPage({ ctx }: { ctx: AnalyticsContext }) {
  const site = await siteOverview(ctx.store, ctx.params);
  const w = SITE_ANALYTICS_WORDS[ctx.lang].overview;
  return (
    <div className="flex flex-col gap-8">
      <AnalyticsHeader ctx={ctx} path="/analytics" title={w.title} lead={siteLead(site.current, w)} compact />
      <SiteOverviewView base={ctx.base} params={ctx.params} site={site} words={w} analytics={ANALYTICS_WORDS[ctx.lang]} />
    </div>
  );
}
