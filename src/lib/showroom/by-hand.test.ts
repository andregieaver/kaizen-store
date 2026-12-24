import { describe, expect, it } from "vitest";

import { ASIDE, BY_EYE, byHand, LEANS, OFF, stuckOn, TOP } from "./by-hand";
import type { Pair, Triple } from "./options";
import type { HungBox } from "./solid";

const hung = (half: Pair): HungBox => ({ at: [1, 1.5, -3], x: [0.6, 0, 0.8], half, deep: [0.02, 0.05], open: null, card: [0.7, -0.4], sheet: half });
/** A place on a work: so far to its right, up, and out from its wall. */
const place = ({ at, x }: HungBox, right: number, up: number, out: number): Triple => [at[0] + x[0] * right - x[2] * out, at[1] + up, at[2] + x[2] * right + x[0] * out];
const out = ({ x }: HungBox, [a, , c]: Triple) => -x[2] * a + x[0] * c;

describe("a work as somebody hung it (D1080)", () => {
  it("is turned round its own middle, by no more than one sees at a second look, and never into its wall", () => {
    for (const half of [[0.2, 0.3], [0.5, 0.6], [1.4, 1.2]] as Pair[]) {
      const [work, most] = [hung(half), Math.min(2 * half[1] * LEANS, TOP) + OFF];
      for (let i = 0; i < 40; i += 1) {
        for (const [s, t] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const by = byHand(work, i, "frame", place(work, s * half[0], t * half[1], 0.05));
          expect(out(work, by)).toBeGreaterThanOrEqual(-1e-12);
          expect(out(work, by)).toBeLessThanOrEqual(most + 1e-12);
          expect(Math.hypot(...by)).toBeLessThan(ASIDE + most);
        }
        const [a, b, c] = byHand(work, i, "work", place(work, 0, 0, 0.04));
        expect(Math.hypot(a, b, c)).toBeCloseTo(Math.abs(out(work, [a, b, c])), 9);
      }
    }
  });

  it("hangs otherwise than the next one, and its label by itself", () => {
    const work = hung([0.4, 0.5]);
    const corner = place(work, 0.4, 0.5, 0.05);
    const turned = Array.from({ length: 12 }, (_, i) => byHand(work, i, "frame", corner)[1]);
    expect(new Set(turned.map((v) => v.toFixed(6))).size).toBe(12);
    expect(turned.some((v) => v > 0) && turned.some((v) => v < 0)).toBe(true);
    const labels = Array.from({ length: 12 }, (_, i) => stuckOn(work, i));
    expect(new Set(labels.map(([, up]) => up.toFixed(5))).size).toBe(12);
    labels.forEach(([right, up], i) => {
      expect(Math.max(Math.abs(right - work.card[0]), Math.abs(up - work.card[1]))).toBeLessThanOrEqual(BY_EYE);
      // Its middle is drawn where its shadow is reckoned from.
      const [from, by] = [place(work, ...work.card, 0.003), byHand(work, i, "card", place(work, ...work.card, 0.003))];
      place(work, right, up, 0.003).forEach((v, k) => expect(from[k] + by[k]).toBeCloseTo(v, 9));
    });
  });

  it("leaves its lamp where it is", () => {
    expect(byHand(hung([0.4, 0.5]), 3, "lens", [2, 3, 1])).toEqual([0, 0, 0]);
  });
});
