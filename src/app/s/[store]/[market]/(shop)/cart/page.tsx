import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { PayRouteGuard } from "@/components/pay-route-guard";
import { RolePage } from "@/components/role-page";
import { t } from "@/lib/i18n";
import { type Market, isInternational, regionName } from "@/lib/markets";
import { marketHome } from "@/lib/paths";
import { countryOffered, marketMoved, resolveAfterSaleShop, resolveShop, sellingPageOr404 } from "@/server/shop";
import type { Store } from "@/server/stores";
import { getCartVatCountry, vatCountryChoices } from "@/server/cart-vat-country";

import { CartContents } from "./cart-contents";
import { cartParts } from "./cart-parts";
import { vatCountryAction } from "./actions";

type Props = PageProps<"/s/[store]/[market]/cart">;

async function load(params: Props["params"]) {
  const { store, market } = await params;
  return resolveShop(store, market);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const shop = await load(params);
  return shop ? { title: t(shop.market.lang).cart, robots: { index: false } } : {};
}

/** The cart page: the store's own page for it (D113), where one is chosen; else a heading over the cart. */
export default async function CartPage({ params, searchParams }: Props) {
  const shop = await load(params);
  if (!shop) {
    const { store: storeSlug, market: marketSlug } = await params;
    // A cart in a country the store no longer sells to (D178) says so and leads to the store's own country; one in a language or currency
    // no longer offered moves to the same country's own address, where the cart is (a cart is the country's, whatever it is shown in).
    const kept = await resolveAfterSaleShop(storeSlug, marketSlug);
    if (kept && !countryOffered(kept.store, kept.market.code) && kept.store.markets[0]) return <CountryClosed store={kept.store} market={kept.market} />;
    return marketMoved(storeSlug, marketSlug, "/cart");
  }
  // A website (D178 step 5: the online shop off) has no cart.
  await sellingPageOr404(shop, "/cart");
  const { store, market } = shop;
  const m = t(market.lang);

  return (
    <>
      {/* Loads the page afresh if the document has been elsewhere: nothing another page added runs where a card is typed (wave 1, 1e). */}
      <PayRouteGuard store={store.slug} />
      <RolePage store={store} market={market} ab={shop.ab} role="cart" route={{ part: "cart", query: searchParams }} storePart={cartParts}>
        <h1 className="mb-6 text-3xl font-heading tracking-tight">{m.cart}</h1>
        {isInternational(market.code) && (
          // Reads the cart's cookie, so it streams like the cart's lines below it.
          <Suspense fallback={null}>
            <InternationalCountry store={store} market={market} />
          </Suspense>
        )}
        {/* The placeholder holds a screen's height: React shows a streamed part at most every 300 ms, and a short placeholder put the
            footer on screen meanwhile, where its links were fetched ahead and then jumped away as the lines came (CI run 44529582895:
            the money path's cart at 21 router requests, six of them for the footer's three links; 15 without them). */}
        <Suspense
          fallback={
            <div className="min-h-svh">
              <div className="h-40 animate-pulse rounded-lg bg-surface" />
            </div>
          }
        >
          <CartContents store={store} market={market} m={m} />
        </Suspense>
      </RolePage>
    </>
  );
}

/** The cart of a country the store no longer sells to (D178): nothing can be ordered from it, and the store's own country is a link away. */
function CountryClosed({ store, market }: { store: Store; market: Market }) {
  const m = t(market.lang);
  const home = store.markets[0];
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-heading tracking-tight">{m.cart}</h1>
      <p role="status">{m.cartCountryClosed(regionName(market.code, market.locale))}</p>
      <p>
        <Link href={marketHome(store.slug, home.slug)} hrefLang={home.lang} className="underline">
          {m.cartGoHome(regionName(home.code, market.locale))}
        </Link>
      </p>
    </div>
  );
}

/**
 * The international market's cart (D926): one euro price, VAT included, whose VAT is the buyer's country's, so the buyer says which country they
 * are in before checkout opens (`vatCountryAction()`); a buyer in a country the store sells in on its own is pointed to its store.
 */
async function InternationalCountry({ store, market }: { store: Store; market: Market }) {
  const m = t(market.lang);
  const w = m.cartInternational;
  const own = store.markets.filter((other) => !isInternational(other.code));
  const [chosen, choices] = await Promise.all([
    getCartVatCountry({ storeId: store.id, market }),
    vatCountryChoices(own.map((country) => country.code)),
  ]);
  const named = choices
    .map((choice) => ({ code: choice.code, name: regionName(choice.code, market.locale) }))
    .sort((a, b) => a.name.localeCompare(b.name, market.locale));
  return (
    <div className="mb-6 flex flex-col gap-3 rounded-lg bg-surface p-4 text-sm" data-international-country>
      <form action={vatCountryAction.bind(null, store.slug, market.slug)} className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-0 flex-col gap-1">
          <span className="font-medium">{w.label}</span>
          <select key={chosen ?? ""} name="country" defaultValue={chosen ?? ""} required className="min-h-11 rounded-md border border-border bg-background px-3">
            <option value="" disabled>
              —
            </option>
            {named.map((country) => (
              <option key={country.code} value={country.code}>
                {country.name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="min-h-11 rounded-button border border-border px-4 font-medium">
          {w.use}
        </button>
      </form>
      {!chosen && <p role="status">{w.help}</p>}
      {own.length > 0 && (
        <div className="flex flex-col gap-1">
          <p>{w.otherStores}</p>
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {own.map((country) => (
              <li key={country.code}>
                <Link href={marketHome(store.slug, country.slug)} hrefLang={country.lang} className="underline">
                  {regionName(country.code, market.locale)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
