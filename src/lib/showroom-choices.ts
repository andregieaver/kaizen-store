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
/**
 * What holds a work (D1074): a frame, or `canvas` for none, where every work hangs as a canvas on its stretcher and no glass lies over it. `suited` (D1080): each work has the frame that suits it,
 * by what its product says it is made of, how old and how large it is.
 */
export const SHOWROOM_FRAMES = ["black", "oak", "white", "canvas", "suited"] as const;
/**
 * What a work is seen through (D1080): as it suits each work (a painting in oil without glass, a print behind it), or glass over every
 * framed one, or none. The first is the room's own: a page keeps the key only where it says another.
 */
export const SHOWROOM_SURFACES = ["suits", "glass", "canvas"] as const;
/** What the sides of a canvas without a frame show (D1076): the picture carried round them as it comes, or left white, or painted black. */
export const SHOWROOM_CANVAS_EDGES = ["picture", "white", "black"] as const;
/**
 * Where the works' plaques hang (D1077): beside each work, or under it, which lets works that belong together hang close to one another.
 */
export const SHOWROOM_PLAQUES = ["beside", "below"] as const;
/**
 * How the room hangs the works nobody hung by hand (D1080): one by one, evenly along the walls, or in groups as a gallery does, those that
 * belong together close and the wall between the groups bare. In groups every plaque hangs under its work, whatever `plaques` says.
 */
export const SHOWROOM_HANGINGS = ["even", "groups"] as const;
export type ShowroomHangingName = (typeof SHOWROOM_HANGINGS)[number];
export const SHOWROOM_PASSAGES = ["black", "slats", "painted", "none"] as const;
/** The glass in the roof (D1069): clear as it comes, or a grey glass that keeps most of the sun out. */
export const SHOWROOM_SKYLIGHTS = ["clear", "tinted"] as const;
/** How that glass is divided (D1080): large panes as it comes, two side by side, or narrow ones close together between rafters. */
export const SHOWROOM_ROOFS = ["large", "narrow"] as const;
/** The bench in the middle of a room (D1080): none as it comes, one of black leather, or one of oak. Only the photoreal look draws it. */
export const SHOWROOM_BENCHES = ["none", "leather", "oak"] as const;
/** The season in the garden outside (D1069): summer as it comes. */
export const SHOWROOM_SEASONS = ["spring", "summer", "autumn", "winter"] as const;
/**
 * What lies behind the glass (D1080): the drawn garden, or a photograph of a real place. Only the photoreal look can show those: any other shows the
 * drawn garden, whatever is kept here.
 */
export const SHOWROOM_OUTSIDES = ["drawn", "lawn", "court"] as const;
/** The one the photoreal look comes with (D1081). */
export const SHOWROOM_OUTSIDE_USUAL = "court" as const;
/** What hangs before a window wall (D1069): nothing as it comes. */
export const SHOWROOM_BLINDS = ["none", "vertical"] as const;

export type ShowroomMood = (typeof SHOWROOM_MOODS)[number];

/**
 * How the owner set the room, every key optional: one left out is the room's own (daylight, chalk walls, a white ceiling, polished
 * concrete, black frames with glass where it suits the work, warm lamps). Colours are `#rrggbb`; a shine, a grain and a dimmer run from 0 to 1. The room cleans
 * what it is handed (`createRoom()`), so a look saved by an older version can never break it.
 */
export type ShowroomLook = {
  mood?: ShowroomMood;
  walls?: (typeof SHOWROOM_WALLS)[number];
  wallColour?: string;
  wallShine?: number;
  wallGrain?: number;
  /** How much the walls show of what they have been through, in the photoreal look (D1080): 1 as they come, 0 as if painted this morning. */
  worn?: number;
  /**
   * What every real gallery has, in the photoreal look (D1080): a service door with its sign, sockets, a beam, boxed pipes, and what is let
   * into the ceiling and the floor. There unless `false`: then there are walls, a floor, a ceiling and lamps.
   */
  building?: false;
  ceiling?: (typeof SHOWROOM_CEILINGS)[number];
  ceilingColour?: string;
  ceilingShine?: number;
  ceilingGrain?: number;
  ceilingTint?: (typeof SHOWROOM_TINTS)[number];
  skylight?: (typeof SHOWROOM_SKYLIGHTS)[number];
  roof?: (typeof SHOWROOM_ROOFS)[number];
  floor?: (typeof SHOWROOM_FLOORS)[number];
  floorColour?: string;
  floorShine?: number;
  floorGrain?: number;
  floorTint?: (typeof SHOWROOM_TINTS)[number];
  frames?: (typeof SHOWROOM_FRAMES)[number];
  surface?: (typeof SHOWROOM_SURFACES)[number];
  /** The sides of a work that hangs without a frame (D1076): every work under `frames: "canvas"`, else a product that comes unframed. */
  canvasEdge?: (typeof SHOWROOM_CANVAS_EDGES)[number];
  /** Where each work's plaque hangs (D1077); left out: beside it. */
  plaques?: (typeof SHOWROOM_PLAQUES)[number];
  /** How the room hangs the works (D1080); left out: one by one, evenly. */
  hanging?: ShowroomHangingName;
  /** What lines the way to a second room, or `none` for one room; left out, a second room opens once one is full (`SHOWROOM_ONE_ROOM_MAX`), later where the works hang in groups. */
  passage?: (typeof SHOWROOM_PASSAGES)[number];
  strips?: number;
  stripsColour?: string;
  halo?: number;
  haloColour?: string;
  spots?: number;
  spotsColour?: string;
  /** The glow round the lamps and the skylight; on unless `false`. */
  glow?: false;
  /** The camera's darker corners over the room; on unless `false`. No grain with them: the owner wants none one can see. */
  lens?: false;
  /**
   * The photoreal look (D1080): the room's light worked out beforehand for just this room (`src/server/showroom-light.ts`), and every
   * reflection followed as light goes. Off unless set; until its light is there, the room has its ordinary look.
   */
  photo?: true;
  /** The bench in it; kept only with `photo`. */
  bench?: (typeof SHOWROOM_BENCHES)[number];
  /**
   * A garden outside (D1069), seen through glass that is there only when set: `garden`, the first room's right-hand wall as a window from
   * floor to ceiling; `cornerWest` and `cornerEast`, a corner window by the entrance on a visitor's left and on their right, each by itself.
   * A second room has its own (D1070), seen while there is one: `garden2`, its right-hand wall; `corner2West` and `corner2East`, a corner
   * window at its far end on a visitor's left and on their right.
   */
  garden?: true;
  cornerWest?: true;
  cornerEast?: true;
  garden2?: true;
  corner2West?: true;
  corner2East?: true;
  season?: (typeof SHOWROOM_SEASONS)[number];
  /** Which garden it is; a photographed one has a season of its own, and `season` waits for the drawn one. */
  outside?: (typeof SHOWROOM_OUTSIDES)[number];
  /** Blinds before the window wall: how far their slats are turned (0 open, 1 shut), their cloth's colour and how much light it lets through. */
  blinds?: (typeof SHOWROOM_BLINDS)[number];
  blindTurn?: number;
  blindColour?: string;
  blindSheer?: number;
  /** Blinds of their own before the corner windows (D1072): a switch and a turn by themselves, in the same cloth (`blindColour`, `blindSheer`). */
  cornerBlinds?: (typeof SHOWROOM_BLINDS)[number];
  cornerBlindTurn?: number;
};

/**
 * The walls a work can be hung on by hand (D1068), as a compass names them: north is the wall a visitor faces as they arrive. `passage`:
 * the wall the passage to the other room goes through, on either side of it.
 */
export const SHOWROOM_WALL_NAMES = ["west", "north", "east", "south", "passage"] as const;
export type ShowroomWallName = (typeof SHOWROOM_WALL_NAMES)[number];
/** The least and the most a work's size is multiplied by. */
export const SHOWROOM_SCALE = { min: 0.25, max: 4 } as const;
/** At most this many works are kept as hung by hand: the works a showroom hangs, and as many that left it and may come back. */
export const SHOWROOM_HUNG_MAX = 60;

/** One work as the owner hung it by hand (D1068). */
export type ShowroomHung = {
  /**
   * Where it was put: the room (0, or 1 for the second), the wall, its middle along the wall in centimetres from the wall's own middle
   * (to the right as a visitor faces the wall), and how high its middle hangs over the floor. Left out: it hangs by the plan.
   */
  at?: { room: 0 | 1; wall: ShowroomWallName; x: number; y: number };
  /** Its size beside the size it comes in: 1.5 is half as large again. Left out: as it comes. */
  scale?: number;
};

/**
 * The works as the owner hung them by hand (D1068), by product id. `width` is how wide the rooms were then, in centimetres: they are
 * never narrower, so every wall is as long as it was. A work that is not named (one added to the collection since) hangs by the plan,
 * on the wall that is left free; a named work that left the collection is kept, for when it comes back. `side`: how long the longest side
 * of the works nobody gave a size was then, in centimetres (D1080), where it was not `SHOWROOM_SIDE_CM.usual`.
 */
export type ShowroomHanging = { width?: number; side?: number; works: Record<string, ShowroomHung> };

/** The longest side a work comes with when its product has no size, in centimetres (the room hangs few of them larger, D1080), and the least and most an owner may set for them all. */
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
