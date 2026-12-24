import { describe, expect, it } from "vitest";

import { hungSize, roomChoices, roomHanging } from "./showroom";
import { cornersOf, hangingOf, hangKey, onPlane, onWall, quadMatrix, runOf, scaleLimits, scalesOf, startOf, wallAt } from "./showroom-arrange";
import { SHOWROOM_HUNG_MAX, SHOWROOM_SCALE, type ShowroomHanging } from "./showroom-choices";
import { FRAMES, HANGING, HUNG_CLOSE, outerSize, planHanging } from "./showroom/hanging";
import { hangingOf as planOf, hungWorks, openingOptions } from "./showroom/opening";

/**
 * Hanging by hand (D1068), between the screen, a wall and the page: what the room hangs is what the page keeps and what the room
 * hangs again from it; a line of sight finds the wall under the pointer and never one behind another; and a flat box is laid on four
 * points of the screen.
 */

const IDS = Array.from({ length: 6 }, (_, i) => `00000000-0000-4000-8000-00000000000${i}`);
const six = IDS.map(() => outerSize(0.6, 0.8, FRAMES.black));
const plain = planHanging(six);

describe("what the page keeps of a hanging", () => {
  it("names every work with its wall, its place from the wall's middle and its height, in centimetres, and the rooms' width", () => {
    const kept = hangingOf(plain, IDS, []);
    expect(Object.keys(kept.works)).toEqual(IDS);
    expect(kept.width).toBeCloseTo(plain.rooms[0].x * 100, 1);
    const first = plain.placements[0];
    expect(kept.works[IDS[0]]).toEqual({ at: { room: 0, wall: first.run, x: Math.round((first.s - runOf(plain, first)!.length / 2) * 1000) / 10, y: 150 } });
  });

  it("hangs the works again where they hung: the room it describes is the room it came from", () => {
    const kept = hangingOf(plain, IDS, []);
    const { hang, atLeast } = roomHanging(kept, IDS);
    const again = planHanging(six.map((item, i) => ({ ...item, pin: hang[i]?.pin })), { atLeast });
    expect(again.rooms[0].x).toBeCloseTo(plain.rooms[0].x, 3);
    again.placements.forEach((p, i) => {
      expect(p).toMatchObject({ room: plain.placements[i].room, run: plain.placements[i].run, byHand: true });
      expect(p.s).toBeCloseTo(plain.placements[i].s, 2);
      expect(p.y).toBeCloseTo(plain.placements[i].y, 3);
    });
    // And kept again it reads the same: saving twice changes nothing.
    expect(hangingOf(again, IDS, [])).toEqual(kept);
  });

  it("keeps a size only where it is not the work's own, and the places of works that are not shown now while there is room", () => {
    const gone = "99999999-0000-4000-8000-000000000000";
    const before = { works: { [gone]: { scale: 2 }, [IDS[0]]: { scale: 3 } } };
    const kept = hangingOf(plain, IDS, [1, 1.5], before);
    expect(kept.works[IDS[0]].scale).toBeUndefined();
    expect(kept.works[IDS[1]].scale).toBe(1.5);
    expect(kept.works[gone]).toEqual({ scale: 2 });
    const many = Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`gone-${i}`, { scale: 2 }]));
    expect(Object.keys(hangingOf(plain, IDS, [], { works: many }).works)).toHaveLength(SHOWROOM_HUNG_MAX);
    // The rooms' width is the one they had when the works were first hung by hand.
    expect(hangingOf(plain, IDS, [], { width: 640, works: {} }).width).toBe(640);
  });

  it("keeps the size the works nobody gave one hang at as the first is moved, however many hang later (D1080)", () => {
    const works = IDS.slice(0, 2).map(() => ({ ...hungSize(null, 2 / 3), key: "", title: "", sizes: [], src: () => "", lines: [] }));
    const open = (hang: ShowroomHanging | undefined, all = works, ids = IDS.slice(0, 2)) => {
      const options = openingOptions({ works: all, options: { ...roomChoices({ passage: "black" }, all.length), ...roomHanging(hang, ids) } });
      const { shown, items } = hungWorks(all, options);
      return { shown, plan: planOf(items, options) };
    };
    const { shown, plan } = open(undefined);
    expect(shown[0].height).toBeCloseTo(1.1);
    const kept = hangingOf(plan, IDS.slice(0, 2), [], startOf({ workAtIndex: (i) => shown[i] }, 2));
    expect(kept.side).toBe(110);
    const again = open(kept);
    expect(again.shown).toEqual(shown);
    again.plan.placements.forEach((p, i) => {
      expect([p.room, p.run]).toEqual([plan.placements[i].room, plan.placements[i].run]);
      expect(p.s).toBeCloseTo(plan.placements[i].s, 2);
    });
    // Twenty more: they come at that size too, and the two stay as they were.
    const more = open(kept, Array.from({ length: 22 }, () => works[0]), [...IDS.slice(0, 2), ...Array.from({ length: 20 }, (_, i) => `more-${i}`)]);
    expect(new Set(more.shown.map(({ height }) => height))).toEqual(new Set([shown[0].height]));
    // A hanging saved before says no size: its works are as they come.
    expect(open({ width: kept.width, works: kept.works }).shown[0].height).toBe(0.7);
    // Works with a size have none to keep.
    expect(startOf({ workAtIndex: () => ({ ...works[0], unsized: undefined }) }, 2)).toEqual({ works: {} });
  });

  it("reads the same whatever order its works are named in, and as nothing while it hangs nothing by hand", () => {
    const one = { at: { room: 0 as const, wall: "north" as const, x: -120, y: 160 }, scale: 1.5 };
    expect(hangKey({ width: 700, works: { [IDS[1]]: one, [IDS[0]]: { scale: 2 } } })).toBe(hangKey({ width: 700, works: { [IDS[0]]: { scale: 2 }, [IDS[1]]: { scale: 1.5, at: { y: 160, x: -120, wall: "north", room: 0 } } } }));
    expect(hangKey({ width: 700, works: { [IDS[1]]: one } })).not.toBe(hangKey({ width: 700, works: { [IDS[1]]: { ...one, scale: 1.4 } } }));
    expect(hangKey(null)).toBe("");
    expect(hangKey({ width: 700, works: { [IDS[0]]: {}, [IDS[1]]: { scale: 1 } } })).toBe("");
    expect(scalesOf({ works: { [IDS[1]]: one } }, IDS.slice(0, 3))).toEqual([1, 1.5, 1]);
    expect(scalesOf(null, IDS.slice(0, 2))).toEqual([1, 1]);
  });

  it("is handed to the room in metres, a work it does not name left to the plan", () => {
    const { hang, atLeast } = roomHanging({ width: 700, works: { [IDS[1]]: { at: { room: 0, wall: "north", x: -120, y: 160 }, scale: 1.5 }, [IDS[2]]: { scale: 0.5 } } }, IDS);
    expect(atLeast).toBe(7);
    expect(hang).toEqual([null, { pin: { room: 0, wall: "north", s: -1.2, y: 1.6 }, scale: 1.5 }, { scale: 0.5 }, null, null, null]);
    expect(roomHanging(undefined, IDS)).toEqual({ hang: [null, null, null, null, null, null], atLeast: 0, side: 0 });
  });
});

describe("a pointer on a wall", () => {
  const eye = { x: 0, y: 1.5, z: 0 };
  const north = plain.runs.find((run) => run.name === "north")!;

  it("finds the wall a line of sight lands on, how far along it and how high", () => {
    const hit = wallAt(plain, eye, { x: 0.1, y: 0.05, z: -1 })!;
    expect(hit.run.name).toBe("north");
    expect(hit.s).toBeGreaterThan(north.length / 2);
    expect(hit.y).toBeGreaterThan(1.5);
    expect(wallAt(plain, eye, { x: -1, y: 0, z: 0 })!.run.name).toBe("west");
    // The floor, the ceiling and the wall behind the visitor (which is not hung) are no wall to hang on.
    expect(wallAt(plain, eye, { x: 0, y: -1, z: -0.2 })).toBeNull();
    expect(wallAt(plain, eye, { x: 0, y: 0, z: 1 })).toBeNull();
  });

  it("never finds a wall of the other room through the wall between them, only through the passage", () => {
    const two = planHanging(Array.from({ length: 10 }, () => outerSize(0.6, 0.8, FRAMES.black)), { rooms: 2 });
    expect(wallAt(two, eye, { x: 0, y: 0, z: -1 })).toMatchObject({ run: { room: 1, name: "north" } });
    expect(wallAt(two, eye, { x: 0.45, y: 0, z: -1 })).toMatchObject({ run: { room: 0, name: "north" } });
  });

  it("hangs a work beside the passage, clear of it, and keeps it as put there", () => {
    const works = Array.from({ length: 10 }, () => outerSize(0.6, 0.8, FRAMES.black));
    const two = planHanging(works, { rooms: 2 });
    const [wall, high] = [two.runs.find((run) => run.room === 0 && run.name === "north")!, two.rooms[0].h];
    const [from, to] = wall.hole!;
    // Over the passage there is wall again: a work that is held there goes to the nearer side.
    const over = wallAt(two, eye, { x: 0.05, y: 0.4, z: -1 })!;
    expect(over.run).toBe(wall);
    expect(onWall(wall, high, 0.6, 0.8, over).s).toBeCloseTo(to + 0.3 + HANGING.edge, 9);
    expect(onWall(wall, high, 0.6, 0.8, { s: over.s - 0.5, y: 1.5 }).s).toBeCloseTo(from - 0.3 - HANGING.end, 9);
    expect(scaleLimits(1, 0.5, wall, high).max).toBeCloseTo(from - HANGING.edge - HANGING.end - 0.1, 9);
    const ids = works.map((_, i) => `0000000${i}-0000-4000-8000-000000000000`);
    const kept = { width: 650, works: { [ids[0]]: { at: { room: 0, wall: "passage", x: 215, y: 150 } }, [ids[1]]: { at: { room: 1, wall: "passage", x: -220, y: 170 } } } } satisfies ShowroomHanging;
    const { hang, atLeast } = roomHanging(kept, ids);
    const hung = planHanging(works.map((work, i) => ({ ...work, ...hang[i] })), { rooms: 2, atLeast });
    expect(hangingOf(hung, ids, scalesOf(kept, ids)).works).toMatchObject(kept.works);
  });

  it("follows a pointer past the wall's end on the wall's plane, and keeps a work on the wall", () => {
    const far = onPlane(north, eye, { x: 5, y: 0, z: -1 })!;
    expect(far.s).toBeGreaterThan(north.length);
    const high = plain.rooms[0].h;
    expect(onWall(north, high, 0.6, 0.8, far)).toEqual({ s: north.length - 0.3 - HANGING.end, y: 1.5 });
    expect(onWall(north, high, 0.6, 0.8, { s: 1, y: 0 }).y).toBeCloseTo(0.4 + HANGING.low, 9);
    expect(onWall(north, high, 0.6, 0.8, { s: 1, y: 99 }).y).toBeCloseTo(high - 0.4 - HANGING.top, 9);
    // Where the plaques hang under the works (D1077) the plan's own limits hold: nearer the right corner, and higher over the floor.
    const close = planHanging(Array.from({ length: 6 }, () => outerSize(0.6, 0.8, FRAMES.black)), HUNG_CLOSE).hand;
    expect(onWall(north, high, 0.6, 0.8, far, close)).toEqual({ s: north.length - 0.3 - HUNG_CLOSE.end, y: 1.5 });
    expect(onWall(north, high, 0.6, 0.8, { s: 1, y: 0 }, close).y).toBeCloseTo(0.4 + HUNG_CLOSE.low, 9);
    // A tall work has less wall to grow on, since its plaque needs the wall under it.
    expect(scaleLimits(0.5, 2, north, high, close).max).toBeCloseTo(Math.min(SHOWROOM_SCALE.max, 1.5, (high - HUNG_CLOSE.low - HANGING.top - 0.1) / 2), 9);
    expect(scaleLimits(0.5, 2, north, high, close).max).toBeLessThanOrEqual(scaleLimits(0.5, 2, north, high).max);
    expect(onPlane(north, eye, { x: 0, y: 0, z: 1 })).toBeNull();
  });

  it("gives a work's corners on its wall, left to right as a visitor faces it", () => {
    const [topLeft, topRight, bottomRight, bottomLeft] = cornersOf(north, { s: north.length / 2, y: 1.5 }, 1, 0.5, 0);
    expect(topLeft).toMatchObject({ x: -0.5, y: 1.75, z: north.oz });
    expect(topRight).toMatchObject({ x: 0.5, y: 1.75 });
    expect(bottomRight).toMatchObject({ x: 0.5, y: 1.25 });
    expect(bottomLeft).toMatchObject({ x: -0.5, y: 1.25 });
    // A little off the wall, into the room.
    expect(cornersOf(north, { s: 1, y: 1.5 }, 1, 0.5)[0].z).toBeCloseTo(north.oz + 0.05, 9);
  });

  it("lets a work be resized within what a page keeps, never larger than its wall or three metres, never under ten centimetres", () => {
    const high = plain.rooms[0].h;
    expect(scaleLimits(0.5, 0.7, north, high)).toEqual({ min: SHOWROOM_SCALE.min, max: Math.min(SHOWROOM_SCALE.max, (high - HANGING.low - HANGING.top - 0.1) / 0.7) });
    expect(scaleLimits(0.2, 0.3, north, high).min).toBeCloseTo(0.1 / 0.3, 9);
    expect(scaleLimits(2, 1, north, high).max).toBeCloseTo(1.5, 9);
    const wide = scaleLimits(3, 0.2, north, high);
    expect(wide.max * 3).toBeLessThanOrEqual(north.length - HANGING.edge - HANGING.end);
    expect(wide.min).toBeLessThanOrEqual(wide.max);
  });
});

describe("a flat box laid on four points of the screen", () => {
  const numbers = (matrix: string) => matrix.slice("matrix3d(".length, -1).split(",").map(Number);
  /** Where the transform puts a point of the box. */
  const through = (matrix: string, x: number, y: number) => {
    const m = numbers(matrix);
    const w = m[3] * x + m[7] * y + m[15];
    return { x: (m[0] * x + m[4] * y + m[12]) / w, y: (m[1] * x + m[5] * y + m[13]) / w };
  };

  it("leaves a box on its own corners as it is", () => {
    expect(numbers(quadMatrix(100, 50, [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }, { x: 0, y: 50 }])!)).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  });

  it("puts each corner of the box on its point, however the wall is seen", () => {
    const seen = [{ x: 220, y: 140 }, { x: 410, y: 95 }, { x: 430, y: 330 }, { x: 215, y: 290 }];
    const matrix = quadMatrix(200, 150, seen)!;
    const corners = [through(matrix, 0, 0), through(matrix, 200, 0), through(matrix, 200, 150), through(matrix, 0, 150)];
    corners.forEach((corner, i) => {
      expect(corner.x).toBeCloseTo(seen[i].x, 4);
      expect(corner.y).toBeCloseTo(seen[i].y, 4);
    });
  });

  it("is none for points that are no four-sided shape, and for a box without a size", () => {
    expect(quadMatrix(100, 50, [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }])).toBeNull();
    expect(quadMatrix(0, 50, [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }, { x: 0, y: 50 }])).toBeNull();
    expect(quadMatrix(100, 50, [{ x: 0, y: 0 }])).toBeNull();
  });
});
