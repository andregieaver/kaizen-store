/**
 * The dates a showroom's works can be bought between (D1053). Pure.
 *
 * An owner sets them on a showroom (`ShowroomBlock.buyFrom`, `buyUntil`); the room stays open to look at, and outside the dates its works
 * are bought nowhere: the database reads the dates from the published page (`commerce.page_buy_windows()`) and answers for any product
 * (`commerce.buying_dates()`), which the cart, checkout, the product page and the tiles all ask. Nothing here decides whether a work can be
 * bought: these are the shapes that answer arrives in, the words it is said with, and what a showroom's own door says of its dates.
 */

/** The database's answer for a product a showroom with dates lists (`commerce.buying_dates()`); a product with none has no answer. */
export type BuyingDates = {
  /** One of its showrooms' dates holds now. */
  open: boolean;
  /** While closed: the next moment it opens, null when every date has passed. An ISO moment in UTC. */
  opens: string | null;
  /** While open: the last moment it can be bought, null when nothing ends. */
  until: string | null;
};

/** Whether a product can be bought as its dates say: one with none always can. */
export const withinDates = (dates: BuyingDates | null | undefined): boolean => !dates || dates.open;

/**
 * A showroom's own dates, or null: none set, or a showroom of every product, whose dates hold nothing (a date there would close the whole
 * store, so the builder asks for a category or a tag first). `commerce.page_buy_windows()` reads a page the same way
 * (`buying-dates.test.ts` in `src/db`).
 */
export function blockDates(block: { categories: readonly string[]; tags: readonly string[]; buyFrom?: string; buyUntil?: string }): { from: string | null; until: string | null } | null {
  if (!block.buyFrom && !block.buyUntil) return null;
  if (block.categories.length === 0 && block.tags.length === 0) return null;
  return { from: block.buyFrom ?? null, until: block.buyUntil ?? null };
}

export type BuyingState = "before" | "open" | "ended";

/** Where `now` is among a showroom's dates, as the database compares them: open from the first moment on and before the last. */
export function buyingState(dates: { from: string | null; until: string | null }, now: number): BuyingState {
  const until = dates.until ? Date.parse(dates.until) : Number.NaN;
  if (!Number.isNaN(until) && until <= now) return "ended";
  const from = dates.from ? Date.parse(dates.from) : Number.NaN;
  return !Number.isNaN(from) && now < from ? "before" : "open";
}

/** The next moment a showroom's own state changes after `now`, for a door that follows the clock; null when nothing more changes. */
export function nextChange(dates: { from: string | null; until: string | null }, now: number): number | null {
  const moments = [dates.from, dates.until].map((at) => (at ? Date.parse(at) : Number.NaN)).filter((at) => !Number.isNaN(at) && at > now);
  return moments.length > 0 ? Math.min(...moments) : null;
}

/**
 * A moment as a shopper reads it: the day in full and the time, in the store's own time zone with the zone's name, so a visitor in another
 * country reads the same moment ("20 December 2026 at 18:00 CET"). Empty for what is not a moment.
 */
export function momentWords(at: string | null, locale: string, timeZone: string): string {
  if (!at) return "";
  const moment = new Date(at);
  if (Number.isNaN(moment.getTime())) return "";
  const parts = { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short" } as const;
  try {
    return new Intl.DateTimeFormat(locale, { ...parts, timeZone }).format(moment);
  } catch {
    return new Intl.DateTimeFormat("en-GB", { ...parts, timeZone: "UTC" }).format(moment);
  }
}

/** The sentences a product's dates are said with, each with `{date}` where the moment goes. */
export type BuyingWords = { buyFrom: string; buyUntil: string; buyEnded: string };

const withDate = (sentence: string, date: string) => sentence.replace("{date}", date);

/**
 * What a shopper is told of a product's dates, in place of a button while it cannot be bought and beside it while it can: when it opens,
 * that it is no longer for sale, or the last moment to buy. Empty while it is open with no end, and for a product with no dates.
 */
export function buyingSentence(dates: BuyingDates | null | undefined, words: BuyingWords, locale: string, timeZone: string): string {
  if (!dates) return "";
  if (!dates.open) return dates.opens ? withDate(words.buyFrom, momentWords(dates.opens, locale, timeZone)) : words.buyEnded;
  return dates.until ? withDate(words.buyUntil, momentWords(dates.until, locale, timeZone)) : "";
}

/** What a showroom's door says of its own dates: each state's sentence with its moment already written, for the door to choose by the clock. */
export type DoorDates = { from: string | null; until: string | null; before: string; open: string; ended: string };

export function doorDates(
  dates: { from: string | null; until: string | null },
  words: { worksFrom: string; worksUntil: string; worksEnded: string },
  locale: string,
  timeZone: string,
): DoorDates {
  return {
    ...dates,
    before: dates.from ? withDate(words.worksFrom, momentWords(dates.from, locale, timeZone)) : "",
    open: dates.until ? withDate(words.worksUntil, momentWords(dates.until, locale, timeZone)) : "",
    ended: words.worksEnded,
  };
}
