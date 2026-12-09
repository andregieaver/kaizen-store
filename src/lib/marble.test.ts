import { describe, expect, it } from "vitest";

import { MARBLE_BOX, MARBLE_VIEWBOX, marbleLines } from "./marble";

/** The path data is drawn into every page with a marbled background: it stays small (docs/rules/budgets.md). */
const MARBLE_BYTES = 26_000;

describe("the marbled background's lines", () => {
  const lines = marbleLines();

  it("are worked out once and kept: the same composition on the server and in the builder", () => {
    expect(marbleLines()).toBe(lines);
    expect(Object.isFrozen(lines)).toBe(true);
    expect(lines.length).toBeGreaterThan(40);
  });

  it("stay within the budget of path data a page carries", () => {
    expect(lines.reduce((bytes, line) => bytes + line.d.length, 0)).toBeLessThan(MARBLE_BYTES);
  });

  it("are compact path data: a move, then relative lines and curves in whole numbers, some rings closed", () => {
    for (const { d } of lines) {
      expect(d).toMatch(/^M-?\d+ -?\d+[lq][-\d lqz]*$/);
      expect(d).not.toMatch(/\d\.\d/);
    }
    expect(lines.filter((line) => line.d.endsWith("z")).length).toBeGreaterThan(10);
  });

  it("start inside the picture, give or take the margin a line leaves the frame by", () => {
    const [, , width, height] = MARBLE_VIEWBOX.split(" ").map(Number);
    expect([width, height]).toEqual([MARBLE_BOX.width * 2, MARBLE_BOX.height * 2]);
    for (const { d } of lines) {
      const [x, y] = /^M(-?\d+) (-?\d+)/.exec(d)!.slice(1).map(Number);
      expect(x).toBeGreaterThanOrEqual(-60);
      expect(x).toBeLessThanOrEqual(width + 60);
      expect(y).toBeGreaterThanOrEqual(-60);
      expect(y).toBeLessThanOrEqual(height + 60);
    }
  });

  it("use all three inks, the first most", () => {
    const count = (ink: number) => lines.filter((line) => line.ink === ink).length;
    expect(count(1)).toBeGreaterThan(0);
    expect(count(2)).toBeGreaterThan(0);
    expect(count(0)).toBeGreaterThan(count(1) + count(2));
  });
});
