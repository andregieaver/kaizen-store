import { describe, expect, it } from "vitest";

import {
  BARE,
  FRAMES,
  HANGING,
  arrival,
  clearWalk,
  floorAt,
  onFloor,
  outerSize,
  planHanging,
  regionOf,
  roundedPath,
  route,
  sees,
  standpoint,
  walkable,
  wallSegments,
  workAt,
  type FrameKey,
  type Rect,
  type StandView,
  type Standpoint,
} from "./hanging";

/**
 * The hanging plan's promises (D1047), for 10, 20 and 30 works in each frame, in one room and in two joined by a passage: every work is
 * hung, none closer to a corner or to its neighbour than the plan allows, every standpoint is inside its room, nothing is picked through a
 * wall, and every walk stays on the floor and never jerks round.
 */

/** Ten works of mixed sizes in centimetres, upright and lying, as a store's would be. */
const SIZES_CM: readonly [number, number][] = [
  [50, 75],
  [40, 60],
  [60, 90],
  [60, 90],
  [160, 90],
  [80, 120],
  [70, 105],
  [50, 75],
  [40, 60],
  [120, 90],
];

/** A phone held upright and a desktop screen: the focal length in pixels and the part of the screen the wall label leaves free. */
const VIEWS: Record<"phone" | "desktop", StandView> = {
  phone: { focal: 844 / (2 * Math.tan((72 * Math.PI) / 360)), safeWidth: 390 - 28, safeHeight: 844 - 64 - 230 },
  desktop: { focal: 800 / (2 * Math.tan((50 * Math.PI) / 360)), safeWidth: 1280 - 420, safeHeight: 800 - 120 },
};

const inside = (rects: readonly Rect[], x: number, z: number, slack = 1e-6) =>
  rects.some((r) => x >= r.x0 - slack && x <= r.x1 + slack && z >= r.z0 - slack && z <= r.z1 + slack);

/** Everything that is wrong with one hanging, in words; none when it keeps every promise. */
function faults(rooms: 1 | 2, count: number, style: FrameKey): string[] {
  const out: string[] = [];
  const frame = FRAMES[style];
  const items = Array.from({ length: count }, (_, i) => {
    const [w, h] = SIZES_CM[i % SIZES_CM.length];
    return outerSize(w / 100, h / 100, frame);
  });
  const plan = planHanging(items, { rooms });
  const { runs, placements, passage } = plan;
  const first = plan.rooms[0];
  if (plan.rooms.length !== rooms) out.push(`${plan.rooms.length} rooms were planned`);
  if (placements.length !== count || placements.some((p) => !p)) out.push("not every work is hung");

  for (const run of runs) {
    const room = plan.rooms[run.room];
    const onRun = placements.filter((p) => p.room === run.room && p.run === run.name).sort((a, b) => a.s - b.s);
    if (onRun.length !== run.count) out.push(`the ${run.name} wall of room ${run.room + 1} counts ${run.count} works and holds ${onRun.length}`);
    onRun.forEach((p, n) => {
      const left = p.s - p.w / 2;
      const right = p.s + p.w / 2;
      if (left < HANGING.corner - 1e-6 || right > run.length - HANGING.corner + 1e-6) out.push(`work ${p.index} is too near a corner of the ${run.name} wall`);
      if (n > 0) {
        const before = onRun[n - 1];
        const between = left - (before.s + before.w / 2);
        if (between < HANGING.gap - 1e-6) out.push(`works ${before.index} and ${p.index} are ${between.toFixed(2)} m apart`);
        if (before.index > p.index) out.push(`works ${before.index} and ${p.index} hang out of order`);
      }
      if (p.y - p.h / 2 < HANGING.minBottom - 1e-6) out.push(`work ${p.index} hangs too low`);
      if (p.y + p.h / 2 > room.h - 0.3) out.push(`work ${p.index} reaches the ceiling`);
      // The work lies on the wall it is said to hang on.
      const onWall = Math.abs((p.x - room.cx) * p.nx + (p.z - room.cz) * p.nz + (p.nx !== 0 ? room.x : room.z) / 2);
      if (onWall > 1e-6) out.push(`work ${p.index} is ${onWall.toFixed(3)} m off its wall`);
    });
  }

  const floor = walkable(plan);
  const stands: Record<"phone" | "desktop", Standpoint[]> = { phone: [], desktop: [] };
  for (const device of ["phone", "desktop"] as const) {
    for (const p of placements) {
      const room = plan.rooms[p.room];
      const stand = standpoint(p, room, VIEWS[device]);
      stands[device].push(stand);
      if (Math.abs(stand.x - room.cx) > room.x / 2 - HANGING.wallClearance + 1e-6 || Math.abs(stand.z - room.cz) > room.z / 2 - HANGING.wallClearance + 1e-6) {
        out.push(`the ${device} standpoint of work ${p.index} is outside its room`);
      }
      // Looking from the standpoint at the work must land on that work.
      const hit = workAt(plan, stand, { x: stand.tx - stand.x, y: stand.ty - stand.y, z: stand.tz - stand.z });
      if (!hit || hit.index !== p.index) out.push(`looking at work ${p.index} on ${device} lands on ${hit ? hit.index : "nothing"}`);
    }
  }

  const start = arrival(first);
  const down = floorAt(plan, start, { x: 0, y: -0.5, z: -1 });
  if (!down || Math.abs(down.z - (start.z - 3)) > 1e-6) out.push("the floor is not where a downward look lands");
  if (regionOf(plan, start.x, start.z) !== 0) out.push("the visitor does not arrive in the first room");

  // Every walk a visitor is taken on: from the door to each work, from each work to the next, and back.
  for (const device of ["phone", "desktop"] as const) {
    const stops = [start, ...stands[device], stands[device][0], start];
    for (let i = 1; i < stops.length; i += 1) {
      const a = stops[i - 1];
      const b = stops[i];
      const walk = roundedPath([a, ...route(plan, a, b), b]);
      const end = walk.at(walk.length);
      if (Math.hypot(end.x - b.x, end.z - b.z) > 1e-6) out.push("a walk does not end where it should");
      let before = walk.at(0);
      for (let d = 0; d <= walk.length; d += 0.05) {
        const spot = walk.at(d);
        if (!inside(floor, spot.x, spot.z, 0.09)) {
          out.push(`the ${device} walk ${i - 1} to ${i} leaves the floor at ${spot.x.toFixed(2)}, ${spot.z.toFixed(2)}`);
          break;
        }
        if (Math.abs(spot.yaw - before.yaw) > 0.35) {
          out.push(`the ${device} walk ${i - 1} to ${i} jerks round by ${(spot.yaw - before.yaw).toFixed(2)}`);
          break;
        }
        before = spot;
      }
    }
  }

  if (passage) {
    const second = plan.rooms[1];
    // Through a wall nothing is picked: a look from the door at each work of the second room lands on it only where it is in sight.
    for (const p of placements.filter((q) => q.room === 1)) {
      const hit = workAt(plan, start, { x: p.x - start.x, y: p.y - start.y, z: p.z - start.z });
      const open = sees(plan, start, p);
      if (open !== Boolean(hit && hit.index === p.index)) out.push(`work ${p.index} is ${open ? "in sight but not picked" : "picked through a wall"}`);
    }
    if (plan.focal !== null) {
      const p = placements[plan.focal];
      if (Math.abs(p.x) > 1e-6 || p.run !== "north" || p.room !== 1) out.push(`the work on the line of sight (${plan.focal}) is not in the middle of the far wall`);
      if (!sees(plan, start, p)) out.push("the work on the line of sight cannot be seen from the door");
      if (!clearWalk(plan, start, standpoint(p, second, VIEWS.phone))) out.push("the walk from the door to the work on the line of sight is not straight");
    }
    // The floor of the second room is seen through the passage, and not through the wall beside it.
    const through = floorAt(plan, start, { x: 0, y: -start.y, z: second.cz - start.z });
    if (!through || regionOf(plan, through.x, through.z) !== 1) out.push("the second room's floor is not seen through the passage");
    if (floorAt(plan, start, { x: passage.x / 2 + 0.6 - start.x, y: -start.y, z: second.cz - start.z })) out.push("the second room's floor is seen through the wall");
    // A tap outside every wall is brought back onto the floor.
    const back = onFloor(first.x, passage.south - 1, plan);
    if (!inside(floor, back.x, back.z)) out.push("a point outside the walls is not brought back to the floor");
    if (wallSegments(plan).length !== 12) out.push(`${wallSegments(plan).length} walls, not 12`);
  } else if (wallSegments(plan).length !== 4) {
    out.push(`${wallSegments(plan).length} walls, not 4`);
  }
  return out;
}

describe("the hanging plan", () => {
  for (const rooms of [1, 2] as const) {
    for (const count of [10, 20, 30]) {
      for (const style of Object.keys(FRAMES) as FrameKey[]) {
        it(`hangs ${count} works in ${rooms === 1 ? "one room" : "two rooms"}, ${style}`, () => {
          expect(faults(rooms, count, style)).toEqual([]);
        });
      }
    }
  }

  it("hangs a single work, and none", () => {
    const one = planHanging([outerSize(0.5, 0.7, FRAMES.black)]);
    expect(one.placements).toHaveLength(1);
    expect(one.rooms).toHaveLength(1);
    expect(planHanging([]).placements).toEqual([]);
  });

  it("gives a work sold without a frame its own size on the wall, and a framed one its bars and mount besides (D1050)", () => {
    expect(outerSize(0.5, 0.7, BARE)).toEqual({ w: 0.5, h: 0.7 });
    expect(outerSize(0.5, 0.7, FRAMES.black)).toEqual({ w: 0.5 + 2 * FRAMES.black.bar, h: 0.7 + 2 * FRAMES.black.bar });
    expect(outerSize(0.5, 0.7, FRAMES.white).w).toBeGreaterThan(0.5 + 2 * FRAMES.white.bar);
    // It stands off the wall, as a canvas on its stretcher does, and is no choice of the room's.
    expect(BARE.depth).toBeGreaterThan(0);
    expect(Object.values(FRAMES)).not.toContain(BARE);
  });

  it("gives a larger room to more works, never a lower one", () => {
    const sized = (count: number) => planHanging(Array.from({ length: count }, (_, i) => outerSize(SIZES_CM[i % 10][0] / 100, SIZES_CM[i % 10][1] / 100, FRAMES.black))).rooms[0];
    const [ten, thirty] = [sized(10), sized(30)];
    expect(thirty.x * thirty.z).toBeGreaterThan(ten.x * ten.z);
    expect(thirty.h).toBeGreaterThanOrEqual(ten.h);
  });
});
