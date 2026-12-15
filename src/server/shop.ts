import "server-only";

import { permanentRedirect, notFound } from "next/navigation";

import { splitSiteVersions } from "@/lib/ab-site";
import { HOUSE_SLUG } from "@/lib/house-routing";
import { keptChoices, marketChoices } from "@/lib/localization";
import { movedMarketSlug } from "@/lib/market-move";
import { findMarket, type Market } from "@/lib/markets";
import { featureOn, requirementMet, type FeatureRequirement } from "@/lib/store-features";

import { log } from "./log";
import { locationIn, missOrRedirect } from "./redirect-resolve";
import { getCourseSiteStore, getOpenStore, getServingStore, templateStoreSlug, type Store } from "./stores";

/**
 * A market the store offers as a place names it: a country's code (its own view) or a market address such as `no-en-eur` (the view a
 * shopper chose); the store's own country when none is named. Null for one it does not offer now (D178): what sells and what is offered to
 * a shopper outside a page of the store (WordPress) asks this.
 */
export function offeredMarketIn(store: Store, ref: string | null | undefined): Market | undefined {
  if (!ref) return store.markets[0];
  return findMarket(store.markets, ref.toLowerCase(), marketChoices(store.localization)) ?? undefined;
}

/**
 * One of a store's markets as a place on one of its pages names it: offered, or else one the store had or a view it no longer offers (D178),
 * for the parts of a page whose route already decided it is to be drawn there (an order's page in a country no longer offered). The store's
 * own country when none is named.
 */
export function marketIn(store: Store, ref: string | null | undefined): Market | undefined {
  if (!ref) return store.markets[0];
  return offeredMarketIn(store, ref) ?? findMarket(store.allMarkets, ref.toLowerCase(), keptChoices(store.localization)) ?? undefined;
}

export type Shop = { store: Store; market: Market; ab: Record<string, string> };

/**
 * An open store and one of the markets it offers, from URL params, or null. The market is the country shown in the language and currency its
 * address names (D109): `no`, `no-en`, `no-eur`, `no-en-eur`, each only while the store offers it (D178: Several countries, languages and
 * currencies); `ab` is the versions of site-wide A/B tests the address carries (test token → version), empty for everyone but a visitor in
 * another version of such a test. A page that finds none calls `marketMoved()`.
 */
export async function resolveShop(storeSlug: string, marketParam: string): Promise<Shop | null> {
  // A visitor in another version of a test of the header, footer or product layout (D148) is served the market's pages under
  // an address with the versions after it: they are taken off here, so the market, and every link made from it, is the real one.
  const { market: marketSlug, versions: ab } = splitSiteVersions(marketParam);
  const store = await getOpenStore(storeSlug);
  const market = store ? findMarket(store.markets, marketSlug, marketChoices(store.localization)) : null;
  return store && market ? { store, market, ab } : null;
}

/**
 * The same for the pages of what a shopper already bought (D178, `docs/store-features.md` 4d): an order and its terms, a withdrawal, a
 * return, a hosted invoice or credit note, a download, a subscription, an unsubscribe link and an order in My account. They open in the
 * country, language and currency they were bought in whether or not the store still offers them, so a link in an email keeps working.
 * Paying a draft order and a change are not after-sale: they sell, and ask `resolveShop()`.
 */
export async function resolveAfterSaleShop(storeSlug: string, marketParam: string): Promise<Shop | null> {
  const offered = await resolveShop(storeSlug, marketParam);
  if (offered) return offered;
  const { market: marketSlug, versions: ab } = splitSiteVersions(marketParam);
  // A workspace (D748 E7) has these pages too: its contracts are signed, its invoices read and its emails unsubscribed from here.
  const store = await getServingStore(storeSlug);
  const market = store ? findMarket(store.allMarkets, marketSlug, keptChoices(store.localization)) : null;
  return store && market ? { store, market, ab } : null;
}

/**
 * The shop of a course site (D1005): an open store's, as `resolveShop()` gives it, or a workspace's (D748 E7, `getCourseSiteStore()`). A
 * workspace has no shop, so only the pages a learner uses ask this: the courses and their lessons, signing in, My account and its courses
 * and privacy. Everything that sells or shows the store's site asks `resolveShop()`.
 */
export async function resolveCourseShop(storeSlug: string, marketParam: string): Promise<Shop | null> {
  const { market: marketSlug, versions: ab } = splitSiteVersions(marketParam);
  const store = await getCourseSiteStore(storeSlug);
  const market = store ? findMarket(store.markets, marketSlug, marketChoices(store.localization)) : null;
  return store && market ? { store, market, ab } : null;
}

/** Whether the store offers this country now (D178): one of its markets, while Several countries is on or as its own country. */
export const countryOffered = (store: Pick<Store, "markets">, code: string): boolean => store.markets.some((m) => m.code === code);

/**
 * What a page calls where it found no shop: the same page in the market that offers what the address asked (D178, `movedMarketSlug()`), for
 * good (308, `path` being the address after the market, `query` the request's where the route has it), or the 404 it was. The decision is
 * made from the cached store alone, so the status is the response's. Never returns.
 */
export async function marketMoved(storeSlug: string, marketParam: string, path = "/", query = ""): Promise<never> {
  const store = await getOpenStore(storeSlug);
  const to = store ? movedMarketSlug(store, splitSiteVersions(marketParam).market) : null;
  if (store && to) permanentRedirect(locationIn(store.slug, to, `${path || "/"}${query}`));
  notFound();
}

/**
 * A page's shop, or, for a market it does not offer, the move to one that does (308) or the 404 (`marketMoved()`). A page whose content
 * streams in a `<Suspense>` calls it before the boundary, so the move is the response's status and not a redirect in a page already sent.
 */
export async function shopOrMoved(storeSlug: string, marketParam: string, path = "/"): Promise<Shop> {
  return (await resolveShop(storeSlug, marketParam)) ?? marketMoved(storeSlug, marketParam, path);
}

/** The same for a page of a course site (D1005, `resolveCourseShop()`): a workspace that teaches has the page too. */
export async function courseShopOrMoved(storeSlug: string, marketParam: string, path = "/"): Promise<Shop> {
  return (await resolveCourseShop(storeSlug, marketParam)) ?? marketMoved(storeSlug, marketParam, path);
}

/**
 * Store and market params to prerender at build time: the template store's markets, and Kaizena Flow's own store's while its site is
 * served from it (D484, bloat review step 0.3). Other stores render on first visit and are then cached. Cache Components needs at
 * least one entry; "_" simply renders a 404.
 */
export async function prerenderedShops(): Promise<{ store: string; market: string }[]> {
  const slug = await templateStoreSlug();
  const store = slug ? await getOpenStore(slug) : null;
  const params = store
    ? store.markets.map((market) => ({ store: store.slug, market: market.slug }))
    : [];
  if (slug !== HOUSE_SLUG) {
    // A build must not fail because the switch could not be read: the house store is then left to its first visit.
    try {
      const house = await getOpenStore(HOUSE_SLUG);
      if (house?.onSite) params.push(...house.markets.map((market) => ({ store: house.slug, market: market.slug })));
    } catch (error) {
      log("warn", "shop.prerender_house_failed", {}, error);
    }
  }
  return params.length > 0 ? params : [{ store: "_", market: "_" }];
}

/**
 * The same, for a route of a store feature (D178): null while the feature is off, so the route answers as for an address that is not
 * there. The pattern for a feature's storefront routes: `const shop = await resolveFeatureShop(store, market, "business"); if (!shop)
 * notFound();`. A component inside a page asks `featureOn(store, id)` of the store it was given.
 */
export async function resolveFeatureShop(
  storeSlug: string,
  marketParam: string,
  feature: FeatureRequirement,
): Promise<Shop | null> {
  const shop = await resolveShop(storeSlug, marketParam);
  return shop && requirementMet(shop.store, feature) ? shop : null;
}

/**
 * The online shop's own routes and actions (D178 step 5, `docs/store-features.md` 4e): the cart, checkout, wishlists, search, a product's
 * pickers. Null while the shop is off (the store is a website), so a stale page's action or a route answers as for an address that is not
 * there. A page that would move a market (`marketMoved()`) resolves with `resolveShop()` first and asks `sellingPageOr404()` after.
 */
export const resolveSellingShop = (storeSlug: string, marketParam: string): Promise<Shop | null> => resolveFeatureShop(storeSlug, marketParam, "shop");

/**
 * Where a course's pass is bought (D1008, `docs/courses.md` C4.2): a store's shop, or a workspace's course site while the account teaches
 * (read at the request: buying is a post, never prerendered). A workspace sells nothing else: its cart and checkout pages stay a 404.
 */
export async function resolveCoursePassShop(storeSlug: string, marketParam: string): Promise<Shop | null> {
  const selling = await resolveSellingShop(storeSlug, marketParam);
  if (selling) return selling;
  const teaching = await resolveCourseShop(storeSlug, marketParam);
  if (!teaching?.store.workspace) return null;
  const { coursesOn } = await import("@/lib/extensions");
  return coursesOn(teaching.store) ? teaching : null;
}

/**
 * What a page of the online shop (a product, All products, a category or tag, the cart, checkout, wishlists, search) calls once it has its
 * shop (D178 step 5): while the shop is off, the store's 404, or a manual redirect's target where one names the address (D168's rule: a
 * lookup only where the request would be a 404). Returns while the shop is on. Called before a page's `<Suspense>`, so the 404 is the
 * response's status.
 */
export async function sellingPageOr404(shop: Shop, path: string, query = ""): Promise<void> {
  if (!featureOn(shop.store, "shop")) await missOrRedirect(shop, path, query);
}
