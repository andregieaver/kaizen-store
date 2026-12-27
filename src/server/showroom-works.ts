import "server-only";

import type { ShowroomWords } from "@/components/showroom-room";
import { audienceClass } from "@/lib/b2b";
import type { GridData, GridItem } from "@/lib/content-grid";
import { toolCategories } from "@/lib/cookie-consent";
import { t, type Messages } from "@/lib/i18n";
import type { ShowroomBlock } from "@/lib/page-content";
import { LARGEST_PICTURE_WIDTH, MEDIUM_COPY_WIDTH, SMALL_COPY_WIDTH } from "@/lib/picture-sizes";
import { isPlatformLang, PLATFORM_LANG_FACTS, type PlatformLang } from "@/lib/platform-lang";
import { majorAmount } from "@/lib/shop-events";
import { marketPath } from "@/lib/paths";
import { plaquePrice, resized, sizeWords, type ShowroomSet, type ShowroomWork } from "@/lib/showroom";
import { borrowedWorks, showroomList } from "@/lib/showroom-choices";
import { suitedFrames } from "@/lib/showroom-frames";
import type { Made } from "@/lib/showroom/made";
import { showroomText } from "@/lib/showroom-text";
import { featureOn } from "@/lib/store-features";

import { listGridProducts } from "./catalog";
import { gridData, storeAndMarket, type GridPlace } from "./content-grid";
import { showroomFacts, type ShowroomFacts } from "./showroom";
import { shapedWorks } from "./showroom-light";

/**
 * The works a showroom hangs (D1047), read once for whoever draws its room: the page a visitor sees (`ShowroomSection`) and the page
 * builder, which opens the same room to hang the works by hand (D1068). Everything is read as a product grid reads it (`gridData()`:
 * the shopper's market, the catalogue's cache), so both hang the same works at the same sizes.
 */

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
  // A work sold only together with others (D1078) says so where its price would stand.
  const together = facts.sets.some((set) => set.only && set.works.includes(item.id));
  if (together) plaque.push(s.setOnly);
  else if (item.price?.view.vat.shown === "incl") plaque.push(plaquePrice(item.price.view, item.price.from, m, locale));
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
    ...(together ? { together: true as const } : {}),
    amount: item.price && !together ? majorAmount(item.price.view.amountMinor, item.price.view.currency) : null,
    ...(tagged && facts.tagIds[item.id] ? { sku: facts.tagIds[item.id] } : {}),
  };
}

/**
 * Whose page a showroom that borrows its works stands on, or null. Kaizena Flow's site is its own store's pages (D484): a showroom there
 * that names a store (`from`, D1063) hangs that store's works as Kaizena Flow's other pages do, in the language the page is drawn in
 * (`lang`). Any other store hangs only its own.
 */
export async function showroomHome(block: ShowroomBlock, place: GridPlace): Promise<{ slug: string; lang: PlatformLang } | null> {
  if (!place.owner || !block.from || block.from.storeId === place.owner) return null;
  const home = await storeAndMarket(place.owner, place.market ?? null);
  if (!home || !borrowedWorks(block, place.owner, home.store.house)) return null;
  return { slug: home.store.slug, lang: isPlatformLang(home.market.lang) ? home.market.lang : "en" };
}

/**
 * A showroom's works as its room hangs them, with what was read on the way; null where there is nothing to hang from (no store, or a
 * website with the online shop off, D178). `works` is empty where the room does not open (the store's account lacks the Showroom
 * extension, `showroomFacts()`) or nothing has a picture. `sized`: every work hung has its product's own size and hangs at it (D1050,
 * D1068), which the door's words then promise.
 */
export async function showroomHung(block: ShowroomBlock, place: GridPlace) {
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
  const pictures = facts.open ? pictured.flatMap((item) => workOf(item, facts, tagged, m, s, data.locale) ?? []) : [];
  // A photoreal room (D1080) is worked out beforehand, so every picture's shape is known here and not first in the browser; and so are frames that are cut for each work.
  const suited = block.look?.frames === "suited";
  const shaped = block.look?.photo || suited ? await shapedWorks(store.id, pictures) : pictures;
  // What the works are made of stays here: the page of every visitor would carry it, and only who changes the look needs it (`showroomMade()`).
  const frames = suitedFrames(block.look, suited ? shaped.map((work) => ({ ...work, made: facts.made[work.id] })) : [], block.sideCm);
  const works = suited ? shaped.map((work) => ({ ...work, frame: frames[work.id] })) : shaped;
  const sized = works.every((work) => work.size !== null && !resized(block.hang, work.id));
  // The bundles that sell its works together (D1078), as the catalogue's cards say them: one not offered in this market is not among them.
  // Kaizena Flow's own page sells nothing, so it offers none.
  const ids = own && works.length > 0 ? facts.sets.map((set) => set.id) : [];
  const cards = ids.length > 0 ? await listGridProducts(store.id, market, { categoryIds: [], tagIds: [], ids, sort: "given", limit: ids.length }) : [];
  const offered = cards.flatMap((card) => {
    const set = facts.sets.find((one) => one.id === card.id);
    return set && !card.priceOnRequest ? [{ set, card }] : [];
  });
  const sets = offered.map(
    ({ set, card }): ShowroomSet => ({
      id: card.id,
      title: card.title,
      href: marketPath(store.slug, market.slug, `/p/${card.handle}`),
      works: set.works,
      units: set.units,
      only: set.only,
      amount: majorAmount(card.price.amountMinor, card.price.currency),
      ...(tagged ? { sku: set.tagId } : {}),
    }),
  );
  return { store, own, list, data, m, s, pictured, tagged, works, sized, sets, setCards: offered.map(({ card }) => card), made: facts.made };
}

/** What a showroom's works are made of (D1080), by product id, for the person who may change its look: *Customise* shows them the frame that suits each work before anything is saved. */
export async function showroomMade(block: ShowroomBlock, place: GridPlace): Promise<Record<string, Made>> {
  const home = await showroomHome(block, place);
  return (await showroomHung(block, home ? { pageId: place.pageId, owner: null, lang: home.lang } : place))?.made ?? {};
}

/** The room's words in the page's language: the showroom's own, and the site's for a product's link, the cart and Add to cart. */
export function showroomRoomWords(m: Messages, s: ReturnType<typeof showroomText>, sized: boolean): ShowroomWords {
  return {
    ...s,
    aroundText: sized ? s.aroundTextSized : s.aroundText,
    view: m.viewProduct,
    cart: m.cart,
    buy: { addToCart: m.addToCart, adding: m.adding, added: m.added, capped: m.capped, unavailable: m.unavailable, planConflict: m.planConflict, tryAgain: m.tryAgain, goToCart: m.goToCart },
  };
}

/** What the page builder opens a showroom's room with (D1068): its works, the name lettered on the wall and the room's own words. */
export type ShowroomRoomData = { works: ShowroomWork[]; name: string; words: ShowroomWords };

/**
 * A showroom as the page builder holds it, read as the page would hang it, for hanging its works by hand there: its works as a grid
 * lists them, and `room` on top. Null where its room would not open (nothing to hang, or the account lacks the extension). It is
 * answered by the builder's own grid preview action, asked with the showroom itself, so a showroom adds no server action of its own
 * (`scripts/route-budget.mjs`); who may ask is that action's to say.
 */
export async function showroomRoomData(block: ShowroomBlock, place: GridPlace): Promise<(GridData & { room: ShowroomRoomData }) | null> {
  const home = await showroomHome(block, place);
  const hung = await showroomHung(block, home ? { pageId: place.pageId, owner: null, lang: home.lang } : place);
  if (!hung || hung.works.length === 0) return null;
  return { ...hung.data, room: { works: hung.works, name: hung.store.name, words: showroomRoomWords(hung.m, hung.s, hung.sized) } };
}
