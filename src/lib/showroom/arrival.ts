// Where a visitor comes in, and what they see first (D1080).
//
// Only in a drawing does anybody begin in the middle of a room, square to its far wall: people come in at a corner, or along a wall, and look across. And a picture of a room is
// taken for a photograph or not by what fills it. Eight judges a picture believed a room seen from across it, with its roof window overhead and a strip of floor at the foot,
// far more often than a work from near by. So no place is written down here. Whatever hangs, a visitor is tried in every corner and along every wall, looking into each of the
// others, and comes in where the picture is best.
// Pure arithmetic in metres, as the hanging plan is.

import { HANGING, lensFor } from "./hanging";
import type { HangingPlan, HungWork, LookOut, PlanRoom, Point } from "./hanging";
import { LEAF, leavesOf } from "./leaf";
import type { Leaf } from "./leaf";
import { NAME, openingIn } from "./options";
import type { PlaqueKey } from "./options";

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
/** The edge that runs round the ceiling hangs so far under it, as `solid.ts` builds it. */
export const CEILING_EDGE = 0.23;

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
export function whole(plan: Rooms, room: PlanRoom, at: LookOut, screen: Screen, p: HungWork): boolean {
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

const ALONG = Array.from({ length: 21 }, (_, i) => i / 20 - 0.5);
/**
 * Whether a work stands behind the label with more than a sliver of it: with a seventh of its width. Told from its lower edge, as nothing of a work is lower in the picture. What the
 * picture's edge cuts off does not count.
 */
function behind(plan: Rooms, room: PlanRoom, at: LookOut, screen: Screen, p: HungWork): boolean {
  if ((at.x - p.x) * p.nx + (at.z - p.z) * p.nz <= 0) return false;
  const label = labelOn(screen), gate = p.room === room.index ? null : plan.passage, from = screen.height - label.high - 8;
  const foot = (end: number) => placeOf(at, screen, label.down, p.x + end * p.w * p.nz, p.y - p.h / 2, p.z - end * p.w * p.nx);
  if ([-0.5, 0.5].every((end) => (foot(end)?.[1] ?? Infinity) <= from)) return false; // the edge is a straight line in the picture: over the label with both its ends
  return ALONG.filter((end) => {
    const place = foot(end), [x, z] = [p.x + end * p.w * p.nz, p.z - end * p.w * p.nx];
    if (!place || place[1] <= from || place[0] < 0 || place[0] > label.wide + 8) return false;
    return !gate || [gate.south, gate.north].every((wall) => Math.abs(at.x + ((x - at.x) * (wall - at.z)) / (z - at.z)) <= gate.x / 2);
  }).length > 2;
}

/** How much of the picture's width the service door takes: nothing where it is not all in it, or where the label hides its lever. */
export function doorway(at: LookOut, screen: Screen, { wall, at: along }: Leaf): number {
  if ((at.x - wall.ox) * wall.nx + (at.z - wall.oz) * wall.nz <= 0) return 0;
  const label = labelOn(screen);
  const across = [-0.5, 0.5].map((end) => {
    const place = placeOf(at, screen, label.down, wall.ox + wall.dx * (along + end * LEAF.wide), LEAF.lever, wall.oz + wall.dz * (along + end * LEAF.wide));
    return place && shown(place, screen, label, 0) ? place[0] : null;
  });
  return across[0] === null || across[1] === null ? 0 : Math.abs(across[1] - across[0]) / screen.width;
}

/** How high up and how far along the store's name is looked for in a picture. */
const LETTERS = { ups: [NAME.high, ...NAME.reach], ends: Array.from({ length: 9 }, (_, i) => i / 8 - 0.5) };
/**
 * Whether any of the store's name is in the picture; `low`: also over a label whose words fit in one line, which is 21 points lower. The name stands on
 * the wall a visitor comes in by, the first room's south one, where no work hangs.
 */
export function named(plan: Rooms, room: PlanRoom, at: LookOut, screen: Screen, low: boolean, { ups, ends } = LETTERS): boolean {
  if (room.index !== 0 || plan.placements.some((p) => p.room === 0 && p.run === "south")) return false;
  const label = labelOn(screen), high = low && label.high !== 153 ? label.high - 21 : label.high;
  return ups.some((up) =>
    ends.some((part) => {
      const place = placeOf(at, screen, label.down, room.cx + part * NAME.wide(room), up, room.cz + room.z / 2);
      return place !== null && shown(place, screen, { ...label, high }, 0);
    }),
  );
}

/** How much of a work the label stands before, as a share of it: told from 81 places on it. */
export function covered(plan: Rooms, room: PlanRoom, at: LookOut, screen: Screen, p: HungWork): number {
  if ((at.x - p.x) * p.nx + (at.z - p.z) * p.nz <= 0) return 0;
  const label = labelOn(screen), gate = p.room === room.index ? null : plan.passage, ninths = Array.from({ length: 9 }, (_, i) => (i + 0.5) / 9 - 0.5);
  return ninths.flatMap((end) => ninths.map((side) => {
    const [x, z] = [p.x + end * p.w * p.nz, p.z - end * p.w * p.nx], place = placeOf(at, screen, label.down, x, p.y + side * p.h, z);
    return place && place[0] >= 0 && place[0] <= Math.min(label.wide, screen.width) && place[1] > screen.height - label.high && place[1] <= screen.height &&
      (!gate || [gate.south, gate.north].every((wall) => Math.abs(at.x + ((x - at.x) * (wall - at.z)) / (z - at.z)) <= gate.x / 2));
  })).filter(Boolean).length / 81;
}

/** What fills the picture of somebody who stands in `room` and looks that way. */
export function filled(plan: Rooms, room: PlanRoom, at: LookOut, screen: Screen): Filled {
  const label = labelOn(screen);
  const corner = label.wide < screen.width;
  const high = corner ? screen.height : screen.height - label.high;
  const all: Filled = { works: 0, whole: [], first: 0, roof: 0, ceiling: 0, floor: 0, corner: false, way: 0, reveal: 0, glass: 0, near: Infinity };
  const seen = new Map<HungWork, number>();
  const part = 1 / (COLUMNS * high), middle = screen.height / 2 + label.down;
  const sin = Math.sin(at.yaw), cos = Math.cos(at.yaw), lift = Math.sin(at.pitch), on = Math.cos(at.pitch);
  // One strip after another, without a list or an object for each: a search looks at ten thousand of them before the page may draw.
  let i = 0, dx = 0, dz = 0, ahead = 1; // the strip, which way it runs over the floor, and how far ahead a metre along it goes
  let off = 0, x = 0, z = 0, run = ""; // the wall it ends at: how far off, where, and which
  /** How far down the picture something `up` metres high is, that stands so many metres `away` in this strip. */
  const down = (up: number, away: number) => {
    const rise = up - HANGING.eyeHeight, before = away * ahead;
    return between(middle - (screen.focal * (rise * on - before * lift)) / Math.max(0.01, before * on + rise * lift), 0, high);
  };
  const toWall = (inside: PlanRoom) => {
    const tx = (inside.cx + (Math.sign(dx) * inside.x) / 2 - at.x) / dx, tz = (inside.cz + (Math.sign(dz) * inside.z) / 2 - at.z) / dz;
    off = Math.min(tx, tz);
    x = at.x + dx * off;
    z = at.z + dz * off;
    run = tx < tz ? (dx > 0 ? "east" : "west") : dz > 0 ? "south" : "north";
  };
  const works = (inside: PlanRoom) => {
    for (const p of plan.placements) {
      if (p.room !== inside.index || p.run !== run || Math.abs(p.nx === 0 ? x - p.x : z - p.z) > p.w / 2) continue;
      const top = down(p.y + p.h / 2, off), foot = down(p.y - p.h / 2, off);
      const under = corner && (i / COLUMNS) * screen.width < label.wide ? Math.max(0, foot - Math.max(top, screen.height - label.high)) : 0;
      seen.set(p, (seen.get(p) ?? 0) + (foot - top - under) * part);
    }
  };
  const gate = plan.passage, other = plan.rooms[1 - room.index], through = room.index === 0 ? "north" : "south";
  let last = ""; // the wall seen in the strip before
  const open = openingIn(room);
  for (i = 0; i < COLUMNS; i += 1) {
    const aside = (((i + 0.5) / COLUMNS - 0.5) * screen.width) / screen.focal;
    ahead = 1 / Math.sqrt(1 + aside * aside);
    dx = ahead * (aside * cos - sin);
    dz = -ahead * (cos + aside * sin);
    toWall(room);
    const foot = down(0, off);
    if (last !== "" && run !== last && high - foot > 0.01 * high) all.corner = true;
    last = run;
    all.near = Math.min(all.near, off);
    all.ceiling += down(room.h - CEILING_EDGE, off) * part;
    // The strip runs under the opening from here to there.
    const ax = (room.cx - at.x) / dx, az = (room.cz - at.z) / dz, rx = Math.abs(open[0] / dx), rz = Math.abs(open[1] / dz);
    const near = Math.max(0.05, ax - rx, az - rz), far = Math.min(ax + rx, az + rz);
    if (far > near) all.roof += (down(room.h, far) - down(room.h, near)) * part;

    if (gate && other && run === through && Math.abs(x) < gate.x / 2) {
      const end = ((room.index === 0 ? gate.north : gate.south) - at.z) / dz;
      const opening = (foot - down(gate.h, off)) * part;
      if (Math.abs(at.x + dx * end) < gate.x / 2) {
        all.way += opening;
        toWall(other);
        works(other);
      } else all.reveal += opening;
      continue;
    }
    all.floor += (high - foot) * part;
    if (plan.windows.some((one) => one.room === room.index && run === "east") || plan.corners.some((one) => one.room === room.index && Math.hypot(x - one.x, z - one.z) < one.wide)) all.glass += 1 / COLUMNS;
    else works(room);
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

export const full = (share: number, from: number) => between(share / from, 0, 1); // a thing counts in full from so much of it on
/**
 * What a picture is worth without the service door: whole works in it, as many as the place allows, large where it can be and never like a stamp on a far wall; the roof window over them; a
 * strip of floor, and a corner of the room that stands on it; walls far enough off to be a room, and seen aslant (`aslant`: by how much, in radians); the way through to another room.
 * Against it are much glass or ceiling, and a passage's sides from near, which are boards and nothing else.
 */
export function worth(f: Filled, aslant: number): number {
  return 3 * (1 - 0.6 ** f.whole.length) + 6 * full(f.first, 0.0025) + 0.8 * full(f.first, 0.025) + 1.2 * full(f.works, 0.08) +
    2 * full(f.roof, 0.1) + 0.8 * full(f.floor, 0.025) + (f.corner ? 0.3 : 0) + full(f.near - 2, 3) + full(aslant, 0.35) + 0.5 * full(f.way - f.reveal, 0.06) -
    12 * Math.max(0, f.roof - 0.2) - 8 * Math.max(0, f.ceiling - 0.45) - 4 * Math.max(0, f.floor - 0.3) - 4 * f.reveal - 2 * f.glass;
}
/** What the service door adds, seen whole and at a twentieth of the picture's width: as much as the roof window. The more of a real room's plain things, the less a drawing. */
const DOOR = 2;

/** How far across the picture the corner a visitor looks into stands; every other one of these is enough to plan the door by. */
export const ACROSS = Array.from({ length: 17 }, (_, i) => 0.1 + i / 20);
const FEWER = ACROSS.filter((_, i) => i % 2 === 0);
/** So far aslant, in radians, whoever comes in sees every wall: fifteen degrees. */
const ASLANT = Math.PI / 12;
/** So much less far up, in radians, a visitor looks where a picture asks for it, one after another: down to level, and to a little under it where no other picture will do. */
const LOWER = Array.from({ length: 10 }, (_, i) => i / 50);
const LOWEST = -0.05;

/** Where somebody may come in to a room, the corners they may look into, how they look from the one to the other (`across`: how far across the picture it stands), and their last resort. */
export function looksIn(plan: Rooms, room: PlanRoom, screen: Screen, clear: (spot: Point) => Point) {
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => ({ x: room.cx + (x * room.x) / 2, z: room.cz + (z * room.z) / 2 }));
  // Four places along each wall, a metre from it: the last is where the next wall begins.
  const inside = (one: Point) => ({ x: one.x - Math.sign(one.x - room.cx), z: one.z - Math.sign(one.z - room.cz) });
  const spots = corners.flatMap((one, side) => [0, 0.25, 0.5, 0.75].map((part) => {
    const [from, to] = [inside(one), inside(corners[(side + 1) % 4])];
    return clear({ x: from.x + (to.x - from.x) * part, z: from.z + (to.z - from.z) * part });
  }));
  const towards = (spot: Point, into: Point, across: number) => {
    const [dx, dz] = [into.x - spot.x, into.z - spot.z], aside = Math.atan(((2 * across - 1) * screen.width) / 2 / screen.focal), yaw = Math.atan2(-dx, -dz) + aside;
    return { ...spot, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)), pitch: gaze(Math.hypot(dx, dz) * Math.cos(aside), screen) };
  };
  // A very large work may be whole in no picture on a narrow screen: then they see their owner's first from as far off as the room allows, straight before them.
  const lead = plan.placements.filter((p) => p.room === room.index).reduce((a, b) => (b.index < a.index ? b : a)), far = (spot: Point) => Math.hypot(spot.x - lead.x, spot.z - lead.z);
  const last = { ...towards(spots.reduce((a, b) => (far(b) > far(a) ? b : a)), lead, 0.5), lead: lead.index };
  /** Whether a corner is beside them rather than before them. */
  const beside = (spot: Point, into: Point) => Math.hypot(into.x - spot.x, into.z - spot.z) < Math.min(room.x, room.z) * 0.8;
  return { spots, corners, towards, beside, last };
}

/** The room a visitor comes in to: the first that has works. */
export const cameInto = (plan: Rooms): PlanRoom => plan.rooms[plan.placements.length ? Math.min(...plan.placements.map((p) => p.room)) : 0];
/** A room without works is seen from its south wall. */
export const bare = (room: PlanRoom) => ({ x: room.cx, z: room.cz + room.z / 2 - 1.1, yaw: 0, pitch: 0, lead: null });

/**
 * Where a visitor comes in, and the work they see first (`lead`): in the first room that has works. `clear` moves a place off whatever stands on the floor there. `doors` is where the
 * room has its service door, or may have it: for each of them the best place to come in, and what the picture from there is worth.
 */
function comingIn(plan: Rooms, screen: Screen, clear: (spot: Point) => Point, doors: readonly (Leaf | null)[], planning = false): { worth: number; look: LookOut & { lead: number | null } }[] {
  const room = cameInto(plan), here = plan.placements.filter((p) => p.room === room.index);
  if (!here.length) return doors.map(() => ({ worth: 0, look: bare(room) }));
  const { spots, corners, towards, beside, last: resort } = looksIn(plan, room, screen, clear);
  const holds = (look: LookOut) => here.some((p) => whole(plan, room, look, screen, p));
  const hides = (look: LookOut) => plan.placements.some((p) => behind(plan, room, look, screen, p));
  const last = { worth: -100, look: { ...resort, pitch: LOWEST } };
  const best = doors.map(() => last), indoors = room.index === 0; // the door is in the first room
  let least = 9; // how many things rule out the best pictures so far
  // Where every picture with a whole work in it is ruled out, or there is none, those are tried too that hold one only for somebody who looks less far up, or a little down.
  for (const more of planning ? [false] : [false, true]) for (const spot of least > 0 ? spots : []) for (const into of corners) {
    if (beside(spot, into)) continue;
    for (const across of planning ? FEWER : ACROSS) {
      const up = towards(spot, into, across), aslant = Math.abs(Math.asin(Math.sin(2 * up.yaw))) / 2;
      // Three things rule a picture out while there is one without them. A wall seen square on is one.
      let against = Number(aslant < ASLANT);
      if (against > least || !(more || holds(up))) continue;
      // A work behind the label is another: they look up only as far as leaves none there. The door stands where it does whatever the label hides.
      let look: LookOut | null = null, free = planning;
      for (const by of planning ? [0] : LOWER) {
        const one = { ...up, pitch: Math.max(more ? LOWEST : 0, up.pitch - by) };
        if (holds(one)) {
          free ||= !hides(one);
          if (free || !look) look = one;
        }
        if (free || one.pitch === (more ? LOWEST : 0)) break;
      }
      if (!look) continue;
      // The third is the store's name: a picture that cut its letters got 33 of 100, and all eight judges named them.
      against += Number(!free) + Number(named(plan, room, look, screen, !planning));
      if (against > least) continue;
      const seen = filled(plan, room, look, screen);
      const largest = seen.whole.find((p) => p.room === room.index);
      if (!largest) continue;
      if (against < least) best.fill(last);
      least = against;
      // A look less far up may lose the roof window: a picture with it goes before one without. So does the work its owner put first before one that makes as good a picture.
      const found = worth(seen, aslant) + (planning || seen.roof > 0.045 ? 1 : 0) + (seen.whole.some((p) => p.index === 0) ? 0.1 : 0);
      doors.forEach((door, i) => {
        const all = found + (door && indoors ? DOOR * full(doorway(look, screen, door), 0.045) : 0);
        // Of two as good the first, whatever the last digits say: they differ from browser to browser, and the door is where the server had its light worked out.
        if (all > best[i].worth + 1e-6) best[i] = { worth: all, look: { ...look, lead: largest.index } };
      });
    }
  }
  return best;
}

/** For a room whose owner has the photoreal look switched on. The ordinary look's is `ordinaryArrival()`. */
export const arrival = (plan: Rooms, screen: Screen, clear = (spot: Point) => spot, door: Leaf | null = null) => comingIn(plan, screen, clear, [door])[0].look;

/**
 * How somebody looks who walks over the floor to `at` in `room` (none: in the passage): as they did, unless that would end at bare walls. Then they turn as they go, to the nearest work
 * that is whole in their picture from there, or else to the nearest. The garden and the way to the other room are something to see too.
 */
export function lookFrom(plan: Rooms, room: PlanRoom | undefined, at: LookOut, screen: Screen): LookOut {
  const seen = room && filled(plan, room, at, screen);
  if (!seen || seen.works + seen.way + seen.glass > 0.003) return at;
  const off = (p: HungWork) => Math.hypot(p.x - at.x, p.z - at.z);
  const looks = plan.placements.filter((p) => p.room === room.index).sort((a, b) => off(a) - off(b))
    .map((p) => ({ p, look: { ...at, yaw: Math.atan2(at.x - p.x, at.z - p.z), pitch: Math.atan2(p.y - HANGING.eyeHeight, off(p)) } }));
  return (looks.find(({ p, look }) => whole(plan, room, look, screen, p)) ?? looks[0])?.look ?? at;
}

/** The screens the door is planned for: a computer's as its browser leaves it, a narrower one, and a phone's held upright. */
const SCREENS = [[1440, 810], [1200, 800], [390, 844]].map(([width, height]): Screen => ({ width, height, focal: height / 2 / Math.tan((lensFor(width, height) * Math.PI) / 360) }));
const planned = new WeakMap<HangingPlan, Map<PlaqueKey, Leaf | null>>();
/**
 * Where the first room has its service door: of its places (`leavesOf()`) the one that makes the best first pictures on these screens together. It is one place for every screen, as the
 * room's light is worked out with the door in it. A work that is hung there later has its way: then the door is somewhere else, or there is none.
 */
export function leafOf(plan: HangingPlan, plaques: PlaqueKey): Leaf | null {
  const kept = planned.get(plan) ?? new Map<PlaqueKey, Leaf | null>();
  planned.set(plan, kept);
  if (!kept.has(plaques)) {
    const doors = leavesOf(plan, plaques), found = doors.length ? SCREENS.map((screen) => comingIn(plan, screen, (spot) => spot, doors, true)) : [];
    const sums = doors.map((_, i) => found.reduce((sum, best) => sum + best[i].worth, 0));
    // The first of those as good, as above.
    kept.set(plaques, doors.find((_, i) => sums[i] > Math.max(...sums) - 1e-6) ?? null);
  }
  return kept.get(plaques)!;
}
