import path from "node:path";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { openingOptions } from "./opening";
import type { RoomOptions, Triple } from "./options";
import { madeOf, tracedColours } from "./photo-look";
import { PHOTO_FRAGMENT } from "./photo-shaders";
import { SLAT } from "./solid";

/** The oak of the photoreal look (D1080): the passage's slats and the benches' seats. */

const room = (change: Partial<RoomOptions>): RoomOptions => ({ ...openingOptions({ works: [] }), ...change });

describe("the oak", () => {
  it("is as light on the whole as the light was worked out with, or a bench of it would pass for walnut", async () => {
    const { data } = await sharp(path.join(process.cwd(), "public/showroom/photo/oak.webp")).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const light = Float64Array.from({ length: 256 }, (_, c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
    const sum: Triple = [0, 0, 0];
    data.forEach((v, i) => (sum[i % 3] += light[v]));
    const options = room({ passage: "slats" });
    for (const stuff of ["slat", "seat"] as const) {
      const drawn = madeOf(options)[stuff].tone.map((v, i) => (v * sum[i] * 3) / data.length);
      tracedColours(options)[stuff]!.forEach((v, i) => expect(drawn[i] / v, `${stuff}, ${"red green blue".split(" ")[i]}`).toBeCloseTo(1, 1.5));
    }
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
});
