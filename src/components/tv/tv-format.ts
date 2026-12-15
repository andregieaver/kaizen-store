import { isCurrency, minorUnitDigits } from "@/lib/money";
import type { TvLang } from "@/lib/tv-board";

/** How the TV board writes numbers, amounts, countries and times (D1014): in the board's language, amounts in whole units. */

export const TV_LOCALE: Record<TvLang, string> = { en: "en-GB", nb: "nb-NO" };

/** The currency's minor-unit digits; 2 for a code Kaizena Flow does not know, so a board never breaks on one. */
export const digitsOf = (currency: string): number => (isCurrency(currency) ? minorUnitDigits(currency) : 2);

/** Whole units of an amount in minor units (display only: the figures stay in minor units). */
export const wholeUnits = (minor: number, currency: string): number => Math.floor(minor / 10 ** digitsOf(currency));

/** A whole number with the language's grouping. */
export const formatCount = (n: number, lang: TvLang): string => new Intl.NumberFormat(TV_LOCALE[lang], { maximumFractionDigits: 0 }).format(n);

/** An amount in whole units with its currency, as the language writes it ("12 345 kr", "€12,345"). */
export function formatAmount(minor: number, currency: string, lang: TvLang): string {
  return new Intl.NumberFormat(TV_LOCALE[lang], { style: "currency", currency, maximumFractionDigits: 0, minimumFractionDigits: 0 }).format(wholeUnits(minor, currency));
}

/** An amount split for the odometer: the number's characters, and the currency's sign before or after it. */
export function amountParts(minor: number, currency: string, lang: TvLang): { number: string; sign: string; signFirst: boolean } {
  const parts = new Intl.NumberFormat(TV_LOCALE[lang], { style: "currency", currency, maximumFractionDigits: 0, minimumFractionDigits: 0 }).formatToParts(
    wholeUnits(minor, currency),
  );
  const signAt = parts.findIndex((p) => p.type === "currency");
  const firstNumber = parts.findIndex((p) => p.type === "integer");
  const number = parts
    .filter((p) => p.type === "integer" || p.type === "group" || p.type === "minusSign")
    .map((p) => p.value)
    .join("");
  return { number, sign: signAt >= 0 ? parts[signAt].value : currency, signFirst: signAt >= 0 && signAt < firstNumber };
}

/** A short amount for small spaces: 48,4 k, 1,2 M. */
export function formatShort(minor: number, currency: string, lang: TvLang): string {
  return new Intl.NumberFormat(TV_LOCALE[lang], { style: "currency", currency, notation: "compact", maximumFractionDigits: 1 }).format(wholeUnits(minor, currency));
}

/** A country's name from its code, in the board's language; the code itself when the browser does not know it. */
export function countryName(code: string, lang: TvLang): string {
  try {
    return new Intl.DisplayNames([TV_LOCALE[lang]], { type: "region" }).of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

/** How long ago, briefly: "now", "40 s", "12 min", "3 h". */
export function agoText(at: string, now: number, lang: TvLang): string {
  const seconds = Math.max(0, Math.round((now - Date.parse(at)) / 1000));
  if (seconds < 5) return lang === "nb" ? "nå" : "now";
  if (seconds < 60) return `${seconds} s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min`;
  return `${Math.floor(seconds / 3600)} ${lang === "nb" ? "t" : "h"}`;
}

/** The clock in the store's zone, as the TV shows it. */
export function clockText(now: number, timeZone: string | undefined, lang: TvLang): string {
  return new Intl.DateTimeFormat(TV_LOCALE[lang], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone }).format(now);
}

/** Today's date in words ("Tuesday 15 December"). */
export function dateText(now: number, timeZone: string | undefined, lang: TvLang): string {
  return new Intl.DateTimeFormat(TV_LOCALE[lang], { weekday: "long", day: "numeric", month: "long", timeZone }).format(now);
}

/** A weekday's name for a day string (`YYYY-MM-DD`). */
export function weekdayOf(day: string, lang: TvLang): string {
  return new Intl.DateTimeFormat(TV_LOCALE[lang], { weekday: "long", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));
}

/** The short names of the last twelve months, oldest first, this month last. */
export function lastMonthNames(today: string, lang: TvLang): string[] {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7)) - 1;
  const format = new Intl.DateTimeFormat(TV_LOCALE[lang], { month: "short", timeZone: "UTC" });
  return Array.from({ length: 12 }, (_, i) => format.format(new Date(Date.UTC(year, month - 11 + i, 15))).replace(".", ""));
}

/** A countdown as hh:mm:ss, or days and hours when more than a day is left. */
export function countdownText(endsAt: string, now: number, lang: TvLang): string {
  const left = Math.max(0, Math.floor((Date.parse(endsAt) - now) / 1000));
  const two = (v: number) => String(v).padStart(2, "0");
  if (left >= 86_400) return lang === "nb" ? `${Math.floor(left / 86_400)} d ${Math.floor((left % 86_400) / 3600)} t` : `${Math.floor(left / 86_400)} d ${Math.floor((left % 86_400) / 3600)} h`;
  return `${two(Math.floor(left / 3600))}:${two(Math.floor((left % 3600) / 60))}:${two(left % 60)}`;
}
