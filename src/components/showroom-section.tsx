import type { ReactNode } from "react";

import { blockDates, doorDates } from "@/lib/buying-dates";
import type { ShowroomBlock } from "@/lib/page-content";
import { adminOrigin } from "@/lib/paths";
import { fillWords, showroomPassage, stickerWords, type ShowroomEditAt } from "@/lib/showroom";
import { showroomList } from "@/lib/showroom-choices";
import { SHOWROOM_CSS } from "@/lib/showroom-css";
import type { GridPlace } from "@/server/content-grid";
import { lightAddress, roomLight } from "@/server/showroom-light";
import { showroomHome, showroomHung, showroomRoomWords } from "@/server/showroom-works";

import { ContentGridSection } from "./content-grid-section";
import { ShowroomDoor } from "./lazy/blocks";
import { Price } from "./price";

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
  const home = await showroomHome(block, place);
  if (home) {
    const editAt = edit && place.pageId ? { store: home.slug, page: place.pageId, block: block.id, admin: adminOrigin(home.slug) } : false;
    return <ShowroomSection block={block} place={{ pageId: place.pageId, owner: null, lang: home.lang }} eager={eager} edit={editAt} />;
  }
  const hung = await showroomHung(block, place);
  if (!hung) return null;
  const { store, own, list, data, m, s, pictured, tagged, works, sized, sets, setCards } = hung;
  // The room does not open here, or nothing has a picture to hang: the grid alone (the same works, read once: a grid's read is kept by
  // what it asks for, not by where its tiles' titles stand), which says what a grid says of an empty collection.
  if (works.length === 0) return <ContentGridSection block={showroomList(block, own, false)} place={place} eager={eager} />;

  const prices: Record<string, ReactNode> = {};
  for (const item of pictured) {
    if (item.price) prices[item.id] = <Price price={item.price.view} locale={data.locale} m={m} from={item.price.from} />;
    else if (item.priceOnRequest) prices[item.id] = <p>{m.quotes.priceOnRequest}</p>;
  }
  // The sets its works are sold in (D1078) beside them. A work sold only so names no price of its own.
  for (const card of setCards) prices[card.id] = <Price price={card.price} locale={data.locale} m={m} from={card.priceVaries} />;
  for (const work of works) if (work.together) delete prices[work.id];
  const currency = pictured.find((item) => item.price)?.price?.view.currency ?? null;
  const twoRooms = showroomPassage(block.look, works.length) !== "none";
  // The dates the works can be bought between (D1053) are a store's own: a showroom on Kaizena Flow's page, which sells nothing, says none.
  const dates = own ? blockDates(block) : null;
  // Which showroom of which page this is, for staff: a store's own page is its store's, Kaizena Flow's own page nobody's but its admins'.
  const editAt: ShowroomEditAt | null =
    typeof edit === "object"
      ? edit
      : edit && place.pageId
        ? { store: own ? store.slug : null, page: place.pageId, block: block.id, admin: own ? adminOrigin(store.slug) : "", ...(own && place.market ? { market: place.market } : {}) }
        : null;
  const under = (
    <>
      <h3 className="kfs-list font-heading">{s.list}</h3>
      <ContentGridSection block={list} place={place} />
    </>
  );
  return (
    <>
      <style href="kf-showroom" precedence="medium">
        {SHOWROOM_CSS}
      </style>
      <ShowroomDoor
        works={works}
        sets={sets}
        prices={prices}
        look={block.look}
        sideCm={block.sideCm}
        hang={block.hang}
        light={lightAddress(roomLight(block, works))}
        name={store.name}
        line={block.title.trim()}
        title={block.title.trim() || s.title}
        text={block.text.trim() || (sized ? s.textSized : s.text)}
        count={fillWords(twoRooms ? s.twoRooms : works.length === 1 ? s.workOne : s.workMany, { n: works.length })}
        words={showroomRoomWords(m, s, sized)}
        shop={place.owner && data.shop ? { ...data.shop, redraw: place.redraw === true } : null}
        stockAt={data.shop ? { store: data.shop.store, market: data.shop.market } : null}
        sticker={stickerWords(block, s.sold)}
        dates={dates ? doorDates(dates, s, data.locale, store.timeZone) : null}
        track={tagged ? currency : null}
        edit={editAt}
        eager={eager}
        listed={block.list !== false}
      />
      {block.list === false ? (
        // The list switched off (D1077): the page shows the door alone. The same works are still here for whoever asks for them (the
        // door's link), for a browser the room cannot be shown in (the door shows them itself) and for one without scripts.
        <>
          <noscript>
            <style>{".kfs-under{display:block}.kfs-aslist{display:none}"}</style>
          </noscript>
          <div className="kfs-under" data-showroom-list="">
            {under}
          </div>
        </>
      ) : (
        under
      )}
    </>
  );
}
