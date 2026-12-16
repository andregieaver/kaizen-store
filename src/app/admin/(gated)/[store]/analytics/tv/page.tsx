import type { Metadata } from "next";

import { TvScreens } from "@/components/admin/analytics/tv-screens";
import { requireFeature } from "@/components/admin/feature-off";
import { ButtonLink, PageHeader } from "@/components/admin/ui";
import { TV_BOARD_WORDS } from "@/lib/admin-words/tv-board";
import { siteUrl } from "@/lib/site";
import { analyticsContext } from "@/server/analytics-context";
import { memberCan } from "@/server/permissions";
import { listScreens } from "@/server/tv-screens";

import { tvScreenAction } from "./actions";

export const metadata: Metadata = { title: "TV board" };

/**
 * Analytics → TV board (D1014): the store's TVs. Homer types the code a TV shows and picks a look; the TV shows the board in seconds. Lisa
 * names each TV and sets its language under Customise, and changes a connected one's look. Anyone who may read analytics opens the board in
 * this browser with Open the board here (`/tv?store=`); connecting, changing and disconnecting a TV need `analytics:write`.
 */
export default async function AnalyticsTvPage({ params, searchParams }: PageProps<"/admin/[store]/analytics/tv">) {
  const query = await searchParams;
  const ctx = await analyticsContext((await params).store, query);
  const shopOff = requireFeature(ctx, "shop");
  if (shopOff) return shopOff;
  const t = TV_BOARD_WORDS[ctx.lang];
  const canChange = memberCan(ctx, "analytics:write");
  const screens = await listScreens(ctx.store.id);
  const slug = ctx.store.slug;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        back={{ href: `${ctx.base}/analytics/live`, label: t.back }}
        title={t.title}
        description={<><span className="sm:hidden">{t.phone.lead}</span><span className="max-sm:hidden">{t.description}</span></>}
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
        canChange={canChange}
        screens={screens}
        editingId={query.tv}
        privacy={t.privacy}
        origin={siteUrl()}
      />
    </div>
  );
}
