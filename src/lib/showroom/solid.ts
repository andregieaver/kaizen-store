// The room as solid things (D1080): every wall, frame, lamp and bench as flat sheets in metres, worked out from the hanging plan alone.
// The photoreal look is made from this one list twice: the tracer (`services/light`) works out how light falls on each sheet, and the
// browser draws the same sheets with that light on them (`photo.ts`). Pure arithmetic: no three.js and no page, so the server can make
// the same room the visitor's browser does.
//
// A sheet is a flat four-sided piece: a corner (`o`) and its two edges (`u` and `v`), seen from the side `u × v` points to. A place on it
// is told as (s, t), each from 0 to 1 along those edges.

import { BENCH_HALF, benchesOf, builtStretch, freeOnRail, matWidth, onRail, wallsOf } from "./hanging";
import type { FrameKey, HangingPlan, HungWork, PlanRoom, Wall } from "./hanging";
import { FRAME_SINK, frameFor, HEAD_BACK, HEAD_RADIUS, openingIn, openingShare, panesAlong, PASSAGES, PLAQUE, plaquePlace, PROUD, RAIL_HIGH, RAIL_OFFSET, RAIL_WIDE, REVEAL, ROOFS, WELL_DEEP } from "./options";
import type { BenchKey, CeilingKey, HungFrame, Pair, PassageKey, PlaqueKey, RoofKey, RoomBench, Triple } from "./options";
import { besideBoxes, boxesOf, breakSheets, clearOf, isClear } from "./breaks";
import type { Boxed } from "./breaks";
import { allGlass, glassOf, glassSheets } from "./glass-pieces";
import type { BlindsAsked } from "./glass-pieces";
import { leafOf } from "./arrival";
import { LEAF } from "./leaf";
import { cross, dot, long, times } from "./triples";

export { leafOf } from "./arrival";
export { LEAF } from "./leaf";
export type { Leaf } from "./leaf";

/** What a sheet is made of. The order is the number the shader and the stored room know each by: add at the end, never between. */
export const STUFFS = [
  "wall", // painted plaster
  "ceiling", // the ceiling's plaster, the wells of the roof's glass and the ledge under it
  "floor",
  "gap", // the dark under a service door
  "lacquer", // the passage's black panels
  "slat", // or its oak slats
  "felt", // and the black cloth behind them
  "metal", // rails, lamps and glazing bars: black anodised aluminium
  "rubber", // the gasket between a pane and its bar
  "steel", // the black profiles at a lined passage's edges, and what a bench stands on (BRIGHT)
  "seat", // the cushion of a bench
  "frame", // a work's frame
  "mount", // the card round a work
  "work", // the work itself
  "side", // a canvas's sides
  "back", // what a visitor never sees: the back of a work
  "strip", // a lit LED strip
  "lens", // a spot's lit lens
  "pane", // the glass in the roof
  "card", // the plaque beside a work
  "plate", // white plastic: sockets, a switch, the smoke detector and what else a real room has
  "slot", // and what is black in them
  "window", // the glass on the garden
  "joint", // the edge of the glass, where two panes of a corner window meet
  "blind", // the cloth of the blinds
] as const;
export type Stuff = (typeof STUFFS)[number];

/** What is not there of a sheet: a doorway or the opening for the roof's glass, as (s, t) from and to; or all but a disc (`hole`: what is missing of its middle, as a share of its radius). */
export type Cut = { kind: "hole"; from: Pair; to: Pair } | { kind: "disc"; hole: number };

export interface Sheet {
  stuff: Stuff;
  o: Triple;
  u: Triple;
  v: Triple;
  /** Where the sheet's own pattern starts and how far it runs along each edge: metres for paint, wood and stone, shares of the picture for a work. */
  at: [number, number, number, number];
  /** The work it belongs to, by its place in the plan; -1 for none. */
  work: number;
  cut?: Cut;
  /** How many samples of light a metre of it is given; 0 for a sheet that is lit from within, or that nobody sees. */
  fine: number;
  /** The stretches along each edge that are given more: round the works that hang there. */
  near?: { s: Pair[]; t: Pair[]; fine: number };
  /** The tracer leaves it out: it gives light, or lets it through. */
  seenOnly?: true;
}

/**
 * A spot over a work: where its light leaves it, where it points, and the way across its beam. `wide`: how far to the side and up from there
 * its light has fallen to half, as the tangents of those angles (`beam`). `power`: what it gives where it points, such that the middle of any
 * work gets as much light as that of any other: 1, but for what sets each lamp a little apart from the next. `cut`: where a flap before the lens
 * ends its light to one side, as one over so many widths of the beam, and to which by its sign; 0 without one. `warm`: how much warmer than the
 * others it is. `work`: -1 for one that lights a bare stretch of wall, or that is switched off. The tracer knows nothing of those two: hardly any of the light that is thrown about the room is theirs to change.
 */
export interface SpotLamp { at: Triple; aim: Triple; side: Triple; wide: Pair; power: number; work: number; cut: number; warm: number }
/** A strip of light: its middle, how far it runs (a half of it, as a vector), how wide it is, the way it shines and how widely (the whole angle, in radians), and how strong it is beside the others of its kind. */
export interface StripLamp { at: Triple; half: Triple; wide: number; way: Triple; spread: number; power: number; group: "strips" | "halo" }
/**
 * A work as something in the way of its lamp's light, in its own measure (to its right, up, out from the wall; `at` is its middle on the wall
 * and `x` its right): half its size with the frame, where it starts and ends out from the wall, half the opening in its frame and how far out the
 * card or the picture in there lies (null: it has no frame), the middle of its plaque and half that card's size, and half the size of the picture itself.
 * `free`: how much of the wall is bare between it and the nearest other work there, beside it or over it. `moved`: how much further out all of it is drawn, its
 * picture with its frame, than it was reckoned (`asDrawn()`).
 */
export interface HungBox { at: Triple; x: Triple; half: Pair; deep: Pair; open: { half: Pair; sunk: number } | null; card: Pair; cut: Pair; sheet: Pair; /** Its frame was cut for it (`framing.ts`). */ own?: true; free?: number; moved?: number }
/** The work as the solid room needs it: the size of its picture on the wall, and its frame. Without one it hangs in the room's, or in none (`bare`). */
export interface SolidWork { width: number; height: number; bare?: boolean; frame?: HungFrame }
export interface SolidChoices extends BlindsAsked {
  frames: FrameKey; passage: PassageKey; plaques: PlaqueKey; ceiling?: CeilingKey; roof?: RoofKey; bench?: BenchKey;
  /** Whether pipes are boxed in and a beam comes down in it, where there is a place for them (`breaks.ts`): as in every room of this look, unless it is told. */
  broken?: boolean;
}
export interface Solid {
  sheets: Sheet[];
  /** Sheets a little outside the room that only the tracer has: they keep daylight from coming in where two walls meet. */
  shut: Sheet[];
  spots: SpotLamp[];
  strips: StripLamp[];
  /** Each work by its place in the plan. */
  works: HungBox[];
  /** Where something lies flat against a wall, the floor or the ceiling: no light is worked out for what it covers, so its dark never shows round its edge. */
  touches: Pick<Sheet, "o" | "u" | "v">[];
}

/** How far a work hangs off its wall: the strip behind it lights the wall through this gap. */
export const STAND_OFF = 0.02;
/** The lamps' rail ends so far before a beam. */
const RAIL_ENDS = 0.03;
/** The ledge under the ceiling the LED strips lie on: its upper side this far under the ceiling, so thick and so deep. */
export const LEDGE = { under: 0.2, thick: 0.03, deep: 0.11 };
/** The skirting at the foot of every wall: a board so high and so thick, painted with the wall. It is thinner than the frame of a service door stands out, and ends against that. */
export const SKIRT = { high: 0.07, thick: 0.012 };
/**
 * The passage's black lacquer ends so high over the floor and so far under the ceiling, before a dark recess so deep. Behind its edge there lies a strip so wide, and of such a strength that
 * the way between two rooms is a third as bright as their walls with a seventh of what those on the ledges start out at in the evening. It starts out dark (photoLook).
 */
export const LIT = { high: 0.07, deep: 0.04, wide: 0.012, power: 6 };
/**
 * A mount is card this thick, cut on the slant round its window. The work lies free in there: so far from the cut, and so far off the card
 * at the back, which goes on under it for `under`. So nothing of a sheet is covered, and its edge throws a shadow of its own.
 */
export const MOUNT = { card: 0.0024, clear: 0.005, lifted: 0.001, under: 0.0025 };
/** Where the pattern of that card at the back starts, to tell it from the mount before it. */
export const BACKING = 10;
/** A work's plaque is a card this thick, and at most this high. */
export const CARD = { thick: 0.003, high: PLAQUE.high };
/** The passage's oak slats: so wide, so far apart and standing so far off the cloth behind them. Over the floor a fitter leaves them so much room: a finger's breadth, for the mop. */
export const SLAT = { wide: 0.034, gap: 0.014, deep: 0.013, clear: 0.016 };
/**
 * Where a slatted lining ends, at each mouth of the passage, stands a jamb of solid oak: two boards from the floor up and one across them, as deep as the wall and so broad at their front edge. They stand so far
 * before the slats and so far before the wall, as they must for the skirting to end against them. The wall goes on behind that edge for `over`, but its plaster ends in a groove so wide beside it (`beaded` in
 * glsl/wood.ts): wood moves, and plaster that touched it would crack. The upright ones start so far over the floor, and end so far under the one across: that joint is tight on the right and stands a millimetre
 * open on the left. The ceiling between the two mouths is plaster, and lies so far over their undersides. All are cut from the scan where its grain runs straight, `from` so far across it.
 */
export const JAMB = { out: 0.002, wide: 0.028, proud: 0.015, over: 0.014, groove: 0.004, foot: 0.002, open: [0.0013, 0.0004] as Pair, lid: 0.012, from: 0.885 };
/**
 * That ceiling ends so `wide` before the slats, and in the slot this leaves they run on up out of sight: to `top`, under a lid at `high`, both told from the passage's own height. In there, `up` over it, lies an LED
 * strip as broad as `lamp`. It is never seen, for it lies `back` behind the ceiling's edge, and the same edge keeps its light off the floor: with half as much there was a bright line along the slats' foot. A lens
 * makes a narrow beam of it (`spread`), leaned a little towards the wood (`lean`), down which it runs and dies away long before the foot. Its rail is `lip` behind the edge, and it stops `short` of the
 * jambs. Rail, lid and ends are painted as the ceiling is: whoever looks along the slats sees into the slot, and black it was a hole in the ceiling. How many times `HALO_WATTS` it gives (trace.py): `power`. For its light is on the sheet of the lamps behind the frames, which do not reach in there: on that of the ledges' strips nobody could tell it from
 * theirs, and by day those are on and it is all but off (`within`).
 */
export const SLOT = { wide: 0.06, high: 0.15, top: 0.144, lip: 0.016, up: 0.132, back: 0.007, lamp: 0.01, lean: 0.14, spread: 0.87, short: 0.03, power: 10 };
/**
 * The leather bench of this look: a cushion of black leather, stitched and buttoned into squares, in a flat edge of steel, on four round legs just within its corners. Half of what it measures across and along,
 * how high it is, how thick its cushion and how many squares that has each way; how high the steel edge is, how thick, and how far in from the cushion's side; where the
 * legs stand, and half as thick as one is. The bench one looks at is drawn round (`bench.ts`). What stands for it here, for the light, for mirrors and for its shadow, are flat pieces a little inside that:
 * `within` its sides, and `sunk` under the crowns of its squares, about where their seams lie.
 */
export const BENCH = { half: BENCH_HALF, high: 0.4, thick: 0.2, squares: [4, 13] as Pair, edge: 0.018, bar: 0.008, inset: 0.012, legs: [0.205, 0.735] as Pair, leg: 0.0175, within: 0.004, sunk: 0.017 };
/**
 * The oak one: two thick boards side by side on two upright slabs of it, each glued from two staves. Half of what it measures, how high it is, how thick all its wood, how much air there is
 * between the two boards, how far from the middle the slabs stand, how far they lie in under the boards' long edges, and how far all edges are rounded.
 */
export const OAK_BENCH = { half: [0.205, 0.8] as Pair, high: 0.45, thick: 0.052, air: 0.009, stand: 0.6, under: 0.012, round: 0.006 };
/** Where the pattern of a bench's own steel starts, to tell it from the black profiles in a passage. */
export const BRIGHT = -10;
/**
 * Its handle, of round steel: half so thick, its bar so far before the leaf and so long from the middle of its neck to that of its return, both ends bent so far round, and the return ending so far
 * before the leaf, as they must where people walk by with sleeves and bags. It stands on a round plate half so wide and so thick; a second one, so much lower, holds the lock.
 */
export const HANDLE = { round: 0.01, off: 0.05, long: 0.122, bend: 0.018, ends: 0.012, plate: 0.026, thick: 0.008, lock: 0.072 };
/** Its two hinges, each a pin in three rounds of steel: half so thick and half so high, its middle so far out from the leaf's edge and so far before the frame, and so high over the floor or under the leaf's top. */
export const PIN = { round: 0.0085, half: 0.055, out: 0.0075, before: 0.004, from: 0.24 };
/** A smoke detector: its foot and the drum on that, each so wide, from so far under the ceiling to so far. */
const SMOKE: Triple[] = [[0.054, 0, 0.012], [0.045, 0.012, 0.038]];
/** Where in the veneer each slat is cut from: so much further along it than the one before, and as much of that across it as `across`; on the right from elsewhere, and so are the boards over the two mouths. */
export const SAWN = { each: 0.377, right: 0.61, over: 0.29, across: 0.83 };
/** How far inside a wall's face something behind it ends. */
const INSIDE = 0.005;
/** How many samples of light a metre of each thing is given. */
const FINE = { wall: 52, near: 210, ceiling: 52, well: 46, floor: 84, ledge: 40, lining: 60, frame: 110, work: 60, small: 40, seat: 90, slat: 60, card: 60, shade: 160 };
/**
 * The sign over the service door, built as most of them are: a thin pane that is lit from its upper edge, under a white box with the lamp and its battery in it. Half the pane's size, how thick it is and
 * how far it hangs off the wall; how high and deep the box is and how far it goes beyond the pane on either side; and how far over the door's frame the pane ends.
 */
export const SIGN = { half: [0.15, 0.075] as Pair, thick: 0.008, off: 0.016, box: { high: 0.06, deep: 0.044, out: 0.004 }, over: 0.06 };
/** So high over the floor the door ends with all that hangs over it: there its sign's box does. */
export const DOOR_TOP = LEAF.high + LEAF.frame + SIGN.over + 2 * SIGN.half[1] + SIGN.box.high;
/** The small box that keeps an eye on how warm and how damp the air is: half its size, how deep it is, and how high its middle hangs. */
export const CLIMATE = { half: [0.055, 0.043] as Pair, deep: 0.026, high: 1.5 };
/** Which kind of plate each is (`fittings`), as the shader knows them by. */
export const PLATES = { socket: 1, switch: 2, climate: 3, wayOut: 4 } as const;
/** How far round a work its wall is given more light samples: as far as the strip behind it glows. */
const NEAR = 0.15;
/** Which kind of plate a door's handle is, beside the sockets (1), the switch (2), the climate box (3) and the sign over the door (4), and its hinges after it: each has its pattern ten metres further on. */
export const LEVER = 5;
/** And of the lamps' parts, beside plain metal: the underside of the track (across it, then along it), and each lamp's head, so many numbers for every lamp. */
export const TRACK = 10;
export const HEADS = { from: 20, each: 20 };
/** From the middle of a lamp's head to its open front, its back and its lens; and from there to where its light is reckoned to start. */
export const HEAD = { front: 0.066, back: -HEAD_BACK, lens: 0.036, bore: 0.0295, light: 0.07 };
/** Half the breadth of the pool of light a spot makes at its work with a narrow lens, with a wide one and with one for floods, where it has fallen to a half, in metres. */
const POOLS: Triple = [0.42, 0.68, 1];
/**
 * What sets a lamp plainly apart from those beside it, for whoever looks but once. A gallery's lamps were bought in several years and moved for every
 * show: one is as it came out of its box, one has a lens for floods, and is weaker for it, one was knocked and points beside its work, one has a flap
 * before one side of its light, and one is older, narrow and warm. Of any five in a row each is of another sort.
 */
const SORTS = ["plain", "flood", "knocked", "flap", "old"] as const;
/** Two heads on different rails hang at least so far apart: in a corner they would cross like an X. */
const HEADS_APART = 0.42;
/** Nearer than this two heads can turn into each other. */
const HEADS_TOUCH = 0.15;
/** A work this long or high has two lamps. */
const LARGE = 1.1;
/** So has one with so much bare wall on all its sides, in metres: a lamp by itself would throw all of its shadow to one side. */
const ALONE = 1.5;
/**
 * A wall that is bare over a stretch so long, so far from any work, has a lamp of its own, and a longer one has one for every so many metres. It has the widest lens there is, `wide` as a `SpotLamp` has it, and
 * where it points, a little under the height of the eyes, it gives so much of what a work gets: nobody leaves a wall of a gallery in the dark, nor lights it like a work.
 */
export const WASHED = { least: 1.5, clear: 0.7, each: 5, wide: 0.69, much: 0.08 };
/** So many lamps the tracer takes for a showroom, dark ones as well (`services/light/app.py`). Where works hang far apart in long rooms the last bare stretches of wall go without one. */
export const SPOTS_MOST = 110;
/** So many of them are never lit: in the first room, and in the second. */
const SPARES = [2, 1];
/** How fast a spot's beam falls off, and what it spills all round, as a share of what it sends where it points. */
export const FALLS = 1.45;
export const SPILL = 0.006;
/**
 * What a spot sends some way, as a share of what it sends where it points. `u` and `v`: how far to the side and up that is, each in widths of
 * its beam; `z`: the cosine of the whole angle. As lamps of this kind are measured: a half at the beam's edge, a tenth twice as far out and a
 * fortieth three times, so the pools of light on a wall run into each other. The shader and the tracer reckon the same (`BEAM` in
 * `photo-shaders.ts`, `spot` in `trace.py`).
 */
export const beam = (u: number, v: number, z: number): number => (z <= 0 ? 0 : 1 / (1 + (u * u + v * v) ** FALLS) + SPILL * z ** 4);
/** What sets one lamp apart from the next, from -1 to 1: always the same for the same lamp. */
const lot = (i: number, k: number): number => {
  const v = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453;
  return 2 * (v - Math.floor(v)) - 1;
};

export const add = (a: Triple, b: Triple): Triple => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export { cross, dot, long, times };
export const unit = (a: Triple): Triple => times(a, 1 / (long(a) || 1));

/** Three axes at right angles and where they start: a work's own, a bench's, or the room's. */
interface Place { o: Triple; x: Triple; y: Triple; z: Triple }
const ROOM: Place = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
const placeIn = (p: Place, x: number, y: number, z: number): Triple => add(add(p.o, times(p.x, x)), add(times(p.y, y), times(p.z, z)));

type Side = "x-" | "x+" | "y-" | "y+" | "z-" | "z+";
const ALL: Side[] = ["x-", "x+", "y-", "y+", "z-", "z+"];

/** How a bench really stands, its first way across it and its third along it: nobody sets one down quite straight, or quite in the middle. In the middle of a room it is out by some two degrees, against a wall by less than one. */
export function benchPlace(bench: RoomBench, i: number): Place {
  const own = lot(60 + i, 1);
  const turn = bench.inTheWay ? (own < 0 ? -1 : 1) * (0.026 + 0.012 * Math.abs(own)) : 0.012 * own;
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const [x, z]: [Triple, Triple] = bench.turned ? [[0, 0, 1], [-1, 0, 0]] : [[1, 0, 0], [0, 0, 1]];
  return { o: [bench.x + 0.02 * lot(60 + i, 2), 0, bench.z + 0.02 * lot(60 + i, 3)], x: add(times(x, c), times(z, -s)), y: [0, 1, 0], z: add(times(z, c), times(x, s)) };
}

/** What breaks the plain box of its first room: the beam, and the pipes that are boxed in. They come after the works, the glass and the service door, which have their places first. */
export function breaksOf(plan: HangingPlan, choices: Pick<SolidChoices, "plaques" | "ceiling" | "broken">): Boxed[] {
  if (choices.broken === false || plan.building === false) return [];
  const leaf = leafOf(plan, choices.plaques);
  return boxesOf(plan, { plaques: choices.plaques, mirrored: choices.ceiling === "mirror", door: leaf && { wall: leaf.wall, at: leaf.at, half: LEAF.wide / 2 + LEAF.frame, high: LEAF.high + LEAF.frame } });
}

/** The opening in a room's ceiling: half its size each way, and how many panes lie in it from end to end. */
export const roofOf = (room: PlanRoom, roof: RoofKey = "large") => ({ half: openingIn(room), panes: panesAlong(room.z, roof) });

/** The whole room, as its plan has it. */
export function solidRoom(plan: HangingPlan, works: readonly SolidWork[], choices: SolidChoices): Solid {
  const sheets: Sheet[] = [];
  const shut: Sheet[] = [];
  const spots: SpotLamp[] = [];
  // The second lamps of large works come after all the first ones, so that a work and its first lamp have the same number.
  const seconds: (() => void)[] = [];
  const onRails: Record<string, number[]> = {};
  /** Where on the rails a head hangs already, and which way the wall behind it faces. */
  const heads: { room: number; at: Triple; way: Triple }[] = [];
  // What sets the lamps of this showroom apart from those of any other.
  const hand = Math.round(plan.rooms.reduce((sum, { x, z, h }) => sum + 131 * x + 173 * z + 97 * h, plan.placements.length)) % 997;
  const strips: StripLamp[] = [];
  const touches: Solid["touches"] = [];
  const hungBoxes: HungBox[] = [];
  const sheet = (stuff: Stuff, o: Triple, u: Triple, v: Triple, fine: number, more: Partial<Sheet> = {}) => {
    const made: Sheet = { stuff, o, u, v, at: [0, 0, long(u), long(v)], work: -1, fine, ...more };
    sheets.push(made);
    return made;
  };
  // A box's sides in a place of its own. `along` is the axis its grain runs by: a side's pattern starts at its own corner.
  const box = (p: Place, stuff: Stuff, x: Pair, y: Pair, z: Pair, fine: number, sides: readonly Side[] = ALL, more: Partial<Sheet> = {}) => {
    const [dx, dy, dz] = [times(p.x, x[1] - x[0]), times(p.y, y[1] - y[0]), times(p.z, z[1] - z[0])];
    const from: Record<Side, [Triple, Triple, Triple]> = {
      "z+": [placeIn(p, x[0], y[0], z[1]), dx, dy],
      "z-": [placeIn(p, x[1], y[0], z[0]), times(dx, -1), dy],
      "x+": [placeIn(p, x[1], y[0], z[1]), times(dz, -1), dy],
      "x-": [placeIn(p, x[0], y[0], z[0]), dz, dy],
      "y+": [placeIn(p, x[0], y[1], z[1]), dx, times(dz, -1)],
      "y-": [placeIn(p, x[0], y[0], z[0]), dx, dz],
    };
    for (const side of sides) sheet(stuff, ...from[side], fine, more);
  };

  const { rooms, passage } = plan;
  const lining = PASSAGES[choices.passage].rooms > 1 ? choices.passage : null;
  const boxes = breaksOf(plan, choices);
  for (const room of rooms) {
    buildRoom(room);
    buildCeiling(room);
    buildRails(room);
    if (plan.building !== false) fittings(room);
  }
  if (passage) buildPassage();
  if (choices.bench === "leather") benchesOf(plan).forEach(buildBench);
  if (choices.bench === "oak") benchesOf(plan).forEach(buildOakBench);
  const broken = breakSheets(boxes, SKIRT);
  for (const { stuff, o, u, v, fine, ...more } of broken.sheets) sheet(stuff, o, u, v, fine, more);
  touches.push(...broken.touches);
  plan.placements.forEach(hang);
  for (const second of seconds) second();
  rooms.forEach(washers);
  rooms.forEach(spares);
  const glass = glassSheets(glassOf(plan, choices));
  for (const one of glass.sheets) sheet(one.stuff, one.o, one.u, one.v, one.fine, one);
  touches.push(...glass.touches);
  return { sheets, shut, spots, strips, works: hungBoxes, touches };

  function buildRoom(room: PlanRoom) {
    const leaf = room.index === 0 ? leafOf(plan, choices.plaques) : null;
    const walls = wallsOf(room);
    for (const [k, wall] of walls.entries()) {
      if (allGlass(plan, room, wall.name)) continue;
      const opened = passage !== null && wall.dz === 0 && (Math.abs(wall.oz - passage.south) < 1e-6 || Math.abs(wall.oz - passage.north) < 1e-6);
      const [from, to] = builtStretch(plan, room, wall);
      const n: Triple = [wall.nx, 0, wall.nz];
      const d: Triple = [wall.dx, 0, wall.dz];
      const span = to - from;
      const oaken = opened && lining === "slats", behind_ = oaken ? JAMB.wide - JAMB.out - JAMB.over : -PROUD, half = passage ? passage.x / 2 + behind_ : 0;
      // The way through to the other room, or the hole a service door hangs in: no wall has both.
      const through = opened ? { at: wall.length / 2, half, high: passage!.h + behind_ } : leaf?.wall.name === wall.name ? { at: leaf.at, half: LEAF.wide / 2 + LEAF.hides, high: LEAF.high + LEAF.hides } : null;
      // The wall up to the ledge that hides the LED strips, and what is left of it over the ledge.
      const bands: Pair[] = [[SKIRT.high, room.h - LEDGE.under - LEDGE.thick], [room.h - LEDGE.under, room.h]];
      bands.forEach(([y0, y1], i) => {
        const high = y1 - y0;
        sheet("wall", [wall.ox + wall.dx * from, y0, wall.oz + wall.dz * from], times(d, span), [0, high, 0], FINE.wall, {
          at: [from, y0, span, high],
          near: i === 0 ? nearWorks(room, wall, from, span, high) : undefined,
          ...(through && i === 0 ? { cut: { kind: "hole", from: [(through.at - through.half - from) / span, 0], to: [(through.at + through.half - from) / span, (through.high - y0) / high] } } : {}),
        });
      });
      // The skirting at its foot: its face, and its upper side back to the wall. It ends against the frame of the service door, against the post of a window, and at the way through to the other
      // room, where one sees how thick it is. In a corner the faces of two of them meet, and the upper side of one runs through; and so where it meets the one round the pipes' box.
      const meets = (next: Wall, end: 0 | 1) => !allGlass(plan, room, next.name) && builtStretch(plan, room, next)[end] === end * next.length;
      const cornered: Pair = [from === 0 && meets(walls[(k + 3) % 4], 1) ? SKIRT.thick : 0, to === wall.length && meets(walls[(k + 1) % 4], 0) ? SKIRT.thick : 0];
      const beside = oaken ? passage!.x / 2 + JAMB.wide - JAMB.out : opened ? half : LEAF.wide / 2 + LEAF.frame;
      const place = (s: number, y: number, off: number): Triple => [wall.ox + wall.dx * s + n[0] * off, y, wall.oz + wall.dz * s + n[2] * off];
      const board = (a: number, b: number, short: Pair) => {
        for (const part of besideBoxes(boxes, wall, [a, b], 0, SKIRT.thick)) length(part.from, part.to, [part.ends[0] ? SKIRT.thick : short[0], part.ends[1] ? SKIRT.thick : short[1]]);
      };
      const length = (a: number, b: number, short: Pair) => {
        const [c, e] = [a + short[0], b - short[1]], [s, t] = wall.dz === 0 ? [Math.min(a, c), Math.max(b, e)] : [c, e];
        sheet("wall", place(c, 0, SKIRT.thick), times(d, e - c), [0, SKIRT.high, 0], FINE.wall);
        sheet("wall", place(s, SKIRT.high, SKIRT.thick), times(d, t - s), times(n, -SKIRT.thick), FINE.wall);
        touches.push({ o: place(Math.min(a, c), 0, 0), u: times(d, Math.max(b, e) - Math.min(a, c)), v: times(n, SKIRT.thick) });
      };
      if (through) {
        const [a, b] = [through.at - beside, through.at + beside];
        // Where the way through is painted as the rooms are it goes on round the corner: it is as much longer as it is thick, and its face meets the one in there.
        const round = opened && lining === "painted" ? -SKIRT.thick : 0;
        board(from, a, [cornered[0], round]);
        board(b, to, [round, cornered[1]]);
        // Against a jamb of oak, which stands out further, its ends are not seen.
        if (opened && !round && !oaken) {
          sheet("wall", place(a, 0, SKIRT.thick), times(n, -SKIRT.thick), [0, SKIRT.high, 0], FINE.wall);
          sheet("wall", place(b, 0, 0), times(n, SKIRT.thick), [0, SKIRT.high, 0], FINE.wall);
        }
      } else board(from, to, cornered);
      for (const part of besideBoxes(boxes, wall, [from, to], room.h - LEDGE.under, LEDGE.deep)) ledge(room, wall, part.from, part.to, part.ends);
      // Behind the wall, for the tracer alone.
      const out = 0.03;
      const [start, end] = [from > 0 ? from : -out, to < wall.length ? to : wall.length + out];
      const behind: Triple = [wall.ox + wall.dx * start - n[0] * out, -0.05, wall.oz + wall.dz * start - n[2] * out];
      const wide = end - start;
      const tall = room.h + 0.1;
      shut.push({
        ...plain("back", behind, times(d, wide), [0, tall, 0]),
        ...(opened ? { cut: { kind: "hole" as const, from: [(wall.length / 2 - passage!.x / 2 - out + out) / wide, 0] as Pair, to: [(wall.length / 2 + passage!.x / 2 + out + out) / wide, (passage!.h + out + 0.05) / tall] as Pair } } : {}),
      });
    }
    const [hx, hz] = [room.x / 2, room.z / 2];
    sheet("floor", [room.cx - hx, 0, room.cz + hz], [room.x, 0, 0], [0, 0, -room.z], FINE.floor, { at: [room.cx - hx, room.cz + hz, room.x, -room.z] });
    shut.push(plain("back", [room.cx - hx - 0.1, -0.04, room.cz + hz + 0.1], [room.x + 0.2, 0, 0], [0, 0, -room.z - 0.2]));
  }

  // The stretches of a wall round the works on it.
  function nearWorks(room: PlanRoom, wall: Wall, from: number, span: number, high: number): Sheet["near"] {
    const on = plan.placements.filter((p) => p.room === room.index && p.nx === wall.nx && p.nz === wall.nz);
    if (on.length === 0) return undefined;
    const along = (p: HungWork) => (p.x - wall.ox) * wall.dx + (p.z - wall.oz) * wall.dz - from;
    return {
      s: joined(on.map((p): Pair => [(along(p) - p.w / 2 - NEAR) / span, (along(p) + p.w / 2 + NEAR) / span])),
      t: joined(on.map((p): Pair => [(p.y - p.h / 2 - NEAR - SKIRT.high) / high, (p.y + p.h / 2 + NEAR - SKIRT.high) / high])),
      fine: FINE.near,
    };
  }

  // The plaster ledge under the ceiling with a strip lying on it, out of sight, turned to the middle of the room: what is seen is the light it throws over the ceiling.
  // against: whether it ends there at the pipes' box or at what comes down from the ceiling, so that nobody sees its end.
  function ledge(room: PlanRoom, wall: Wall, from: number, to: number, against: readonly [boolean, boolean]) {
    const p: Place = { o: [wall.ox + wall.dx * from, room.h - LEDGE.under - LEDGE.thick, wall.oz + wall.dz * from], x: [wall.dx, 0, wall.dz], y: [0, 1, 0], z: [wall.nx, 0, wall.nz] };
    const span = to - from;
    // In a corner one ledge runs through and the other ends against it; the front of neither goes on behind the other. Beside glass it runs on to it, and its end is seen.
    const end = wall.dz === 0 ? LEDGE.deep : 0;
    const beside = (s: number) => wall.dz === 0 && wall.ox + wall.dx * s > room.cx && allGlass(plan, room, "east");
    const [first, last] = [from > 0 || beside(from), to < wall.length || beside(to)];
    box(p, "ceiling", [first ? 0 : LEDGE.deep, last ? span : span - LEDGE.deep], [0, LEDGE.thick], [0, LEDGE.deep], FINE.ledge, ["z+"]);
    box(p, "ceiling", [first ? 0 : end, last ? span : span - end], [0, LEDGE.thick], [0, LEDGE.deep], FINE.ledge, ["y-", "y+"]);
    const seen = [first && !against[0], last && !against[1]];
    if (seen[0] || seen[1]) box(p, "ceiling", [0, span], [0, LEDGE.thick], [0, LEDGE.deep], FINE.ledge, [...(seen[0] ? (["x-"] as const) : []), ...(seen[1] ? (["x+"] as const) : [])]);
    against.forEach((ends, i) => ends && touches.push({ o: placeIn(p, i * span, 0, 0), u: times(p.z, LEDGE.deep), v: [0, LEDGE.thick, 0] }));
    // It shines more out into the room than up, or all of its light would lie in a band along the wall: so it thins out over a metre and more of the
    // ceiling, and the track throws its shadow there. It comes in lengths of two metres or so, each a little weaker than the one before it, as it is fed from
    // one end, and none quite like the next. Where two of them meet there are some centimetres without light, and more in a corner: it bends round none.
    const run = span - 0.16, lengths = Math.max(2, Math.round(run / 2.1));
    for (let k = 0; k < lengths; k += 1) {
      const power = 1.04 - (0.08 * k) / (lengths - 1) + 0.02 * Math.sin(9.1 * k + 3.3 * p.o[0] + 5.7 * p.o[2]);
      const strip: StripLamp = { at: placeIn(p, 0.08 + (run * (k + 0.5)) / lengths, LEDGE.thick + 0.009, 0.04), half: times(p.x, run / lengths / 2 - 0.02), wide: 0.012, way: unit(add(times(p.z, 0.95), [0, 0.32, 0])), spread: 2, power, group: "strips" };
      strips.push(strip);
      // A mirror overhead shows what lies on the ledge: there the strip itself is seen.
      if (choices.ceiling === "mirror") {
        const across = times(cross(strip.way, p.x), strip.wide);
        sheet("strip", add(strip.at, times(add(strip.half, times(across, 0.5)), -1)), times(strip.half, 2), across, 0, { seenOnly: true });
      }
    }
  }

  function buildCeiling(room: PlanRoom) {
    const [hx, hz] = [room.x / 2, room.z / 2];
    const {
      half: [a, b],
      panes,
    } = roofOf(room, choices.roof);
    const top = room.h + WELL_DEEP;
    sheet("ceiling", [room.cx - hx, room.h, room.cz - hz], [room.x, 0, 0], [0, 0, room.z], FINE.ceiling, {
      at: [room.cx - hx, room.cz - hz, room.x, room.z],
      cut: { kind: "hole", from: [0.32, 0.5 - openingShare(room.z)], to: [0.68, 0.5 + openingShare(room.z)] },
    });
    const p: Place = { ...ROOM, o: [room.cx, 0, room.cz] };
    // The well up to the glass: its four sides look inwards.
    const well: [Triple, Triple][] = [
      [placeIn(p, -a, room.h, b), [0, 0, -2 * b]],
      [placeIn(p, a, room.h, -b), [0, 0, 2 * b]],
      [placeIn(p, -a, room.h, -b), [2 * a, 0, 0]],
      [placeIn(p, a, room.h, b), [-2 * a, 0, 0]],
    ];
    for (const [o, u] of well) sheet("ceiling", o, u, [0, WELL_DEEP + 0.01, 0], FINE.well);
    sheet("pane", placeIn(p, -a, top, -b), [2 * a, 0, 0], [0, 0, 2 * b], 0, { seenOnly: true, at: [room.cx - a, room.cz - b, 2 * a, 2 * b] });
    // The glazing: T-bars of metal under the glass, or plain ones between narrow panes, with the gasket showing on both sides of each (`shapes.ts`).
    const { stem, deep, slim, flange, plate, gasket, rubber, edge, lip: seen, across: beside } = ROOFS[choices.roof ?? "large"];
    const glass = top + 0.004;
    const bar = (x: number, z: number, run: number, alongDepth: boolean, hangs: number, wide = stem, lip = flange, seal = gasket) => {
      const part = (across: number, high: number, upper: number, stuff: Stuff, fine: number, sides: readonly Side[]) => {
        const [sx, sz] = alongDepth ? [across / 2, run / 2] : [run / 2, across / 2];
        box(p, stuff, [x - sx, x + sx], [upper - high, upper], [z - sz, z + sz], fine, sides);
      };
      const flanks: readonly Side[] = alongDepth ? ["y-", "x-", "x+"] : ["y-", "z-", "z+"];
      part(seal, rubber, glass, "rubber", 0, ["y-"]);
      if (plate > 0) part(lip, plate, glass - rubber, "metal", FINE.small, flanks);
      part(wide, hangs - rubber - plate, glass - rubber - plate, "metal", FINE.small, flanks);
    };
    for (const side of [-1, 1]) {
      bar(side * (a - edge / 2), 0, 2 * b, true, deep, edge, edge + 0.006, edge + 2 * seen);
      bar(0, side * (b - edge / 2), 2 * a, false, deep, edge, edge + 0.006, edge + 2 * seen);
    }
    if (beside > 1) bar(0, 0, 2 * b, true, slim);
    for (let k = 1; k < panes; k += 1) bar(0, -b + (k * 2 * b) / panes, 2 * a, false, deep);
    // Over the ceiling and round the well, for the tracer alone.
    const out = 0.04;
    shut.push({ ...plain("back", placeIn(p, -hx - 0.1, room.h + 0.02, -hz - 0.1), [room.x + 0.2, 0, 0], [0, 0, room.z + 0.2]), cut: { kind: "hole", from: [(hx + 0.1 - a - out / 2) / (room.x + 0.2), (hz + 0.1 - b - out / 2) / (room.z + 0.2)], to: [(hx + 0.1 + a + out / 2) / (room.x + 0.2), (hz + 0.1 + b + out / 2) / (room.z + 0.2)] } });
    for (const s of [-1, 1]) {
      shut.push(plain("back", placeIn(p, s * (a + out), room.h, -b - out), [0, 0, 2 * (b + out)], [0, WELL_DEEP, 0]));
      shut.push(plain("back", placeIn(p, -a - out, room.h, s * (b + out)), [2 * (a + out), 0, 0], [0, WELL_DEEP, 0]));
    }
  }

  // The lamp rail: a rectangle under the ceiling, the same way in from every wall. Before a beam it ends, and goes on behind it.
  function buildRails(room: PlanRoom) {
    const p: Place = { ...ROOM, o: [room.cx, 0, room.cz] };
    const rx = room.x / 2 - RAIL_OFFSET;
    const rz = room.z / 2 - RAIL_OFFSET;
    const y: Pair = [room.h - RAIL_HIGH, room.h];
    const w = RAIL_WIDE / 2;
    // Its underside is open: the shader draws the slot the lamps hang in by how far across it a place is, told from TRACK on. The rails to the
    // left and right of the room have that first in their pattern, the other two second.
    const [deep, wide]: Pair[] = [[-rz - w, rz + w], [w - rx, rx - w]];
    const lengths = (k: 0 | 2, beside: number, [a, b]: Pair): Pair[] => {
      const c = p.o[k], beam = boxes.find(({ low, high }) => low[2 - k] < p.o[2 - k] + beside && high[2 - k] > p.o[2 - k] + beside && high[k] > a + c && low[k] < b + c);
      // Where a beam lies on the rail's end nothing is left of it there.
      return (beam ? [[a, beam.low[k] - c - RAIL_ENDS], [beam.high[k] - c + RAIL_ENDS, b]] : [[a, b]]).filter((part): part is Pair => part[1] > part[0]);
    };
    for (const s of [-1, 1]) {
      for (const [a, b] of lengths(2, s * rx, deep)) {
        box(p, "metal", [s * rx - w, s * rx + w], y, [a, b], FINE.small, ["x-", "x+", "z-", "z+"]);
        sheet("metal", placeIn(p, s * rx - w, y[0], a), [RAIL_WIDE, 0, 0], [0, 0, b - a], FINE.small, { at: [TRACK, a - deep[0], RAIL_WIDE, b - a] });
      }
      touches.push({ o: placeIn(p, s * rx - w, room.h, -rz - w), u: [RAIL_WIDE, 0, 0], v: [0, 0, 2 * (rz + w)] }, { o: placeIn(p, -rx, room.h, s * rz - w), u: [2 * rx, 0, 0], v: [0, 0, RAIL_WIDE] });
      for (const [a, b] of lengths(0, s * rz, wide)) {
        box(p, "metal", [a, b], y, [s * rz - w, s * rz + w], FINE.small, ["z-", "z+", ...(a > wide[0] ? (["x-"] as const) : []), ...(b < wide[1] ? (["x+"] as const) : [])]);
        sheet("metal", placeIn(p, a, y[0], s * rz - w), [b - a, 0, 0], [0, 0, RAIL_WIDE], FINE.small, { at: [a - wide[1], TRACK, b - a, RAIL_WIDE] });
      }
    }
    // In one corner the track is fed: a block a little larger than itself.
    box(p, "metal", [-rx - w - 0.0015, -rx + w + 0.0015], [y[0] - 0.0015, y[1]], [rz - 0.14, rz + w + 0.0015], FINE.small, ["x-", "x+", "y-", "z-", "z+"]);
  }

  function buildPassage() {
    const { x, h, south, north, length } = passage!;
    const half = x / 2;
    // Floor and ceiling reach into the recesses behind the lining's edges, or in under slats as far as to the cloth.
    const deep = lining === "slats" ? SLAT.deep : LIT.deep;
    const [far, wide] = [half + deep, x + 2 * deep];
    const [low, top] = lining === "slats" ? [SLAT.clear, h + SLOT.top] : [LIT.high, h - LIT.high];
    sheet("floor", [-far, 0, south], [wide, 0, 0], [0, 0, -length], FINE.floor, { at: [-far, south, wide, -length] });
    // Round the passage, for the tracer alone: clear of all that lies behind a lining.
    const out = 0.052, above = h + (lining === "slats" ? SLOT.high + 0.02 : out);
    for (const s of [-1, 1]) shut.push(plain("back", [s * (half + out), -0.05, south - 0.001], [0, 0, 0.002 - length], [0, above + 0.08, 0]));
    shut.push(plain("back", [-half - out - 0.02, above, south - 0.001], [x + 2 * out + 0.04, 0, 0], [0, 0, 0.002 - length]));
    shut.push(plain("back", [-half - out - 0.02, -0.04, south + 0.1], [x + 2 * out + 0.04, 0, 0], [0, 0, -length - 0.2]));
    if (lining === "painted") return paintedThrough();
    // The plaster seen in each doorway before the lining starts: the two sides and the lintel's underside. Before slats stands a jamb of oak instead.
    for (const [z, way] of (lining === "slats" ? [] : [[south, -1], [north, 1]]) as Pair[]) {
      const inner = half - PROUD;
      const [z0, z1] = way < 0 ? [z, z - REVEAL] : [z + REVEAL, z];
      for (const [s, o, run] of [[-1, z0, z1 - z0], [1, z1, z0 - z1]]) {
        sheet("wall", [s * inner, 0, o], [0, 0, run], [0, h - PROUD, 0], FINE.lining);
        // There the floor lies under the plaster.
        touches.push({ o: [s < 0 ? -far : half, 0, z0], u: [LIT.deep, 0, 0], v: [0, 0, z1 - z0] });
      }
      sheet("wall", [-inner, h - PROUD, z1], [2 * inner, 0, 0], [0, 0, z0 - z1], FINE.lining);
    }
    const [z0, z1] = [south - REVEAL, north + REVEAL];
    const run = z0 - z1;
    if (lining === "slats") {
      // The cloth behind them hangs from the slot's lid to the floor. It ends inside the walls, and so does the ceiling: what reached their faces would show through the plaster as a dark thread.
      const [cloth, short, lid, edge] = [length - 2 * INSIDE, INSIDE, h + JAMB.lid, half - SLOT.wide];
      sheet("felt", [-far, 0, south - short], [0, 0, -cloth], [0, h + SLOT.high, 0], 20);
      sheet("felt", [far, 0, north + short], [0, 0, cloth], [0, h + SLOT.high, 0], 20);
      sheet("ceiling", [-edge, lid, north + short], [2 * edge, 0, 0], [0, 0, cloth], FINE.ceiling);
      const count = Math.floor((run + SLAT.gap) / (SLAT.wide + SLAT.gap));
      const spare = (run + SLAT.gap - count * (SLAT.wide + SLAT.gap)) / 2;
      // The first and the last are the jambs: one board from there to before the wall.
      const inner = half - JAMB.out, outer = inner + JAMB.wide, under = h - JAMB.out, over = under + JAMB.wide, mouths: Pair[] = [[north - JAMB.proud, z1 + spare + SLAT.wide], [z0 - spare - SLAT.wide, south + JAMB.proud]];
      for (let k = 0; k < count; k += 1) {
        const from = z1 + spare + k * (SLAT.wide + SLAT.gap), end = k === 0 ? 0 : k === count - 1 ? 1 : -1, z = end < 0 ? ([from, from + SLAT.wide] as Pair) : mouths[end];
        [-1, 1].forEach((s, i) => {
          const y: Pair = end < 0 ? [low, top] : [JAMB.foot, under - JAMB.open[i]], place = k * SAWN.each + i * SAWN.right;
          // A jamb's edge towards the room is its full breadth. Its other one ends at the cloth, and shuts the gap before the first slat.
          for (const [n, side] of ([s < 0 ? "x+" : "x-", "z-", "z+"] as Side[]).entries()) {
            const [near, back] = end < 0 ? [half, far] : [inner, n === end + 1 ? outer : far];
            slat(ROOM, s < 0 ? [-back, -near] : [near, back], y, z, [side], place, y[0], end < 0 ? undefined : JAMB.from + 0.02 * i);
          }
        });
      }
      // The board across each mouth, and what is seen of all three beside the wall and over it: after all the slats, which are counted by the six (slats.ts).
      mouths.forEach((z, m) => {
        const place = m * (count - 1) * SAWN.each, [wall, stands]: [number, Pair] = m === 0 ? [north, [z[0], north]] : [south, [south, z[1]]], broad = z[1] - z[0];
        slat(ROOM, [-outer, outer], [under, over], z, ["y-", "z-", "z+"], place + SAWN.over, -outer, JAMB.from + 0.01);
        [-1, 1].forEach((s, i) => slat(ROOM, s < 0 ? [-outer, -inner] : [inner, outer], [JAMB.foot, over], stands, [s < 0 ? "x-" : "x+"], place + i * SAWN.right, JAMB.foot, JAMB.from));
        slat(ROOM, [-outer, outer], [under, over], stands, ["y+"], place + SAWN.over, -outer, JAMB.from);
        // The wall behind them, the floor under them, and the ceiling over the one across.
        for (const s of [-1, 1]) {
          touches.push({ o: [s < 0 ? -outer : inner, 0, wall], u: [JAMB.wide, 0, 0], v: [0, over, 0] });
          touches.push({ o: [s < 0 ? -far : inner, 0, z[0]], u: [far - inner, 0, 0], v: [0, 0, broad] });
        }
        touches.push({ o: [-outer, under, wall], u: [2 * outer, 0, 0], v: [0, JAMB.wide, 0] });
        touches.push({ o: [-far, lid, z[0]], u: [wide, 0, 0], v: [0, 0, broad] });
      });
      // The slot over them on each side: its rail, its lid, its two ends over the boards across the mouths, and the strip.
      const [from, to] = [mouths[0][1], mouths[1][0]], rail = edge - SLOT.lip;
      for (const s of [-1, 1]) {
        const left = s < 0 ? -far : rail, across = far - rail;
        sheet("ceiling", [s * rail, lid, s < 0 ? north + short : south - short], [0, 0, -s * cloth], [0, h + SLOT.high - lid, 0], FINE.ceiling);
        sheet("ceiling", [left, h + SLOT.high, north + short], [across, 0, 0], [0, 0, cloth], FINE.ceiling);
        sheet("ceiling", [left, over, from], [across, 0, 0], [0, h + SLOT.high - over, 0], FINE.ceiling);
        sheet("ceiling", [left + across, over, to], [-across, 0, 0], [0, h + SLOT.high - over, 0], FINE.ceiling);
        strips.push({ at: [s * (edge - SLOT.back), h + SLOT.up, (from + to) / 2], half: [0, 0, (to - from) / 2 - SLOT.short], wide: SLOT.lamp, way: [s * Math.sin(SLOT.lean), -Math.cos(SLOT.lean), 0], spread: SLOT.spread, power: SLOT.power, group: "halo" });
      }
      // To whoever plans for a fire the way through is a room of its own: a smoke detector hangs about its middle.
      drum({ o: [0, lid, (south + north) / 2 + 0.31], x: [1, 0, 0], y: [0, 0, 1], z: [0, -1, 0] }, SMOKE);
    } else {
      sheet("lacquer", [-half, low, south], [0, 0, -length], [0, top - low, 0], FINE.lining, { at: [0, low, length, top - low] });
      sheet("lacquer", [half, low, north], [0, 0, length], [0, top - low, 0], FINE.lining, { at: [0, low, length, top - low] });
      sheet("lacquer", [-far, h, north], [wide, 0, 0], [0, 0, length], FINE.lining, { at: [-LIT.deep, 0, wide, length] });
    }
    if (lining === "slats") return;
    // At its foot and at its head the lining hangs before a black profile. An LED strip in that lies all but flat behind the lining's edge, and looks past it onto the floor and up to the
    // ceiling: who stands there sees what it lights. Seen itself, it was a line as sharp as if it were drawn. Its ends stop short of the doorways, as every strip that was cut to a length.
    for (const s of [-1, 1]) {
      const [from, along]: [number, Triple] = [s < 0 ? z0 : z1, [0, 0, s * run]];
      sheet("steel", [s * far, 0, from], along, [0, low, 0], FINE.small);
      sheet("steel", [s * far, top, from], along, [0, low, 0], FINE.small);
      sheet("steel", [s * half, low, from], [s * LIT.deep, 0, 0], along, FINE.small);
      sheet("steel", [s * half, top, from + s * run], [s * LIT.deep, 0, 0], times(along, -1), FINE.small);
      // Its two ends are shut behind the plaster of the doorways, and so is the ceiling's at each end.
      const inner = half - PROUD;
      const [a, b] = s < 0 ? [-far, -inner] : [inner, far];
      sheet("steel", [a, 0, z1], [b - a, 0, 0], [0, h, 0], FINE.small);
      sheet("steel", [b, 0, z0], [a - b, 0, 0], [0, h, 0], FINE.small);
      sheet("steel", [s * inner, h - PROUD, s < 0 ? z1 : z0], [-2 * s * inner, 0, 0], [0, PROUD, 0], FINE.small);
      for (const up of [false, true]) {
        const [way, short, tilt] = [up ? 1 : -1, 0.03, 0.3];
        const o: Triple = [s * (half + 0.006), (up ? top : low) + way * 0.001, z0 - short];
        const away: Triple = [s * LIT.wide, way * tilt * LIT.wide, 0];
        const back: Triple = [0, 0, 2 * short - run];
        const looks = unit([-s * tilt, way, 0]);
        // Turned so that it looks the way its light goes.
        const flip = s === way;
        sheet("strip", flip ? add(o, back) : o, flip ? times(back, -1) : back, away, 0, { seenOnly: true });
        strips.push({ at: add(add(o, times(back, 0.5)), add(times(away, 0.5), times(looks, 0.002))), half: times(back, 0.5), wide: long(away), way: looks, spread: Math.PI, power: LIT.power, group: "strips" });
      }
    }
  }

  // A passage painted as the rooms are: their plaster and the skirting at its foot go on through the wall from mouth to mouth, under a ceiling in the ceiling's paint. It has no lamp of
  // its own, as such an opening has none: what light there is in it comes in from the two rooms.
  function paintedThrough() {
    const { x, h, south, north, length } = passage!;
    const [inner, high, thick] = [x / 2 - PROUD, h - PROUD, SKIRT.thick];
    for (const [s, from, run] of [[-1, south, -length], [1, north, length]]) {
      sheet("wall", [s * inner, SKIRT.high, from], [0, 0, run], [0, high - SKIRT.high, 0], FINE.wall);
      // The board's face starts and ends where it meets those of the rooms, which stand as far off their walls; its upper side ends with the wall, for the corner is theirs.
      const [face, out] = [s * (inner - thick), Math.sign(run) * thick];
      sheet("wall", [face, 0, from - out], [0, 0, run + 2 * out], [0, SKIRT.high, 0], FINE.wall);
      sheet("wall", [face, SKIRT.high, from], [0, 0, run], [s * thick, 0, 0], FINE.wall);
      // The floor reaches in under the board and the plaster, where nobody sees it.
      touches.push({ o: [s < 0 ? -x / 2 - LIT.deep : face, 0, south], u: [x / 2 + LIT.deep - inner + thick, 0, 0], v: [0, 0, -length] });
    }
    sheet("ceiling", [-inner, high, north], [2 * inner, 0, 0], [0, 0, length], FINE.ceiling);
  }

  // One slat of the passage, cut from a place of its own in the veneer. Its grain runs its length: the pattern's first way is along it, told from the floor or from the
  // passage's left side. starts: how far from there it starts; aside: how far across the veneer.
  function slat(p: Place, x: Pair, y: Pair, z: Pair, sides: readonly Side[], place: number, starts: number, aside = SAWN.across * place) {
    const before = sheets.length;
    box(p, "slat", x, y, z, FINE.slat, sides);
    for (const made of sheets.slice(before)) {
      made.at = [place + starts, aside, long(made.u), long(made.v)];
      if (long(made.u) < long(made.v)) turnSheet(made);
    }
  }

  // A bench as the light has it: the cushion, the steel edge it lies in with the board in that, and the legs. The strip of light the ordinary look has under its own is left out: it filled the bench's shadow.
  function buildBench(bench: RoomBench, i: number) {
    const p = benchPlace(bench, i);
    const { half: [a, b], high, thick, edge, inset, legs: [across, along], leg, within, sunk } = BENCH;
    const [under, low] = [high - thick, high - thick - edge];
    const bright = { at: [BRIGHT, 0, 0, 0] as Sheet["at"] };
    box(p, "seat", [within - a, a - within], [under, high - sunk], [within - b, b - within], FINE.seat);
    box(p, "steel", [inset - a, a - inset], [low, under], [inset - b, b - inset], FINE.small, ["x-", "x+", "z-", "z+", "y-"], bright);
    // Each leg is as thick as the square that fits into a round one, and a little more.
    const deep = 0.8 * leg;
    for (const x of [-across, across]) {
      for (const z of [-along, along]) {
        box(p, "steel", [x - deep, x + deep], [0, low], [z - deep, z + deep], FINE.small, ["x-", "x+", "z-", "z+"], bright);
        touches.push({ o: placeIn(p, x - deep, 0, z - deep), u: times(p.x, 2 * deep), v: times(p.z, 2 * deep) });
      }
    }
  }

  // The oak one has its two boards and the two slabs they lie on.
  function buildOakBench(bench: RoomBench, i: number) {
    const p = benchPlace(bench, i);
    const { half: [a, b], high, thick, air, stand, under } = OAK_BENCH;
    for (const x of [[-a, -air / 2], [air / 2, a]] as const) box(p, "seat", [x[0], x[1]], [high - thick, high], [-b, b], FINE.seat);
    for (const end of [-stand, stand]) {
      const [x, z]: [Pair, Pair] = [[under - a, a - under], [end - thick / 2, end + thick / 2]];
      box(p, "seat", x, [0, high - thick], z, FINE.seat, ["x-", "x+", "z-", "z+"]);
      touches.push({ o: placeIn(p, x[0], 0, z[0]), u: times(p.x, x[1] - x[0]), v: times(p.z, thick) });
    }
  }

  // A work on its wall: the frame, the card round it, the picture, the strip behind it and the spot over it.
  function hang(placement: HungWork, i: number) {
    const work = works[i];
    const room = rooms[placement.room];
    const frame = work.frame ?? frameFor({ frames: choices.frames, workFrames: [] }, 0, work.bare);
    const canvas = !frame.bar;
    const p: Place = { o: [placement.x, placement.y, placement.z], x: [Math.cos(placement.yaw), 0, -Math.sin(placement.yaw)], y: [0, 1, 0], z: [placement.nx, 0, placement.nz] };
    const mine = { work: i };
    const [w, h] = [placement.w / 2, placement.h / 2];
    const [pw, ph] = [work.width / 2, work.height / 2];
    const label = plaquePlace(choices.plaques, placement.w, placement.h, placement.y, CARD.high, placement.rows);
    const [deep, sink] = [frame.depth, frame.sunk ?? FRAME_SINK];
    const apart = (q: HungWork) => Math.max(Math.abs(q.s - placement.s) - (q.w + placement.w) / 2, Math.abs(q.y - placement.y) - (q.h + placement.h) / 2);
    const free = plan.placements.reduce((least, q, k) => (k !== i && q.room === placement.room && q.run === placement.run ? Math.min(least, Math.max(apart(q), 0)) : least), Infinity);
    hungBoxes.push({
      at: p.o,
      x: p.x,
      half: [w, h],
      deep: [STAND_OFF, STAND_OFF + deep],
      open: canvas ? null : { half: [w - frame.bar, h - frame.bar], sunk: STAND_OFF + deep - sink },
      card: [label.x, label.y],
      cut: [PLAQUE.wide / 2, CARD.high / 2],
      sheet: [pw, ph],
      ...("make" in frame ? { own: true as const } : {}),
      free,
    });
    const picture = (z: number) => sheet("work", placeIn(p, -pw, -ph, z), times(p.x, 2 * pw), [0, 2 * ph, 0], FINE.work, { ...mine, at: [0, 0, 1, 1] });
    if (canvas) {
      // On its stretcher: the picture goes on round its four sides, as a mirror of its own edge.
      const [z0, z1] = [STAND_OFF, STAND_OFF + deep];
      picture(z1);
      const [su, sv] = [deep / work.width, deep / work.height];
      const wrap = (o: Triple, u: Triple, v: Triple, at: Sheet["at"]) => sheet("side", o, u, v, FINE.frame, { ...mine, at });
      wrap(placeIn(p, -pw, -ph, z0), times(p.z, deep), [0, 2 * ph, 0], [su, 0, -su, 1]);
      wrap(placeIn(p, pw, -ph, z1), times(p.z, -deep), [0, 2 * ph, 0], [1, 0, -su, 1]);
      wrap(placeIn(p, -pw, ph, z1), times(p.x, 2 * pw), times(p.z, -deep), [0, 1, 1, -sv]);
      wrap(placeIn(p, -pw, -ph, z0), times(p.x, 2 * pw), times(p.z, deep), [0, sv, 1, -sv]);
    } else {
      const b = frame.bar;
      const [z0, z1] = [STAND_OFF, STAND_OFF + deep];
      const sunk = z1 - sink;
      const mat = matWidth(work.width, work.height, frame);
      // Every bar's pattern is told from the work's own middle: the shader finds the mitre by it, and which way the grain runs.
      const bar = (x: Pair, y: Pair) => sheet("frame", placeIn(p, x[0], y[0], z1), times(p.x, x[1] - x[0]), [0, y[1] - y[0], 0], FINE.frame, { ...mine, at: [x[0], y[0], x[1] - x[0], y[1] - y[0]] });
      bar([-w, w], [h - b, h]);
      bar([-w, w], [-h, -h + b]);
      bar([-w, -w + b], [-h + b, h - b]);
      bar([w - b, w], [-h + b, h - b]);
      const flank = (o: Triple, u: Triple, v: Triple, at: Sheet["at"]) => sheet("frame", o, u, v, FINE.frame, { ...mine, at });
      const d = deep;
      // Its outer sides, then the lip down to the glass.
      flank(placeIn(p, -w, -h, z0), times(p.z, d), [0, 2 * h, 0], [-w - d, -h, d, 2 * h]);
      flank(placeIn(p, w, -h, z1), times(p.z, -d), [0, 2 * h, 0], [w, -h, d, 2 * h]);
      flank(placeIn(p, -w, h, z1), times(p.x, 2 * w), times(p.z, -d), [-w, h, 2 * w, d]);
      flank(placeIn(p, -w, -h, z0), times(p.x, 2 * w), times(p.z, d), [-w, -h - d, 2 * w, d]);
      const [iw, ih] = [w - b, h - b];
      const s = sink;
      flank(placeIn(p, -iw, -ih, z1), times(p.z, -s), [0, 2 * ih, 0], [-iw, -ih, s, 2 * ih]);
      flank(placeIn(p, iw, -ih, sunk), times(p.z, s), [0, 2 * ih, 0], [iw - s, -ih, s, 2 * ih]);
      flank(placeIn(p, -iw, ih, sunk), times(p.x, 2 * iw), times(p.z, s), [-iw, ih - s, 2 * iw, s]);
      flank(placeIn(p, -iw, -ih, z1), times(p.x, 2 * iw), times(p.z, -s), [-iw, -ih, 2 * iw, s]);
      if (mat > 0) {
        // The card with its window: one sheet with a hole, and the cut edge that slants down to the card at the back.
        const { card: c, clear, lifted, under } = MOUNT;
        const [ow, oh, uw, uh] = [pw + clear, ph + clear, pw - under, ph - under];
        sheet("mount", placeIn(p, -iw, -ih, sunk), times(p.x, 2 * iw), [0, 2 * ih, 0], FINE.frame, {
          ...mine,
          at: [-iw, -ih, 2 * iw, 2 * ih],
          cut: { kind: "hole", from: [(iw - ow - c) / (2 * iw), (ih - oh - c) / (2 * ih)], to: [(iw + ow + c) / (2 * iw), (ih + oh + c) / (2 * ih)] },
        });
        const slant = (o: Triple, u: Triple, v: Triple) => sheet("mount", o, u, v, FINE.frame, { ...mine, at: [0, 0, long(u), 0] });
        const window = sunk - c;
        slant(placeIn(p, -ow - c, -oh - c, sunk), add(times(p.x, c), times(p.z, -c)), [0, 2 * (oh + c), 0]);
        slant(placeIn(p, ow, -oh - c, window), add(times(p.x, c), times(p.z, c)), [0, 2 * (oh + c), 0]);
        slant(placeIn(p, -ow - c, oh, window), times(p.x, 2 * (ow + c)), add([0, c, 0], times(p.z, c)));
        slant(placeIn(p, -ow - c, -oh - c, sunk), times(p.x, 2 * (ow + c)), add([0, c, 0], times(p.z, -c)));
        // What is seen of the card at the back, all round the work.
        const back = (x: Pair, y: Pair) => sheet("mount", placeIn(p, x[0], y[0], window), times(p.x, x[1] - x[0]), [0, y[1] - y[0], 0], FINE.frame, { ...mine, at: [BACKING + x[0], y[0], x[1] - x[0], y[1] - y[0]] });
        back([-ow, ow], [uh, oh]);
        back([-ow, ow], [-oh, -uh]);
        back([-ow, -uw], [-uh, uh]);
        back([uw, ow], [-uh, uh]);
        touches.push({ o: placeIn(p, -pw, -ph, window), u: times(p.x, 2 * pw), v: [0, 2 * ph, 0] });
        picture(window + lifted);
      } else picture(sunk);
    }
    sheet("back", placeIn(p, w, -h, STAND_OFF), times(p.x, -2 * w), [0, 2 * h, 0], 0, mine);
    const [cw, ch] = [PLAQUE.wide / 2, CARD.high / 2];
    sheet("card", placeIn(p, label.x - cw, label.y - ch, CARD.thick), times(p.x, 2 * cw), [0, 2 * ch, 0], FINE.card, { ...mine, at: [0, 0, 1, 1] });
    box(p, "card", [label.x - cw, label.x + cw], [label.y - ch, label.y + ch], [0, CARD.thick], FINE.card, ["x-", "x+", "y-", "y+"], { ...mine, at: [0, 0, 0, 0] });
    touches.push({ o: placeIn(p, label.x - cw, label.y - ch, 0), u: times(p.x, 2 * cw), v: [0, 2 * ch, 0] });
    // The strip behind it runs round its back a finger's width in from the edge, shining out and at the wall.
    const inset = Math.min(0.012, w / 4, h / 4);
    const glow = (x: number, y: number, run: Triple, way: Triple) => strips.push({ at: placeIn(p, x, y, STAND_OFF - 0.004), half: run, wide: 0.008, way: unit(add(way, times(p.z, -1))), spread: Math.PI, power: 1, group: "halo" });
    for (const s of [-1, 1]) {
      glow(s * (w - inset), 0, [0, h - inset, 0], times(p.x, s));
      glow(0, s * (h - inset), times(p.x, w - inset), [0, s, 0]);
    }
    const { along, reach } = onRail(placement, room, RAIL_OFFSET + 0.06);
    const large = Math.max(placement.w, placement.h) > LARGE && Math.abs(along) < reach; // beyond the rail's end both would hang in one place
    // The other lamp of a work that hangs alone comes from where the rail has more room, an arm's length and more beside it: the two cross on it.
    const roomy = along > 0 ? -1 : 1, crossed = !large && free > ALONE;
    buildSpot(placement, room, i, i, p, large ? { side: -1, share: 0.55 } : crossed ? { side: -roomy, share: 0.55 } : { side: 0, share: 1 });
    if (large || crossed) seconds.push(() => buildSpot(placement, room, i, spots.length, p, large ? { side: 1, share: 0.55 } : { side: roomy, share: 0.55, afar: true }));
  }

  // A lamp for a work: an adapter in the rail, a stem and a head turned to the work. They were set one by one from a ladder: each hangs where there
  // was room for it, up to an arm's length to one side, points a hand's breadth beside the middle, has one of several lenses, and burns stronger or
  // weaker than the next. So no two pools of light are alike, nor two shadows under a frame. `side`: which of two lamps it is, the left (-1) or the right (1); `share`: how much of the work's light it gives; `afar`: it hangs well beside the work.
  function buildSpot(placement: HungWork, room: PlanRoom, i: number, lamp: number, p: Place, { side, share, afar }: { side: number; share: number; afar?: true }) {
    const by = (k: number) => lot(lamp + hand, k);
    const sort = SORTS[(2 * lamp + hand) % SORTS.length];
    // Some way off to either side, but never by nothing.
    const off = (k: number, least: number, most: number) => Math.sign(by(k)) * (least + (most - least) * Math.abs(by(k)));
    const over = room.h - 0.21;
    const { along, reach } = onRail(placement, room, RAIL_OFFSET + 0.06);
    // At most as far as halfway to the next work's lamp.
    const next = plan.placements.reduce((least, q, k) => (k !== i && q.room === placement.room && q.nx === placement.nx && q.nz === placement.nz ? Math.min(least, Math.hypot(q.x - placement.x, q.z - placement.z)) : least), Infinity);
    const free = placement.rows ? 0.25 : Math.min(0.42, next / 2 - 0.08);
    let beside = Math.min(reach, Math.max(-reach, along + (afar ? side * (1.1 + 0.25 * by(1)) : free * (side === 0 ? by(1) : side * (0.8 + 0.2 * by(1)))))) - along;
    // Over works that hang above one another the rail has one place: each lamp takes the nearest to it that is free.
    const railed = placement.rows ? (onRails[`${placement.room} ${placement.run}`] ??= []) : [];
    if (placement.rows) beside = freeOnRail(along + beside, railed, reach) - along;
    // Where another rail's lamp hangs in the corner already, this one goes further in on its own: nobody hangs two of them across each other.
    const [wanted, inwards] = [beside, -Math.sign(along + beside)];
    for (let k = 1; k < 12 && !hangsFree(room, placeIn(p, beside, 0, RAIL_OFFSET), p.z); k += 1) beside = k < 11 ? wanted + 0.07 * k * inwards : wanted;
    // None hangs in a beam or right before one.
    const aside = clearOf(boxes, placeIn(p, beside, over - placement.y, RAIL_OFFSET), p.x, [-reach - along - beside, reach - along - beside]);
    if (aside) for (beside += aside; Math.abs(along + beside) < reach && !hangsFree(room, placeIn(p, beside, 0, RAIL_OFFSET), p.z); ) beside += 0.17 * Math.sign(aside);
    // Two lamps before one work, a beam and a corner may leave none of those places: then it is the nearest there is.
    const open = (by: number) => hangsFree(room, placeIn(p, by, 0, RAIL_OFFSET), p.z) && clearOf(boxes, placeIn(p, by, over - placement.y, RAIL_OFFSET), p.x) === 0;
    if (!placement.rows && !open(beside)) beside = Array.from({ length: 80 }, (_, k) => beside + 0.05 * Math.ceil(k / 2) * (k % 2 ? 1 : -1)).find((by) => Math.abs(along + by) <= reach && open(by)) ?? beside;
    // In rows they hang closer than that, but never one in another round the corner.
    const apart = (by: number) => hangsFree(room, placeIn(p, by, 0, RAIL_OFFSET), p.z, 0.155, HEADS_TOUCH) && clearOf(boxes, placeIn(p, by, over - placement.y, RAIL_OFFSET), p.x) === 0;
    if (placement.rows && !hangsFree(room, placeIn(p, beside, 0, RAIL_OFFSET), p.z, 0, HEADS_TOUCH)) beside = Array.from({ length: 80 }, (_, k) => beside + 0.05 * Math.ceil(k / 2) * (k % 2 ? 1 : -1)).find((by) => Math.abs(along + by) <= reach && apart(by)) ?? beside;
    railed.push(along + beside);
    const at = placeIn(p, beside, over - placement.y, RAIL_OFFSET);
    heads.push({ room: room.index, at, way: p.z });
    // Its light falls steeply and from near on a work's upper edge: it points under the middle, and its beam is so wide that the work, not the wall over it, is what is bright.
    const [upper, lower] = [0.5, -0.5].map((share) => Math.atan2(RAIL_OFFSET, over - (placement.y + share * placement.h)));
    const high = over - placement.y;
    const about = Math.hypot(beside, high, RAIL_OFFSET) - HEAD.light;
    // A wide work takes the wide lens, any other what was at hand; a high one has its light drawn out in height.
    const glass = sort === "flood" ? 2 : placement.w > 0.8 || sort === "flap" || (sort !== "old" && by(4) > 0) ? 1 : 0;
    const pool = Math.max(POOLS[glass], placement.w / 1.5) / about;
    const wide: Pair = [pool * (1 + 0.08 * by(5)), Math.max((sort === "flood" ? 0.65 : 0.9) * pool, Math.tan(Math.min(0.44, 0.96 * (upper - lower)))) * (1 + 0.08 * by(6))];
    const knocked = sort === "knocked";
    const down = Math.atan2(RAIL_OFFSET, high) - 0.22 * (upper - lower) - 0.3 * wide[1] + (knocked ? 0.04 + 0.04 * by(2) : off(2, 0.01, 0.035));
    const aim = unit(add(add(times(p.x, 0.2 * side * placement.w + (knocked ? off(3, 0.14, 0.22) : off(3, 0.04, side === 0 ? 0.14 : 0.08)) - beside), times(p.y, -RAIL_OFFSET / Math.tan(down))), times(p.z, -RAIL_OFFSET)));
    const { a, up, from } = buildHead(room, p, at, aim, lamp, i);
    const to = add([placement.x, placement.y, placement.z], times(from, -1));
    const far = long(to);
    const z = dot(to, aim) / far;
    const middling = beam(dot(to, a) / far / z / wide[0], dot(to, up) / far / z / wide[1], z);
    const facing = -dot(to, p.z) / far;
    // Works in rows or in groups are lit together: whoever set the lamps turned each down by what its neighbours throw on its work, or a block of small works would glare beside a large one.
    const together = (q: HungWork) => (q.room === placement.room && q.run === placement.run ? Math.exp(-(((q.s - placement.s) / 0.75) ** 2) - ((q.y - placement.y) / 0.75) ** 2) : 0);
    const strong = (sort === "flood" ? 0.84 : 1 + 0.18 * by(7)) / (placement.rows || placement.close ? plan.placements.reduce((sum, q) => sum + together(q), 0) : 1);
    // A flap ends the light beside the work, never on it.
    const flapped = Math.sign(by(8)) || 1;
    const edge = add(to, times(p.x, (flapped * placement.w) / 2));
    const cut = sort === "flap" ? flapped / Math.min(1.35, Math.max(0.6, (flapped * dot(edge, a)) / dot(edge, aim) / wide[0] + 0.35)) : 0;
    spots.push({ at: from, aim, side: a, wide, power: ((far * far) / (facing * middling)) * share * strong, work: i, cut, warm: sort === "old" ? 0.085 : 0 });
  }

  // Whether a head may hang there: an arm's length from any on another rail (`other`), and clear of its neighbours on its own.
  function hangsFree(room: PlanRoom, at: Triple, way: Triple, least = 0.155, other = HEADS_APART) {
    return heads.every((head) => head.room !== room.index || Math.hypot(head.at[0] - at[0], head.at[2] - at[2]) > (dot(head.way, way) > 0.5 ? least : other));
  }

  // The lamps before bare stretches of wall. They were set by hand as well: one shines a little higher than the next, or more to one side.
  function washers(room: PlanRoom) {
    const over = room.h - 0.21;
    for (const wall of wallsOf(room)) {
      if (allGlass(plan, room, wall.name)) continue;
      const p: Place = { o: [wall.ox, 0, wall.oz], x: [wall.dx, 0, wall.dz], y: [0, 1, 0], z: [wall.nx, 0, wall.nz] };
      const middle = wall.length / 2, reach = middle - RAIL_OFFSET - 0.06, [from, to] = builtStretch(plan, room, wall);
      // What hangs there, and the way through to the other room.
      const full = plan.placements.filter((q) => q.room === room.index && q.nx === wall.nx && q.nz === wall.nz).map((q): Pair => [dot(add([q.x, 0, q.z], times(p.o, -1)), p.x), q.w / 2 + WASHED.clear]);
      if (passage && wall.dz === 0 && [passage.south, passage.north].some((z) => Math.abs(wall.oz - z) < 1e-6)) full.push([middle, passage.x / 2 + 0.3]);
      let start = from;
      for (const [left, right] of [...full.map(([s, half]): Pair => [s - half, s + half]).sort(([a], [b]) => a - b), [to, to]]) {
        const bare = left - start, many = bare < WASHED.least ? 0 : Math.ceil(bare / WASHED.each);
        for (let k = 0; k < many && spots.length < SPOTS_MOST - SPARES[0] - SPARES[1]; k += 1) {
          const by = (n: number) => lot(spots.length + hand, n), s = start + (bare * (k + 0.5)) / many + Math.min(0.5, (0.12 * bare) / many) * by(1);
          // On the rail, at the nearest place to it that is free.
          const ends = (x: number) => Math.min(middle + reach, Math.max(middle - reach, x));
          const at = Array.from({ length: 90 }, (_, n) => placeIn(p, ends(ends(s) + 0.1 * Math.ceil(n / 2) * (n % 2 ? 1 : -1)), over, RAIL_OFFSET)).find((place) => hangsFree(room, place, p.z, HEADS_APART) && clearOf(boxes, place, p.x) === 0);
          if (!at) continue;
          heads.push({ room: room.index, at, way: p.z });
          const aim = unit(add(placeIn(p, s + 0.15 * by(2), 1.25 + 0.2 * by(3), 0), times(at, -1)));
          const { a, up, from: light } = buildHead(room, p, at, aim, spots.length, -1);
          const facing = -dot(aim, p.z), far = dot(add(light, times(p.o, -1)), p.z) / facing, turned = 0.25 * by(4);
          spots.push({
            at: light, aim, side: add(times(a, Math.cos(turned)), times(up, Math.sin(turned))), wide: [WASHED.wide * (1.15 + 0.1 * by(5)), WASHED.wide * (1 + 0.1 * by(6))],
            power: (WASHED.much * (1 + 0.2 * by(7)) * far * far) / facing, work: -1, cut: 0, warm: 0.02 * by(8),
          });
        }
        start = Math.max(start, right);
      }
    }
  }

  // A rail has more lamps than works: what the last show needed stays where it hung, switched off, and points at nothing much. Two in the first room and one in the next, where there is
  // room for them.
  function spares(room: PlanRoom) {
    for (let k = 0; k < SPARES[room.index]; k += 1) {
      const by = (n: number) => lot(hand + 31 * room.index + 7 * k, n);
      const from = RAIL_OFFSET + 0.5;
      const places = wallsOf(room).flatMap((wall) => {
        const p: Place = { o: [wall.ox, 0, wall.oz], x: [wall.dx, 0, wall.dz], y: [0, 1, 0], z: [wall.nx, 0, wall.nz] };
        const many = Math.max(0, Math.floor((wall.length - 2 * from) / 0.23) + 1);
        return Array.from({ length: many }, (_, i) => ({ p, at: placeIn(p, from + 0.23 * i, room.h - 0.21, RAIL_OFFSET) })).filter(({ at }) => hangsFree(room, at, p.z, HEADS_APART) && clearOf(boxes, at, p.x) === 0);
      });
      if (places.length === 0) return;
      const { p, at } = places[Math.floor(places.length * (0.5 + 0.4999 * by(1)))];
      heads.push({ room: room.index, at, way: p.z });
      const aim = unit(add(add(times(p.x, 0.35 * by(2)), [0, -1, 0]), times(p.z, -0.25 - 0.3 * by(3))));
      const { a, from: light } = buildHead(room, p, at, aim, spots.length, null);
      spots.push({ at: light, aim, side: a, wide: [0.4, 0.4], power: 0, work: -1, cut: 0, warm: 0 });
    }
  }

  // The lamp as a thing, where it hangs and as it points. `work`: which one it lights, -1 for one that lights the wall alone, null for one that is switched off: the glass in that is dark. Told back: the way across it, the
  // way up it, and where its light starts.
  function buildHead(room: PlanRoom, p: Place, at: Triple, aim: Triple, lamp: number, work: number | null) {
    const over = at[1];
    const top = room.h - RAIL_HIGH;
    const steep = -aim[1];
    const joint = over + Math.min(HEAD_RADIUS / Math.max(Math.sqrt(1 - steep * steep), 1e-3), HEAD_BACK / Math.max(steep, 1e-3));
    const q: Place = { ...p, o: [at[0], 0, at[2]] };
    const w = (RAIL_WIDE - 0.004) / 2;
    box(q, "metal", [-0.055, 0.055], [top - 0.026, top], [-w, w], FINE.small, ["x-", "x+", "y-", "z-", "z+"]);
    box(q, "metal", [-0.006, 0.006], [joint - 0.003, top - 0.026], [-0.006, 0.006], FINE.small, ["x-", "x+", "z-", "z+"]);
    box(q, "metal", [-0.02, 0.02], [joint - 0.009, joint + 0.009], [-0.01, 0.01], FINE.small);
    // The head, a cylinder of sixteen sides, open in front down to its lens.
    const a = unit(cross(aim, [0, 1, 0]));
    const head: Place = { o: at, x: a, y: cross(aim, a), z: aim };
    const { front, back, lens, bore } = HEAD;
    // Every part of it says which lamp it is of: the shader makes it round, and draws what is turned into it, by where that lamp hangs and points.
    const mine = HEADS.from + HEADS.each * lamp;
    const disc = (z: number, r: number, stuff: Stuff, hole: number, faces: 1 | -1, more: Partial<Sheet> = {}) =>
      sheet(stuff, placeIn(head, -faces * r, -r, z), times(head.x, faces * 2 * r), times(head.y, 2 * r), stuff === "metal" ? FINE.small : 0, { cut: { kind: "disc", hole }, at: [mine + 17, 0, 0, 0], ...more });
    const tube = (r: number, z: Pair, inwards: boolean) => {
      const sides = 16;
      for (let k = 0; k < sides; k += 1) {
        const [f, g] = [(k / sides) * 2 * Math.PI, ((k + 1) / sides) * 2 * Math.PI];
        const [from, to] = [placeIn(head, r * Math.cos(f), r * Math.sin(f), z[0]), placeIn(head, r * Math.cos(g), r * Math.sin(g), z[0])];
        const edge = add(to, times(from, -1));
        sheet("metal", inwards ? to : from, inwards ? times(edge, -1) : edge, times(aim, z[1] - z[0]), FINE.small, { at: [mine + k, z[0], 1, z[1] - z[0]] });
      }
    };
    tube(HEAD_RADIUS, [back, front], false);
    tube(bore, [lens, front], true);
    disc(front, HEAD_RADIUS, "metal", bore / HEAD_RADIUS, 1);
    disc(back, HEAD_RADIUS, "metal", 0, -1);
    if (work === null) disc(lens, bore, "rubber", 0, 1);
    else disc(lens, bore, "lens", 0, 1, { seenOnly: true, work });
    return { a, up: head.y, from: add(at, times(aim, HEAD.light)) };
  }

  // What no real room is without: a smoke detector and an air slot overhead, sockets by the floor, a switch by the doorway and a small box
  // that keeps an eye on how damp the air is. Each only where nothing hangs.
  function fittings(room: PlanRoom) {
    const top: Place = { o: [room.cx, room.h, room.cz], x: [1, 0, 0], y: [0, 0, 1], z: [0, -1, 0] };
    // So far beside the opening, but where the lamps' rail runs right there, as in the narrowest rooms: then half way to it.
    const [edge] = roofOf(room).half, rail = room.x / 2 - RAIL_OFFSET, usual = edge + 0.4;
    const clear = Math.abs(rail - usual) < SMOKE[0][0] + RAIL_WIDE / 2 + 0.01 ? (edge + rail) / 2 : usual;
    drum({ ...top, o: placeIn(top, clear, room.z * 0.13, 0) }, SMOKE);
    // A camera in the corner to the left of whoever comes in, or to their right where the pipes are in that one: a white foot and its dark dome.
    const corner: Pair = [0.62 - room.x / 2, 0.62 - room.z / 2];
    drum({ ...top, o: placeIn(top, isClear(boxes, placeIn(top, ...corner, 0), 0.15) ? corner[0] : -corner[0], corner[1], 0) }, [[0.056, 0, 0.016], [0.044, 0.016, 0.032], [0.031, 0.032, 0.043]], "rubber");
    const slot: Place = { ...top, o: placeIn(top, -clear, 0, 0) };
    // Where the beam runs along the opening it lies over that.
    if (isClear(boxes, slot.o, 0.1)) {
      box(slot, "plate", [-0.036, 0.036], [-0.62, 0.62], [0, 0.003], FINE.small, ["x-", "x+", "y-", "y+", "z+"]);
      touches.push({ o: placeIn(slot, -0.036, -0.62, 0), u: times(slot.x, 0.072), v: times(slot.y, 1.24) });
      for (const x of [-0.017, 0.017]) sheet("slot", placeIn(slot, x - 0.0085, -0.6, 0.0033), times(slot.x, 0.017), times(slot.y, 1.2), 0);
    }

    const walls = wallsOf(room);
    const opened = (wall: Wall) => passage !== null && wall.dz === 0 && (Math.abs(wall.oz - passage.south) < 1e-6 || Math.abs(wall.oz - passage.north) < 1e-6);
    const on = (wall: Wall, s: number, y: number): Place => ({ o: [wall.ox + wall.dx * s, y, wall.oz + wall.dz * s], x: [wall.dx, 0, wall.dz], y: [0, 1, 0], z: [wall.nx, 0, wall.nz] });
    const leaf = room.index === 0 ? leafOf(plan, choices.plaques) : null;
    const free = (wall: Wall, s: number, y: number) =>
      !(leaf && leaf.wall.name === wall.name && Math.abs(s - leaf.at) < LEAF.wide / 2 + LEAF.frame + 0.12) &&
      isClear(boxes, on(wall, s, y).o, 0.2) &&
      plan.placements.every((q) => {
        if (q.room !== room.index || q.nx !== wall.nx || q.nz !== wall.nz) return true;
        const aside = (q.x - wall.ox) * wall.dx + (q.z - wall.oz) * wall.dz - s;
        const label = plaquePlace(choices.plaques, q.w, q.h, q.y, CARD.high, q.rows);
        // The label's own place, with room for a sold work's sticker over it or under it.
        const read = Math.abs(aside + label.x) - PLAQUE.wide / 2 > 0.15 || Math.abs(q.y + label.y - y) - CARD.high / 2 > 0.12;
        return read && (Math.abs(aside) - q.w / 2 > 0.42 || Math.abs(q.y - y) - q.h / 2 > 0.2);
      });
    // Whoever screwed it on had no level at hand: it hangs up to half a degree askew, and the sign, put up from a ladder, by a little more.
    const askew = (straight: Place, kind: number): Place => {
      const own = lot(Math.round(100 * (straight.o[0] + 3 * straight.o[2])), kind);
      const turn = kind === PLATES.wayOut ? (own < 0 ? -1 : 1) * (0.007 + 0.005 * Math.abs(own)) : 0.009 * own;
      return { ...straight, x: unit(add(straight.x, times(straight.y, turn))), y: unit(add(straight.y, times(straight.x, -turn))) };
    };
    // A plate's own pattern is told from its middle, ten metres off for each kind: the shader draws its sockets or its rocker by it.
    const plate = (straight: Place, half: Pair, deep: number, kind: number) => {
      const at = askew(straight, kind), [w, h] = half;
      box(at, "plate", [-w, w], [-h, h], [0, deep], FINE.small, ["x-", "x+", "y-", "y+"]);
      sheet("plate", placeIn(at, -w, -h, deep), times(at.x, 2 * w), times(at.y, 2 * h), FINE.card, { at: [10 * kind - w, -h, 2 * w, 2 * h] });
      touches.push({ o: placeIn(at, -w, -h, 0), u: times(at.x, 2 * w), v: times(at.y, 2 * h) });
    };
    const first = (wall: Wall, places: readonly number[], y: number) => {
      const [from, to] = builtStretch(plan, room, wall);
      return places.find((s) => s > from + 0.2 && s < to - 0.2 && free(wall, s, y));
    };
    if (leaf) {
      serviceDoor(on(leaf.wall, leaf.at, 0), leaf.hinge);
      const front = on(leaf.wall, leaf.at - leaf.hinge * (LEAF.wide / 2 - LEAF.in), LEAF.lever);
      doorHandle({ ...front, o: placeIn(front, 0, 0, -LEAF.back) }, leaf.hinge);
      wayOut(askew(on(leaf.wall, leaf.at, LEAF.high + LEAF.frame + SIGN.over + SIGN.half[1]), PLATES.wayOut));
    }
    const sockets: Triple[] = [];
    walls.forEach((wall, k) => {
      if (allGlass(plan, room, wall.name)) return;
      const end = wall.length;
      if (opened(wall)) {
        const s = first(wall, [end / 2 + passage!.x / 2 + 0.17, end / 2 - passage!.x / 2 - 0.17], 1.05);
        if (s !== undefined) plate(on(wall, s, 1.05), [0.0405, 0.0405], 0.009, PLATES.switch);
        return;
      }
      if (k % 2 === 1 || !passage) {
        // Where a corner is of glass one of its two walls has its socket beside the last post.
        const [from, to] = builtStretch(plan, room, wall), post = k % 2 === 0 ? [] : to < end ? [to - 0.46] : from > 0 ? [from + 0.46] : [];
        // Nobody lays a cable to both sides of one corner: a wall's socket keeps away from those of the walls beside it.
        const alone = (s: number) => { const { o } = on(wall, s, 0.3); return sockets.every(([x, , z]) => Math.hypot(x - o[0], z - o[2]) > 2); };
        const s = first(wall, [...post, ...(k % 4 < 2 ? [end - 0.75, 0.75, end / 2] : [0.6, end - 0.6, end / 2])].filter(alone), 0.3);
        if (s !== undefined) {
          sockets.push(on(wall, s, 0.3).o);
          plate(on(wall, s, 0.3), [0.076, 0.0405], 0.009, PLATES.socket);
        }
      } else climate(wall, [0.34, end - 0.34]);
    });
    // A single room has one of them, on the wall that whoever comes in looks at if there is a place near its corners, or else beside those.
    if (!passage) {
      const [west, north, east] = walls, off = 0.34;
      for (const [wall, places] of [[north, [north.length - off, off]], [west, [west.length - off]], [east, [off]]] as const) if (!allGlass(plan, room, wall.name) && climate(wall, places)) break;
    }
    function climate(wall: Wall, places: readonly number[]): boolean {
      const s = first(wall, places, CLIMATE.high);
      if (s !== undefined) plate(on(wall, s, CLIMATE.high), CLIMATE.half, CLIMATE.deep, PLATES.climate);
      return s !== undefined;
    }
  }

  // The sign over the service door, from the middle of its pane on the wall. It hangs where there is a door, and nowhere else.
  function wayOut(p: Place) {
    const [w, h] = SIGN.half, { high, deep, out } = SIGN.box, front = SIGN.off + SIGN.thick, mine = 10 * PLATES.wayOut;
    // Its box says so too, on the other side: its plastic is as old as the pane's.
    box(p, "plate", [-w - out, w + out], [h, h + high], [0, deep], FINE.small, ["x-", "x+", "y-", "y+", "z+"], { at: [mine - 4, 0, 0, 0] });
    touches.push({ o: placeIn(p, -w - out, h, 0), u: times(p.x, 2 * (w + out)), v: times(p.y, high) });
    // The pane's own edges say that they are of it, but no part of its picture.
    box(p, "plate", [-w, w], [-h, h], [SIGN.off, front], FINE.small, ["x-", "x+", "y-"], { at: [mine + 4, 0, 0, 0] });
    sheet("plate", placeIn(p, -w, -h, front), times(p.x, 2 * w), times(p.y, 2 * h), FINE.card, { at: [mine - w, -h, 2 * w, 2 * h] });
  }

  // The door's own pieces, from the foot of its leaf's middle: all of them are painted with the wall, and drawn by where they stand (`doorNear` in `glsl/door.ts`).
  function serviceDoor(p: Place, hinge: number) {
    const { back, air, proud } = LEAF;
    const [w, h, broad, high] = [LEAF.wide / 2, LEAF.high, LEAF.wide / 2 + LEAF.frame, LEAF.high + LEAF.frame];
    const part = (o: Triple, u: Triple, v: Triple, fine: number) => sheet("wall", o, u, v, fine);
    const deep = times(p.z, proud + back);
    // The leaf has its light closer where it changes most: in the shade along the frame, and behind the handle.
    const lever = -hinge * (w - LEAF.in), spans = (at: number, to: number, long_: number): Pair => [Math.min(at, to) / long_, Math.max(at, to) / long_];
    part(placeIn(p, -w, air, -back), times(p.x, 2 * w), times(p.y, h - air), FINE.wall).near = {
      s: [[0, 0.05 / LEAF.wide], [1 - 0.05 / LEAF.wide, 1], spans(w + lever - hinge * 0.05, w + lever + hinge * (HANDLE.long + 0.05), LEAF.wide)],
      t: [[1 - 0.05 / (h - air), 1], spans(LEAF.lever - 0.17, LEAF.lever + 0.05, h - air)], fine: FINE.shade,
    };
    // The frame: on either side of the leaf its face, the side towards the leaf and the one towards the wall; and the same over it.
    for (const s of [-1, 1]) {
      part(placeIn(p, s < 0 ? -broad : w, 0, proud), times(p.x, LEAF.frame), times(p.y, high), FINE.card);
      part(placeIn(p, s * w, 0, s < 0 ? proud : -back), times(deep, s), times(p.y, h), FINE.small);
      part(placeIn(p, s * broad, 0, s < 0 ? 0 : proud), times(p.z, -s * proud), times(p.y, high), FINE.small);
    }
    part(placeIn(p, -w, h, proud), times(p.x, 2 * w), times(p.y, LEAF.frame), FINE.card);
    part(placeIn(p, -w, h, -back), times(p.x, 2 * w), deep, FINE.small);
    part(placeIn(p, -broad, high, proud), times(p.x, 2 * broad), times(p.z, -proud), FINE.small);
    // The floor goes on up to the leaf. Under that there is only the dark of a store room.
    const [a, b] = [placeIn(p, -w, 0, 0), placeIn(p, w, 0, -back)];
    const [west, east, north, south] = [Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[2], b[2]), Math.max(a[2], b[2])];
    sheet("floor", [west, 0, south], [east - west, 0, 0], [0, 0, north - south], FINE.floor, { at: [west, south, east - west, north - south] });
    sheet("gap", placeIn(p, -w, 0, -back), times(p.x, 2 * w), times(p.z, -back), 0);
    sheet("gap", placeIn(p, -w, 0, -2 * back), times(p.x, 2 * w), times(p.y, 2 * air), 0);
    touches.push({ o: placeIn(p, -broad, 0, 0), u: times(p.x, 2 * broad), v: times(p.y, high) });
    // Its hinges stand on the seam between leaf and frame.
    for (const y of [PIN.from, h - PIN.from]) {
      const { round, half } = PIN, foot: Place = { o: placeIn(p, hinge * (w + PIN.out), y, proud + PIN.before), x: p.z, y: p.x, z: p.y };
      ring(foot, round, [-half, half], 8, "plate", { at: [10 * LEVER + 10, 0, 0, 0] });
      for (const side of [-1, 1])
        sheet("plate", placeIn(foot, -side * round, -round, side * half), times(foot.x, 2 * side * round), times(foot.y, 2 * round), FINE.small, { cut: { kind: "disc", hole: 0 }, at: [10 * LEVER + 10, 0, 0, 0] });
    }
  }

  // Its handle, from where its neck stands on the leaf, the bar running to the side `s`: flat strips, which the shader makes round (`turns` in `photo-shaders.ts`),
  // and the lock in its lower plate is drawn (`plateNear` in `glsl/paint.ts`).
  function doorHandle(p: Place, s: number) {
    const { round, off, long: reach, bend, ends, plate, thick, lock } = HANDLE;
    for (const y of [0, -lock]) {
      const at: Place = { ...p, o: placeIn(p, 0, y, 0) }, [u, v] = [times(p.x, 2 * plate), times(p.y, 2 * plate)];
      ring(at, plate, [0, thick], 16, "plate", { at: [10 * LEVER, 2, 0, 0] });
      sheet("plate", placeIn(at, -plate, -plate, thick), u, v, FINE.card, { cut: { kind: "disc", hole: 0 }, at: [10 * LEVER - plate, y - plate, 2 * plate, 2 * plate] });
      touches.push({ o: placeIn(at, -plate, -plate, 0), u, v });
    }
    // A length of the bar: its middle, which of its sides lies outside of the bend, and half of how long it is.
    const rod = (x: number, z: number, [a, b]: Pair, half: number, lean = 0) => {
      const out = add(times(p.x, a), times(p.z, b));
      ring({ o: placeIn(p, x, 0, z), x: out, y: p.y, z: cross(out, p.y) }, round, [-half, half], 8, "plate", { at: [10 * LEVER, 1, 0, 0] }, lean);
    };
    const low = off - bend, part = Math.PI / 16, far = bend * Math.cos(part), half = bend * Math.sin(part);
    rod(0, (thick + low) / 2, [-s, 0], (low - thick) / 2);
    rod((s * reach) / 2, off, [0, 1], reach / 2 - bend);
    rod(s * reach, (ends + low) / 2, [s, 0], (low - ends) / 2);
    // Each bend in four parts.
    for (const k of [1, 3, 5, 7]) {
      const [c, d] = [Math.cos(k * part), Math.sin(k * part)];
      rod(s * (bend - far * c), low + far * d, [-s * c, d], half, Math.tan(part));
      rod(s * (reach - bend + far * d), low + far * c, [s * d, c], half, Math.tan(part));
    }
    // Its end is a round that keeps within the eight sides of the bar.
    const end = round * Math.cos(2 * part);
    sheet("plate", placeIn(p, s * reach + end, -end, ends), times(p.x, -2 * end), times(p.y, 2 * end), FINE.small, { cut: { kind: "disc", hole: 0 }, at: [10 * LEVER, 1, 0, 0] });
  }

  // The round side of something, from z[0] to z[1] in a place of its own, out of so many flat strips. As a part of a bend it is longer on the side of its x: `lean` tells by how much for every metre.
  function ring(p: Place, r: number, [z0, z1]: Pair, sides: number, stuff: Stuff, more: Partial<Sheet> = {}, lean = 0) {
    for (let k = 0; k < sides; k += 1) {
      const [f, g] = [(k / sides) * 2 * Math.PI, ((k + 1) / sides) * 2 * Math.PI], over = lean * r * Math.max(Math.cos(f), Math.cos(g));
      const from = placeIn(p, r * Math.cos(f), r * Math.sin(f), z0 - over);
      sheet(stuff, from, add(placeIn(p, r * Math.cos(g), r * Math.sin(g), z0 - over), times(from, -1)), times(p.z, z1 - z0 + 2 * over), FINE.small, more);
    }
  }

  // Something round on the ceiling or a wall, in steps: each so wide, from so far out to so far. `upper`: what it is made of over its foot.
  function drum(p: Place, steps: Triple[], upper: Stuff = "plate") {
    steps.forEach(([r, z0, z1], i) => {
      const stuff = i > 0 ? upper : "plate";
      ring(p, r, [z0, z1], 16, stuff);
      sheet(stuff, placeIn(p, -r, -r, z1), times(p.x, 2 * r), times(p.y, 2 * r), FINE.small, { cut: { kind: "disc", hole: i + 1 < steps.length ? steps[i + 1][0] / r : 0 } });
    });
    const [r] = steps[0];
    touches.push({ o: placeIn(p, -r, -r, 0), u: times(p.x, 2 * r), v: times(p.y, 2 * r) });
  }
}

/** A sheet that only stops light. */
function plain(stuff: Stuff, o: Triple, u: Triple, v: Triple): Sheet {
  return { stuff, o, u, v, at: [0, 0, 1, 1], work: -1, fine: 0 };
}

/** The same sheet read the other way round: its two edges change places, and it still faces the way it did. */
function turnSheet(sheet: Sheet) {
  const { o, u, v } = sheet;
  sheet.o = add(o, u);
  sheet.u = v;
  sheet.v = times(u, -1);
  sheet.at = [sheet.at[0], sheet.at[1], long(sheet.u), long(sheet.v)];
}

/** Stretches of an edge put together where they meet, kept between 0 and 1. */
export function joined(parts: readonly Pair[]): Pair[] {
  const made: Pair[] = [];
  for (const [from, to] of [...parts].sort((a, b) => a[0] - b[0])) {
    const [a, b] = [Math.max(0, from), Math.min(1, to)];
    if (b <= a) continue;
    const last = made[made.length - 1];
    if (last && a <= last[1] + 0.03) last[1] = Math.max(last[1], b);
    else made.push([a, b]);
  }
  return made;
}
