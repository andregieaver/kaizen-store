import { describe, expect, it } from "vitest";

import { FRAMES, outerSize, planHanging } from "./hanging";
import { litRoom, type Piece } from "./light-map";
import type { Triple } from "./options";
import { outerCorners, trianglesOf } from "./seams";
import { cross, dot, JAMB, solidRoom, unit, type SolidWork } from "./solid";

/** Where a room's pieces meet, as they are drawn (D1080): no hair of one stands out round a corner, and round things are round. */

const works: SolidWork[] = Array.from({ length: 20 }, (_, i) => ({ width: 0.4 + 0.1 * (i % 5), height: 0.6, bare: false }));
const plan = planHanging(works.map(({ width, height }) => outerSize(width, height, FRAMES.black)), { rooms: 2 });
const { pieces } = litRoom(solidRoom(plan, works, { frames: "black", passage: "slats", plaques: "beside", bench: "leather", roof: "large" }));
const outer = outerCorners(pieces);
const on = ({ o, u, v }: Pick<Piece, "o" | "u" | "v">, s: number, t: number): Triple => [0, 1, 2].map((k) => o[k] + u[k] * s + v[k] * t) as Triple;
/** The ends of each side of a piece, and which way it goes on beyond it. */
const sidesOf = (p: Piece) => {
  const [across, up] = [p.u, p.v].map(unit);
  const out = (way: Triple, sign: number) => way.map((c) => sign * c) as Triple;
  return [
    { ends: [on(p, 0, 0), on(p, 0, 1)], beyond: out(across, -1) },
    { ends: [on(p, 1, 0), on(p, 1, 1)], beyond: out(across, 1) },
    { ends: [on(p, 0, 0), on(p, 1, 0)], beyond: out(up, -1) },
    { ends: [on(p, 0, 1), on(p, 1, 1)], beyond: out(up, 1) },
  ];
};

describe("an edge where a piece ends and another goes on", () => {
  it("is known as an outer corner all round the passage's two openings, and at a wall's foot and in a room's corner it is none", () => {
    // Where the plaster itself comes round: before slats there is a jamb of oak.
    const { pieces } = litRoom(solidRoom(plan, works, { frames: "black", passage: "black", plaques: "beside", bench: "leather", roof: "large" })), outer = outerCorners(pieces);
    const { x, h } = plan.passage!;
    let [round, foot] = [0, 0];
    pieces.forEach((p, i) => {
      if (p.stuff !== "wall" || Math.abs(unit(cross(p.u, p.v))[2]) < 0.9) return;
      sidesOf(p).forEach(({ ends, beyond }, side) => {
        const along = ends.every((end) => Math.abs(end[1] - ends[0][1]) < 1e-6);
        const middle = ends[0].map((c, k) => (c + ends[1][k]) / 2);
        if (along && beyond[1] < 0 && ends[0][1] < 0.001) {
          expect(outer[i][side]).toBe(false);
          foot += 1;
        }
        // The plaster comes round the opening's edge by a hair's breadth of its own: a wall's end beside it, or over it.
        const jamb = !along && Math.abs(Math.abs(middle[0]) - x / 2) < 0.03 && middle[1] < h, head = along && Math.abs(middle[0]) < x / 2 && Math.abs(middle[1] - h) < 0.03;
        if (jamb && beyond[0] * middle[0] < 0 || head && beyond[1] < 0) {
          expect(outer[i][side]).toBe(true);
          round += 1;
        }
      });
    });
    expect(foot).toBeGreaterThan(3);
    // Two rooms, each with a side to the left, one to the right and one overhead.
    expect(round).toBeGreaterThanOrEqual(6);
  });

  it("is one all along both edges of a jamb of oak, and of the board across it", () => {
    const { x, h, south, north } = plan.passage!, [inner, over] = [x / 2 - JAMB.out, h - JAMB.out];
    let round = 0;
    pieces.forEach((p, i) => {
      const [middle, n] = [on(p, 0.5, 0.5), unit(cross(p.u, p.v))];
      if (p.stuff !== "slat" || Math.abs(n[2]) < 0.9 || Math.min(Math.abs(middle[2] - south - JAMB.proud), Math.abs(middle[2] - north + JAMB.proud)) > 1e-6) return;
      sidesOf(p).forEach(({ ends }, side) => {
        const upright = Math.abs(ends[0][1] - ends[1][1]) > 1, [a, y] = ends[0].map(Math.abs), across = !upright && Math.abs(ends[0][0] - ends[1][0]) > 1;
        if (upright && (Math.abs(a - inner) < 1e-6 || Math.abs(a - inner - JAMB.wide) < 1e-6) || across && (Math.abs(y - over) < 1e-6 || Math.abs(y - over - JAMB.wide) < 1e-6)) {
          expect(outer[i][side], `${middle}, side ${side}`).toBe(true);
          round += 1;
        }
      });
    });
    // Two mouths, each with two uprights and one across, and each of these with two edges.
    expect(round).toBe(12);
  });

  it("is given no hair there, and one wherever something else could show through", () => {
    pieces.forEach((p, i) => {
      if (p.hole >= 0) return;
      const { corners } = trianglesOf(p, outer[i]);
      expect(corners).toHaveLength(4);
      corners.forEach(([s, t, a, b]) => {
        expect(Math.abs(a)).toBe(outer[i][s] || Math.hypot(...p.u) <= 0.05 ? 0 : 1);
        expect(Math.abs(b)).toBe(outer[i][2 + t] || Math.hypot(...p.v) <= 0.05 ? 0 : 1);
        // Outwards, or a piece would be a hair smaller than it is.
        if (a !== 0) expect(Math.sign(a)).toBe(s === 0 ? -1 : 1);
        if (b !== 0) expect(Math.sign(b)).toBe(t === 0 ? -1 : 1);
      });
    });
  });
});

describe("a sheet that is cut to be bent", () => {
  it("is still all of itself, faces the same way, and has its hair at its ends alone", () => {
    const [p] = pieces.filter(({ hole, u, v }) => hole < 0 && Math.min(Math.hypot(...u), Math.hypot(...v)) > 0.2), n = unit(cross(p.u, p.v));
    const { corners, triangles } = trianglesOf(p, [], [[0, 0.1, 0.5, 1], [0, 0.7, 1]]);
    expect([corners.length, triangles.length]).toEqual([12, 36]);
    for (const [s, t, a, b] of corners) expect([Math.abs(a), Math.abs(b)]).toEqual([s === 0 || s === 1 ? 1 : 0, t === 0 || t === 1 ? 1 : 0]);
    let area = 0;
    for (let k = 0; k < triangles.length; k += 3) {
      const [a, b, c] = triangles.slice(k, k + 3).map((i) => on(p, corners[i][0], corners[i][1]));
      const turned = cross(b.map((v, i) => v - a[i]) as Triple, c.map((v, i) => v - a[i]) as Triple);
      expect(dot(turned, n)).toBeGreaterThan(0);
      area += Math.hypot(...turned) / 2;
    }
    expect(area).toBeCloseTo(Math.hypot(...cross(p.u, p.v)), 9);
  });
});

describe("a round thing", () => {
  const discs = pieces.filter(({ hole }) => hole >= 0);

  it("shares every corner of its rim with the tube it closes, so nothing shows between the two", () => {
    const key = (p: Triple) => p.map((c) => Math.round(c * 1e5)).join();
    const near = (p: Triple) => [0, 1, 2].reduce((all, k) => all.flatMap((q) => [-1, 0, 1].map((d) => q.map((c, i) => c + (i === k ? d * 1e-5 : 0)) as Triple)), [p]).map(key);
    const ends = new Set(pieces.filter(({ hole }) => hole < 0).flatMap((p) => [[0, 0], [1, 0], [0, 1], [1, 1]].map(([s, t]) => key(on(p, s, t)))));
    const lenses = discs.filter(({ stuff }) => stuff === "lens" || stuff === "metal");
    expect(lenses.length).toBeGreaterThan(20);
    for (const p of lenses) {
      const { corners } = trianglesOf(p, []);
      corners.forEach(([s, t], k) => {
        // The middle of a full disc is one point, with no tube round it.
        if (k % 2 === 1 && p.hole === 0) return;
        expect(near(on(p, s, t)).some((q) => ends.has(q))).toBe(true);
      });
    }
  });

  it("is as large as the disc it stands for but for a sliver, and faces the same way", () => {
    for (const p of discs) {
      const { corners, triangles } = trianglesOf(p, []);
      const n = unit(cross(p.u, p.v));
      let area = 0;
      for (let k = 0; k < triangles.length; k += 3) {
        const [a, b, c] = triangles.slice(k, k + 3).map((i) => on(p, corners[i][0], corners[i][1]));
        const turned = cross(b.map((v, i) => v - a[i]) as Triple, c.map((v, i) => v - a[i]) as Triple);
        expect(dot(turned, n)).toBeGreaterThanOrEqual(-1e-12);
        area += Math.hypot(...turned) / 2;
      }
      const whole = (Math.PI / 4) * Math.hypot(...p.u) * Math.hypot(...p.v) * (1 - p.hole ** 2);
      expect(area / whole).toBeGreaterThan(0.97);
      expect(area / whole).toBeLessThanOrEqual(1);
    }
  });
});
