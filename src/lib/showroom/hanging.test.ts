import { describe, expect, it } from "vitest";

import {
  BARE,
  BENCH_ASIDE,
  BENCH_BERTH,
  BENCH_CLEAR,
  BENCH_HALF,
  FRAMES,
  HANGING,
  HUNG_CLOSE,
  aroundBenches,
  benchesOf,
  besideBenches,
  builtStretch,
  clearWalk,
  floorAt,
  freeOnRail,
  onRail,
  lensFor,
  lookingOut,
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
  wallsOf,
  workAt,
  type FrameKey,
  type HandLimits,
  type Rect,
  type StandView,
  type Standpoint,
  type Work,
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
const focalOf = (width: number, height: number) => height / (2 * Math.tan((lensFor(width, height) * Math.PI) / 360));
const VIEWS: Record<"phone" | "desktop", StandView> = {
  phone: { focal: focalOf(390, 844), safeWidth: 390 - 28, safeHeight: 844 - 64 - 230 },
  desktop: { focal: focalOf(1280, 800), safeWidth: 1280 - 420, safeHeight: 800 - 120 },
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

  const start = { x: first.cx, y: HANGING.eyeHeight, z: first.cz + first.z / 2 - 1.1 }; // somebody in the middle of its south end
  const down = floorAt(plan, start, { x: 0, y: -0.5, z: -1 });
  if (!down || Math.abs(down.z - (start.z - 2 * HANGING.eyeHeight)) > 1e-6) out.push("the floor is not where a downward look lands");

  // Every walk a visitor is taken on: from there to each work, from each work to the next, and back.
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

describe("the lens", () => {
  it("is one for every wide screen, and sees higher on an upright one the taller that is, up to a phone's (D1080)", () => {
    for (const [width, height] of [[1024, 768], [1280, 800], [1440, 810], [2560, 1080], [844, 390], [800, 800]]) expect(lensFor(width, height)).toBe(42);
    const upright = [[800, 801], [820, 1180], [390, 664], [390, 760], [390, 844]].map(([width, height]) => lensFor(width, height));
    expect(upright).toEqual([...upright].sort((a, b) => a - b));
    expect(upright[0]).toBeCloseTo(42, 1);
    expect(upright.at(-1)).toBe(72);
    expect(lensFor(390, 1000)).toBe(72);
  });
});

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

  it("hangs a room of frameless canvases at the works' own sizes, deeper off the wall than any frame's glass (D1074)", () => {
    expect(FRAMES.canvas.bar).toBe(0);
    expect(outerSize(0.5, 0.7, FRAMES.canvas)).toEqual({ w: 0.5, h: 0.7 });
    expect(outerSize(1.6, 1.1, FRAMES.canvas)).toEqual({ w: 1.6, h: 1.1 });
    // A stretcher is thicker than the 2 cm a single unframed work stands off the wall of a framed room.
    expect(FRAMES.canvas.depth).toBeGreaterThan(BARE.depth);
  });

  it("gives a larger room to more works, never a lower one", () => {
    const sized = (count: number) => planHanging(Array.from({ length: count }, (_, i) => outerSize(SIZES_CM[i % 10][0] / 100, SIZES_CM[i % 10][1] / 100, FRAMES.black))).rooms[0];
    const [ten, thirty] = [sized(10), sized(30)];
    expect(thirty.x * thirty.z).toBeGreaterThan(ten.x * ten.z);
    expect(thirty.h).toBeGreaterThanOrEqual(ten.h);
  });
});

describe("a walk and the benches in its way (D1080)", () => {
  const works = (n: number) => Array.from({ length: n }, () => outerSize(0.6, 0.8, FRAMES.black));
  const one = planHanging(works(8));
  const two = planHanging(works(20), { rooms: 2 });
  const bench = (x: number, z: number) => ({ x, z, inTheWay: true });
  // How far a place is from a bench: from its outline, or less than nothing inside it.
  const off = (p: { x: number; z: number }, stood: { x: number; z: number }) => {
    const [x, z] = [Math.abs(p.x - stood.x) - BENCH_HALF[0], Math.abs(p.z - stood.z) - BENCH_HALF[1]];
    return Math.max(x, z) < 0 ? Math.max(x, z) : Math.hypot(Math.max(0, x), Math.max(0, z));
  };
  const nearest = (way: { x: number; z: number }[], stood: { x: number; z: number }) => {
    const path = roundedPath(way);
    return Math.min(...Array.from({ length: 401 }, (_, i) => off(path.at((path.length * i) / 400), stood)));
  };
  const long = (way: { x: number; z: number }[]) => way.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - way[i].x, p.z - way[i].z), 0);

  it("stays straight where none is in its way, and where one stands against a wall", () => {
    const straight = [{ x: -2.1, z: -2 }, { x: 2.1, z: -2 }];
    expect(aroundBenches(one, straight, [bench(0, 0)])).toEqual(straight);
    expect(aroundBenches(one, [{ x: -2.1, z: 0 }, { x: 2.1, z: 0 }], [{ x: 0, z: 0, inTheWay: false }])).toHaveLength(2);
    expect(aroundBenches(one, [{ x: -2.1, z: 0 }, { x: 2.1, z: 0 }], [])).toHaveLength(2);
  });

  it("goes round one from any place before a wall to any other, never far out of its way", () => {
    const { x, z } = one.rooms[0];
    const places = [-1, 1].flatMap((s) => [-0.3, -0.12, 0, 0.12, 0.3].flatMap((t) => [{ x: s * (x / 2 - 1.2), z: t * z }, { x: t * x, z: s * (z / 2 - 1.2) }]));
    let round = 0;
    for (const from of places) for (const to of places) {
      if (from === to) continue;
      const way = aroundBenches(one, [from, to], [bench(0, 0)]);
      expect([way[0], way[way.length - 1]]).toEqual([from, to]);
      expect(nearest(way, { x: 0, z: 0 })).toBeGreaterThan(0.25);
      expect(long(way) - long([from, to])).toBeLessThan(1.2);
      round += way.length > 2 ? 1 : 0;
    }
    expect(round).toBeGreaterThan(places.length);
  });

  it("goes by the nearer end", () => {
    for (const s of [-1, 1]) {
      const way = aroundBenches(one, [{ x: -2.1, z: 0.3 * s }, { x: 2.1, z: 0.3 * s }], [bench(0, 0)]);
      expect(way).toHaveLength(4);
      for (const p of way.slice(1, 3)) expect(p.z).toBeCloseTo(s * (BENCH_HALF[1] + BENCH_BERTH), 9);
    }
  });

  it("goes round two in a long room, and round one beside the way to the next room", () => {
    const hall = planHanging(works(60));
    const pair = [bench(0, -hall.rooms[0].z / 5), bench(0, hall.rooms[0].z / 5)];
    const end = hall.rooms[0].z / 2 - 1.2;
    const way = aroundBenches(hall, [{ x: 0, z: end }, { x: 0.1, z: -end }], pair);
    for (const stood of pair) expect(nearest(way, stood)).toBeGreaterThan(0.25);
    expect(long(way) - 2 * end).toBeLessThan(1);
    const [from, to] = [{ x: 2.1, z: 2 }, { x: 2, z: two.rooms[1].cz }];
    const aside = [bench(1.1, 0), bench(-1.1, two.rooms[1].cz)];
    const there = aroundBenches(two, [from, ...route(two, from, to), to], aside);
    for (const stood of aside) expect(nearest(there, stood)).toBeGreaterThan(0.25);
    // Every leg of it is on the floor a visitor may stand on.
    there.slice(1).forEach((p, i) => expect(clearWalk(two, there[i], p)).toBe(true));
  });

  it("gets away from one that somebody stands close to, or in", () => {
    const close = { x: -BENCH_HALF[0] - 0.2, z: 0 };
    const way = aroundBenches(one, [close, { x: 2.1, z: 0 }], [bench(0, 0)]);
    expect(way.length).toBeGreaterThan(2);
    expect(Math.min(...way.map((p) => off(p, { x: 0, z: 0 })))).toBeGreaterThan(0.15);
    expect(aroundBenches(one, [{ x: 0, z: 0 }, { x: 2.1, z: 0 }], [bench(0, 0)])).toHaveLength(2);
  });

  it("never ends in one: on the side of the work that is looked at, or on the nearer one", () => {
    const stood = [bench(0, 0)];
    expect(besideBenches(stood, 0.3, 0.2, 1, 0).x).toBeLessThan(-BENCH_HALF[0] - BENCH_BERTH);
    expect(besideBenches(stood, 0.3, 0.2, 0, 1).z).toBeLessThan(-BENCH_HALF[1] - BENCH_BERTH);
    expect(besideBenches(stood, 0.3, 0.2).x).toBeGreaterThan(BENCH_HALF[0] + BENCH_BERTH);
    expect(besideBenches(stood, 1.4, 0.2)).toEqual({ x: 1.4, z: 0.2 });
  });
});

describe("where a bench stands by itself (D1080)", () => {
  const works = (n: number, w = 0.6) => Array.from({ length: n }, () => outerSize(w, 0.8, FRAMES.black));
  // From a bench to a place on the floor, or to a work's stretch of wall.
  const from = (bench: { x: number; z: number }, p: { x: number; z: number }, wide = 0, far = 0) =>
    Math.hypot(Math.max(0, Math.abs(p.x - bench.x) - BENCH_HALF[0] - wide), Math.max(0, Math.abs(p.z - bench.z) - BENCH_HALF[1] - far));
  const nearest = (plan: ReturnType<typeof planHanging>) =>
    Math.min(...benchesOf(plan).flatMap((bench) => plan.placements.map((work) => from(bench, work, (Math.abs(work.nz) * work.w) / 2, (Math.abs(work.nx) * work.w) / 2))));

  it("stands in the middle of a single room, and two in a long one, away from every work and from where each is looked at", () => {
    for (const n of [1, 6, 12, 20, 30, 40]) {
      const plan = planHanging(works(n));
      const [room] = plan.rooms;
      const benches = benchesOf(plan);
      expect(benches.map(({ x, z }) => [x, z])).toEqual((room.z > 13 ? [-room.z / 5, room.z / 5] : [0]).map((z) => [0, z]));
      expect(nearest(plan)).toBeGreaterThan(2);
      for (const work of plan.placements) for (const bench of benches) expect(from(bench, standpoint(work, room, VIEWS.desktop))).toBeGreaterThan(0.5);
    }
  });

  it("stands beside the way through where there is a passage: one in each room, never nearer than a metre and a half to a work", () => {
    for (const n of [2, 6, 12, 20, 30]) for (const w of [0.6, 1.4]) {
      const plan = planHanging(works(n, w), { rooms: 2 });
      const benches = benchesOf(plan);
      expect(benches.map(({ z }) => z)).toEqual(plan.rooms.map(({ cz }) => cz));
      for (const { x, inTheWay } of benches) {
        expect(Math.abs(x)).toBe(BENCH_ASIDE);
        expect(inTheWay).toBe(true);
      }
      // A visitor walks down the middle of the passage and on, past both of them.
      expect(BENCH_ASIDE - BENCH_HALF[0]).toBeGreaterThan(BENCH_BERTH);
      expect(nearest(plan)).toBeGreaterThanOrEqual(BENCH_CLEAR);
    }
  });

  it("stands on the side where nobody has to stand to look at a work, and by itself on neither in particular", () => {
    // A large work in the middle of one side wall is looked at from where a bench on that side would stand.
    for (const wall of ["west", "east"] as const) {
      const plan = planHanging([{ ...outerSize(2.2, 1.6, FRAMES.black), pin: { room: 0, wall, s: 0, y: 1.5 } }, { ...works(1)[0], pin: { room: 1, wall: "north", s: 0, y: 1.5 } }], { rooms: 2 });
      expect(benchesOf(plan)[0].x).toBe(wall === "west" ? BENCH_ASIDE : -BENCH_ASIDE);
      // Two empty side walls: one to the right, the other to the left.
      expect(benchesOf(plan)[1].x).toBe(-BENCH_ASIDE);
    }
  });

  it("is left out of a room too small for it", () => {
    const small = (x: number, z: number) => ({ rooms: [{ ...planHanging([]).rooms[0], x, z }], passage: null, placements: [] });
    expect(benchesOf(small(HANGING.minWidth, 4.7))).toHaveLength(1);
    expect(benchesOf(small(HANGING.minWidth - 0.25, 4.7))).toEqual([]);
    expect(benchesOf(small(HANGING.minWidth, 4.5))).toEqual([]);
    // One would go into this room, and leave nothing of it.
    expect(benchesOf(small(4.9, 4.9))).toEqual([]);
    const two = planHanging([], { rooms: 2 });
    expect(benchesOf(two)).toHaveLength(2);
    expect(benchesOf({ ...two, rooms: two.rooms.map((room) => ({ ...room, x: 5.6 })) })).toEqual([]);
  });
});

/** What is left, on either side of the passage, of the two walls it goes through: for works a person hangs there, never for the plan. */
describe("the wall beside the passage", () => {
  const works = (n: number) => Array.from({ length: n }, () => outerSize(0.6, 0.8, FRAMES.black));
  const isBeside = (p: { room: number; run: string }) => (p.room === 0 && p.run === "north") || (p.room === 1 && p.run === "south");
  const put = (room: number, s: number, y = 1.5) => ({ room, wall: "passage" as const, s, y });

  it("is hung by nobody but a person, however many works there are, but for the first of two (D1080)", () => {
    for (let n = 1; n <= 40; n += 1) {
      const plan = planHanging(works(n), { rooms: 2 });
      expect(plan.placements.filter(isBeside).map((p) => p.index)).toEqual(n === 2 ? [0] : []);
      expect(plan.runs.map((run) => isBeside({ room: run.room, run: run.name }))).toEqual(plan.runs.map((run, k) => Boolean(run.hole) && k >= plan.runs.length - 2));
    }
    // Nor by the plan of a room where other works were hung by hand.
    const some = planHanging(works(20).map((work, i) => (i < 3 ? { ...work, pin: put(0, 2) } : work)), { rooms: 2 });
    expect(some.placements.filter(isBeside).map((p) => p.index)).toEqual([0, 1, 2]);
    expect(planHanging(works(20)).runs.some((run) => run.hole)).toBe(false);
  });

  it("holds works on the side they were put on, clear of the passage and the corner, and lets the rooms grow for a wide one", () => {
    const pins = [put(0, 2.2, 1.7), put(0, -0.4), put(0, 0.4, 1.4), put(1, -2.1), put(1, 99)];
    const plan = planHanging(works(10).map((work, i) => ({ ...work, ...(pins[i] ? { pin: pins[i] } : {}) })), { rooms: 2 });
    const [here, there] = plan.runs.filter((run) => run.hole);
    const [from, to] = here.hole!;
    expect(to - from).toBeCloseTo(HANGING.passageWidth, 9);
    expect(here.length - to).toBeCloseTo(from, 9);
    // In the first room: the one put before the passage's left edge moves clear of it, the one put in the opening to the right of it, and pushes nobody there further than it must.
    const [a, b, c, d, e] = plan.placements;
    expect(b.s).toBeCloseTo(from - HANGING.end - b.w / 2, 9);
    expect(c.s).toBeCloseTo(to + HANGING.edge + c.w / 2, 9);
    expect(a.s).toBeCloseTo(Math.max(here.length / 2 + 2.2, c.s + c.w / 2 + HANGING.between + a.w / 2), 9);
    expect(a).toMatchObject({ y: 1.7, z: plan.passage!.south, nz: 1 });
    // In the second room they face the other way, and a visitor reads that wall from the east.
    expect(d).toMatchObject({ run: "south", z: plan.passage!.north, nz: -1 });
    expect(d.x).toBeCloseTo(2.1, 9);
    expect(e.s).toBeCloseTo(there.length - HANGING.end - e.w / 2, 9);
    for (const p of [a, b, c, d, e]) expect(Math.abs(p.x) - p.w / 2).toBeGreaterThan(1.1 + HANGING.edge - 1e-9);
    const one = (w: number) => planHanging([{ ...outerSize(w, 1, FRAMES.black), pin: put(0, 2) }, ...works(6)], { rooms: 2 });
    expect(one(1.5).rooms[0].x).toBe(HANGING.minWidth);
    const wide = one(2);
    expect(wide.rooms[0].x).toBeGreaterThan(HANGING.minWidth);
    expect(wide.placements[0].x - wide.placements[0].w / 2).toBeGreaterThan(1.1 + HANGING.edge - 1e-9);
  });

  it("does not take a work that was put on a single room's whole wall: it hangs by the plan there, as it did", () => {
    const pinned = works(10).map((work, i) => (i === 0 ? { ...work, pin: { room: 0, wall: "west" as const, s: -1, y: 1.6 } } : work));
    const moved = pinned.map((work, i) => (i === 4 ? { ...work, pin: { room: 0, wall: "north" as const, s: 0.8, y: 1.5 } } : i === 5 ? { ...work, pin: { room: 1, wall: "south" as const, s: 0.8, y: 1.5 } } : work));
    expect(planHanging(moved, { rooms: 2 })).toEqual(planHanging(pinned, { rooms: 2 }));
    // And one put beside the passage hangs by the plan when there is one room.
    const back = pinned.map((work, i) => (i === 4 ? { ...work, pin: put(0, 2) } : work));
    expect(planHanging(back)).toEqual(planHanging(pinned));
  });
});

/**
 * Works hung by hand (D1068): a work stays on the wall, at the place and the height the owner put it, as near as the wall's ends, the
 * floor, the ceiling and its neighbours allow; the rooms never shrink under it; and a work that was not hung by hand takes the wall
 * that is left free.
 */
describe("two rooms while there is a work for each (D1080)", () => {
  const two = (sizes: readonly [number, number][], options = {}) => planHanging(sizes.map(([w, h]) => ({ w, h })), { ...options, rooms: 2 });

  it("hang the first of two works beside the passage, where a visitor looks as they arrive, and the other one where it is seen through it", () => {
    const plan = two([[0.77, 1.14], [0.77, 1.14]]);
    const [first, other] = plan.placements;
    expect(first).toMatchObject({ room: 0, run: "north", y: HANGING.centre });
    expect(first.x).toBeCloseTo(-(plan.rooms[0].x + HANGING.passageWidth) / 4);
    expect(other).toMatchObject({ room: 1, run: "north" });
    expect(other.x).toBeCloseTo(0);
    expect(plan.focal).toBe(1);
    expect(plan.runs.find((run) => run.hole && run.room === 0)!.count).toBe(1);
    expect(plan.rooms[0].x).toBe(HANGING.minWidth);
    for (const work of plan.placements) expect(sees(plan, { x: 0, y: HANGING.eyeHeight, z: plan.rooms[0].z / 2 - 1.1 }, work)).toBe(true);
  });

  it("hang one too wide for that wall on the first room's own", () => {
    expect(two([[1.6, 1.2], [1.6, 1.2]]).placements.map(({ room, run }) => [room, run])).toEqual([[0, "west"], [1, "north"]]);
  });

  it("are never bare, with any glass, and hang nothing more beside the passage than that one work", () => {
    const sizes: [number, number][] = [[0.35, 0.7], [1.6, 1.2], [0.54, 0.74], [2, 1.2], [0.3, 0.3]];
    for (const glass of [{}, { garden: true }, { corners: { west: true, east: true } }, { second: { garden: true, corners: { west: true } } }])
      for (let n = 2; n <= 30; n += 1)
        for (let from = 0; from < sizes.length; from += 1) {
          const plan = two(Array.from({ length: n }, (_, i) => sizes[(from + i * (from + 1)) % sizes.length]), glass);
          expect([n, from, [0, 1].map((room) => plan.placements.some((work) => work.room === room))]).toEqual([n, from, [true, true]]);
          const beside = plan.runs.filter((run) => run.hole).map((run) => run.count);
          expect(beside[1]).toBe(0);
          expect(beside[0]).toBeLessThanOrEqual(n > 3 ? 0 : 1);
        }
  });
});

describe("works hung by hand", () => {
  const six = Array.from({ length: 6 }, () => outerSize(0.6, 0.8, FRAMES.black));
  const plain = planHanging(six);
  const edgesOf = (p: { s: number; w: number }) => [p.s - p.w / 2, p.s + p.w / 2];
  const wallOf = (plan: typeof plain, room: number, name: string) => plan.runs.find((run) => run.room === room && run.name === name)!;

  it("leaves the plan as it is while nothing is hung by hand", () => {
    expect(planHanging(six.map((item) => ({ ...item })))).toEqual(plain);
    expect(plain.placements.every((p) => p.byHand === undefined)).toBe(true);
  });

  it("hangs a work on the wall, at the place and the height it was put, and moves no other wall's works", () => {
    const hung = planHanging(six.map((item, i) => (i === 0 ? { ...item, pin: { room: 0, wall: "north" as const, s: -0.8, y: 1.9 } } : item)), { atLeast: plain.rooms[0].x });
    const north = wallOf(hung, 0, "north");
    expect(hung.rooms[0].x).toBe(plain.rooms[0].x);
    expect(hung.placements[0]).toMatchObject({ room: 0, run: "north", byHand: true, y: 1.9 });
    expect(hung.placements[0].s).toBeCloseTo(north.length / 2 - 0.8, 6);
    // It faces into the room from its wall, as a planned work does.
    expect(hung.placements[0]).toMatchObject({ nx: north.nx, nz: north.nz, z: north.oz });
    expect(hung.placements).toHaveLength(6);
    expect(hung.placements.filter((p) => p.byHand)).toHaveLength(1);
  });

  it("keeps two works put on top of each other apart, in the order they were put, and off the corners", () => {
    const hung = planHanging(
      six.map((item, i) => (i < 2 ? { ...item, pin: { room: 0, wall: "west" as const, s: i === 0 ? 0.05 : 0, y: 1.5 } } : i === 2 ? { ...item, pin: { room: 0, wall: "west" as const, s: 99, y: 1.5 } } : item)),
    );
    const [second, first, far] = [hung.placements[1], hung.placements[0], hung.placements[2]];
    expect(edgesOf(first)[0] - edgesOf(second)[1]).toBeGreaterThanOrEqual(HANGING.between - 1e-9);
    expect(wallOf(hung, 0, "west").length - edgesOf(far)[1]).toBeCloseTo(HANGING.end, 6);
    expect(edgesOf(second)[0]).toBeGreaterThanOrEqual(HANGING.edge - 1e-9);
  });

  it("lets works that belong together hang close where the plaques hang under them (D1077)", () => {
    // Three works put on top of one another on one wall, and one put at the wall's far end and at the floor.
    const pinned = six.map((item, i) => (i < 3 ? { ...item, pin: { room: 0, wall: "north" as const, s: 0, y: 1.5 } } : i === 3 ? { ...item, pin: { room: 0, wall: "west" as const, s: 99, y: 0 } } : item));
    const beside = planHanging(pinned);
    const close = planHanging(pinned, HUNG_CLOSE);
    const gaps = (plan: typeof plain) => [0, 1].map((i) => edgesOf(plan.placements[i + 1])[0] - edgesOf(plan.placements[i])[1]);
    // A plaque beside each work keeps them a plaque apart; under them, 2 cm.
    for (const gap of gaps(beside)) expect(gap).toBeCloseTo(HANGING.between, 6);
    for (const gap of gaps(close)) expect(gap).toBeCloseTo(HUNG_CLOSE.between, 6);
    expect(HUNG_CLOSE.between).toBeLessThan(0.05);
    // The first stays where it was put: the others move, in the order they were put.
    expect(close.placements[0].s).toBeCloseTo(wallOf(close, 0, "north").length / 2, 6);
    // No plaque hangs at its right, so a work may hang as near that corner as the other; and its lower edge leaves room for the
    // plaque, and a sold work's sticker under it, over the floor.
    expect(wallOf(beside, 0, "west").length - edgesOf(beside.placements[3])[1]).toBeCloseTo(HANGING.end, 6);
    expect(wallOf(close, 0, "west").length - edgesOf(close.placements[3])[1]).toBeCloseTo(HANGING.edge, 6);
    expect(close.placements[3].y - close.placements[3].h / 2).toBeCloseTo(HUNG_CLOSE.low, 6);
    expect(HUNG_CLOSE.low).toBeGreaterThan(HANGING.low + 0.2);
    // A plan says what it kept its hand-hung works within, for whoever moves one on its walls.
    expect(beside.hand).toEqual({ edge: HANGING.edge, end: HANGING.end, between: HANGING.between, over: HANGING.over, low: HANGING.low, top: HANGING.top });
    expect(close.hand).toEqual({ edge: HANGING.edge, top: HANGING.top, ...HUNG_CLOSE });
    expect(plain.hand).toEqual(beside.hand);
  });

  it("keeps a work clear of the floor and the ceiling", () => {
    const at = (y: number) => planHanging(six.map((item, i) => (i === 0 ? { ...item, pin: { room: 0, wall: "north" as const, s: 0, y } } : item)));
    const [low, high] = [at(-3), at(40)];
    expect(low.placements[0].y - low.placements[0].h / 2).toBeCloseTo(HANGING.low, 6);
    expect(high.rooms[0].h - (high.placements[0].y + high.placements[0].h / 2)).toBeCloseTo(HANGING.top, 6);
  });

  it("never makes the rooms narrower than they were, and grows them until a wall holds what was put on it", () => {
    expect(planHanging([{ ...six[0], pin: { room: 0, wall: "north", s: 0, y: 1.5 } }], { atLeast: 9 }).rooms[0].x).toBe(9);
    const crowded = planHanging(Array.from({ length: 12 }, (_, i) => ({ ...six[0], pin: { room: 0, wall: "north" as const, s: i * 0.01, y: 1.5 } })));
    const north = wallOf(crowded, 0, "north");
    const works = crowded.placements.slice().sort((a, b) => a.s - b.s);
    expect(north.length).toBeGreaterThan(plain.rooms[0].x);
    expect(edgesOf(works[0])[0]).toBeGreaterThanOrEqual(HANGING.edge - 1e-9);
    expect(edgesOf(works[11])[1]).toBeLessThanOrEqual(north.length - HANGING.end + 1e-9);
    for (let i = 1; i < works.length; i += 1) expect(edgesOf(works[i])[0] - edgesOf(works[i - 1])[1]).toBeGreaterThanOrEqual(HANGING.between - 1e-9);
  });

  it("hangs a work that was not put anywhere on the wall that is left free, clear of the ones that were", () => {
    const hung = planHanging(six.map((item, i) => (i % 2 === 0 ? { ...item, pin: { room: 0, wall: (["west", "north", "east"] as const)[i / 2], s: 0, y: 1.5 } } : item)));
    expect(hung.placements.filter(Boolean)).toHaveLength(6);
    for (const run of hung.runs) {
      const works = hung.placements.filter((p) => p.room === run.room && p.run === run.name).sort((a, b) => a.s - b.s);
      expect(run.count).toBe(works.length);
      for (let i = 1; i < works.length; i += 1) {
        const gap = edgesOf(works[i])[0] - edgesOf(works[i - 1])[1];
        expect(gap).toBeGreaterThanOrEqual((works[i].byHand && works[i - 1].byHand ? HANGING.between : HANGING.beside) - 1e-9);
      }
      for (const work of works.filter((p) => !p.byHand)) {
        expect(edgesOf(work)[0]).toBeGreaterThanOrEqual(HANGING.corner - 1e-9);
        expect(edgesOf(work)[1]).toBeLessThanOrEqual(run.length - HANGING.corner + 1e-9);
      }
    }
  });

  const onNorth = (w: number, h: number, s: number, y: number): Work => ({ w, h, pin: { room: 0, wall: "north", s, y } });
  const fromMiddle = (plan: typeof plain) => plan.placements.map((p) => p.s - wallOf(plan, 0, "north").length / 2);

  it("leaves a work above another where it was put, and moves only what hangs beside one at its own height", () => {
    const hung = planHanging([onNorth(0.5, 0.6, -0.2, 1.1), onNorth(0.5, 0.6, -0.1, 1.9), onNorth(0.5, 0.6, 0.3, 1.2)]);
    const [low, high, beside] = fromMiddle(hung);
    expect([low, high]).toEqual([expect.closeTo(-0.2, 9), expect.closeTo(-0.1, 9)]);
    expect(beside).toBeCloseTo(low + 0.5 + HANGING.between, 9);
    expect(hung.placements.map((p) => p.y)).toEqual([1.1, 1.9, 1.2]);
    expect(hung.rooms[0].x).toBe(HANGING.minWidth);
    // Their plaques and lamps are told of it, and those of the other walls are not.
    expect(hung.placements.every((p) => p.rows)).toBe(true);
    // Too near for the wall between them, they hang beside each other as ever.
    const near = planHanging([onNorth(0.5, 0.6, -0.2, 1.1), onNorth(0.5, 0.6, -0.1, 1.71)]);
    expect(fromMiddle(near)[1] - fromMiddle(near)[0]).toBeCloseTo(0.5 + HANGING.between, 9);
    expect(near.placements.every((p) => p.rows === undefined)).toBe(true);
  });

  it("hangs a block of six in two rows, close along the wall, with room for each plaque under its work", () => {
    const block = (up: number) => [0, 1].flatMap((row) => [-1, 0, 1].map((column) => onNorth(0.4, 0.5, column * 0.5, 1 + row * up)));
    const hung = planHanging(block(0.5 + HUNG_CLOSE.over + 0.001), HUNG_CLOSE);
    fromMiddle(hung).forEach((s, i) => expect(s).toBeCloseTo(((i % 3) - 1) * 0.5, 9));
    // Nearer than a plaque and a sticker need, the six hang in one row as before.
    const row = fromMiddle(planHanging(block(0.5 + HUNG_CLOSE.over - 0.02), HUNG_CLOSE)).sort((a, b) => a - b);
    for (let i = 1; i < 6; i += 1) expect(row[i] - row[i - 1]).toBeGreaterThanOrEqual(0.4 + HUNG_CLOSE.between - 1e-9);
  });

  it("keeps the walls' ends for every row, and grows the rooms until each fits", () => {
    const rows = [0, 1].flatMap((row) => Array.from({ length: 9 }, (_, i) => onNorth(0.6, 0.5, (i - 4) * 0.7 + row * 0.3, 1 + row * 0.9)));
    const hung = planHanging(rows, HUNG_CLOSE);
    const { length } = wallOf(hung, 0, "north");
    for (const y of [1, 1.9]) {
      const row = hung.placements.filter((p) => p.y === y).sort((a, b) => a.s - b.s);
      expect(row).toHaveLength(9);
      expect(edgesOf(row[0])[0]).toBeGreaterThanOrEqual(HANGING.edge - 1e-9);
      expect(edgesOf(row[8])[1]).toBeLessThanOrEqual(length - HUNG_CLOSE.end + 1e-9);
      for (let i = 1; i < 9; i += 1) expect(edgesOf(row[i])[0] - edgesOf(row[i - 1])[1]).toBeGreaterThanOrEqual(HUNG_CLOSE.between - 1e-9);
    }
  });

  it("hangs a room that was saved while works kept apart along the wall whatever their heights, to the last digit as then", () => {
    // How the works of one wall were settled then: each held by the one before it, and from the other end by the one after it.
    const settledThen = (works: readonly Work[], length: number, o: HandLimits) => {
      const order = works.map((_, i) => i).sort((a, b) => works[a].pin!.s - works[b].pin!.s || a - b);
      const at = works.map((work) => length / 2 + work.pin!.s);
      let least = o.edge;
      for (const i of order) {
        at[i] = Math.max(at[i], least + works[i].w / 2);
        least = at[i] + works[i].w / 2 + o.between;
      }
      let most = length - o.end;
      for (const i of [...order].reverse()) {
        at[i] = Math.min(at[i], most - works[i].w / 2);
        most = at[i] - works[i].w / 2 - o.between;
      }
      return at;
    };
    let seed = 7;
    const lot = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let round = 0; round < 400; round += 1) {
      const options = { atLeast: 16, ...(round % 2 ? HUNG_CLOSE : {}) };
      // Put anywhere on the wall, on top of each other too, and at any height: then kept to the millimetre where they came to hang.
      const put = Array.from({ length: 2 + Math.floor(lot() * 7) }, () => onNorth(0.2 + lot(), 0.2 + 0.6 * lot(), 9 * (lot() - 0.5), 0.6 + 1.8 * lot()));
      const { hand } = planHanging(put, options);
      const saved = settledThen(put, 16, hand).map((s, i) => onNorth(put[i].w, put[i].h, Math.round((s - 8) * 1000) / 1000, put[i].pin!.y));
      const hung = planHanging(saved, options);
      expect(hung.rooms[0].x).toBe(16);
      expect(hung.placements.map((p) => p.s)).toEqual(settledThen(saved, 16, hand));
      expect(hung.placements.some((p) => p.rows)).toBe(false);
    }
  });

  it("hangs a work that was not put anywhere clear of every row", () => {
    const hung = planHanging([onNorth(2, 0.5, 0, 1), onNorth(0.4, 0.5, 0.1, 1.9), onNorth(0.4, 0.5, -0.4, 1.9), ...six.slice(0, 3)]);
    const [north, loose] = [hung.placements.filter((p) => p.run === "north"), hung.placements.filter((p) => !p.byHand)];
    expect(loose).toHaveLength(3);
    for (const p of loose.filter((one) => one.run === "north")) for (const q of north) if (q !== p) expect(Math.abs(p.s - q.s) - (p.w + q.w) / 2).toBeGreaterThanOrEqual(HANGING.beside - 1e-9);
  });

  it("finds a lamp the nearest free place on its rail", () => {
    expect(freeOnRail(0.4, [])).toBe(0.4);
    expect(freeOnRail(0.4, [0, 1])).toBe(0.4);
    expect(freeOnRail(0.4, [0.39])).toBeCloseTo(0.55, 9);
    expect(freeOnRail(0.4, [0.39, 0.5])).toBeCloseTo(0.23, 9);
    // At the rail's end it goes back along it.
    expect(freeOnRail(1, [0.95], 1)).toBeCloseTo(0.79, 9);
    expect(freeOnRail(1.4, [], 1)).toBe(1);
  });

  it("keeps the lamps over a block of works by a corner on their rail", () => {
    for (const wall of ["west", "north", "east"] as const) {
      const block = [2.2, 1.6, 1].flatMap((y) => [0.3, 0.64, 0.98].map((s) => ({ w: 0.3, h: 0.3, pin: { room: 0, wall, s: s - (wall === "west" || wall === "east" ? 4.3875 : 3.25), y } })));
      const { rooms, placements } = planHanging(block, HUNG_CLOSE);
      expect(placements.every((p) => p.run === wall && p.rows)).toBe(true);
      const railed: number[] = [];
      for (const p of placements) {
        const { along, reach } = onRail(p, rooms[p.room], 1.25);
        railed.push(freeOnRail(along, railed, reach));
        expect(Math.abs(railed.at(-1)!)).toBeLessThanOrEqual(reach);
      }
    }
  });

  it("lets a work whose wall is not there hang by the plan: a second room that is gone, a wall that is not hung", () => {
    const gone = planHanging(six.map((item, i) => (i === 0 ? { ...item, pin: { room: 1, wall: "north" as const, s: 0, y: 1.5 } } : item)));
    expect(gone).toEqual(plain);
    // The wall behind the arriving visitor is hung only from fifteen works.
    const behind = planHanging(six.map((item, i) => (i === 0 ? { ...item, pin: { room: 0, wall: "south" as const, s: 0, y: 1.5 } } : item)));
    expect(behind).toEqual(plain);
    // In two rooms the far room's walls are there.
    const two = planHanging(six.map((item, i) => (i === 0 ? { ...item, pin: { room: 1, wall: "north" as const, s: 0, y: 1.5 } } : item)), { rooms: 2 });
    expect(two.placements[0]).toMatchObject({ room: 1, run: "north", byHand: true });
    expect(two.focal).toBe(0);
  });

  it("can still be walked up to, picked and stood before", () => {
    const hung = planHanging(six.map((item, i) => ({ ...item, pin: { room: 0, wall: (["west", "north", "east"] as const)[i % 3], s: i < 3 ? -1.2 : 1.2, y: 1.2 + i * 0.1 } })));
    const view: StandView = { focal: 900, safeWidth: 900, safeHeight: 700 };
    for (const p of hung.placements) {
      const stand = standpoint(p, hung.rooms[p.room], view);
      expect(regionOf(hung, stand.x, stand.z)).toBe(p.room);
      const aim = { x: p.x - stand.x, y: p.y - stand.y, z: p.z - stand.z };
      expect(workAt(hung, stand, aim)?.index).toBe(p.index);
    }
  });

  it("is picked by its label as well, by whoever points at that; but where works hang close the next work goes before it", () => {
    const hung = planHanging([outerSize(0.5, 0.7, FRAMES.black), outerSize(0.4, 0.5, FRAMES.black)].map((item, i) => ({ ...item, pin: { room: 0, wall: "north" as const, s: i ? 0.6 : -0.6, y: 1.5 } })));
    const [one, other] = hung.placements, from = { x: one.x, y: 1.6, z: one.z + 2 };
    const pick = (right: number, up: number, label?: (index: number) => { x: number; y: number; w: number; h: number }) => workAt(hung, from, { x: one.x + right - from.x, y: one.y + up - from.y, z: one.z - from.z }, undefined, label);
    const beside = one.w / 2 + 0.15, label = (index: number) => ({ x: hung.placements[index].w / 2 + 0.15, y: -0.28, w: 0.13, h: 0.07 });
    expect(pick(beside, -0.28)).toBeNull();
    expect(pick(beside, -0.28, label)?.index).toBe(one.index);
    expect(pick(beside + 0.09, -0.29, label)?.index).toBe(one.index);
    for (const [right, up] of [[beside + 0.12, -0.28], [beside, -0.15], [beside, 0.28]]) expect(pick(right, up, label)).toBeNull();
    expect(pick(other.x - one.x + other.w / 2 + 0.15, -0.28, label)?.index).toBe(other.index);
    // A label so large that it reaches over the next work: the work is what one points at.
    expect(pick(other.x - one.x, 0, () => ({ x: 1, y: 0, w: 1.4, h: 0.4 }))?.index).toBe(other.index);
    expect(pick(0, 0, label)?.index).toBe(one.index);
  });

  it("is seen from a person's own height, a little from above, and one hung high or low nearly from its own", () => {
    const view: StandView = { focal: 900, safeWidth: 900, safeHeight: 700 };
    const seen = (item: Work, y?: number) => {
      const plan = planHanging([y === undefined ? item : { ...item, pin: { room: 0, wall: "north", s: 0, y } }]);
      const [p] = plan.placements;
      const stand = standpoint(p, plan.rooms[0], view);
      return { ...stand, hung: p.y, rise: (p.y - stand.y) / stand.distance };
    };
    expect(HANGING.eyeHeight).toBeGreaterThan(HANGING.centre);
    expect(seen(outerSize(2.4, 2, FRAMES.black))).toMatchObject({ hung: HANGING.centre, y: HANGING.eyeHeight });
    for (const item of [six[0], outerSize(0.3, 0.2, FRAMES.black)]) {
      expect(seen(item).y).toBeGreaterThan(HANGING.centre + 0.04);
      expect(seen(item).y).toBeLessThanOrEqual(HANGING.eyeHeight);
    }
    for (const [y, rise] of [[2.4, HANGING.tilt], [0.7, -HANGING.tilt]]) expect(seen(outerSize(0.6, 0.4, FRAMES.black), y).rise).toBeCloseTo(rise, 9);
  });

  it("is seen whole, and with it the plaque under it, on a wide screen and on a phone", () => {
    const foot = 0.28;
    for (const view of [{ focal: 965, safeWidth: 1000, safeHeight: 780 }, { focal: 640, safeWidth: 390, safeHeight: 520 }]) {
      for (const [w, h] of [[0.3, 0.3], [0.5, 0.7], [0.8, 0.8], [0.9, 1.2], [1.6, 0.6], [1.9, 2.2]]) {
        const plan = planHanging([outerSize(w, h, FRAMES.black)]);
        const [p] = plan.placements;
        const alone = standpoint(p, plan.rooms[0], view);
        const stand = standpoint(p, plan.rooms[0], { ...view, foot });
        const half = (stand.distance * view.safeHeight) / view.focal / 2;
        expect(stand.ty + half).toBeGreaterThanOrEqual(p.y + p.h / 2 - 1e-9);
        expect(stand.ty - half).toBeLessThanOrEqual(p.y - p.h / 2 - foot + 1e-9);
        // No further off than the plaque asks for: a work's own margin holds most of it.
        expect(stand.distance).toBeLessThanOrEqual(alone.distance + (foot * view.focal) / view.safeHeight);
        expect(standpoint(p, plan.rooms[0], { ...view, foot: 0 })).toEqual(alone);
        expect(alone.ty).toBe(p.y);
      }
    }
  });
});

/**
 * Glass in the first room (D1069): a window from floor to ceiling in place of its east wall, and a corner window at either end of the
 * wall behind the arriving visitor, each by itself. No work hangs on glass or closer to it than to a corner, no wall is built where
 * glass stands, and a room without glass is planned as it always was.
 */
describe("the first room's windows", () => {
  const works = (count: number) => Array.from({ length: count }, () => outerSize(0.6, 0.8, FRAMES.black));
  const plain = planHanging(works(10), { rooms: 2 });
  // Where a work's two ends are along the whole wall it hangs on, from that wall's start.
  const alongWhole = (plan: typeof plain, p: (typeof plain.placements)[number]) => {
    const wall = wallsOf(plan.rooms[p.room]).find((one) => one.name === p.run)!;
    const s = (p.x - wall.ox) * wall.dx + (p.z - wall.oz) * wall.dz;
    return { wall, from: s - p.w / 2, to: s + p.w / 2 };
  };

  it("plans a room without glass as before, and says it has none", () => {
    expect(plain.windows).toEqual([]);
    expect(plain.corners).toEqual([]);
    expect(planHanging(works(10), { rooms: 2, garden: false, corners: { west: false, east: false } })).toEqual(plain);
    expect(planHanging(works(10), { rooms: 2, corners: null })).toEqual(plain);
  });

  it("hangs nothing on the east wall of the first room when it is a window, and hangs the wall behind the visitor sooner", () => {
    for (const rooms of [1, 2] as const) {
      const plan = planHanging(works(10), { rooms, garden: true });
      const first = plan.rooms[0];
      expect(plan.windows).toEqual([{ room: 0, x: first.cx + first.x / 2, z0: first.cz - first.z / 2, z1: first.cz + first.z / 2, h: first.h }]);
      expect(plan.placements).toHaveLength(10);
      expect(plan.placements.some((p) => p.room === 0 && p.run === "east")).toBe(false);
      expect(plan.runs.some((run) => run.room === 0 && run.name === "south")).toBe(true);
    }
    expect(planHanging(works(6), { rooms: 1, garden: true }).runs.some((run) => run.name === "south")).toBe(false);
    expect(plain.runs.some((run) => run.room === 0 && run.name === "south")).toBe(false);
  });

  it("gives each corner its glass by itself, and keeps every work off it by a corner's distance", () => {
    for (const corners of [{ west: true }, { east: true }, { west: true, east: true }]) {
      for (const count of [10, 20]) {
        const plan = planHanging(works(count), { rooms: 2, corners });
        expect(plan.corners.map((corner) => corner.side)).toEqual((["west", "east"] as const).filter((side) => corners[side as keyof typeof corners]));
        expect(plan.placements).toHaveLength(count);
        for (const p of plan.placements) {
          if (p.room !== 0) continue;
          const { wall, from, to } = alongWhole(plan, p);
          const [built0, built1] = builtStretch(plan, plan.rooms[0], wall);
          expect(from).toBeGreaterThanOrEqual(built0 + HANGING.corner - 1e-9);
          expect(to).toBeLessThanOrEqual(built1 - HANGING.corner + 1e-9);
        }
      }
    }
    const both = planHanging(works(10), { rooms: 2, corners: { west: true, east: true } });
    const first = both.rooms[0];
    expect(both.corners).toEqual([
      { room: 0, side: "west", x: first.cx - first.x / 2, z: first.cz + first.z / 2, sign: 1, end: 1, wide: HANGING.cornerGlass, h: first.h, flank: true },
      { room: 0, side: "east", x: first.cx + first.x / 2, z: first.cz + first.z / 2, sign: -1, end: 1, wide: HANGING.cornerGlass, h: first.h, flank: true },
    ]);
  });

  it("stands a visitor a few steps inside a piece of glass, facing it, and nowhere for glass the room has not", () => {
    const all = planHanging(works(10), { rooms: 2, garden: true, corners: { west: true, east: true } });
    const first = all.rooms[0];
    const inside = (pose: { x: number; z: number }) => Math.abs(pose.x - first.cx) < first.x / 2 && Math.abs(pose.z - first.cz) < first.z / 2;
    const wall = lookingOut(all, "garden")!;
    // Facing east, level with the middle of the glass.
    expect(wall).toMatchObject({ z: first.cz, yaw: -Math.PI / 2, pitch: 0 });
    expect(wall.x).toBeLessThan(all.windows[0].x - 1);
    expect(inside(wall)).toBe(true);
    const west = lookingOut(all, "cornerWest")!;
    const east = lookingOut(all, "cornerEast")!;
    // Each stands on the diagonal from its corner and looks back along it: the west corner to the left of south, the east to the right.
    expect(inside(west) && inside(east)).toBe(true);
    expect(west.x - all.corners[0].x).toBeCloseTo(all.corners[0].z - west.z);
    expect(west.yaw).toBeCloseTo(Math.PI * 0.75);
    expect(east.yaw).toBeCloseTo(-Math.PI * 0.75);
    for (const glass of ["garden", "cornerWest", "cornerEast"] as const) expect(lookingOut(plain, glass)).toBeNull();
    expect(lookingOut(planHanging(works(10), { rooms: 2, corners: { east: true } }), "cornerWest")).toBeNull();
  });

  it("builds no wall where glass stands: the end of each wall at a corner window, and none of a side wall that is all window", () => {
    const both = planHanging(works(10), { rooms: 2, corners: { west: true, east: true } });
    const [west, north, east, south] = wallsOf(both.rooms[0]);
    expect(builtStretch(both, both.rooms[0], west)).toEqual([HANGING.cornerGlass, west.length]);
    expect(builtStretch(both, both.rooms[0], north)).toEqual([0, north.length]);
    expect(builtStretch(both, both.rooms[0], east)).toEqual([0, east.length - HANGING.cornerGlass]);
    expect(builtStretch(both, both.rooms[0], south)).toEqual([HANGING.cornerGlass, south.length - HANGING.cornerGlass]);
    expect(builtStretch(both, both.rooms[1], wallsOf(both.rooms[1])[0])).toEqual([0, west.length]);
    const length = (list: ReturnType<typeof wallSegments>) => list.reduce((sum, wall) => sum + Math.hypot(wall.x1 - wall.x0, wall.z1 - wall.z0), 0);
    expect(length(wallSegments(plain)) - length(wallSegments(both))).toBeCloseTo(4 * HANGING.cornerGlass, 9);
    // Beside a window wall the east corner's side glass is the wall's own: the corner says so, and takes the south wall's end alone.
    const glazed = planHanging(works(10), { rooms: 2, garden: true, corners: { east: true } });
    expect(glazed.corners).toHaveLength(1);
    expect(glazed.corners[0].flank).toBe(false);
    expect(builtStretch(glazed, glazed.rooms[0], wallsOf(glazed.rooms[0])[2])).toEqual([0, east.length]);
  });

  it("keeps a work hung by hand on the wall beside a corner window, clear of the glass", () => {
    const hung = planHanging(
      works(6).map((item, i) => (i === 0 ? { ...item, pin: { room: 0, wall: "west" as const, s: -9, y: 1.5 } } : item)),
      { rooms: 1, corners: { west: true } },
    );
    const { wall, from } = alongWhole(hung, hung.placements[0]);
    expect(hung.placements[0].byHand).toBe(true);
    expect(wall.name).toBe("west");
    expect(from).toBeCloseTo(HANGING.cornerGlass + HANGING.edge, 9);
    expect(hung.corners.map((corner) => corner.side)).toEqual(["west"]);
  });
});

/**
 * Glass in the second room: its own window wall and its own two corner windows, at its far end, each by itself. The second room
 * stands as the first one does seen in a mirror across the middle of the passage, and the room's shading is written on that.
 */
describe("the second room's windows", () => {
  const works = (count: number) => Array.from({ length: count }, () => outerSize(0.6, 0.8, FRAMES.black));
  const plain = planHanging(works(10), { rooms: 2 });
  const everything = { garden: true, corners: { west: true, east: true } };

  it("has none in a showroom of one room, whatever is asked", () => {
    expect(planHanging(works(10), { rooms: 1, second: everything })).toEqual(planHanging(works(10), { rooms: 1 }));
    expect(planHanging(works(10), { rooms: 2, second: null })).toEqual(plain);
    expect(planHanging(works(10), { rooms: 2, second: { garden: false, corners: { west: false } } })).toEqual(plain);
  });

  it("hangs nothing on its east wall when that is a window, by itself or with the first room's", () => {
    const alone = planHanging(works(10), { rooms: 2, second: { garden: true } });
    const second = alone.rooms[1];
    expect(alone.windows).toEqual([{ room: 1, x: second.cx + second.x / 2, z0: second.cz - second.z / 2, z1: second.cz + second.z / 2, h: second.h }]);
    expect(alone.placements).toHaveLength(10);
    expect(alone.placements.some((p) => p.room === 1 && p.run === "east")).toBe(false);
    expect(alone.placements.some((p) => p.room === 0 && p.run === "east")).toBe(true);
    // The wall behind the visitor is hung sooner, as with the first room's window.
    expect(alone.runs.some((run) => run.room === 0 && run.name === "south")).toBe(true);
    const both = planHanging(works(10), { rooms: 2, garden: true, second: { garden: true } });
    expect(both.windows.map((pane) => pane.room)).toEqual([0, 1]);
    expect(both.placements).toHaveLength(10);
    expect(both.placements.some((p) => p.run === "east")).toBe(false);
  });

  it("gives each of its far corners its glass by itself, and keeps every work off it by a corner's distance", () => {
    for (const corners of [{ west: true }, { east: true }, { west: true, east: true }]) {
      for (const count of [10, 20]) {
        const plan = planHanging(works(count), { rooms: 2, second: { corners } });
        expect(plan.corners.map((corner) => [corner.room, corner.side])).toEqual((["west", "east"] as const).filter((side) => corners[side as keyof typeof corners]).map((side) => [1, side]));
        expect(plan.placements).toHaveLength(count);
        for (const p of plan.placements) {
          const wall = wallsOf(plan.rooms[p.room]).find((one) => one.name === p.run)!;
          const s = (p.x - wall.ox) * wall.dx + (p.z - wall.oz) * wall.dz;
          const [built0, built1] = builtStretch(plan, plan.rooms[p.room], wall);
          expect(s - p.w / 2).toBeGreaterThanOrEqual(built0 + HANGING.corner - 1e-9);
          expect(s + p.w / 2).toBeLessThanOrEqual(built1 - HANGING.corner + 1e-9);
        }
      }
    }
  });

  it("builds no wall where its glass stands, and leaves the first room's walls whole", () => {
    const far = planHanging(works(10), { rooms: 2, second: { corners: { west: true, east: true } } });
    const [west, north, east] = wallsOf(far.rooms[1]);
    // Its west wall is read towards the north-west corner, its north wall from there, its east wall from the north-east.
    expect(builtStretch(far, far.rooms[1], west)).toEqual([0, west.length - HANGING.cornerGlass]);
    expect(builtStretch(far, far.rooms[1], north)).toEqual([HANGING.cornerGlass, north.length - HANGING.cornerGlass]);
    expect(builtStretch(far, far.rooms[1], east)).toEqual([HANGING.cornerGlass, east.length]);
    for (const wall of wallsOf(far.rooms[0])) expect(builtStretch(far, far.rooms[0], wall)).toEqual([0, wall.length]);
    const length = (list: ReturnType<typeof wallSegments>) => list.reduce((sum, wall) => sum + Math.hypot(wall.x1 - wall.x0, wall.z1 - wall.z0), 0);
    expect(length(wallSegments(plain)) - length(wallSegments(far))).toBeCloseTo(4 * HANGING.cornerGlass, 9);
    const glazed = planHanging(works(10), { rooms: 2, second: { garden: true, corners: { east: true } } });
    expect(glazed.corners).toHaveLength(1);
    expect(glazed.corners[0].flank).toBe(false);
    expect(builtStretch(glazed, glazed.rooms[1], wallsOf(glazed.rooms[1])[2])).toEqual([0, east.length]);
  });

  it("stands as the first room's glass does seen in a mirror across the middle of the passage", () => {
    const all = planHanging(works(10), { rooms: 2, ...everything, second: everything });
    const across = all.passage!.south + all.passage!.north;
    const [near, far] = all.windows;
    expect(far).toEqual({ ...near, room: 1, z0: across - near.z1, z1: across - near.z0 });
    for (const side of ["west", "east"] as const) {
      const [first, second] = [0, 1].map((room) => all.corners.find((corner) => corner.room === room && corner.side === side)!);
      expect(second).toEqual({ ...first, room: 1, z: across - first.z, end: -1 });
      expect(first.end).toBe(1);
    }
  });

  it("keeps the work seen through the passage on that line when one end of its wall is a corner window", () => {
    for (const corners of [{ west: true }, { east: true }]) {
      const plan = planHanging(works(10), { rooms: 2, second: { corners } });
      expect(plan.focal).not.toBeNull();
      const seen = plan.placements[plan.focal!];
      expect(seen).toMatchObject({ room: 1, run: "north" });
      expect(seen.x).toBeCloseTo(plan.rooms[1].cx, 9);
    }
    // With both corners glass the wall's middle is on the line again.
    const both = planHanging(works(10), { rooms: 2, second: { corners: { west: true, east: true } } });
    expect(both.placements[both.focal!].x).toBeCloseTo(both.rooms[1].cx, 9);
  });

  it("stands a visitor a few steps inside each piece of its glass, facing it", () => {
    const all = planHanging(works(10), { rooms: 2, second: everything });
    const second = all.rooms[1];
    const inside = (pose: { x: number; z: number }) => Math.abs(pose.x - second.cx) < second.x / 2 && Math.abs(pose.z - second.cz) < second.z / 2;
    const wall = lookingOut(all, "garden2")!;
    expect(wall).toMatchObject({ z: second.cz, yaw: -Math.PI / 2, pitch: 0 });
    expect(inside(wall)).toBe(true);
    const west = lookingOut(all, "corner2West")!;
    const east = lookingOut(all, "corner2East")!;
    expect(inside(west) && inside(east)).toBe(true);
    // Each stands on the diagonal from its corner and looks along it: north-west, a quarter turn left of north halved, and north-east.
    const corner = all.corners.find((one) => one.side === "west")!;
    expect(west.x - corner.x).toBeCloseTo(west.z - corner.z);
    expect(west.yaw).toBeCloseTo(Math.PI * 0.25);
    expect(east.yaw).toBeCloseTo(-Math.PI * 0.25);
    for (const glass of ["garden", "cornerWest", "cornerEast"] as const) expect(lookingOut(all, glass)).toBeNull();
    for (const glass of ["garden2", "corner2West", "corner2East"] as const) expect(lookingOut(plain, glass)).toBeNull();
  });

  it("keeps a work hung by hand on its wall beside a corner window, clear of the glass", () => {
    const hung = planHanging(
      works(8).map((item, i) => (i === 0 ? { ...item, pin: { room: 1, wall: "east" as const, s: -9, y: 1.5 } } : item)),
      { rooms: 2, second: { corners: { east: true } } },
    );
    const wall = wallsOf(hung.rooms[1])[2];
    const p = hung.placements[0];
    expect(p.byHand).toBe(true);
    expect((p.z - wall.oz) * wall.dz - p.w / 2).toBeCloseTo(HANGING.cornerGlass + HANGING.edge, 9);
  });
});
