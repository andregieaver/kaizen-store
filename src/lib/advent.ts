/**
 * The Christmas calendar (D928, `AdventBlock` in `src/lib/page-content.ts`): pure helpers the server, the browser's island and the builder
 * share, so none of them reads the page model (and with it zod) to know a door's place or whether it is open. Counting days from the
 * calendar's first day is in `advent-days.ts`, which the browser never needs.
 *
 * A calendar has 24 doors, one a day from its first day: 1 December of the year it is in the store's time zone, or the owner's own first
 * day. Door `n` opens at midnight on day `n` where the store is (`commerce.stores.time_zone`), the same for every shopper, and stays open.
 */
export const ADVENT_DAYS = 24;

/** The most a door's day price takes off, in per cent. */
export const ADVENT_PERCENT_MAX = 90;

/**
 * Where each door sits when the doors are mixed (the default): read row by row on a grid of six columns, as a real calendar hides its
 * numbers. With the four doors that take more room (`ADVENT_SPANS`) the 24 fill five rows exactly, and on a phone's three columns the
 * grid's dense flow packs them without a gap.
 */
export const ADVENT_MIXED = [11, 24, 5, 13, 20, 2, 17, 9, 6, 22, 1, 14, 19, 3, 10, 16, 8, 23, 7, 15, 4, 21, 12, 18] as const;

/** The doors that take more room when mixed: door 24 is twice as wide and twice as tall, the others twice one way. */
export const ADVENT_SPANS: Readonly<Partial<Record<number, "big" | "wide" | "tall">>> = { 24: "big", 13: "tall", 6: "wide", 1: "wide" };

/**
 * The calendar's looks: winter night unless the owner chooses another (`look`). Gilded, Winter wonderland (`frost`), Santa's workshop
 * (`workshop`), Hygge (`hygge`), Gingerbread (`gingerbread`), Christmas market (`market`), Riviera (`riviera`) and Electric (`neon`) set
 * more than colours: their doors' shape, a typeface (`ADVENT_LOOK_FONTS`), the ornament, what is in the air, the lights, the edge and the
 * sound.
 */
export const ADVENT_LOOKS = ["night", "gilded", "frost", "workshop", "hygge", "gingerbread", "market", "riviera", "neon", "candy", "paper", "theme"] as const;
export type AdventLook = (typeof ADVENT_LOOKS)[number];

/**
 * How the doors are laid out (D930): the grid (the default, mixed sizes unless in order), a coverflow (today's door in the middle, its
 * neighbours turned away, one door a step) or a carousel (a row of doors to swipe along). Coverflow and carousel take the doors in number
 * order, all one size; any layout takes any look.
 */
export const ADVENT_LAYOUTS = ["grid", "coverflow", "carousel"] as const;
export type AdventLayout = (typeof ADVENT_LAYOUTS)[number];

/**
 * The parts around the doors the owner can turn off (D930), each on its own: the dates, heading and words (`words`; the heading stays for
 * screen readers), the shopper's progress, the two buttons (Find today's door, Sound on) and the note under the doors.
 */
export const ADVENT_PARTS = ["words", "progress", "buttons", "note"] as const;
export type AdventPart = (typeof ADVENT_PARTS)[number];

/**
 * How many doors a coverflow or a carousel can show at once (`inView`, D931): a coverflow today's door with two, three or four either side
 * (seven unless set); a carousel as many as fit (0, unless set), or three to five, at most three on a phone.
 */
export const ADVENT_IN_VIEW = { coverflow: [5, 7, 9], carousel: [0, 3, 4, 5] } as const;

/** The doors either side of a coverflow's middle one for `inView` (two to four, three unless set). */
export const flowSides = (inView: number | undefined): number => (inView ? Math.min(4, Math.max(2, Math.floor((inView - 1) / 2))) : 3);

/** The doors a carousel shows at once for `inView` (three to five), or null: as many as fit. */
export const rowDoors = (inView: number | undefined): number | null => (inView ? Math.min(5, Math.max(3, inView)) : null);

/** One door as the page draws it: its day, where it sits, its finish (0 to 3, or the gold of the last) and how much room it takes. */
export type DoorPlace = { day: number; span: "big" | "wide" | "tall" | null; finish: 0 | 1 | 2 | 3 | "gold" };

/**
 * The doors in the order the page draws them. Mixed (the default) they follow `ADVENT_MIXED` with their spans; in order they run 1 to 24,
 * all the same size, so four rows of six hold them with no gap. All four finishes take turns, shifted by three each six doors, so two
 * neighbours rarely match on a wide or a phone's grid (0 in order, 5 and 1 mixed, of the doors that touch); door 24 is gold. In a `line`
 * (a coverflow or a carousel, D930: in order, one row) they simply take turns, so no two neighbours match.
 */
export function doorPlaces(inOrder = false, line = false): DoorPlace[] {
  const days = inOrder || line ? Array.from({ length: ADVENT_DAYS }, (_, i) => i + 1) : [...ADVENT_MIXED];
  return days.map((day, index) => ({
    day,
    span: inOrder || line ? null : (ADVENT_SPANS[day] ?? null),
    finish: day === ADVENT_DAYS ? "gold" : (((line ? index : index + 3 * Math.floor(index / 6)) % 4) as 0 | 1 | 2 | 3),
  }));
}

/** A door's state on a day: open before today, today's (waiting to be opened, or open), or not yet. */
export type DoorState = "open" | "today" | "locked";

export function doorState(door: number, day: number): DoorState {
  if (door < day) return "open";
  if (door === day) return "today";
  return "locked";
}

/** Whether door `door` may show what it holds on day `day`: its own day or after. The server answers nothing for any other. */
export const doorShows = (door: number, day: number): boolean => door >= 1 && door <= ADVENT_DAYS && door <= day;

/** The day price of a door, in minor units: the percent off taken in code and rounded to the nearest minor unit, never below zero. */
export function dayPriceMinor(priceMinor: number, percent: number | undefined): number {
  const off = Math.min(ADVENT_PERCENT_MAX, Math.max(0, Math.round(percent ?? 0)));
  return Math.max(0, Math.round((priceMinor * (100 - off)) / 100));
}

/** Days until door `door` opens, from today's door `day` (at least 1 for a door not yet open). */
export const daysUntil = (door: number, day: number): number => Math.max(1, door - day);

/** A door's picture, as the catalogue's card has it. */
export type AdventPicture = { url: string; alt: string; width?: number; height?: number };

/**
 * Today's door's day price (D928): the price with its campaign taken off, the lowest price of the 30 days before the door opened when that
 * is higher (what an advertised reduction is measured against), the reduction against it in per cent, and when the day price ends.
 */
export type AdventDayPrice = { now: string; lowest: string | null; percent: number | null; ends: string };

/** What an open door holds, from `/api/shop/advent`: a product with its price and what its tile would say, or a Christmas greeting. */
export type AdventDoorFact =
  | {
      kind: "product";
      title: string;
      href: string;
      image: AdventPicture | null;
      /** The price as the catalogue shows it in the market, written out; "from" when the variants' prices differ. */
      price: string | null;
      from: boolean;
      dayPrice: AdventDayPrice | null;
      /** The owner gave the door a day price: once its day has passed, the reveal says the product is still there at the usual price. */
      priced: boolean;
      stock: { kind: string; text: string } | null;
      buy: { variantId: string; rule: { min: number; max: number | null; step: number }; canBuy: boolean } | null;
    }
  | { kind: "greeting" };

/**
 * The answer for one calendar: today's door (`day`, as `adventDay()` counts), when the next door opens (an instant, or null once the last
 * has opened), and what each door from the first to today's holds, keyed by its day. A door still to come is never in it.
 */
export type AdventAnswer = {
  /** The calendar's first day (`YYYY-MM-DD`): what the browser keeps a shopper's opened doors under, one calendar a year. */
  start: string;
  day: number;
  next: string | null;
  doors: Record<string, AdventDoorFact>;
  /** The quantity chooser has − and + beside the number, as the store's product pages do. */
  buttons: boolean;
};
