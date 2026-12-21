import type { ReactNode } from "react";

import { audienceClass } from "@/lib/b2b";
import { blockDates, doorDates } from "@/lib/buying-dates";
import type { GridItem } from "@/lib/content-grid";
import { toolCategories } from "@/lib/cookie-consent";
import { t, type Messages } from "@/lib/i18n";
import { formatMoney } from "@/lib/money";
import type { ShowroomBlock } from "@/lib/page-content";
import { LARGEST_PICTURE_WIDTH, MEDIUM_COPY_WIDTH, SMALL_COPY_WIDTH } from "@/lib/picture-sizes";
import { isPlatformLang, PLATFORM_LANG_FACTS } from "@/lib/platform-lang";
import { adminOrigin } from "@/lib/paths";
import { majorAmount } from "@/lib/shop-events";
import { fillWords, showroomPassage, sizeWords, stickerWords, type ShowroomEditAt, type ShowroomWork } from "@/lib/showroom";
import { borrowedWorks, showroomList } from "@/lib/showroom-choices";
import { SHOWROOM_CSS } from "@/lib/showroom-css";
import { showroomText } from "@/lib/showroom-text";
import { featureOn } from "@/lib/store-features";
import { gridData, storeAndMarket, type GridPlace } from "@/server/content-grid";
import { showroomFacts, type ShowroomFacts } from "@/server/showroom";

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

/**
 * A product as a work the room hangs: its picture in the sizes the library keeps, its shape where the library knows it, its own size and
 * frame where its product says them (D1050), and what its plaque says. `tagged`: the store has a tag, which is told the work's SKU.
 */
function workOf(item: GridItem, facts: ShowroomFacts, tagged: boolean, m: Messages, s: ReturnType<typeof showroomText>, locale: string): ShowroomWork | null {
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
  // The product's own size, in centimetres; without one the work hangs by its picture's shape, as large as the showroom's works usually are.
  const own = facts.sizes[item.id];
  const size = own ? { widthCm: own.widthMm / 10, heightCm: own.heightMm / 10 } : null;
  const sized = sizeWords(size, locale);
  const frame = facts.framed[item.id];
  const plaque = [sized].filter(Boolean);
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
    aspect: facts.shapes[image.large ?? image.url] ?? null,
    size,
    sizeText: [sized, frame === true ? s.framed : frame === false ? s.unframed : ""].filter(Boolean).join(" · "),
    ...(frame === false ? { bare: true as const } : {}),
    plaque,
    ...(only === "for-private" || only === "for-business" ? { only } : {}),
    amount: item.price ? majorAmount(item.price.view.amountMinor, item.price.view.currency) : null,
    ...(tagged && facts.tagIds[item.id] ? { sku: facts.tagIds[item.id] } : {}),
  };
}

/**
 * A showroom where a page is shown (D1047): a store's products hung as works in a 3D gallery room, entered from a still picture on the
 * page, with the same works as an ordinary product grid under it. Everything here is read as a product grid reads it (`gridData()`: the
 * shopper's market, the catalogue's cache), so the still picture, the grid and the works the room hangs are prerendered with the page; the
 * door asks only for stock, as it is seen and as the room opens, and a work that is sold keeps hanging with a sticker (D1052). A showroom
 * may name the dates its works can be bought between (D1053): the room stays open to look at, the door says the dates, and outside them
 * no label, tile, product page, cart or checkout sells the works (`commerce.buying_dates()`).
 *
 * On a store's own page it hangs the store's products and its labels sell them. The room opens while the store's account has the Showroom
 * extension (`showroomFacts()`); without it, and in a browser without scripts or 3D, the page shows the grid, so nothing an owner published
 * ever disappears. On Kaizena Flow's own pages it hangs a chosen store's works in a chosen market (`block.from`), as a product grid there
 * shows a store's products: its labels link to the product and sell nothing, since Kaizena Flow has no cart of goods.
 */
export async function ShowroomSection({
  block,
  place,
  eager = false,
  edit = false,
}: {
  block: ShowroomBlock;
  place: GridPlace;
  /** It may be on the first screen. */
  eager?: boolean;
  /**
   * It is the page's own, on a page staff's tools are drawn beside (D1067): the door is told which showroom of which page it is, so staff
   * who may change the website can change its look from inside the room. The same for every visitor: who may is asked in the browser.
   * Given as the place itself where the page's store is already known (a showroom of Kaizena Flow's own store hanging another's works).
   */
  edit?: boolean | ShowroomEditAt;
}) {
  // Kaizena Flow's site is its own store's pages (D484): a showroom there that names a store (`from`, D1063: the Showroom's landing page)
  // hangs that store's works as Kaizena Flow's other pages do, in the language the page is drawn in. Any other store hangs only its own.
  if (place.owner && block.from && block.from.storeId !== place.owner) {
    const home = await storeAndMarket(place.owner, place.market ?? null);
    if (home && borrowedWorks(block, place.owner, home.store.house)) {
      const lang = isPlatformLang(home.market.lang) ? home.market.lang : "en";
      const editAt = edit && place.pageId ? { store: home.store.slug, page: place.pageId, block: block.id, admin: adminOrigin(home.store.slug) } : false;
      return <ShowroomSection block={block} place={{ pageId: place.pageId, owner: null, lang }} eager={eager} edit={editAt} />;
    }
  }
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
    pictured.map((item) => item.id),
  );
  const works = facts.open ? pictured.flatMap((item) => workOf(item, facts, tagged, m, s, data.locale) ?? []) : [];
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
  // The door's own words promise a size on the wall only where every work hung has one (D1050).
  const sized = works.every((work) => work.size !== null);
  // The dates the works can be bought between (D1053) are a store's own: a showroom on Kaizena Flow's page, which sells nothing, says none.
  const dates = own ? blockDates(block) : null;
  // Which showroom of which page this is, for staff: a store's own page is its store's, Kaizena Flow's own page nobody's but its admins'.
  const editAt: ShowroomEditAt | null =
    typeof edit === "object"
      ? edit
      : edit && place.pageId
        ? { store: own ? store.slug : null, page: place.pageId, block: block.id, admin: own ? adminOrigin(store.slug) : "" }
        : null;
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
        text={block.text.trim() || (sized ? s.textSized : s.text)}
        count={fillWords(twoRooms ? s.twoRooms : works.length === 1 ? s.workOne : s.workMany, { n: works.length })}
        words={{
          ...s,
          aroundText: sized ? s.aroundTextSized : s.aroundText,
          view: m.viewProduct,
          cart: m.cart,
          buy: { addToCart: m.addToCart, adding: m.adding, added: m.added, capped: m.capped, unavailable: m.unavailable, planConflict: m.planConflict, tryAgain: m.tryAgain, goToCart: m.goToCart },
        }}
        shop={place.owner && data.shop ? { ...data.shop, redraw: place.redraw === true } : null}
        stockAt={data.shop ? { store: data.shop.store, market: data.shop.market } : null}
        sticker={stickerWords(block, s.sold)}
        dates={dates ? doorDates(dates, s, data.locale, store.timeZone) : null}
        track={tagged ? currency : null}
        edit={editAt}
        eager={eager}
      />
      <h3 className="kfs-list font-heading">{s.list}</h3>
      <ContentGridSection block={list} place={place} />
    </>
  );
}
