import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { TvScreens } from "@/components/admin/analytics/tv-screens";
import { ButtonLink, PageHeader } from "@/components/admin/ui";
import { TV_BOARD_WORDS } from "@/lib/admin-words/tv-board";
import { siteUrl } from "@/lib/site";
import { requirementMet } from "@/lib/store-features";
import { analyticsContext } from "@/server/analytics-context";
import { memberCan } from "@/server/permissions";
import { listScreens } from "@/server/tv-screens";

import { tvScreenAction } from "./actions";

export const metadata: Metadata = { title: "TV board" };

/**
 * Analytics → TV board (D1014): the store's TVs. Homer types the code a TV shows and picks a look; the TV shows the board in seconds. Lisa
 * names each TV and sets its language under Customise, and changes a connected one's look. Anyone who may read analytics opens the board in
 * this browser with Open the board here (`/tv?store=`); connecting, changing and disconnecting a TV need `analytics:write`. Every store has
 * one (D1023): a store without a shop gets a website's board, and Kaizena Flow's store's is Kaizena Flow's own, so this page leads to
 * Plans › TV board (its TVs, links and rights: only the platform's team works in that store, and every role reads Plans, D510).
 */
export default async function AnalyticsTvPage({ params, searchParams }: PageProps<"/admin/[store]/analytics/tv">) {
  const query = await searchParams;
  const ctx = await analyticsContext((await params).store, query);
  if (ctx.store.house) redirect("/admin/platform/plans/tv");
  const t = TV_BOARD_WORDS[ctx.lang];
  const slug = ctx.store.slug;
  const shop = requirementMet(ctx.store, "shop");
  const screens = await listScreens(ctx.store.id);
  // Live is the shop's; a website's analytics start at Traffic.
  const back = shop ? { href: `${ctx.base}/analytics/live`, label: t.back } : { href: `${ctx.base}/analytics/traffic`, label: t.site.back };
  const words = shop ? { lead: t.phone.lead, description: t.description } : { lead: t.site.phoneLead, description: t.site.description };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        back={back}
        title={t.title}
        description={<><span className="sm:hidden">{words.lead}</span><span className="max-sm:hidden">{words.description}</span></>}
        actions={
          <ButtonLink href={`/tv?store=${encodeURIComponent(slug)}`} prefetch={false} target="_blank" rel="noopener">
            {t.openHere}
          </ButtonLink>
        }
      />

      <TvScreens
        t={t}
        lang={ctx.lang}
        zone={ctx.store}
        action={tvScreenAction.bind(null, slug)}
        canChange={memberCan(ctx, "analytics:write")}
        screens={screens}
        editingId={query.tv}
        privacy={t.privacy}
        origin={siteUrl()}
      />
    </div>
  );
}
