import type { ReactNode } from "react";

import { audienceClass } from "@/lib/b2b";
import type { GridItem } from "@/lib/content-grid";
import { toolCategories } from "@/lib/cookie-consent";
import { t, type Messages } from "@/lib/i18n";
import { formatMoney } from "@/lib/money";
import type { ShowroomBlock } from "@/lib/page-content";
import { LARGEST_PICTURE_WIDTH, MEDIUM_COPY_WIDTH, SMALL_COPY_WIDTH } from "@/lib/picture-sizes";
import { PLATFORM_LANG_FACTS } from "@/lib/platform-lang";
import { majorAmount } from "@/lib/shop-events";
import { fillWords, showroomPassage, sizeWords, type ShowroomWork } from "@/lib/showroom";
import { showroomList } from "@/lib/showroom-choices";
import { SHOWROOM_CSS } from "@/lib/showroom-css";
import { showroomText } from "@/lib/showroom-text";
import { featureOn } from "@/lib/store-features";
import { gridData, storeAndMarket, type GridPlace } from "@/server/content-grid";
import { showroomFacts } from "@/server/showroom";

import { ContentGridSection } from "./content-grid-section";
import { ShowroomDoor } from "./lazy/blocks";
import { Price } from "./price";

/** The product's handle, which a link to one work names: the last part of its address. */
function handleOf(href: string): string {
  const last = href.split(/[?#]/)[0].split("/").filter(Boolean).pop() ?? "";
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}

/** A product as a work the room hangs: its picture in the sizes the library keeps, its shape where the library knows it, and what its plaque says. */
function workOf(item: GridItem, shapes: Record<string, number>, tagIds: Record<string, string>, m: Messages, locale: string): ShowroomWork | null {
  const image = item.image;
  const key = handleOf(item.href);
  if (!image || !key) return null;
  const pictures = image.large
    ? [
        { url: image.url, width: SMALL_COPY_WIDTH },
        ...(image.medium ? [{ url: image.medium, width: MEDIUM_COPY_WIDTH }] : []),
        { url: image.large, width: image.largeWidth ?? LARGEST_PICTURE_WIDTH },
      ]
    : [{ url: image.url, width: null }];
  // Artwork sizes come with the product's own width and height (D1047 step 2); until then a work hangs by its picture's shape.
  const size = null;
  const plaque = [sizeWords(size)].filter(Boolean);
  // The plaque is painted in the room and cannot follow the shopper's kind: it names a price only where every shopper is shown the same one.
  if (item.price && item.price.view.vat.shown === "incl") {
    const { view, from } = item.price;
    const free = !from && view.free !== false && view.amountMinor === 0;
    plaque.push(free ? m.freeGift : `${from ? `${m.fromPrice} ` : ""}${formatMoney(view.amountMinor, view.currency, locale, { decimals: view.decimals })}`);
  }
  const only = item.audience ? audienceClass(item.audience) : "";
  return {
    id: item.id,
    key,
    title: item.title,
    href: item.href,
    pictures,
    alt: image.alt,
    aspect: shapes[image.large ?? image.url] ?? null,
    size,
    plaque,
    ...(only === "for-private" || only === "for-business" ? { only } : {}),
    amount: item.price ? majorAmount(item.price.view.amountMinor, item.price.view.currency) : null,
    ...(tagIds[item.id] ? { sku: tagIds[item.id] } : {}),
  };
}

/**
 * A showroom where a page is shown (D1047): a store's products hung as works in a 3D gallery room, entered from a still picture on the
 * page, with the same works as an ordinary product grid under it. Everything here is read as a product grid reads it (`gridData()`: the
 * shopper's market, the catalogue's cache), so the still picture, the grid and the works the room hangs are prerendered with the page; the
 * room asks only for stock as it opens.
 *
 * On a store's own page it hangs the store's products and its labels sell them. The room opens while the store's account has the Showroom
 * extension (`showroomFacts()`); without it, and in a browser without scripts or 3D, the page shows the grid, so nothing an owner published
 * ever disappears. On Kaizena Flow's own pages it hangs a chosen store's works in a chosen market (`block.from`), as a product grid there
 * shows a store's products: its labels link to the product and sell nothing, since Kaizena Flow has no cart of goods.
 */
export async function ShowroomSection({ block, place, eager = false }: { block: ShowroomBlock; place: GridPlace; /** It may be on the first screen. */ eager?: boolean }) {
  const storeId = place.owner ?? block.from?.storeId ?? null;
  if (!storeId) return null;
  const shop = await storeAndMarket(storeId, place.owner ? (place.market ?? null) : (block.from?.market ?? null));
  // A website (the online shop off, D178) has no products to hang.
  if (!shop || !featureOn(shop.store, "shop")) return null;
  const { store, market } = shop;
  const own = place.owner !== null;
  const list = showroomList(block, own, true);
  const data = await gridData(list, place);
  // The words are the page's: the shopper's market's on a store's page, the language Kaizena Flow's page is drawn in on its own.
  const lang = own ? market.lang : PLATFORM_LANG_FACTS[place.lang ?? "en"].messages;
  const m = t(lang);
  const s = showroomText(lang);
  const pictured = data.items.filter((item) => item.image && item.href);
  const tagged = own && toolCategories(store.tracking).length > 0;
  const facts = await showroomFacts(
    store.id,
    own,
    pictured.map((item) => item.image!.large ?? item.image!.url),
    tagged ? pictured.map((item) => item.id) : [],
  );
  const works = facts.open ? pictured.flatMap((item) => workOf(item, facts.shapes, facts.tagIds, m, data.locale) ?? []) : [];
  // The room does not open here, or nothing has a picture to hang: the grid alone (the same works, read once: a grid's read is kept by
  // what it asks for, not by where its tiles' titles stand), which says what a grid says of an empty collection.
  if (works.length === 0) return <ContentGridSection block={showroomList(block, own, false)} place={place} eager={eager} />;

  const prices: Record<string, ReactNode> = {};
  for (const item of pictured) {
    if (item.price) prices[item.id] = <Price price={item.price.view} locale={data.locale} m={m} from={item.price.from} />;
    else if (item.priceOnRequest) prices[item.id] = <p>{m.quotes.priceOnRequest}</p>;
  }
  const currency = pictured.find((item) => item.price)?.price?.view.currency ?? null;
  const twoRooms = showroomPassage(block.look, works.length) !== "none";
  return (
    <>
      <style href="kf-showroom" precedence="medium">
        {SHOWROOM_CSS}
      </style>
      <ShowroomDoor
        works={works}
        prices={prices}
        look={block.look}
        sideCm={block.sideCm}
        name={store.name}
        line={block.title.trim()}
        title={block.title.trim() || s.title}
        text={block.text.trim() || s.text}
        count={fillWords(twoRooms ? s.twoRooms : works.length === 1 ? s.workOne : s.workMany, { n: works.length })}
        words={{
          ...s,
          view: m.viewProduct,
          cart: m.cart,
          buy: { addToCart: m.addToCart, adding: m.adding, added: m.added, capped: m.capped, unavailable: m.unavailable, planConflict: m.planConflict, tryAgain: m.tryAgain, goToCart: m.goToCart },
        }}
        shop={place.owner && data.shop ? { ...data.shop, redraw: place.redraw === true } : null}
        track={tagged ? currency : null}
        eager={eager}
      />
      <h3 className="kfs-list font-heading">{s.list}</h3>
      <ContentGridSection block={list} place={place} />
    </>
  );
}
