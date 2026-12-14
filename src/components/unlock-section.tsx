import { Suspense } from "react";

import { lockKind, type RowGate } from "@/lib/content-lock";
import { t } from "@/lib/i18n";
import { lockText } from "@/lib/lock-text";
import type { Market } from "@/lib/markets";
import type { LockMessages } from "@/lib/messages/en-lock";
import { formatMoney } from "@/lib/money";
import type { UnlockBlock } from "@/lib/page-content";
import type { GridPlace } from "@/server/content-grid";
import { houseStoreIdCached } from "@/server/house-customers";
import { marketIn } from "@/server/shop";
import { getOpenStore, storeSlugOf, type Store } from "@/server/stores";

import { buttonLook } from "./button-look";
import { UnlockBox } from "./lazy/blocks";

/**
 * A lock's email box on the site (D974, `docs/locked-content.md`), in the language of the page's place: the owner's own words where they
 * wrote them, the storefront's for the rest. The newsletter sentence is the one `/api/unlock` keeps as the consent, worked out the same
 * way there (`content-unlock.ts`). A members lock's box (D979) signs members in, under the plans that open it, and offers no newsletter.
 * A paid lock's (D981) sells the page above it (`PassPay`, a plain form posted to `/api/unlock`) and signs in a reader who paid already.
 * Its script is loaded only on a page that draws one.
 */
export async function UnlockSection({ block, place, preview = false }: { block: UnlockBlock; place: GridPlace; preview?: boolean }) {
  const storeId = place.owner ?? (await houseStoreIdCached());
  const slug = storeId ? await storeSlugOf(storeId) : null;
  const store = slug ? await getOpenStore(slug) : null;
  const market = store && place.owner ? marketIn(store, place.market) : undefined;
  const lang = market?.lang ?? place.lang ?? "en";
  const w = lockText(lang);
  const kind = place.gate ? lockKind(place.gate) : "email";
  const words = {
    lead: kind === "members" ? w.memberLead : kind === "pass" ? w.passSignIn : null,
    email: w.email,
    button: block.button ?? (kind === "email" ? w.button : w.signIn),
    note: block.note ?? w.note,
    code: w.code,
    open: w.open,
    otherEmail: w.otherEmail,
    failed: w.failed,
    news: block.news === false || !store || kind !== "email" ? null : (block.newsText ?? t(lang).news.consent(store.name)),
  };
  const { className, style } = buttonLook(undefined);
  const box = (
    <UnlockBox
      words={words}
      target={{ store: place.owner, market: place.owner ? (place.market ?? null) : null, ...(place.owner ? {} : { lang: place.lang ?? "en" }), page: place.pageId ?? "" }}
      button={{ className, style }}
      preview={preview || !place.pageId}
    />
  );
  // A paid lock (D981): the page's price and its button above the box, on a store's page only (Kaizena Flow sells plans, not pages). The
  // gate is also the locked rows' fallback in the prerendered page, so the price, read fresh, is a hole of its own: its room is kept in
  // the shell and it arrives with the locked rows' hole, which every request reads anyway.
  if (kind !== "pass" || !store || store.house || !market || !place.gate || !place.pageId) return box;
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6">
      <Suspense fallback={<div className="min-h-32" aria-hidden="true" />}>
        <PassPay store={store} market={market} gate={place.gate} pageId={place.pageId} w={w} button={{ className, style }} preview={preview} />
      </Suspense>
      {box}
    </div>
  );
}

/**
 * A paid page's sale (D981): its price in the reader's country and how long it stays theirs, and *Pay*, a plain form (it works before any
 * script) to `/api/unlock` (`buyPass()`), which puts the published lock's pass in the cart and goes straight to payment. What pressing it agrees to
 * (the page opening at once, so no withdrawal) is said under the button, as Buy now says it (D915). Where the page has no price in the country,
 * it says so. In the admin's preview the button does nothing.
 */
async function PassPay({ store, market, gate, pageId, w, button, preview }: {
  store: Store;
  market: Market;
  gate: RowGate;
  pageId: string;
  w: LockMessages;
  button: { className: string; style: ReturnType<typeof buttonLook>["style"] };
  preview: boolean;
}) {
  const [{ passPriceIn }, { directBuyWords }] = await Promise.all([import("@/server/page-pass"), import("@/lib/direct-buy-words")]);
  const pass = gate.pass ? await passPriceIn(store.id, gate.pass, market) : null;
  if (!pass) return <p className="text-center text-sm">{w.notSold}</p>;
  const price = formatMoney(pass.minor, pass.currency, market.locale, market.priceStyle);
  const days = pass.days === null ? w.passForGood : w.passDays.replace("{days}", String(pass.days));
  return (
    <form method="post" action="/api/unlock" className="flex flex-col items-center gap-3 text-center" data-pass-pay="">
      <input type="hidden" name="store" value={store.slug} />
      <input type="hidden" name="market" value={market.slug} />
      <input type="hidden" name="page" value={pageId} />
      <input type="hidden" name="agreed" value={w.passConsent} />
      <p>
        {w.passLead.replace("{price}", price)} {days}
      </p>
      <button type="submit" disabled={preview} className={`${button.className} disabled:opacity-60`} style={button.style}>
        {w.pay.replace("{price}", price)}
      </button>
      <p className="text-xs opacity-75">
        {directBuyWords(market.lang).lead} {w.passConsent}
      </p>
    </form>
  );
}
