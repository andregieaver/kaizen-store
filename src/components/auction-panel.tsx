import type { ReactNode } from "react";

import { AuctionBidForm } from "@/components/lazy/auction";
import { PolicyLink } from "@/components/policy-link";
import { auctionText } from "@/lib/auction-text";
import { homeMarket, isNative, type Market } from "@/lib/markets";
import { formatMoney } from "@/lib/money";
import { marketPath } from "@/lib/paths";
import { placeBidAction } from "@/app/s/[store]/[market]/(shop)/account/bidding/actions";
import { getBidder } from "@/server/auction-bidders";
import { saidOf } from "@/server/auction-said";
import { auctionStates } from "@/server/auctions";
import type { ProductDetail } from "@/server/catalog";
import { getCustomer } from "@/server/customers";
import type { Store } from "@/server/stores";

const fill = (sentence: string, values: Record<string, string>) => sentence.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);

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
              limit: fill(w.bid.limit, { currency }),
              least: least === null ? "" : fill(w.bid.least, { price: formatMoney(least, currency, market.locale, market.priceStyle) }),
              help: w.bid.limitHelp,
              binding: fill(w.bid.binding, { card: bidder.cardLabel }),
              place: w.bid.place,
              placing: w.bid.placing,
            }}
          />
        );
      }
    }
  }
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
    </div>
  );
}
