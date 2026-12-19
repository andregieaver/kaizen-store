import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { ConfirmButton, DeliveryAddressForm, DeliverySetupForm } from "@/components/lazy/deliveries";
import { PolicyLink } from "@/components/policy-link";
import { myBidSentence } from "@/lib/auction";
import { auctionText } from "@/lib/auction-text";
import { momentWords } from "@/lib/buying-dates";
import { accountsShown } from "@/lib/customer-accounts";
import { t } from "@/lib/i18n";
import { homeMarket, inView, isNative } from "@/lib/markets";
import { formatMoney } from "@/lib/money";
import { marketPath } from "@/lib/paths";
import { finishBidderCard, getBidder } from "@/server/auction-bidders";
import { myBids } from "@/server/auctions";
import { getCustomer } from "@/server/customers";
import { resolveShop } from "@/server/shop";
import { pageShopOrMoved } from "@/server/shop-page";

import { bidderAddressAction, bidderCardAction, removeBidderCardAction } from "./actions";

type Props = PageProps<"/s/[store]/[market]/account/bidding">;

export const metadata: Metadata = { robots: { index: false, follow: false } };

const card = "flex flex-col gap-4 rounded-lg border border-border p-5";

/**
 * Bidding in My account (D1059, `docs/showroom.md` step S7): the address a won work is sent to and the card its price is charged to, which
 * a person keeps before a first bid and changes or removes here. A plain page inside My account, like Your courses: signed out it is My
 * account's own page, and it is there only in a store that sells by auction, or for a person who keeps details from one that did.
 */
export default async function AccountBiddingPage({ params, searchParams }: Props) {
  // A country, language or currency the store no longer offers moves to one it does before the boundary, as a 308 (D178).
  await pageShopOrMoved("/account/bidding");
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-surface" />}>
        <AccountBidding params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function AccountBidding({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const { store: storeSlug, market: marketSlug } = await params;
  const shop = await resolveShop(storeSlug, marketSlug);
  if (!shop || !accountsShown(shop.store)) notFound();
  const { store, market } = shop;
  // Bids are taken in the store's own country and its own currency (`commerce.place_bid()`): the page is that market's.
  const home = homeMarket(store);
  if (!home) notFound();
  if (market.code !== home.code) redirect(marketPath(store.slug, home.slug, "/account/bidding"));
  if (!isNative(market)) redirect(marketPath(store.slug, inView(market, { currency: market.nativeCurrency }).slug, "/account/bidding"));
  const account = marketPath(store.slug, market.slug, "/account");
  const customer = await getCustomer(store.id);
  if (!customer) redirect(account);

  const w = auctionText(market.lang);
  const d = t(market.lang).deliveries;
  // Back from Stripe with the card saved, or from removing it.
  const query = await searchParams;
  let notice: string | null = null;
  if (typeof query.setup === "string" && query.setup.startsWith("cs_")) {
    if (await finishBidderCard(store.id, customer.id, query.setup)) notice = w.cardSaved;
  }
  if (query.card === "removed") notice = w.removed;
  if (query.card === "bidding") notice = w.removeBidding;
  if (query.card === "try_again") notice = w.removeTryAgain;

  const [bidder, bids] = await Promise.all([getBidder(store.id, customer.id, market.code), myBids(store.id, customer.id, market.locale)]);
  if (!bidder.holds && !bidder.known) notFound();
  const { heading: bidsHeading, ...bidWords } = w.mine;
  const here = bidder.address.country === market.code ? bidder.address : {};
  const address = {
    name: here.name ?? customer.name,
    line1: here.line1 ?? "",
    line2: here.line2 ?? "",
    postalCode: here.postalCode ?? "",
    city: here.city ?? "",
    phone: here.phone ?? customer.phone,
  };
  const addressLabels = { name: d.name, line1: d.line1, line2: d.line2, postalCode: d.postalCode, city: d.city, phone: d.phone };
  const setup = (
    <DeliverySetupForm
      action={bidderCardAction.bind(null, store.slug, market.slug)}
      schedules={[]}
      chosen={null}
      address={address}
      labels={{ ...addressLabels, deliveryDay: "", address: d.address, consent: w.consent, submit: w.submit, saving: d.saving, problems: d.problems }}
    />
  );
  return (
    <>
      <div>
        <PolicyLink policy="intent" href={account} className="text-sm underline">
          ← {t(market.lang).account.title}
        </PolicyLink>
        <h1 className="mt-2 text-3xl font-heading tracking-tight">{w.title}</h1>
        <p className="mt-2 text-muted">{w.intro}</p>
      </div>
      {notice && (
        <p role="status" className="rounded-lg bg-accent px-4 py-3 text-accent-foreground" data-bidding-notice>
          {notice}
        </p>
      )}
      {bids.length > 0 && (
        <section aria-labelledby="bidding-mine" className={card} data-bidding-mine>
          <h2 id="bidding-mine" className="text-xl font-heading">
            {bidsHeading}
          </h2>
          <ul className="flex flex-col divide-y divide-border">
            {bids.map((row) => (
              <li key={row.lotId} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0" data-my-bid={row.bid.standing}>
                <PolicyLink policy="intent" href={marketPath(store.slug, market.slug, `/p/${row.handle}`)} className="font-medium underline">
                  {row.title}
                </PolicyLink>
                <span className="text-sm text-muted">
                  {myBidSentence(row.bid, bidWords, (minor) => formatMoney(minor, row.currency, market.locale, market.priceStyle), (at) => (at ? momentWords(at, market.locale, store.timeZone) : ""))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {bidder.ready ? (
        <>
          <section aria-labelledby="bidding-card" className={card} data-bidding-ready>
            <h2 id="bidding-card" className="text-xl font-heading">
              {w.cardHeading}
            </h2>
            <p>
              <span className="font-medium">{bidder.cardLabel}</span>
              <span className="block text-sm text-muted">{w.ready}</span>
            </p>
            <details>
              <summary className="min-h-11 cursor-pointer content-center text-sm underline">{w.change}</summary>
              <div className="mt-4">{setup}</div>
            </details>
            <ConfirmButton action={removeBidderCardAction.bind(null, store.slug, market.slug)} label={w.remove} question={w.removeAsk} />
          </section>
          <section aria-labelledby="bidding-address" className={card}>
            <h2 id="bidding-address" className="text-xl font-heading">
              {w.addressHeading}
            </h2>
            <DeliveryAddressForm
              action={bidderAddressAction.bind(null, store.slug, market.slug)}
              address={address}
              labels={{ ...addressLabels, save: d.saveAddress, saving: d.saving, saved: d.addressSaved, tryAgain: d.tryAgain }}
            />
          </section>
        </>
      ) : (
        <section aria-labelledby="bidding-setup" className={card} data-bidding-setup>
          <h2 id="bidding-setup" className="text-xl font-heading">
            {w.setUp}
          </h2>
          {bidder.hasCard && !bidder.cardCurrent && <p className="text-muted">{w.cardOld}</p>}
          {setup}
          {bidder.hasCard && <ConfirmButton action={removeBidderCardAction.bind(null, store.slug, market.slug)} label={w.remove} question={w.removeAsk} />}
        </section>
      )}
    </>
  );
}
