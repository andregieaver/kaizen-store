// Where a visitor comes in, and what they see first (D1080).
//
// Only in a drawing does anybody begin in the middle of a room, square to its far wall: people come in beside a wall and look along it. And a picture of a room is taken for
// a photograph or not by what fills it: judges believed ours where the roof window was next to nothing in it and the ceiling less than a sixth. So no place is written down
// here. Whatever hangs, a visitor is tried before each work of the room, from either hand, nearer by and further off, more and less aslant, and comes in where the picture is best.
// Pure arithmetic in metres, as the hanging plan is.

import { HANGING, inRoom } from "./hanging";
import type { HangingPlan, HungWork, LookOut, PlanRoom, Point } from "./hanging";

export type Rooms = Pick<HangingPlan, "rooms" | "passage" | "placements" | "windows" | "corners">;
/**
 * The screen a visitor looks through: its size in points, and `focal`, the points for one unit of tangent (half the height over the tangent of half the lens). `corner`: whether
 * the label stands at its left foot, which goes by the whole page where an open panel leaves less of it.
 */
export interface Screen { width: number; height: number; focal: number; corner?: boolean }
/** What a visitor's picture is filled with, each as a share of all that the label leaves free. */
export interface Filled {
  works: number; // in this room and, through the passage, in the other
  first: number; // the work they stand before
  cut: boolean; // whether the edge of the picture or the label takes a piece of that
  sides: boolean; // whether a whole work is seen on the left of the picture and another on the right
  corner: boolean; // whether a corner of the room is in it, down to the floor
  roof: number; // the opening in the ceiling, with its glass and bars
  ceiling: number; // the ceiling, with the edge that runs round it
  floor: number;
  way: number; // the other room, seen through the passage
  beyond: boolean; // whether a work is seen in it
  reveal: number; // the passage's own sides
  glass: number; // windows on the garden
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

/** What fills the picture of somebody who stands in `room` and looks that way, before the work `first`. */
export function filled(plan: Rooms, room: PlanRoom, at: Omit<LookOut, "pitch">, screen: Screen, first?: HungWork): Filled {
  const label = labelOn(screen);
  const corner = label.wide < screen.width;
  const high = corner ? screen.height : screen.height - label.high;
  const all: Filled = { works: 0, first: 0, cut: false, sides: false, corner: false, roof: 0, ceiling: 0, floor: 0, way: 0, beyond: false, reveal: 0, glass: 0 };
  const seen = new Map<HungWork, { share: number; from: number; to: number; whole: boolean }>();
  const hung = new Map<string, HungWork[]>();
  const part = 1 / (COLUMNS * high);
  let before: string | null = null; // the wall seen in the strip before
  for (let i = 0; i < COLUMNS; i += 1) {
    const aside = Math.atan((((i + 0.5) / COLUMNS - 0.5) * screen.width) / screen.focal);
    const [dx, dz] = [-Math.sin(at.yaw - aside), -Math.cos(at.yaw - aside)];
    // How far down the picture something `up` metres high is, that stands `off` metres away in this strip.
    const down = (up: number, off: number) => between(screen.height / 2 + label.down - (screen.focal * (up - HANGING.eyeHeight)) / (off * Math.cos(aside)), 0, high);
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
        const work = seen.get(p) ?? { share: 0, from: i, to: i, whole: i > 0 };
        seen.set(p, { share: work.share + (foot - top - under) * part, from: work.from, to: i, whole: work.whole && under === 0 && (corner || foot < high) && i < COLUMNS - 1 });
      }
    };

    const wall = wallOf(room);
    if (before !== null && wall.run !== before && high - down(0, wall.off) > 0.03 * high) all.corner = true;
    before = wall.run;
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

  const [left, right] = [new Set<HungWork>(), new Set<HungWork>()];
  for (const [p, work] of seen) {
    all.works += work.share;
    all.beyond ||= p.room !== room.index;
    if (p === first) Object.assign(all, { first: work.share, cut: !work.whole });
    if (work.whole && work.from + work.to < 0.84 * COLUMNS) left.add(p);
    if (work.whole && work.from + work.to > 1.16 * COLUMNS) right.add(p);
  }
  all.sides = left.size > 0 && right.size > 0;
  return all;
}

/**
 * A picture's worth: works above all; on either side of it something, a whole work on each or else a corner of the room; floor to stand on; and the way through, on a wide
 * screen where it leads to a work, on an upright one no more than a strip of it at the edge, for beside a work there is no room for a doorway. Less what gives it away: so do
 * a passage's sides, which from near are boards and nothing else. `aslant` is how far from square the first work is seen: square to it a picture is flat, unless a corner is in it.
 */
function worth(f: Filled, aslant: number, upright: boolean): number {
  const through = !upright && f.beyond ? f.way : 0;
  const way = upright ? Math.min(1, f.way / 0.04) * 0.4 - Math.max(0, f.way - 0.1) * 6 : Math.min(1, Math.max(0, through - f.reveal) / 0.1) * 0.6;
  const good =
    Math.min(1, f.works / (upright ? 0.065 : 0.08)) * 2.2 + between((f.works - 0.08) / 0.1, 0, 1) / 2 + Math.min(1, f.first / 0.05) * 0.4 + way +
    (f.sides ? 0.45 : f.corner ? 0.2 : 0) + Math.min(1, f.floor / 0.025) * 0.9;
  const bad =
    Math.max(0, f.roof - 0.008) * 80 + Math.max(0, f.ceiling - 0.152) * 20 + Math.max(0, 0.09 - f.floor - 0.4 * through) * 10 + f.glass * 2 + f.reveal * 4 +
    (f.cut ? 3 : 0) + (f.corner ? 0 : Math.max(0, 0.35 - aslant) * 2) + Math.max(0, aslant - 1.08) * 4;
  return good - bad;
}

/** The places tried before a work: how much of the picture's height it takes, how far from square it is seen, and how far from the picture's side its middle is. */
const TRIED = { wide: { high: [0.36, 0.31, 0.26, 0.2], aslant: [0.6, 0.8, 1], side: [0.14, 0.24, 0.34] }, upright: { high: [0.32, 0.28, 0.24, 0.19], aslant: [0.15, 0.45, 0.62, 0.8], side: [0.28, 0.38, 0.5] } };

/**
 * Where a visitor comes in, and the work they see first (`lead`): in the first room that has works. `clear` moves a place off whatever stands on the floor there. A room
 * without works is seen from its south wall.
 */
export function arrival(plan: Rooms, screen: Screen, clear = (spot: Point) => spot): LookOut & { lead: number | null } {
  const room = plan.rooms[plan.placements.length ? Math.min(...plan.placements.map((p) => p.room)) : 0];
  const half = screen.width / 2 / screen.focal;
  const upright = screen.width < screen.height;
  const tried = upright ? TRIED.upright : TRIED.wide;
  let best: { worth: number; look: LookOut & { lead: number } } | null = null;
  for (const p of plan.placements) {
    if (p.room !== room.index) continue;
    // Past a work a visitor looks on along its wall. Past one beside the passage they may as well look back along it, where the other room is seen.
    const past = plan.passage && p.run === (room.index === 0 ? "north" : "south") ? [1, -1] : [1];
    for (const hand of [1, -1]) {
      const along = { x: hand * p.nz, z: -hand * p.nx }; // the way they look along the wall: to its right, or to its left
      for (const high of tried.high) {
        for (const aslant of tried.aslant) {
          const [square, side] = [Math.cos(aslant), Math.sin(aslant)];
          const off = between(screen.focal * Math.max(p.h / (high * screen.height), (Math.abs(p.y - HANGING.eyeHeight) + p.h / 2) / (0.42 * screen.height), (p.w * square) / (0.7 * screen.width)), 2.2, 6.5);
          const [out, back] = [off * square, off * side];
          const { x, z } = clear(inRoom(p.x + p.nx * out - along.x * back, p.z + p.nz * out - along.z * back, room));
          // From there: how far round from square to the wall the work's middle is, and its nearer edge.
          const [far, away] = [(p.x - x) * along.x + (p.z - z) * along.z, (x - p.x) * p.nx + (z - p.z) * p.nz];
          if (away < 0.9) continue;
          // Of two places as good a visitor has the one with a metre of air round it.
          const close = Math.max(0, 1 - Math.min(room.x / 2 - Math.abs(x - room.cx), room.z / 2 - Math.abs(z - room.cz))) * 0.15;
          const middle = Math.atan2(far, away);
          for (const on of past) {
            const edge = Math.atan2(far - (on * p.w) / 2, away);
            for (const middleAt of tried.side) {
              const turn = on * Math.min(on * middle + Math.atan((1 - 2 * middleAt) * half), on * edge + Math.atan(0.9 * half));
              const to = Math.atan2(p.nx, p.nz) - hand * turn;
              const look = { x, z, yaw: Math.atan2(Math.sin(to), Math.cos(to)), pitch: 0, lead: p.index };
              // The work its owner put first goes before one that makes as good a picture.
              const found = worth(filled(plan, room, look, screen, p), middle, upright) + (p.index === 0 ? 0.1 : 0) - close;
              if (!best || found > best.worth) best = { worth: found, look };
            }
          }
        }
      }
    }
  }
  return best ? best.look : { x: room.cx, z: room.cz + room.z / 2 - 1.1, yaw: 0, pitch: 0, lead: null };
}
