import { describe, expect, it } from "vitest";

import { FRAMES, outerSize, planHanging } from "./hanging";
import { REVEAL } from "./options";
import type { Triple } from "./options";
import { asHung, OFF, ownSlats, PANEL, STRIP } from "./slats";
import { SLAT, solidRoom } from "./solid";

/** The oak slats of a passage (D1080): what is each one's own. */

const COUNT = 56, SPARE = 0.02;
const sides = ownSlats(COUNT, SPARE);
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

  it("hang as a fitter left them: none far off its place, two or three loose, and where two panels meet a gap of its own", () => {
    for (const slats of sides) {
      const inner = slats.slice(1, -1);
      for (const { edges: [a, b], out, lean } of inner) {
        expect(b - a).toBeCloseTo(SLAT.wide, 9);
        expect(Math.abs(a + b) / 2).toBeLessThanOrEqual(OFF.panel + OFF.own);
        expect(Math.abs(out)).toBeLessThanOrEqual(OFF.loose);
        expect(Math.abs(lean)).toBeLessThanOrEqual(OFF.lean);
      }
      expect(inner.filter(({ out }) => out === OFF.loose).length).toBeLessThan(8);
      const off = (k: number) => Math.abs(SLAT.wide + slats[k].edges[0] - slats[k - 1].edges[1]);
      const joints = slats.flatMap(({ inPanel }, k) => (inPanel === 0 && k > 0 ? [off(k)] : []));
      const others = slats.flatMap(({ inPanel }, k) => (inPanel > 0 && k > 1 && k < COUNT - 1 ? [off(k)] : []));
      expect(Math.max(...joints)).toBeGreaterThan(0.0008);
      expect(Math.max(...others)).toBeLessThanOrEqual(2 * OFF.own);
    }
    expect(sides.flat().some(({ out }) => out === OFF.loose)).toBe(true);
  });

  it("end at the plaster of each doorway with a strip of solid oak from floor to ceiling, and none of it stands in another", () => {
    const works = Array.from({ length: 4 }, () => ({ width: 0.5, height: 0.7, bare: false }));
    const plan = planHanging(works.map(({ width, height }) => outerSize(width, height, FRAMES.black)), { rooms: 2 });
    const { sheets } = solidRoom(plan, works, { frames: "black", passage: "slats", plaques: "beside", benches: false });
    const { x, h, south, north } = plan.passage!;
    const hung = asHung(sheets).filter(({ stuff }) => stuff === "slat"), straight = sheets.filter(({ stuff }) => stuff === "slat");
    expect(asHung(sheets)).toHaveLength(sheets.length);
    const spans = (all: typeof straight, i: number) => [0, 1, 2].map((axis) => {
      const at = [0, 1].flatMap((s) => [0, 1].map((t) => all[i].o[axis] + s * all[i].u[axis] + t * all[i].v[axis]));
      return [Math.min(...at), Math.max(...at)];
    });
    const count = hung.length / 9;
    for (const [lies, front] of [0, 3, 6].entries()) {
      const [first, last] = [spans(hung, front), spans(hung, (count - 1) * 9 + front)];
      expect(first[2][0]).toBeCloseTo(north + REVEAL + STRIP.joint, 6);
      expect(last[2][1]).toBeCloseTo(south - REVEAL - STRIP.joint, 6);
      if (lies < 2) for (const [low, high] of [first[1], last[1]]) {
        expect(low).toBeCloseTo(STRIP.foot, 6);
        expect(high).toBeCloseTo(h - STRIP.head, 6);
      }
      for (let k = 1; k < count; k += 1) expect(spans(hung, k * 9 + front)[2][0] - spans(hung, (k - 1) * 9 + front)[2][1]).toBeGreaterThan(0.009);
    }
    // Each lies within a hair of where its light was worked out, but for the strips, and shows what it was cut from at the same scale.
    hung.forEach((piece, i) => {
      const [now, then] = [spans(hung, i), spans(straight, i)];
      if (i >= 9 && i < hung.length - 9) now.flat().forEach((v, j) => expect(Math.abs(v - then.flat()[j])).toBeLessThan(0.003));
      expect(piece.at[2] / Math.hypot(...piece.u)).toBeCloseTo(straight[i].at[2] / Math.hypot(...straight[i].u), 9);
      expect(piece.at[3] / Math.hypot(...piece.v)).toBeCloseTo(straight[i].at[3] / Math.hypot(...straight[i].v), 9);
    });
    // Nothing of the lining stands out into the way.
    expect(Math.min(...hung.flatMap((_, i) => (i % 9 < 6 ? [Math.min(...spans(hung, i)[0].map(Math.abs))] : [])))).toBeGreaterThan(x / 2 - 0.0021);
  });

  it("leave a room without them as it is", () => {
    const works = [{ width: 0.5, height: 0.7, bare: false }];
    const plan = planHanging(works.map(({ width, height }) => outerSize(width, height, FRAMES.black)), { rooms: 2 });
    const { sheets } = solidRoom(plan, works, { frames: "black", passage: "black", plaques: "beside", benches: false });
    expect(asHung(sheets)).toBe(sheets);
  });

  it("are the same for whoever comes, whenever: these numbers must never change by themselves", () => {
    expect(ownSlats(COUNT, SPARE)).toEqual(sides);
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
