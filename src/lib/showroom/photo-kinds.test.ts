import { describe, expect, it } from "vitest";

import { DICE_SIDE, dice } from "./glsl/dice";
import { FRAMES, outerSize, planHanging } from "./hanging";
import { facing, litRoom } from "./light-map";
import { openingOptions } from "./opening";
import { FLOORS } from "./options";
import type { FloorKey, RoomOptions } from "./options";
import { ceilingOf, covedOf, feetOf, groupOf, kindsOf, lotsOf, paintsOf, raysIn, solesOf, wordsOf } from "./photo-kinds";
import type { Group, Kind } from "./photo-kinds";
import { LETTERS_FRAGMENT, PHOTO_FRAGMENT } from "./photo-shaders";
import { wordsInPlace } from "./shader-size-test-support";
import { JOINT, long, solidRoom } from "./solid";
import type { Stuff } from "./solid";
import { drawnPieces } from "./straight";
import type { DrawnPiece } from "./straight";

const FULL: Stuff[] = ["wall", "floor", "seat", "steel"];
const kinds = (floor: FloorKey, more: Stuff[] = [], garden = false) => kindsOf([...FULL, ...more].map((stuff) => ({ stuff })), { floor, mirrors: floor === "mirror", garden });

describe("the graphics programs of the photoreal look (D1080)", () => {
  it("are made for what a room has, and for no more", () => {
    expect(kindsOf([{ stuff: "wall" }], { floor: "concrete", mirrors: false, garden: false })).toEqual({ LAID: 0 });
    expect(kinds("oak", ["slat", "felt"])).toEqual({ LAID: 1, BENCHES: 1, SLATS: 1 });
    expect(kinds("mirror", ["lacquer", "window", "blind"], true)).toEqual({ LAID: 6, BENCHES: 1, LACQUER: 1, BLINDS: 1, MIRRORS: 1, GARDEN: 1 });
  });

  // Written out in place the longest had 208,000 words before they were counted, and Windows took a minute and a half over each of the three. The numbers only fall.
  it("are short enough for a visitor to wait for", () => {
    const plain = (Object.keys(FLOORS) as FloorKey[]).filter((floor) => floor !== "mirror").map((floor) => kinds(floor, ["lacquer"]));
    const all = [kinds("mirror", ["slat", "blind"], true)];
    const longest = (rooms: Record<string, number>[], more: Record<string, number> = {}, text = PHOTO_FRAGMENT) => Math.max(...rooms.map((room) => wordsInPlace(text, { ...room, ...more })));
    const [walls, ground, things, hung] = ["WALLS", "GROUND", "THINGS", "WORK"].map((word) => ({ [word]: 1, MATT: 1 }));
    // What the look comes on with: none of these follows a ray, and Direct3D's compiler is done with each in one to four seconds.
    expect(longest(plain, walls)).toBeLessThan(17_400);
    expect(longest(plain, ground)).toBeLessThan(12_200);
    expect(longest(plain, things)).toBeLessThan(21_300);
    expect(longest(plain, hung)).toBeLessThan(17_900);
    expect(longest(all, walls)).toBeLessThan(20_200);
    expect(longest(all, things)).toBeLessThan(25_600);
    expect(longest(all, hung)).toBeLessThan(20_700);
    expect(longest(all, { MANY: 1 }, LETTERS_FRAGMENT)).toBeLessThan(11_200);
    // What a visitor sees the room in: it takes fifteen to twenty seconds, and comes in softly.
    expect(longest(plain, { GLOSS: 1 })).toBeLessThan(33_000);
    expect(longest(plain, { WORK: 1 })).toBeLessThan(31_800);
    expect(longest(plain, { DULL: 1 })).toBeLessThan(26_400);
    expect(longest(all, { GLOSS: 1 })).toBeLessThan(35_300);
    expect(longest(all, { WORK: 1 })).toBeLessThan(35_600);
    // The pictures at rest: made after all of the walk's, while the visitor looks round.
    expect(longest(plain, { STILL: 1 })).toBeLessThan(47_300);
    expect(longest(plain, { WORK: 1, STILL: 1 })).toBeLessThan(30_700);
    expect(longest(all, { STILL: 1 })).toBeLessThan(50_000);
    expect(longest(all, { WORK: 1, STILL: 1 })).toBeLessThan(34_600);
  });
});

describe("what of a room is drawn by itself", () => {
  const works = Array.from({ length: 14 }, () => ({ width: 0.5, height: 0.7, bare: false }));
  const plan = planHanging(works.map(({ width, height }) => outerSize(width, height, FRAMES.black)), { rooms: 2 });
  const room = solidRoom(plan, works, { frames: "black", passage: "black", plaques: "beside", benches: true });
  const lit = litRoom(room);
  const { pieces } = lit;
  const high = ceilingOf(pieces);
  const of = (group: Group) => pieces.filter((piece) => groupOf(piece, high) === group);

  it("is the flat ceiling, which can be a mirror, apart from the plaster round it, and a work's picture apart from its frame", () => {
    expect(high).toBeCloseTo(plan.rooms[0].h, 6);
    // Four strips round the opening in each of the two rooms, in as many lengths as they are cut to, and nothing that stands or hangs lower.
    expect(new Set(of("ceiling").map(({ stuff, o, u, v }) => `${stuff} ${[o[1], u[1], v[1]].map((n) => n.toFixed(3))}`))).toEqual(new Set([`ceiling ${plan.rooms[0].h.toFixed(3)},0.000,0.000`]));
    expect(of("walls").some(({ stuff }) => stuff === "ceiling")).toBe(true);
    expect(new Set(of("shiny").map(({ stuff }) => stuff))).toEqual(new Set(["lacquer"]));
    expect(new Set(of("glazed").map(({ work }) => work)).size).toBe(works.length);
    expect(of("rest").every(({ work }) => work >= 0)).toBe(true);
  });

  it("is every wall down to the floor on a walk, in the light of its lowest edge: the joint at its foot is told by its program", () => {
    const walls = drawnPieces(lit, room.works, plan.rooms);
    const feet = feetOf(walls);
    const runs = (some: readonly DrawnPiece[], from: number) => some.filter(({ stuff, o }) => stuff === "wall" && Math.abs(o[1] - from) < 1e-6).reduce((sum, { u }) => sum + long(u), 0);
    // All four walls of both rooms but for the doorway, and the plaster in it.
    expect(runs(feet, 0)).toBeCloseTo(runs(walls, JOINT.high), 6);
    expect(runs(feet, 0)).toBeGreaterThan(0.8 * plan.rooms.reduce((sum, { x, z }) => sum + 2 * (x + z), 0));
    for (const { v, lit } of feet) expect([v, lit[3]]).toEqual([[0, JOINT.high, 0], 0]);
  });

  it("has floor in the joint at every wall's foot, from its back to where the floor ends and in the light of that edge, so nobody looks down into nothing there", () => {
    const drawn = drawnPieces(lit, room.works, plan.rooms);
    const soles = solesOf(drawn);
    const backs = drawn.filter(({ stuff, work, u, v }) => stuff === "gap" && work < 0 && u[1] === 0 && Math.abs(v[1] - JOINT.high) < 1e-6);
    const place = (piece: DrawnPiece, s: number, t: number) => piece.o.map((x, k) => x + piece.u[k] * s + piece.v[k] * t);
    const told = (from: DrawnPiece["lit"], s: number, t: number) => [from[0] + from[2] * s, from[1] + from[3] * t];
    expect(soles.length).toBeGreaterThanOrEqual(8);
    for (const sole of soles) {
      expect(sole.stuff).toBe("gap");
      expect(facing(sole)[1]).toBeCloseTo(1, 9);
      expect(Math.min(long(sole.u), long(sole.v))).toBeCloseTo(JOINT.deep, 9);
      for (const [s, t] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.3, 0.6]]) {
        const p = place(sole, s, t);
        const deep = told(sole.at, s, t).reduce((a, b) => a + b);
        expect(deep).toBeGreaterThan(-1e-9);
        expect(deep).toBeLessThan(JOINT.deep + 1e-9);
        // A hair lower than the floor: beside the doorway the passage's own reaches in under the wall.
        expect(p[1]).toBeLessThan(0);
        // So far in as it says, reckoned from the edge of a floor, whose light it has.
        const before = drawn.filter(({ stuff }) => stuff === "floor").some((floor) => {
          const [a, b] = [(p[0] - floor.o[0]) / floor.u[0], (p[2] - floor.o[2]) / floor.v[2]].map((x) => Math.min(1, Math.max(0, x)));
          const at = place(floor, a, b);
          const [x, y] = told(floor.lit, a, b);
          const [own, high] = told(sole.lit, s, t);
          return Math.abs(Math.hypot(at[0] - p[0], at[2] - p[2]) - deep) < 1e-9 && Math.hypot(x - own, y - high) < 1e-9;
        });
        expect(before).toBe(true);
      }
    }
    // Before every back that stands at a wall of a room there is one, as long as the room is.
    for (const back of backs) {
      const n = facing(back);
      for (const s of [0.05, 0.5, 0.95]) {
        const p = place(back, s, 0).map((x, k) => x + n[k] * JOINT.deep * 0.5);
        const inside = plan.rooms.some(({ x, z, cx, cz }) => Math.abs(p[0] - cx) < x / 2 + JOINT.deep && Math.abs(p[2] - cz) < z / 2 + JOINT.deep);
        const along = Math.abs(n[0]) > 0.5 ? 2 : 0;
        const under = soles.some((sole) => {
          const [a, b] = [place(sole, 0, 0), place(sole, 1, 1)];
          return [0, 2].every((k) => p[k] >= Math.min(a[k], b[k]) - 1e-9 && p[k] <= Math.max(a[k], b[k]) + 1e-9);
        });
        const corner = Math.min(...plan.rooms.map(({ x, z, cx, cz }) => Math.abs(Math.abs(p[along] - (along ? cz : cx)) - (along ? z : x) / 2)));
        if (inside && corner > 0.02) expect(under).toBe(true);
      }
    }
  });

  it("is the ceiling cut before the walls that have a ledge: up to the corner it has the light it has two hands out, and everywhere else its own", () => {
    const drawn = drawnPieces(lit, room.works, plan.rooms);
    const parts = covedOf(drawn);
    const flat = (some: readonly DrawnPiece[]) => some.filter((piece) => groupOf(piece, high) === "ceiling");
    const place = (piece: DrawnPiece, s: number, t: number) => piece.o.map((x, k) => x + piece.u[k] * s + piece.v[k] * t);
    const told = (from: DrawnPiece["lit"], s: number, t: number) => [from[0] + from[2] * s, from[1] + from[3] * t];
    const area = (some: readonly DrawnPiece[]) => some.reduce((sum, { u, v }) => sum + long(u) * long(v), 0);
    expect(parts.filter((piece) => groupOf(piece, high) !== "ceiling")).toEqual(drawn.filter((piece) => groupOf(piece, high) !== "ceiling"));
    expect(area(flat(parts))).toBeCloseTo(area(flat(drawn)), 6);
    let moved = 0;
    for (const part of flat(parts)) {
      expect(facing(part)[1]).toBeCloseTo(-1, 9);
      for (const [s, t] of [[0.1, 0.2], [0.5, 0.5], [0.9, 0.7]]) {
        const p = place(part, s, t);
        const home = plan.rooms.find(({ x, z, cx, cz }) => Math.abs(p[0] - cx) < x / 2 && Math.abs(p[2] - cz) < z / 2)!;
        // The place its light comes from: never nearer to a wall than two hands.
        const from = [[p[0], home.cx, home.x], [p[2], home.cz, home.z]].map(([x, middle, wide]) => Math.min(middle + wide / 2 - 0.2, Math.max(middle - wide / 2 + 0.2, x)));
        if (Math.hypot(from[0] - p[0], from[1] - p[2]) > 1e-9) moved += 1;
        const found = flat(drawn).some((piece) => {
          const [a, b] = [piece.u, piece.v].map((side) => ((from[0] - piece.o[0]) * side[0] + (from[1] - piece.o[2]) * side[2]) / long(side) ** 2);
          if (Math.min(a, b) < -1e-9 || Math.max(a, b) > 1 + 1e-9) return false;
          const [x, y] = told(piece.lit, a, b);
          const [own, up] = told(part.lit, s, t);
          return Math.hypot(x - own, y - up) < 1e-9;
        });
        expect(found).toBe(true);
      }
    }
    expect(moved).toBeGreaterThan(20);
  });

  it("follows rays on a walk only where a visitor sees the room in it", () => {
    const options: RoomOptions = { ...openingOptions({ works: [] }), mood: "daylight", frames: "black", surface: "glass" };
    expect(raysIn(options)).toEqual({ shiny: "mirror", glazed: "mirror" });
    expect(raysIn({ ...options, frames: "canvas" })).toEqual({ shiny: "mirror" });
    expect(raysIn({ ...options, mood: "evening", ceiling: "mirror", wallShine: 1 })).toEqual({ shiny: "mirror", walls: "shine", feet: "shine", ceiling: "mirror", pane: "mirror", glazed: "mirror" });
    // The ledge under a shining ceiling and the sides of the roof's wells are drawn with the walls, however matt those are.
    expect(raysIn({ ...options, ceilingShine: 1 })).toEqual({ shiny: "mirror", walls: "shine", ceiling: "shine", glazed: "mirror" });
    expect(raysIn({ ...options, floor: "mirror" }).floor).toBe("mirror");
    expect([0, 0.6, 1].map((floorShine) => raysIn({ ...options, floor: "concrete", floorShine }).floor)).toEqual([undefined, undefined, "shine"]);
  });

  it("has all its programs in the end, and none of them twice: with the first the look is on", () => {
    const groups = [...new Set([...pieces.map((piece) => groupOf(piece, high)), "feet" as const])];
    for (const floor of ["concrete", "mirror"] as const) {
      const kind: Kind = { words: kinds(floor, ["lacquer"]), rays: { shiny: "mirror", glazed: "mirror", ...(floor === "mirror" ? { floor } : {}) } };
      const lots = lotsOf(kind, groups).map((lot) => lot.map((words) => JSON.stringify(words)));
      expect(new Set(lots.flat()).size).toBe(lots.flat().length);
      const by = (...upTo: number[]) => new Set(upTo.flatMap((lot) => lots[lot]));
      for (const group of groups) {
        const { early, walked, still } = paintsOf(group, kind);
        for (const [paint, there] of [[early, by(0)], [walked, by(0, 1)], [still, by(0, 1, 2)]] as const) if (paint) expect(there).toContain(JSON.stringify(wordsOf(kind, paint)));
      }
      // Only a dull floor has a small picture of what it mirrors.
      expect(lots[1].includes(JSON.stringify(wordsOf(kind, ["DULL"])))).toBe(floor === "concrete");
    }
  });
});

describe("the chance numbers", () => {
  const all = dice();
  const at = (x: number, y: number, part = 0) => all[((y % DICE_SIDE) * DICE_SIDE + (x % DICE_SIDE)) * 4 + part];
  it("come each as often as any other, and lie as they are met: a place's own, the next along, the next up and both", () => {
    const often = new Array<number>(256).fill(0);
    for (let i = 0; i < all.length; i += 4) often[all[i]]++;
    expect(new Set(often)).toEqual(new Set([256]));
    for (const [x, y] of [[0, 0], [17, 200], [255, 3], [255, 255]]) expect([1, 2, 3].map((part) => at(x, y, part))).toEqual([at(x + 1, y), at(x, y + 1), at(x + 1, y + 1)]);
  });
  it("are the same on every device, and no place knows of its neighbour", () => {
    expect([0, 1, 2, 3, 4, 5].map((x) => at(x, 0))).toEqual([166, 79, 172, 134, 206, 134]);
    let together = 0;
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) together += (at(x, y) - 127.5) * (at(x + 1, y) + at(x, y + 1) - 255);
    expect(Math.abs(together / (2 * 256 * 256 * 5461))).toBeLessThan(0.02);
  });
});
