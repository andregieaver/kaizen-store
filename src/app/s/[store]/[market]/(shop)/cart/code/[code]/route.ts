import { redirect } from "next/navigation";

import { claimTarget } from "@/lib/claim-link";
import { marketPath } from "@/lib/paths";
import { featureOn } from "@/lib/store-features";
import { claimCartCode } from "@/server/claim-codes";
import { resolveAfterSaleShop, resolveShop } from "@/server/shop";

/**
 * A claim link (D932, `src/lib/claim-link.ts`): a popup's *Claim your discount* button. It puts the code on this browser's cart in the
 * market, making the cart if there is none yet, and opens the cart, which says whether the code applies, or the store's own path given as
 * `?to=`. The answer is the same whatever the code, so a link tells nobody which codes a store has.
 */
export async function GET(request: Request, { params }: RouteContext<"/s/[store]/[market]/cart/code/[code]">) {
  const { store: storeSlug, market: marketSlug, code } = await params;
  const shop = await resolveShop(storeSlug, marketSlug);
  // A country, language or currency the store no longer offers (D178): the cart page says so, or moves to where the cart is.
  if (!shop) {
    if (await resolveAfterSaleShop(storeSlug, marketSlug)) redirect(marketPath(storeSlug, marketSlug, "/cart"));
    return new Response("Not found", { status: 404 });
  }
  // A website (D178 step 5: the online shop off) has no cart.
  if (!featureOn(shop.store, "shop")) return new Response("Not found", { status: 404 });
  await claimCartCode({ storeId: shop.store.id, market: shop.market }, decoded(code));
  const to = claimTarget(new URL(request.url).searchParams.get("to"));
  redirect(marketPath(shop.store.slug, shop.market.slug, to ?? "/cart"));
}

/** The code as written in the address; a code holds no `%`, so one decoded already comes back as it was. */
function decoded(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
