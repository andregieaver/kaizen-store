import { statSync } from "node:fs";
import path from "node:path";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { benchLight, benchShape, BUTTON, FACE_DOTS, LEATHER, leatherOf, PARTS, TOP } from "./bench";
import { benchesOf, FRAMES, outerSize, planHanging } from "./hanging";
import { facing, litRoom } from "./light-map";
import type { Triple } from "./options";
import { BENCH, dot, solidRoom } from "./solid";
import { drawnPieces } from "./straight";

/**
 * The leather bench of the photoreal look (D1080; the oak one: `bench-oak.test.ts`): what is seen of it is a round mesh, what the light and the rays know of it a few flat pieces. The two have
 * to be one bench, or its shadow would stand beside it and its leather would lie in the light of its own underside.
 */

const { place, normal, on, index } = benchShape();
const three = (from: readonly number[], i: number) => from.slice(3 * i, 3 * i + 3) as Triple;
const part = (i: number) => on[3 * i + 2];
const corners = Array.from({ length: place.length / 3 }, (_, i) => i);
/** How many flat pieces it is for the light: the cushion's six, five of the steel edge and four of each leg. */
const PIECES = 6 + 5 + 4 * 4;
const picture = path.join(process.cwd(), "public/showroom/photo/bench.webp");
const leather = async () => {
  const { data, info } = await sharp(picture).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  // Read as numbers that are whole: a ten thousandth to one.
  const { values, wide } = leatherOf(new Uint8ClampedArray(data), info.width, info.height, (value) => Math.round(value * 1e4) + 32768);
  const at = (u: number, v: number, k: number) => (values[(Math.min(info.height - 1, Math.floor(v * info.height)) * wide + Math.min(wide - 1, Math.floor(u * wide))) * 4 + k] - 32768) / 1e4;
  return { at, wide, high: info.height };
};

describe("the bench a visitor sees", () => {
  it("is a mesh whose every triangle faces the way its corners do, as large as the bench is and no larger, and light enough for a phone", () => {
    expect(Math.max(...index)).toBeLessThan(corners.length);
    expect(corners.length).toBeLessThan(18_500);
    expect(index.length / 3).toBeLessThan(33_000);
    for (const i of corners) {
      const [x, y, z] = three(place, i);
      expect(Math.hypot(...three(normal, i))).toBeCloseTo(1, 6);
      expect(Math.abs(x)).toBeLessThan(BENCH.half[0] + 0.012);
      expect(Math.abs(z)).toBeLessThan(BENCH.half[1] + 0.012);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThan(BENCH.high + 1e-9);
    }
    let [wrong, none] = [0, 0];
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = index.slice(t, t + 3);
      const [p, q, r] = [a, b, c].map((i) => three(place, i));
      const [u, v] = [q.map((x, k) => x - p[k]), r.map((x, k) => x - p[k])];
      const n: Triple = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      if (Math.hypot(...n) < 1e-12) none += 1;
      else if (dot(n, [0, 1, 2].map((k) => normal[3 * a + k] + normal[3 * b + k] + normal[3 * c + k]) as Triple) <= 0) wrong += 1;
    }
    expect(wrong).toBe(0);
    // The middle of a button is one place, and so is the corner of a sheet that is drawn in.
    expect(none).toBeLessThan(500);
  });

  it("stands about the flat pieces the light has in its place, and close about them: its shadow and its mirror image are those of what is seen", () => {
    const outline = (parts: readonly number[]) => [0, 1, 2].map((k) => Math.max(...corners.filter((i) => parts.includes(part(i))).map((i) => Math.abs(place[3 * i + k]))));
    const [cushion, edge] = [outline([PARTS.top, PARTS.side, PARTS.cord]), outline([PARTS.edge])];
    const [seat, steel] = [BENCH.within, BENCH.inset].map((x) => BENCH.half.map((half) => half - x));
    for (const [seen, stand] of [[cushion, seat], [edge, steel]] as const) [0, 2].forEach((k, i) => {
      expect(seen[k]).toBeGreaterThan(stand[i] - 1e-9);
      expect(seen[k]).toBeLessThan(stand[i] + 0.022);
    });
    // One on the other: the cushion's leather ends where the steel begins, and the legs go up to that.
    const heights = (parts: readonly number[]) => corners.filter((i) => parts.includes(part(i))).map((i) => place[3 * i + 1]);
    expect(Math.min(...heights([PARTS.side, PARTS.cord]))).toBeCloseTo(BENCH.high - BENCH.thick, 2);
    expect(Math.max(...heights([PARTS.edge]))).toBeCloseTo(BENCH.high - BENCH.thick, 6);
    expect(Math.max(...heights([PARTS.leg]))).toBeCloseTo(Math.min(...heights([PARTS.edge])), 6);
  });

  it("stands on the floor with four feet, each a number of its own", () => {
    const feet = corners.filter((i) => place[3 * i + 1] === 0);
    expect(new Set(feet.map((i) => `${Math.sign(place[3 * i])} ${Math.sign(place[3 * i + 2])} ${part(i)}`)).size).toBe(4);
    for (const i of feet) {
      expect(part(i)).toBeGreaterThanOrEqual(PARTS.glide);
      expect(Math.hypot(Math.abs(place[3 * i]) - BENCH.legs[0], Math.abs(place[3 * i + 2]) - BENCH.legs[1])).toBeLessThan(1.03 * BENCH.leg);
    }
  });

  it("has on each side of each of its parts the light of the piece that stands there", () => {
    const works = Array.from({ length: 20 }, () => ({ width: 0.5, height: 0.7, bare: false }));
    const plan = planHanging(works.map(({ width, height }) => outerSize(width, height, FRAMES.black)), { rooms: 2 });
    const solid = solidRoom(plan, works, { frames: "black", passage: "black", plaques: "beside", bench: "leather" });
    const drawn = drawnPieces(litRoom(solid), solid.works, plan.rooms);
    const { values, rows, wide } = benchLight(drawn, LEATHER);
    expect(rows).toBe(benchesOf(plan).length);
    // In a room whose door has a handle of steel too.
    const benched = drawn.filter(({ stuff }) => stuff === "seat" || stuff === "steel");
    expect(benched.length).toBeGreaterThan(rows * PIECES);
    const pieces = benched.slice(benched.findIndex(({ stuff }) => stuff === "seat"));
    const four = (row: number, i: number) => [...values.slice((row * wide + i) * 4, (row * wide + i) * 4 + 4)];
    for (let row = 0; row < rows; row += 1) {
      const own = pieces.slice(row * PIECES, (row + 1) * PIECES);
      const middle = [0, 2].map((k) => own[3].o[k] + (own[3].u[k] + own[3].v[k]) / 2);
      // Last in its row is the floor right under it, which its steel mirrors.
      const last = LEATHER.lit.length * 6;
      expect(wide).toBe((last + 1) * FACE_DOTS);
      const under = drawn.find((one) => one.stuff === "floor" && one.lit.every((v, k) => Math.abs(v - four(row, FACE_DOTS * last + 2)[k]) < 1e-6))!;
      const onFloor = [0, 1].map((k) => four(row, FACE_DOTS * last + k).reduce((sum, x, j) => sum + x * [middle[0], 0, middle[1], 1][j], 0));
      [0, 2].forEach((k, i) => expect(under.o[k] + onFloor[0] * under.u[k] + onFloor[1] * under.v[k]).toBeCloseTo(middle[i], 3));
      for (const share of onFloor) expect(Math.abs(share - 0.5)).toBeLessThan(0.5);
      for (let side = 0; side < last; side += 1) {
        const lit = four(row, FACE_DOTS * side + 2);
        const piece = own.find((one) => one.lit.every((v, k) => Math.abs(v - lit[k]) < 1e-6))!;
        expect(piece).toBeDefined();
        // The cushion's and each leg's own six sides: across, up and along, the lower number first. A leg has no top and no sole: there it is as dark as under the cushion.
        const [thing, way] = [Math.floor(side / 6), side % 6];
        if (thing !== 1 && !(thing > 1 && (way === 2 || way === 3))) {
          const n = facing(piece);
          expect(Math.abs(n[1])).toBeCloseTo(way === 2 || way === 3 ? 1 : 0, 6);
          if (way === 2 || way === 3) expect(n[1]).toBeCloseTo(way === 3 ? 1 : -1, 6);
        }
        // Where on it a place is, is told as the piece itself is laid.
        const p = [0, 1, 2].map((k) => piece.o[k] + 0.3 * piece.u[k] + 0.8 * piece.v[k]);
        const told = [0, 1].map((k) => four(row, FACE_DOTS * side + k).reduce((sum, x, j) => sum + x * (j < 3 ? p[j] : 1), 0));
        expect(told[0]).toBeCloseTo(0.3, 3);
        expect(told[1]).toBeCloseTo(0.8, 3);
        expect(Math.hypot(p[0] - middle[0], p[2] - middle[1])).toBeLessThan(0.9);
      }
    }
  });
});

describe("the bench's leather", () => {
  it("bulges in every square, each a little differently, goes down to the buttons at the seams and round over its edge to the cord", async () => {
    const { at } = await leather();
    const [m, n] = BENCH.squares;
    const crowns: number[] = [];
    for (let i = 0; i < m; i += 1) for (let j = 0; j < n; j += 1) {
      const crown = at((i + 0.5) / m, (j + 0.5) / n, 2);
      crowns.push(crown);
      // Where people sit it has sunk, but never so far that the flat thing that stands in for the cushion would show through.
      expect(crown).toBeGreaterThan(-BENCH.sunk);
      expect(crown).toBeLessThan(0.005);
      // Down to where two seams cross, and a button sits.
      if (i > 0 && j > 0) {
        const pit = Array.from({ length: 49 }, (_, k) => [i / m + (((k % 7) - 3) * 0.0025) / (2 * TOP.half[0]), j / n + ((Math.floor(k / 7) - 3) * 0.0025) / (2 * TOP.half[1])]).sort((a, b) => at(a[0], a[1], 2) - at(b[0], b[1], 2))[0];
        const low = at(pit[0], pit[1], 2);
        expect(low).toBeLessThan(crown - 0.004);
        expect(Math.abs(low + BUTTON.under)).toBeLessThan(0.012);
        expect(at(pit[0], pit[1], 3)).toBeLessThan(0.8);
      }
      expect(at((i + 0.5) / m, (j + 0.5) / n, 3)).toBeGreaterThan(0.85);
    }
    expect(Math.max(...crowns) - Math.min(...crowns)).toBeGreaterThan(0.001);
    for (const s of [0.1, 0.35, 0.6, 0.85]) for (const [u, v] of [[0, s], [1, s], [s, 0], [s, 1]]) expect(Math.abs(at(u, v, 2) + TOP.under)).toBeLessThan(0.005);
  });

  it("leans as its height says, so light and shape agree, and comes in a picture no visitor waits for", async () => {
    const { at, wide, high } = await leather();
    let [same, all] = [0, 0];
    for (let i = 4; i < wide - 4; i += 3) for (let j = 4; j < high - 4; j += 3) {
      const [u, v] = [(i + 0.5) / wide, (j + 0.5) / high];
      const lean = (at(u + 3 / wide, v, 2) - at(u - 3 / wide, v, 2)) / ((6 / wide) * 2 * TOP.half[0]);
      if (Math.abs(lean) < 0.25) continue;
      all += 1;
      if (lean * at(u, v, 0) > 0) same += 1;
    }
    expect(all).toBeGreaterThan(500);
    expect(same / all).toBeGreaterThan(0.9);
    expect(statSync(picture).size).toBeLessThan(30_000);
  });
});
