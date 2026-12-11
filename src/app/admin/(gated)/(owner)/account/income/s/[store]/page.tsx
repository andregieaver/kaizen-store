import type { Metadata } from "next";

import { OverviewBody } from "@/components/admin/work/work-overview";
import { WorkOff } from "@/components/admin/work/work-off";
import { getWorkOverview } from "@/server/work-overview";
import { workReadiness } from "@/server/work-settings";
import { workBase } from "@/lib/work-paths";
import { requirePermission } from "@/server/permissions";
import { workWords } from "@/server/work-words";
import { HOME_WORDS } from "@/lib/admin-words/home";

export const metadata: Metadata = { title: "Income" };

/** Work (D122): what is unbilled, drafted and owed, what needs attention, and what is running. */
export default async function WorkPage({ params }: PageProps<"/admin/account/income/s/[store]">) {
  const { lang } = await workWords();
  const { store } = await requirePermission((await params).store, "settings:read");
  const off = (await workWords()).w.off;
  if (!store.workOn) return <WorkOff storeSlug={store.slug} title={off.titles.work} words={off} />;
  const base = workBase(store.slug);
  const [view, readiness] = await Promise.all([getWorkOverview(store), workReadiness(store.id)]);
  return (
    <OverviewBody
      base={base}
      settingsHref={`${workBase(store.slug)}/settings`}
      locale={store.markets[0]?.locale ?? "en"}
      today={view.today}
      overview={view.overview}
      clientCount={view.clientCount}
      clientNames={view.clientNames}
      invoiceNumbers={view.invoiceNumbers}
      assignmentNames={view.assignmentNames}
      people={view.people}
      missing={readiness.problems}
      attention={HOME_WORDS[lang].attention}
    />
  );
}
