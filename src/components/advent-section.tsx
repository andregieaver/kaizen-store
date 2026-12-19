import { ADVENT_DAYS, doorPlaces } from "@/lib/advent";
import { ADVENT_CSS } from "@/lib/advent-css";
import { adventStart, doorDate } from "@/lib/advent-days";
import { adventText } from "@/lib/advent-text";
import { calendarDate } from "@/lib/dates";
import { t } from "@/lib/i18n";
import type { AdventBlock } from "@/lib/page-content";
import { marketPath } from "@/lib/paths";
import { featureOn } from "@/lib/store-features";
import { adventOpen } from "@/server/advent-open";
import { storeAndMarket, type GridPlace } from "@/server/content-grid";

import type { AdventWords } from "./advent-calendar";
import { AdventCalendar } from "./lazy/blocks";

/**
 * A Christmas calendar on a store's page (D928): its frame, numbered doors and words, drawn with the page and cached with it, so nothing
 * here reads the clock or a product. What is behind the doors, and which are open, the calendar asks `/api/shop/advent` in the browser,
 * which reads the calendar from the published page and answers no door before its day. Only on a store's own page or article with its
 * online shop on: a website (D178) has nothing to sell, and Kaizena Flow's own site sells plans, not goods.
 */
export async function AdventSection({ block, place }: { block: AdventBlock; place: GridPlace }) {
  if (!place.owner || !place.pageId) return null;
  const shop = await storeAndMarket(place.owner, place.market ?? null);
  // A website (the online shop off) and an account without the Christmas calendar extension (D1065) draw nothing.
  if (!shop || !featureOn(shop.store, "shop") || !(await adventOpen(shop.store.id))) return null;
  const { store, market } = shop;
  const m = t(market.lang);
  const a = adventText(market.lang);
  // The doors' days as the page writes them, without a year: a calendar from 1 December reads the same each year, so a December of any
  // year stands in for the one the store's clock is in (`adventAnswer()` counts the real days).
  const start = adventStart(block.start, "2001-12-01");
  const dayOf = (door: number) => calendarDate(doorDate(start, door), "dayMonth", market.locale);
  const dates = Array.from({ length: ADVENT_DAYS }, (_, i) => dayOf(i + 1));
  const words: AdventWords = {
    title: block.title.trim() || a.title,
    text: block.text.trim() || a.text,
    dates: a.dates(dates[0], dates[ADVENT_DAYS - 1]),
    lastDoor: doorDate(start, ADVENT_DAYS).endsWith("-12-24") ? a.lastDoor : "",
    openMe: a.openMe,
    findToday: a.findToday,
    soundOn: a.soundOn,
    soundOff: a.soundOff,
    yours: a.yours,
    ofDoors: a.ofDoors,
    nextDoor: a.nextDoor,
    opensOn: a.opensOn(dates[0]),
    over: a.over,
    stayOpen: a.stayOpen,
    doorOpen: a.doorOpen,
    doorToday: a.doorToday,
    doorEmpty: a.doorEmpty,
    doorTomorrow: a.doorTomorrow,
    doorLater: a.doorLater,
    peekTomorrow: a.peekTomorrow,
    peekLater: a.peekLater,
    todayOnly: a.todayOnly,
    openedOn: a.openedOn,
    endsIn: a.endsIn,
    usualPrice: a.usualPrice,
    greeting: a.greeting,
    back: a.back,
    counted: a.counted,
    takenOff: a.takenOff,
    earlier: a.earlier,
    later: a.later,
    lowestNote: m.shopNotes.savedProductNote,
    from: m.fromPrice,
    viewProduct: m.viewProduct,
    close: m.modal.close,
    cart: { addToCart: m.addToCart, adding: m.adding, added: m.added, capped: m.capped, unavailable: m.unavailable, planConflict: m.planConflict, tryAgain: m.tryAgain, goToCart: m.goToCart },
    quantity: { quantity: m.quantity, less: m.quantityLess, more: m.quantityMore },
  };
  return (
    <>
      <style href="kf-advent" precedence="medium">
        {ADVENT_CSS}
      </style>
      <AdventCalendar
        where={{ store: store.slug, market: market.slug, cart: marketPath(store.slug, market.slug, "/cart"), locale: market.locale }}
        ask={{ page: place.pageId, block: block.id, type: place.pageType ?? "page" }}
        // The grid mixes the doors unless `inOrder`; a coverflow and a carousel go 1 to 24 (D930).
        places={doorPlaces(block.inOrder === true, block.layout !== undefined)}
        layout={block.layout ?? "grid"}
        hide={block.hide ?? []}
        from={block.from}
        inView={block.inView}
        dates={dates}
        look={block.look ?? "night"}
        snow={block.snow !== false}
        sound={block.sound !== false}
        redraw={place.redraw === true}
        words={words}
      />
    </>
  );
}
