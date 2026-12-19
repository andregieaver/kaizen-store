"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { addressOfForm } from "@/lib/delivery-address";
import { homeMarket } from "@/lib/markets";
import { marketPath } from "@/lib/paths";
import { siteUrl } from "@/lib/site";
import { removeBidderCard, setBidderAddress, startBidderCard } from "@/server/auction-bidders";
import { getCustomer } from "@/server/customers";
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
