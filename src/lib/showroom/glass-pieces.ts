// The room's glass on the garden as solid things (D1080): the window walls and the corner windows with their frames, their panes and the
// blinds before them, as the same flat sheets the rest of the room is made of (`solid.ts`). Every measure is the ordinary look's own
// (`room-build.ts`), so the two looks show one room. Pure arithmetic: no three.js and no page.

import type { HangingPlan, PlanRoom, Wall } from "./hanging";
import { BLIND, CORNER_BLIND, WINDOW } from "./options";
import type { BlindKey, Pair, Triple } from "./options";

/** What the glass needs of the owner's choices beside the plan: whether blinds hang before the window walls and before the corner windows, and how far each kind is turned. */
export interface BlindsAsked { blinds?: BlindKey; blindTurn?: number; cornerBlinds?: BlindKey; cornerBlindTurn?: number }

/**
 * A row of blinds before a stretch of glass: how far inside it they hang, where along it the first slat's middle is and how far on the next,
 * how many there are, how far they are turned from standing square to the glass and each a little beside that (`own`), how high they reach,
 * from where to where their rail runs, and where along it the wand hangs that turns them.
 */
export interface GlassRow { inside: number; first: number; pitch: number; count: number; turn: number; own: number[]; top: number; rail: Pair; wand: number }
/**
 * One flat stretch of glass from the floor to the ceiling: where it starts on the floor, the way it runs and the way out, how long and how
 * high it is, and what stands in it: each bar's middle along it, how wide and how deep it is. `panes`: from where to where each pane goes.
 */
export interface Glass { room: number; corner: boolean; o: Triple; along: Triple; out: Triple; long: number; high: number; bars: { at: number; wide: number; deep: number }[]; panes: Pair[]; row: GlassRow | null }

/** How deep the sill lies across the glass. */
export const SILL_DEEP = WINDOW.deep + 0.07;
/** The cloth of a slat is so thick: its two faces lie apart by it, or a ray could not say which of them it met. */
const CLOTH = 0.001;
/** A slat's pattern is told across it from its middle, the next slat's so much further on: the shader knows by it which slat it is, and where on it. */
export const SLAT_STEP = 0.25;
/** The edge of the glass where two panes meet with no post between them. */
const JOINT_WIDE = 0.012;
/** How many samples of light a metre is given: of a frame, which is as good as black; of a rail; of a slat down its length, and across it, where its neighbours shade it. */
const FINE = { frame: 14, rail: 24, slat: 9, across: 70 };

// A slat hangs a little off its neighbours, each by a number of its own (`room-build.ts`).
const chance = (n: number) => {
  const far = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return far - Math.floor(far);
};
/** How far the slats are turned from standing square to the glass, for a slider from 0 to 1 (`room-glass.ts`). */
export const slatTurn = (share: number): number => ((Math.min(1, Math.max(0, share)) * 2 - 1) * BLIND.most * Math.PI) / 180;

function rowOf(from: number, to: number, rail: Pair, share: number, seed: number, high: number): GlassRow {
  const count = Math.max(2, Math.round((to - from) / BLIND.apart));
  const pitch = (to - from) / count;
  const turn = slatTurn(share);
  // Shut, they press on one another and line up.
  const loose = 0.25 + 0.75 * Math.cos(turn) ** 2;
  const own = Array.from({ length: count }, (_, k) => (chance(seed + k) + chance(seed + k + 0.37) - 1) * BLIND.twist * loose);
  return { inside: BLIND.inside, first: from + pitch / 2, pitch, count, turn, own, top: high - BLIND.rail + 0.002, rail, wand: to - 0.07 };
}

/** Every stretch of glass a plan has, with the blinds before it. The second room's stand as the first room's do in a mirror across the passage. */
export function glassOf(plan: Pick<HangingPlan, "windows" | "corners">, asked: BlindsAsked = {}): Glass[] {
  const made: Glass[] = [];
  const turnsAt = (room: number) => plan.corners.some((corner) => corner.room === room && corner.side === "east");
  for (const { room, x, z0, z1, h } of plan.windows) {
    const long = z1 - z0;
    // An odd number of panes: the garden's long axis is looked down through glass, not into a bar.
    const panes = Math.max(3, 2 * Math.round((long / WINDOW.pane - 1) / 2) + 1);
    const every = long / panes;
    // Where the glass goes on round the corner there is no post at the wall's outer end: glass meets glass.
    const posts = panes + (turnsAt(room) ? 0 : 1);
    made.push({
      room,
      corner: false,
      o: [x, 0, room === 0 ? z0 : z1],
      along: [0, 0, room === 0 ? 1 : -1],
      out: [1, 0, 0],
      long,
      high: h,
      bars: Array.from({ length: posts }, (_, k) => ({ at: k * every, wide: k === 0 || k === panes ? 2 * WINDOW.wide : WINDOW.wide, deep: WINDOW.deep })),
      panes: Array.from({ length: panes }, (_, k): Pair => [k * every, (k + 1) * every]),
      row: asked.blinds === "vertical" ? rowOf(0, long, [0.002, long - 0.002], asked.blindTurn ?? 0, 0, h) : null,
    });
  }
  plan.corners.forEach(({ room, x, z, sign, end, wide, h, flank }, c) => {
    const far = wide + CORNER_BLIND.past;
    const bars = [{ at: wide / 2, wide: 0.7 * WINDOW.wide, deep: 0.8 * WINDOW.deep }, { at: wide, wide: 2 * WINDOW.wide, deep: WINDOW.deep }];
    // Where two rows meet in the corner one runs to it, and the other stops short of that one's slats. A rail runs on to the wall, or to the rail it meets.
    const row = (whole: boolean, seed: number) =>
      asked.cornerBlinds === "vertical" ? rowOf(whole ? CORNER_BLIND.clear : CORNER_BLIND.short, far, [whole ? 0 : BLIND.inside + BLIND.railWide / 2, far], asked.cornerBlindTurn ?? 0, seed, h) : null;
    const pane = (along: Triple, out: Triple, whole: boolean, seed: number) =>
      made.push({ room, corner: true, o: [x, 0, z], along, out, long: wide, high: h, bars, panes: [[0, wide / 2], [wide / 2, wide]], row: row(whole, seed) });
    pane([sign, 0, 0], [0, 0, end], flank, 100 + c * 40);
    if (flank) pane([0, 0, -end], [-sign, 0, 0], false, 120 + c * 40);
  });
  return made;
}

/** Whether one of a room's walls is a window from end to end. */
export const allGlass = (plan: Pick<HangingPlan, "windows">, room: Pick<PlanRoom, "index">, wall: Wall["name"]): boolean => wall === "east" && plan.windows.some((pane) => pane.room === room.index);

/** A sheet of the glass and what stands in it, as `solid.ts` lays its own. */
export interface GlassSheet { stuff: "window" | "joint" | "metal" | "blind" | "plate"; o: Triple; u: Triple; v: Triple; fine: number; at?: [number, number, number, number]; near?: { s: Pair[]; t: Pair[]; fine: number }; seenOnly?: true }
interface Flat { o: Triple; u: Triple; v: Triple }
type GlassSide = "in" | "out" | "from" | "to" | "over" | "under";
type GlassBox = (stuff: GlassSheet["stuff"], along: Pair, up: Pair, out: Pair, sides: readonly GlassSide[], fine: number, more?: Partial<GlassSheet>) => void;

const times = (a: Triple, k: number): Triple => [a[0] * k, a[1] * k, a[2] * k];
const plus = (a: Triple, b: Triple): Triple => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** A place in a stretch of glass: so far along it, so high, and so far out from it. */
const placeAt = (g: Glass, s: number, y: number, out: number): Triple => [g.o[0] + g.along[0] * s + g.out[0] * out, y, g.o[2] + g.along[2] * s + g.out[2] * out];

/** All that stands in the glass as flat sheets, and where it lies against the floor and the ceiling. */
export function glassSheets(glasses: readonly Glass[]): { sheets: GlassSheet[]; touches: Flat[] } {
  const sheets: GlassSheet[] = [];
  const touches: Flat[] = [];
  for (const g of glasses) {
    // A sheet is seen from the side its two edges turn to. One that runs along the glass and then up is seen from the room, or from outside.
    const inwards = g.along[2] * g.out[0] - g.along[0] * g.out[2] > 0;
    /** A box in the glass: from where to where along it, up, and out. Only the sides somebody can see. */
    const box: GlassBox = (stuff, [a, b], [low, high], [near, far], sides, fine, more = {}) => {
      const up: Triple = [0, high - low, 0];
      for (const side of sides) {
        if (side === "in" || side === "out") {
          const [p, q] = (side === "in") === inwards ? [a, b] : [b, a];
          sheets.push({ stuff, o: placeAt(g, p, low, side === "in" ? near : far), u: times(g.along, q - p), v: up, fine, ...more });
        } else if (side === "from" || side === "to") {
          const [p, q] = (side === "to") === inwards ? [near, far] : [far, near];
          sheets.push({ stuff, o: placeAt(g, side === "from" ? a : b, low, p), u: times(g.out, q - p), v: up, fine, ...more });
        } else {
          const [p, q] = (side === "under") === inwards ? [far, near] : [near, far];
          sheets.push({ stuff, o: placeAt(g, a, side === "over" ? high : low, p), u: times(g.along, b - a), v: times(g.out, q - p), fine, ...more });
        }
      }
    };
    const { sill, head, deep } = WINDOW;
    for (const pane of g.panes) box("window", pane, [0, g.high], [0, 0], ["in"], 0, { seenOnly: true });
    box("metal", [0, g.long], [0, sill], [-SILL_DEEP / 2, SILL_DEEP / 2], ["in", "out", "over"], FINE.frame);
    box("metal", [0, g.long], [g.high - head, g.high], [-deep / 2, deep / 2], ["in", "out", "under"], FINE.frame);
    touches.push({ o: placeAt(g, 0, 0, -SILL_DEEP / 2), u: times(g.along, g.long), v: times(g.out, SILL_DEEP / 2) }, { o: placeAt(g, 0, g.high, -deep / 2), u: times(g.along, g.long), v: times(g.out, deep / 2) });
    for (const bar of g.bars) {
      const across: Pair = [bar.at - bar.wide / 2, bar.at + bar.wide / 2];
      // At the end of a window wall half of the post is in the wall beside it. A corner window's stands half before the plaster, from the floor to the ceiling.
      const last = bar.at > g.long - 1e-6;
      const inWall = g.corner ? null : bar.at < 1e-6 ? "from" : last ? "to" : null;
      box("metal", across, g.corner && last ? [0, g.high] : [sill, g.high - head], [-bar.deep / 2, bar.deep / 2], (["in", "out", "from", "to"] as const).filter((side) => side !== inWall), FINE.frame);
    }
    if (g.row) hangBlinds(g, g.row, box);
  }
  joints(glasses, sheets);
  return { sheets, touches };

  function hangBlinds(g: Glass, row: GlassRow, box: GlassBox) {
    const [line, low, half] = [-row.inside, BLIND.foot, BLIND.wide / 2];
    const up: Triple = [0, row.top - low, 0];
    for (let k = 0; k < row.count; k += 1) {
      const turn = row.turn + row.own[k];
      // The way its width runs, towards the glass when it stands open, and the way its first face looks: along the row when it does.
      const across = plus(times(g.out, Math.cos(turn)), times(g.along, Math.sin(turn)));
      const face = plus(times(g.along, Math.cos(turn)), times(g.out, -Math.sin(turn)));
      const middle = placeAt(g, row.first + k * row.pitch, low, line);
      const place = SLAT_STEP * (k + 0.5);
      /** An upright strip of it, seen from the side `way` points to. Its pattern goes on from one face to the other: a place on the cloth has one, from whichever side it is seen. */
      const strip = (from: Triple, along: Triple, way: Triple, pattern: Pair, more: Partial<GlassSheet>) => {
        const right = along[2] * way[0] - along[0] * way[2] < 0;
        const [a, b] = right ? pattern : [pattern[1], pattern[0]];
        sheets.push({ stuff: "blind", o: right ? from : plus(from, along), u: right ? along : times(along, -1), v: up, fine: FINE.slat, at: [a, 0, b - a, up[1]], ...more });
      };
      const wide = times(across, 2 * half);
      for (const side of [1, -1]) {
        strip(plus(plus(middle, times(across, -half)), times(face, (side * CLOTH) / 2)), wide, times(face, side), [place - half, place + half], { near: { s: [[0, 1]], t: [], fine: FINE.across } });
        // Its cut edge is as thick as the cloth.
        strip(plus(plus(middle, times(across, side * half)), times(face, -CLOTH / 2)), times(face, CLOTH), times(across, side), [place + side * half, place + side * half], {});
      }
    }
    const rail: Pair = [line - BLIND.railWide / 2, line + BLIND.railWide / 2];
    // The shader draws sockets and switches by where a plate's pattern is told from: a rail has none.
    const bare = { at: [0, 0, 0, 0] as [number, number, number, number] };
    box("plate", row.rail, [g.high - BLIND.rail, g.high], rail, ["in", "out", "from", "to", "under"], FINE.rail, bare);
    touches.push({ o: placeAt(g, row.rail[0], g.high, rail[0]), u: times(g.along, row.rail[1] - row.rail[0]), v: times(g.out, BLIND.railWide) });
    const drop = Math.min(1.5, g.high * 0.4);
    box("plate", [row.wand - 0.0045, row.wand + 0.0045], [g.high - BLIND.rail - drop, g.high - BLIND.rail], [line - 0.0545, line - 0.0455], ["in", "out", "from", "to", "under"], FINE.rail, bare);
  }
}

/** Where two panes meet there is only the glass's own edge. */
function joints(glasses: readonly Glass[], sheets: GlassSheet[]) {
  const ends = glasses.flatMap((g) => [0, g.long].map((s) => ({ g, p: placeAt(g, s, 0, 0) })));
  ends.forEach(({ g, p }, i) => {
    if (!ends.some((other, k) => k > i && other.g !== g && Math.hypot(other.p[0] - p[0], other.p[2] - p[2]) < 1e-6)) return;
    const [w, low, high] = [JOINT_WIDE / 2, WINDOW.sill, g.high - WINDOW.head - WINDOW.sill];
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) sheets.push({ stuff: "joint", o: [p[0] + w * (x - z), low, p[2] + w * (z + x)], u: [2 * w * z, 0, -2 * w * x], v: [0, high, 0], fine: 0, seenOnly: true });
  });
}
