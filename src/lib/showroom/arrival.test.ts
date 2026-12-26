import { describe, expect, it } from "vitest";

import looks from "../../../services/light/looks.json";
import { arrival, CEILING_EDGE, filled, gaze, leafOf, lookFrom, type Rooms, type Screen } from "./arrival";
import { builtStretch, FRAMES, HANGING, lensFor, onFloor, outerSize, planHanging, sees, wallsOf, workAt, type HangingPlan, type HungWork, type LookOut, type PlanRoom, type Work } from "./hanging";
import { LEAF, leavesOf } from "./leaf";
import { glazingOf, hangingOf, hungWorks, openingOptions } from "./opening";
import { NAME } from "./options";
import { LEDGE } from "./solid";

/** What a visitor sees first (D1080), in the rooms the photoreal look is tried in, in two stores' own, and in whatever anybody hangs. */

const screen = (width: number, height: number): Screen => ({ width, height, focal: height / (2 * Math.tan((lensFor(width, height) * Math.PI) / 360)) });
const WIDE = screen(1440, 810);
const PHONE = screen(390, 844);
/** A phone on its side, without and with its browser's bars. */
const LYING = [screen(844, 390), screen(844, 340)];
/** Laptops as their browsers leave them, a tablet on its side and a large window. */
const LAPTOPS = [screen(1366, 650), screen(1440, 800), screen(1024, 768), screen(1200, 800), screen(1920, 940)];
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
  "two very small works in two rooms": opened(Array(2).fill({ width: 0.3, height: 0.4 }), { passage: "slats" }),
  "six works and a window on the garden": opened(Array(6).fill({ width: 0.8, height: 1 }), { passage: "slats", garden: true }),
};

/**
 * Where in the picture something is, in points across it and down it: `up` metres over the floor above `x`, `z`. Reckoned here on its own, with the angles a visitor sees it under,
 * so that a fault in the rule's own arithmetic shows.
 */
function placed(look: LookOut, on: Screen, x: number, up: number, z: number): [number, number] {
  const [aside, ahead] = [(x - look.x) * Math.cos(look.yaw) - (z - look.z) * Math.sin(look.yaw), -(x - look.x) * Math.sin(look.yaw) - (z - look.z) * Math.cos(look.yaw)];
  const rise = Math.atan2(up - HANGING.eyeHeight, ahead) - look.pitch;
  const off = Math.hypot(ahead, up - HANGING.eyeHeight) * Math.cos(rise);
  return [on.width / 2 + (on.focal * aside) / off, on.height / 2 + labelled(on).down - on.focal * Math.tan(rise)];
}
/** The label as `showroom-css.ts` draws it: a card at the left foot of a wide screen, or along the whole foot, 153 points high and a line of 21 more where its words take two. */
const labelled = ({ width, height, corner = width >= 900 && width >= height }: Screen) =>
  corner ? { wide: 388 - width / 72, high: 235, down: 18 } : { wide: Infinity, high: width < 560 ? 174 : 153, down: width < 560 ? -62 : -51.5 };
const cornersOf = (work: HungWork, look: LookOut, on: Screen) =>
  [-0.5, 0.5].flatMap((end) => [-0.5, 0.5].map((side) => placed(look, on, work.x + end * work.w * work.nz, work.y + side * work.h, work.z - end * work.w * work.nx)));

/** How much of a work the label stands before: told from 225 points of it, those of the other room where the passage lets them be seen. */
function hiddenOf(work: HungWork, look: LookOut, on: Screen, plan: HangingPlan, room: PlanRoom): number {
  if ((look.x - work.x) * work.nx + (look.z - work.z) * work.nz <= 0) return 0;
  const label = labelled(on), parts = Array.from({ length: 15 }, (_, i) => (i + 0.5) / 15 - 0.5);
  const under = parts.flatMap((end) => parts.map((side) => ({ x: work.x + end * work.w * work.nz, y: work.y + side * work.h, z: work.z - end * work.w * work.nx }))).filter((to) => {
    if ((look.x - to.x) * Math.sin(look.yaw) + (look.z - to.z) * Math.cos(look.yaw) < 0.1) return false; // behind them
    const [across, down] = placed(look, on, to.x, to.y, to.z);
    return across > 0 && across < Math.min(label.wide, on.width) && down > on.height - label.high && down < on.height && (work.room === room.index || sees(plan, { x: look.x, y: HANGING.eyeHeight, z: look.z }, to));
  });
  return under.length / 225;
}

/** A visitor's first view: where they stand, the work before them, what fills the picture and, in words, what is wrong with it. */
function first(plan: HangingPlan, on: Screen, plaques: "beside" | "below" = "beside") {
  const out: string[] = [];
  const door = leafOf(plan, plaques);
  const look = arrival(plan, on, undefined, door);
  const work = plan.placements.find((p) => p.index === look.lead)!;
  const room = plan.rooms[work.room];
  if (work.room !== Math.min(...plan.placements.map((p) => p.room))) out.push("a room with works is passed by");
  // Nobody comes in with their back to a wall.
  if (Math.abs(look.x - room.cx) > room.x / 2 - 1 + 1e-6 || Math.abs(look.z - room.cz) > room.z / 2 - 1 + 1e-6) out.push("too near a wall");
  // Nor square on to one, as only in a drawing: every wall is seen fifteen degrees aslant or more.
  const aslant = (Math.abs(Math.asin(Math.sin(2 * look.yaw))) * 90) / Math.PI;
  if (aslant < 15 - 1e-6) out.push(`only ${aslant.toFixed(1)} degrees aslant`);
  const floor = onFloor(look.x, look.z, plan);
  if (Math.hypot(floor.x - look.x, floor.z - look.z) > 1e-6) out.push("not on the floor");
  const hit = workAt(plan, { x: look.x, y: HANGING.eyeHeight, z: look.z }, { x: work.x - look.x, y: work.y - HANGING.eyeHeight, z: work.z - look.z });
  if (hit?.index !== work.index) out.push("the work is not in sight");
  const label = labelled(on);
  for (const [across, down] of cornersOf(work, look, on)) {
    if (Math.min(across, on.width - across, down, on.height - down) < 0) out.push(`the work is cut at ${across.toFixed()}, ${down.toFixed()}`);
    if (across < label.wide && down > on.height - label.high) out.push(`the label covers the work at ${across.toFixed()}, ${down.toFixed()}`);
  }
  for (const p of plan.placements) {
    const share = hiddenOf(p, look, on, plan, room);
    if (share > 0.15) out.push(`the label stands before ${(100 * share).toFixed()} % of work ${p.index}`);
  }
  const seen = filled(plan, room, look, on);
  if (seen.first < 0.0015) out.push(`the work takes ${seen.first.toFixed(4)} of the picture`);
  if (seen.roof > 0.25) out.push(`the roof window takes ${seen.roof.toFixed(3)}`);
  if (seen.ceiling > 0.48) out.push(`the ceiling takes ${seen.ceiling.toFixed(3)}`);
  if (seen.glass > 1 / 3) out.push(`the garden takes ${seen.glass.toFixed(3)}`);
  return { ...seen, look, lead: look.lead, off: Math.hypot(work.x - look.x, work.z - look.z), door, faults: out };
}

/** Whether something is in the picture, clear of the label: `up` metres over the floor above `x`, `z`. */
function visible(look: LookOut, on: Screen, x: number, up: number, z: number, lower = 0): boolean {
  if ((look.x - x) * Math.sin(look.yaw) + (look.z - z) * Math.cos(look.yaw) < 0.1) return false; // behind them
  const [across, down] = placed(look, on, x, up, z);
  return across > 0 && across < on.width && down > 0 && down < on.height && (across > labelled(on).wide || down < on.height - labelled(on).high + lower);
}

describe("what fills a picture", () => {
  it("is reckoned with the ceiling the rooms are built with", () => {
    expect(CEILING_EDGE).toBeCloseTo(LEDGE.under + LEDGE.thick, 9);
  });

  it("comes to what a straight look at a wall six metres off gives by hand", () => {
    const wide: PlanRoom = { index: 0, cx: 0, cz: 0, x: 40, z: 14, h: 4 };
    const [placement] = planHanging([{ w: 2, h: 1 } as Work]).placements;
    const plan: Rooms = { rooms: [wide], passage: null, windows: [], corners: [], placements: [{ ...placement, run: "north", x: 0, z: -7, nx: 0, nz: 1 }] };
    const seen = filled(plan, wide, { x: 0, z: -1, yaw: 0, pitch: 0 }, WIDE);
    const [middle, metre] = [405 + 18, WIDE.focal / 6]; // the picture's middle, moved for the label, and a metre on that wall
    expect(seen.floor).toBeCloseTo((810 - middle - HANGING.eyeHeight * metre) / 810, 4);
    expect(seen.ceiling).toBeCloseTo((middle - (4 - CEILING_EDGE - HANGING.eyeHeight) * metre) / 810, 4);
    expect(seen.works).toBeCloseTo((2 * metre * metre) / (1440 * 810), 2);
    expect(seen).toMatchObject({ first: seen.works, whole: plan.placements, corner: false, roof: 0, way: 0, reveal: 0, glass: 0, near: expect.closeTo(6, 1) });
    // Three degrees up the wall's foot and its top are as much lower as these angles say.
    const up = filled(plan, wide, { x: 0, z: -1, yaw: 0, pitch: 0.05 }, WIDE);
    expect(up.floor).toBeCloseTo((810 - middle - WIDE.focal * Math.tan(Math.atan(HANGING.eyeHeight / 6) + 0.05)) / 810, 4);
    expect(up.ceiling).toBeCloseTo((middle - WIDE.focal * Math.tan(Math.atan((4 - CEILING_EDGE - HANGING.eyeHeight) / 6) - 0.05)) / 810, 4);
    // Looking the other way the opening is overhead, from 5.34 m behind the wall seen to 3.34 m before it.
    expect(filled(plan, wide, { x: 0, z: -6.9, yaw: Math.PI, pitch: 0 }, WIDE).roof).toBeGreaterThan(0.02);
    // The room's corner counts where it is seen to stand on the floor: from six metres, and not from two.
    expect(filled(plan, wide, { x: 16, z: -1, yaw: -0.4, pitch: 0 }, WIDE).corner).toBe(true);
    expect(filled(plan, wide, { x: 18.8, z: -5, yaw: -0.4, pitch: 0 }, WIDE).corner).toBe(false);
  });
});

describe("how far up a visitor looks as they come in", () => {
  it("is so far that what is thirty degrees up is in the picture, but no further than leaves a strip of floor before the corner they look into", () => {
    expect(gaze(9, WIDE)).toBe(0.14); // eight degrees
    expect(gaze(9, PHONE)).toBe(0.08); // four and a half on an upright phone, which holds the roof window as it is
    for (const on of [WIDE, PHONE, ...OTHERS, ...BESIDE]) {
      const high = labelled(on).wide < on.width ? on.height : on.height - labelled(on).high;
      for (const far of [5, 6, 7, 8, 10]) {
        const pitch = gaze(far, on);
        const [, foot] = placed({ x: 0, z: 0, yaw: 0, pitch }, on, 0, 0, -far);
        const [, above] = placed({ x: 0, z: 0, yaw: 0, pitch }, on, 0, HANGING.eyeHeight + Math.tan(Math.PI / 6), -1);
        if (pitch > 0) expect(foot).toBeLessThan(0.956 * high);
        expect(above > -0.01 * high || foot > 0.95 * high || pitch === 0.14, `${on.width} by ${on.height}, ${far} off: ${pitch}`).toBe(true);
      }
    }
  });
});

describe("what a visitor sees first (D1080)", () => {
  it.each(Object.entries(ROOMS))("is the room from across it, with its works, its roof window and a strip of floor, on a computer and on a phone: %s", (name, plan) => {
    for (const on of [WIDE, PHONE]) {
      const seen = first(plan, on, name === "below" ? "below" : "beside");
      expect(seen.faults).toEqual([]);
      expect(seen).toMatchObject({ corner: true });
      expect(seen.near).toBeGreaterThan(3); // a room, and not a wall
      // A tenth of the picture, about, and a strip of floor before the corner; a very high room shows its roof window to nobody who looks along its wall.
      if (plan.rooms[0].h < 4.1) expect(seen.roof).toBeGreaterThan(0.04);
      expect(seen.floor).toBeGreaterThan(on === PHONE ? 0.1 : 0.005);
    }
  });

  it("is, where each of two rooms has one work, the first beside the passage and the other one through it", () => {
    const plan = planHanging([{ w: 0.773, h: 1.14 }, { w: 0.773, h: 1.14 }], { rooms: 2 });
    for (const on of [WIDE, PHONE]) {
      const seen = first(plan, on);
      expect(seen).toMatchObject({ lead: 0, corner: true, faults: [] });
      expect(seen.whole.map((p) => p.index).sort()).toEqual([0, 1]); // both whole, and the room they are in
      expect(seen.way).toBeGreaterThan(2 * seen.reveal); // the way through, and not the passage's sides
      expect(seen.off).toBeGreaterThan(5);
    }
    // Two too wide for that wall: the first hangs on another.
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

  it("has no work behind the label on a laptop or a tablet, on a phone on its side, and where a panel takes a part of a wide screen", () => {
    const screens = [...LAPTOPS, ...LYING, ...BESIDE];
    const out = Object.entries(ROOMS).flatMap(([name, plan]) => wrong(name, plan, screens));
    for (const count of [1, 3, 7, 12, 20]) out.push(...wrong(String(count), planHanging(sized(count), { rooms: count > 8 ? 2 : 1 }), screens));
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

  it("is looked at less far up where a work is large or hangs low, so that it stands whole over the label, on a phone on its side and beside an open panel too", () => {
    const out: string[] = [];
    const whole = (name: string, plan: HangingPlan, screens: readonly Screen[]) => {
      out.push(...wrong(name, plan, screens));
      for (const on of screens) if (!first(plan, on).whole.length) out.push(`${name}, ${on.width} by ${on.height}: no work is whole`);
    };
    for (const [w, h] of [[2, 1], [3, 0.75], [2.4, 1.6]]) whole(`${w} by ${h}`, planHanging([outerSize(w, h, FRAMES.black)]), [WIDE, screen(1366, 650), PHONE, ...LYING, ...BESIDE]);
    for (const count of [2, 3]) whole(`${count} of 1.5 by 2`, planHanging(Array(count).fill(outerSize(1.5, 2, FRAMES.black))), [WIDE, screen(1366, 650), PHONE, ...LYING]);
    const low = { ...outerSize(0.59, 2.34, FRAMES.black), pin: { room: 1 as const, wall: "passage" as const, s: 0.14, y: 0.49 } };
    whole("one hung low", planHanging([low], { rooms: 2 }), [screen(360, 640), PHONE, WIDE]);
    expect(out).toEqual([]);
  });

  it("cuts no work that hangs in two rows, or low on a wall, on a laptop either", () => {
    const out: string[] = [];
    const rows = (count: number, wall: "west" | "north" | "east") => Array.from({ length: count }, (_, i) => ({ ...outerSize(0.5, 0.7, FRAMES.black), pin: { room: 0 as const, wall, s: ((i >> 1) - (count / 2 - 1) / 2) * 0.85, y: i % 2 ? 1.02 : 1.98 } }));
    for (const wall of ["west", "north", "east"] as const) {
      for (const count of [2, 4, 6, 8]) out.push(...wrong(`${count} in two rows, ${wall}`, planHanging(rows(count, wall)), [WIDE, PHONE, screen(1366, 650), screen(1920, 940), screen(844, 390)]));
    }
    expect(out).toEqual([]);
  });

  it("is seen from a place that whatever stands on the floor leaves free", () => {
    const plan = planHanging(sized(7));
    const free = (spot: { x: number; z: number }) => ({ x: Math.max(0.5, spot.x), z: spot.z });
    expect(arrival(plan, WIDE, free).x).toBeGreaterThanOrEqual(0.5);
    expect(arrival(plan, WIDE, free).lead).not.toBeNull();
  });

  it("never has the store's name in it, which stands on the wall behind them where no work hangs", () => {
    let bare = 0;
    const garden = Object.fromEntries([[0.8, 1], [0.5, 0.7], [0.6, 0.6]].map(([width, height]) => [`six of ${width} by ${height} with a garden`, opened(Array(6).fill({ width, height }), { passage: "slats", garden: true })]));
    for (const [name, plan] of Object.entries({ ...ROOMS, ...garden })) {
      const [room] = plan.rooms;
      if (plan.placements.some((p) => p.room === 0 && p.run === "south")) continue;
      bare += 1;
      for (const on of [WIDE, screen(1200, 800), PHONE, screen(1280, 577), screen(1366, 600), ...LAPTOPS, ...OTHERS]) {
        const { look } = first(plan, on, name === "below" ? "below" : "beside");
        // The words of a label that fit in one line leave it 21 points lower.
        const lower = labelled(on).high === 153 ? 0 : 21;
        const seen = Array.from({ length: 12 }, (_, i) => 1.5 + i * 0.05).some((up) => Array.from({ length: 21 }, (_, i) => i / 20 - 0.5).some((end) => visible(look, on, room.cx + end * NAME.wide(room), up, room.cz + room.z / 2, lower)));
        expect(seen, `${name}, ${on.width} by ${on.height}`).toBe(false);
      }
    }
    expect(bare).toBeGreaterThan(5);
  });

  it("goes by the service door only where the visitor is in the same room", () => {
    const pinned = [-1.6, 0, 1.6].map((s) => ({ ...outerSize(0.5, 0.7, FRAMES.black), pin: { room: 1 as const, wall: "west" as const, s, y: 1.5 } }));
    const plan = planHanging(pinned, { rooms: 2, garden: true });
    for (const on of [WIDE, PHONE]) expect(arrival(plan, on, undefined, leafOf(plan, "beside"))).toEqual(arrival(plan, on));
  });

  it("is the far wall from the near one in a room without works", () => {
    const plan = planHanging([]);
    expect(arrival(plan, WIDE)).toEqual({ x: 0, z: plan.rooms[0].z / 2 - 1.1, yaw: 0, pitch: 0, lead: null });
  });
});

describe("where the service door is (D1080)", () => {
  it("is beside a corner of the first room, clear of works, labels, glass and the store's name, and never beside the way to the second", () => {
    let places = 0;
    // A very large work is whole in no first picture on a phone: its room has a door all the same.
    const large = Object.fromEntries(([[3, 1.2, 1, 2], [2.4, 1.6, 2, 2], [3, 2, 2, 1]] as const).map(([w, h, count, rooms]) => [`${count} of ${w} by ${h}`, planHanging(Array(count).fill(outerSize(w, h, FRAMES.canvas)), { rooms })]));
    for (const [name, plan] of Object.entries({ ...ROOMS, ...large })) {
      const [room] = plan.rooms;
      const door = leafOf(plan, "beside"), all = leavesOf(plan, "beside");
      expect(door === null, name).toBe(all.length === 0);
      if (door) expect(all).toContainEqual(door);
      expect(leafOf(plan, "beside")).toBe(door); // asked for by every wall of the room: reckoned once
      for (const { wall, at, hinge } of all) {
        places += 1;
        const [from, to] = [at - LEAF.wide / 2, at + LEAF.wide / 2], [a, b] = builtStretch(plan, room, wall);
        expect(hinge < 0 ? from : wall.length - to, name).toBeCloseTo(0.35, 9);
        expect([from - a, b - to].every((left) => left > 0.2), name).toBe(true);
        expect(wall.name === "north" && plan.passage, name).toBeFalsy();
        expect(wall.name === "east" && plan.windows.some((one) => one.room === 0), name).toBe(false);
        const here = plan.placements.filter((p) => p.room === 0 && p.nx === wall.nx && p.nz === wall.nz);
        for (const p of here) {
          const middle = (p.x - wall.ox) * wall.dx + (p.z - wall.oz) * wall.dz;
          expect(middle + p.w / 2 < from - 0.3 || middle - p.w / 2 > to + 0.3, `${name}: work ${p.index}`).toBe(true);
        }
        if (wall.name === "south" && !here.length) expect(Math.abs(at - wall.length / 2) - LEAF.wide / 2).toBeGreaterThan(NAME.wide(room) / 2 + 0.3);
      }
    }
    expect(places).toBeGreaterThan(20);
    expect(wallsOf(ROOMS.tiles.rooms[0]).map((wall) => wall.name)).toEqual(["west", "north", "east", "south"]);
  });

  it("is where a visitor sees all of it as they come in: on a phone in every room, on a computer in most", () => {
    for (const on of [WIDE, screen(1200, 800), PHONE]) {
      // There no work may stand behind the label, and the roof window goes before the door.
      const lost = Object.entries(ROOMS).filter(([, plan]) => {
        const door = leafOf(plan, "beside")!, { wall, at } = door, look = arrival(plan, on, undefined, door);
        return ![-LEAF.wide / 2, LEAF.wide / 2].every((end) => visible(look, on, wall.ox + wall.dx * (at + end), LEAF.lever, wall.oz + wall.dz * (at + end)));
      });
      expect(lost.length, `${on.width}: ${lost.map(([name]) => name).join(", ")}`).toBeLessThan(on === PHONE ? 1 : 7);
    }
  });
});

describe("a walk over the floor (D1080)", () => {
  it("never leaves a visitor before bare walls: they keep their look where it ends at something, and else turn to a work as they go", () => {
    const count = { kept: 0, turned: 0, whole: 0 };
    for (const [name, plan] of Object.entries(ROOMS)) for (const on of [WIDE, PHONE]) {
      const { look } = first(plan, on, name === "below" ? "below" : "beside");
      for (const room of plan.rooms) for (const across of [-0.4, -0.2, 0, 0.2, 0.4]) for (const along of [-0.4, -0.2, 0, 0.2, 0.4]) {
        const at = { ...onFloor(room.cx + across * room.x, room.cz + along * room.z, plan), yaw: look.yaw, pitch: look.pitch * 0.3 };
        const to = lookFrom(plan, room, at, on), before = filled(plan, room, at, on);
        if (before.works + before.way + before.glass > 0.003 || !plan.placements.some((p) => p.room === room.index)) {
          expect(to).toBe(at);
          count.kept += 1;
          continue;
        }
        const ahead = { x: -Math.sin(to.yaw) * Math.cos(to.pitch), y: Math.sin(to.pitch), z: -Math.cos(to.yaw) * Math.cos(to.pitch) };
        expect(workAt(plan, { x: at.x, y: HANGING.eyeHeight, z: at.z }, ahead), `${name}, ${on.width} by ${on.height}, at ${at.x.toFixed(1)}, ${at.z.toFixed(1)}`).not.toBeNull();
        expect(to).toMatchObject({ x: at.x, z: at.z });
        count.turned += 1;
        if (filled(plan, room, to, on).whole.length > 0) count.whole += 1;
      }
    }
    expect(count.kept).toBeGreaterThan(count.turned);
    expect(count.turned).toBeGreaterThan(100);
    expect(count.whole).toBeGreaterThan(0.8 * count.turned); // the nearest work that is whole from there goes before a nearer one that is not
  });

  it("goes on into the passage as the visitor looked", () => {
    const at = { x: 0, z: -4, yaw: 2, pitch: 0.1 };
    expect(lookFrom(ROOMS["two small prints in two rooms"], undefined, at, WIDE)).toBe(at);
  });
});
