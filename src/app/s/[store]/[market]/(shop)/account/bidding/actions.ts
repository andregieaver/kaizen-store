"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import type { BidFormState } from "@/components/auction-bid-form";
import { parseBid } from "@/lib/auction";
import { auctionText } from "@/lib/auction-text";
import { addressOfForm } from "@/lib/delivery-address";
import { homeMarket } from "@/lib/markets";
import { formatMoney } from "@/lib/money";
import { marketPath } from "@/lib/paths";
import { siteUrl } from "@/lib/site";
import { removeBidderCard, setBidderAddress, startBidderCard } from "@/server/auction-bidders";
import { placeBid } from "@/server/auctions";
import { getCustomer } from "@/server/customers";
import { log } from "@/server/log";
import { resolveShop } from "@/server/shop";

import type { AddressState, StartState } from "../../deliveries/actions";

/**
 * A bidder's address and card (D1059): every change is to the signed-in customer's own, in the market of the store's own country, where
 * bids are taken (`commerce.place_bid()`).
 */

async function signedIn(storeSlug: string, marketSlug: string) {
  const shop = await resolveShop(storeSlug, marketSlug);
  if (!shop || shop.market.code !== homeMarket(shop.store)?.code) return null;
  const customer = await getCustomer(shop.store.id);
  return customer ? { shop, customer } : null;
}

/** Keeps the address, then off to Stripe to save the card. */
export async function bidderCardAction(storeSlug: string, marketSlug: string, _state: StartState, form: FormData): Promise<StartState> {
  const found = await signedIn(storeSlug, marketSlug);
  const address = addressOfForm(form);
  if (!found || !address) return { problem: "address" };
  const { shop, customer } = found;
  const header = (await headers()).get("origin");
  const result = await startBidderCard(
    { storeId: shop.store.id, storeSlug: shop.store.slug, market: shop.market },
    customer,
    { address, consent: form.get("consent") === "on" },
    header ? new URL(header).origin : siteUrl(),
  );
  if (!result.ok) return { problem: result.problem };
  redirect(result.url);
}

export async function bidderAddressAction(storeSlug: string, marketSlug: string, _state: AddressState, form: FormData): Promise<AddressState> {
  const found = await signedIn(storeSlug, marketSlug);
  const address = addressOfForm(form);
  if (!found || !address) return { ok: false };
  const ok = await setBidderAddress(found.shop.store.id, found.customer.id, found.shop.market.code, address);
  refresh();
  return { ok };
}

/** Lets the kept card go; the page says what came of it. */
export async function removeBidderCardAction(storeSlug: string, marketSlug: string): Promise<void> {
  const found = await signedIn(storeSlug, marketSlug);
  if (!found) return;
  const result = await removeBidderCard(found.shop.store.id, found.customer.id);
  redirect(marketPath(storeSlug, marketSlug, `/account/bidding?card=${result}`));
}

/**
 * A bid on a work sold by auction (D1060), from its product page: the amount is the most the signed-in bidder would pay. What came of it
 * is said in one sentence; a bidder who led until now is emailed that they are outbid, after the bid stands.
 */
export async function placeBidAction(storeSlug: string, marketSlug: string, productId: string, _state: BidFormState, form: FormData): Promise<BidFormState> {
  const shop = await resolveShop(storeSlug, marketSlug);
  const customer = shop && (await getCustomer(shop.store.id));
  const lang = shop?.market.lang ?? "en";
  const said = auctionText(lang).bid.said;
  if (!shop || !customer) return { ok: false, text: said.notReady };
  const { store, market } = shop;
  const amount = parseBid(String(form.get("amount") ?? ""), market.nativeCurrency);
  if (amount === null) return { ok: false, text: said.amount };
  if (!/^[0-9a-f-]{36}$/.test(productId)) return { ok: false, text: said.unavailable };
  const result = await placeBid({ storeId: store.id, market }, customer.id, productId, amount);
  if (result.outbid && result.lotId) {
    try {
      await (await import("@/server/shopper-emails")).sendAuctionOutbid(store.id, result.lotId, result.outbid);
    } catch (error) {
      // The bid stands whether or not the email went: the page says where the work stands to whoever opens it.
      log("error", "auction.outbid_email", { storeId: store.id, lotId: result.lotId }, error);
    }
  }
  refresh();
  const money = (minor: number | null) => (minor === null ? "" : formatMoney(minor, market.nativeCurrency, market.locale, market.priceStyle));
  const price = (sentence: string, minor: number | null) => sentence.replace("{price}", money(minor));
  switch (result.said) {
    case "leading":
      return { ok: true, text: price(said.leading, result.priceMinor) };
    case "raised":
      return { ok: true, text: price(said.raised, result.priceMinor) };
    case "outbid":
      return { ok: false, text: price(said.outbid, result.priceMinor) };
    case "low":
      return { ok: false, text: price(said.low, result.minMinor) };
    case "soon":
      return { ok: false, text: said.soon };
    case "over":
      return { ok: false, text: said.over };
    case "not_ready":
      return { ok: false, text: said.notReady };
    default:
      return { ok: false, text: said.unavailable };
  }
}
