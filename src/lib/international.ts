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

/** The international market's name by language (two letters), English for any other. */
const NAMES: Record<string, string> = {
  en: "International",
  nb: "Internasjonalt",
  nn: "Internasjonalt",
  no: "Internasjonalt",
  sv: "Internationellt",
  da: "International",
  de: "International",
  fi: "Kansainvälinen",
  fr: "International",
  nl: "Internationaal",
  es: "Internacional",
  it: "Internazionale",
  pl: "Międzynarodowy",
};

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
