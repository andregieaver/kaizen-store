/**
 * What a page keeps about a showroom (D1047, `src/lib/showroom.ts`): the names its settings take, its limits, and the same works as an
 * ordinary product grid. Apart from the rest because the page model reads these, and every screen of the builder loads the page model
 * with its first scripts: the still picture's tables and what the room is handed stay out of them. Pure, and it imports nothing that runs.
 */
import type { ContentGridBlock, ShowroomBlock } from "./page-content";

/** The most works one showroom hangs: two rooms of fifteen. More would be a longer walk than a visitor takes, and more pictures than a phone holds. */
export const SHOWROOM_WORKS_MAX = 30;
/** How many a new showroom hangs. */
export const SHOWROOM_WORKS_DEFAULT = 12;
/** The owner's heading and words on the still picture, at most this long. */
export const SHOWROOM_TEXT_MAX = 300;
/** The owner's own words on a sold work's sticker (D1052), at most this long: a sticker says one thing. */
export const SHOWROOM_STICKER_MAX = 24;
/** The red of a sold work's sticker, on the page and in the room: a gallery's red dot. */
export const SHOWROOM_STICKER_RED = "#c3222b";

/** The order the works hang in, the first by the door: a product grid's orders (`GridSort`), of which a showroom offers these. */
export const SHOWROOM_SORTS = ["newest", "oldest", "title", "priceLow", "priceHigh", "manual"] as const;
export type ShowroomSort = (typeof SHOWROOM_SORTS)[number];

export const SHOWROOM_MOODS = ["daylight", "evening", "spotlight"] as const;
export const SHOWROOM_WALLS = ["chalk", "clay", "ink"] as const;
export const SHOWROOM_CEILINGS = ["white", "clay", "ink", "mirror"] as const;
export const SHOWROOM_FLOORS = ["concrete", "oak", "stone", "marble", "tiles", "parquet", "mirror"] as const;
export const SHOWROOM_TINTS = ["clear", "smoke", "amber", "gold"] as const;
export const SHOWROOM_FRAMES = ["black", "oak", "white"] as const;
export const SHOWROOM_SURFACES = ["glass", "canvas"] as const;
export const SHOWROOM_PASSAGES = ["black", "slats", "none"] as const;

export type ShowroomMood = (typeof SHOWROOM_MOODS)[number];

/**
 * How the owner set the room, every key optional: one left out is the room's own (daylight, chalk walls, a white ceiling, polished
 * concrete, black frames behind glass, warm lamps). Colours are `#rrggbb`; a shine, a grain and a dimmer run from 0 to 1. The room cleans
 * what it is handed (`createRoom()`), so a look saved by an older version can never break it.
 */
export type ShowroomLook = {
  mood?: ShowroomMood;
  walls?: (typeof SHOWROOM_WALLS)[number];
  wallColour?: string;
  wallShine?: number;
  wallGrain?: number;
  ceiling?: (typeof SHOWROOM_CEILINGS)[number];
  ceilingColour?: string;
  ceilingShine?: number;
  ceilingGrain?: number;
  ceilingTint?: (typeof SHOWROOM_TINTS)[number];
  floor?: (typeof SHOWROOM_FLOORS)[number];
  floorColour?: string;
  floorShine?: number;
  floorGrain?: number;
  floorTint?: (typeof SHOWROOM_TINTS)[number];
  frames?: (typeof SHOWROOM_FRAMES)[number];
  surface?: (typeof SHOWROOM_SURFACES)[number];
  /** What lines the way to a second room, or `none` for one room; left out, a second room opens once one is full (`SHOWROOM_ONE_ROOM_MAX`). */
  passage?: (typeof SHOWROOM_PASSAGES)[number];
  strips?: number;
  stripsColour?: string;
  halo?: number;
  haloColour?: string;
  spots?: number;
  spotsColour?: string;
  /** The glow round the lamps and the skylight; on unless `false`. */
  glow?: false;
  /** The camera's darker corners and fine grain over the room; on unless `false`. */
  lens?: false;
};

/** The longest side a work hangs at when its product has no size, in centimetres, and the least and most an owner may set. */
export const SHOWROOM_SIDE_CM = { usual: 70, min: 20, max: 200 } as const;

/**
 * The same works as an ordinary product grid: what a showroom asks for (its categories, tags, order and number) as the store's own product
 * tiles. It is the list under the door, all there is where the room does not open, and what the builder's canvas asks the works by.
 * `own`: on a store's page, its own products in the shopper's market; else the store and market the showroom names (`from`). `under`: it
 * sits under the door, which has the heading over it, so its tiles' titles are one level down.
 */
export function showroomList(block: ShowroomBlock, own: boolean, under: boolean): ContentGridBlock {
  return {
    id: `${block.id}-list`,
    type: "contentGrid",
    source: own ? { type: "products" } : { type: "products", storeId: block.from?.storeId, market: block.from?.market },
    categories: block.categories,
    tags: block.tags,
    sort: block.sort,
    limit: block.limit,
    columns: 3,
    at: { md: { columns: 2 }, sm: { columns: 2 } },
    show: { image: true, heading: true, excerpt: false, price: true, button: true },
    buttonLabel: "",
    emptyText: "",
    headingLevel: under ? 4 : 3,
    excerptLines: 3,
    gap: 24,
  };
}

/**
 * The store whose works a showroom hangs in place of the page's own (D1063): only on Kaizena Flow's own store, whose pages are its site
 * (D484), and only a store the showroom names (`from`) other than the page's. Every other store's showroom hangs its own works.
 */
export function borrowedWorks(block: Pick<ShowroomBlock, "from">, owner: string | null, ownerIsHouse: boolean): ShowroomBlock["from"] | null {
  return owner !== null && ownerIsHouse && block.from && block.from.storeId !== owner ? block.from : null;
}
