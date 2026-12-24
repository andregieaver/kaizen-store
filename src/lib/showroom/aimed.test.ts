import { describe, expect, it } from "vitest";

import { aimed, MISSED, onWork } from "./aimed";
import { FRAMES, outerSize, planHanging } from "./hanging";
import { litRoom } from "./light-map";
import { RAIL_OFFSET, type Triple } from "./options";
import { dot, type HungBox, solidRoom, type SolidWork, type SpotLamp } from "./solid";
import { spotAt } from "./straight";

/** Lamps as somebody set them by hand (D1080): what the browser makes of those the tracer knows. */
const SIZES = [[0.5, 0.4], [0.9, 1.2], [1.6, 0.7], [0.6, 0.6], [1.1, 1.4]] as const;
function room(count: number) {
  const works: SolidWork[] = Array.from({ length: count }, (_, i) => ({ width: SIZES[i % 5][0], height: SIZES[i % 5][1], bare: false }));
  const plan = planHanging(works.map((work) => outerSize(work.width, work.height, FRAMES.black)), { rooms: count > 12 ? 2 : 1 });
  const solid = solidRoom(plan, works, { frames: "black", passage: count > 12 ? "slats" : "none", plaques: "beside" });
  const { spots } = litRoom(solid);
  return { plan, works: solid.works, spots, set: aimed(spots, solid.works, plan.rooms) };
}
const out = ({ x }: HungBox): Triple => [-x[2], 0, x[0]];
const from = (work: HungBox, p: Triple): Triple => [p[0] - work.at[0], p[1] - work.at[1], p[2] - work.at[2]];
/** Where on its work's wall a lamp's middle lies: to the right of the work's own, and over it. */
const pointsAt = (spot: SpotLamp, work: HungBox) => {
  const off = from(work, spot.at), far = -dot(off, out(work)) / dot(spot.aim, out(work));
  const p = off.map((v, k) => v + far * spot.aim[k]) as Triple;
  return [dot(p, work.x), p[1]];
};
const ROOMS = [1, 4, 7, 12, 22].map(room);

describe("lamps set by hand", () => {
  it("give each work as much light as it had, and its middle hardly less", () => {
    for (const { works, spots, set } of ROOMS) {
      works.forEach((work, i) => {
        const [was, is] = [spots, set].map((all) => all.filter((spot) => spot.work === i && spot.power > 0));
        const sum = (all: SpotLamp[], what: (spot: SpotLamp) => number) => all.reduce((all_, spot) => all_ + what(spot), 0);
        expect(sum(is, (spot) => onWork(spot, work)) / sum(was, (spot) => onWork(spot, work))).toBeCloseTo(1, 5);
        expect(sum(is, (spot) => spotAt(spot, work.at, out(work))) / sum(was, (spot) => spotAt(spot, work.at, out(work)))).toBeGreaterThan(0.85);
      });
    }
  });

  it("point a hand's breadth or two beside where they were meant to, and mostly too high", () => {
    const up: number[] = [];
    for (const { works, spots, set } of ROOMS) {
      spots.forEach((spot, i) => {
        expect(set[i].at).toEqual(spot.at);
        if (spot.power <= 0) return expect(set[i]).toBe(spot);
        const work = works[spot.work], [was, is] = [pointsAt(spot, work), pointsAt(set[i], work)];
        up.push(is[1] - was[1]);
        expect(up.at(-1)).toBeGreaterThan(MISSED.up[0] - 0.001);
        expect(up.at(-1)).toBeLessThan(MISSED.up[1] + 0.001);
        // One with a flap keeps to its side: the flap was set to end beside the work.
        expect(Math.abs(is[0] - was[0])).toBeLessThan(MISSED.side[1] + 0.001);
        expect(Math.abs(is[0] - was[0])).toBeGreaterThan(spot.cut ? -1 : MISSED.side[0] - 0.001);
      });
    }
    expect(up.filter((by) => by > 0.02).length / up.length).toBeGreaterThan(0.7);
  });

  it("are two where a work hangs alone, from its left and its right, and both on the rail", () => {
    let pairs = 0;
    for (const { plan, works, spots, set } of ROOMS) {
      const second = set.slice(spots.length);
      pairs += second.length;
      for (const spot of second) {
        const work = works[spot.work], first = set.find((one) => one.work === spot.work)!;
        expect(work.free).toBeGreaterThan(1.5);
        expect(set.filter((one) => one.work === spot.work)).toHaveLength(2);
        const [a, b] = [first, spot].map((one) => dot(from(work, one.at), work.x));
        expect(Math.abs(a - b)).toBeGreaterThan(0.6);
        const { cx, cz, x, z } = plan.rooms.find((one) => Math.abs(spot.at[2] - one.cz) < one.z / 2)!;
        expect(Math.abs(spot.at[0] - cx)).toBeLessThan(x / 2 - RAIL_OFFSET + 0.061);
        expect(Math.abs(spot.at[2] - cz)).toBeLessThan(z / 2 - RAIL_OFFSET + 0.061);
        // No two of them of the same year.
        expect(Math.abs(first.warm - spot.warm)).toBeGreaterThan(0.05);
      }
    }
    expect(pairs).toBeGreaterThan(3);
  });
});
