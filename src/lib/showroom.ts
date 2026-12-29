/**
 * A showroom (D1047): a store's products hung as works in a 3D gallery room, each with a wall label that sells it. Pure: what the room is
 * handed to draw, the three rooms to start from, and the still picture's colours. What a page keeps about one (the names its settings
 * take, its limits, the same works as a grid) is `showroom-choices.ts`, which the page model reads. The room itself is
 * `src/lib/showroom/room.ts`, which loads Three.js and is fetched only when a visitor enters; nothing here imports it, so the server and
 * the builder know a showroom without loading 3D. `showroom.test.ts` holds the names below to the room's tables.
 */
import type { Messages } from "./i18n";
import { formatMoney } from "./money";
import type { ShowroomBlock } from "./page-content";
import type { PriceView } from "./pricing";
import type { TileFact } from "./shop-tiles";
import type { GivenFrame } from "./showroom/options";
import {
  SHOWROOM_OUTSIDE_USUAL,
  SHOWROOM_SIDE_CM,
  type SHOWROOM_CEILINGS,
  type SHOWROOM_FLOORS,
  type SHOWROOM_FRAMES,
  type SHOWROOM_PASSAGES,
  type SHOWROOM_WALLS,
  type ShowroomHanging,
  type ShowroomHangingName,
  type ShowroomLook,
  type ShowroomMood,
} from "./showroom-choices";

/**
 * Whether a work is sold (D1052): its product's stock, asked as the page is seen and never kept (`/api/shop/tiles`), says nothing is
 * left to buy. A work on backorder or pre-order can still be bought; a download never sells out.
 */
export const isSold = (fact: Pick<TileFact, "stock"> | null | undefined): boolean => fact?.stock?.kind === "out";

/**
 * The sticker a sold work gets: the owner's own words, else the page language's ("Sold"); null where the owner hangs none.
 */
export const stickerWords = (block: { sticker?: false; stickerText?: string }, usual: string): string | null =>
  block.sticker === false ? null : block.stickerText?.trim() || usual;

/**
 * Up to this many works hang in one room; more open a second, through a passage, unless the owner chose (`ShowroomLook.passage`). In groups
 * (D1080) one room holds more: a second one opens once the walls of the first are about 60 % covered.
 */
export const SHOWROOM_ONE_ROOM_MAX = { even: 8, groups: 12 } satisfies Record<ShowroomHangingName, number>;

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
  // How the room is drawn, and the bench that is in it then (`photo`, `bench`, D1080), is not which room it is. And what the photoreal look alone draws and offers counts only while that is on: a look keeps it
  // for when it is switched on again, but nobody would see why the room is not the one it looks like.
  const aside = ["photo", "bench", ...(look?.photo ? [] : ["worn", "building"])];
  const own = Object.entries(look ?? {}).filter(([name, value]) => !aside.includes(name) && value !== undefined);
  for (const key of Object.keys(SHOWROOM_ROOMS) as ShowroomRoomKey[]) {
    const room = Object.entries(SHOWROOM_ROOMS[key]);
    if (room.length === own.length && room.every(([name, value]) => (look as Record<string, unknown>)[name] === value)) return key;
  }
  return null;
}

/**
 * A room to start from as a whole look, drawn the way the look it takes the place of is drawn, and with the bench that has (`photo`, `bench`, D1080). Works hung by hand (`hang`) stay
 * where they are, so their room still hangs the way they were hung in.
 */
export const startFrom = (room: ShowroomRoomKey, before: ShowroomLook | undefined, hang?: ShowroomHanging | null): ShowroomLook => ({
  ...SHOWROOM_ROOMS[room],
  ...(before?.photo ? { photo: true } : {}),
  ...(before?.bench ? { bench: before.bench } : {}),
  ...(hang && before?.hanging ? { hanging: before.hanging } : {}),
});

/** What lines the way to a second room for this many works: the owner's choice, else one room until it is full. */
export const showroomPassage = (look: ShowroomLook | undefined, works: number): (typeof SHOWROOM_PASSAGES)[number] =>
  look?.passage ?? (works > SHOWROOM_ONE_ROOM_MAX[look?.hanging ?? "even"] ? "black" : "none");

/**
 * A look as the room takes it (`createRoom()`'s options) for this many works: the owner's own keys, the way to a second room, and every
 * work hung. `photo` (D1080) is left out: the room is told by the light it is handed; and so is a frame that suits each work, for each work has its own (`ShowroomWork.frame`).
 */
export function roomChoices(look: ShowroomLook | undefined, works: number) {
  const own = Object.fromEntries(Object.entries(look ?? {}).filter(([key, value]) => key !== "photo" && value !== undefined && value !== "suited")) as Omit<ShowroomLook, "photo" | "lens" | "glow" | "passage" | "frames"> & { frames?: Exclude<ShowroomLook["frames"], "suited"> };
  const outside = photographedOutside(look);
  return { ...own, ...(outside && { outside }), glow: look?.glow !== false, lens: look?.lens !== false, passage: showroomPassage(look, works), count: works, stats: false };
}

/**
 * The glass each room can have on the garden (D1069, D1070), each a switch that is off unless set: the first room's, then the second
 * room's. In each: the right-hand wall as a window, then a corner window on a visitor's left and one on their right.
 */
export const SHOWROOM_GLASS_BY_ROOM = [
  ["garden", "cornerWest", "cornerEast"],
  ["garden2", "corner2West", "corner2East"],
] as const;
export const SHOWROOM_GLASS = [...SHOWROOM_GLASS_BY_ROOM[0], ...SHOWROOM_GLASS_BY_ROOM[1]] as const;
export type ShowroomGlass = (typeof SHOWROOM_GLASS)[number];

/** Whether a look has a window wall, in either room: blinds hang at those. */
export const hasWindowWall = (look: ShowroomLook | undefined): boolean => Boolean(look?.garden || look?.garden2);
/** Whether a look has a corner window, in either room: those have blinds of their own (D1072). */
export const hasCornerWindow = (look: ShowroomLook | undefined): boolean => Boolean(look?.cornerWest || look?.cornerEast || look?.corner2West || look?.corner2East);
/**
 * Which photographed garden lies behind a look's glass (D1080), or null: it has none, or its owner chose the drawn one. The photoreal
 * look alone shows one, and has the courtyard unless another is chosen (D1081). */
export const photographedOutside = (look: ShowroomLook | undefined): "lawn" | "court" | null =>
  look?.photo && look.outside !== "drawn" && SHOWROOM_GLASS.some((one) => look[one]) ? (look.outside ?? SHOWROOM_OUTSIDE_USUAL) : null;
/** Whether any blinds hang in a look: their cloth (colour, light through it) is one setting for both kinds. */
export const blindsHang = (look: ShowroomLook | undefined): boolean =>
  (hasWindowWall(look) && look?.blinds === "vertical") || (hasCornerWindow(look) && look?.cornerBlinds === "vertical");

// A look without the blinds that have no glass left to hang at, and without their cloth once none hang.
function withoutIdleBlinds(look: ShowroomLook): ShowroomLook {
  const next = { ...look };
  if (!hasWindowWall(next) || next.blinds !== "vertical") Object.assign(next, { blinds: undefined, blindTurn: undefined });
  if (!hasCornerWindow(next) || next.cornerBlinds !== "vertical") Object.assign(next, { cornerBlinds: undefined, cornerBlindTurn: undefined });
  if (!blindsHang(next)) Object.assign(next, { blindColour: undefined, blindSheer: undefined });
  return next;
}

/**
 * A look with one piece of glass switched on or off (D1069). What only that glass shows goes with it: the blinds with the last window
 * wall they hang at, the corner windows' own with the last corner window, and the season and the photograph outside with the last piece of glass.
 */
export function withGlass(look: ShowroomLook, glass: ShowroomGlass, on: boolean): ShowroomLook {
  const next = withoutIdleBlinds({ ...look, [glass]: on ? true : undefined });
  if (!SHOWROOM_GLASS.some((one) => next[one])) Object.assign(next, { season: undefined, outside: undefined });
  return next;
}

/**
 * A look with the window wall's blinds, or the corner windows' own (D1072), hung or taken down. Blinds taken down take their turn with
 * them, and the cloth's settings go with the last blinds.
 */
export function withBlinds(look: ShowroomLook, which: "blinds" | "cornerBlinds", on: boolean): ShowroomLook {
  return withoutIdleBlinds({ ...look, [which]: on ? "vertical" : undefined });
}

/**
 * A look as an open room is set to it (`Room.set()`, D1067: *Customise* inside the room): every setting said, one the look leaves out as
 * the room comes, since the room takes a setting it is not handed as "leave it as it is". A paint's and a floor's own colour, and a
 * floor's own shine and grain, come back with their name (`finishChoices()`), so they are said only where the look has its own.
 */
export function roomSettings(look: ShowroomLook | undefined, works: number) {
  const usual = SHOWROOM_AS_IT_COMES;
  return {
    mood: "daylight",
    walls: "chalk",
    wallShine: usual.wall.shine,
    wallGrain: usual.wall.grain,
    worn: usual.worn,
    building: true,
    ceiling: "white",
    ceilingShine: usual.ceiling.shine,
    ceilingGrain: usual.ceiling.grain,
    ceilingTint: "clear",
    skylight: "clear",
    roof: "large",
    bench: "none",
    floor: "concrete",
    floorTint: "clear",
    frames: "black",
    surface: "suits",
    canvasEdge: "picture",
    plaques: "beside",
    hanging: "even",
    strips: usual.lamps.strips,
    stripsColour: usual.lampColour,
    halo: usual.lamps.halo,
    haloColour: usual.lampColour,
    spots: usual.lamps.spots,
    spotsColour: usual.lampColour,
    garden: false,
    cornerWest: false,
    cornerEast: false,
    garden2: false,
    corner2West: false,
    corner2East: false,
    season: "summer",
    outside: "drawn",
    blinds: "none",
    blindTurn: usual.blinds.turn,
    blindColour: usual.blinds.colour,
    blindSheer: usual.blinds.sheer,
    cornerBlinds: "none",
    cornerBlindTurn: usual.blinds.turn,
    ...roomChoices(look, works),
  } satisfies Omit<ShowroomLook, "photo" | "building" | "lens" | "glow" | "passage" | ShowroomGlass> & Record<ShowroomGlass, boolean> & { building: boolean; glow: boolean; lens: boolean; passage: string; count: number; stats: boolean };
}

/**
 * The works hung by hand as the room takes them (D1068): each work's place and size in the order the room hangs the works (`ids`, their
 * products), in metres, the least width of the rooms, and the size the works nobody gave one had then (0: as they come). A work the
 * hanging does not name hangs by the plan.
 */
export function roomHanging(hang: ShowroomHanging | undefined, ids: readonly string[]) {
  const works = hang?.works ?? {};
  return {
    hang: ids.map((id) => {
      const one = Object.hasOwn(works, id) ? works[id] : undefined;
      if (!one || (!one.at && one.scale === undefined)) return null;
      const { at, scale } = one;
      return { ...(at ? { pin: { room: at.room, wall: at.wall, s: at.x / 100, y: at.y / 100 } } : {}), ...(scale !== undefined ? { scale } : {}) };
    }),
    atLeast: (hang?.width ?? 0) / 100,
    side: (hang?.side ?? 0) / 100,
  };
}

/** The places an owner gave their works by hand, let go of as they chose another way to hang them (D1080), and the way they hung before. */
export type LetGo = { hanging: ShowroomHangingName; hang: ShowroomHanging };

/**
 * What becomes of the works hung by hand as a look is chosen that hangs a room's works another way (one by one, in groups, D1080): all of them are hung anew, so those places are let go
 * of, and come back with the former way if no work was moved and nothing saved since. `before`: what the last such choice let go of, which whoever moves a work or saves forgets.
 * Null: the look hangs the works as they hang.
 */
export function hungAnew(next: ShowroomLook, now: { look: ShowroomLook; hang: ShowroomHanging | null }, before: LetGo | null): { hang: ShowroomHanging | null; letGo: LetGo | null } | null {
  const [hanging, was] = [next.hanging ?? "even", now.look.hanging ?? "even"];
  if (hanging === was) return null;
  if (now.hang) return { hang: null, letGo: { hanging: was, hang: now.hang } };
  return before?.hanging === hanging ? { hang: before.hang, letGo: null } : { hang: null, letGo: before };
}

/**
 * What choosing how large the works without a size hang changes in a showroom: one size the owner gives them all, or as large as suits the walls (D1080). Works
 * hung by hand stand on places set for the size they have, so they keep it, whichever way is chosen.
 */
export const sideChosen = (how: "auto" | "own", { sideCm, hang }: Pick<ShowroomBlock, "sideCm" | "hang">): Pick<ShowroomBlock, "sideCm" | "hang"> =>
  how === "own" ? { sideCm: hang?.side ?? SHOWROOM_SIDE_CM.usual } : { sideCm: undefined, ...(hang && sideCm !== undefined ? { hang: { ...hang, side: sideCm } } : {}) };

/** Whether a work hangs at another size than it comes in (D1068): the size its label says is then not the size on the wall. */
export const resized = (hang: ShowroomHanging | undefined, id: string): boolean => {
  const scale = hang && Object.hasOwn(hang.works, id) ? hang.works[id].scale : undefined;
  return scale !== undefined && scale !== 1;
};

/** A work's own size in centimetres, where its product has one (D1050: every variant on sale has the same width and height). */
export type ShowroomSize = { widthCm: number; heightCm: number };

/** The longest side a work hangs at, in centimetres: a smaller work hangs this large and a larger one this small, so a room stays a room. */
export const SHOWROOM_HUNG_CM = { min: 10, max: 300 } as const;

/** A picture's shape as a work hangs in it: its width over its height, never narrower than one to four. */
const hungShape = (aspect: number | null | undefined): number | null =>
  aspect && Number.isFinite(aspect) && aspect > 0 ? Math.min(4, Math.max(0.25, aspect)) : null;

/**
 * The size a work hangs at, in metres. Its picture keeps its own shape, so it is never stretched: `aspect` is the picture's width over
 * its height. With a product's own size (D1050) the picture's longest side is as long as the product's longest side, so a work hangs at
 * its real size whichever way its sides were typed; without one its longest side is `sideCm`, the owner's for all of them. Where nobody
 * gave a size it is `unsized` (D1080): the room hangs it as large as suits its walls (`hungWorks()`). A picture whose shape is not known
 * hangs in the shape of its product's size, else as four to five, upright.
 */
export function hungSize(size: ShowroomSize | null, aspect: number | null, sideCm?: number): { width: number; height: number; unsized?: true } {
  const own = size && size.widthCm > 0 && size.heightCm > 0 ? size : null;
  const shape = hungShape(aspect) ?? (own ? hungShape(own.widthCm / own.heightCm) : null) ?? 0.8;
  const side = own
    ? Math.min(SHOWROOM_HUNG_CM.max, Math.max(SHOWROOM_HUNG_CM.min, Math.max(own.widthCm, own.heightCm))) / 100
    : Math.min(SHOWROOM_SIDE_CM.max, Math.max(SHOWROOM_SIDE_CM.min, sideCm ?? SHOWROOM_SIDE_CM.usual)) / 100;
  return { ...(shape >= 1 ? { width: side, height: side / shape } : { width: side * shape, height: side }), ...(own || sideCm !== undefined ? {} : { unsized: true as const }) };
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
  /** Its size and whether it comes framed, in the page's words, for the label: "50 × 70 cm · Framed". Empty where its product says neither. */
  sizeText: string;
  /** Its product says it comes without a frame: it hangs bare, in the room and on the still picture, whatever frame the look gives the others. */
  bare?: true;
  /** The frame that suits it, in a showroom where each work has its own (`suitedFrames()`). */
  frame?: Exclude<GivenFrame, null>;
  plaque: string[];
  /** In a store that sells to people and to businesses: the one kind of buyer it is for (the page's `for-private`, `for-business`). */
  only?: "for-private" | "for-business";
  /** Its price as shown, in major units, for the store's tags (D303 I1); null where no price is shown. */
  amount: number | null;
  /** What the store's tags call it, as its product page and the feeds do: its one variant's SKU, else that variant's id. Only in a store with a tag. */
  sku?: string;
  /** It is sold only together with others (D1078): its label offers its set, and neither the label nor its plaque names a price of its own. */
  together?: true;
};

/**
 * A bundle that sells works of the room together (D1078), as a work's label offers it: the works of the room in it, how many goods it
 * holds, and whether they are sold only so. Its price is drawn by the server beside the works' (`prices`), and whether it can be bought now
 * is asked with their stock.
 */
export type ShowroomSet = { id: string; title: string; href: string; works: string[]; units: number; only: boolean; amount: number | null; sku?: string };

/** The most sets one work's label offers. */
export const SHOWROOM_SETS_SHOWN = 2;

/** The sets a work's label offers: the ones that sell it only so first, since nothing else does; two at most. */
export function setsOf(sets: readonly ShowroomSet[], workId: string): ShowroomSet[] {
  const its = sets.filter((set) => set.works.includes(workId) && set.id !== workId);
  return [...its.filter((set) => set.only), ...its.filter((set) => !set.only)].slice(0, SHOWROOM_SETS_SHOWN);
}

/**
 * Which showroom of which page a door is (D1067), for staff who may change its look from inside the room: the page's store as its
 * addresses name it (none for Kaizena Flow's own pages), the page, the showroom's id in it, and where the admin is (empty on its own
 * host). The same for every visitor; who may change it is asked in the browser (`/api/platform/editor/showroom`).
 */
export type ShowroomEditAt = { store: string | null; page: string; block: string; admin: string; /** The market the page is for, where it is one of a store's: its works are read as they hang there. */ market?: string };

/** The widths the room asks a work's pictures by, small to large: the known ones, else 480, 800 and 1,600 as the library makes them. */
export function pictureSteps(pictures: ShowroomWork["pictures"]): number[] {
  const usual = [480, 800, 1600];
  return pictures.map((picture, index) => picture.width ?? usual[Math.min(index, usual.length - 1)]);
}

/** A sentence with its numbers and names filled in (`{n}`, `{i}`): "{i} of {n}". */
export function fillWords(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (all, key: string) => (Object.hasOwn(values, key) ? String(values[key]) : all));
}

/**
 * A work's size in words, as its label and its plaque say it: "50 × 70 cm", width first, with at most one decimal written as `locale`
 * writes it ("29,7 × 42 cm" in Norwegian). Empty without one.
 */
export function sizeWords(size: ShowroomSize | null, locale: string): string {
  if (!size) return "";
  const side = (cm: number) => sideFormat(locale).format(Math.round(cm * 10) / 10);
  return `${side(size.widthCm)} × ${side(size.heightCm)} cm`;
}

/** What a work costs, as its plaque says it: written as every other price of the store is, with the decimals of a whole amount or without (D429). `from`: its sizes cost each their own. */
export function plaquePrice({ amountMinor, currency, decimals, free }: Pick<PriceView, "amountMinor" | "currency" | "decimals" | "free">, from: boolean, m: Pick<Messages, "fromPrice" | "freeGift">, locale: string): string {
  if (!from && free !== false && amountMinor === 0) return m.freeGift;
  return `${from ? `${m.fromPrice} ` : ""}${formatMoney(amountMinor, currency, locale, { decimals })}`;
}

const sideFormats = new Map<string, Intl.NumberFormat>();
function sideFormat(locale: string): Intl.NumberFormat {
  let made = sideFormats.get(locale);
  if (!made) {
    try {
      made = new Intl.NumberFormat(locale, { maximumFractionDigits: 1, useGrouping: false });
    } catch {
      made = new Intl.NumberFormat("en", { maximumFractionDigits: 1, useGrouping: false });
    }
    sideFormats.set(locale, made);
  }
  return made;
}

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
const STILL_FRAMES: Record<Exclude<(typeof SHOWROOM_FRAMES)[number], "suited">, string> = { black: "#161514", oak: "#a98556", white: "#f1eee8", canvas: "#e2dccf" };
/** Where each work has the frame that suits it and it is not known which: a few of them in turn, on the builder's canvas and on the little picture of a room. */
const STILL_SUITED = ["#8a6a34", "#161514", "#a98556", "#3f291b"] as const;

/**
 * The room as it comes, for the settings that show what an unset key is (`showroom.test.ts` holds each to the room's own tables): a
 * painted ceiling's colour, how much the walls and the ceiling shine and how coarse they are, each floor's shine and every floor's grain,
 * and each lamp's dimmer and their one warm white.
 */
export const SHOWROOM_AS_IT_COMES = {
  ceilings: { white: "#e8e5df", clay: "#b47d64", ink: "#2f2d2b" },
  wall: { shine: 0, grain: 0.5 },
  worn: 1,
  ceiling: { shine: 0, grain: 0.5 },
  floorShine: { concrete: 0.5, oak: 0.35, stone: 0.65, marble: 0.65, tiles: 0.6, parquet: 0.4, mirror: 1 },
  floorGrain: 0.5,
  lamps: { strips: 0.7, halo: 0.6, spots: 0.8 },
  lampColour: "#ffe6cc",
  blinds: { turn: 0.76, colour: "#d9d6cf", sheer: 0.3 },
} as const satisfies {
  ceilings: Record<Exclude<(typeof SHOWROOM_CEILINGS)[number], "mirror">, string>;
  wall: { shine: number; grain: number };
  worn: number;
  ceiling: { shine: number; grain: number };
  floorShine: Record<(typeof SHOWROOM_FLOORS)[number], number>;
  floorGrain: number;
  lamps: Record<ShowroomLamp, number>;
  lampColour: string;
  blinds: { turn: number; colour: string; sheer: number };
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
  /** Where each work has its own frame: their colours, taken in turn. */
  frames?: readonly string[];
  /** The frames hold a mount round each work (the white ones). */
  mount: boolean;
  /** No work has a frame (D1074): each hangs as a canvas, as one sold without a frame does in any room. */
  frameless: boolean;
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
    ...(frames === "suited" ? { frame: STILL_SUITED[0], frames: STILL_SUITED } : { frame: STILL_FRAMES[frames] }),
    mount: frames === "white",
    frameless: frames === "canvas",
    pool: Math.min(1, light.pool * spots),
    lamp: own(look?.spotsColour, "#ffe6cc"),
  };
}

/** A work's own frame as its still picture is painted: its colour, with what gold or metal mirrors of a room; null for a canvas without one. */
export function stillFrame(frame: Exclude<GivenFrame, null>): string | null {
  if (frame === "canvas") return null;
  const parts = frame.tone.map((tone, i) => {
    const light = Math.min(1, tone + 0.18 * (frame.leaf?.[i] ?? 0));
    return Math.round(255 * (light <= 0.0031308 ? 12.92 * light : 1.055 * light ** (1 / 2.4) - 0.055));
  });
  return `#${parts.map((part) => part.toString(16).padStart(2, "0")).join("")}`;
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
