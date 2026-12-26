import { describe, expect, it } from "vitest";

import { cameInto, covered, named, type Screen } from "./arrival";
import { ordinaryArrival } from "./arrival-ordinary";
import { FRAMES, lensFor, outerSize, planHanging } from "./hanging";

/** The ordinary look's first view stays as it was before the photoreal look learnt more (D1080): these numbers are those of commit 145921f5c, which shops had on 24 December 2026. */

type Options = NonNullable<Parameters<typeof planHanging>[1]>;
type Case = [count: number, options: Options, width: number, height: number, x: number, z: number, yaw: number, pitch: number, lead: number];
const CM = [[50, 75], [40, 60], [60, 90], [160, 90], [80, 120], [120, 90]];
const LARGE: Options = { rooms: 2, garden: true };
const SOUND: Case[] = [
  [1, {}, 1440, 810, -2.25, 3.3875, -0.48, 0.14, 0], [1, {}, 1366, 650, -2.25, 3.3875, -0.5352, 0.1387, 0], [1, {}, 390, 844, -2.25, 1.6938, -0.5365, 0.08, 0],
  [3, {}, 1440, 810, 0, 3.3875, -0.2603, 0.1314, 2], [3, {}, 1920, 940, -2.25, 3.3875, -0.4601, 0.14, 2], [3, {}, 844, 390, -2.25, 0, -1.0621, 0, 2],
  [6, {}, 1440, 810, -2.25, 3.3875, -0.8176, 0.14, 5], [6, {}, 390, 844, -2.25, 0, -1.0309, 0.08, 4],
  [9, { rooms: 2 }, 1440, 810, -2.25, 2.7375, -0.8398, 0.1329, 8], [9, { rooms: 2 }, 1366, 650, -2.25, 2.7375, -0.7847, 0.1303, 8], [9, { rooms: 2 }, 390, 844, -2.25, 0, -1.0743, 0.08, 7],
  [12, { rooms: 2 }, 1440, 810, -2.375, 2.8812, -0.8403, 0.14, 11], [12, { rooms: 2 }, 390, 844, 2.375, -1.4406, 2.0867, 0.08, 0],
  [7, { garden: true }, 1920, 940, 2.25, -3.3875, 2.2949, 0.14, 2], [7, { garden: true }, 390, 844, 2.25, 0, 2.2106, 0.08, 0],
  [20, LARGE, 1920, 940, 3.375, -2.0156, 2.0048, 0.14, 3], [20, LARGE, 390, 844, 3.375, -2.0156, 2.5711, 0.08, 17], [20, LARGE, 844, 390, 3.375, -4.0313, 2.6649, 0, 16],
];
/** And those that had the label before more than half of a work. */
const SPOILT: Case[] = [
  [6, {}, 1366, 650, -2.25, 3.3875, -0.6962, 0.1387, 5], [7, { garden: true }, 1440, 810, 2.25, -3.3875, 2.2594, 0.14, 2], [7, { garden: true }, 1366, 650, 2.25, -3.3875, 2.366, 0.1387, 2],
  [20, LARGE, 1440, 810, 3.375, -2.0156, 1.9201, 0.14, 3], [20, LARGE, 1366, 650, 3.375, -4.0313, 2.2741, 0.1387, 3],
];
function first([count, options, width, height, x, z, yaw, pitch, lead]: Case) {
  const plan = planHanging(Array.from({ length: count }, (_, i) => outerSize(CM[i % 6][0] / 100, CM[i % 6][1] / 100, FRAMES.black)), options);
  const on: Screen = { width, height, focal: height / 2 / Math.tan((lensFor(width, height) * Math.PI) / 360) };
  const look = ordinaryArrival(plan, on, (spot) => spot, "beside"), most = (at: typeof look) => Math.max(...plan.placements.map((p) => covered(plan, cameInto(plan), at, on, p)));
  return { name: `${count} works, ${width} by ${height}`, plan, on, look, before: { x, z, yaw, pitch, lead }, most };
}

describe("what a visitor sees first in the ordinary look (D1080)", () => {
  it("is what it always was", () => {
    for (const one of SOUND) {
      const { name, look, before } = first(one);
      expect({ name, ...look }).toEqual({ name, lead: before.lead, ...Object.fromEntries((["x", "z", "yaw", "pitch"] as const).map((key) => [key, expect.closeTo(before[key], 3)])) });
    }
  });

  it("makes way only where the label stood before half a work, and then has no such fault", () => {
    for (const one of SPOILT) {
      const { name, plan, on, look, before, most } = first(one);
      expect(most(before), name).toBeGreaterThan(0.5);
      expect(most(look), name).toBeLessThanOrEqual(0.5);
      expect(named(plan, cameInto(plan), look, on, false), name).toBe(false);
    }
  });

  it("has none of the store's name in it, which some of six works beside a garden had", () => {
    const plan = planHanging(Array(6).fill(outerSize(0.8, 1, FRAMES.black)), LARGE), on: Screen = { width: 1440, height: 810, focal: 405 / Math.tan((lensFor(1440, 810) * Math.PI) / 360) };
    expect(named(plan, plan.rooms[0], ordinaryArrival(plan, on, (spot) => spot, "beside"), on, false)).toBe(false);
  });
});
