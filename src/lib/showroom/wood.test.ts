import { describe, expect, it } from "vitest";

import { PHOTO_FRAGMENT } from "./photo-shaders";
import { SLAT } from "./solid";

/** The oak of the photoreal look (D1080): the passage's slats and the benches' seats. */

describe("the oak", () => {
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
