import { describe, expect, it } from "vitest";

import { sharpest } from "./pictures";

const work = (key: string, sizes = [480, 800, 1600]) => ({ key, sizes });

describe("which works are drawn from their largest file (D1080)", () => {
  it("takes those that need more dots than their middle size has, the largest on the screen first", () => {
    const wide = new Map([[work("far"), 400], [work("near"), 1300], [work("nearer"), 2100], [work("just"), 860]]);
    expect(sharpest(wide)).toEqual(["nearer", "near"]);
  });

  it("holds no more than a few at once, however many are close by", () => {
    const wide = new Map(Array.from({ length: 6 }, (_, i) => [work(`w${i}`), 1000 + i] as const));
    expect(sharpest(wide)).toEqual(["w5", "w4", "w3"]);
    expect(sharpest(wide, 1)).toEqual(["w5"]);
  });

  it("asks for nothing more of a work that has no larger file", () => {
    expect(sharpest(new Map([[work("one", [1200]), 3000], [work("two", [480, 800]), 3000]]))).toEqual([]);
  });

  it("leaves the ordinary look as it is: there no work takes any dots", () => {
    expect(sharpest(new Map([[work("a"), 0], [work("b"), 0]]))).toEqual([]);
  });
});
