import { describe, expect, it } from "vitest";

import { PLACES } from "./places";
import { createEaves, gutter, sheets } from "./eaves";
import { OUTDOORS_OF } from "./outdoors";

/** The head of the glass: what lies lower would stand before the garden. */
const HEAD = 3.534;

describe("the roof's edge over a window with a photographed garden", () => {
  const { corners, ends } = sheets(1.25), at = (k: number) => corners.slice(3 * k, 3 * k + 3);

  it("hangs over all of the glass and round its corner, and nowhere before it", () => {
    const [xs, ys, zs] = [0, 1, 2].map((axis) => corners.filter((_, k) => k % 3 === axis));
    expect(Math.min(...ys)).toBeGreaterThan(HEAD);
    expect([Math.max(...xs), Math.max(...zs)]).toEqual([4.5, 4.39 + 1.25]);
    // From the far end of the room, straight along the glass, its end is not to be seen.
    expect(Math.min(...zs)).toBeLessThan(-20);
    expect(corners.length).toBe(ends.length * 2);
  });

  it("is made of flat sheets whose corners belong together", () => {
    for (let k = 0; k < ends.length; k += 3) {
      const [a, b, c] = [0, 1, 2].map((n) => at(ends[k + n])), side = (p: number[], q: number[]) => p.map((v, n) => q[n] - v), [u, v] = [side(a, b), side(a, c)];
      const area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
      expect(area).toBeGreaterThan(0.01);
      expect([0, 1, 2].some((axis) => a[axis] === b[axis] && b[axis] === c[axis])).toBe(true);
    }
  });

  it("has a gutter before it, half of a pipe that goes round the corner in one piece and never comes down before the glass", () => {
    const round = gutter(1.25), of = (k: number) => round.corners.slice(3 * k, 3 * k + 3), from = 3.25 + 1.25 + 0.012 + 0.0625;
    expect(Math.min(...round.corners.filter((_, k) => k % 3 === 1))).toBeGreaterThan(HEAD);
    for (let k = 0; k < round.corners.length / 3; k += 3) {
      const [a, b, c] = [0, 1, 2].map((n) => of(k + n));
      expect(Math.hypot(a[0] - from, a[1] - 3.652)).toBeCloseTo(0.0625, 6);
      expect([b[0], c[1], c[2]]).toEqual([a[0], a[1], b[2]]);
      expect(b[2] - 4.39).toBeCloseTo(b[0] - 3.25, 9);
    }
    expect(Math.max(...round.ends)).toBe(round.corners.length / 3 - 1);
  });

  it("is there under a white sky alone: a sun's place in the room was traced without it", () => {
    for (const key of ["lawn", "court"] as const) expect(PLACES[key].eaves > 0).toBe(OUTDOORS_OF[key].sun === null);
    expect(createEaves(OUTDOORS_OF.court, PLACES.court.eaves, { uUp: { value: 0 } }, (thing) => thing)).toEqual([]);
  });
});
