import { describe, expect, it } from "vitest";

import { benchLight, FACE_DOTS } from "./bench";
import { CORNERS, OAK, oakShape, TIMBER } from "./bench-oak";
import { benchesOf, FRAMES, outerSize, planHanging } from "./hanging";
import { facing, litRoom } from "./light-map";
import type { Triple } from "./options";
import { dot, OAK_BENCH, solidRoom } from "./solid";
import { drawnPieces } from "./straight";

/** The oak bench of the photoreal look (D1080): what is seen of it is a mesh with rounded edges, what the light and the rays know of it a few flat pieces, and the two have to be one bench. */

const { place, normal, on, index } = oakShape();
const three = (from: readonly number[], i: number) => from.slice(3 * i, 3 * i + 3) as Triple;
const corners = Array.from({ length: place.length / 3 }, (_, i) => i);
const part = (i: number) => CORNERS.filter((first) => first <= i).length - 1;

describe("the oak bench a visitor sees", () => {
  it("is a mesh whose every triangle faces the way its corners do, as large as the bench is and no larger, and light enough for a phone", () => {
    expect(Math.max(...index)).toBeLessThan(corners.length);
    expect(corners.length).toBeLessThan(6_000);
    expect(index.length / 3).toBeLessThan(10_100);
    for (const i of corners) {
      const [x, y, z] = three(place, i);
      expect(Math.hypot(...three(normal, i))).toBeCloseTo(1, 6);
      expect(Math.abs(x)).toBeLessThan(OAK_BENCH.half[0] + 0.002);
      expect(Math.abs(z)).toBeLessThan(OAK_BENCH.half[1] + 1e-9);
      expect(y).toBeGreaterThan(-1e-9);
      expect(y).toBeLessThan(OAK_BENCH.high + 0.002);
    }
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = index.slice(t, t + 3);
      const [p, q, r] = [a, b, c].map((i) => three(place, i));
      const [u, v] = [q.map((x, k) => x - p[k]), r.map((x, k) => x - p[k])];
      const n: Triple = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      expect(dot(n, [0, 1, 2].map((k) => normal[3 * a + k] + normal[3 * b + k] + normal[3 * c + k]) as Triple)).toBeGreaterThan(0);
    }
  });

  it("is two boards that touch nowhere, on two slabs that stand flat on the floor, each corner of it known by the thing it is part of", () => {
    expect(CORNERS).toHaveLength(TIMBER.length);
    for (const [i, { middle, half }] of TIMBER.entries()) {
      const own = corners.filter((k) => part(k) === i).map((k) => three(place, k));
      for (const axis of [0, 1, 2]) {
        const [low, high] = [Math.min(...own.map((p) => p[axis])), Math.max(...own.map((p) => p[axis]))];
        expect(Math.abs(low - middle[axis] + half[axis])).toBeLessThan(0.002);
        expect(Math.abs(high - middle[axis] - half[axis])).toBeLessThan(0.002);
      }
    }
    const side = (i: number, way: number) => corners.filter((k) => part(k) === i).map((k) => way * place[3 * k]);
    expect(Math.min(...side(1, 1)) + Math.min(...side(0, -1))).toBeGreaterThan(0.005);
    expect(Math.min(...corners.filter((k) => part(k) > 1).map((k) => place[3 * k + 1]))).toBeCloseTo(0, 9);
  });

  it("has edges a hand has rounded: no place along them quite as the next, and none sharp", () => {
    // How far in from where a sharp edge would be the board's upper one lies, all along it.
    const { middle, half } = TIMBER[1];
    const edge = corners.filter((k) => part(k) === 1 && normal[3 * k] > 0.6 && normal[3 * k + 1] > 0.6 && Math.abs(normal[3 * k + 2]) < 0.01);
    const off = edge.map((k) => Math.hypot(middle[0] + half[0] - on[3 * k], middle[1] + half[1] - on[3 * k + 1]) / (Math.SQRT2 - 1));
    expect(edge.length).toBeGreaterThan(50);
    expect(Math.min(...off)).toBeGreaterThan(0.002);
    expect(Math.max(...off)).toBeLessThan(0.015);
    expect(Math.max(...off) - Math.min(...off)).toBeGreaterThan(0.002);
  });

  it("has on each side of each of its parts the light of the piece that stands there", () => {
    const works = Array.from({ length: 20 }, () => ({ width: 0.5, height: 0.7, bare: false }));
    const plan = planHanging(works.map(({ width, height }) => outerSize(width, height, FRAMES.black)), { rooms: 2 });
    const solid = solidRoom(plan, works, { frames: "black", passage: "black", plaques: "beside", bench: "oak" });
    const drawn = drawnPieces(litRoom(solid), solid.works, plan.rooms);
    const { values, rows, wide } = benchLight(drawn, OAK);
    expect(rows).toBe(benchesOf(plan).length);
    const seats = drawn.filter(({ stuff }) => stuff === "seat");
    expect(seats).toHaveLength(rows * OAK.seats);
    expect(wide).toBe((TIMBER.length * 6 + 1) * FACE_DOTS);
    const four = (row: number, i: number) => [...values.slice((row * wide + i) * 4, (row * wide + i) * 4 + 4)];
    for (let row = 0; row < rows; row += 1) {
      const own = seats.slice(row * OAK.seats, (row + 1) * OAK.seats);
      for (let side = 0; side < TIMBER.length * 6; side += 1) {
        const lit = four(row, FACE_DOTS * side + 2), found = own.find((one) => one.lit.every((v, k) => Math.abs(v - lit[k]) < 1e-6))!;
        expect(found).toBeDefined();
        // Across, up and along, the lower number first; a slab has no top and no sole, and is there as dark as under the boards.
        const [thing, way] = [Math.floor(side / 6), side % 6], upright = way === 2 || way === 3, n = facing(found);
        if (thing < 2) expect(n[1]).toBeCloseTo(upright ? (way === 3 ? 1 : -1) : 0, 6);
        else expect(n[1]).toBeCloseTo(upright ? -1 : 0, 6);
        // Where on it a place is, is told as the piece itself is laid.
        const p = [0, 1, 2].map((k) => found.o[k] + 0.3 * found.u[k] + 0.8 * found.v[k]);
        const told = [0, 1].map((k) => four(row, FACE_DOTS * side + k).reduce((sum, x, j) => sum + x * (j < 3 ? p[j] : 1), 0));
        expect(told[0]).toBeCloseTo(0.3, 3);
        expect(told[1]).toBeCloseTo(0.8, 3);
      }
    }
  });
});
