import { describe, expect, it } from "vitest";

import { arrival, filled } from "./arrival";
import { benchesOf, besideBenches, FRAMES, HANGING, HUNG_CLOSE, lampBeside, lensFor, onRail, outerSize, planHanging, planksOf, regionOf, standpoint, workAt, type HangingOptions, type HangingPlan, type HungWork, type StandView, type Work } from "./hanging";
import { RAIL_OFFSET } from "./options";

/** Works hung in groups (D1080, `grouping.ts`): what a visitor would call a fault, for any collection, and what a curator would do with a few that are easy to say. */

const works = (sizes: readonly (readonly [number, number])[]): Work[] => sizes.map(([w, h]) => outerSize(w, h, FRAMES.black));
const same = (n: number, w = 0.4, h = 0.6) => works(Array.from({ length: n }, () => [w, h] as const));
const inGroups = (items: Work[], options: HangingOptions = {}) => planHanging(items, { ...options, inGroups: true });

/** The walk round the rooms: the first room's west wall, the wall left of the passage, the second room, the wall right of it, and the rest of the first room. */
const walked = (plan: HangingPlan, { room, run, s }: HungWork) => {
  const wall = plan.runs.find((one) => one.room === room && one.name === run)!;
  if (wall.hole) return s < wall.hole[0] ? 1 : 5;
  if (room === 1) return 1 + ["west", "north", "east"].indexOf(run) + 1;
  return plan.passage ? ({ west: 0, east: 6, south: 7 } as Record<string, number>)[run] : ["west", "north", "east", "south"].indexOf(run);
};
const inOrder = (plan: HangingPlan) => plan.placements.map((p) => walked(plan, p)).every((at, i, all) => i === 0 || at >= all[i - 1]);

/** The works of one stretch of wall as the groups they are seen as: what hangs closer than half a metre and a hair belongs together. */
function groupsOn(works: readonly HungWork[]): HungWork[][] {
  const groups: HungWork[][] = [];
  let to = -Infinity;
  for (const p of [...works].sort((a, b) => a.s - a.w / 2 - (b.s - b.w / 2))) {
    if (p.s - p.w / 2 > to + 0.5 + 1e-6) groups.push([]);
    groups.at(-1)!.push(p);
    to = Math.max(to, p.s + p.w / 2);
  }
  return groups;
}

/** Where a visitor stands who has walked up to a work: kept off the benches the room has (the ordinary look's), as `room.ts` does. */
const stood = (plan: HangingPlan, p: HungWork, view: StandView) => {
  const stand = standpoint(p, plan.rooms[p.room], view);
  return { ...stand, ...besideBenches(planksOf(plan), stand.x, stand.z, p.nx, p.nz) };
};

/** The work a visitor is shown first as they come in, on a computer and on a phone, and all that are whole in their picture (`arrival.ts`). */
const firstViews = (plan: HangingPlan) =>
  [[1440, 810], [390, 844]].map(([width, height]) => {
    const screen = { width, height, focal: height / (2 * Math.tan((lensFor(width, height) * Math.PI) / 360)) };
    const look = arrival(plan, screen);
    const lead = plan.placements.find(({ index }) => index === look.lead)!;
    return { lead: look.lead, whole: filled(plan, plan.rooms[lead.room], look, screen).whole.map((p) => p.index) };
  });

/** Everything that is wrong with works hung in groups, in words. */
function faults(items: Work[], options: HangingOptions): string[] {
  const out: string[] = [];
  const plan = inGroups(items, options);
  const { placements, runs, rooms } = plan;
  if (placements.length !== items.length || items.some((_, i) => !placements[i])) return ["not every work is hung"];
  if (!inOrder(plan)) out.push("the works hang out of order");
  for (const room of rooms) if (items.length >= rooms.length && !placements.some((p) => p.room === room.index)) out.push(`room ${room.index + 1} is bare`);
  if (rooms[0].x > planHanging(items, options).rooms[0].x + 1e-9) out.push("the rooms are larger than for works hung evenly");
  for (const run of runs) {
    const here = placements.filter((p) => p.room === run.room && p.run === run.name);
    if (here.length !== run.count) out.push(`the ${run.name} wall counts ${run.count} and holds ${here.length}`);
    for (const [from, to] of run.hole ? [[0, run.hole[0]], [run.hole[1], run.length]] : [[0, run.length]]) {
      const groups = groupsOn(here.filter((p) => p.s > from && p.s < to));
      groups.forEach((group, k) => {
        const [left, right] = [Math.min(...group.map((p) => p.s - p.w / 2)), Math.max(...group.map((p) => p.s + p.w / 2))];
        const end = run.hole ? 0.35 : 0.7;
        if (group.length > 4) out.push(`${group.length} works hang as one group on the ${run.name} wall`);
        if (left - from < end - 1e-6 || to - right < end - 1e-6) out.push(`a group on the ${run.name} wall is too near a corner`);
        if (k > 0 && left - Math.max(...groups[k - 1].map((p) => p.s + p.w / 2)) < 1.5 - 1e-6) out.push(`two groups on the ${run.name} wall are less than 1.5 m apart`);
        group.forEach((p, i) => {
          if (p.y - p.h / 2 < HUNG_CLOSE.low - 1e-6 || p.y + p.h / 2 > rooms[run.room].h - HANGING.top + 1e-6) out.push(`work ${p.index} hangs too low or too high`);
          for (const q of group.slice(0, i)) {
            const [beside, over] = [Math.abs(p.s - q.s) - (p.w + q.w) / 2, Math.abs(p.y - q.y) - (p.h + q.h) / 2];
            if (beside < 0.25 - 1e-6 && over < HUNG_CLOSE.over - 1e-6) out.push(`works ${p.index} and ${q.index} hang too close`);
          }
        });
      });
    }
  }
  // Whoever stands before a work has that one in view, a lower or an upper one of a block too.
  for (const p of placements) {
    const stand = stood(plan, p, { focal: 800, safeWidth: 860, safeHeight: 680 });
    const hit = workAt(plan, stand, { x: stand.tx - stand.x, y: stand.ty - stand.y, z: stand.tz - stand.z });
    if (hit?.index !== p.index || regionOf(plan, stand.x, stand.z) !== p.room) out.push(`work ${p.index} is not seen from where one stands before it`);
  }
  return out;
}

describe("works hung in groups", () => {
  const collections: Record<string, readonly (readonly [number, number])[]> = {
    "small prints": [[0.4, 0.5]],
    "one size": [[0.6, 0.9]],
    "small and large ones": [[0.3, 0.4], [1.6, 1.1], [0.5, 0.7], [0.45, 0.35], [0.9, 1.2], [0.35, 0.35], [2, 1.3]],
    "wide ones": [[1.4, 0.8], [0.7, 0.4], [1.1, 0.7]],
  };
  for (const [name, sizes] of Object.entries(collections))
    for (const rooms of [1, 2] as const)
      it(`keep their order, clear of each other and of the corners, in ${rooms === 1 ? "one room" : "two rooms"} of ${name}`, () => {
        for (const glass of [{}, { garden: true }, { corners: { west: true } }] satisfies HangingOptions[])
          for (const n of [1, 2, 3, 4, 5, 6, 7, 9, 12, 16, 21, 30]) {
            const items = works(Array.from({ length: n }, (_, i) => sizes[i % sizes.length]));
            expect([n, glass, faults(items, { ...glass, rooms })]).toEqual([n, glass, []]);
          }
      });

  it("hang a few of one size as one group where a visitor looks first, and a large one by itself", () => {
    for (const n of [1, 2, 3]) {
      const { placements } = inGroups(same(n));
      expect(placements.map(({ run }) => run)).toEqual(Array(n).fill("north"));
      expect(groupsOn(placements)).toHaveLength(1);
      expect(placements.reduce((total, p) => total + p.x, 0)).toBeCloseTo(0);
    }
    // Two large ones of a kind are a pair as well, and three a row, never three by themselves on one wall.
    const eight = inGroups(works([[1.45, 1], [1.2, 0.85], [1.55, 0.83], [1.3, 0.95], [1.2, 0.85], [1.3, 0.81], [0.9, 0.78], [0.9, 0.61]]));
    expect(eight.runs.map((run) => groupsOn(eight.placements.filter((p) => p.run === run.name)).filter((group) => group.length === 1).length).every((alone) => alone < 2)).toBe(true);
    expect(inGroups(same(2, 1.4, 1)).placements.map(({ run }) => run)).toEqual(["north", "north"]);
    // Each group by a wall of its own, the large one where a visitor looks first.
    const plan = inGroups(works([[0.4, 0.5], [0.4, 0.5], [1.8, 1.2], [0.4, 0.5], [0.4, 0.5]]));
    const large = plan.placements[2];
    expect(groupsOn(plan.placements.filter(({ run }) => run === large.run)).find((group) => group.includes(large))).toEqual([large]);
    expect(large.run).toBe("north");
    // A larger show gets a little more room for that.
    const more = inGroups(works([[0.4, 0.5], [0.4, 0.5], [1.8, 1.2], ...Array.from({ length: 5 }, () => [0.4, 0.5] as const)]));
    expect(more.placements.filter(({ run }) => run === "north").map(({ index }) => index)).toEqual([2]);
  });

  it("never leave the first of two rooms bare: one hangs beside the passage, and of two the other where it is seen through it", () => {
    const one = inGroups(same(1), { rooms: 2 });
    expect(one.placements[0]).toMatchObject({ room: 0, run: "north" });
    const two = inGroups(same(2, 0.7, 1.05), { rooms: 2 });
    expect(two.placements.map(({ room, run }) => [room, run])).toEqual([[0, "north"], [1, "north"]]);
    expect(two.placements[1].x).toBeCloseTo(0);
    expect(two.focal).toBe(1);
    for (const view of firstViews(two)) expect(view).toMatchObject({ lead: 0, whole: expect.arrayContaining([0]) });
  });

  it("show whoever comes in a whole work first, clear of the label", () => {
    for (const items of [same(1), same(2, 0.6, 0.8), same(6), same(12), works(Array.from({ length: 30 }, (_, i) => collections["small and large ones"][i % 7]))])
      for (const { lead, whole } of firstViews(inGroups(items, { rooms: items.length > 12 ? 2 : 1 }))) expect(whole).toContain(lead);
  });

  it("are seen whole by whoever walks up to one, on a computer and on a phone: a room too small to look at a large work from beside a bench has none", () => {
    const shows = [[[1.6, 1.1]], [[2, 1.3]], [[1.2, 1.6]], [[1.2, 0.9], [1.2, 0.9], [1.2, 0.9]], [[1, 1.4], [1, 1.4], [1, 1.4], [1, 1.4]], [[0.5, 0.7], [0.5, 0.7], [1.8, 1.2], [0.5, 0.7], [0.5, 0.7]]] as const;
    for (const show of shows) {
      const plan = inGroups(works(show));
      expect(plan.rooms[0].x).toBeLessThan(HANGING.minWidth);
      expect([planksOf(plan), benchesOf(plan)]).toEqual([[], []]);
      for (const [width, height, label] of [[1440, 810, 416], [390, 844, 0]]) {
        const view = { focal: height / (2 * Math.tan((lensFor(width, height) * Math.PI) / 360)), safeWidth: width - label - 28, safeHeight: height - (label ? 93 : 253) };
        for (const p of plan.placements) {
          const at = stood(plan, p, view);
          const near = (at.x - p.x) * p.nx + (at.z - p.z) * p.nz;
          expect([(p.w * view.focal) / near < view.safeWidth, (p.h * view.focal) / near < view.safeHeight], `${show} at ${width}`).toEqual([true, true]);
        }
      }
    }
    // The rooms works hang in one by one keep theirs, down the middle of one room or on either side of the way to the next.
    expect(planksOf(planHanging(same(6)))).toEqual([{ x: 0, z: 0, turned: false, inTheWay: true }]);
    expect(planksOf(planHanging(same(24, 1, 0.7)))).toHaveLength(2);
    expect(planksOf(inGroups(same(12), { rooms: 2 }))).toHaveLength(4);
  });

  it("have their lamps on the rail, each at a place of its own, however near a corner they hang", () => {
    for (const sizes of Object.values(collections))
      for (const rooms of [1, 2] as const)
        for (const glass of [{}, { garden: true }])
          for (const n of [2, 6, 12, 17, 21, 25, 30]) {
            const plan = inGroups(works(Array.from({ length: n }, (_, i) => sizes[i % sizes.length])), { ...glass, rooms });
            const rails: Record<string, number[]> = {};
            const lamps = plan.placements.map((p) => {
              const aside = lampBeside(p, plan.rooms[p.room], RAIL_OFFSET, (rails[`${p.room} ${p.run}`] ??= []));
              const { along, reach } = onRail(p, plan.rooms[p.room], RAIL_OFFSET);
              expect(Math.abs(along + aside)).toBeLessThanOrEqual(reach + 1e-9);
              return { x: p.x + p.nx * RAIL_OFFSET + p.nz * aside, z: p.z + p.nz * RAIL_OFFSET - p.nx * aside };
            });
            lamps.forEach((a, i) => lamps.slice(0, i).forEach((b) => expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.15)));
          }
    // A work that hangs by itself in a room of works hung one by one has its lamp right before it, as ever, though the rail ends there.
    const alone = planHanging([{ ...same(1)[0], pin: { room: 0, wall: "north", s: -2.7, y: 1.5 } }]);
    expect(lampBeside(alone.placements[0], alone.rooms[0], RAIL_OFFSET, [])).toBe(0);
  });

  it("hang two over two where many are small, with a plaque's height between the rows, and else all on one line", () => {
    const { placements } = inGroups(same(30, 0.3, 0.4));
    expect(placements.some((p) => p.rows)).toBe(true);
    const over = placements.map((p) => Math.abs(p.y - HANGING.centre)).filter((y) => y > 1e-6);
    expect(over.length % 4).toBe(0);
    for (const y of over) expect(y).toBeCloseTo((0.3 + placements[0].h) / 2);
    expect(inGroups(same(6)).placements.some((p) => p.rows)).toBe(false);
  });

  it("get a room of their size while they are few, and today's smallest once they fill a wall", () => {
    const sizeOf = (items: Work[], options?: HangingOptions) => {
      const { x, z, h } = inGroups(items, options).rooms[0];
      return [x, z, h].map((side) => Math.round(side * 100) / 100);
    };
    for (const n of [1, 2, 6]) expect(sizeOf(same(n))).toEqual([5, 6, 3.2]);
    expect(sizeOf(works([[1.6, 1.1]]))).toEqual([5, 6, 3.2]);
    const grown = sizeOf(same(8, 1, 0.7));
    expect(grown[0]).toBeGreaterThan(5);
    expect(grown[0]).toBeLessThan(6.5);
    // Two rooms, and rooms with glass, are never smaller than they were; nor is a room hung evenly.
    expect(sizeOf(same(6), { rooms: 2 })).toEqual([6.5, 7.48, 3.6]);
    expect(sizeOf(same(2), { garden: true })[0]).toBe(6.5);
    expect(sizeOf(same(2), { corners: { west: true } })[0]).toBe(6.5);
    expect(planHanging(same(2)).rooms[0].x).toBe(6.5);
  });

  it("leave a work hung by hand where it is, and hang the others round it in groups", () => {
    const pin = { room: 0, wall: "north" as const, s: 1.4, y: 1.7 };
    const items = same(8).map((work, i) => (i === 4 ? { ...work, pin } : work));
    const plan = inGroups(items);
    expect(plan.placements[4]).toMatchObject({ run: "north", y: 1.7, byHand: true });
    expect(plan.placements[4].x).toBeCloseTo(1.4);
    const others = plan.placements.filter((p) => p.index !== 4);
    expect(others).toHaveLength(7);
    for (const p of others.filter(({ run }) => run === "north")) expect(Math.abs(p.x - 1.4)).toBeGreaterThan(p.w + 0.7 - 1e-6);
    expect(others.map((p) => walked(plan, p)).every((at, i, all) => i === 0 || at >= all[i - 1])).toBe(true);
    // Every one of them hung by hand, in a room that was as wide as this one: nothing is left to group.
    const all = same(3).map((work, i) => ({ ...work, pin: { room: 0, wall: "west" as const, s: i - 1, y: 1.5 } }));
    expect(inGroups(all, { atLeast: 6.5 }).placements).toEqual(planHanging(all, { ...HUNG_CLOSE, atLeast: 6.5 }).placements.map((p) => ({ ...p, close: true })));
  });
});
