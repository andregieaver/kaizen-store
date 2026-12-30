// The hanging plan: how big the rooms are, where each work hangs, where a visitor stands to see it and which
// way they walk from one place to another.
// Pure arithmetic in metres: no three.js and no page, so it can be tested alone and carried into the platform.
//
// The floor is y = 0 and north is -z. The first room is centred on the origin (where a visitor comes in is
// worked out in arrival.ts). A second room, when there is one, lies north of the first and is the same size;
// a passage through the middle of the wall between them joins the two. Works hang in the order of a walk
// round the walls: west, north and east (and the south wall when there are many), each wall read from left
// to right as a visitor faces it. The plan leaves the two walls the passage goes through bare: only a person hangs works beside it, the
// plan that hangs in groups (`grouping.ts`), and the even one where the first room would else have no work at all (`noRoomBare()`).

import { inGroups, type Stretch } from "./grouping";

import type { RoomBench } from "./options";

export const HANGING = {
  centre: 1.5, // the centre line of the works
  eyeHeight: 1.6, // the height of the visitor's eyes: a little over that line, or the horizon would run through the middle of every work
  tilt: 0.04, // height over distance: no work is looked down or up at more steeply, or its frame would stand askew. The eyes stoop to a small one, as people do, and go along with one hung high or low
  minBottom: 0.45, // a tall work is raised until its lower edge clears this
  gap: 1.1, // the least wall between two works
  gapMax: 2.3, // the most wall between two works; with more to spare the group is centred
  corner: 0.9, // the least wall between a work and a corner
  minWidth: 6.5, // the smallest room, across, but for a few works in groups (`SMALL_ROOM`)
  proportion: 1.35, // a single room's depth over its width
  proportionOfTwo: 1.15, // the same for each of two rooms: squarer, so the walk between them stays short
  southFrom: 15, // the wall behind the arriving visitor is hung only from this many works
  southFromWithGarden: 7, // sooner when one side wall is a window on the garden
  grow: 0.25, // the rooms grow by this much until every wall fits its works
  growForAxis: 2.5, // and by no more than this on top, for a work to hang on the line of sight through the passage
  wallClearance: 0.7, // a visitor stays this far from every wall
  passageWidth: 2.2,
  passageHeight: 2.6,
  passageLength: 3,
  passageClearance: 0.7, // and this far from the walls of the passage
  gate: 0.3, // a walk through the passage turns into it this far inside each room
  cornerGlass: 1.6, // a corner window is glass this far along each of the two walls that meet there
  // A work hung by hand (D1068) may go where no plan would put it, within these.
  edge: 0.15, // the least wall between it and the corner at its left
  end: 0.4, // and the corner at its right, where its plaque hangs beside it
  between: 0.34, // the least wall between two of them: a plaque's width and its place beside its work
  over: 0.02, // the least wall between one and another that hangs above it: with less, or none, they keep each other apart along the wall
  beside: 0.5, // the least wall between it and a work that hangs by the plan
  low: 0.15, // its lower edge clears the floor by this
  top: 0.3, // and its upper edge the ceiling by this
};

/**
 * What changes for works hung by hand when every plaque hangs under its work and none beside it (D1077): two works that belong
 * together may hang 2 cm apart, a work may hang as near the corner at its right as the one at its left, and its lower edge stays
 * high enough for the plaque, and a sold work's sticker under that, to clear the floor, or the work that hangs below it.
 */
export const HUNG_CLOSE = { end: 0.15, between: 0.02, over: 0.28, low: 0.4 } satisfies Partial<typeof HANGING>;
/**
 * The smallest room of all, where works hang in groups in one room without glass (D1080): in today's 6.5 m, two or six works are lost. It is taken while they leave a third of
 * every wall bare, and grows from there, in depth and height too, until it is the ordinary smallest one: where they need it, or hang so much better that it is worth `metre`.
 */
const SMALL_ROOM = { x: 5, z: 6, h: 3.2, metre: 0.2 };
/** A page keeps where works hang to the millimetre: two that were hung as close as they may be can come back this much closer, in metres. */
const HAIR = 0.002;

// What a frame adds around a work. `mat` is the width of the card border inside the frame.
export const FRAMES = {
  black: { key: "black", label: "Black", bar: 0.02, depth: 0.034, mat: 0 },
  oak: { key: "oak", label: "Oak", bar: 0.034, depth: 0.04, mat: 0 },
  white: { key: "white", label: "White, with mount", bar: 0.022, depth: 0.034, mat: 0.07 },
  // No frame at all (D1074): every work is a canvas on a deep stretcher, its picture carried on round its edges.
  canvas: { key: "canvas", label: "Frameless canvas", bar: 0, depth: 0.038, mat: 0 },
} satisfies Record<FrameKey, Frame & { label: string }>;
/** A work sold without a frame (D1050) hangs as it is, whatever frame the room gives the others: a canvas on its stretcher, 2 cm deep. */
export const BARE: Frame = { bar: 0, depth: 0.02, mat: 0 };

export type HangingSettings = typeof HANGING;
/** What a work hung by hand is kept within on its wall, as one plan was made: by whoever moves a work on that plan's walls. */
export type HandLimits = Pick<HangingSettings, "edge" | "end" | "between" | "over" | "low" | "top">;
/** `atLeast`: the rooms are never narrower than this, so walls hung by hand stay as long as they were (D1068). */
/**
 * Which of a room's two outer corners are glass, each by itself: the first room's at the entrance end (the south-west and the
 * south-east), the second room's at the far end (the north-west and the north-east).
 */
export interface CornerChoice { west?: boolean; east?: boolean }
/** One room's glass. `garden`: its east wall is a window from floor to ceiling. `corners`: its corner windows. */
export interface RoomGlass { garden?: boolean; corners?: CornerChoice | null }
/** The first room's glass, and the second room's (`second`) where there are two rooms. */
export interface Glazing extends RoomGlass { second?: RoomGlass | null }
/** `inGroups`: the works nobody hung by hand hang in groups, with the wall between the groups bare (`grouping.ts`), in place of one by one and evenly. */
export type HangingOptions = Partial<HangingSettings> & Glazing & { rooms?: 1 | 2; atLeast?: number; inGroups?: boolean };
type Laid = HangingSettings & Glazing & { inGroups?: boolean };
/** `key`: which of the room's own four it is (`FRAMES`), where it is one of them. `sunk`: how far behind its face the work lies, where that is not `FRAME_SINK`. */
export interface Frame { bar: number; depth: number; mat: number; key?: FrameKey; sunk?: number }
export type FrameKey = "black" | "oak" | "white" | "canvas";
/**
 * Where the owner hung a work by hand (D1068): the wall, by its room and its name, the work's middle along it in metres from the wall's
 * own middle (to the right as a visitor faces the wall), and how high its middle hangs. A wall that is not there (the rooms became one,
 * or the wall is not hung) lets the work hang by the plan.
 */
export interface Pin { room: number; wall: HandWall; s: number; y: number }
export interface Work { w: number; h: number; pin?: Pin }
export interface Point { x: number; z: number }
export interface Vec3 { x: number; y: number; z: number }
export type WallName = "west" | "north" | "east" | "south";
/**
 * The walls a work is hung on by hand: `passage` is what is left, on either side of the passage, of the wall it goes through. It has a name
 * of its own: a work put on a single room's whole north wall must not hang beside the passage once there are two rooms.
 */
export type HandWall = WallName | "passage";
export interface Wall { name: WallName; ox: number; oz: number; dx: number; dz: number; nx: number; nz: number; length: number }
export interface RoomBounds { x: number; z: number; cx?: number; cz?: number }
export interface PlanRoom { index: number; cx: number; cz: number; x: number; z: number; h: number }
export interface Passage { x: number; h: number; length: number; south: number; north: number }
/**
 * `axis`: where the line of sight through the passage meets the wall, in metres from its left end, where that is not its middle. `hole`: the
 * stretch of it the passage takes, from its left end: only works hung by hand hang beside it, never one by the plan. Such walls come last.
 */
export interface HangingRun extends Wall { room: number; count?: number; axis?: number; hole?: [number, number] }
/**
 * `s` is its middle along its wall from the wall's left end; `byHand` where the owner put it there (D1068). `rows`: its wall has works
 * above one another, so its plaque hangs beside the work itself and its lamp beside another that has its place (`freeOnRail`). `close`: works of its room hang
 * in groups, so its lamp is turned down by what its neighbours' lamps throw on it.
 */
export interface HungWork { index: number; room: number; run: WallName; s: number; x: number; y: number; z: number; nx: number; nz: number; yaw: number; w: number; h: number; byHand?: true; rows?: true; close?: true }
/** A glass wall: the room whose east wall it is, where it stands (`x`), from where to where it runs (`z0` north, `z1` south) and how high it is. */
export interface PlanWindow { room: number; x: number; z0: number; z1: number; h: number }
/**
 * A corner window: its room, where the two walls meet (`x`, `z`), which way the room lies from there along its end wall (`sign`: -1
 * for the east corner) and along its side wall (`end`: 1 where the corner is at the room's south end, and the room lies north of it;
 * -1 at its north end), how far the glass runs along each wall and how high it is. `flank`: the side wall's glass is the corner's
 * own, which it is not where that whole wall is a window.
 */
export interface PlanCorner { room: number; side: "west" | "east"; x: number; z: number; sign: number; end: 1 | -1; wide: number; h: number; flank: boolean }
/** `windows`: the glass walls, the first room's first. `corners`: the corner windows. `building`: false where the owner wants none of a real building's details (D1080), no service door or beam or socket. */
export interface HangingPlan { rooms: PlanRoom[]; passage: Passage | null; runs: HangingRun[]; placements: HungWork[]; focal: number | null; windows: PlanWindow[]; corners: PlanCorner[]; hand: HandLimits; building?: false }
export type FloorPlan = Pick<HangingPlan, "rooms" | "passage"> & { corners?: readonly PlanCorner[] };
export interface Pose { x: number; y: number; z: number; tx: number; ty: number; tz: number }
export interface Standpoint extends Pose { distance: number }
export interface StandView { focal: number; safeWidth: number; safeHeight: number; pad?: number; /** How far under the work, in metres, there is something to be seen with it: its plaque. */ foot?: number }
export interface Rect { x0: number; x1: number; z0: number; z1: number }
export interface Segment { x0: number; z0: number; x1: number; z1: number }
export interface WorkHit { index: number; t: number }
/** Something flat beside a work on its wall: its middle from the work's own, to the right and up, and how wide and high it is. */
export interface Beside { x: number; y: number; w: number; h: number }
export interface FloorHit extends Point { t: number }
export interface Heading extends Point { yaw: number }
export interface RoundedPath { length: number; at: (distance: number) => Heading; points: Point[] }
interface Layout { rooms: PlanRoom[]; passage: Passage | null; runs: HangingRun[]; axis: number }
interface Attempt { made: Layout; groups: number[][]; x: number }
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const sum = (list: readonly number[]) => list.reduce((total, value) => total + value, 0);
const shortTurn = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** The width of the card border for one work: wider on a larger work, as a framer would cut it. */
export function matWidth(widthM: number, heightM: number, frame: Frame): number {
  if (!frame.mat) return 0;
  return frame.mat * clamp(Math.min(widthM, heightM) / 0.6, 0.8, 1.3);
}

/** A work's size on the wall, frame included, in metres. */
export function outerSize(widthM: number, heightM: number, frame: Frame): Work {
  const border = frame.bar + matWidth(widthM, heightM, frame);
  return { w: widthM + 2 * border, h: heightM + 2 * border };
}

/** What a wall is called where a work was hung on it by hand (`Pin.wall`). */
export const handWall = ({ name, hole }: Pick<HangingRun, "name" | "hole">): HandWall => (hole ? "passage" : name);
/** The stretch of a wall that a work put at `s` hangs on, in metres from its left end: all of it, or the side of the passage it was put on. */
export const stretchAt = ({ length, hole }: Pick<HangingRun, "length" | "hole">, s: number): [number, number] => (!hole ? [0, length] : s < length / 2 ? [0, hole[0]] : [hole[1], length]);

/** The four walls of a room, each read from left to right as a visitor faces it: west, north, east, south. */
export function wallsOf(room: RoomBounds): [Wall, Wall, Wall, Wall] {
  const { x, z } = room;
  const cx = room.cx ?? 0;
  const cz = room.cz ?? 0;
  return [
    { name: "west", ox: cx - x / 2, oz: cz + z / 2, dx: 0, dz: -1, nx: 1, nz: 0, length: z },
    { name: "north", ox: cx - x / 2, oz: cz - z / 2, dx: 1, dz: 0, nx: 0, nz: 1, length: x },
    { name: "east", ox: cx + x / 2, oz: cz - z / 2, dx: 0, dz: 1, nx: -1, nz: 0, length: z },
    { name: "south", ox: cx + x / 2, oz: cz + z / 2, dx: -1, dz: 0, nx: 0, nz: -1, length: x },
  ];
}

// The rooms of one size, and the walls that take works in the order they are walked. `axis` is the wall seen
// from the first room through the passage, or -1. With a garden the east wall of a room is glass
// from floor to ceiling and takes no works; the wall behind the arriving visitor is hung sooner to make up for it.
// A corner window (a room's `corners`: its two outer corners, each by itself) takes the
// end of both walls that meet there: what is left of each wall takes works.
function layout(x: number, count: number, o: Laid, two: boolean): Layout {
  const made = wholeWalls(x, count, o, two);
  const glass = o.cornerGlass;
  made.runs = made.runs.map((run, k) => {
    const corners = glassIn(o, run.room, two)?.corners;
    const west = Boolean(corners && corners.west);
    const east = Boolean(corners && corners.east);
    if (!west && !east) return run;
    // A wall is read from left to right by whoever faces it: the first room's west wall from its south-west
    // corner and its south wall from its south-east; the second room's west wall to its north-west corner
    // and its north wall from there to its north-east.
    const starts = run.room === 0 ? (run.name === "west" ? west : run.name === "south" && east) : run.name === "east" ? east : run.name === "north" && west;
    const ends = run.room === 0 ? (run.name === "east" ? east : run.name === "south" && west) : run.name === "west" ? west : run.name === "north" && east;
    const from = starts ? glass : 0;
    const to = run.length - (ends ? glass : 0);
    if (from === 0 && to === run.length) return run;
    const cut: HangingRun = { ...run, ox: run.ox + run.dx * from, oz: run.oz + run.dz * from, length: to - from };
    // The line of sight through the passage meets its wall where it did, which is no longer that wall's middle.
    if (k === made.axis && from !== run.length - to) cut.axis = run.length / 2 - from;
    return cut;
  });
  return made;
}

/** The glass of one room, as the options have it: the second room's only where there are two rooms. */
function glassIn(o: Glazing, room: number, two: boolean): RoomGlass | null {
  return room === 0 ? o : two ? (o.second ?? null) : null;
}

/** A measure of a room that is still smaller than the ordinary smallest one: between the smallest's own and that one's. */
const grown = (x: number, from: number, to: number, o: HangingSettings) => from + ((to - from) * (x - SMALL_ROOM.x)) / (o.minWidth - SMALL_ROOM.x);

function wholeWalls(x: number, count: number, o: Laid, two: boolean): Layout {
  const z = two ? x * o.proportionOfTwo : x < o.minWidth ? grown(x, SMALL_ROOM.z, o.minWidth * o.proportion, o) : x * o.proportion;
  const first = { index: 0, cx: 0, cz: 0, x, z } satisfies Omit<PlanRoom, "h"> as PlanRoom;
  const tagged = (wall: Wall, room: number): HangingRun => ({ ...wall, room });
  const south = count >= (o.garden || (two && o.second?.garden) ? o.southFromWithGarden : o.southFrom);
  if (!two) {
    const [west, north, east, behind] = wallsOf(first);
    const walls = [west, north];
    if (!o.garden) walls.push(east);
    if (south) walls.push(behind);
    return { rooms: [first], passage: null, runs: walls.map((wall) => tagged(wall, 0)), axis: -1 };
  }
  const second = { index: 1, cx: 0, cz: -(z + o.passageLength), x, z } satisfies Omit<PlanRoom, "h"> as PlanRoom;
  const [aWest, aNorth, aEast, aSouth] = wallsOf(first);
  const [bWest, bNorth, bEast, bSouth] = wallsOf(second);
  const runs = [tagged(aWest, 0), tagged(bWest, 1), tagged(bNorth, 1)];
  if (!o.second?.garden) runs.push(tagged(bEast, 1));
  if (!o.garden) runs.push(tagged(aEast, 0));
  if (south) runs.push(tagged(aSouth, 0));
  const hole: [number, number] = [(x - o.passageWidth) / 2, (x + o.passageWidth) / 2];
  runs.push({ ...tagged(aNorth, 0), hole }, { ...tagged(bSouth, 1), hole });
  // `south` and `north` are where the passage opens into the first and the second room.
  const passage = { x: o.passageWidth, h: o.passageHeight, length: o.passageLength, south: -z / 2, north: -z / 2 - o.passageLength };
  return { rooms: [first, second], passage, runs, axis: 2 };
}

// Works are shared out in order, each wall taking a share in proportion to its hangable length.
function share(items: readonly Work[], runs: readonly HangingRun[], o: HangingSettings): number[][] {
  const room = runs.map((run) => Math.max(0, run.length - 2 * o.corner));
  const roomTotal = sum(room);
  const need = items.map((item) => item.w + o.gap);
  const needTotal = sum(need);
  const groups = runs.map((): number[] => []);
  let before = 0;
  let k = 0;
  let edge = (room[0] / roomTotal) * needTotal;
  items.forEach((item, i) => {
    const middle = before + need[i] / 2;
    while (k < runs.length - 1 && middle > edge) {
      k += 1;
      edge += (room[k] / roomTotal) * needTotal;
    }
    groups[k].push(i);
    before += need[i];
  });
  return groups;
}

function fits(group: readonly number[], items: readonly Work[], run: HangingRun, o: HangingSettings): boolean {
  const used = sum(group.map((i) => items[i].w)) + Math.max(0, group.length - 1) * o.gap;
  return used <= run.length - 2 * o.corner + 1e-9;
}

// The wall seen through the passage takes an odd number of works where the walls beside it allow, so that
// one work hangs on the line of sight: it hands a work to a neighbour, or takes one.
function oneOnTheAxis(groups: number[][], items: readonly Work[], runs: readonly HangingRun[], k: number, o: HangingSettings): number[][] {
  if (k < 0 || groups[k].length % 2 === 1) return groups;
  const after = k + 1 < groups.length;
  const before = k > 0;
  const moves: ((g: number[][]) => void)[] = [];
  if (groups[k].length > 0 && after) moves.push((g) => g[k + 1].unshift(g[k].pop()!));
  if (groups[k].length > 0 && before) moves.push((g) => g[k - 1].push(g[k].shift()!));
  if (after && groups[k + 1].length > 0) moves.push((g) => g[k].push(g[k + 1].shift()!));
  if (before && groups[k - 1].length > 0) moves.push((g) => g[k].unshift(g[k - 1].pop()!));
  for (const move of moves) {
    const tried = groups.map((group) => group.slice());
    move(tried);
    if (tried.every((group, n) => fits(group, items, runs[n], o))) return tried;
  }
  return groups;
}

// While there is a work for each of two rooms, neither is bare (D1080). Two works shared out over the walls would both hang in the second
// room, and a visitor would walk into an empty one: the first work then hangs in the first room, on the wall they face as they arrive,
// beside the passage they see the other one through; too wide for that, on the wall the walk starts with.
function noRoomBare(groups: number[][], items: readonly Work[], { runs, axis }: Layout, o: HangingSettings): number[][] {
  if (axis < 0 || items.length < 2 || groups.some((group, k) => runs[k].room === 0 && group.length > 0)) return groups;
  const given = groups.map((group) => group.slice());
  const first = given.find((group) => group.length > 0)!.shift()!;
  const door = runs.findIndex((run) => run.hole && run.room === 0);
  given[items[first].w <= runs[door].hole![0] - 2 * o.beside ? door : 0] = [first];
  return oneOnTheAxis(given, items, runs, axis, o);
}

// Where each work of one wall sits along it: evenly when that keeps the gaps sensible, else as a centred group.
function spread(group: readonly number[], items: readonly Work[], run: HangingRun, o: HangingSettings): number[] {
  const widths = sum(group.map((i) => items[i].w));
  const n = group.length;
  if (n === 0) return [];
  let gap = (run.length - widths) / (n + 1);
  if (gap < o.gap) gap = n > 1 ? (run.length - 2 * o.corner - widths) / (n - 1) : 0;
  gap = Math.min(gap, o.gapMax);
  let at = (run.length - widths - gap * (n - 1)) / 2;
  return group.map((i) => {
    const centre = at + items[i].w / 2;
    at += items[i].w + gap;
    return centre;
  });
}

// The same with the middle work exactly in the middle of the wall and the others set out from it, or null
// when the wider side would not fit that way.
function spreadAbout(group: readonly number[], items: readonly Work[], run: HangingRun, o: HangingSettings): number[] | null {
  const n = group.length;
  if (n % 2 === 0) return null;
  const m = (n - 1) / 2;
  const widths = group.map((i) => items[i].w);
  // Where the line of sight meets the wall: its middle, but for a wall one of whose ends is a corner window.
  const mid = run.axis ?? run.length / 2;
  const half = run.length / 2 - widths[m] / 2;
  let gap = Math.min(o.gapMax, (run.length - sum(widths)) / (n + 1));
  if (run.axis !== undefined && Math.min(mid, run.length - mid) - widths[m] / 2 < o.corner - 1e-9) return null;
  if (m > 0) {
    const sides = [sum(widths.slice(0, m)), sum(widths.slice(m + 1))];
    const room = run.axis === undefined ? [half, half] : [mid - widths[m] / 2, run.length - mid - widths[m] / 2];
    gap = Math.min(gap, ...sides.map((side, k) => (room[k] - o.corner - side) / m));
    if (gap < o.gap - 1e-9) return null;
  }
  const centres = new Array<number>(n);
  centres[m] = mid;
  let left = mid - widths[m] / 2;
  for (let i = m - 1; i >= 0; i -= 1) {
    left -= gap + widths[i];
    centres[i] = left + widths[i] / 2;
  }
  let right = mid + widths[m] / 2;
  for (let i = m + 1; i < n; i += 1) {
    right += gap;
    centres[i] = right + widths[i] / 2;
    right += widths[i];
  }
  return centres;
}

/**
 * Plans the rooms for a list of works.
 * @param {{w: number, h: number}[]} items each work's size on the wall, frame included, in metres
 * @param options one room, or two joined by a passage; with `garden` the east wall of the first room is a window; `corners` turns
 *   the first room's south-west and south-east corners to glass, each by itself; `second` is the second room's glass, said the same
 *   way (its corners are the north-west and the north-east)
 * @returns `focal` is the work on the line of sight through the passage, when one hangs there. `windows` are the glass walls and
 *   `corners` the corner windows.
 */
export function planHanging(items: readonly Work[], options: HangingOptions = {}): HangingPlan {
  // Works of one group hang close, so their plaques hang under them (D1077).
  const o = { ...HANGING, ...(options.inGroups ? HUNG_CLOSE : {}), ...options };
  const two = options.rooms === 2;
  if (options.inGroups || items.some((item) => item.pin)) {
    const made = planByHand(items, o, two, options.atLeast ?? 0);
    if (made) return made;
  }
  // The smallest rooms whose walls fit their works. With a passage they may grow a little further, until
  // one work can hang on the line of sight through it.
  let x = o.minWidth;
  let chosen: Attempt | null = null;
  let fitting: Attempt | null = null;
  let last: Attempt | null = null;
  for (let tries = 0; tries < 400 && !chosen; tries += 1) {
    const made = layout(x, items.length, o, two);
    const walls = made.runs.filter((run) => !run.hole);
    let groups = share(items, walls, o);
    last = { made, groups, x };
    if (groups.every((group, k) => fits(group, items, walls[k], o))) {
      groups = noRoomBare(oneOnTheAxis(groups, items, walls, made.axis, o), items, made, o);
      const found: Attempt = { made, groups, x };
      fitting ??= found;
      if (made.axis < 0 || spreadAbout(groups[made.axis], items, made.runs[made.axis], o)) chosen = found;
      else if (x - fitting.x >= o.growForAxis) chosen = fitting;
    }
    x += o.grow;
  }
  chosen ??= fitting ?? last!;
  x = chosen.x;
  const { rooms, passage, runs, axis } = chosen.made;
  const groups = chosen.groups;
  const h = heightFor(x, items, o);
  for (const room of rooms) room.h = h;

  const placements: HungWork[] = [];
  let focal: number | null = null;
  runs.forEach((run, k) => {
    const group = groups[k] ?? [];
    const about = k === axis ? spreadAbout(group, items, run, o) : null;
    // Beside the passage: in the middle of the wall on the left of it.
    const centres = about ?? (run.hole ? group.map(() => run.hole![0] / 2) : spread(group, items, run, o));
    if (about) focal = group[(group.length - 1) / 2];
    run.count = group.length;
    group.forEach((i, n) => {
      const item = items[i];
      const s = centres[n];
      placements[i] = hungAt(i, item, run, s, Math.max(o.centre, item.h / 2 + o.minBottom));
    });
  });
  return { rooms, passage, runs, placements, focal, ...glassOf(rooms, o, h), hand: handOf(o) };
}

const handOf = (o: HangingSettings): HandLimits => ({ edge: o.edge, end: o.end, between: o.between, over: o.over, low: o.low, top: o.top });

// The glass a plan has: the window walls, and the corner windows. A room's corner windows are at its end away
// from the passage: the first room's south end, the second room's north end.
function glassOf(rooms: readonly PlanRoom[], o: Laid, h: number): Pick<HangingPlan, "windows" | "corners"> {
  const windows: PlanWindow[] = [];
  const corners: PlanCorner[] = [];
  for (const room of rooms) {
    const glass = glassIn(o, room.index, rooms.length > 1);
    if (!glass) continue;
    if (glass.garden) windows.push({ room: room.index, x: room.cx + room.x / 2, z0: room.cz - room.z / 2, z1: room.cz + room.z / 2, h });
    const end = room.index === 0 ? 1 : -1;
    for (const side of ["west", "east"] as const) {
      if (!glass.corners || !glass.corners[side]) continue;
      const out = side === "west" ? -1 : 1;
      corners.push({ room: room.index, side, x: room.cx + (out * room.x) / 2, z: room.cz + (end * room.z) / 2, sign: -out, end, wide: o.cornerGlass, h, flank: !(side === "east" && glass.garden) });
    }
  }
  return { windows, corners };
}

/** The stretch of a wall that is built, in metres from its start: all of it but what a corner window takes. */
export function builtStretch(plan: Pick<FloorPlan, "corners">, room: Pick<PlanRoom, "index">, wall: Wall): [number, number] {
  let from = 0;
  let to = wall.length;
  for (const corner of plan.corners ?? []) {
    if (corner.room !== room.index) continue;
    // A wall is read from left to right by whoever faces it (`wallsOf`): which of its ends the corner is at.
    let atStart: boolean;
    if (wall.name === (corner.end > 0 ? "south" : "north")) atStart = (corner.side === "east") === corner.end > 0;
    else if (wall.name === corner.side && corner.flank) atStart = (corner.side === "west") === corner.end > 0;
    else continue;
    if (atStart) from = corner.wide;
    else to = wall.length - corner.wide;
  }
  return [from, to];
}

/** How high rooms this wide are: higher as they grow, and always clear of the tallest work. */
function heightFor(x: number, items: readonly Work[], o: HangingSettings): number {
  const tallest = items.reduce((most, item) => Math.max(most, item.h), 0);
  return Math.max(x < o.minWidth ? grown(x, SMALL_ROOM.h, 3.6, o) : clamp(3.6 + (x - o.minWidth) * 0.125, 3.6, 4.6), tallest + o.minBottom + 1.2);
}

/** One work on its wall, its middle `s` along the wall and `y` over the floor. */
function hungAt(index: number, item: Work, run: HangingRun, s: number, y: number): HungWork {
  return {
    index,
    room: run.room,
    run: run.name,
    s,
    x: run.ox + run.dx * s,
    y,
    z: run.oz + run.dz * s,
    nx: run.nx,
    nz: run.nz,
    // The turn about the upright axis that makes a flat shape facing +z face into the room.
    yaw: Math.atan2(run.nx, run.nz),
    w: item.w,
    h: item.h,
  };
}

// How high a work hung by hand hangs in a room `h` high: where it was put, clear of the floor and the ceiling.
const heightOf = (item: Work, h: number, o: HangingSettings) => clamp(item.pin!.y, item.h / 2 + o.low, Math.max(item.h / 2 + o.low, h - item.h / 2 - o.top));

// The works of one wall that were hung by hand, where they can hang: each as near to where it was put as the wall's ends and its
// neighbours allow, in the order they were put. A neighbour hangs at the same height: a work above another, clear of it, moves it no
// more than it is moved by it, so works may hang in two rows or as a block. Null when the wall is too short for them. On either side of
// the passage the wall is a wall of its own, and a work stays on the side it was put on.
function settled(group: readonly number[], items: readonly Work[], run: HangingRun, h: number, o: HangingSettings): number[] | null {
  const left = group.filter((i) => items[i].pin!.s < 0);
  if (!run.hole || group.length === 0) return settledOn(group, items, run, 0, run.length, h, o);
  const sides = [settledOn(left, items, run, 0, run.hole[0], h, o), settledOn(group.slice(left.length), items, run, run.hole[1], run.length, h, o)];
  return sides[0] && sides[1] && [...sides[0], ...sides[1]];
}

// The same on the stretch of a wall between two places along it.
function settledOn(group: readonly number[], items: readonly Work[], run: HangingRun, from: number, to: number, h: number, o: HangingSettings): number[] | null {
  const centres = group.map((i) => run.length / 2 + items[i].pin!.s);
  const at = group.map((i, n) => ({ s: centres[n], y: heightOf(items[i], h, o), w: items[i].w, h: items[i].h }));
  // Those put just as close as they may be were kept apart before: they are neighbours whatever their heights, so a room that is opened again is the same to the last digit.
  const meet = (a: number, b: number) =>
    Math.abs(at[a].y - at[b].y) < (at[a].h + at[b].h) / 2 + o.over || Math.abs(Math.abs(at[a].s - at[b].s) - (at[a].w + at[b].w) / 2 - o.between) < HAIR;
  at.forEach(({ w }, n) => {
    centres[n] = Math.max(centres[n], from + o.edge + w / 2);
    for (let m = 0; m < n; m += 1) if (meet(m, n)) centres[n] = Math.max(centres[n], centres[m] + at[m].w / 2 + o.between + w / 2);
  });
  for (let n = at.length - 1; n >= 0; n -= 1) {
    const half = at[n].w / 2;
    centres[n] = Math.min(centres[n], to - o.end - half);
    for (let m = n + 1; m < at.length; m += 1) if (meet(n, m)) centres[n] = Math.min(centres[n], centres[m] - at[m].w / 2 - o.between - half);
  }
  return centres.some((centre, n) => centre - at[n].w / 2 < from + o.edge - 1e-9) ? null : centres;
}

/** How far along its wall a work hangs, from the wall's middle, and how far from there the rail over it reaches: it runs `out` from every wall. */
export const onRail = (work: HungWork, room: PlanRoom, out: number) => ({
  along: (work.x - room.cx) * work.nz - (work.z - room.cz) * work.nx,
  reach: (Math.abs(work.nz) > 0.5 ? room.x : room.z) / 2 - out,
});

/**
 * Where a lamp hangs on its rail when `want` is taken, or the lamps of `taken` hang too near: the nearest place that is `apart` from
 * all of them, within `reach` of the rail's middle where there is one. A place past the rail's end is its end. All in metres along the rail.
 */
export function freeOnRail(want: number, taken: readonly number[], reach = Infinity, apart = 0.16): number {
  const free = [Math.min(reach, Math.max(-reach, want)), ...taken.flatMap((one) => [one - apart, one + apart])].filter((place) => taken.every((one) => Math.abs(place - one) > apart - 1e-6));
  const inReach = free.filter((place) => Math.abs(place) <= reach);
  return (inReach.length > 0 ? inReach : free).reduce((best, place) => (Math.abs(place - want) < Math.abs(best - want) ? place : best));
}

/**
 * How far beside its work a lamp of the ordinary look hangs, along the rail; `railed`, the lamps on that rail so far, gets it too. Over works that hang above one another the rail has one place:
 * each lamp takes the nearest to it that is free. Works in groups come nearer a corner than the rail reaches (D1080), so their lamps keep to it as well; and as two rails end in one corner, the
 * lamps of the one that runs across the room keep an arm's length from it, or two would hang in one place.
 */
export function lampBeside(work: HungWork, room: PlanRoom, out: number, railed: number[]): number {
  const { along, reach } = onRail(work, room, out);
  const at = work.rows || work.close ? freeOnRail(along, railed, reach - (work.close ? (Math.abs(work.nz) > 0.5 ? 0.35 : 0.06) : 0)) : along;
  railed.push(at);
  return at - along;
}

// The wall a room has left for works that hang in groups, in the order of the walk: every wall but the second room's by the passage, whole or between the works that were hung on it
// by hand. The first room's two sides of the passage come where a visitor walks by them, on the way to the second room and on the way back. `of`: which wall it is, `from`: where on
// it the stretch starts.
function freeWalls(runs: readonly HangingRun[], placements: readonly HungWork[], axis: number): (Stretch & { of: number; from: number })[] {
  const walk = runs.flatMap((run, k): [number, number, number][] => (run.hole ? [] : [[k, 0, run.length]]));
  const door = runs.findIndex((run) => run.hole && run.room === 0);
  if (door >= 0) {
    const { hole, length } = runs[door];
    const back = walk.findIndex(([k]) => k > 0 && runs[k].room === 0);
    walk.splice(back < 0 ? walk.length : back, 0, [door, hole![1], length]);
    walk.splice(1, 0, [door, 0, hole![0]]);
  }
  return walk.flatMap(([k, start, end]) => {
    const run = runs[k];
    const spans = placements.filter((p) => p.room === run.room && p.run === run.name && p.s > start && p.s < end).map((p) => [p.s - p.w / 2, p.s + p.w / 2]).sort((a, b) => a[0] - b[0]);
    const place: Stretch["place"] = run.hole ? "beside" : run.name === "south" ? "behind" : k === axis || (axis < 0 && run.name === "north") ? "faced" : door >= 0 && k === 0 ? "first" : undefined;
    let from = start;
    return [...spans, [end, end]].flatMap(([left, right]) => {
      const free = { room: run.room, length: left - from, of: k, from, ...(place && spans.length === 0 ? { place } : {}), ...(spans.length > 0 ? { begun: true } : {}), ...(run.axis !== undefined ? { middle: run.axis - from } : {}) };
      from = Math.max(from, right);
      return free.length > 0 ? [free] : [];
    });
  });
}

// The plan where the owner hung works by hand (D1068): rooms laid out as ever, never narrower than `atLeast`, growing until every
// wall holds what was put on it. A work hung by hand stays where it was put; any other (one added since, or one whose wall is gone)
// is shared over the wall that is left free, in the order of the walk, as the plain plan shares works over whole walls, or in groups.
// Null when no work's wall is there and none hangs in groups, so the plain plan hangs them all. Where nobody hung any by hand, of the
// small rooms the one is taken that they hang best in.
function planByHand(items: readonly Work[], o: Laid, two: boolean, atLeast: number): HangingPlan | null {
  const free = { ...o, corner: 0 };
  const small = o.inGroups && !two && !o.garden && !o.corners?.west && !o.corners?.east;
  let best: HangingPlan | null = null;
  let least = Infinity;
  for (let x = Math.max(small ? SMALL_ROOM.x : o.minWidth, atLeast), tries = 0; tries < 400; x += o.grow, tries += 1) {
    if (best && x > o.minWidth) return best;
    const { rooms, passage, runs, axis } = layout(x, items.length, o, two);
    const wallOf = (pin: Pin | undefined) => (pin ? runs.findIndex((run) => run.room === pin.room && handWall(run) === pin.wall) : -1);
    const fixed = runs.map((_, k) => items.flatMap((item, i) => (wallOf(item.pin) === k ? [i] : [])).sort((a, b) => items[a].pin!.s - items[b].pin!.s || a - b));
    if (!o.inGroups && fixed.every((group) => group.length === 0)) return null;
    const loose = items.flatMap((item, i) => (wallOf(item.pin) < 0 ? [i] : []));
    const h = heightFor(x, items, o);
    const centres = fixed.map((group, k) => settled(group, items, runs[k], h, o));
    if (centres.some((list) => list === null)) continue;
    const placements: HungWork[] = [];
    let cost = 0;
    fixed.forEach((group, k) =>
      group.forEach((i, n) => {
        placements[i] = { ...hungAt(i, items[i], runs[k], centres[k]![n], heightOf(items[i], h, o)), byHand: true };
      }),
    );
    if (o.inGroups && loose.length > 0) {
      const here = placements.filter((p) => p); // only those hung by hand, so far
      const free = freeWalls(runs, here, axis);
      const hung = inGroups(loose.map((i) => items[i]), free, o, [...new Set(here.map((p) => p.room))], x < o.minWidth);
      if (!hung) continue;
      cost = hung.cost + SMALL_ROOM.metre * (x - SMALL_ROOM.x);
      hung.places.forEach(({ stretch, s, y }, n) => {
        const { of, from } = free[stretch];
        placements[loose[n]] = hungAt(loose[n], items[loose[n]], runs[of], from + s, y);
      });
      loose.length = 0;
    }
    // What is left of each wall between its corners and the works hung by hand: a stretch of wall of its own, hung as a wall is.
    const stretches: (HangingRun & { of: number; from: number })[] = [];
    runs.forEach((run, k) => {
      if (run.hole) return;
      let from = o.corner;
      const stretch = (to: number) => {
        if (to - from > 0.2) stretches.push({ ...run, of: k, from, length: to - from });
      };
      let taken = -Infinity;
      const spans = fixed[k].map((i, n) => [centres[k]![n] - items[i].w / 2, centres[k]![n] + items[i].w / 2]).sort((a, b) => a[0] - b[0]);
      for (const [left, right] of spans) {
        stretch(left - o.beside);
        taken = Math.max(taken, right);
        from = taken + o.beside;
      }
      stretch(run.length - o.corner);
    });
    if (loose.length > 0) {
      if (stretches.length === 0) continue;
      const pieces = loose.map((i) => items[i]);
      const groups = share(pieces, stretches, free);
      if (!groups.every((group, q) => fits(group, pieces, stretches[q], free))) continue;
      groups.forEach((group, q) => {
        const at = spread(group, pieces, stretches[q], free);
        group.forEach((n, m) => {
          const [i, item, on] = [loose[n], pieces[n], stretches[q]];
          placements[i] = hungAt(i, item, runs[on.of], on.from + at[m], Math.max(o.centre, item.h / 2 + o.minBottom));
        });
      });
    }
    for (const room of rooms) room.h = h;
    if (o.inGroups) for (const p of placements) p.close = true;
    runs.forEach((run) => {
      const here = placements.filter((p) => p.room === run.room && p.run === run.name);
      run.count = here.length;
      const rows = here.some((p, n) => here.slice(0, n).some((q) => Math.abs(p.s - q.s) < (p.w + q.w) / 2 + o.between - HAIR));
      if (rows) for (const p of here) p.rows = true;
    });
    // The work on the line of sight through the passage, where one hangs in the middle of that wall.
    const seen = axis < 0 ? undefined : placements.find((p) => p.room === runs[axis].room && p.run === runs[axis].name && Math.abs(p.s - (runs[axis].axis ?? runs[axis].length / 2)) < 0.05);
    if (cost < least) {
      best = { rooms, passage, runs, placements, focal: seen ? seen.index : null, ...glassOf(rooms, o, h), hand: handOf(o) };
      least = cost;
    }
    if (!small || atLeast > 0) return best;
  }
  return best;
}

/** Keeps a point inside one room, clear of its walls. */
export function inRoom(x: number, z: number, room: RoomBounds, options: HangingOptions = {}): Point {
  const o = { ...HANGING, ...options };
  const cx = room.cx ?? 0;
  const cz = room.cz ?? 0;
  return {
    x: clamp(x, cx - room.x / 2 + o.wallClearance, cx + room.x / 2 - o.wallClearance),
    z: clamp(z, cz - room.z / 2 + o.wallClearance, cz + room.z / 2 - o.wallClearance),
  };
}

/**
 * How high a visitor sees, in degrees, on a screen of this shape (D1080): a photographer's lens for a room. A wider one draws out what lies at the sides of the
 * picture and lets the roof fill it, and nobody takes that for a photograph. A tall phone screen sees higher, so the room does not feel like a slot.
 */
export const lensFor = (width: number, height: number): number => (width >= height ? 42 : Math.min(72, 42 + (height / width - 1) * 26));

/**
 * Where a visitor stands to see one work whole. `room` is the room the work hangs in.
 * @param view {{focal: number, safeWidth: number, safeHeight: number, pad?: number}} `focal` is the screen's
 *   pixels for one unit of tangent (half the height over the tangent of half the upright field of view);
 *   the safe size is the part of the screen the label leaves free, in the same pixels.
 */
export function standpoint(p: HungWork, room: RoomBounds, view: StandView, options: HangingOptions = {}): Standpoint {
  const o = { ...HANGING, ...options };
  const pad = view.pad ?? 1.22;
  const foot = view.foot ?? 0;
  const wall = (p.h * (pad - 1)) / 2; // as much of it is seen over the work, and under it
  const whole = Math.max((p.w * pad * view.focal) / view.safeWidth, ((p.h + wall + Math.max(wall, foot)) * view.focal) / view.safeHeight);
  const across = p.nx !== 0 ? room.x : room.z;
  const distance = clamp(whole, 1.15, across - o.wallClearance);
  const stand = inRoom(p.x + p.nx * distance, p.z + p.nz * distance, room, o);
  // The look goes down only as far as what hangs under the work needs, and never so far that the work's upper edge is lost.
  const half = (distance * view.safeHeight) / view.focal / 2;
  const ty = p.y - clamp(p.h / 2 + foot - half, 0, Math.max(0, half - p.h / 2));
  const y = clamp(o.eyeHeight, ty - o.tilt * distance, ty + o.tilt * distance);
  return { x: stand.x, y, z: stand.z, tx: p.x, ty, tz: p.z, distance };
}

/** A piece of glass on the garden, as the room's settings name it: the first room's, and the second room's. */
export type GlassName = "garden" | "cornerWest" | "cornerEast" | "garden2" | "corner2West" | "corner2East";
const GLASS_AT: Record<GlassName, { room: number; side: "west" | "east" | null }> = {
  garden: { room: 0, side: null },
  cornerWest: { room: 0, side: "west" },
  cornerEast: { room: 0, side: "east" },
  garden2: { room: 1, side: null },
  corner2West: { room: 1, side: "west" },
  corner2East: { room: 1, side: "east" },
};
/** A place to stand and a way to look: `yaw` 0 is north, and a quarter turn to the left is west. */
export interface LookOut { x: number; z: number; yaw: number; pitch: number }

/**
 * Where a visitor stands to look out through a piece of glass: a few steps inside the room, facing the middle of the window wall or
 * straight into a corner window. Null where the plan has no such glass.
 */
export function lookingOut(plan: Pick<HangingPlan, "rooms" | "windows" | "corners">, glass: GlassName): LookOut | null {
  const { room, side } = GLASS_AT[glass];
  if (!side) {
    const pane = plan.windows.find((one) => one.room === room);
    return pane ? { x: pane.x - Math.min(5.5, plan.rooms[room].x * 0.7), z: (pane.z0 + pane.z1) / 2, yaw: -Math.PI / 2, pitch: 0 } : null;
  }
  const corner = plan.corners.find((one) => one.room === room && one.side === side);
  // Three quarters of the way round from north to look out of a south corner, a quarter to look out of a north one.
  return corner ? { x: corner.x + corner.sign * 2.5, z: corner.z - corner.end * 2.5, yaw: corner.sign * Math.PI * (corner.end > 0 ? 0.75 : 0.25), pitch: 0 } : null;
}

/**
 * The floor a visitor may stand on, as rectangles that overlap where they meet: each room kept clear of
 * its walls, and a strip down the middle of the passage.
 */
export function walkable(plan: FloorPlan, options: HangingOptions = {}): Rect[] {
  const o = { ...HANGING, ...options };
  const c = o.wallClearance;
  const rects = plan.rooms.map((room): Rect => ({ x0: room.cx - room.x / 2 + c, x1: room.cx + room.x / 2 - c, z0: room.cz - room.z / 2 + c, z1: room.cz + room.z / 2 - c }));
  if (plan.passage) {
    const half = Math.max(0.05, plan.passage.x / 2 - o.passageClearance);
    rects.push({ x0: -half, x1: half, z0: plan.passage.north - c, z1: plan.passage.south + c });
  }
  return rects;
}

/** The nearest point of that floor. */
export function onFloor(x: number, z: number, plan: FloorPlan, options: HangingOptions = {}): Point {
  let best: (Point & { far: number }) | null = null;
  for (const rect of walkable(plan, options)) {
    const px = clamp(x, rect.x0, rect.x1);
    const pz = clamp(z, rect.z0, rect.z1);
    const far = (px - x) ** 2 + (pz - z) ** 2;
    if (!best || far < best.far) best = { x: px, z: pz, far };
  }
  return { x: best!.x, z: best!.z };
}

/** Where a point is: the number of its room, -1 in the passage, or null outside the walls. */
export function regionOf(plan: FloorPlan, x: number, z: number): number | null {
  const p = plan.passage;
  if (p && Math.abs(x) <= p.x / 2 && z < p.south && z > p.north) return -1;
  for (const room of plan.rooms) {
    if (Math.abs(x - room.cx) <= room.x / 2 && Math.abs(z - room.cz) <= room.z / 2) return room.index;
  }
  return null;
}

/**
 * Whether one point can be seen from another, both inside the walls ({x, y, z}). Each room and the passage
 * is a plain box, so the line between the two is clear when it goes through the opening wherever it
 * passes from one box to the next.
 */
export function sees(plan: FloorPlan, from: Vec3, to: Vec3): boolean {
  const p = plan.passage;
  if (!p) return true;
  for (const wall of [p.south, p.north]) {
    if ((from.z - wall) * (to.z - wall) >= 0) continue;
    const t = (wall - from.z) / (to.z - from.z);
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    if (Math.abs(x) > p.x / 2 || y > p.h || y < 0) return false;
  }
  return true;
}

/**
 * The work a ray from the eye lands on, or null. `origin` and `direction` are {x, y, z}. `label`: where each work's label hangs. One is as good as its work to whoever points at it; but where works
 * hang close, a work goes before the label of the next.
 */
export function workAt(plan: HangingPlan, origin: Vec3, direction: Vec3, reach = 0.04, label?: (index: number) => Beside): WorkHit | null {
  let best: WorkHit | null = null, byLabel: WorkHit | null = null;
  for (const p of plan.placements) {
    if (!p) continue;
    const facing = direction.x * p.nx + direction.z * p.nz;
    if (facing >= -1e-6) continue;
    const t = ((p.x - origin.x) * p.nx + (p.z - origin.z) * p.nz) / facing;
    if (t <= 0 || (best && t >= best.t)) continue;
    const beside = label?.(p.index);
    const hit = { x: origin.x + direction.x * t, y: origin.y + direction.y * t, z: origin.z + direction.z * t };
    // Along the wall, left to right: the turned x axis is (cos yaw, 0, -sin yaw).
    const along = (hit.x - p.x) * Math.cos(p.yaw) - (hit.z - p.z) * Math.sin(p.yaw);
    const on = ({ x, y, w, h }: Beside) => Math.abs(along - x) <= w / 2 + reach && Math.abs(hit.y - p.y - y) <= h / 2 + reach;
    const itself = on({ x: 0, y: 0, w: p.w, h: p.h });
    if (!itself && (byLabel || !beside || !on(beside))) continue;
    if (!sees(plan, origin, hit)) continue;
    if (itself) best = { index: p.index, t };
    else byLabel = { index: p.index, t };
  }
  return best ?? byLabel;
}

/** The point of the floor a ray from the eye lands on, where it can be seen, or null. */
export function floorAt(plan: FloorPlan, origin: Vec3, direction: Vec3): FloorHit | null {
  if (direction.y >= -1e-4) return null;
  const t = -origin.y / direction.y;
  const x = origin.x + direction.x * t;
  const z = origin.z + direction.z * t;
  if (regionOf(plan, x, z) === null || !sees(plan, origin, { x, y: 0, z })) return null;
  return { x, z, t };
}

/** Every wall as a line on the floor plan ({x0, z0, x1, z1}), the openings left out. */
export function wallSegments(plan: FloorPlan): Segment[] {
  const walls: Segment[] = [];
  const p = plan.passage;
  for (const room of plan.rooms) {
    for (const wall of wallsOf(room)) {
      const end = { x: wall.ox + wall.dx * wall.length, z: wall.oz + wall.dz * wall.length };
      const opened = p && wall.dz === 0 && (Math.abs(wall.oz - p.south) < 1e-6 || Math.abs(wall.oz - p.north) < 1e-6);
      if (!opened) {
        const [from, to] = builtStretch(plan, room, wall);
        walls.push({ x0: wall.ox + wall.dx * from, z0: wall.oz + wall.dz * from, x1: wall.ox + wall.dx * to, z1: wall.oz + wall.dz * to });
        continue;
      }
      const side = wall.dx * (p.x / 2);
      walls.push({ x0: wall.ox, z0: wall.oz, x1: -side, z1: wall.oz }, { x0: side, z0: wall.oz, x1: end.x, z1: wall.oz });
    }
  }
  if (p) {
    for (const x of [-p.x / 2, p.x / 2]) walls.push({ x0: x, z0: p.south, x1: x, z1: p.north });
  }
  return walls;
}

/** Whether a visitor can walk straight from one point to another without leaving the floor they may stand on. */
export function clearWalk(plan: FloorPlan, a: Point, b: Point, options: HangingOptions = {}): boolean {
  const rects = walkable(plan, options);
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1));
  for (let i = 0; i <= steps; i += 1) {
    const x = a.x + ((b.x - a.x) * i) / steps;
    const z = a.z + ((b.z - a.z) * i) / steps;
    if (!rects.some((r) => x >= r.x0 - 1e-6 && x <= r.x1 + 1e-6 && z >= r.z0 - 1e-6 && z <= r.z1 + 1e-6)) return false;
  }
  return true;
}

/**
 * The points to walk by on the way from `a` to `b`, in order, or none when the straight line is clear.
 * Between the rooms the way leads down the middle of the passage.
 */
export function route(plan: FloorPlan, a: Point, b: Point, options: HangingOptions = {}): Point[] {
  const o = { ...HANGING, ...options };
  const p = plan.passage;
  if (!p || clearWalk(plan, a, b, o)) return [];
  const south = { x: 0, z: p.south + o.wallClearance + o.gate };
  const north = { x: 0, z: p.north - o.wallClearance - o.gate };
  const [near, far] = a.z >= b.z ? [south, north] : [north, south];
  if (clearWalk(plan, a, far, o) && clearWalk(plan, far, b, o)) return [far];
  if (clearWalk(plan, a, near, o) && clearWalk(plan, near, b, o)) return [near];
  return [near, far];
}

/** Half of what a bench takes up of the floor, across it and along it, in metres. */
export const BENCH_HALF = [0.25, 0.8] as const;
/** What a walk has to know of a bench. One in the middle of a room (`inTheWay`) stands along it, and one against a wall is out of a visitor's reach as it is. */
type Stood = Point & { inTheWay: boolean };

/** A visitor never comes to stand in a bench in the middle of a room: they stop half a metre from it, on the side of the work they came to see (`nx`, `nz`: the way its wall faces). */
export function besideBenches(benches: readonly Stood[], x: number, z: number, nx = 0, nz = 0): Point {
  const [reachX, reachZ] = BENCH_HALF.map((half) => half + 0.5);
  for (const bench of benches) {
    if (!bench.inTheWay || Math.abs(x - bench.x) >= reachX || Math.abs(z - bench.z) >= reachZ) continue;
    if (nx !== 0) return { x: bench.x - nx * reachX, z };
    if (nz !== 0) return { x, z: bench.z - nz * reachZ };
    return { x: bench.x + (x < bench.x ? -1 : 1) * reachX, z };
  }
  return { x, z };
}

/** Whether the straight way from `a` to `b` leads over a rectangle of the floor. One along its edge does not. */
function leadsOver(a: Point, b: Point, { x0, x1, z0, z1 }: Rect): boolean {
  let [from, to] = [0, 1];
  for (const [at, way, low, high] of [[a.x, b.x - a.x, x0, x1], [a.z, b.z - a.z, z0, z1]]) {
    if (Math.abs(way) < 1e-9) {
      if (at <= low || at >= high) return false;
    } else {
      from = Math.max(from, Math.min((low - at) / way, (high - at) / way));
      to = Math.min(to, Math.max((low - at) / way, (high - at) / way));
    }
  }
  return to - from > 1e-6;
}

/** How much berth a walk gives a bench on every side. Its corners are rounded (`roundedPath`), and there it comes nearer. */
export const BENCH_BERTH = 0.45;
/**
 * The points of a walk, and between them those that lead it round the benches in its way: by the corners that make the shortest way. A leg that is clear stays as it is, and so
 * does one that has no way round.
 */
export function aroundBenches(plan: FloorPlan, points: readonly Point[], benches: readonly Stood[], options: HangingOptions = {}): Point[] {
  const [halfX, halfZ] = BENCH_HALF;
  return points.flatMap((b, i) => {
    if (i === 0) return [b];
    const a = points[i - 1];
    const rects = benches.flatMap(({ x, z, inTheWay }): Rect[] => {
      // Whoever stands nearer to it already, or wants to, goes by it as near as that.
      const off = (p: Point) => Math.max(Math.abs(p.x - x) - halfX, Math.abs(p.z - z) - halfZ);
      const berth = Math.min(BENCH_BERTH, off(a), off(b));
      return inTheWay && berth > 0 ? [{ x0: x - halfX - berth, x1: x + halfX + berth, z0: z - halfZ - berth, z1: z + halfZ + berth }] : [];
    });
    const clear = (p: Point, q: Point) => !rects.some((rect) => leadsOver(p, q, rect));
    if (clear(a, b)) return [b];
    const stops: Point[] = [a, ...rects.flatMap(({ x0, x1, z0, z1 }) => [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }]), b];
    // The shortest way to each stop: every round finds those that are one leg further.
    const ways = stops.map((_, k) => ({ length: k === 0 ? 0 : Infinity, by: [] as Point[] }));
    for (let round = 1; round < stops.length; round += 1) {
      stops.forEach((p, k) => stops.forEach((q, m) => {
        const length = ways[k].length + Math.hypot(q.x - p.x, q.z - p.z);
        if (length < ways[m].length - 1e-9 && clear(p, q) && clearWalk(plan, p, q, options)) ways[m] = { length, by: [...ways[k].by, q] };
      }));
    }
    const { by } = ways[ways.length - 1];
    return by.length > 0 ? by : [b];
  });
}

/**
 * A walk through the given points with its corners rounded. Returns its length and `at(distance)`: the
 * place that far along it and the way the walk heads there (a turn about the upright axis, 0 is north),
 * which runs on smoothly from the start instead of jumping by a full turn.
 */
export function roundedPath(points: readonly Point[], radius = 0.9): RoundedPath {
  const line: Point[] = [];
  const add = (x: number, z: number) => {
    const last = line[line.length - 1];
    if (!last || Math.hypot(x - last.x, z - last.z) > 1e-6) line.push({ x, z });
  };
  add(points[0].x, points[0].z);
  for (let i = 1; i < points.length - 1; i += 1) {
    const before = points[i - 1];
    const corner = points[i];
    const after = points[i + 1];
    const inLength = Math.hypot(corner.x - before.x, corner.z - before.z);
    const outLength = Math.hypot(after.x - corner.x, after.z - corner.z);
    const r = Math.min(radius, inLength / 2, outLength / 2);
    if (r < 1e-6) {
      add(corner.x, corner.z);
      continue;
    }
    const enter = { x: corner.x + ((before.x - corner.x) / inLength) * r, z: corner.z + ((before.z - corner.z) / inLength) * r };
    const leave = { x: corner.x + ((after.x - corner.x) / outLength) * r, z: corner.z + ((after.z - corner.z) / outLength) * r };
    for (let step = 0; step <= 12; step += 1) {
      const t = step / 12;
      const u = 1 - t;
      add(u * u * enter.x + 2 * t * u * corner.x + t * t * leave.x, u * u * enter.z + 2 * t * u * corner.z + t * t * leave.z);
    }
  }
  add(points[points.length - 1].x, points[points.length - 1].z);

  const along = [0];
  const legYaw: number[] = [];
  for (let i = 1; i < line.length; i += 1) {
    const dx = line[i].x - line[i - 1].x;
    const dz = line[i].z - line[i - 1].z;
    along.push(along[i - 1] + Math.hypot(dx, dz));
    const yaw = Math.atan2(-dx, -dz);
    legYaw.push(i === 1 ? yaw : legYaw[i - 2] + shortTurn(yaw - legYaw[i - 2]));
  }
  // The heading at each point is half way between the stretch before it and the one after.
  const yawAt = line.map((_, i) => (legYaw.length === 0 ? 0 : (legYaw[Math.max(0, i - 1)] + legYaw[Math.min(legYaw.length - 1, i)]) / 2));
  const length = along[along.length - 1];

  function at(distance: number): Heading {
    if (line.length === 1) return { x: line[0].x, z: line[0].z, yaw: 0 };
    const d = clamp(distance, 0, length);
    let i = 1;
    while (i < along.length - 1 && along[i] < d) i += 1;
    const span = along[i] - along[i - 1];
    const f = span > 0 ? (d - along[i - 1]) / span : 0;
    return {
      x: line[i - 1].x + (line[i].x - line[i - 1].x) * f,
      z: line[i - 1].z + (line[i].z - line[i - 1].z) * f,
      yaw: yawAt[i - 1] + (yawAt[i] - yawAt[i - 1]) * f,
    };
  }

  return { length, at, points: line };
}

/** How far a bench of the photoreal look keeps from every work, and how far its middle is beside the way through a passage. */
export const BENCH_CLEAR = 1.5;
export const BENCH_ASIDE = 1.1;
/** A room smaller than any that works hang in one by one (`SMALL_ROOM`) has no bench: kept off one in its middle, a visitor would stand too near a large work to see it whole. */
const seatable = (room: PlanRoom) => room.x >= HANGING.minWidth;
/** By this screen it is told where people stand before a work: a bench is the same for every visitor. */
const USUAL_VIEW: StandView = { focal: 1172, safeWidth: 1440, safeHeight: 800 };
/**
 * Where the benches of the photoreal look stand: in the middle of a room and along it, as in a museum, and two in a long one. Where a passage leads on, one stands in each room beside the way
 * through, on the side where it is less in the way of whoever looks at a work. A room too small for one has none, and none stands within `BENCH_CLEAR` of a work: whoever looks
 * at that one would have it before their feet, and whoever sits on it the work at their shoulder.
 */
export function benchesOf(plan: Pick<HangingPlan, "rooms" | "passage" | "placements">): RoomBench[] {
  const [deep, long] = BENCH_HALF;
  // From a bench at `x`, `z` to a place on the floor, or to all of a stretch of it.
  const off = (x: number, z: number, p: Point, wide = 0, far = 0) => Math.hypot(Math.max(0, Math.abs(p.x - x) - deep - wide), Math.max(0, Math.abs(p.z - z) - long - far));
  return plan.rooms.filter(seatable).flatMap((room) => {
    const works = plan.placements.filter((work) => work.room === room.index);
    const fits = ({ x, z }: Point) => room.x / 2 - Math.abs(x - room.cx) - deep >= BENCH_CLEAR && room.z / 2 - Math.abs(z - room.cz) - long >= BENCH_CLEAR
      && works.every((work) => off(x, z, work, (Math.abs(work.nz) * work.w) / 2, (Math.abs(work.nx) * work.w) / 2) >= BENCH_CLEAR);
    let places: Point[] = (room.z > 13 ? [-room.z / 5, room.z / 5] : [0]).map((z) => ({ x: room.cx, z: room.cz + z }));
    if (plan.passage) {
      const stands = works.map((work) => standpoint(work, room, USUAL_VIEW));
      const free = ({ x, z }: Point) => Math.min(9, ...stands.map((stand) => off(x, z, stand)));
      // By itself to the right in the first room and to the left in the next, so that they do not stand in a row.
      const [one, other] = (room.index % 2 === 0 ? [1, -1] : [-1, 1]).map((side) => ({ x: room.cx + side * BENCH_ASIDE, z: room.cz }));
      places = [fits(other) && (!fits(one) || free(other) > free(one) + 0.05) ? other : one];
    }
    return places.filter(fits).map(({ x, z }) => ({ x, z, turned: false, inTheWay: true }));
  });
}

/** Where the plain wooden benches of the ordinary look stand: down the middle of a single room, or with a passage against the wall on either side of it, clear of the walk from room to room. */
export function planksOf({ rooms: [first], passage }: Pick<HangingPlan, "rooms" | "passage">): RoomBench[] {
  if (passage) {
    const aside = (first.x + passage.x) / 4;
    return [[passage.south, 1], [passage.north, -1]].flatMap(([z, out]) => [-aside, aside].map((x) => ({ x, z: z + out * 0.36, turned: true, inTheWay: false })));
  }
  if (!seatable(first)) return [];
  return (first.z > 13 ? [-first.z / 5, first.z / 5] : [0]).map((z) => ({ x: first.cx, z: first.cz + z, turned: false, inTheWay: true }));
}
