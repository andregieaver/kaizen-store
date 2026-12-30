import { describe, expect, it } from "vitest";

import { DICE_SIDE, dice } from "./glsl/dice";
import { FRAMES, outerSize, planHanging } from "./hanging";
import { facing, litRoom } from "./light-map";
import type { Piece } from "./light-map";
import { openingOptions } from "./opening";
import { FLOORS } from "./options";
import type { FloorKey, RoomOptions } from "./options";
import { ceilingOf, covedOf, FOLLOWS, groupOf, kindsOf, lotsOf, NOTES, paintsOf, raysIn, wordsOf } from "./photo-kinds";
import type { Group, Kind, Words } from "./photo-kinds";
import { BENCH_FRAGMENT, FALLS_FRAGMENT, LETTERS_FRAGMENT, OAK_FRAGMENT, PHOTO_FRAGMENT } from "./photo-shaders";
import { picturesRead, wordsInPlace } from "./shader-size-test-support";
import { BRIGHT, long, solidRoom, STUFFS } from "./solid";
import type { Stuff } from "./solid";
import { drawnPieces } from "./straight";
import type { DrawnPiece } from "./straight";

const piece = (stuff: Stuff, from = 0) => ({ stuff, at: [from, 0, 1, 1] as Piece["at"] });
/** A room with the leather bench on its steel, or with the one that is all of oak: the profiles of a passage are of steel too. */
const FULL = [piece("wall"), piece("floor"), piece("seat"), piece("steel"), piece("steel", BRIGHT)];
const kinds = (floor: FloorKey, more: Stuff[] = [], garden = false, room = FULL) => kindsOf([...room, ...more.map((stuff) => piece(stuff))], { floor, mirrors: floor === "mirror", garden });

describe("the graphics programs of the photoreal look (D1080)", () => {
  it("are made for what a room has, and for no more", () => {
    expect(kindsOf([piece("wall"), piece("steel")], { floor: "concrete", mirrors: false, garden: false })).toEqual({ LAID: 0 });
    expect(kinds("oak", ["slat", "felt"])).toEqual({ LAID: 1, BENCHES: 1, SLATS: 1 });
    expect(kinds("oak", [], false, FULL.slice(0, -1))).toEqual({ LAID: 1, BENCHES: 1, OAKEN: 1 });
    expect(kinds("mirror", ["lacquer", "window", "blind"], true)).toEqual({ LAID: 6, BENCHES: 1, LACQUER: 1, BLINDS: 1, MIRRORS: 1, GARDEN: 1 });
  });

  it("draw a room whose works have their own frames with two for a work, and a room with one frame for all as before", () => {
    const suited = { words: { SUITED: 1 }, rays: { glazed: "mirror" as const } }, plain = { words: {}, rays: { glazed: "mirror" as const } };
    expect(paintsOf("glazed", suited)).toEqual({ early: ["WORK", "SHEETS", "MATT"], walked: ["WORK", "SHEETS"], still: ["WORK", "SHEETS", "STILL", "NOTES"] });
    expect(paintsOf("rest", suited)).toEqual({ early: ["WORK", "BARS", "MATT"], walked: ["WORK", "BARS", "MATT"], still: ["WORK", "BARS", "STILL", "NOTES"] });
    expect(paintsOf("glazed", plain)).toEqual({ early: ["WORK", "MATT"], walked: ["WORK"], still: ["WORK", "STILL", "NOTES"] });
    expect(kindsOf([piece("wall")], { floor: "concrete", mirrors: false, garden: false, suited: true })).toEqual({ LAID: 0, SUITED: 1 });
  });

  // Written out in place the longest had 208,000 words before they were counted, and Windows took a minute and a half over each of the three. The numbers only fall.
  it("are short enough for a visitor to wait for", () => {
    const plain = (Object.keys(FLOORS) as FloorKey[]).filter((floor) => floor !== "mirror").map((floor) => kinds(floor, ["lacquer"]));
    const all = [kinds("mirror", ["slat", "blind"], true)];
    const longest = (rooms: Record<string, number>[], more: Record<string, number> = {}, text = PHOTO_FRAGMENT) => Math.max(...rooms.map((room) => wordsInPlace(text, { ...room, ...more })));
    const [walls, ground, things, hung] = ["WALLS", "GROUND", "THINGS", "WORK"].map((word) => ({ [word]: 1, MATT: 1 }));
    // What the look comes on with: none of these follows a ray, and Direct3D's compiler is done with each in one to four seconds.
    expect(longest(plain, walls)).toBeLessThan(14_000);
    expect(longest(plain, ground)).toBeLessThan(9_300);
    expect(longest(plain, things)).toBeLessThan(14_900);
    expect(longest(plain, hung)).toBeLessThan(17_400);
    expect(longest(all, walls)).toBeLessThan(15_800);
    expect(longest(all, things)).toBeLessThan(21_200);
    expect(longest(all, hung)).toBeLessThan(18_800);
    expect(longest(all, { MANY: 1 }, LETTERS_FRAGMENT)).toBeLessThan(8_700);
    // The bench a visitor sees has a program of its own, on a walk and at rest, the leather one and the oak one each.
    expect(longest([...plain, ...all], {}, BENCH_FRAGMENT)).toBeLessThan(9_700);
    expect(longest([...plain, ...all], { STILL: 1, NOTES: 1 }, BENCH_FRAGMENT)).toBeLessThan(19_000);
    expect(longest([...plain, ...all], { OAKEN: 1 }, OAK_FRAGMENT)).toBeLessThan(9_600);
    expect(longest([...plain, ...all], { OAKEN: 1, STILL: 1, NOTES: 1 }, OAK_FRAGMENT)).toBeLessThan(19_200);
    expect(longest(plain, { ...ground, OAKEN: 1 })).toBeLessThan(9_400);
    // What a visitor sees the room in: it takes fifteen to twenty seconds, and comes in softly.
    expect(longest(plain, { GLOSS: 1 })).toBeLessThan(27_300);
    expect(longest(plain, { WORK: 1 })).toBeLessThan(27_700);
    expect(longest(plain, { DULL: 1 })).toBeLessThan(18_800);
    expect(longest(all, { GLOSS: 1 })).toBeLessThan(29_600);
    expect(longest(all, { WORK: 1 })).toBeLessThan(31_000);
    // Frames of their own, within what a room with one frame for all may take.
    for (const part of ["SHEETS", "BARS"]) {
      const own = { WORK: 1, SUITED: 1, [part]: 1 };
      expect(longest(plain, { ...own, MATT: 1 })).toBeLessThan(16_300);
      expect(longest(all, { ...own, MATT: 1 })).toBeLessThan(17_700);
      expect(longest(plain, own)).toBeLessThan(26_600);
      expect(longest(all, own)).toBeLessThan(29_900);
      expect(longest(plain, { ...own, STILL: 1, NOTES: 1 })).toBeLessThan(14_500);
      expect(longest(all, { ...own, STILL: 1, NOTES: 1 })).toBeLessThan(15_900);
    }
    // The pictures at rest: made after all of the walk's, while the visitor looks round. These write down what is seen, and one follows the rays for all of them.
    const [wallsStill, groundStill, thingsStill, hungStill, mirrorsStill] = ["WALLS", "GROUND", "THINGS", "WORK", "GLOSS"].map((word) => ({ [word]: 1, STILL: 1, NOTES: 1 }));
    expect(longest(plain, wallsStill)).toBeLessThan(13_800);
    expect(longest(plain, groundStill)).toBeLessThan(8_800);
    expect(longest(plain, thingsStill)).toBeLessThan(11_100);
    expect(longest(plain, hungStill)).toBeLessThan(16_000);
    expect(longest(plain, { STILL: 1, FOLLOWS: 1 })).toBeLessThan(18_500);
    expect(longest(all, wallsStill)).toBeLessThan(15_600);
    expect(longest(all, groundStill)).toBeLessThan(7_900);
    expect(longest(all, thingsStill)).toBeLessThan(17_200);
    expect(longest(all, hungStill)).toBeLessThan(17_300);
    expect(longest(all, mirrorsStill)).toBeLessThan(6_500);
    expect(longest(all, { STILL: 1, FOLLOWS: 1 })).toBeLessThan(19_800);
    // Writing out some sixty programs takes a busy machine longer than a test usually has.
  }, 90_000);

  // A graphics card has places for sixteen pictures in one program. No phone, no Mac and no Windows makes one that reads a seventeenth, and then its whole lot is never there: the room stays as a walk shows it, for good. The machine that
  // tries the shaders allows more and says nothing. So they are counted here for every kind of room there is, and one place stays free for what comes next.
  it("read no more pictures than a graphics card has places for, whatever a room has in it", () => {
    const groups: Group[] = ["walls", "ceiling", "floor", "things", "pane", "shiny", "glazed", "rest"];
    const sends: Kind["rays"] = { walls: "shine", ceiling: "mirror", floor: "shine", pane: "mirror", shiny: "mirror", glazed: "mirror" };
    const tooMany: string[] = [];
    let [all, most] = [0, 0];
    for (const floor of Object.keys(FLOORS) as FloorKey[]) for (const passage of [[], ["slat"], ["lacquer"]] as Stuff[][]) for (const garden of [false, true]) for (const mirrors of [floor === "mirror", true]) {
      const words = kindsOf([...FULL, ...[...passage, ...(garden ? ["blind" as const] : [])].map((stuff) => piece(stuff))], { floor, mirrors, garden }), oaken = { ...words, OAKEN: 1 };
      const kind: Kind = { words, rays: {} };
      const made = new Set([kind, { words, rays: sends }].flatMap((one) => lotsOf(one, groups).flat()).map((one) => JSON.stringify(one)));
      const programs: [string, Words][] = [...[...made].map((one): [string, Words] => [PHOTO_FRAGMENT, JSON.parse(one) as Words]), [FALLS_FRAGMENT, wordsOf(kind, ["FALLS"])], [LETTERS_FRAGMENT, wordsOf(kind, ["MANY"])], [LETTERS_FRAGMENT, words], [BENCH_FRAGMENT, words], [BENCH_FRAGMENT, wordsOf(kind, NOTES)], [OAK_FRAGMENT, oaken], [OAK_FRAGMENT, wordsOf({ words: oaken, rays: {} }, NOTES)], [PHOTO_FRAGMENT, wordsOf({ words: oaken, rays: {} }, FOLLOWS)]];
      for (const [text, defines] of programs) {
        const read = picturesRead(text, defines);
        [all, most] = [all + 1, Math.max(most, read.length)];
        if (read.length > 15) tooMany.push(`${JSON.stringify(defines)} reads ${read.length}: ${read.join(" ")}`);
      }
    }
    expect(tooMany).toEqual([]);
    // It does count them: a room with all there is comes near it.
    expect(all).toBeGreaterThan(1000);
    expect(most).toBeGreaterThan(12);
  }, 90_000);
});

describe("what of a room is drawn by itself", () => {
  const works = Array.from({ length: 14 }, () => ({ width: 0.5, height: 0.7, bare: false }));
  const plan = planHanging(works.map(({ width, height }) => outerSize(width, height, FRAMES.black)), { rooms: 2 });
  const room = solidRoom(plan, works, { frames: "black", passage: "black", plaques: "beside", bench: "leather" });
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
    const options: RoomOptions = { ...openingOptions({ works: [] }), mood: "daylight", frames: "black" };
    for (const surface of ["suits", "glass"] as const) expect(raysIn({ ...options, surface })).toEqual({ shiny: "mirror", glazed: "mirror" });
    expect(raysIn({ ...options, surface: "canvas" })).toEqual({ shiny: "mirror" });
    expect(raysIn({ ...options, frames: "canvas" })).toEqual({ shiny: "mirror" });
    expect(raysIn({ ...options, mood: "evening", ceiling: "mirror", wallShine: 1 })).toEqual({ shiny: "mirror", walls: "shine", ceiling: "mirror", pane: "mirror", glazed: "mirror" });
    // The ledge under a shining ceiling and the sides of the roof's wells are drawn with the walls, however matt those are.
    expect(raysIn({ ...options, ceilingShine: 1 })).toEqual({ shiny: "mirror", walls: "shine", ceiling: "shine", glazed: "mirror" });
    expect(raysIn({ ...options, floor: "mirror" }).floor).toBe("mirror");
    expect([0, 0.6, 1].map((floorShine) => raysIn({ ...options, floor: "concrete", floorShine }).floor)).toEqual([undefined, undefined, "shine"]);
  });

  // One ray in dozens found the one lit wall of a dark room, and what those few found lay on the paint as grain, however long a visitor stood there.
  it("follows no ray by lamplight from matt paint at rest either, nor from the satin ceiling of a passage lined with lacquer", () => {
    for (const group of ["walls", "ceiling"] as const) {
      expect(paintsOf(group, { words: {}, rays: {} }).still).toEqual(["WALLS", "STILL", "NOTES"]);
      expect(paintsOf(group, { words: {}, rays: { [group]: "shine" } }).still).toEqual(["WALLS", "STILL", "NOTES"]);
    }
    expect(paintsOf("ceiling", { words: {}, rays: { ceiling: "mirror" } }).still).toEqual(["GLOSS", "STILL", "NOTES"]);
    // What they write down says whether a ray goes on, for paint that shines in one place and is matt in the next, too. By day one does from matt paint as well, at rest alone.
    expect(/bool shiny = ([^;]+);/.exec(PHOTO_FRAGMENT)![1]).toContain("&& (!plaster || sought || s.rough < 0.35) &&");
    expect(PHOTO_FRAGMENT).toContain("bool sought = uRest > 0.5 && uSunLit.g > 0.0;");
    expect(PHOTO_FRAGMENT).toContain("inSteps(rays ? sqrt(gloss.g / ");
    expect(PHOTO_FRAGMENT).toContain("plain = !SENDS || lid || ");
  });

  // Either half alone and a dark wall goes darker in one step as its visitor stops, or by day has what it mirrors twice.
  it("has matt paint show the looked-up light of its room instead, at rest as on a walk, and never beside a ray", () => {
    const [looks, shows] = [/if \((.+)\) \{\n.+\n\s+float part = outOf/, /if \((.+)\) \{\n\s+float sky_ = skyward/].map((line) => line.exec(PHOTO_FRAGMENT)![1]);
    const asks = (words: string, uRest: number, stuff: Stuff, rays: boolean) =>
      new Function("uRest", "OF", "rays", `const PAINTED = true, APART = false, lid = false, uRound = false; return ${words};`)(uRest, STUFFS.indexOf(stuff), rays) as boolean;
    for (const stuff of ["wall", "ceiling"] as const) {
      for (const uRest of [0, 1]) expect([looks, shows].map((words) => asks(words, uRest, stuff, false))).toEqual([true, true]);
      expect(asks(shows, 1, stuff, true)).toBe(false);
    }
    // On a walk the program for matt paint follows none, whatever the paint.
    expect(PHOTO_FRAGMENT).toContain("#ifdef MATT\n  bool rays = !PAINTED && shiny");
  });

  it("takes a look from the passage's paint to the doorway it leaves by, as much of it as gets there", () => {
    // The shader's own words, for a passage two metres and a fifth wide and 2.6 high, from z = -4 to -7.
    const words = /float outOf\(inout vec3 p, vec3 way\) \{([^]*?)\n\}/.exec(PHOTO_FRAGMENT)![1].replace(/p \+= way \* ([^;]+);/, "const far = $1; p.x += way.x * far; p.y += way.y * far; p.z += way.z * far;");
    const smoothstep = (a: number, b: number, x: number) => ((t) => t * t * (3 - 2 * t))(Math.min(1, Math.max(0, (x - a) / (b - a))));
    const outOf = new Function("uDoor", "abs", "max", "min", "smoothstep", "p", "way", words).bind(null, { x: 1.1, y: 2.6, z: -4, w: -7 }, Math.abs, Math.max, Math.min, smoothstep) as (p: Record<string, number>, way: Record<string, number>) => number;
    const from = (x: number, y: number, z: number, way: [number, number, number]) => { const p = { x, y, z }, part = outOf(p, { x: way[0], y: way[1], z: way[2] }); return { part, p }; };
    // From its right side, seen along it, all but straight on into the room beyond, and from its ceiling down into the same.
    const along = from(1.1, 1.5, -5, [-0.3, 0, -0.95]), down = from(0, 2.6, -6, [0, -0.3, -0.95]);
    expect([along.part, down.part]).toEqual([1, 1]);
    for (const { p } of [along, down]) expect(p.z).toBeCloseTo(-7, 2);
    expect(from(1.1, 1.5, -5, [-0.3, 0, 0.95]).p.z).toBeCloseTo(-4, 2);
    // What is seen straight on shows the passage's other side, and from low down its floor: neither comes out.
    expect(from(1.1, 1.5, -5, [-1, 0, -0.05]).part).toBe(0);
    expect(from(1.1, 0.4, -5, [-0.2, -0.7, -0.7]).part).toBe(0);
    // In a room there is nothing in its way.
    expect(from(2, 1.5, -3, [0.1, 0.2, -1])).toEqual({ part: 1, p: { x: 2, y: 1.5, z: -3 } });
  });

  it("has all its programs in the end, and none of them twice: with the first the look is on", () => {
    const groups = [...new Set(pieces.map((piece) => groupOf(piece, high)))];
    for (const floor of ["concrete", "mirror"] as const) {
      const kind: Kind = { words: kinds(floor, ["lacquer"]), rays: { shiny: "mirror", glazed: "mirror", ...(floor === "mirror" ? { floor } : {}) } };
      const lots = lotsOf(kind, groups).map((lot) => lot.map((words) => JSON.stringify(words)));
      expect(new Set(lots.flat()).size).toBe(lots.flat().length);
      const by = (...upTo: number[]) => new Set(upTo.flatMap((lot) => lots[lot]));
      for (const group of groups) {
        const { early, walked, still } = paintsOf(group, kind);
        for (const [paint, there] of [[early, by(0)], [walked, by(0, 1)], [still, by(0, 1, 2)]] as const) expect(there).toContain(JSON.stringify(wordsOf(kind, paint)));
      }
      // At rest each of them writes down what is seen, and one more follows the rays: the longest of them, so it is the first to be begun.
      expect(lots[2][0]).toBe(JSON.stringify(wordsOf(kind, FOLLOWS)));
      expect(lots[2].slice(1).every((words) => "NOTES" in (JSON.parse(words) as object))).toBe(true);
      // Both have a small picture of what they mirror, and follow no rays themselves. One polished until the room stands in it does. Its program is the shortest of its lot, so it comes last.
      expect(lots[1].at(-1)).toBe(JSON.stringify(wordsOf(kind, ["DULL"])));
      expect(paintsOf("floor", kind).walked).toEqual(["GROUND", "MATT"]);
    }
    const kind: Kind = { words: kinds("concrete", []), rays: { floor: "shine" } };
    expect(lotsOf(kind, groups).flat()).not.toContainEqual(wordsOf(kind, ["DULL"]));
    expect(paintsOf("floor", kind).walked).toEqual(["GROUND"]);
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
