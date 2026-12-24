import { describe, expect, it } from "vitest";

import looks from "../../../services/light/looks.json";
import { arrival, CEILING, filled, type Rooms, type Screen } from "./arrival";
import { FRAMES, HANGING, lensFor, onFloor, outerSize, planHanging, workAt, type HangingPlan, type HungWork, type LookOut, type PlanRoom, type Work } from "./hanging";
import { glazingOf, hangingOf, hungWorks, openingOptions } from "./opening";
import { LEDGE, roofOf } from "./solid";

/** What a visitor sees first (D1080), in the rooms the photoreal look is tried in, in two stores' own, and in whatever anybody hangs. */

const screen = (width: number, height: number): Screen => ({ width, height, focal: height / (2 * Math.tan((lensFor(width, height) * Math.PI) / 360)) });
const WIDE = screen(1440, 810);
const PHONE = screen(390, 844);
/** A phone on its side, without and with its browser's bars. */
const LYING = [screen(844, 390), screen(844, 340)];
/** A laptop, a very wide window, a phone with its browser's bars and one on its side, a tablet. */
const OTHERS = [screen(1280, 640), screen(1920, 820), screen(390, 664), ...LYING, screen(820, 1180)];
/** What an open panel leaves of a tablet on its side and of a narrow window: the label stands at the left foot, where the whole page has it. */
const BESIDE = [screen(1180, 820), screen(1024, 768), screen(1200, 700)].map((on) => ({ ...on, width: on.width - 364, corner: true }));

function opened(works: readonly { width: number; height: number; unsized?: boolean }[], choices: object): HangingPlan {
  const options = openingOptions({ works, options: { count: works.length, ...choices } });
  return hangingOf(hungWorks(works, options).items, options, glazingOf(options));
}

const { shows, rooms }: { shows: Record<string, { works: { width: number; height: number }[] }>; rooms: Record<string, { show: string; choices: object }> } = looks;
const print = { width: 0.467, height: 0.7 };
const nameless = { ...print, unsized: true }; // nobody gave it a size: it hangs larger where the walls have room
const ROOMS: Record<string, HangingPlan> = {
  ...Object.fromEntries(Object.entries(rooms).map(([name, { show, choices }]) => [name, opened(shows[show].works, choices)])),
  "ten small prints in two rooms": opened([...Array<typeof print>(8).fill(print), { width: 0.7, height: 0.394 }, { width: 0.7, height: 0.525 }], { passage: "black" }),
  "ten works of no size in two rooms": opened([...Array<typeof nameless>(8).fill(nameless), { width: 0.7, height: 0.394, unsized: true }, { width: 0.7, height: 0.525, unsized: true }], { passage: "black" }),
  "two small prints in two rooms": opened([print, print], { passage: "slats" }),
  "two works of no size in two rooms": opened([nameless, nameless], { passage: "slats" }),
};

/**
 * How many points of the work's height the label covers, reckoned from the work's two lower corners and not as `filled()` does, in strips: so what is less than half a strip
 * behind it does not count. The label as `showroom-css.ts` draws it: a card at the left foot of a wide screen, or along the whole foot, 153 points high and a line of 21 more
 * where its words take two.
 */
function underLabel(work: HungWork, look: LookOut, { width, height, focal, corner = width >= 900 && width >= height }: Screen): number {
  const label = corner ? { wide: 388 - width / 72, high: 235, down: 18 } : { wide: Infinity, high: width < 560 ? 174 : 153, down: width < 560 ? -62 : -51.5 };
  const [sin, cos] = [Math.sin(look.yaw), Math.cos(look.yaw)];
  const corners = [-0.5, 0.5].map((end) => {
    const [x, z] = [work.x + end * work.w * work.nz - look.x, work.z - end * work.w * work.nx - look.z];
    const off = -x * sin - z * cos;
    return { across: width / 2 + (focal * (x * cos - z * sin)) / off, down: height / 2 + label.down + (focal * (HANGING.eyeHeight - work.y + work.h / 2)) / off };
  });
  return Math.max(0, ...corners.map(({ across, down }) => (across < label.wide ? down - (height - label.high) : 0)));
}

/** A visitor's first view: where they stand, the work before them, what fills the picture and, in words, what is wrong with it. */
function first(plan: HangingPlan, on: Screen) {
  const out: string[] = [];
  const look = arrival(plan, on);
  const work = plan.placements.find((p) => p.index === look.lead)!;
  const room = plan.rooms[work.room];
  if (work.room !== Math.min(...plan.placements.map((p) => p.room))) out.push("a room with works is passed by");
  if (Math.abs(look.x - room.cx) > room.x / 2 - HANGING.wallClearance + 1e-6 || Math.abs(look.z - room.cz) > room.z / 2 - HANGING.wallClearance + 1e-6) out.push("too near a wall");
  const floor = onFloor(look.x, look.z, plan);
  if (Math.hypot(floor.x - look.x, floor.z - look.z) > 1e-6) out.push("not on the floor");
  const hit = workAt(plan, { x: look.x, y: HANGING.eyeHeight, z: look.z }, { x: work.x - look.x, y: work.y - HANGING.eyeHeight, z: work.z - look.z });
  if (hit?.index !== work.index) out.push("the work is not in sight");
  const covered = underLabel(work, look, on);
  if (covered > 3) out.push(`the label covers ${covered.toFixed()} points of the work`);
  const seen = filled(plan, room, look, on, work);
  if (seen.cut) out.push("the work is cut");
  if (seen.first < 0.01) out.push(`the work takes ${seen.first.toFixed(3)} of the picture`);
  if (seen.roof > 0.01) out.push(`the roof window takes ${seen.roof.toFixed(3)}`);
  if (seen.ceiling > 0.16) out.push(`the ceiling takes ${seen.ceiling.toFixed(3)}`);
  if (seen.glass > 1 / 3) out.push(`the garden takes ${seen.glass.toFixed(3)}`);
  return { ...seen, lead: look.lead, off: Math.hypot(work.x - look.x, work.z - look.z), faults: out };
}

describe("what fills a picture", () => {
  it("is reckoned with the ceiling the rooms are built with", () => {
    expect(roofOf({ x: 1, z: 1 } as PlanRoom).half).toEqual([CEILING.x, CEILING.z]);
    expect(CEILING.edge).toBeCloseTo(LEDGE.under + LEDGE.thick, 9);
  });

  it("comes to what a straight look at a wall six metres off gives by hand", () => {
    const wide: PlanRoom = { index: 0, cx: 0, cz: 0, x: 40, z: 14, h: 4 };
    const [placement] = planHanging([{ w: 2, h: 1 } as Work]).placements;
    const plan: Rooms = { rooms: [wide], passage: null, windows: [], corners: [], placements: [{ ...placement, run: "north", x: 0, z: -7, nx: 0, nz: 1 }] };
    const seen = filled(plan, wide, { x: 0, z: -1, yaw: 0 }, WIDE, plan.placements[0]);
    const [middle, metre] = [405 + 18, WIDE.focal / 6]; // the picture's middle, moved for the label, and a metre on that wall
    expect(seen.floor).toBeCloseTo((810 - middle - HANGING.eyeHeight * metre) / 810, 4);
    expect(seen.ceiling).toBeCloseTo((middle - (4 - CEILING.edge - HANGING.eyeHeight) * metre) / 810, 4);
    expect(seen.works).toBeCloseTo((2 * metre * metre) / (1440 * 810), 2);
    expect(seen).toMatchObject({ first: seen.works, cut: false, sides: false, corner: false, roof: 0, way: 0, reveal: 0, glass: 0 });
    // Looking the other way the opening is overhead, from 5.34 m behind the wall seen to 3.34 m before it.
    expect(filled(plan, wide, { x: 0, z: -6.9, yaw: Math.PI }, WIDE).roof).toBeGreaterThan(0.02);
    // The room's corner counts where it is seen to stand on the floor: from six metres, and not from two.
    expect(filled(plan, wide, { x: 16, z: -1, yaw: -0.4 }, WIDE).corner).toBe(true);
    expect(filled(plan, wide, { x: 18.8, z: -5, yaw: -0.4 }, WIDE).corner).toBe(false);
  });
});

describe("what a visitor sees first (D1080)", () => {
  it.each(Object.entries(ROOMS))("is a work and not the roof, on a computer and on a phone: %s", (name, plan) => {
    for (const on of [WIDE, PHONE]) {
      const seen = first(plan, on);
      expect(seen.faults).toEqual([]);
      // Works take a twelfth of the picture, or not much less; small ones in a low room half of that, and one in each of two rooms a little less again.
      expect(seen.works).toBeGreaterThan(name.startsWith("two") ? 0.02 : ["tiles", "below"].includes(name) ? 0.04 : 0.06);
      // There is floor before the visitor, but where one small print hangs beside a passage: from as far off as that takes it is lost on its wall.
      if (!name.startsWith("two small")) expect(seen.floor).toBeGreaterThan(0.025);
      // On either side is something to look at.
      expect(seen.sides || seen.corner).toBe(true);
    }
  });

  it("is, where each of two rooms has one work, the first beside the passage and the other one through it", () => {
    const plan = planHanging([{ w: 0.773, h: 1.14 }, { w: 0.773, h: 1.14 }], { rooms: 2 });
    const [wide, upright] = [first(plan, WIDE), first(plan, PHONE)];
    expect(wide).toMatchObject({ lead: 0, sides: true, corner: true, faults: [] }); // both whole, and the room they are in
    expect(wide.way).toBeGreaterThan(2 * wide.reveal); // the way through, and not the passage's sides
    // An upright picture has no room for both: the first between its corner and a strip of the doorway, and nothing of the passage's sides.
    expect(upright).toMatchObject({ lead: 0, sides: false, corner: true, beyond: false, reveal: 0, faults: [] });
    expect(upright.way).toBeGreaterThan(0.03);
    expect(upright.way).toBeLessThan(0.1);
    for (const seen of [wide, upright]) expect(seen.floor).toBeGreaterThan(0.025);
    expect(wide.off).toBeGreaterThan(5);
    expect(upright.off).toBeGreaterThan(4);
    // Two too wide for that wall: the first hangs on another, and is seen alone.
    const large = planHanging([{ w: 1.64, h: 1.24 }, { w: 1.64, h: 1.24 }], { rooms: 2 });
    for (const on of [WIDE, PHONE]) expect(first(large, on)).toMatchObject({ lead: 0, faults: [] });
  });

  const CM: readonly [number, number][] = [[50, 75], [40, 60], [60, 90], [160, 90], [80, 120], [120, 90]];
  const sized = (count: number): Work[] => Array.from({ length: count }, (_, i) => outerSize(CM[i % 6][0] / 100, CM[i % 6][1] / 100, FRAMES.black));
  const wrong = (name: string, plan: HangingPlan, screens: readonly Screen[]) => screens.flatMap((on) => first(plan, on).faults.map((fault) => `${name}, ${on.width} by ${on.height}: ${fault}`));

  it("is a work wherever one hangs, or thirty, with and without windows on the garden, on any screen", () => {
    const glass = { "no windows": {}, "a garden": { garden: true }, "corner windows": { corners: { west: true, east: true } }, "all of them": { garden: true, corners: { west: true, east: true }, second: { garden: true } } };
    const out: string[] = [];
    for (const count of [1, 2, 4, 9, 30]) {
      for (const rooms of [1, 2] as const) {
        for (const [name, options] of Object.entries(glass)) out.push(...wrong(`${count} in ${rooms}, ${name}`, planHanging(sized(count), { rooms, ...options }), count === 4 ? [WIDE, PHONE, ...OTHERS] : [WIDE, PHONE]));
      }
    }
    expect(out).toEqual([]);
  });

  it("is clear of the label on a phone on its side, and where a panel takes a part of a wide screen", () => {
    const out = Object.entries(ROOMS).flatMap(([name, plan]) => wrong(name, plan, [...LYING, ...BESIDE]));
    for (const count of [1, 3, 7, 12, 20]) out.push(...wrong(String(count), planHanging(sized(count), { rooms: count > 8 ? 2 : 1 }), [...LYING, ...BESIDE]));
    expect(out).toEqual([]);
  });

  it("is one where it is very large or very small, or was hung by hand", () => {
    const out: string[] = [];
    for (const [w, h] of [[2.4, 1.6], [1.9, 2.4], [3, 1.2], [0.2, 0.3]]) out.push(...wrong(`${w} by ${h}`, planHanging([outerSize(w, h, FRAMES.canvas)]), [WIDE, PHONE]));
    for (const wall of ["west", "north", "east"] as const) {
      for (const s of [-3, 0, 3]) for (const y of [0.9, 1.5, 2.2]) out.push(...wrong(`${wall} ${s}, ${y} up`, planHanging([{ ...outerSize(0.6, 0.8, FRAMES.black), pin: { room: 0, wall, s, y } }]), [WIDE, PHONE]));
    }
    expect(out).toEqual([]);
  });

  it("is seen from a place that whatever stands on the floor leaves free", () => {
    const plan = planHanging(sized(7));
    const free = (spot: { x: number; z: number }) => ({ x: Math.max(0.5, spot.x), z: spot.z });
    expect(arrival(plan, WIDE, free).x).toBeGreaterThanOrEqual(0.5);
    expect(arrival(plan, WIDE, free).lead).not.toBeNull();
  });

  it("is the far wall from the near one in a room without works", () => {
    const plan = planHanging([]);
    expect(arrival(plan, WIDE)).toEqual({ x: 0, z: plan.rooms[0].z / 2 - 1.1, yaw: 0, pitch: 0, lead: null });
  });
});
