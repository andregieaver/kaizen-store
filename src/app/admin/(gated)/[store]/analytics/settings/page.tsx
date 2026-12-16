import type { Metadata } from "next";

import { AnalyticsHeader } from "@/components/admin/analytics/analytics-header";
import { ExportScope } from "@/components/admin/analytics/export-scope";
import { AnalyticsSettingsView } from "@/components/admin/analytics/settings-forms";
import { todayIn } from "@/lib/analytics-period";
import { storeExtensionOn } from "@/lib/extensions";
import { mainCurrency } from "@/lib/markets";
import { AdminTextScope } from "@/components/admin/admin-text";
import { analyticsWords } from "@/lib/analytics-words";
import { areaTexts } from "@/lib/admin-area";
import { ANALYTICS_EXPORT_WORDS } from "@/lib/admin-words/analytics-export";
import { analyticsContext } from "@/server/analytics-context";
import { analyticsCaptions } from "@/server/analytics-say";
import { analyticsSetupSummary } from "@/server/analytics-settings-data";
import { listPeriodTargets, listTargets } from "@/server/analytics-settings";
import { recordingsOpenNow } from "@/server/recordings-admin";
import { companyLookupSettings } from "@/server/company-lookup-settings";

import {
  backfillCostsAction,
  deletePeriodTargetAction,
  deleteTargetAction,
  saveAnalyticsSettingsAction,
  savePeriodTargetAction,
  saveTargetAction,
  saveCompanyLookupAction,
  setCompanyRecognitionAction,
  setHeatmapsAction,
  setRecordingsAction,
  setVisitCountingAction,
} from "./actions";

export const metadata: Metadata = { title: "Analytics settings" };

/**
 * What turns sales into profit and what is counted about visitors (D152, `docs/analytics.md`): the cost of goods, the fees and
 * costs the store cannot see, a customer's lifetime, monthly revenue targets and visit counting. The owner's alone (D158): any other
 * member is refused the page, as the navigation does not offer it. The page loads and the view draws.
 */
export default async function AnalyticsSettingsPage({ params }: PageProps<"/admin/[store]/analytics/settings">) {
  const ctx = await analyticsContext((await params).store, {}, "owner");
  const { store, settings, base, now } = ctx;
  const today = todayIn(now, store.timeZone);
  const [summary, targets, periodTargets, lookup] = await Promise.all([
    analyticsSetupSummary(store.id),
    listTargets(store.id, 60),
    listPeriodTargets(store.id, { from: today }),
    // Kaizena Flow's Leadfeeder connection (D890): platform-wide, so changed on Kaizena Flow's own store only, by its key's hint.
    store.house ? companyLookupSettings() : Promise.resolve(null),
  ]);
  const owner = ctx.owner;
  const w = analyticsWords().settings;
  return (
    <AdminTextScope texts={areaTexts(ctx.lang, { analyticsExport: ANALYTICS_EXPORT_WORDS })}>
    <ExportScope base={ctx.base} query="" owner={ctx.owner} canExport={ctx.canExport} captions={analyticsCaptions(ctx.lang)}>
      <div className="flex flex-col gap-6">
        <AnalyticsHeader
          ctx={ctx}
          path="/analytics/settings"
          title={w.title}
          description={
            <>
              <span className="max-sm:hidden">{w.description}</span>
              <span className="sm:hidden">{w.phone.lead}</span>
            </>
          }
          picker={false}
        />
        <AnalyticsSettingsView
          base={base}
          currency={mainCurrency(store)}
          locale={store.markets[0]?.locale ?? "en"}
          today={today}
          settings={settings}
          summary={summary}
          targets={targets}
          periodTargets={periodTargets}
          visitCounting={store.visitCounting}
          heatmaps={store.heatmaps}
          recordings={{
            on: store.recordings,
            share: store.recordingShare,
            mask: store.recordingMask,
            available: store.house || (await recordingsOpenNow()),
            privacyHref: `${base}/settings/legal`,
            assessmentHref: `${base}/analytics/recordings/assessment`,
          }}
          companies={{
            on: store.companyRecognition,
            // Company insight (D1031): a paid extension; without it the card says so and links to its page's offer.
            available: storeExtensionOn(store, "companies"),
            visitCounting: store.visitCounting,
            connectionHere: store.house,
            connection: lookup ? { keyHint: lookup.keyHint, accountId: lookup.accountId } : null,
            platformAdmin: Boolean(ctx.account.platformAdmin),
            pageHref: `${base}/analytics/companies`,
          }}
          actions={
            owner
              ? {
                  saveSettings: saveAnalyticsSettingsAction.bind(null, store.slug),
                  saveTarget: saveTargetAction.bind(null, store.slug),
                  deleteTarget: deleteTargetAction.bind(null, store.slug),
                  savePeriodTarget: savePeriodTargetAction.bind(null, store.slug),
                  deletePeriodTarget: deletePeriodTargetAction.bind(null, store.slug),
                  setVisitCounting: setVisitCountingAction.bind(null, store.slug),
                  setHeatmaps: setHeatmapsAction.bind(null, store.slug),
                  setRecordings: setRecordingsAction.bind(null, store.slug),
                  setCompanyRecognition: setCompanyRecognitionAction.bind(null, store.slug),
                  saveCompanyLookup: saveCompanyLookupAction.bind(null, store.slug),
                  backfillCosts: backfillCostsAction.bind(null, store.slug),
                }
              : null
          }
        />
      </div>
    </ExportScope>
    </AdminTextScope>
  );
}
