import path from "node:path";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { openingOptions } from "./opening";
import type { RoomOptions, Triple } from "./options";
import { madeOf, SCANNED, tracedColours } from "./photo-look";
import { PHOTO_FRAGMENT } from "./photo-shaders";
import { FRAMES, outerSize, planHanging } from "./hanging";
import { GRAINED, LID, PLANK } from "./glsl/wood";
import { BENCH, benchesOf, SLAT, solidRoom, STUFFS } from "./solid";
import { standNumbers } from "./straight";

/** The oak of the photoreal look (D1080): the passage's slats and the benches' seats. */

const room = (change: Partial<RoomOptions>): RoomOptions => ({ ...openingOptions({ works: [] }), ...change });

describe("the oak", () => {
  it("is as light on the whole as the light was worked out with, or a bench of it would pass for walnut", async () => {
    const { data } = await sharp(path.join(process.cwd(), "public/showroom/photo/oak.webp")).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const light = Float64Array.from({ length: 256 }, (_, c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
    const sum: Triple = [0, 0, 0], told: Triple = [0, 0, 0];
    data.forEach((v, i) => {
      sum[i % 3] += (light[v] * 3) / data.length;
      told[i % 3] += ((SCANNED[i % 3] / GRAINED.more) * (light[v] / SCANNED[i % 3]) ** GRAINED.power * 3) / data.length;
    });
    const options = room({ passage: "slats" });
    const drawn = madeOf(options).seat.tone.map((v, i) => v * sum[i]);
    tracedColours(options).seat!.forEach((v, i) => expect(drawn[i] / v, `seat, ${"red green blue".split(" ")[i]}`).toBeCloseTo(1, 1.5));
    // The slats are oiled, more golden and a little lighter: by less than a fifth. Their grain is told more strongly than the picture has it, and must not make them lighter still.
    const oiled = madeOf(options).slat.tone.map((v, i) => v * told[i]), level = (v: readonly number[]) => 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
    expect(level(oiled) / level(tracedColours(options).slat!)).toBeGreaterThan(1.05);
    expect(level(oiled) / level(tracedColours(options).slat!)).toBeLessThan(1.2);
    told.forEach((v, i) => expect(v / sum[i]).toBeCloseTo(1, 1.7));
  });

  it("is drawn for each of a bench's planks as one board, over its edges and all: every piece of it lies where the shader looks for that plank", () => {
    const works = Array.from({ length: 6 }, () => ({ width: 0.5, height: 0.7, bare: false }));
    const plan = planHanging(works.map(({ width, height }) => outerSize(width, height, FRAMES.black)), { rooms: 1 });
    const { sheets } = solidRoom(plan, works, { frames: "black", passage: "none", plaques: "beside", benches: true });
    const [cx, cz, a, b] = standNumbers(benchesOf(plan))[0];
    const [tx, tz] = [a / BENCH.loops, b / BENCH.loops];
    const planks = new Map<number, number>();
    for (const { o, u, v } of sheets.filter(({ stuff }) => stuff === "seat")) {
      const at = [0, 1].flatMap((s) => [0, 1].map((t) => [0, 1, 2].map((i) => o[i] + s * u[i] + t * v[i])));
      const across = at.map(([x, , z]) => (x - cx) * tz - (z - cz) * tx);
      const which = across.map((x) => Math.min(1, Math.max(-1, Math.floor(x / PLANK.each + 0.5))));
      expect(new Set(which).size).toBe(1);
      planks.set(which[0], (planks.get(which[0]) ?? 0) + 1);
      across.forEach((x) => expect(Math.abs(x - which[0] * PLANK.each)).toBeLessThan(PLANK.half[0] + 0.002));
      for (const [x, y, z] of at) {
        expect(Math.abs(y - PLANK.high)).toBeLessThan(PLANK.half[1] + 0.001);
        expect(Math.abs((x - cx) * tx + (z - cz) * tz)).toBeLessThan(PLANK.half[2] + 0.004);
      }
    }
    expect([...planks.values()]).toEqual([6, 6, 6]);
  });

  it("mirrors as much where the passage's slats run together as where each is seen: no edge runs over the lining where they start to", () => {
    const words = /float partOf\(bool face, float much\) \{ return (.+); \}/.exec(PHOTO_FRAGMENT)![1];
    const partOf = new Function("face", "much", "mix", "SLAT_WIDE", "SLAT_NEXT", `return ${words};`);
    const mix = (a: number, b: number, k: number) => a + (b - a) * k;
    const next = SLAT.wide + SLAT.gap;
    const share = SLAT.wide / next;
    for (const much of [0, 0.2, 0.499, 0.501, 0.8, 1]) {
      const [face, between] = [true, false].map((one) => partOf(one, much, mix, SLAT.wide, next) as number);
      expect(share * face + (1 - share) * between).toBeCloseTo(share, 9);
    }
    // Quite run together, no dot tells any more what it lies on.
    expect(partOf(true, 1, mix, SLAT.wide, next)).toBeCloseTo(partOf(false, 1, mix, SLAT.wide, next), 9);
  });

  it("throws a look on by the way the lining faces where its slats run together, and not by the flank the dot lies on: that one is told before they do", () => {
    const name = /flat_ = .+? \? (\w+) : N/.exec(PHOTO_FRAGMENT)![1], told = PHOTO_FRAGMENT.search(new RegExp(`\\b${name} = (?:\\w+ < 0 \\? )?s\\.n\\b`));
    expect(told).toBeGreaterThan(PHOTO_FRAGMENT.indexOf("s.n = way;"));
    expect(PHOTO_FRAGMENT.indexOf("s.n = way;")).toBeGreaterThan(0);
  });
});

describe("the passage's black lacquer", () => {
  const face = /void lacquerFace\([\s\S]+?\n\}/.exec(PHOTO_FRAGMENT)![0];

  it("has joints that take as much of its picture from afar as from near", () => {
    const smoothstep = (a: number, b: number, x: number) => {
      const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
      return t * t * (3 - 2 * t);
    };
    const words = new Function("covers", "seam", "smoothstep", "min", "max", `return ${face.split("float gap = ")[1].split(";")[0]};`);
    const gap = (covers: number, seam: number) => words(covers, seam, smoothstep, Math.min, Math.max) as number;
    expect(gap(0.0005, 0)).toBe(1);
    for (const covers of [0.0005, 0.002, 0.01, 0.038]) {
      let broad = 0;
      for (let seam = 5e-6; seam < 0.05; seam += 1e-5) broad += 2e-5 * gap(covers, seam);
      expect(broad, `seen by dots that cover ${1000 * covers} mm`).toBeGreaterThan(0.0011);
      expect(broad).toBeLessThan(0.002);
    }
  });

  it("is nowhere so dull that the walk would let its picture go: a dot on a joint would be a black dash", () => {
    const limit = Number(/uRest < 0\.5 && soft > ([\d.]+)/.exec(PHOTO_FRAGMENT)![1]);
    expect(madeOf(room({ passage: "black" })).lacquer.rough).toBeLessThan(limit);
    // Only overhead it is another paint.
    expect(face.match(/s\.rough/g)).toHaveLength(1);
    expect(face).toContain("if (over) { s.rough =");
  });

  it("is satin overhead, and shows no picture there: only how light it is where the look goes, and far less of that than the sides", () => {
    const { rough, mirrors } = madeOf(room({ passage: "black" })).lacquer;
    // By this it is told from the sides, which rays look into the room from.
    const duller = Number(/bool lid = [^;]+ rough > ([\d.]+);/.exec(PHOTO_FRAGMENT)![1]);
    expect([LID.rough > duller, rough < duller]).toEqual([true, true]);
    const body = /float sends\(float f0, float rough, float c\) \{\n([\s\S]+?)\n\}/.exec(PHOTO_FRAGMENT)![1].replace("float a", "const a");
    const sends = (roughness: number, c: number) => new Function("f0", "rough", "c", "pow", body)(mirrors, roughness, c, Math.pow) as number;
    for (const c of [0.05, 0.12, 0.2, 0.5, 1]) expect(LID.sends * sends(LID.rough, c), `seen ${c} straight on`).toBeLessThan(0.45 * sends(rough, c));
    // Nor does it give back more of the room in a panel beside it or in a mirror floor, where a ray finds it.
    const [, stuff, from, share] = /if \(stuff == (\d+) && o\.rough > ([\d.]+)\) through \*= ([\d.]+);/.exec(PHOTO_FRAGMENT)!;
    expect([Number(stuff), Number(share)]).toEqual([STUFFS.indexOf("lacquer"), LID.sends]);
    expect(Number(from)).toBeGreaterThan(rough);
    expect(Number(from)).toBeLessThan(LID.rough);
  });
});
