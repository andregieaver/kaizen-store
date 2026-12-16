import { Tv } from "lucide-react";
import type { Metadata } from "next";

import { AnalyticsHeader } from "@/components/admin/analytics/analytics-header";
import { LiveRefresh } from "@/components/admin/analytics/live-refresh";
import { LiveView } from "@/components/admin/analytics/live-view";
import { AdminTextScope } from "@/components/admin/admin-text";
import { ButtonLink } from "@/components/admin/ui";
import { analyticsContext } from "@/server/analytics-context";
import { LIVE_REFRESH_MS, liveFigures } from "@/server/analytics-live";
import { areaTexts } from "@/lib/admin-area";
import { ANALYTICS_WORDS } from "@/lib/admin-words/analytics";
import { ANALYTICS_EXPORT_WORDS } from "@/lib/admin-words/analytics-export";
import { SITE_ANALYTICS_WORDS } from "@/lib/admin-words/site-analytics";
import { TV_BOARD_WORDS } from "@/lib/admin-words/tv-board";

export const metadata: Metadata = { title: "Live" };

/**
 * Analytics → Live (wave 8 unit C, D347): the figures of `liveFigures()`, read on each request and again every 10 seconds while the tab is
 * shown (`LiveRefresh`). It has no period: it is always now and today. Show on a TV leads to the TV board (D1014), the same day on a wall.
 * Every store has it (D1026): a website's Live counts who joined the list and who asked in place of the orders.
 */
export default async function AnalyticsLivePage({ params, searchParams }: PageProps<"/admin/[store]/analytics/live">) {
  const ctx = await analyticsContext((await params).store, await searchParams);
  const words = ANALYTICS_WORDS[ctx.lang];
  const live = await liveFigures(ctx.store, ctx.now);
  return (
    <AdminTextScope texts={areaTexts(ctx.lang, { analyticsExport: ANALYTICS_EXPORT_WORDS })}>
      <div className="flex flex-col gap-8">
        <AnalyticsHeader ctx={ctx} path="/analytics/live" title={words.live.title} description={<><span className="sm:hidden">{words.live.phone.lead}</span><span className="max-sm:hidden">{words.live.description}</span></>} picker={false} showCompare={false}>
          <ButtonLink href={`${ctx.base}/analytics/tv`} icon={<Tv aria-hidden className="size-4" />}>
            {TV_BOARD_WORDS[ctx.lang].showOnTv}
          </ButtonLink>
        </AnalyticsHeader>
        <LiveView base={ctx.base} locale={ctx.locale} timeZone={ctx.store.timeZone} live={live} words={words} site={SITE_ANALYTICS_WORDS[ctx.lang].live} />
        <LiveRefresh every={LIVE_REFRESH_MS} />
      </div>
    </AdminTextScope>
  );
}
