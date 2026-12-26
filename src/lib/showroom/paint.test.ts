import { describe, expect, it } from "vitest";

import { MIRROR } from "./glsl/mirror";
import { FRAMES, outerSize, planHanging } from "./hanging";
import { SUN_WAY } from "./photo-look";
import { BENCH_FRAGMENT, LETTERS_FRAGMENT, OAK_FRAGMENT, PHOTO_FRAGMENT, WORN_FRAGMENT } from "./photo-shaders";
import { LEDGE, SKIRT, solidRoom, STUFFS } from "./solid";
import { doorNumbers, roofNumbers, roomsRound } from "./straight";

/**
 * Where paint and what goes with it is told by a place alone (D1080): the walls the rooms share a line with, the painted passage's, and the joint under the ledge.
 * A card knows a place to a few thousandths of a millimetre, and each dot is a little otherwise off: what is asked right on a line is answered anew for each.
 */

const works = Array.from({ length: 20 }, () => ({ width: 0.5, height: 0.75, bare: false }));
const plan = planHanging(works.map(({ width, height }) => outerSize(width, height, FRAMES.black)), { rooms: 2 });
const walls = (passage: "black" | "painted") => solidRoom(plan, works, { frames: "black", passage, plaques: "beside" }).sheets.filter(({ stuff }) => stuff === "wall");
const [half, , south, north] = doorNumbers(plan.passage);
const uDoor = { x: half, z: south, w: north };
/** A shader's own words, run here. */
const run = (words: RegExp, text = PHOTO_FRAGMENT) => {
  const [, told] = words.exec(text)!;
  return (given: object) => new Function(...Object.keys(given), `return ${told};`)(...Object.values(given)) as number;
};

describe("the wall of the further room with the passage in it", () => {
  // From the finest steps a card has at such a distance to ten times those.
  const lost = [-1e-5, -1e-6, 0, 1e-6, 1e-5];
  const room = run(/sided = dot\(n, vec3\(1\.0, 3\.0, 5\.0\)\) \+ \((uDoor[^;]+)\);/), further = run(/uMarks\[\d+ \+ int\(([^)]+)\)\]/), box = run(/int i = (p\.z[^;]+);/);

  it("lies right where that room begins, and is taken for that room's by every dot of it", () => {
    expect(walls("black").filter(({ o, u, v }) => [o[2], o[2] + u[2], o[2] + v[2]].every((z) => Math.abs(z - north) < 1e-9)).length).toBeGreaterThan(0);
    for (const off of lost) {
      const p = { z: north + off };
      expect([room({ p, uDoor }), box({ p, uDoor })], `${1000 * off} mm off`).toEqual([20, 1]);
      expect([room({ p: { z: south + off }, uDoor }), box({ p: { z: south + off }, uDoor })]).toEqual([9, 0]);
    }
    // Where there is one room alone, all is in it.
    for (const z of [-3, 0, 3]) expect(room({ p: { z }, uDoor: { x: 0, z: 0, w: 0 } })).toBe(9);
  });

  it("lies not in the passage for what mirrors the sun: from there a ray finds none, for that room has none, and the first room's wall looks into its own room and not out by the passage's end", () => {
    const beyond = run(/if \((door && p\.z[^{]+)\) \{\n\s+\/\/ There is none in the second room/), none = run(/if \((p\.z < uDoor\.w[^)]+)\) return/);
    const d = { z: 1 };
    for (const off of lost) {
      expect(beyond({ door: true, p: { z: south + off }, uDoor }), `${1000 * off} mm off`).toBe(false);
      expect([beyond({ door: true, p: { z: north + off }, uDoor }), none({ p: { z: north + off }, uDoor, d })], `${1000 * off} mm off`).toEqual([true, true]);
    }
    for (const z of [south - 0.01, (south + north) / 2, north + 0.01]) expect([beyond({ door: true, p: { z }, uDoor }), none({ p: { z }, uDoor, d })]).toEqual([true, false]);
  });

  it("ends at the passage in an edge that is round on both of its faces, from its very line on", () => {
    const jamb = run(/bool jamb = ([^;]+), over = /), across = (x: number, z: number, facing: number) => jamb({ abs: Math.abs, n: { z: facing }, p: { x, z }, uDoor });
    for (const into of [1e-5, 1e-4, 5e-4, 1e-3, 0.07]) expect([across(half, south - into, 0), across(-half, north + into, 0)], `${1000 * into} mm in`).toEqual([true, true]);
    // The walls' own faces are none of the passage's sides, on whichever side of their line a dot falls, and nor are the walls that meet them in the rooms' corners.
    for (const off of lost) for (const z of [south, north]) expect([across(half + 0.001, z + off, 1), across(half - 0.001, z + off, -1), across(2.9, z + off, 0)], `${1000 * off} mm off`).toEqual([false, false, false]);
    // Each is turned as far to the other as that to it: where they meet they face one way, and have one light.
    expect(PHOTO_FRAGMENT).toContain("s.n += eased * out_;");
  });

  it("has what was run up that room's wall, and none of the first room's", () => {
    for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]]) {
      const facing = x + 3 * y + 5 * z;
      expect([further({ side: facing + 9 }), further({ side: facing + 20 })], `facing ${[x, y, z]}`).toEqual([false, true]);
    }
    // And so by way of a mirror, where a look that ends on a wall is told of the room it is in by that alone.
    const met = run(/uMarks\[\d+ \+ int\(([^)]+)\)\]/, MIRROR);
    for (const off of lost) expect([met({ p: { z: south + off }, uDoor }), met({ p: { z: north + off }, uDoor })], `${1000 * off} mm off`).toEqual([false, true]);
    for (const z of [-3, 0, 3]) expect(met({ p: { z }, uDoor: { x: 0, z: 0, w: 0 } })).toBe(false);
  });

  it("gives what runs up a wall as much light on its flank in a mirror as beside it", () => {
    // There the two walls of the room are added up, and here is the middle between them.
    const [seen, met] = [/return vec3\(0\.0, 0\.95, 0\.0\) \+ ([\d.]+) \* \(aside/.exec(PHOTO_FRAGMENT)!, /([\d.]+) \* dot\(vec3\(room\.x \+ room\.y, 0\.0, room\.z \+ room\.w\) - 2\.0 \* p, s\.n - n\)/.exec(MIRROR)!].map(([, much]) => Number(much));
    expect(2 * met).toBeCloseTo(seen, 9);
  });
});

describe("a passage painted as the rooms are", () => {
  it("has its own two walls to count from on those walls themselves: over the skirting they are wall, and no strip of them is taken for the board", () => {
    const within = run(/if \((!LINED && abs\(p\.x\)[^{;]+?)\) off = vec4/), told = (x: number, z: number, LINED = false) => within({ LINED, abs: Math.abs, p: { x, z }, uDoor });
    const own = walls("painted").filter(({ o, u, v }) => u[0] === 0 && v[0] === 0 && [o[2], o[2] + u[2]].every((z) => z > north - 1e-9 && z < south + 1e-9));
    expect(own.length).toBeGreaterThan(1);
    for (const { o } of own) for (const off of [-1e-6, 0, 1e-6]) expect([told(o[0] + off, (south + north) / 2), told(o[0] + off, (south + north) / 2, true)]).toEqual([true, false]);
    // The rooms' walls beside the opening are not in it, nor is the skirting before them.
    for (const z of [south, north, south + SKIRT.thick, north - SKIRT.thick]) for (const side of [-1, 1]) expect(told(side * (half + 0.001), z)).toBe(false);
  });
});

describe("the joint between a wall and the ledge", () => {
  it("is a dark line on the wall alone: the ledge's own front begins as high, and would have it all along its lower edge", () => {
    const line = /(if \(stuff == (\d+)\) )?s\.tone \*= 1\.0 - 0\.45 \* \(1\.0 - smoothstep\(0\.0, max\(0\.003, 0\.7 \* wide\), crease\)\)/.exec(PHOTO_FRAGMENT)!;
    expect(line[2]).toBe(String(STUFFS.indexOf("wall")));
    const [high, low] = [plan.rooms[0].h, Number(/crease = abs\(uHigh\.y - ([\d.]+) - p\.y\)/.exec(PHOTO_FRAGMENT)![1])];
    expect(low).toBeCloseTo(LEDGE.under + LEDGE.thick, 9);
    const fronts = solidRoom(plan, works, { frames: "black", passage: "black", plaques: "beside" }).sheets.filter(({ o, u, v }) => Math.abs(o[1] - high + low) < 1e-6 && Math.abs(u[1] + v[1] - LEDGE.thick) < 1e-6);
    expect(fronts.length).toBeGreaterThan(3);
    expect(new Set(fronts.map(({ stuff }) => stuff))).toEqual(new Set(["ceiling"]));
  });
});

describe("the opening in the roof, as matt paint shows it", () => {
  it("is the one over the room a place is in, and the only one where there is one room: the further half of that has no other", () => {
    const further = run(/vec4 roof = uRoof\[([^\]]+) \? 1 : 0\];\n  float sum/), over = (z: number, uDoor: object) => further({ q: { z }, uDoor });
    const way = { y: 2.6, w: north };
    expect([over(north - 0.1, way), over(north + 0.1, way), over(south + 0.1, way)]).toEqual([true, false, false]);
    for (const z of [-3, 3]) expect(over(z, { y: 0, w: 0 })).toBe(false);
  });

  it("is left out of both pictures the walls look themselves up in, where there is one room too: the second is of that room as well, for the further half of its walls", () => {
    for (const count of [3, 6, 8, 20]) {
      const { rooms } = planHanging(Array.from({ length: count }, () => outerSize(0.5, 0.75, FRAMES.black)), { rooms: count > 8 ? 2 : 1 });
      const seen = roomsRound(roofNumbers(rooms, SUN_WAY));
      expect(seen).toHaveLength(2);
      for (const { walls: [left, right, far, near], hole: [x, z, wide, long] } of seen) {
        expect([wide > 0.1, long > 0.1, x - wide > left, x + wide < right, z - long > far, z + long < near], `${count} works`).toEqual(Array(6).fill(true));
      }
      expect(seen[0].walls[2] === seen[1].walls[2]).toBe(rooms.length === 1);
    }
  });

  it("is left out of the pictures a wall of any shine looks its room up in: it is reckoned by itself, and would be there twice", () => {
    const shut = run(/roundSeen\(at_, to, [^;]+ \? (mix\(0\.01, [^?:]+\)) : 0\.0\), part\)/);
    const mix = (a: number, b: number, t: number) => a + (b - a) * t, smoothstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (let rough = 0.1; rough < 1; rough += 0.1) expect(Math.ceil(shut({ mix, smoothstep, s: { rough } })), `${rough.toFixed(1)} rough`).toBe(1);
  });
});

describe("the roller's grain, for whoever stands right before a wall", () => {
  const all = run(/lean \+= (\([^;]+?\)) \* \(stipple/), less = run(/rise = ([^;]+?) \* \(stipple/), lamps = (near_: number) => all({ near_ }) - less({ near_ });

  it("is a quarter as strong in the lamps' straight light as in all other, and from across the room the same in both", () => {
    expect([lamps(1) / all({ near_: 1 }), lamps(0) / all({ near_: 0 })].map((part) => Number(part.toFixed(9)))).toEqual([0.25, 1]);
    // On the way there it never turns about, and what is a hump by day is none that goes inwards by lamplight.
    for (let near_ = 0; near_ <= 1; near_ += 0.05) expect(lamps(near_), `${near_.toFixed(2)} near`).toBeGreaterThan(0);
  });

  it("is told so to the lamps, for the wall itself and not for what it mirrors, and to nothing else", () => {
    const code = PHOTO_FRAGMENT.replace(/\/\/.*/g, "");
    expect(code.match(/spots = spotsAt\(q, first \? fn \+ rise : fn, /g)).toHaveLength(1);
    expect(code.match(/(?<!float [^;]*)\brise\b/g)).toHaveLength(3);
  });
});

describe("a power", () => {
  // Two ways that are the same have a product that is a hair over one, and a card may reckon a power by way of a logarithm: of less than nothing that is no number, and a glow spreads it over the picture.
  it.each([["the room", PHOTO_FRAGMENT], ["the lettering", LETTERS_FRAGMENT], ["the benches", BENCH_FRAGMENT + OAK_FRAGMENT], ["the walls' traces", WORN_FRAGMENT]])("is taken of nothing that can be below nought (%s)", (_, text) => {
    for (const words of [/pow\(1\.0 - (\w+)\(/g, /\bsends\([^;{]*?(\w+)\(-?dot\(/g]) expect([...text.matchAll(words)].map(([, name]) => name).filter((name) => name !== "clamp")).toEqual([]);
    expect(text).not.toMatch(/pow\(\(/);
    // A square is multiplied out, but for one of what has no sign.
    expect([...text.matchAll(/\bpow\(([^;]*?), 2\.0\)/g)].map(([, base]) => base).filter((base) => !/^(abs\(|0\.0016 \+)/.test(base))).toEqual([]);
    // What is handed on as such a product is held at one from above, and not from below alone.
    expect(text).not.toMatch(/\bc = max\(dot\(back|\bc = dot\([^;]*? \/ far;|\bsends\([^;]*?, -d\.y\)/);
  });
});
