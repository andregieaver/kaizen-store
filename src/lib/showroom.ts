/**
 * A showroom (D1047): a store's products hung as works in a 3D gallery room, each with a wall label that sells it. Pure: what the room is
 * handed to draw, the three rooms to start from, and the still picture's colours. What a page keeps about one (the names its settings
 * take, its limits, the same works as a grid) is `showroom-choices.ts`, which the page model reads. The room itself is
 * `src/lib/showroom/room.ts`, which loads Three.js and is fetched only when a visitor enters; nothing here imports it, so the server and
 * the builder know a showroom without loading 3D. `showroom.test.ts` holds the names below to the room's tables.
 */
import {
  SHOWROOM_SIDE_CM,
  type SHOWROOM_CEILINGS,
  type SHOWROOM_FLOORS,
  type SHOWROOM_FRAMES,
  type SHOWROOM_PASSAGES,
  type SHOWROOM_WALLS,
  type ShowroomLook,
  type ShowroomMood,
} from "./showroom-choices";

/** Up to this many works hang in one room; more open a second, through a passage, unless the owner chose (`ShowroomLook.passage`). */
export const SHOWROOM_ONE_ROOM_MAX = 8;

/** The lamps, each with a dimmer under its own name and a colour beside it (`stripsColour`). */
export const SHOWROOM_LAMPS = ["strips", "halo", "spots"] as const;
export type ShowroomLamp = (typeof SHOWROOM_LAMPS)[number];

/**
 * Three rooms to start from, the owner's one choice before Customise: each a whole look. A showroom keeps the look's keys themselves, so a
 * room chosen here and then changed is still the owner's own.
 */
export const SHOWROOM_ROOMS = {
  gallery: {},
  evening: { mood: "evening", walls: "clay", floor: "oak", frames: "oak" },
  dark: { mood: "spotlight", walls: "ink", ceiling: "ink", floor: "stone", frames: "black" },
} as const satisfies Record<string, ShowroomLook>;
export type ShowroomRoomKey = keyof typeof SHOWROOM_ROOMS;

/** The room a look is, when it is one of the three as they come; null for a look of the owner's own. */
export function showroomRoomOf(look: ShowroomLook | undefined): ShowroomRoomKey | null {
  const own = Object.entries(look ?? {}).filter(([, value]) => value !== undefined);
  for (const key of Object.keys(SHOWROOM_ROOMS) as ShowroomRoomKey[]) {
    const room = Object.entries(SHOWROOM_ROOMS[key]);
    if (room.length === own.length && room.every(([name, value]) => (look as Record<string, unknown>)[name] === value)) return key;
  }
  return null;
}

/** What lines the way to a second room for this many works: the owner's choice, else one room until it is full. */
export const showroomPassage = (look: ShowroomLook | undefined, works: number): (typeof SHOWROOM_PASSAGES)[number] =>
  look?.passage ?? (works > SHOWROOM_ONE_ROOM_MAX ? "black" : "none");

/**
 * A look as the room takes it (`createRoom()`'s options) for this many works: the owner's own keys, the way to a second room, and every
 * work hung. The lens is left out: it is the page's own layer over the room's picture (`ShowroomRoom`).
 */
export function roomChoices(look: ShowroomLook | undefined, works: number) {
  const own = Object.fromEntries(Object.entries(look ?? {}).filter(([key, value]) => key !== "lens" && value !== undefined)) as Omit<ShowroomLook, "lens" | "glow" | "passage">;
  return { ...own, glow: look?.glow !== false, passage: showroomPassage(look, works), count: works, stats: false };
}

/** A work's own size in centimetres, where its product has one. */
export type ShowroomSize = { widthCm: number; heightCm: number };

/**
 * The size a work hangs at, in metres: its product's own size where it has one, else its picture's shape with its longest side `sideCm`
 * long. `aspect` is the picture's width over its height; a picture whose shape is not known hangs as four to five, upright.
 */
export function hungSize(size: ShowroomSize | null, aspect: number | null, sideCm: number = SHOWROOM_SIDE_CM.usual): { width: number; height: number } {
  if (size && size.widthCm > 0 && size.heightCm > 0) return { width: size.widthCm / 100, height: size.heightCm / 100 };
  const shape = aspect && Number.isFinite(aspect) && aspect > 0 ? Math.min(4, Math.max(0.25, aspect)) : 0.8;
  const side = Math.min(SHOWROOM_SIDE_CM.max, Math.max(SHOWROOM_SIDE_CM.min, sideCm)) / 100;
  return shape >= 1 ? { width: side, height: side / shape } : { width: side * shape, height: side };
}

/**
 * One work as the room is handed it by the page: the product's own facts, read on the server in the shopper's market. `pictures` are the
 * addresses of the same picture from small to large with the width of each where it is known (a product's picture is kept in up to three
 * sizes; an older one in a single file). `plaque` is what is lettered beside it on the wall, under its title.
 */
export type ShowroomWork = {
  id: string;
  /** The product's handle: what a link to this work in the room names. */
  key: string;
  title: string;
  href: string;
  pictures: { url: string; width: number | null }[];
  alt: string;
  /** The picture's width over its height, where the library knows it; the room measures the others as they load. */
  aspect: number | null;
  size: ShowroomSize | null;
  plaque: string[];
  /** In a store that sells to people and to businesses: the one kind of buyer it is for (the page's `for-private`, `for-business`). */
  only?: "for-private" | "for-business";
  /** Its price as shown, in major units, for the store's tags (D303 I1); null where no price is shown. */
  amount: number | null;
  /** What the store's tags call it, as its product page and the feeds do: its one variant's SKU, else that variant's id. Only in a store with a tag. */
  sku?: string;
};

/** The widths the room asks a work's pictures by, small to large: the known ones, else 480, 800 and 1,600 as the library makes them. */
export function pictureSteps(pictures: ShowroomWork["pictures"]): number[] {
  const usual = [480, 800, 1600];
  return pictures.map((picture, index) => picture.width ?? usual[Math.min(index, usual.length - 1)]);
}

/** A sentence with its numbers and names filled in (`{n}`, `{i}`): "{i} of {n}". */
export function fillWords(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (all, key: string) => (Object.hasOwn(values, key) ? String(values[key]) : all));
}

/** A work's size in words, as its label and its plaque say it: "50 × 70 cm". Empty without one. */
export const sizeWords = (size: ShowroomSize | null): string => (size ? `${trimmed(size.widthCm)} × ${trimmed(size.heightCm)} cm` : "");

const trimmed = (cm: number) => String(Math.round(cm * 10) / 10);

/**
 * A still picture of the room, drawn in HTML where the page is shown and on the builder's canvas: what its wall, floor and frames are
 * painted, each as the room paints it (`showroom.test.ts` holds the walls and floors to the room's own tables).
 */
export const STILL_WALLS: Record<(typeof SHOWROOM_WALLS)[number], string> = { chalk: "#eeeae3", clay: "#b47d64", ink: "#2f2d2b" };
export const STILL_FLOORS: Record<(typeof SHOWROOM_FLOORS)[number], string> = {
  concrete: "#a9a59e",
  oak: "#b8956a",
  stone: "#383735",
  marble: "#eae9e5",
  tiles: "#adaba6",
  parquet: "#b99670",
  mirror: "#b8b8b4",
};
const STILL_FRAMES: Record<(typeof SHOWROOM_FRAMES)[number], string> = { black: "#161514", oak: "#a98556", white: "#f1eee8" };

/**
 * The room as it comes, for the settings that show what an unset key is (`showroom.test.ts` holds each to the room's own tables): a
 * painted ceiling's colour, how much the walls and the ceiling shine and how coarse they are, each floor's shine and every floor's grain,
 * and each lamp's dimmer and their one warm white.
 */
export const SHOWROOM_AS_IT_COMES = {
  ceilings: { white: "#e8e5df", clay: "#b47d64", ink: "#2f2d2b" },
  wall: { shine: 0, grain: 0.5 },
  ceiling: { shine: 0, grain: 0.5 },
  floorShine: { concrete: 0.5, oak: 0.35, stone: 0.65, marble: 0.65, tiles: 0.6, parquet: 0.4, mirror: 1 },
  floorGrain: 0.5,
  lamps: { strips: 0.7, halo: 0.6, spots: 0.8 },
  lampColour: "#ffe6cc",
} as const satisfies {
  ceilings: Record<Exclude<(typeof SHOWROOM_CEILINGS)[number], "mirror">, string>;
  wall: { shine: number; grain: number };
  ceiling: { shine: number; grain: number };
  floorShine: Record<(typeof SHOWROOM_FLOORS)[number], number>;
  floorGrain: number;
  lamps: Record<ShowroomLamp, number>;
  lampColour: string;
};
/** How much of the room's light each mood leaves on the wall, and how strongly a lamp pools on each work. */
const STILL_LIGHT: Record<ShowroomMood, { wall: number; pool: number }> = {
  daylight: { wall: 1, pool: 0 },
  evening: { wall: 0.7, pool: 0.55 },
  spotlight: { wall: 0.38, pool: 0.9 },
};
/** The dark a wall falls to as the light goes: the room's own. */
const STILL_DARK = "#14120f";
const HEX = /^#[0-9a-f]{6}$/i;

/** One colour mixed towards another by `share` (0 keeps it, 1 is the other). */
export function mixColours(colour: string, other: string, share: number): string {
  const parts = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const [a, b] = [parts(colour), parts(other)];
  const t = Math.min(1, Math.max(0, share));
  return `#${a.map((value, i) => Math.round(value + (b[i] - value) * t).toString(16).padStart(2, "0")).join("")}`;
}

export type ShowroomStill = {
  wall: string;
  floor: string;
  frame: string;
  /** The frames hold a mount round each work (the white ones). */
  mount: boolean;
  /** How strongly a spot pools on each work, 0 to 1: nothing by day. */
  pool: number;
  /** The lamps' colour. */
  lamp: string;
};

/** A look as its still picture is painted. */
export function stillOf(look: ShowroomLook | undefined): ShowroomStill {
  const own = (colour: string | undefined, usual: string) => (colour && HEX.test(colour) ? colour.toLowerCase() : usual);
  const light = STILL_LIGHT[look?.mood ?? "daylight"];
  const frames = look?.frames ?? "black";
  const spots = typeof look?.spots === "number" ? Math.min(1, Math.max(0, look.spots)) / 0.8 : 1;
  return {
    wall: mixColours(own(look?.wallColour, STILL_WALLS[look?.walls ?? "chalk"]), STILL_DARK, 1 - light.wall),
    floor: mixColours(own(look?.floorColour, STILL_FLOORS[look?.floor ?? "concrete"]), STILL_DARK, (1 - light.wall) * 0.8),
    frame: STILL_FRAMES[frames],
    mount: frames === "white",
    pool: Math.min(1, light.pool * spots),
    lamp: own(look?.spotsColour, "#ffe6cc"),
  };
}

/** How many works a still picture hangs at most; a narrower page shows fewer of them. */
export const STILL_WORKS = 5;

/**
 * Whether a picture's address is a drawing's (an SVG file, as the demo catalogue's pictures are). A drawing has no pixels of its own and may
 * say no width and height either, so a browser gives it no size where a photograph has one: the still picture gives it room
 * (`showroom-css.ts`), and the room reads its file and gives it a size (`sizedDrawing()`).
 */
export const isDrawing = (url: string): boolean => /\.svg(?:[?#]|$)/i.test(url);

/** The part of an address that names a work in the room (`#showroom=moon-jar`), so a link opens the room at it. */
export const SHOWROOM_HASH = "showroom";

/** The work an address's fragment names, or null. */
export function workInHash(hash: string): string | null {
  const match = /^#?showroom=([^&]+)$/.exec(hash);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]) || null;
  } catch {
    return null;
  }
}
