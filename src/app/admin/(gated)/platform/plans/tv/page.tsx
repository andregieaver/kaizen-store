import type { Metadata } from "next";
import { connection } from "next/server";

import { TvScreens } from "@/components/admin/analytics/tv-screens";
import { ButtonLink, PageHeader } from "@/components/admin/ui";
import { PLATFORM_TIME_ZONE } from "@/lib/admin-date";
import { adminLangOf } from "@/lib/admin-lang";
import { TV_BOARD_WORDS } from "@/lib/admin-words/tv-board";
import { siteUrl } from "@/lib/site";
import { platformCan, requirePlatformReader } from "@/server/auth";
import { listScreens } from "@/server/tv-screens";

import { platformTvAction } from "./actions";

export const metadata: Metadata = { title: "TV board" };

/**
 * Plans → TV board (D1017): Kaizena Flow's own TVs, showing the day of plan sales and sign-ups. Homer types the code a TV shows and picks a
 * look; Lisa names each TV and sets its language under Customise. Every team role opens the board in this browser with Open the board here
 * (`/tv?platform=1`); connecting, changing and disconnecting a TV need Plans' `write`, as the plans' own pages do.
 */
export default async function PlatformTvPage({ searchParams }: PageProps<"/admin/platform/plans/tv">) {
  await connection();
  const admin = await requirePlatformReader();
  const lang = adminLangOf(admin.adminLocale);
  const t = TV_BOARD_WORDS[lang];
  const [query, screens] = await Promise.all([searchParams, listScreens("platform")]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        back={{ href: "/admin/platform/plans/analytics", label: t.platform.back }}
        title={t.title}
        description={<><span className="sm:hidden">{t.platform.phoneLead}</span><span className="max-sm:hidden">{t.platform.description}</span></>}
        actions={
          <ButtonLink href="/tv?platform=1" prefetch={false} target="_blank" rel="noopener">
            {t.openHere}
          </ButtonLink>
        }
      />

      <TvScreens
        t={t}
        lang={lang}
        zone={PLATFORM_TIME_ZONE}
        action={platformTvAction}
        canChange={platformCan(admin, "plans")}
        screens={screens}
        editingId={query.tv}
        privacy={t.platform.privacy}
        origin={siteUrl()}
      />
    </div>
  );
}
