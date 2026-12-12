import { t } from "@/lib/i18n";
import { formatMoney } from "@/lib/money";
import type { SpotsBlock } from "@/lib/page-content";
import { marketPath } from "@/lib/paths";
import type { SpotCard } from "@/lib/spots";
import { featureOn } from "@/lib/store-features";
import { listGridProducts } from "@/server/catalog";
import { storeAndMarket, type GridPlace } from "@/server/content-grid";

import { MovingPart } from "./lazy/blocks";

/**
 * A shoppable picture on a page (D964): each product spot's card read here, for the page's market, cached with the catalogue (the
 * product's name, its price as the shop shows it, its picture and its page), so the browser asks nothing. Only a store with its online
 * shop on has product spots: elsewhere (a website, D178, or Kaizena Flow's own site, which sells plans) only the notes show, and a spot
 * whose product is no longer sold, or is priced on request, is left out (`SpotsView`).
 */
export async function SpotsSection({ block, place }: { block: SpotsBlock; place: GridPlace }) {
  const ids = [...new Set(block.spots.flatMap((spot) => (spot.productId ? [spot.productId] : [])))];
  const cards: Record<string, SpotCard> = {};
  const shop = ids.length > 0 && place.owner ? await storeAndMarket(place.owner, place.market ?? null) : null;
  if (shop && featureOn(shop.store, "shop")) {
    const { store, market } = shop;
    const m = t(market.lang);
    const products = await listGridProducts(store.id, market, { categoryIds: [], tagIds: [], ids, sort: "given", limit: ids.length });
    const byId = new Map(products.map((product) => [product.id, product]));
    for (const spot of block.spots) {
      const product = spot.productId ? byId.get(spot.productId) : undefined;
      if (!product || product.priceOnRequest) continue;
      const price = formatMoney(product.price.amountMinor, product.price.currency, market.locale, market.priceStyle);
      cards[spot.id] = {
        name: product.title,
        price: product.priceVaries ? `${m.fromPrice} ${price}` : price,
        href: marketPath(store.slug, market.slug, `/p/${product.handle}`),
        picture: product.image ? { url: product.image.url, alt: product.image.alt } : null,
      };
    }
  }
  return <MovingPart kind="spots" block={block} cards={cards} />;
}
