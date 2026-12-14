import { membersOnly } from "@/lib/content-lock";
import { t } from "@/lib/i18n";
import { lockText } from "@/lib/lock-text";
import type { UnlockBlock } from "@/lib/page-content";
import type { GridPlace } from "@/server/content-grid";
import { houseStoreIdCached } from "@/server/house-customers";
import { marketIn } from "@/server/shop";
import { getOpenStore, storeSlugOf } from "@/server/stores";

import { buttonLook } from "./button-look";
import { UnlockBox } from "./lazy/blocks";

/**
 * A lock's email box on the site (D974, `docs/locked-content.md`), in the language of the page's place: the owner's own words where they
 * wrote them, the storefront's for the rest. The newsletter sentence is the one `/api/unlock` keeps as the consent, worked out the same
 * way there (`content-unlock.ts`). A members lock's box (D979) signs members in, under the plans that open it, and offers no newsletter.
 * Its script is loaded only on a page that draws one.
 */
export async function UnlockSection({ block, place, preview = false }: { block: UnlockBlock; place: GridPlace; preview?: boolean }) {
  const storeId = place.owner ?? (await houseStoreIdCached());
  const slug = storeId ? await storeSlugOf(storeId) : null;
  const store = slug ? await getOpenStore(slug) : null;
  const market = store && place.owner ? marketIn(store, place.market) : undefined;
  const lang = market?.lang ?? place.lang ?? "en";
  const w = lockText(lang);
  const members = place.gate ? membersOnly(place.gate) : false;
  const words = {
    lead: members ? w.memberLead : null,
    email: w.email,
    button: block.button ?? (members ? w.signIn : w.button),
    note: block.note ?? w.note,
    code: w.code,
    open: w.open,
    otherEmail: w.otherEmail,
    failed: w.failed,
    news: block.news === false || !store || members ? null : (block.newsText ?? t(lang).news.consent(store.name)),
  };
  const { className, style } = buttonLook(undefined);
  return (
    <UnlockBox
      words={words}
      target={{ store: place.owner, market: place.owner ? (place.market ?? null) : null, ...(place.owner ? {} : { lang: place.lang ?? "en" }), page: place.pageId ?? "" }}
      button={{ className, style }}
      preview={preview || !place.pageId}
    />
  );
}
