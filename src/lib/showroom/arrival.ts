// Where a visitor comes in, and what they see first (D1080).
//
// Only in a drawing does anybody begin in the middle of a room, square to its far wall: people come in at a corner, or along a wall, and look across. And a picture of a room is
// taken for a photograph or not by what fills it. Eight judges a picture believed a room seen from across it, with its roof window overhead and a strip of floor at the foot,
// far more often than a work from near by. So no place is written down here. Whatever hangs, a visitor is tried in every corner and along every wall, looking into each of the
// others, and comes in where the picture is best.
// Pure arithmetic in metres, as the hanging plan is.

import { HANGING } from "./hanging";
import type { HangingPlan, HungWork, LookOut, PlanRoom, Point } from "./hanging";
import { LEAF } from "./leaf";
import type { Leaf } from "./leaf";
import { NAME } from "./options";

export type Rooms = Pick<HangingPlan, "rooms" | "passage" | "placements" | "windows" | "corners">;
/**
 * The screen a visitor looks through: its size in points, and `focal`, the points for one unit of tangent (half the height over the tangent of half the lens). `corner`: whether
 * the label stands at its left foot, which goes by the whole page where an open panel leaves less of it.
 */
export interface Screen { width: number; height: number; focal: number; corner?: boolean }
/** What a visitor's picture is filled with, each as a share of all that the label leaves free. */
export interface Filled {
  works: number; // in this room and, through the passage, in the other
  whole: HungWork[]; // those that neither the picture's edge nor the label takes a piece of, the largest first
  first: number; // the largest of these in this room
  roof: number; // the opening in the ceiling, with its glass and bars
  ceiling: number; // the ceiling, that opening in it and the edge that runs round it
  floor: number;
  corner: boolean; // whether a corner of the room is in it, down to the floor
  way: number; // the other room, seen through the passage
  reveal: number; // the passage's own sides
  glass: number; // windows on the garden
  near: number; // how far off the nearest wall in it is, in metres
}

const COLUMNS = 36; // a picture is reckoned in upright strips: a wall's edges run along each nearly straight
/** The ceiling as `solid.ts` builds it: its opening is this part of the room each way from the middle, and the edge that runs round it hangs so far under it. */
export const CEILING = { x: 0.18, z: 0.31, edge: 0.23 };

/**
 * What the label takes as a visitor comes in, in points, and how far down the room is moved to be in the middle of what is left: at the left foot of a wide screen, along the
 * whole foot of any other (`showroom-css.ts`).
 */
function labelOn({ width, height, corner = width >= 900 && width >= height }: Screen) {
  if (corner) return { wide: 390, high: 235, down: 18 };
  const high = width < 560 ? 174 : 153; // its words in two lines, or in one
  return { wide: width, high, down: 25 - high / 2 };
}

const between = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** How far across the picture and how far down it something is, in points: `up` metres over the floor above `x`, `z`. Null for what is not before the visitor. */
function placeOf(at: LookOut, { width, height, focal }: Screen, middle: number, x: number, up: number, z: number): [number, number] | null {
  const [sin, cos, lift, on] = [Math.sin(at.yaw), Math.cos(at.yaw), Math.sin(at.pitch), Math.cos(at.pitch)];
  const [dx, dy, dz] = [x - at.x, up - HANGING.eyeHeight, z - at.z];
  const ahead = -dx * sin - dz * cos, off = ahead * on + dy * lift;
  return off < 0.1 ? null : [width / 2 + (focal * (dx * cos - dz * sin)) / off, height / 2 + middle - (focal * (dy * on - ahead * lift)) / off];
}

/** Whether a place in the picture can be seen: so many points inside its edges, and so many from the label. */
function shown([across, down]: [number, number], { width, height }: Screen, label: { wide: number; high: number }, by: number): boolean {
  return across >= by && across <= width - by && down >= by && down <= height - by && (across >= label.wide + by || down <= height - label.high - by);
}

/** Whether all of a work is in the picture, with a little of its wall, clear of the label and, in the other room, of the passage it is seen through: told from its four corners. */
function whole(plan: Rooms, room: PlanRoom, at: LookOut, screen: Screen, p: HungWork): boolean {
  if ((at.x - p.x) * p.nx + (at.z - p.z) * p.nz <= 0) return false;
  const label = labelOn(screen), gate = p.room === room.index ? null : plan.passage;
  for (const end of [-0.5, 0.5]) {
    const [x, z] = [p.x + end * p.w * p.nz, p.z - end * p.w * p.nx];
    if (gate) for (const wall of [gate.south, gate.north]) if (Math.abs(at.x + ((x - at.x) * (wall - at.z)) / (z - at.z)) > gate.x / 2) return false;
    for (const foot of [-0.5, 0.5]) {
      const place = placeOf(at, screen, label.down, x, p.y + foot * p.h, z);
      if (!place || !shown(place, screen, label, 8)) return false;
    }
  }
  return true;
}

/** How much of the picture's width the service door takes: nothing where it is not all in it, or where the label hides its lever. */
function doorway(at: LookOut, screen: Screen, { wall, at: along }: Leaf): number {
  if ((at.x - wall.ox) * wall.nx + (at.z - wall.oz) * wall.nz <= 0) return 0;
  const label = labelOn(screen);
  const across = [-0.5, 0.5].map((end) => {
    const place = placeOf(at, screen, label.down, wall.ox + wall.dx * (along + end * LEAF.wide), LEAF.lever, wall.oz + wall.dz * (along + end * LEAF.wide));
    return place && shown(place, screen, label, 0) ? place[0] : null;
  });
  return across[0] === null || across[1] === null ? 0 : Math.abs(across[1] - across[0]) / screen.width;
}

/** Whether any of the store's name is in the picture. It stands on the wall a visitor comes in by, the first room's south one, where no work hangs. */
function named(plan: Rooms, room: PlanRoom, at: LookOut, screen: Screen): boolean {
  if (room.index !== 0 || plan.placements.some((p) => p.room === 0 && p.run === "south")) return false;
  const label = labelOn(screen);
  return NAME.reach.some((up) =>
    [-0.5, -0.25, 0, 0.25, 0.5].some((part) => {
      const place = placeOf(at, screen, label.down, room.cx + part * NAME.wide(room), up, room.cz + room.z / 2);
      return place !== null && shown(place, screen, label, 0);
    }),
  );
}

/** What fills the picture of somebody who stands in `room` and looks that way. */
export function filled(plan: Rooms, room: PlanRoom, at: LookOut, screen: Screen): Filled {
  const label = labelOn(screen);
  const corner = label.wide < screen.width;
  const high = corner ? screen.height : screen.height - label.high;
  const all: Filled = { works: 0, whole: [], first: 0, roof: 0, ceiling: 0, floor: 0, corner: false, way: 0, reveal: 0, glass: 0, near: Infinity };
  const seen = new Map<HungWork, number>();
  const hung = new Map<string, HungWork[]>();
  const part = 1 / (COLUMNS * high);
  let before: string | null = null; // the wall seen in the strip before
  for (let i = 0; i < COLUMNS; i += 1) {
    const aside = Math.atan((((i + 0.5) / COLUMNS - 0.5) * screen.width) / screen.focal);
    const [dx, dz] = [-Math.sin(at.yaw - aside), -Math.cos(at.yaw - aside)];
    // How far down the picture something `up` metres high is, that stands `off` metres away in this strip.
    const down = (up: number, off: number) => between(screen.height / 2 + label.down - screen.focal * Math.tan(Math.min(1.5, Math.atan((up - HANGING.eyeHeight) / (off * Math.cos(aside))) - at.pitch)), 0, high);
    const wallOf = ({ cx, cz, x, z }: PlanRoom) => {
      const [tx, tz] = [(cx + (Math.sign(dx) * x) / 2 - at.x) / dx, (cz + (Math.sign(dz) * z) / 2 - at.z) / dz];
      const off = Math.min(tx, tz);
      return { off, x: at.x + dx * off, z: at.z + dz * off, run: tx < tz ? (dx > 0 ? "east" : "west") : dz > 0 ? "south" : "north" };
    };
    const lookAt = (inside: PlanRoom) => {
      const wall = wallOf(inside);
      const key = wall.run + inside.index;
      if (!hung.has(key)) hung.set(key, plan.placements.filter((p) => p.room === inside.index && p.run === wall.run));
      for (const p of hung.get(key)!) {
        if (Math.abs(p.nx === 0 ? wall.x - p.x : wall.z - p.z) > p.w / 2) continue;
        const [top, foot] = [down(p.y + p.h / 2, wall.off), down(p.y - p.h / 2, wall.off)];
        const under = corner && (i / COLUMNS) * screen.width < label.wide ? Math.max(0, foot - Math.max(top, screen.height - label.high)) : 0;
        seen.set(p, (seen.get(p) ?? 0) + (foot - top - under) * part);
      }
    };

    const wall = wallOf(room);
    if (before !== null && wall.run !== before && high - down(0, wall.off) > 0.01 * high) all.corner = true;
    before = wall.run;
    all.near = Math.min(all.near, wall.off);
    all.ceiling += down(room.h - CEILING.edge, wall.off) * part;
    // The strip runs under the opening from here to there.
    const [ax, az] = [(room.cx - at.x) / dx, (room.cz - at.z) / dz];
    const [rx, rz] = [Math.abs((room.x * CEILING.x) / dx), Math.abs((room.z * CEILING.z) / dz)];
    const [near, far] = [Math.max(0.05, ax - rx, az - rz), Math.min(ax + rx, az + rz)];
    if (far > near) all.roof += (down(room.h, far) - down(room.h, near)) * part;

    const gate = plan.passage;
    const other = gate && plan.rooms[1 - room.index];
    if (gate && other && wall.run === (room.index === 0 ? "north" : "south") && Math.abs(wall.x) < gate.x / 2) {
      const end = ((room.index === 0 ? gate.north : gate.south) - at.z) / dz;
      const opening = (down(0, wall.off) - down(gate.h, wall.off)) * part;
      if (Math.abs(at.x + dx * end) < gate.x / 2) {
        all.way += opening;
        lookAt(other);
      } else all.reveal += opening;
      continue;
    }
    all.floor += (high - down(0, wall.off)) * part;
    const pane = plan.windows.some((one) => one.room === room.index && wall.run === "east") || plan.corners.some((one) => one.room === room.index && Math.hypot(wall.x - one.x, wall.z - one.z) < one.wide);
    if (pane) all.glass += 1 / COLUMNS;
    else lookAt(room);
  }

  for (const share of seen.values()) all.works += share;
  all.whole = [...seen.keys()].filter((p) => whole(plan, room, at, screen, p)).sort((a, b) => seen.get(b)! - seen.get(a)!);
  all.first = Math.max(0, ...all.whole.filter((p) => p.room === room.index).map((p) => seen.get(p)!));
  return all;
}

/**
 * How far up a visitor looks as they come in, in radians, when the corner they look into is so far off (`far`, in metres along the way they look). Four and a half degrees, and on a
 * wide screen up to eight, until the picture's upper edge is 30 degrees up, where the roof window is. But never so far that the corner's foot and a strip of floor before it are
 * lost. Eight judges a picture gave such a view 71 of 100 on average on a wide screen, a level one 65, one down on the floor 61 and a work from near by 44; on an upright phone 60,
 * 56, 50 and 45, and there less where the roof window was a third of the picture.
 */
export function gaze(far: number, screen: Screen): number {
  const label = labelOn(screen), middle = screen.height / 2 + label.down, high = label.wide < screen.width ? screen.height : screen.height - label.high;
  const [top, foot] = [Math.atan(middle / screen.focal), Math.atan((0.955 * high - middle) / screen.focal)];
  return Math.max(0, Math.min(between(Math.PI / 6 - top, 0.08, 0.14), foot - Math.atan(HANGING.eyeHeight / far)));
}

/**
 * What a picture is worth: whole works in it, as many as the place allows, large where it can be and never like a stamp on a far wall; the roof window over them; a strip of floor, and a
 * corner of the room that stands on it; walls far enough off to be a room, and seen aslant (`aslant`: by how much, in radians); the way through to another room and the service door
 * (`door`: how much of the picture's width that takes). Against it are much glass or ceiling, and a passage's sides from near, which are boards and nothing else.
 */
function worth(f: Filled, aslant: number, door: number): number {
  const full = (share: number, from: number) => between(share / from, 0, 1); // a thing counts in full from so much of it on
  return 3 * (1 - 0.6 ** f.whole.length) + 6 * full(f.first, 0.0025) + 0.8 * full(f.first, 0.025) + 1.2 * full(f.works, 0.08) +
    2 * full(f.roof, 0.1) + 0.8 * full(f.floor, 0.025) + (f.corner ? 0.3 : 0) + full(f.near - 2, 3) + full(aslant, 0.35) + 0.5 * full(f.way - f.reveal, 0.06) + full(door, 0.045) -
    12 * Math.max(0, f.roof - 0.2) - 8 * Math.max(0, f.ceiling - 0.45) - 4 * Math.max(0, f.floor - 0.3) - 4 * f.reveal - 2 * f.glass;
}

/** How far across the picture the corner a visitor looks into stands. */
const ACROSS = Array.from({ length: 17 }, (_, i) => 0.1 + i / 20);

/**
 * Where a visitor comes in, and the work they see first (`lead`): in the first room that has works. `clear` moves a place off whatever stands on the floor there; `door` is where
 * the room has its service door, if it has one. A room without works is seen from its south wall.
 */
export function arrival(plan: Rooms, screen: Screen, clear = (spot: Point) => spot, door: Leaf | null = null): LookOut & { lead: number | null } {
  const room = plan.rooms[plan.placements.length ? Math.min(...plan.placements.map((p) => p.room)) : 0];
  const here = plan.placements.filter((p) => p.room === room.index);
  if (!here.length) return { x: room.cx, z: room.cz + room.z / 2 - 1.1, yaw: 0, pitch: 0, lead: null };
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => ({ x: room.cx + (x * room.x) / 2, z: room.cz + (z * room.z) / 2 }));
  // Four places along each wall, a metre from it: the last is where the next wall begins.
  const inside = (one: Point) => ({ x: one.x - Math.sign(one.x - room.cx), z: one.z - Math.sign(one.z - room.cz) });
  const spots = corners.flatMap((one, side) => [0, 0.25, 0.5, 0.75].map((part) => {
    const [from, to] = [inside(one), inside(corners[(side + 1) % 4])];
    return clear({ x: from.x + (to.x - from.x) * part, z: from.z + (to.z - from.z) * part });
  }));
  /** The look from `spot` that has `into` so far across the picture. */
  const towards = (spot: Point, into: Point, across: number) => {
    const [dx, dz] = [into.x - spot.x, into.z - spot.z], aside = Math.atan(((2 * across - 1) * screen.width) / 2 / screen.focal), yaw = Math.atan2(-dx, -dz) + aside;
    return { ...spot, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)), pitch: gaze(Math.hypot(dx, dz) * Math.cos(aside), screen) };
  };

  // A very large work may be whole in no such picture on a narrow screen: then they see their owner's first from as far off as the room allows, straight before them.
  const lead = here.reduce((a, b) => (b.index < a.index ? b : a)), far = (spot: Point) => Math.hypot(spot.x - lead.x, spot.z - lead.z);
  let best = { worth: -Infinity, look: { ...towards(spots.reduce((a, b) => (far(b) > far(a) ? b : a)), lead, 0.5), lead: lead.index } };
  for (const spot of spots) for (const into of corners) {
    if (Math.hypot(into.x - spot.x, into.z - spot.z) < Math.min(room.x, room.z) * 0.8) continue; // a corner beside them
    for (const across of ACROSS) {
      const look = towards(spot, into, across);
      if (!here.some((p) => whole(plan, room, look, screen, p))) continue;
      const full = filled(plan, room, look, screen);
      const largest = full.whole.find((p) => p.room === room.index);
      if (!largest) continue;
      // The work its owner put first goes before one that makes as good a picture. The store's name stays behind them: where some of it was in the picture, judges named its letters first.
      const base = (full.whole.some((p) => p.index === 0) ? 0.1 : 0) - (named(plan, room, look, screen) ? 2 : 0);
      const found = base + worth(full, Math.abs(Math.asin(Math.sin(2 * look.yaw))) / 2, door ? doorway(look, screen, door) : 0);
      if (found > best.worth) best = { worth: found, look: { ...look, lead: largest.index } };
    }
  }
  return best.look;
}
