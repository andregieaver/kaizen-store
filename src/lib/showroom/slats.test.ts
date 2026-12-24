import { describe, expect, it } from "vitest";

import type { Triple } from "./options";
import { ownSlats, PANEL } from "./slats";

/** The oak slats of a passage (D1080): what is each one's own. */

const COUNT = 56;
const sides = ownSlats(COUNT);
const level = ([r, g, b]: Triple) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const mean = (all: number[]) => all.reduce((sum, v) => sum + v, 0) / all.length;

describe("the passage's oak slats", () => {
  it("are on the whole just as light as their light was worked out with, on each side and overhead", () => {
    expect(sides).toHaveLength(3);
    for (const slats of sides) {
      expect(slats).toHaveLength(COUNT);
      for (const c of [0, 1, 2]) expect(mean(slats.map(({ tone }) => tone[c]))).toBeCloseTo(1, 9);
    }
  });

  it("are none like the next: most a little lighter or darker than the lining, a few by a lot, and none like paint or coal", () => {
    for (const slats of sides) {
      const levels = slats.map(({ tone }) => level(tone));
      const off = Math.sqrt(mean(levels.map((v) => (v - 1) ** 2)));
      expect(off).toBeGreaterThan(0.06);
      expect(off).toBeLessThan(0.14);
      expect(Math.min(...levels)).toBeGreaterThan(0.68);
      expect(Math.max(...levels)).toBeLessThan(1.35);
      expect(mean(levels.slice(1).map((v, i) => Math.abs(v - levels[i])))).toBeGreaterThan(0.05);
      expect(new Set(slats.map(({ luck }) => luck)).size).toBe(COUNT);
    }
  });

  it("hang in panels two feet broad, each side's joints at places of their own", () => {
    const joints = sides.map((slats) => slats.flatMap(({ inPanel }, k) => (inPanel === 0 && k > 0 ? [k] : [])));
    for (const at of joints) {
      expect(at.length).toBeGreaterThanOrEqual(4);
      at.slice(1).forEach((k, i) => expect(k - at[i]).toBe(PANEL));
      // Nobody hangs a panel of one or two slats.
      expect(at[0]).toBeGreaterThan(4);
      expect(COUNT - at.at(-1)!).toBeGreaterThan(4);
    }
    expect(new Set(joints.map(([first]) => first)).size).toBe(3);
  });

  it("have a knot or a pale edge only here and there, and where it can be seen", () => {
    const all = sides.flat();
    for (const some of [all.filter(({ knot }) => knot > 0), all.filter(({ sapwood }) => sapwood > 0)]) {
      expect(some.length).toBeGreaterThan(COUNT * 3 * 0.03);
      expect(some.length).toBeLessThan(COUNT * 3 * 0.2);
    }
    for (const { knot, sapwood } of all) {
      if (knot > 0) expect(knot).toBeLessThan(2.3);
      if (sapwood > 0) expect(sapwood).toBeLessThan(0.017);
    }
  });

  it("are the same for whoever comes, whenever: these numbers must never change by themselves", () => {
    expect(ownSlats(COUNT)).toEqual(sides);
    expect(sides.map((slats) => [slats[0], slats[23], slats[55]].map(({ luck }) => Number(luck.toFixed(5))))).toMatchInlineSnapshot(`
      [
        [
          0.72001,
          0.07106,
          0.62167,
        ],
        [
          0.25304,
          0.22596,
          0.64701,
        ],
        [
          0.52217,
          0.63306,
          0.82914,
        ],
      ]
    `);
  });
});
