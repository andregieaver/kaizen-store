import { marketSlug, parseMarketSlug } from "./market-slug";
import type { PriceDecimals } from "./money";
import type { StoreWords } from "./price-words";

/**
 * A market is a country a store sells to (`commerce.markets`), shown to a
 * shopper in a language and a currency (D109). The country decides shipping,
 * VAT and the prices, kept in its own currency; language and currency are the
 * shopper's to choose among those the store offers, and are in the address:
 * `/no`, `/no-en`, `/no-eur`, `/no-en-eur` (`src/lib/market-slug.ts`). A market
 * as the pages get it is the country as shown: `currency` and `locale` are
 * what is shown, `nativeCurrency` what amounts are kept in.
 */
export type Market = {
  /** The address of this view: the country's, with the language and currency when they are not its own. */
  slug: string;
  /** The country, upper case. */
  code: string;
  /** The currency shown. */
  currency: string;
  /** The language shown, e.g. `nb-NO`: also how numbers and dates read. */
  locale: string;
  /** The language subtag for `<html lang>`, e.g. `nb`. */
  lang: string;
  /** The country's name in the language shown, e.g. "Norge". */
  name: string;
  /** The country's own currency: prices and every other amount are kept in it. */
  nativeCurrency: string;
  /** The country's own language, shown at its bare address. */
  ownLocale: string;
  /** What turns an amount in `nativeCurrency` into `currency`: times `factor`, rounded to a multiple of `step` (1 and 1 when they are the same). */
  conversion: { factor: number; step: number };
  /**
   * How prices are shown to shoppers here (D429): with or without decimals on a whole amount (the market's own choice, else the store's),
   * and the store's words around a product's price. `formatMoney(minor, currency, market.locale, market.priceStyle)` writes a shopper's
   * amount; absent (a market read without it) is decimals always and no words.
   */
  priceStyle?: PriceStyle;
};

/** How a market shows prices (D429): decimals on whole amounts, and the store's words around a product's price by language. */
export type PriceStyle = { decimals: PriceDecimals; words?: StoreWords };

export type MarketRow = { code: string; currency: string; defaultLocale: string; priceStyle?: PriceStyle };

/** The language and currency a shopper chose, when not the country's own, and how amounts convert into the currency. */
export type MarketView = { locale?: string; currency?: string; conversion?: { factor: number; step: number } };

const SAME = { factor: 1, step: 1 } as const;

/** An amount in the country's own currency as it is shown: converted at the store's rate when another currency is chosen. */
export function shown(market: Pick<Market, "conversion">, nativeMinor: number): number {
  const { factor, step } = market.conversion;
  return factor === 1 && step === 1 ? nativeMinor : Math.round((nativeMinor * factor) / step) * step;
}

/** Whether amounts are shown in the country's own currency, the only one subscriptions and weekly deliveries are in. */
export const isNative = (market: Pick<Market, "currency" | "nativeCurrency">) => market.currency === market.nativeCurrency;

const languageOf = (locale: string) => new Intl.Locale(locale).language;

/** A market from its row, in its country's own view (usable with `map`). */
export function toMarket(row: MarketRow): Market {
  return showMarket(row, {});
}

/** A market from its row, shown in the language and currency chosen. */
export function showMarket(row: MarketRow, view: MarketView): Market {
  const code = row.code.toUpperCase();
  const native = row.currency.toUpperCase();
  const locale = view.locale ?? row.defaultLocale;
  const currency = (view.currency ?? native).toUpperCase();
  const lang = languageOf(locale);
  return {
    slug: marketSlug(code, { lang, currency }, { lang: languageOf(row.defaultLocale), currency: native }),
    code,
    currency,
    locale,
    lang,
    // The country's name, or the international market's (D926), which `Intl` does not know.
    name: regionName(code, locale),
    nativeCurrency: native,
    ownLocale: row.defaultLocale,
    conversion: currency === native ? SAME : (view.conversion ?? SAME),
    ...(row.priceStyle && { priceStyle: row.priceStyle }),
  };
}

/** The same country shown in another language and/or currency. */
export function inView(market: Market, view: MarketView): Market {
  const currency = view.currency ?? market.currency;
  return showMarket(
    { code: market.code, currency: market.nativeCurrency, defaultLocale: market.ownLocale, priceStyle: market.priceStyle },
    { locale: view.locale ?? market.locale, currency, conversion: view.conversion ?? (currency === market.currency ? market.conversion : undefined) },
  );
}

/** The country's own view (its bare address) of a market. */
export function ownView(market: Market): Market {
  return inView(market, { locale: market.ownLocale, currency: market.nativeCurrency });
}

/**
 * The market an address names, from a store's markets (each in its country's
 * own view), with the language and currency it asks for: `no-en-eur` is
 * Norway in English and euro. `locales` are the store's; a language it does
 * not have, or a currency `offered` does not allow, is not found.
 */
export function findMarket(
  markets: readonly Market[],
  slug: string,
  choices: {
    locales: readonly string[];
    /** How a country's own currency converts into another the store offers, or null when it cannot be shown in it. */
    conversion: (native: string, currency: string) => { factor: number; step: number } | null;
  } = { locales: [], conversion: () => null },
): Market | null {
  const parsed = parseMarketSlug(slug);
  const own = parsed && markets.find((market) => market.code === parsed.country);
  if (!parsed || !own) return null;
  let locale = own.ownLocale;
  if (parsed.lang && parsed.lang !== languageOf(own.ownLocale)) {
    const found = choices.locales.find((l) => languageOf(l) === parsed.lang);
    if (!found) return null;
    locale = found;
  }
  let currency = own.nativeCurrency;
  let conversion: { factor: number; step: number } | undefined;
  if (parsed.currency && parsed.currency !== own.nativeCurrency) {
    const found = choices.conversion(own.nativeCurrency, parsed.currency);
    if (!found) return null;
    currency = parsed.currency;
    conversion = found;
  }
  return showMarket({ code: own.code, currency: own.nativeCurrency, defaultLocale: own.ownLocale, priceStyle: own.priceStyle }, { locale, currency, conversion });
}

/**
 * The store's own country (D178): the active market of its country (`stores.country`), else its first active one. `getStore()` lists it
 * first, in `markets` and `keptMarkets` alike, and the database says the same (`commerce.home_market()`). With Several countries off it is the
 * only country offered.
 */
export function homeMarket<M>(store: { markets: readonly M[] }): M | undefined {
  return store.markets[0];
}

/** The countries offered (D178): every active market while Several countries is on, else the store's own alone. */
export function offeredMarkets<M>(kept: readonly M[], severalCountries: boolean): M[] {
  return severalCountries ? [...kept] : kept.slice(0, 1);
}

/** The currency a store's own country keeps its prices in, which its markets list first; euro for a store with no country yet. */
export const mainCurrency = (store: { markets: readonly Pick<Market, "nativeCurrency">[] }): string => store.markets[0]?.nativeCurrency ?? "EUR";

/** The market to suggest for a visitor's country, if the store sells there. */
export function marketForCountry(
  markets: readonly Market[],
  country: string | null,
): Market | null {
  if (!country) return null;
  return markets.find((market) => market.code === country.toUpperCase()) ?? null;
}

// ---------------------------------------------------------------------------
/**
 * A store's international market (D926 step 2): a view at no country, in euros and English by default, with one VAT-inclusive price for
 * every buyer and the VAT worked out for the buyer's own country at checkout (step 3). It is a row of `commerce.markets` like any other, so
 * prices, price rules, carts and orders work as they do; its code is `XI`, a code ISO 3166 leaves to users and gives no country, kept in
 * `commerce.countries` only so that the markets' foreign key holds. A column that names a real country (a store's, a VAT rate's, the VAT
 * country of a cart, an order or a subscription) refuses it (database checks), `listCountries()` leaves it out, and its name and its
 * `hreflang` never come from `Intl` (which knows no `XI`): from `regionName()` and `hreflangOf()` here.
 */

/** The international market's code. */
export const INTERNATIONAL = "XI";

/** Whether a market's code is the international market's. */
export const isInternational = (code: string | null | undefined): boolean => (code ?? "").trim().toUpperCase() === INTERNATIONAL;

/** The international market's name in the shop's and the admin's languages (two letters), English for any other. */
const NAMES: Record<string, string> = { en: "International", nb: "Internasjonalt", sv: "Internationellt", da: "International", de: "International" };

/** The international market's name in a language (a locale or a language subtag). */
export function internationalName(locale: string): string {
  const lang = locale.split("-")[0].toLowerCase();
  return NAMES[lang] ?? NAMES.en;
}

/** A country's or a market's name in a language: the international market's own, else what `Intl` calls the region (its code when it knows none). */
export function regionName(code: string, locale: string): string {
  const upper = code.trim().toUpperCase();
  if (upper === INTERNATIONAL) return internationalName(locale);
  try {
    return new Intl.DisplayNames([locale, "en"], { type: "region" }).of(upper) ?? upper;
  } catch {
    return upper;
  }
}

/**
 * The `hreflang` of a market's page in a language (`nb-NO`, `en-SE`): the language and the market's country, or the language alone for the
 * international market, which is for no country (`en`).
 */
export function hreflangOf(locale: string, code: string): string {
  const lang = locale.split("-")[0];
  return isInternational(code) ? lang : `${lang}-${code.toUpperCase()}`;
}
