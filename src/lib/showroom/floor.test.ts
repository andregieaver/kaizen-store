import path from "node:path";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { BLOCK, BLOCKS_LONG, BOARD, BOXES, CUTS, FLOOR, HERRINGBONE, MARBLES, ROWS, SAND, SLAB, VEINED, WHICH_SLAB, WIDTHS } from "./glsl/floor";
import { BENCH_ASIDE, BENCH_HALF, benchesOf, FRAMES, outerSize, planHanging } from "./hanging";
import { openingOptions } from "./opening";
import { SKIRT } from "./solid";
import { FLOORS } from "./options";
import type { FloorKey, RoomOptions, Triple } from "./options";
import { amounts, BLACK, FLOOR_SCANS, floorMirrors, floorRough, LAID, madeOf, ownNumber, scanFor, tracedColours } from "./photo-look";
import { PHOTO_FRAGMENT } from "./photo-shaders";

/**
 * The floors of the photoreal look (D1080). What lies on them is worked out in the shader, for every dot: its own words are run here without a
 * graphics card, and the pictures it reads are measured, for the stored light knows nothing of a floor but its colour taken as a whole.
 */

describe("a floor's shine", () => {
  it("is what each floor comes with: concrete as it was when its light was set, stone clearer than wood", () => {
    expect(floorRough(FLOORS.concrete.shine)).toBeCloseTo(0.2, 2);
    expect(floorRough(FLOORS.marble.shine)).toBeLessThan(floorRough(FLOORS.concrete.shine));
    expect(floorRough(FLOORS.oak.shine)).toBeGreaterThan(floorRough(FLOORS.concrete.shine));
  });
  it("goes from chalky to all but a mirror, and never back", () => {
    const steps = Array.from({ length: 21 }, (_, i) => i / 20);
    steps.slice(1).forEach((shine, i) => {
      expect(floorRough(shine)).toBeLessThanOrEqual(floorRough(steps[i]));
      expect(floorMirrors(shine)).toBeGreaterThanOrEqual(floorMirrors(steps[i]));
    });
    expect([floorRough(0), floorRough(1)]).toEqual([0.62, 0.02]);
    expect(floorMirrors(0.65)).toBeLessThan(0.06);
  });
});

describe("a floor's light", () => {
  const room = (change: Partial<RoomOptions>): RoomOptions => ({ ...openingOptions({ works: [] }), ...change });
  const light = ([r, g, b]: Triple) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Daylight from the roof falls on a floor twice as strongly as on the walls: one that threw back as much as they do would glow like paper.
  it("is no more than half of what chalk walls throw back, whatever is laid", () => {
    for (const floor of LAID.filter((key) => !FLOORS[key].mirror)) {
      const made = madeOf(room({ floor, floorColour: FLOORS[floor].tone }));
      expect(light(made.floor.tone) / light(made.wall.tone), floor).toBeLessThan(0.52);
    }
  });
  it("is never so much that the pale one of two tiles would have to be lighter than any stone", () => {
    for (const floorColour of ["#ffffff", "#ffe0c0", "#c0ffd0", FLOORS.tiles.tone]) expect(1.98 * Math.max(...madeOf(room({ floor: "tiles", floorColour })).floor.tone)).toBeLessThanOrEqual(0.8601);
  });
  it("has the hue its owner chose, and is traced as it is drawn", () => {
    for (const floor of LAID.filter((key) => !FLOORS[key].mirror)) {
      const [options, chosen] = [room({ floor, floorColour: "#a04a32" }), amounts("#a04a32")];
      const { tone } = madeOf(options).floor;
      tone.forEach((v, i) => expect(v / tone[0], floor).toBeCloseTo(chosen[i] / chosen[0], 9));
      tracedColours(options).floor!.forEach((v, i) => expect(v, floor).toBeCloseTo(tone[i], 3.5));
    }
  });
});

describe("the angle between a floor and the skirting", () => {
  it("has its dirt told once, after the floor's face, for what is looked at and not for what a ray meets", () => {
    const main = PHOTO_FRAGMENT.slice(PHOTO_FRAGMENT.lastIndexOf("void main() {"));
    expect(PHOTO_FRAGMENT.match(/\binAngle\(/g)).toHaveLength(2);
    expect(main.indexOf("inAngle(s, vPlace.xz, wide)")).toBeGreaterThan(main.indexOf("s = surface(OF, vPlace, N, vAt, wide, true)"));
    // Both faces, the poured floor's and the laid ones', say how far off the skirting is, or one of them would have none.
    for (const face of ["concreteFace", "laidFace"]) expect(FLOOR.split(`void ${face}(`)[1].split("\n}\n")[0], face).toContain("= atFoot = near ? toWall(p.xz) : 9.0");
  });
  it("is dirty by the board and clean a hand's breadth off, on whichever floor", () => {
    // The numbers are the shader's own.
    const words = FLOOR.split("void inAngle(")[1].split("\n}\n")[0];
    const [, least, more] = /\(([\d.]+) \+ ([\d.]+) \* much\) \* lies/.exec(words)!.map(Number), [, most, near, far, goes] = /lies = ([\d.]+) \* exp\(-max\(off, 0\.0\) \/ \(\(([\d.]+) \+ ([\d.]+) \* much\) \* exp2\(([\d.]+) \* grit\.b\)/.exec(words)!.map(Number);
    const share = (off: number, much: number, swell: number) => (least + more * much) * most * Math.exp(-off / ((near + far * much) * 2 ** (goes * swell)));
    for (const much of [0, 0.5, 1]) {
      expect([share(0, much, 0) > 0.25, share(0, much, 0) < 0.8, share(0.08, much, 0) < 0.02]).toEqual([true, true, true]);
      // Its edge goes in and out with the plaster's swells, which come to a fifth either way, and it never reaches back under the board.
      expect(share(0.02, much, 0.2)).toBeGreaterThan(1.5 * share(0.02, much, -0.2));
    }
    // Nothing in it goes by how steep the roller's bumps are: that was a net of lines, like worms.
    expect(words).not.toContain("length(");
  });
  it("has none of it along a passage's slats, which end over the floor: only a thin soft shade, as deep at one place of their foot as at the next", () => {
    // The shader's own words for a passage of slats from 0 to 3 metres; the plaster's picture is a chance number for each place, and a colour one number.
    const words = FLOOR.split("void inAngle(")[1].split("\n}\n")[0].split("\n").slice(1).join("\n");
    const chance = (q: { x: number; y: number }, n: number) => ((v) => v - Math.floor(v))(Math.sin(q.x * 127.1 + q.y * 311.7 + 17 * n) * 43758.5453);
    const plain = words.replace(/#ifdef SLATS|#endif/g, "").replace(/^\s*\/\/.*$/gm, "").replace("texture(uPlaster, q / 1.3) - 0.5", "grit4(q)").replace("textureLod(uPlaster, q / 2.7, 4.0).a", "swell(q)")
      .replace(/vec3\(([\d.]+)[^)]*\)/g, "$1").replace(/\b(?:float|vec4) (?=\w+ =)/g, "let ");
    const given = {
      uWalls: [{ x: -3, y: 3, z: 3, w: 9 }, { x: -3, y: 3, z: -6, w: 0 }], min: Math.min, max: Math.max, abs: Math.abs, exp: Math.exp, exp2: (v: number) => 2 ** v,
      clamp: (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), mix: (a: number, b: number, k: number) => a + (b - a) * k,
      smoothstep: (a: number, b: number, x: number) => ((k) => k * k * (3 - 2 * k))(Math.min(1, Math.max(0, (x - a) / (b - a)))),
      grit4: (q: { x: number; y: number }) => ({ r: 0.5 * chance(q, 1) - 0.25, g: 0.5 * chance(q, 2) - 0.25, b: 0.5 * chance(q, 3) - 0.25 }), swell: (q: { x: number; y: number }) => chance(q, 4),
    };
    const dirt = new Function(...Object.keys(given), "s", "q", "wide", "atFoot", plain).bind(null, ...Object.values(given)) as (s: { tone: number; rough: number }, q: { x: number; y: number }, wide: number, atFoot: number) => void;
    const left = (x: number, y: number, wide = 0.001) => ((s) => (dirt(s, { x, y }, wide, 1.1 - Math.abs(x) - SKIRT.thick), s))({ tone: 0.25, rough: 0.3 });
    for (const side of [-1, 1]) for (const wide of [0.0005, 0.002, 0.01]) for (const off of [-0.01, 0, 0.004, 0.01, 0.02, 0.04]) {
      const all = Array.from({ length: 80 }, (_, i) => left(side * (1.1 - off), 0.1 + 0.035 * i, wide)), tones = all.map(({ tone }) => tone);
      expect(Math.max(...tones) - Math.min(...tones), `${off} m off`).toBeLessThan(0.002);
      expect(Math.max(...all.map(({ rough }) => rough))).toBeLessThan(0.305);
      if (off > 0) expect(tones[0]).toBeGreaterThan(left(side * (1.1 - off / 2), 0.1, wide).tone);
    }
    // It is there, and never black; two fingers off there is next to nothing left of it.
    expect([left(1.1, 1).tone > 0.1, left(1.1, 1).tone < 0.16, left(1.05, 1).tone > 0.245]).toEqual([true, true, true]);
  });
});

describe("the dust along the walls", () => {
  it("goes by how far off the skirting it lies and by nothing else: seen flat, every bay in its edge was a dark tooth beside the passage", () => {
    for (const face of ["concreteFace", "laidFace"]) {
      const words = FLOOR.split(`void ${face}(`)[1].split("\n}\n")[0].replace(/\/\/.*/g, "");
      expect(words.match(/\bdull = [^;]+?\)(?=[,;])/g), face).toEqual([expect.stringMatching(/^dull = dustBy\((foot|off)\)$/)]);
      // And seen flat that strip shines as the rest of its floor does: it is told before that is.
      expect(words.lastIndexOf("dull"), face).toBeLessThan(words.indexOf("normalize(uEye - p).y"));
    }
  });
  it("thins out without an edge, and is gone two hands off", () => {
    // The shader's own words.
    const [, words] = /float dustBy\(float off\) \{ return (.+); \}/.exec(FLOOR)!;
    const dust = new Function("exp", "max", "off", `return ${words};`).bind(null, Math.exp, Math.max) as (off: number) => number;
    const [all, ...rest] = Array.from({ length: 31 }, (_, i) => dust(i / 100));
    expect(all).toBe(1);
    rest.forEach((much, i) => expect([much < dust(i / 100), dust(i / 100) - much < 0.14]).toEqual([true, true]));
    expect([dust(0.06) > 0.3, dust(0.2) < 0.06, dust(-0.01)]).toEqual([true, true, 1]);
  });
});

/** A few lines of the shader's language, made into the browser's own: plain numbers only. */
function run(words: string, names: string[], gives: string): (...values: number[]) => number[] {
  const plain = words.replace(/\b(float|bool) /g, "let ");
  const mod = (a: number, b: number) => a - b * Math.floor(a / b);
  // Each board's cut is a chance of its own, as far to either side as the shader lets it be.
  const cut = (row: number, i: number) => 0.32 * (mod(Math.sin(row * 12.9898 + i * 78.233) * 43758.5453, 1) - 0.5);
  const step = (edge: number, v: number) => (v < edge ? 0 : 1);
  const made = new Function("mod", "cut", "step", "floor", ...names, `${plain}\nreturn [${gives}].map(Number);`);
  return (...values) => made(mod, cut, step, Math.floor, ...values) as number[];
}

describe("a showroom's own floor", () => {
  it("goes by its measures: the same ones give the same floor, others another", () => {
    const rooms = Array.from({ length: 60 }, (_, i) => [6 + 0.1 * i, 8.2, 3.6, 0.6, 0.4 + 0.01 * (i % 7)]);
    const own = rooms.map(ownNumber);
    expect(rooms.map(ownNumber)).toEqual(own);
    expect(new Set(own.map(String)).size).toBe(rooms.length);
    for (const side of [0, 1]) {
      // Each is a whole dot of the shader's picture of chance numbers, and they lie all over it: of sixty thrown at random 53 or so differ.
      const dots = own.map((pair) => pair[side]);
      expect(dots.every((dot) => Number.isInteger(dot) && dot >= 0 && dot <= 255)).toBe(true);
      expect(new Set(dots).size).toBeGreaterThan(45);
      expect(Math.max(...dots) - Math.min(...dots)).toBeGreaterThan(220);
    }
  });
});

describe("what is laid", () => {
  it("is a herringbone without a gap: every square is one block's, and every block has its six in a row", () => {
    const square = run(HERRINGBONE, ["i", "j"], "lying, from");
    const blocks = new Map<string, number[]>();
    for (let i = -20; i < 20; i += 1) {
      for (let j = -20; j < 20; j += 1) {
        const [lying, from] = square(i, j);
        const key = lying ? `lying ${from} ${j}` : `standing ${i} ${from}`;
        blocks.set(key, [...(blocks.get(key) ?? []), lying ? i - from : j - from]);
      }
    }
    // Those the edge of what is looked at does not cut.
    const whole = [...blocks.entries()].filter(([key]) => key.split(" ").slice(1).every((at) => Number(at) >= -20 && Number(at) <= 20 - BLOCKS_LONG));
    expect(whole.length).toBeGreaterThan(200);
    for (const [, places] of whole) expect(places.toSorted((a, b) => a - b)).toEqual(Array.from({ length: BLOCKS_LONG }, (_, i) => i));
    // As many lie as stand, so the two ways the grain runs hold each other even.
    expect(whole.filter(([key]) => key.startsWith("lying")).length / whole.length).toBeCloseTo(0.5, 1);
    expect(BLOCKS_LONG * BLOCK).toBeCloseTo(0.42, 9);
  });

  it("is boards side by side, in three widths by turns, without a gap", () => {
    const at = run(ROWS, ["across"], "row, in_, wide");
    let last = at(-3);
    for (let across = -3; across < 3; across += 0.001) {
      const [row, in_, wide] = at(across);
      expect([in_ > -1e-6, in_ < wide + 1e-6]).toEqual([true, true]);
      expect(wide).toBeCloseTo(WIDTHS[((row % 3) + 3) % 3], 5);
      // Into the next row goes only who has come to the end of this one.
      if (row !== last[0]) expect([row, last[1] > last[2] - 0.0011, in_ < 0.0011]).toEqual([last[0] + 1, true, true]);
      last = [row, in_, wide];
    }
    // None is so much wider than the scan's own that its grain would look drawn out.
    expect(Math.max(...WIDTHS) / BOARD.wide).toBeLessThan(1.3);
  });

  it("is boards end to end: no gap between two of them, and none longer than the scan they are read from", () => {
    const board = run(CUTS, ["row", "z", "i"], "a, b, i");
    for (let row = -22; row < 22; row += 1) {
      let last = board(row, -6, -6);
      for (let z = -6; z < 6; z += 0.01) {
        const [a, b, i] = board(row, z, Math.floor(z));
        expect(z).toBeGreaterThanOrEqual(a - 1e-9);
        expect(z).toBeLessThan(b + 1e-9);
        if (i !== last[2]) expect([i, a]).toEqual([last[2] + 1, last[1]]);
        expect((b - a) * BOARD.long).toBeLessThan(BOARD.scan - 0.04);
        expect((b - a) * BOARD.long).toBeGreaterThan(0.7);
        last = [a, b, i];
      }
    }
  });
});

describe("a slab of marble", () => {
  it("has no twin beside it: the next one of the same picture lies all but two metres off", () => {
    const which = run(`float k = ${WHICH_SLAB};`, ["i", "j"], "k");
    // A row lies half a slab further along than the one before it, and up to so much more.
    const at = (i: number, j: number) => [(i - 0.5 * (((j % 2) + 2) % 2)) * SLAB.long, j * SLAB.wide];
    const used = new Set<number>();
    for (let i = -9; i < 9; i += 1) {
      for (let j = -9; j < 9; j += 1) {
        const [mine] = which(i, j);
        used.add(mine);
        for (let a = -4; a <= 4; a += 1) {
          for (let b = -4; b <= 4; b += 1) {
            if ((a || b) && which(i + a, j + b)[0] === mine) expect(Math.hypot(Math.max(Math.abs(at(i + a, j + b)[0] - at(i, j)[0]) - SLAB.later * SLAB.long, 0), b * SLAB.wide)).toBeGreaterThan(1.79);
          }
        }
      }
    }
    expect([...used].toSorted((a, b) => a - b)).toEqual(Array.from({ length: MARBLES.many }, (_, k) => k));
  });
});

describe("the boxes in the floor", () => {
  const where = new Function("room", "uOwn", "mix", "fract", "step", `${BOXES.replace(/\bfloat /g, "const ")}\nreturn [aside, along];`) as (room: object, own: object, ...tools: unknown[]) => [number, number];
  const boxes = (count: number, rooms = count > 14 ? 2 : 1, size = 1) => {
    const works = Array.from({ length: count }, (_, i) => outerSize(size * (0.4 + 0.013 * ((i * 7) % 40)), size * (0.5 + 0.011 * ((i * 11) % 30)), FRAMES.black));
    const plan = planHanging(works, { rooms: rooms === 2 ? 2 : 1 });
    const [a, b] = ownNumber([...plan.rooms.flatMap(({ x, z, h }) => [x, z, h]), ...plan.placements.flatMap(({ w, h }) => [w, h])]);
    return plan.rooms.map((room) => {
      const walls = { x: room.cx - room.x / 2, y: room.cx + room.x / 2, z: room.cz - room.z / 2, w: room.cz + room.z / 2 };
      const [aside, along] = where(walls, { x: a, y: b }, (from: number, to: number, share: number) => from + (to - from) * share, (v: number) => v - Math.floor(v), (edge: number, v: number) => Number(v >= edge));
      return { plan, room, walls, places: [room.cx - aside, room.cx + aside].map((x) => [x, along]) };
    });
  };
  it("are off the way: a good step from every wall, beside the middle that leads to the next room, and clear of wherever a bench may stand", () => {
    for (const rooms of [1, 2]) {
      for (const [count, size] of [1, 2, 5, 9, 14, 15, 16, 22, 40].flatMap((many) => [0.5, 1, 2].map((share) => [many, share]))) {
        for (const { plan, room, walls, places } of boxes(count, rooms, size)) {
          // Where a passage leads on a bench stands on the one side of the way or on the other: a work moved by its owner may send it across.
          const benches = [...benchesOf(plan), ...(plan.passage ? [-BENCH_ASIDE, BENCH_ASIDE].map((x) => ({ x: room.cx + x, z: room.cz })) : [])];
          for (const [x, z] of places) {
            expect(Math.min(x - walls.x, walls.y - x, z - walls.z, walls.w - z), `${count} works`).toBeGreaterThan(1.3);
            expect(Math.abs(x - room.cx)).toBeGreaterThan(0.8);
            for (const bench of benches) expect(Math.hypot(Math.max(Math.abs(x - bench.x) - BENCH_HALF[0], 0), Math.max(Math.abs(z - bench.z) - BENCH_HALF[1], 0)), `${count} works`).toBeGreaterThan(0.6);
          }
        }
      }
    }
  });
  it("are nowhere at the same place in two showrooms", () => {
    const all = Array.from({ length: 12 }, (_, i) => boxes(i + 3)[0]).map(({ walls, places: [[x, z]] }) => [x - walls.x, z - walls.z].map((v) => v.toFixed(2)).join(" "));
    expect(new Set(all).size).toBeGreaterThan(10);
  });
});

const file = (name: string) => path.join(process.cwd(), "public/showroom/photo", name);
const dots = async (name: string) => sharp(file(name)).removeAlpha().raw().toBuffer({ resolveWithObject: true });

describe("a floor taken as a whole", () => {
  type Picture = Awaited<ReturnType<typeof dots>>;
  const plain = Float64Array.from({ length: 256 }, (_, v) => v / 255);
  const linear = plain.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const clamp = (v: number, least: number, most: number) => Math.min(most, Math.max(least, v));
  const ease = (t: number) => t * t * (3 - 2 * t);
  /** What is a place or a way in the shader's lines is nothing here, and so is whatever is asked of it. */
  const nowhere: object = new Proxy({}, { get: (_, key) => (key === Symbol.toPrimitive ? () => Number.NaN : nowhere) });
  const between = (text: string, from: string, to: string) => {
    const [start, end] = [text.indexOf(from), text.indexOf(to, text.indexOf(from))];
    expect([start >= 0, end > start], `${from} ... ${to}`).toEqual([true, true]);
    return text.slice(start, end).replace(/\/\/.*/g, "").replace(/\b(float|int|bool|vec[234]) (?=\w)/g, "let ");
  };
  const body = (head: string) => FLOOR.split(head)[1].split("\n}\n")[0];

  /** The shader's own lines for a floor's pattern, run for thousands of pieces: each has chances of its own, and a dot of its own out of the picture. Of a colour one number is reckoned, so plain ones do. */
  function comesTo(floor: FloorKey, channel: number, picture: Picture, pieces = 8_000): number {
    let seed = 7;
    const chance = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      const t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      const u = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((u ^ (u >>> 14)) >>> 0) / 2 ** 32;
    };
    const four = () => ((x, y, z, w) => ({ x, y, z, w, xy: { x, y }, zw: { x: z, y: w }, yz: { x: y, y: z } }))(chance(), chance(), chance(), chance());
    const wave = () => mix(chance(), chance(), ease(chance()));
    const { data, info } = picture;
    const dot = (x: number, y: number, c: number, told: Float64Array) => told[data[(Math.floor(y) * info.width + Math.floor(x)) * info.channels + c]];
    // What a much smaller picture tells of a place: all that lies round it, as one.
    const small = new Map<string, number>();
    const round = (x: number, y: number, c: number, told: Float64Array, side: number) => {
      const [i, j] = [Math.floor(x / side), Math.floor(y / side)];
      const known = small.get(`${i} ${j} ${c}`);
      if (known !== undefined) return known;
      const all = Array.from({ length: 400 }, (_, k) => dot(Math.min((i + ((k % 20) + 0.5) / 20) * side, info.width - 1), Math.min((j + (Math.floor(k / 20) + 0.5) / 20) * side, info.height - 1), c, told));
      small.set(`${i} ${j} ${c}`, all.reduce((sum, v) => sum + v, 0) / all.length);
      return round(x, y, c, told, side);
    };
    let [x, y] = [0, 0];
    const tools: Record<string, unknown> = {
      OAK: floor === "oak", WOOD: floor === "oak" || floor === "parquet", TILED: floor === "tiles", MARBLE: floor === "marble", SOILED: floor === "tiles" || floor === "marble", SMALL: true, near: true, uRest: 1,
      ...Object.fromEntries(["p", "n", "q", "r", "qx", "qy", "rx", "ry", "dx", "dy", "mine", "across", "uEye", "uOwn", "uWalls", "uFloor"].map((name) => [name, nowhere])),
      l: { at: nowhere, size: nowhere, along: nowhere, one: { x: 0, y: 0 } }, w: { x: 0.001, y: 0.001 }, dot_: 0.001, afar: 0, grain: 1,
      vec2: () => nowhere, ivec2: () => nowhere, vec3: (...all: number[]) => all[all.length > 1 ? channel : 0],
      mix, clamp, step: (edge: number, v: number) => (v < edge ? 0 : 1), smoothstep: (a: number, b: number, v: number) => ease(clamp((v - a) / (b - a), 0, 1)), mod: (a: number, b: number) => a - b * Math.floor(a / b),
      ...Object.fromEntries((["min", "max", "abs", "floor", "exp", "sin", "cos"] as const).map((name) => [name, Math[name]])), exp2: (v: number) => 2 ** v,
      // An owner's grey: how light it is and each of its colours are one number. And the filled knots and the pores are too small to count.
      dot: (v: number) => v, length: () => 1000, distance: () => 8 * chance(),
      own: chance, speck: chance, owns: four, drawn: four, specks: four, wave, field: () => mix(wave(), wave(), ease(chance())),
      slabAt: () => {
        const k = (3 + Math.floor(8 * chance())) % 9, [wide, high] = [MARBLES.wide / 3, MARBLES.high / 3];
        return 2 * dot((k % 3 + 0.062 + 0.876 * chance()) * wide, (Math.floor(k / 3) + 0.062 + 0.876 * chance()) * high, channel, linear);
      },
      stoneAt: () => ((c) => (0.5 * c) / (1 - Math.abs(c)))(2 * clamp(dot(info.width * chance(), info.height * chance(), 0, plain), 0.052, 0.948) - 1),
      seenAt: () => {
        if (floor === "concrete") return { r: dot(info.width * chance(), info.height * chance(), 0, plain) };
        [x, y] = [info.width * chance(), 256 * Math.floor(BOARD.rows * chance()) + 10 + 236 * chance()];
        return { rgb: dot(x, y, channel, linear) };
      },
      textureLod: () => {
        if (floor !== "concrete") return { rgb: round(x, y, channel, linear, 256) };
        const [a, b] = [info.width * chance(), info.height * chance()];
        return { rb: { x: round(a, b, 0, plain, 45), y: round(a, b, 2, plain, 45) } };
      },
    };
    const names = Object.keys(tools);
    const tileOf = new Function(...names, "whole", "pale", between(`${body("vec3 tileOf(vec3 whole, float grain, bool pale) {")};`, "vec3 stone", ";;"));
    const words = floor === "concrete" ? between(body("void concreteFace("), "vec2 two = textureLod", "s.rough = min(") : `${between(body("void laidFace("), "vec4 lot = owns(l, 1)", "float worn;")}\ns.tone *= tone;`;
    const piece = new Function("s", "tileOf", ...names, `${words}\nreturn s.tone;`);
    const [whole, values] = [0.3, Object.values(tools)];
    let sum = 0;
    for (let i = 0; i < pieces; i += 1) {
      Object.assign((tools.l as { one: object }).one, { x: Math.floor(100 * chance()), y: Math.floor(100 * chance()) });
      sum += piece({ tone: whole, rough: 0.2, f0: 0.04 }, (one: number, _: number, pale: boolean) => tileOf(...values, one, pale), ...values) as number;
    }
    return sum / pieces / whole;
  }

  it("is the colour its owner chose, for that is what its light was reckoned with: no pattern makes it darker or paler", async () => {
    const laid = LAID.filter((key) => !FLOORS[key].mirror), pictures = new Map(await Promise.all([...new Set(laid.map((key) => FLOOR_SCANS[key].file))].map(async (name) => [name, await dots(name)] as const)));
    for (const floor of laid) {
      for (const channel of [0, 1, 2]) {
        const whole = comesTo(floor, channel, pictures.get(FLOOR_SCANS[floor].file)!);
        expect(Math.abs(whole - 1), `${floor}, colour ${channel}: ${whole.toFixed(3)}`).toBeLessThan(0.02);
      }
    }
  });
});

describe("the pictures floors are drawn from", () => {

  it("are there for every floor, and as fine as is seen of them", async () => {
    // What lies on a mirror is soft, and half as many dots tell it.
    for (const floor of LAID) expect((await sharp(file(FLOOR_SCANS[floor].file)).metadata()).width).toBeGreaterThanOrEqual(FLOORS[floor].mirror ? 1024 : 2048);
  });

  it("show what lies on a mirror floor a day after it was wiped: the mop's film in broad strokes, few marks, and both going on where the picture ends", async () => {
    const { data, info } = await dots("wear.webp");
    const side = info.width;
    for (const [channel, mean, high, most, step] of [[0, [0.2, 0.4], [0.35, 0.65], 0.6, 0.04], [1, [0.005, 0.05], [0.005, 0.2], 0.7, 0.02]] as const) {
      const at = (x: number, y: number) => data[(y * side + x) * info.channels + channel] / 255;
      const all = Float64Array.from({ length: side * info.height }, (_, i) => data[i * info.channels + channel] / 255).sort();
      const middle = all.reduce((sum, v) => sum + v, 0) / all.length;
      expect(middle).toBeGreaterThan(mean[0]);
      expect(middle).toBeLessThan(mean[1]);
      expect(all[Math.floor(0.95 * all.length)]).toBeGreaterThan(high[0]);
      expect(all[Math.floor(0.95 * all.length)]).toBeLessThan(high[1]);
      expect(all.at(-1)).toBeGreaterThan(most);
      // From the last row or column of dots to the first it changes no more than its packing blurs it: of a film that takes a fourteenth of the light at most, nobody sees that.
      const across = Array.from({ length: side }, (_, i) => Math.abs(at(side - 1, i) - at(0, i))).reduce((sum, v) => sum + v, 0) / side;
      const down = Array.from({ length: side }, (_, i) => Math.abs(at(i, side - 1) - at(i, 0))).reduce((sum, v) => sum + v, 0) / side;
      expect(Math.max(across, down)).toBeLessThan(step);
    }
  });

  it("are chosen by the floor's colour where that is marble: a black one has a picture of its own, and the shader reads it by the same number", () => {
    const of = (floor: FloorKey, floorColour: string) => scanFor(floor, madeOf({ ...openingOptions({ works: [] }), floor, floorColour }).floor.tone).file;
    expect([of("marble", FLOORS.marble.tone), of("marble", "#17181a"), of("tiles", "#17181a"), of("stone", "#17181a")]).toEqual(["marble.webp", "marquina.webp", "marble.webp", "limestone.webp"]);
    expect(FLOOR).toContain(`black = step(dot(s.tone, vec3(0.2126, 0.7152, 0.0722)), ${BLACK.toFixed(5)})`);
  });

  it("show a black marble few veins, some of its slabs hardly any, and the week's wear of the white one", async () => {
    const [{ data, info }, white] = await Promise.all(["marquina.webp", "marble.webp"].map(dots));
    expect([info.width, info.height]).toEqual([MARBLES.wide, MARBLES.high]);
    const [wide, high] = [info.width / 3, info.height / 3], light = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
    const lights = Float64Array.from({ length: 256 }, (_, v) => light(v)), bare = [0, 0], veins = Array.from({ length: 9 }, () => 0);
    let wear = 0;
    for (let y = 0; y < info.height; y += 1) for (let x = 0; x < info.width; x += 1) {
      const which = Math.floor(y / high) * 3 + Math.floor(x / wide), v = lights[data[(y * info.width + x) * info.channels]];
      if (which === 2) wear += Math.abs(v - lights[white.data[(y * info.width + x) * white.info.channels + 1]]) / (wide * high);
      else if (v < VEINED.from) {
        bare[0] += v;
        bare[1] += 1;
      }
      else veins[which] += (v - VEINED.from) / (VEINED.to - VEINED.from) / (wide * high);
    }
    expect(bare[0] / bare[1] / VEINED.stone).toBeCloseTo(1, 1);
    expect(wear).toBeLessThan(0.01);
    const share = veins.filter((_, which) => which !== 2).sort((a, b) => a - b);
    expect(share[1]).toBeLessThan(0.002);
    expect(share[4]).toBeGreaterThan(0.002);
    expect(share[7]).toBeLessThan(0.03);
  });

  it("come to 1 taken as a whole: wood counted from a half, stone in stops, concrete as its root", async () => {
    const sand = await dots("floor.webp");
    const all = [0, 0];
    for (let i = 0; i < sand.data.length; i += sand.info.channels) {
      all[0] += (sand.data[i] / 255) ** 2;
      all[1] += sand.data[i + 2] / 255;
    }
    const [tone, sweeps] = all.map((one) => one / (sand.data.length / sand.info.channels));
    expect(tone / SAND).toBeCloseTo(1, 1);
    expect(sweeps).toBeCloseTo(0.5, 1);

    const wood = await dots("boards.webp");
    const light = Float64Array.from({ length: 256 }, (_, c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
    let sum = 0;
    for (let i = 0; i < wood.data.length; i += 1) sum += light[wood.data[i]];
    expect((2 * sum) / wood.data.length).toBeCloseTo(1, 1);

    const stone = await dots("limestone.webp");
    const times = Float64Array.from({ length: 256 }, (_, v) => {
      const c = Math.min(0.948, Math.max(0.052, v / 255)) * 2 - 1;
      return 2 ** ((0.5 * c) / (1 - Math.abs(c)));
    });
    let dark = 0;
    for (let i = 0; i < stone.data.length; i += stone.info.channels) dark += times[stone.data[i]];
    dark /= stone.data.length / stone.info.channels;
    expect(dark).toBeGreaterThan(0.95);
    expect(dark).toBeLessThan(1.12);

    // The marble: eight slabs of one block, none much lighter than the rest, and in the last field, at the top right, what a week leaves on a floor.
    const marble = await dots("marble.webp");
    const { width, height, channels } = marble.info;
    expect([width, height]).toEqual([MARBLES.wide, MARBLES.high]);
    const [wide, high] = [width / 3, height / 3];
    const fields = Array.from({ length: 9 }, () => 0);
    for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) fields[Math.floor(y / high) * 3 + Math.floor(x / wide)] += (2 * light[marble.data[(y * width + x) * channels + 1]]) / (wide * high);
    const slabs = fields.filter((_, k) => k !== 2);
    expect(slabs.reduce((all, one) => all + one, 0) / slabs.length).toBeCloseTo(1, 1);
    slabs.forEach((one) => expect(Math.abs(one - 1)).toBeLessThan(0.08));
    expect(fields[2] / 2).toBeLessThan(0.15);
    // The rim round the week's wear is its own other side, so a mop's stroke goes on where the square ends.
    const at = (x: number, y: number) => light[marble.data[(y * width + 2 * wide + x) * channels]];
    const square = high - 2 * MARBLES.rim;
    let off = 0;
    for (let k = 0; k < square; k += 1) off += Math.abs(at(MARBLES.rim - 4, MARBLES.rim + k) - at(MARBLES.rim - 4 + square, MARBLES.rim + k)) + Math.abs(at(MARBLES.rim + k, MARBLES.rim - 4) - at(MARBLES.rim + k, MARBLES.rim - 4 + square));
    expect(off / (2 * square)).toBeLessThan(0.012);
  });
});
