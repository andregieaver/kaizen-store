import type { ReactNode } from "react";

import { AuctionBidForm } from "@/components/lazy/auction";
import { PolicyLink } from "@/components/policy-link";
import { fill } from "@/lib/auction";
import { auctionText } from "@/lib/auction-text";
import { momentWords } from "@/lib/buying-dates";
import { homeMarket, isNative, type Market } from "@/lib/markets";
import { formatMoney } from "@/lib/money";
import { marketPath } from "@/lib/paths";
import { placeBidAction } from "@/app/s/[store]/[market]/(shop)/account/bidding/actions";
import { getBidder } from "@/server/auction-bidders";
import { saidOf } from "@/server/auction-said";
import { auctionStates, openBids } from "@/server/auctions";
import type { ProductDetail } from "@/server/catalog";
import { getCustomer } from "@/server/customers";
import type { Store } from "@/server/stores";


/**
 * A work on auction on its own page (D1060), where everything that buys would stand: what it stands at, what the visitor is to it, and
 * the one thing they can do next (sign in, keep an address and a card, or bid). Null for a work no showroom sells by auction, whose page
 * then says its dates as before. Loaded with import() only for a work its dates hold with no date to say.
 */
export async function auctionPanel({ store, market, product }: { store: Store; market: Market; product: ProductDetail }): Promise<ReactNode | null> {
  const customer = await getCustomer(store.id);
  const state = (await auctionStates(store.id, [product.id], customer?.id ?? null)).get(product.id);
  if (!state) return null;
  const w = auctionText(market.lang);
  const home = homeMarket(store);
  const here = home && market.code === home.code && isNative(market);
  const base = marketPath(store.slug, market.slug);
  const link = "button-primary rounded-button inline-flex min-h-11 items-center self-start px-5 text-sm font-medium";

  let next: ReactNode = null;
  if (state.status === "live") {
    if (!here && home) {
      next = (
        <p className="text-sm">
          {fill(w.bid.elsewhere, { currency: home.nativeCurrency })}{" "}
          <PolicyLink policy="intent" href={marketPath(store.slug, home.slug, `/p/${product.handle}`)} className="underline">
            {w.bid.elsewhereLink}
          </PolicyLink>
        </p>
      );
    } else if (!customer) {
      next = (
        <PolicyLink policy="intent" href={`${base}/account`} className={link} data-auction-next="sign-in">
          {w.bid.signIn}
        </PolicyLink>
      );
    } else {
      const bidder = await getBidder(store.id, customer.id, market.code);
      if (!bidder.ready) {
        next = (
          <PolicyLink policy="intent" href={`${base}/account/bidding`} className={link} data-auction-next="ready">
            {w.bid.getReady}
          </PolicyLink>
        );
      } else {
        const currency = state.currency ?? market.nativeCurrency;
        // The least the next bid must be: the lot's own answer, or before a first bid the work's own price, where it starts.
        const least = state.minMinor ?? (product.variants.length === 1 ? product.variants[0].price.amountMinor : null);
        next = (
          <AuctionBidForm
            action={placeBidAction.bind(null, store.slug, market.slug, product.id)}
            labels={{
              // Open bidding (D1062) takes each bid as the amount offered; hidden limits take the most the bidder would pay.
              limit: fill(state.open ? w.bid.amount : w.bid.limit, { currency }),
              least: least === null ? "" : fill(w.bid.least, { price: formatMoney(least, currency, market.locale, market.priceStyle) }),
              help: state.open ? w.bid.amountHelp : w.bid.limitHelp,
              binding: fill(w.bid.binding, { card: bidder.cardLabel }),
              place: w.bid.place,
              placing: w.bid.placing,
            }}
          />
        );
      }
    }
  }
  // Open bidding shows every bid on the lot, numbered, never named (D1062); hidden limits show none.
  const bids = state.open && state.lotId ? await openBids(store.id, state.lotId, customer?.id ?? null) : [];
  return (
    <div className="flex flex-col gap-4" data-auction={state.status}>
      <p className="font-medium" data-auction-stands="">
        {saidOf(state, market, store.timeZone)}
      </p>
      {state.mine && (
        <p className={state.mine === "leading" ? "rounded-lg bg-accent px-4 py-3 text-accent-foreground" : "text-sm"} data-auction-mine={state.mine}>
          {state.mine === "leading" ? w.bid.leading : w.bid.outbid}
        </p>
      )}
      {next}
      {bids.length > 0 && (
        <section aria-label={w.bids.heading} className="flex flex-col gap-2" data-auction-bids="">
          <h2 className="text-sm font-medium">{w.bids.heading}</h2>
          <ol className="flex flex-col divide-y divide-border text-sm">
            {bids.map((bid) => (
              <li key={`${bid.bidder}-${bid.at}`} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2" data-auction-bid-row={bid.mine ? "mine" : ""}>
                <span>
                  {fill(w.bids.bidder, { n: String(bid.bidder) })}
                  {bid.mine && <span className="text-muted"> ({w.bids.you})</span>}
                </span>
                <span className="font-medium tabular-nums">{formatMoney(bid.amountMinor, state.currency ?? market.nativeCurrency, market.locale, market.priceStyle)}</span>
                <span className="w-full text-muted">{momentWords(bid.at, market.locale, store.timeZone)}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
