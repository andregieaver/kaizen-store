// The room as solid things (D1080): every wall, frame, lamp and bench as flat sheets in metres, worked out from the hanging plan alone.
// The photoreal look is made from this one list twice: the tracer (`services/light`) works out how light falls on each sheet, and the
// browser draws the same sheets with that light on them (`photo.ts`). Pure arithmetic: no three.js and no page, so the server can make
// the same room the visitor's browser does.
//
// A sheet is a flat four-sided piece: a corner (`o`) and its two edges (`u` and `v`), seen from the side `u × v` points to. A place on it
// is told as (s, t), each from 0 to 1 along those edges.

import { BARE, builtStretch, FRAMES, matWidth, wallsOf } from "./hanging";
import type { Frame, FrameKey, HangingPlan, HungWork, PlanRoom, Wall } from "./hanging";
import { FRAME_SINK, GLAZING, HEAD_BACK, HEAD_RADIUS, MOUNT_CARD, PASSAGES, PLAQUE, plaquePlace, PROUD, RAIL_HIGH, RAIL_OFFSET, RAIL_WIDE, REVEAL, SEAT_HIGH, WELL_DEEP } from "./options";
import type { Pair, PassageKey, PlaqueKey, RoomBench, Triple } from "./options";

/** What a sheet is made of. The order is the number the shader and the stored room know each by: add at the end, never between. */
export const STUFFS = [
  "wall", // painted plaster
  "ceiling", // the ceiling's plaster, the wells of the roof's glass and the ledge under it
  "floor",
  "gap", // the dark joint where a wall ends just over the floor
  "lacquer", // the passage's black panels
  "slat", // or its oak slats
  "felt", // and the black cloth behind them
  "metal", // rails, lamps and glazing bars: black anodised aluminium
  "rubber", // the gasket between a pane and its bar
  "steel", // the legs of a bench
  "seat", // and its oak seat
  "frame", // a work's frame
  "mount", // the card round a work
  "work", // the work itself
  "side", // a canvas's sides
  "back", // what a visitor never sees: the back of a work
  "strip", // a lit LED strip
  "lens", // a spot's lit lens
  "pane", // the glass in the roof
  "card", // the plaque beside a work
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

/** A spot over a work: where its light leaves it, where it points, and how wide its beam is (the whole angle, in radians). `power` evens out how far off it hangs and how wide it shines. */
export interface SpotLamp { at: Triple; aim: Triple; wide: number; power: number; work: number }
/** A strip of light: its middle, how far it runs (a half of it, as a vector), how wide it is and the way it shines. */
export interface StripLamp { at: Triple; half: Triple; wide: number; way: Triple; group: "strips" | "halo" }
/** The work as the solid room needs it: the size of its picture on the wall, and whether it hangs without the room's frame. */
export interface SolidWork { width: number; height: number; bare: boolean }
export interface SolidChoices { frames: FrameKey; passage: PassageKey; plaques: PlaqueKey }
export interface Solid {
  sheets: Sheet[];
  /** Sheets a little outside the room that only the tracer has: they keep daylight from coming in where two walls meet. */
  shut: Sheet[];
  spots: SpotLamp[];
  strips: StripLamp[];
  /** Where something lies flat against a wall, the floor or the ceiling: no light is worked out for what it covers, so its dark never shows round its edge. */
  touches: Pick<Sheet, "o" | "u" | "v">[];
}

/** How far a work hangs off its wall: the strip behind it lights the wall through this gap. */
export const STAND_OFF = 0.026;
/** The ledge under the ceiling the LED strips lie on: its upper side this far under the ceiling, so thick and so deep. */
export const LEDGE = { under: 0.13, thick: 0.04, deep: 0.075 };
/** The joint where a wall ends over the floor: so high, and so deep into the wall. */
export const JOINT = { high: 0.014, deep: 0.008 };
/** A work's plaque is a card this thick, and this high for its width (`paint.plaques`). */
export const CARD = { thick: 0.003, high: PLAQUE.wide / 1.6 };
/** The passage's oak slats: so wide, so far apart and standing so far off the cloth behind them. */
export const SLAT = { wide: 0.034, gap: 0.014, deep: 0.022 };
/** How far inside a wall's face something behind it ends. */
const INSIDE = 0.005;
/** How many samples of light a metre of each thing is given. */
const FINE = { wall: 46, near: 210, ceiling: 46, well: 46, floor: 84, ledge: 40, lining: 60, frame: 110, work: 150, small: 40, seat: 90, slat: 60, card: 90 };
/** How far round a work its wall is given more light samples: to its left, to its right (its plaque hangs there), over it and under it. */
const NEAR = { left: 0.16, right: 0.33, over: 0.16, under: 0.3 };

const add = (a: Triple, b: Triple): Triple => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const times = (a: Triple, k: number): Triple => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Triple, b: Triple) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Triple, b: Triple): Triple => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const long = (a: Triple): number => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Triple): Triple => times(a, 1 / (long(a) || 1));

/** Three axes at right angles and where they start: a work's own, a bench's, or the room's. */
interface Place { o: Triple; x: Triple; y: Triple; z: Triple }
const ROOM: Place = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
const placeIn = (p: Place, x: number, y: number, z: number): Triple => add(add(p.o, times(p.x, x)), add(times(p.y, y), times(p.z, z)));

type Side = "x-" | "x+" | "y-" | "y+" | "z-" | "z+";
const ALL: Side[] = ["x-", "x+", "y-", "y+", "z-", "z+"];

/** Where the benches stand: down the middle of a single room, or against the wall on either side of a passage, clear of the walk. */
export function benchesOf(plan: Pick<HangingPlan, "rooms" | "passage">): RoomBench[] {
  const [first] = plan.rooms;
  const benches: RoomBench[] = [];
  if (plan.passage) {
    const aside = (first.x + plan.passage.x) / 4;
    for (const [z, out] of [[plan.passage.south, 1], [plan.passage.north, -1]]) {
      for (const x of [-aside, aside]) benches.push({ x, z: z + out * 0.36, turned: true, inTheWay: false });
    }
  } else {
    for (const z of first.z > 13 ? [-first.z / 5, first.z / 5] : [0]) benches.push({ x: first.cx, z: first.cz + z, turned: false, inTheWay: true });
  }
  return benches;
}

/** Whether the photoreal look can show a room as it is planned: not yet one with glass on the garden. */
export const solidReady = (plan: Pick<HangingPlan, "windows" | "corners">): boolean => plan.windows.length === 0 && plan.corners.length === 0;

/** The whole room, as its plan has it. */
export function solidRoom(plan: HangingPlan, works: readonly SolidWork[], choices: SolidChoices): Solid {
  const sheets: Sheet[] = [];
  const shut: Sheet[] = [];
  const spots: SpotLamp[] = [];
  const strips: StripLamp[] = [];
  const touches: Solid["touches"] = [];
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
  for (const room of rooms) {
    buildRoom(room);
    buildCeiling(room);
    buildRails(room);
  }
  if (passage) buildPassage();
  for (const bench of benchesOf(plan)) buildBench(bench);
  plan.placements.forEach(hang);
  return { sheets, shut, spots, strips, touches };

  function buildRoom(room: PlanRoom) {
    for (const wall of wallsOf(room)) {
      const opened = passage !== null && wall.dz === 0 && (Math.abs(wall.oz - passage.south) < 1e-6 || Math.abs(wall.oz - passage.north) < 1e-6);
      const [from, to] = builtStretch(plan, room, wall);
      const n: Triple = [wall.nx, 0, wall.nz];
      const d: Triple = [wall.dx, 0, wall.dz];
      const span = to - from;
      const half = passage ? passage.x / 2 - PROUD : 0;
      // The wall up to the ledge that hides the LED strips, and what is left of it over the ledge.
      const bands: Pair[] = [[JOINT.high, room.h - LEDGE.under - LEDGE.thick], [room.h - LEDGE.under, room.h]];
      bands.forEach(([y0, y1], i) => {
        const high = y1 - y0;
        sheet("wall", [wall.ox + wall.dx * from, y0, wall.oz + wall.dz * from], times(d, span), [0, high, 0], FINE.wall, {
          at: [from, y0, span, high],
          near: i === 0 ? nearWorks(room, wall, from, span, high) : undefined,
          ...(opened && i === 0 ? { cut: { kind: "hole", from: [(wall.length / 2 - half - from) / span, 0], to: [(wall.length / 2 + half - from) / span, (passage!.h - PROUD - y0) / high] } } : {}),
        });
      });
      // The joint at its foot: the dark face a little way in, and the plaster's own underside over it.
      const parts: Pair[] = opened ? [[from, wall.length / 2 - half], [wall.length / 2 + half, to]] : [[from, to]];
      for (const [a, b] of parts) {
        const foot: Triple = [wall.ox + wall.dx * (a - JOINT.deep), 0, wall.oz + wall.dz * (a - JOINT.deep)];
        const run = times(d, b - a + 2 * JOINT.deep);
        sheet("gap", add(foot, times(n, -JOINT.deep)), run, [0, JOINT.high, 0], 0);
        sheet("gap", add(add(foot, [0, JOINT.high, 0]), times(n, -JOINT.deep)), run, times(n, JOINT.deep), 0);
      }
      ledge(room, wall, from, to);
      // Behind the wall, for the tracer alone.
      const out = 0.03;
      const behind: Triple = [wall.ox - wall.dx * out - n[0] * out, -0.05, wall.oz - wall.dz * out - n[2] * out];
      const wide = wall.length + 2 * out;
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

  // The stretches of a wall round the works on it, and beside its plaques.
  function nearWorks(room: PlanRoom, wall: Wall, from: number, span: number, high: number): Sheet["near"] {
    const on = plan.placements.filter((p) => p.room === room.index && p.nx === wall.nx && p.nz === wall.nz);
    if (on.length === 0) return undefined;
    const right = choices.plaques === "below" ? NEAR.left : NEAR.right;
    const along = (p: HungWork) => (p.x - wall.ox) * wall.dx + (p.z - wall.oz) * wall.dz - from;
    return {
      s: joined(on.map((p): Pair => [(along(p) - p.w / 2 - NEAR.left) / span, (along(p) + p.w / 2 + right) / span])),
      t: joined(on.map((p): Pair => [(p.y - p.h / 2 - NEAR.under - JOINT.high) / high, (p.y + p.h / 2 + NEAR.over - JOINT.high) / high])),
      fine: FINE.near,
    };
  }

  // The plaster ledge under the ceiling with a strip lying on it, out of sight: what is seen is the light it throws up the wall and over the ceiling.
  function ledge(room: PlanRoom, wall: Wall, from: number, to: number) {
    const p: Place = { o: [wall.ox + wall.dx * from, room.h - LEDGE.under - LEDGE.thick, wall.oz + wall.dz * from], x: [wall.dx, 0, wall.dz], y: [0, 1, 0], z: [wall.nx, 0, wall.nz] };
    const span = to - from;
    // In a corner one ledge runs through and the other ends against it; the front of neither goes on behind the other.
    const end = wall.dz === 0 ? LEDGE.deep : 0;
    box(p, "ceiling", [LEDGE.deep, span - LEDGE.deep], [0, LEDGE.thick], [0, LEDGE.deep], FINE.ledge, ["z+"]);
    box(p, "ceiling", [end, span - end], [0, LEDGE.thick], [0, LEDGE.deep], FINE.ledge, ["y-", "y+"]);
    strips.push({ at: placeIn(p, span / 2, LEDGE.thick + 0.006, 0.03), half: times(p.x, span / 2 - 0.05), wide: 0.012, way: [0, 1, 0], group: "strips" });
  }

  function buildCeiling(room: PlanRoom) {
    const [hx, hz] = [room.x / 2, room.z / 2];
    const a = room.x * 0.18;
    const b = room.z * 0.31;
    const top = room.h + WELL_DEEP;
    sheet("ceiling", [room.cx - hx, room.h, room.cz - hz], [room.x, 0, 0], [0, 0, room.z], FINE.ceiling, {
      at: [room.cx - hx, room.cz - hz, room.x, room.z],
      cut: { kind: "hole", from: [0.32, 0.19], to: [0.68, 0.81] },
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
    // The glazing: T-bars of black metal under the glass, with the gasket showing on both sides of each (`shapes.ts`).
    const { stem, deep, slim, flange, plate, gasket, rubber, edge } = GLAZING;
    const glass = top + 0.004;
    const bar = (x: number, z: number, run: number, alongDepth: boolean, hangs: number, wide = stem, lip = flange, seal = gasket) => {
      const part = (across: number, high: number, upper: number, stuff: Stuff, fine: number, sides: readonly Side[]) => {
        const [sx, sz] = alongDepth ? [across / 2, run / 2] : [run / 2, across / 2];
        box(p, stuff, [x - sx, x + sx], [upper - high, upper], [z - sz, z + sz], fine, sides);
      };
      const flanks: readonly Side[] = alongDepth ? ["y-", "x-", "x+"] : ["y-", "z-", "z+"];
      part(seal, rubber, glass, "rubber", 0, ["y-"]);
      part(lip, plate, glass - rubber, "metal", FINE.small, flanks);
      part(wide, hangs - rubber - plate, glass - rubber - plate, "metal", FINE.small, flanks);
    };
    for (const side of [-1, 1]) {
      bar(side * (a - edge / 2), 0, 2 * b, true, deep, edge, edge + 0.006, edge + 0.024);
      bar(0, side * (b - edge / 2), 2 * a, false, deep, edge, edge + 0.006, edge + 0.024);
    }
    bar(0, 0, 2 * b, true, slim);
    const panes = Math.max(4, Math.round((room.z * 0.62) / 1.3));
    for (let k = 1; k < panes; k += 1) bar(0, -b + (k * 2 * b) / panes, 2 * a, false, deep);
    // Over the ceiling and round the well, for the tracer alone.
    const out = 0.04;
    shut.push({ ...plain("back", placeIn(p, -hx - 0.1, room.h + 0.02, -hz - 0.1), [room.x + 0.2, 0, 0], [0, 0, room.z + 0.2]), cut: { kind: "hole", from: [(hx + 0.1 - a - out / 2) / (room.x + 0.2), (hz + 0.1 - b - out / 2) / (room.z + 0.2)], to: [(hx + 0.1 + a + out / 2) / (room.x + 0.2), (hz + 0.1 + b + out / 2) / (room.z + 0.2)] } });
    for (const s of [-1, 1]) {
      shut.push(plain("back", placeIn(p, s * (a + out), room.h, -b - out), [0, 0, 2 * (b + out)], [0, WELL_DEEP, 0]));
      shut.push(plain("back", placeIn(p, -a - out, room.h, s * (b + out)), [2 * (a + out), 0, 0], [0, WELL_DEEP, 0]));
    }
  }

  // The lamp rail: a rectangle under the ceiling, the same way in from every wall.
  function buildRails(room: PlanRoom) {
    const p: Place = { ...ROOM, o: [room.cx, 0, room.cz] };
    const rx = room.x / 2 - RAIL_OFFSET;
    const rz = room.z / 2 - RAIL_OFFSET;
    const y: Pair = [room.h - RAIL_HIGH, room.h];
    const w = RAIL_WIDE / 2;
    for (const s of [-1, 1]) {
      box(p, "metal", [s * rx - w, s * rx + w], y, [-rz - w, rz + w], FINE.small, ["x-", "x+", "y-", "z-", "z+"]);
      touches.push({ o: placeIn(p, s * rx - w, room.h, -rz - w), u: [RAIL_WIDE, 0, 0], v: [0, 0, 2 * (rz + w)] }, { o: placeIn(p, -rx, room.h, s * rz - w), u: [2 * rx, 0, 0], v: [0, 0, RAIL_WIDE] });
      box(p, "metal", [-rx + w, rx - w], y, [s * rz - w, s * rz + w], FINE.small, ["z-", "z+", "y-"]);
    }
  }

  function buildPassage() {
    const { x, h, south, north, length } = passage!;
    const half = x / 2;
    sheet("floor", [-half, 0, south], [x, 0, 0], [0, 0, -length], FINE.floor, { at: [-half, south, x, -length] });
    // The plaster seen in each doorway before the lining starts: the two sides and the lintel's underside.
    for (const [z, way] of [[south, -1], [north, 1]] as Pair[]) {
      const inner = half - PROUD;
      const [z0, z1] = way < 0 ? [z, z - REVEAL] : [z + REVEAL, z];
      sheet("wall", [-inner, 0, z0], [0, 0, z1 - z0], [0, h - PROUD, 0], FINE.lining);
      sheet("wall", [inner, 0, z1], [0, 0, z0 - z1], [0, h - PROUD, 0], FINE.lining);
      sheet("wall", [-inner, h - PROUD, z1], [2 * inner, 0, 0], [0, 0, z0 - z1], FINE.lining);
    }
    const [z0, z1] = [south - REVEAL, north + REVEAL];
    const run = z0 - z1;
    if (lining === "slats") {
      // The cloth behind them ends inside the walls: one that reached their faces would show through the plaster as a dark thread.
      const [cloth, short] = [length - 2 * INSIDE, INSIDE];
      sheet("felt", [-half - SLAT.deep, 0, south - short], [0, 0, -cloth], [0, h + SLAT.deep, 0], 20);
      sheet("felt", [half + SLAT.deep, 0, north + short], [0, 0, cloth], [0, h + SLAT.deep, 0], 20);
      sheet("felt", [-half - SLAT.deep, h + SLAT.deep, north + short], [x + 2 * SLAT.deep, 0, 0], [0, 0, cloth], 20);
      const count = Math.floor((run + SLAT.gap) / (SLAT.wide + SLAT.gap));
      const spare = (run + SLAT.gap - count * (SLAT.wide + SLAT.gap)) / 2;
      for (let k = 0; k < count; k += 1) {
        const from = z1 + spare + k * (SLAT.wide + SLAT.gap);
        const z: Pair = [from, from + SLAT.wide];
        const place = k * 0.377;
        for (const s of [-1, 1]) {
          const inner: Side = s < 0 ? "x+" : "x-";
          const x01: Pair = s < 0 ? [-half - SLAT.deep, -half] : [half, half + SLAT.deep];
          slat(ROOM, x01, [0, h], z, [inner, "z-", "z+"], place + (s > 0 ? 0.61 : 0));
        }
        slat(ROOM, [-half, half], [h, h + SLAT.deep], z, ["y-", "z-", "z+"], place + 0.29);
      }
    } else {
      sheet("lacquer", [-half, 0, south], [0, 0, -length], [0, h, 0], FINE.lining, { at: [0, 0, length, h] });
      sheet("lacquer", [half, 0, north], [0, 0, length], [0, h, 0], FINE.lining, { at: [0, 0, length, h] });
      sheet("lacquer", [-half, h, north], [x, 0, 0], [0, 0, length], FINE.lining, { at: [0, 0, x, length] });
    }
    // An LED strip in an edge profile along each of the four long edges, turned in at half a right angle.
    const wide = 0.012;
    for (const s of [-1, 1]) {
      for (const up of [false, true]) {
        const y = up ? h : 0;
        const o: Triple = [s * half, up ? y - wide : wide, z0];
        const inwards: Triple = [-s * wide, up ? wide : -wide, 0];
        const back: Triple = [0, 0, -run];
        const flip = s > 0 === up;
        // Turned so that it looks into the passage.
        sheet("strip", flip ? add(o, back) : o, flip ? times(back, -1) : back, inwards, 0, { seenOnly: true });
        strips.push({ at: add(add(o, times(back, 0.5)), add(times(inwards, 0.5), [-s * 0.002, up ? -0.002 : 0.002, 0])), half: times(back, 0.5), wide: wide * Math.SQRT2, way: unit([-s, up ? -1 : 1, 0]), group: "strips" });
      }
    }
    // Round the passage, for the tracer alone.
    const out = 0.03 + SLAT.deep;
    for (const s of [-1, 1]) shut.push(plain("back", [s * (half + out), -0.05, south - 0.001], [0, 0, 0.002 - length], [0, h + out + 0.08, 0]));
    shut.push(plain("back", [-half - out - 0.02, h + out, south - 0.001], [x + 2 * out + 0.04, 0, 0], [0, 0, 0.002 - length]));
    shut.push(plain("back", [-half - out - 0.02, -0.04, south + 0.1], [x + 2 * out + 0.04, 0, 0], [0, 0, -length - 0.2]));
  }

  // One slat of the passage, cut from a place of its own in the veneer. Its grain runs its length: the pattern's first way is along it.
  function slat(p: Place, x: Pair, y: Pair, z: Pair, sides: readonly Side[], place: number) {
    const before = sheets.length;
    box(p, "slat", x, y, z, FINE.slat, sides);
    for (const made of sheets.slice(before)) {
      made.at = [place, 0.83 * place, long(made.u), long(made.v)];
      if (long(made.u) < long(made.v)) turnSheet(made);
    }
  }

  // A bench: an oak seat on two thin steel frames, with a strip of light under it.
  function buildBench(bench: RoomBench) {
    const p: Place = bench.turned ? { o: [bench.x, 0, bench.z], x: [0, 0, 1], y: [0, 1, 0], z: [-1, 0, 0] } : { ...ROOM, o: [bench.x, 0, bench.z] };
    const [a, b] = [0.21, 0.8];
    const y: Pair = [SEAT_HIGH - 0.025, SEAT_HIGH + 0.025];
    // The grain runs the seat's length.
    sheet("seat", placeIn(p, a, y[1], b), times(p.z, -2 * b), times(p.x, -2 * a), FINE.seat, { at: [0.2, 0.1, 2 * b, 2 * a] });
    sheet("seat", placeIn(p, -a, y[0], b), times(p.z, -2 * b), times(p.x, 2 * a), FINE.seat, { at: [0.5, 0.9, 2 * b, 2 * a] });
    box(p, "seat", [-a, a], y, [-b, b], FINE.seat, ["x-", "x+", "z-", "z+"]);
    for (const end of [-0.6, 0.6]) {
      const [n, m]: Pair = [end - 0.013, end + 0.013];
      const steel = (x: Pair, high: Pair, sides: readonly Side[]) => box(p, "steel", x, high, [n, m], FINE.small, sides);
      touches.push({ o: placeIn(p, -0.188, 0, n), u: times(p.x, 0.376), v: times(p.z, m - n) });
      for (const s of [-0.175, 0.175]) steel([s - 0.013, s + 0.013], [0, y[0]], ["x-", "x+", "z-", "z+"]);
      steel([-0.162, 0.162], [0, 0.026], ["y+", "z-", "z+"]);
    }
    const under = y[0] - 0.004;
    sheet("strip", placeIn(p, -0.012, under, 0.74), times(p.z, -1.48), times(p.x, 0.024), 0, { seenOnly: true });
    strips.push({ at: placeIn(p, 0, under - 0.002, 0), half: times(p.z, 0.74), wide: 0.024, way: [0, -1, 0], group: "strips" });
  }

  // A work on its wall: the frame, the card round it, the picture, the strip behind it and the spot over it.
  function hang(placement: HungWork, i: number) {
    const work = works[i];
    const room = rooms[placement.room];
    const frame: Frame = FRAMES[choices.frames];
    const canvas = work.bare || !frame.bar;
    const p: Place = { o: [placement.x, placement.y, placement.z], x: [Math.cos(placement.yaw), 0, -Math.sin(placement.yaw)], y: [0, 1, 0], z: [placement.nx, 0, placement.nz] };
    const mine = { work: i };
    const [w, h] = [placement.w / 2, placement.h / 2];
    const [pw, ph] = [work.width / 2, work.height / 2];
    const picture = (z: number) => sheet("work", placeIn(p, -pw, -ph, z), times(p.x, 2 * pw), [0, 2 * ph, 0], FINE.work, { ...mine, at: [0, 0, 1, 1] });
    if (canvas) {
      // On its stretcher: the picture goes on round its four sides, as a mirror of its own edge.
      const deep = frame.bar ? BARE.depth : frame.depth;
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
      const [z0, z1] = [STAND_OFF, STAND_OFF + frame.depth];
      const sunk = z1 - FRAME_SINK;
      const mat = matWidth(work.width, work.height, frame);
      // Every bar's pattern is told from the work's own middle: the shader finds the mitre by it, and which way the grain runs.
      const bar = (x: Pair, y: Pair) => sheet("frame", placeIn(p, x[0], y[0], z1), times(p.x, x[1] - x[0]), [0, y[1] - y[0], 0], FINE.frame, { ...mine, at: [x[0], y[0], x[1] - x[0], y[1] - y[0]] });
      bar([-w, w], [h - b, h]);
      bar([-w, w], [-h, -h + b]);
      bar([-w, -w + b], [-h + b, h - b]);
      bar([w - b, w], [-h + b, h - b]);
      const flank = (o: Triple, u: Triple, v: Triple, at: Sheet["at"]) => sheet("frame", o, u, v, FINE.frame, { ...mine, at });
      const d = frame.depth;
      // Its outer sides, then the lip down to the glass.
      flank(placeIn(p, -w, -h, z0), times(p.z, d), [0, 2 * h, 0], [-w - d, -h, d, 2 * h]);
      flank(placeIn(p, w, -h, z1), times(p.z, -d), [0, 2 * h, 0], [w, -h, d, 2 * h]);
      flank(placeIn(p, -w, h, z1), times(p.x, 2 * w), times(p.z, -d), [-w, h, 2 * w, d]);
      flank(placeIn(p, -w, -h, z0), times(p.x, 2 * w), times(p.z, d), [-w, -h - d, 2 * w, d]);
      const [iw, ih] = [w - b, h - b];
      const s = FRAME_SINK;
      flank(placeIn(p, -iw, -ih, z1), times(p.z, -s), [0, 2 * ih, 0], [-iw, -ih, s, 2 * ih]);
      flank(placeIn(p, iw, -ih, sunk), times(p.z, s), [0, 2 * ih, 0], [iw - s, -ih, s, 2 * ih]);
      flank(placeIn(p, -iw, ih, sunk), times(p.x, 2 * iw), times(p.z, s), [-iw, ih - s, 2 * iw, s]);
      flank(placeIn(p, -iw, -ih, z1), times(p.x, 2 * iw), times(p.z, -s), [-iw, -ih, 2 * iw, s]);
      if (mat > 0) {
        // The card with its window: one sheet with a hole, and the cut edge that slants down to the work.
        sheet("mount", placeIn(p, -iw, -ih, sunk), times(p.x, 2 * iw), [0, 2 * ih, 0], FINE.frame, {
          ...mine,
          at: [-iw, -ih, 2 * iw, 2 * ih],
          cut: { kind: "hole", from: [(iw - pw - MOUNT_CARD) / (2 * iw), (ih - ph - MOUNT_CARD) / (2 * ih)], to: [(iw + pw + MOUNT_CARD) / (2 * iw), (ih + ph + MOUNT_CARD) / (2 * ih)] },
        });
        const c = MOUNT_CARD;
        const slant = (o: Triple, u: Triple, v: Triple) => sheet("mount", o, u, v, FINE.frame, { ...mine, at: [0, 0, long(u), 0] });
        const deep = sunk - c;
        slant(placeIn(p, -pw - c, -ph - c, sunk), add(times(p.x, c), times(p.z, -c)), [0, 2 * (ph + c), 0]);
        slant(placeIn(p, pw, -ph - c, deep), add(times(p.x, c), times(p.z, c)), [0, 2 * (ph + c), 0]);
        slant(placeIn(p, -pw - c, ph, deep), times(p.x, 2 * (pw + c)), add([0, c, 0], times(p.z, c)));
        slant(placeIn(p, -pw - c, -ph - c, sunk), times(p.x, 2 * (pw + c)), add([0, c, 0], times(p.z, -c)));
        picture(deep);
      } else picture(sunk);
    }
    sheet("back", placeIn(p, w, -h, STAND_OFF), times(p.x, -2 * w), [0, 2 * h, 0], 0, mine);
    const label = plaquePlace(choices.plaques, placement.w, placement.h, placement.y, CARD.high);
    const [cw, ch] = [PLAQUE.wide / 2, CARD.high / 2];
    sheet("card", placeIn(p, label.x - cw, label.y - ch, CARD.thick), times(p.x, 2 * cw), [0, 2 * ch, 0], FINE.card, { ...mine, at: [0, 0, 1, 1] });
    box(p, "card", [label.x - cw, label.x + cw], [label.y - ch, label.y + ch], [0, CARD.thick], FINE.card, ["x-", "x+", "y-", "y+"], { ...mine, at: [0, 0, 0, 0] });
    touches.push({ o: placeIn(p, label.x - cw, label.y - ch, 0), u: times(p.x, 2 * cw), v: [0, 2 * ch, 0] });
    // The strip behind it runs round its back a finger's width in from the edge, shining out and at the wall.
    const inset = Math.min(0.012, w / 4, h / 4);
    const glow = (x: number, y: number, run: Triple, way: Triple) => strips.push({ at: placeIn(p, x, y, STAND_OFF - 0.004), half: run, wide: 0.008, way: unit(add(way, times(p.z, -1))), group: "halo" });
    for (const s of [-1, 1]) {
      glow(s * (w - inset), 0, [0, h - inset, 0], times(p.x, s));
      glow(0, s * (h - inset), times(p.x, w - inset), [0, s, 0]);
    }
    buildSpot(placement, room, i, p);
  }

  // The lamp over a work: an adapter in the rail, a stem and a head turned to the work.
  function buildSpot(placement: HungWork, room: PlanRoom, i: number, p: Place) {
    const over = room.h - 0.21;
    const at = placeIn(p, 0, over - placement.y, RAIL_OFFSET);
    const aim = unit([placement.x - at[0], placement.y - at[1], placement.z - at[2]]);
    const far = Math.hypot(placement.x - at[0], placement.y - at[1], placement.z - at[2]);
    const top = room.h - RAIL_HIGH;
    const steep = -aim[1];
    const joint = over + Math.min(HEAD_RADIUS / Math.max(Math.sqrt(1 - steep * steep), 1e-3), HEAD_BACK / Math.max(steep, 1e-3));
    const q: Place = { ...p, o: [at[0], 0, at[2]] };
    const w = (RAIL_WIDE - 0.004) / 2;
    box(q, "metal", [-0.055, 0.055], [top - 0.026, top], [-w, w], FINE.small, ["x-", "x+", "y-", "z-", "z+"]);
    box(q, "metal", [-0.006, 0.006], [joint - 0.003, top - 0.026], [-0.006, 0.006], 0, ["x-", "x+", "z-", "z+"]);
    box(q, "metal", [-0.02, 0.02], [joint - 0.009, joint + 0.009], [-0.01, 0.01], 0);
    // The head, a cylinder of sixteen sides, open in front down to its lens.
    const a = unit(cross(aim, [0, 1, 0]));
    const head: Place = { o: at, x: a, y: cross(a, aim), z: aim };
    const [front, back, lens] = [0.066, -0.064, 0.036];
    const disc = (z: number, r: number, stuff: Stuff, hole: number, faces: 1 | -1, more: Partial<Sheet> = {}) =>
      sheet(stuff, placeIn(head, -faces * r, -r, z), times(head.x, faces * 2 * r), times(head.y, 2 * r), stuff === "metal" ? FINE.small : 0, { cut: { kind: "disc", hole }, ...more });
    const tube = (r: number, z: Pair, inwards: boolean) => {
      const sides = 16;
      for (let k = 0; k < sides; k += 1) {
        const [f, g] = [(k / sides) * 2 * Math.PI, ((k + 1) / sides) * 2 * Math.PI];
        const [from, to] = [placeIn(head, r * Math.cos(f), r * Math.sin(f), z[0]), placeIn(head, r * Math.cos(g), r * Math.sin(g), z[0])];
        const edge = add(to, times(from, -1));
        // How far round the head the side stands is its pattern's first number: the shader rounds the head's sheen by it.
        sheet("metal", inwards ? to : from, inwards ? times(edge, -1) : edge, times(aim, z[1] - z[0]), FINE.small);
      }
    };
    tube(HEAD_RADIUS, [back, front], false);
    tube(0.0295, [lens, front], true);
    disc(front, HEAD_RADIUS, "metal", 0.0295 / HEAD_RADIUS, 1);
    disc(back, HEAD_RADIUS, "metal", 0, -1);
    disc(lens, 0.0295, "lens", 0, 1, { seenOnly: true, work: i });
    // As wide a beam as takes the whole work in, with soft edges beyond it, and as bright on a large work far off as on a small one near.
    const reach = Math.hypot(placement.w, placement.h) / 2;
    const wide = Math.min(1.75, Math.max(0.7, 2 * Math.atan((reach * 1.45) / far)));
    spots.push({ at: add(at, times(aim, front + 0.004)), aim, wide, power: (far / 2.2) ** 2, work: i });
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
