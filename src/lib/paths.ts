import { siteUrl } from "./site";
import { parseMarketSlug } from "./market-slug";
import { addressSegment, storeAddress, type StoreAddress } from "./store-address";
import { publicVar } from "./public-env";

/**
 * Where stores live (P2, P7). Once `NEXT_PUBLIC_STORE_DOMAIN` is set (e.g.
 * `kaizenstores.com`, or `localhost:3000` to try it locally), each store has
 * its own host, `{slug}.{domain}`, a different site from Kaizen's so that
 * nothing a store adds can reach the admin. Until then stores are served
 * under `/s/{slug}` on Kaizen's own host.
 *
 * Read at build time: the host routing of `{store}.{domain}` in `next.config.ts` is built from it.
 */
export function storeDomain(): string | null {
  const value = publicVar.storeDomain()?.trim().toLowerCase();
  if (!value) return null;
  if (!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?::\d{2,5})?$/.test(value)) {
    throw new Error(`NEXT_PUBLIC_STORE_DOMAIN must be a host name such as kaizenstores.com, not "${value}".`);
  }
  return value;
}

/**
 * A store's own domains (P8): its primary, if any, and every active one; `languages` names the domains that are a language's own (D313,
 * `docs/language-domains.md`: a language, two letters, to its domain) and `countries` a country's own (D338: a market code in lower case to
 * its domain; a store has one kind or the other), each also in `hosts`.
 */
export type StoreHosts = Record<string, { primary: string | null; hosts: string[]; languages?: Record<string, string>; countries?: Record<string, string> }>;

/**
 * The stores' own domains as this process last read them (bloat review step 2.35, D1041): `getStore()` and the proxy's few-second facts
 * tell it what they read (`rememberStoreHosts()`), as `getStore()` tells `rememberStoreAddress()` a store's address shape, so links made
 * after are on the store's primary and its languages' and countries' own domains. A store not read yet in this process has none: its
 * links are on `{store}.{store domain}`, which leads to its primary. No deployment holds them any more: the proxy looks a domain up when
 * a request arrives (`storeOfOwnHost()`).
 */
const knownHosts = new Map<string, StoreHosts[string]>();

/** Notes a store's own domains as just read (`storeHostsFrom()` of its active domains), or that it has none. */
export function rememberStoreHosts(storeSlug: string, hosts: StoreHosts[string] | null): void {
  if (hosts) knownHosts.set(storeSlug, hosts);
  else knownHosts.delete(storeSlug);
}

/**
 * A store's active domains, as its reads select them (a JSON array of `{ hostname, primary, language, market }`, the market in lower
 * case), into what links read (frozen, as one answer is shared by every caller); null for a store without one. Anything else in the list
 * is skipped.
 */
export function storeHostsFrom(rows: unknown): StoreHosts[string] | null {
  if (!Array.isArray(rows)) return null;
  const entry: { primary: string | null; hosts: string[]; languages?: Record<string, string>; countries?: Record<string, string> } = { primary: null, hosts: [] };
  for (const row of rows as Record<string, unknown>[]) {
    if (!row || typeof row.hostname !== "string" || row.hostname === "") continue;
    entry.hosts.push(row.hostname);
    if (row.primary === true) entry.primary = row.hostname;
    // A language's own domain (D313).
    if (typeof row.language === "string" && row.language) entry.languages = { ...entry.languages, [row.language]: row.hostname };
    // A country's own domain (D338), keyed by its market code in lower case, as addresses write it.
    if (typeof row.market === "string" && row.market) entry.countries = { ...entry.countries, [row.market.toLowerCase()]: row.hostname };
  }
  if (entry.hosts.length === 0) return null;
  Object.freeze(entry.hosts);
  if (entry.languages) Object.freeze(entry.languages);
  if (entry.countries) Object.freeze(entry.countries);
  return Object.freeze(entry);
}

/** A host's origin: plain http with the local port when trying hosts on localhost. */
export function hostOrigin(host: string): string {
  const local = storeDomain()?.match(/^localhost(:\d+)?$/);
  return local ? `http://${host}${local[1] ?? ""}` : `https://${host}`;
}

// ---------------------------------------------------------------------------
// Kaizena Flow's site served from its own store (D484)
// ---------------------------------------------------------------------------

const onSite = new Set<string>();

/**
 * Notes whether a store's pages are Kaizena Flow's own site now (D484: Kaizena Flow's own store while the switch is on). `getStore()` calls
 * it with what it read, as it does `rememberStoreAddress()`, so links made after are on Kaizena Flow's own host.
 */
export function rememberSiteStore(storeSlug: string, on: boolean): void {
  if (on) onSite.add(storeSlug);
  else onSite.delete(storeSlug);
}

/**
 * The store's own address: Kaizena Flow's own while its pages are the site (D484), else its primary custom domain (P8), else
 * `{slug}.{store domain}`, e.g. `https://demo.kaizenstore.site`; null while stores are under Kaizen's.
 */
export function storeOrigin(storeSlug: string): string | null {
  if (onSite.has(storeSlug)) return siteUrl();
  const domain = storeDomain();
  if (!domain) return null;
  const primary = knownHosts.get(storeSlug)?.primary;
  return hostOrigin(primary ?? `${storeSlug}.${domain.split(":")[0]}`);
}

/**
 * The path in front of a store's markets on its own pages: nothing on its own
 * host, `/s/{slug}` until then. Links inside a store use it as it is; links
 * from anywhere else go through `storeHref()`.
 */
export function storeBase(storeSlug: string): string {
  return storeDomain() || onSite.has(storeSlug) ? "" : `/s/${storeSlug}`;
}

/** The store's front door (its country chooser) as a path on its own pages: never empty. */
export function storeHome(storeSlug: string): string {
  return storeBase(storeSlug) || "/";
}

/** The domains of a store that are a language's own (D313), language (two letters) to host name; empty for most stores. */
export function languageHosts(storeSlug: string): Record<string, string> {
  return storeDomain() ? (knownHosts.get(storeSlug)?.languages ?? {}) : {};
}

/** The domains of a store that are a country's own (D338), market code (lower case) to host name; empty for most stores. */
export function countryHosts(storeSlug: string): Record<string, string> {
  return storeDomain() ? (knownHosts.get(storeSlug)?.countries ?? {}) : {};
}

/** Whether a store has a language or a country on a domain of its own (D313, D338): its markets are then on more than one origin. */
export function hasMarketHosts(storeSlug: string): boolean {
  return Object.keys(languageHosts(storeSlug)).length > 0 || Object.keys(countryHosts(storeSlug)).length > 0;
}

/** A market slug without its country (`se-en-eur` → `en-eur`, `se` → ``): how it is written on the country's own domain (D338). */
export function withoutCountry(marketSlug: string): string {
  const parsed = parseMarketSlug(marketSlug);
  if (!parsed) return marketSlug;
  return [...(parsed.lang ? [parsed.lang] : []), ...(parsed.currency ? [parsed.currency.toLowerCase()] : [])].join("-");
}

/** The language a market is shown in, two letters: the slug's (`no-en`), else its country's own where the store's shape says it, else null. */
export function marketLanguage(marketSlug: string, address: StoreAddress | null | undefined): string | null {
  const parsed = parseMarketSlug(marketSlug);
  if (!parsed) return null;
  return parsed.lang ?? address?.owns?.[parsed.country.toLowerCase()] ?? null;
}

/** A market slug without a language (`no-en-eur` → `no-eur`): how it is written on the language's own domain, where the language goes without saying. */
export function withoutLanguage(marketSlug: string, lang: string): string {
  const parsed = parseMarketSlug(marketSlug);
  if (!parsed || parsed.lang !== lang) return marketSlug;
  return [parsed.country.toLowerCase(), ...(parsed.currency ? [parsed.currency.toLowerCase()] : [])].join("-");
}

/** The domain a market's country has of its own (D338), else null. */
export function marketCountryHost(storeSlug: string, marketSlug: string): string | null {
  const parsed = parseMarketSlug(marketSlug);
  return parsed ? (countryHosts(storeSlug)[parsed.country.toLowerCase()] ?? null) : null;
}

/** The domain a market lives on when its country (D338) or its language (D313) has one of its own, else null (the store's address). */
export function marketHost(storeSlug: string, marketSlug: string, address: StoreAddress | null | undefined = storeAddress(storeSlug)): string | null {
  const country = marketCountryHost(storeSlug, marketSlug);
  if (country) return country;
  const lang = marketLanguage(marketSlug, address);
  return lang ? (languageHosts(storeSlug)[lang] ?? null) : null;
}

/**
 * A path inside one market of a store, e.g. `marketPath("demo", "no", "/cart")`. A store that sells in one country has no country in its
 * addresses (D181, `src/lib/store-address.ts`): `marketPath("kaiza", "no", "/cart")` is `/s/kaiza/cart`, and `no-en` is `/s/kaiza/en/cart`.
 * The market's front page on a store's own host is then empty: `marketHome()` where an address cannot be. `address` is the store's shape
 * as this process last read it (`getStore()`), or as the caller knows it (the proxy's facts).
 */
export function marketPath(storeSlug: string, marketSlug: string, path = "", address: StoreAddress | null | undefined = storeAddress(storeSlug)): string {
  // On a country's own domain (D338) the country goes without saying: `se` is `/` there, `se-en` `/en`, `se-eur` `/eur`.
  if (marketCountryHost(storeSlug, marketSlug)) {
    const tail = withoutCountry(marketSlug);
    return `${storeBase(storeSlug)}${tail ? `/${tail}` : ""}${path}`;
  }
  // On a language's own domain (D313) the language goes without saying: `no-en` is `/` there, `no-en-eur` `/eur`, `se-en` `/se`.
  const lang = marketHost(storeSlug, marketSlug, address) ? marketLanguage(marketSlug, address) : null;
  const segment = addressSegment(address, lang ? withoutLanguage(marketSlug, lang) : marketSlug);
  return `${storeBase(storeSlug)}${segment ? `/${segment}` : ""}${path}`;
}

/** A market's front page as a link: `marketPath()`, or `/` where that is empty (a store that sells in one country, on its own host). */
export function marketHome(storeSlug: string, marketSlug: string): string {
  return marketPath(storeSlug, marketSlug) || "/";
}

/** The origin a market's pages are on: its language's own domain (D313), else the store's (`storeSiteUrl()`). */
export function marketOrigin(storeSlug: string, marketSlug: string, address: StoreAddress | null | undefined = storeAddress(storeSlug)): string {
  const host = marketHost(storeSlug, marketSlug, address);
  return host ? hostOrigin(host) : storeSiteUrl(storeSlug);
}

/**
 * A full address inside one market (emails, Stripe, search engines, `hreflang`, a link to another language): `marketPath()` on the market's
 * origin. Never build one as `storeSiteUrl() + marketPath()`: a language with a domain of its own (D313) is on another origin.
 */
export function marketUrl(storeSlug: string, marketSlug: string, path = "", address: StoreAddress | null | undefined = storeAddress(storeSlug)): string {
  return `${marketOrigin(storeSlug, marketSlug, address)}${marketPath(storeSlug, marketSlug, path, address)}`;
}

/**
 * A market's address in a page's metadata (canonical, `hreflang`, share tags): a path under the page's `metadataBase`, as ever, or the full
 * address once the store has a language on a domain of its own (D313), where another language is on another origin.
 */
export function marketMetaPath(storeSlug: string, marketSlug: string, path = "", address: StoreAddress | null | undefined = storeAddress(storeSlug)): string {
  if (!hasMarketHosts(storeSlug)) return marketPath(storeSlug, marketSlug, path, address) || "/";
  return marketUrl(storeSlug, marketSlug, path, address);
}

/**
 * A link from a page of one market to another's (a language or currency choice, the country chooser): a path where both are on one origin,
 * the full address where the other's language has a domain of its own (D313) or the page is on one.
 */
export function marketLink(storeSlug: string, fromMarket: string | null, toMarket: string, path = "", address: StoreAddress | null | undefined = storeAddress(storeSlug)): string {
  const here = fromMarket ? marketHost(storeSlug, fromMarket, address) : null;
  const there = marketHost(storeSlug, toMarket, address);
  return here === there ? marketPath(storeSlug, toMarket, path, address) : marketUrl(storeSlug, toMarket, path, address);
}

/**
 * A link to a store's path (from `storeBase()` or `marketPath()`) from outside
 * the store, such as the admin or Kaizen's pages: on the store's host once it
 * has one. Always at least `/`.
 */
export function storeHref(storeSlug: string, path: string): string {
  return `${storeOrigin(storeSlug) ?? ""}${path}` || "/";
}

/**
 * The store as someone on its staff opens it from the admin (D941): the page asked for (its front door when none is), or, while the
 * store is private (D339, as a store is until it opens), *Preview the store*, which lets the member in first and lands on the front door.
 * A workspace's pages (its course site, D1005) are never private, whatever its row says.
 */
export function staffStoreHref(store: { slug: string; privateMode: boolean; workspace?: boolean }, page?: string): string {
  if (store.privateMode && !store.workspace) return `/api/private/preview?store=${encodeURIComponent(store.slug)}`;
  return page ?? storeHref(store.slug, storeBase(store.slug));
}

/** Every origin the store answers on: its host on the store domain and its own domains as this process last read them (P7, P8). */
export function storeOrigins(storeSlug: string): string[] {
  const domain = storeDomain();
  // Kaizena Flow's own store while its pages are the site (D484): on Kaizena Flow's own host too.
  const site = onSite.has(storeSlug) ? [siteUrl()] : [];
  if (!domain) return site;
  return [...site, ...[`${storeSlug}.${domain.split(":")[0]}`, ...(knownHosts.get(storeSlug)?.hosts ?? [])].map(hostOrigin)];
}

/**
 * Where the admin is, for links to it from a store's pages: nothing while
 * stores are on Kaizen's host, Kaizen's own address once they have theirs.
 */
export function adminOrigin(storeSlug: string): string {
  return storeOrigin(storeSlug) ? siteUrl() : "";
}

/**
 * The origin a store's paths are under, for full addresses (emails, Stripe,
 * search engines): the store's host, or Kaizen's until stores have them.
 */
export function storeSiteUrl(storeSlug: string): string {
  return storeOrigin(storeSlug) ?? siteUrl();
}

/**
 * The full address of one of the store's own files at the root of its pages (`/llms.txt`, `/agents.md`, `/.well-known/ucp`), where it is
 * served: at the root of the store's host once it has one (its primary domain, else `{slug}.{store domain}`), under `/s/{slug}` on Kaizen's
 * until then. Never `storeSiteUrl()` and the path alone: without a host of its own that is Kaizen's root, where no store's file is.
 */
export function storeFileUrl(storeSlug: string, path: string): string {
  return `${storeSiteUrl(storeSlug)}${storeBase(storeSlug)}${path}`;
}

/** The format `commerce.stores.slug` enforces: 3–40 characters. */
const STORE_SLUG = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;

export function isStoreSlug(value: string): boolean {
  return STORE_SLUG.test(value) && !RESERVED_STORE_SLUGS.includes(value);
}

/** Kept in step with the `stores_slug_not_reserved` check. */
export const RESERVED_STORE_SLUGS: readonly string[] = [
  "account",
  "admin",
  "api",
  "app",
  "auth",
  "forgot-password",
  "help",
  "hosting",
  "mail",
  "platform",
  "setup",
  "sign-in",
  "sign-up",
  "status",
  "stores",
  "support",
  // The theme store's own host, `themes.{domain}` (docs/theme-phase-3.md step 3).
  "themes",
  // The page builder's sandbox (D457): `/admin/try` is its own route, and its stores' addresses start `try-`.
  "try",
  "www",
];
