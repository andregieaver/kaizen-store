import type { ReactNode } from "react";

import { fillWords, type ShowroomSet } from "@/lib/showroom";
import type { TileFact } from "@/lib/shop-tiles";

import { AddToCart } from "./add-to-cart";
import { BlockLink } from "./block-link";
import type { ShowroomShop, ShowroomWords } from "./showroom-room";
import { TrackContext } from "./shop-track";

/** A set as one work's label offers it now: what can be bought of it (null: nothing just now), what its dates or its auction say, and whether it takes bids. */
export type SetOffer = { set: ShowroomSet; buy: TileFact["buy"]; when: string; bids: boolean };

/**
 * A bundle that sells the work in front together with others of the room (D1078), on its label: its name, linked to its page, how many
 * works it is, its price and its own Add to cart. It stands under the work's own button where the work is sold alone too, and in its place
 * where it is sold only so. Under the work's own button its button is drawn quieter: one main action on a label. A set auctioned as one lot
 * (D1079) takes its bids on its own page, where a button leads; one that cannot be bought now is a press away too.
 */
export function ShowroomSetOffer({ offer: { set, buy, when, bids }, price, shop, words, track }: { offer: SetOffer; price: ReactNode; shop: ShowroomShop; words: ShowroomWords; track: string | null }) {
  // The figure is said only where the set holds nothing but works of this room: a set with a book beside three works is not "4 works".
  const works = set.units === set.works.length ? fillWords(words.setWorks, { n: set.units }) : "";
  return (
    <div className="kfs-set" data-set={set.only ? "only" : "too"}>
      <p className="kfs-set-said">{set.only ? words.setOnly : words.setToo}</p>
      <p className="kfs-set-title">
        <BlockLink href={set.href}>{set.title}</BlockLink>
      </p>
      <div className="kfs-set-facts">
        {works && <p>{works}</p>}
        {price && <div className="kfs-price">{price}</div>}
      </div>
      {when && <p className="kfs-stock">{when}</p>}
      {!buy && (
        <BlockLink href={set.href} className="button-primary kfs-go">
          {bids ? words.bid : words.viewSet}
        </BlockLink>
      )}
      {buy && (
        <TrackContext.Provider
          value={track && set.amount !== null ? { name: set.title, currency: track, variants: { [buy.variantId]: { id: set.sku ?? buy.variantId, price: set.amount } } } : null}
        >
          <AddToCart store={shop.store} market={shop.market} cartHref={shop.cart} redraw={shop.redraw} variantId={buy.variantId} disabled={!buy.canBuy} labels={{ ...words.buy, addToCart: words.addSet }} />
        </TrackContext.Provider>
      )}
    </div>
  );
}
