import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { FLOOR_SCANS } from "./photo-look";
import { planFor } from "./photo-plan";
import { drawnBytes, megabytes, readBytes } from "./photo-plan-test-support";

/** How large each floor's own picture is. */
const scans = await Promise.all(
  Object.entries(FLOOR_SCANS).map(async ([floor, { file }]) => {
    const { width, height } = await sharp(`public/showroom/photo/${file}`).metadata();
    return { floor, wide: width, high: height };
  }),
);

describe("what the photoreal room takes of a device's memory", () => {
  /** With whichever floor takes the most of it. */
  const taken = (phone: boolean, page: number, share: number, works: number, garden = false, mirror?: "floor" | "ceiling", roomy = false) => {
    const plan = planFor(phone, roomy);
    const sizes = scans.filter(({ floor }) => (floor === "mirror") === (mirror === "floor")).map(({ wide, high }) => plan.scan(wide, high));
    const floor = sizes.reduce((most, size) => (size[0] * size[1] > most[0] * most[1] ? size : most));
    const walk = page * share * share;
    const dots = page * plan.garden ** 2;
    // A mirror floor has its small picture on a walk as a dull one has, and under a mirror ceiling there may be either.
    const mirrors = mirror && plan.mirrored.rest(page, true) ? (plan.mirrored.fine ? 8 : 4) : 0;
    return megabytes({ ...drawnBytes({ page, walk, edges: plan.edges(walk), adds: true, garden: garden ? { dots, edges: plan.edges(dots), mirrors } : null, sky: plan.sky(page) }), ...readBytes({ light: 2048, works, small: plan.small(works, mirror !== undefined), clouds: plan.clouds, floor }) });
  };

  it("stays under two hundred megabytes on a phone, whatever the pace of its walk", () => {
    // Points of the page at two dots each way, from a small phone's to the largest's: one that just still has four looks at each edge takes more than one a little larger.
    for (let page = 360 * 780; page <= 448 * 998; page += 1000) for (const share of [1, 0.89, 0.7, 0.45]) {
      const on = `${page} points at ${share}`;
      expect(taken(true, page * 4, share, 12), on).toBeLessThan(200);
      expect(taken(true, page * 4, share, 12, true), `${on}, with a garden`).toBeLessThan(232); // the clouds' picture is counted in it
      for (const mirror of ["floor", "ceiling"] as const) expect(taken(true, page * 4, share, 12, true, mirror), `${on}, with a garden and a mirror ${mirror}`).toBeLessThan(232);
    }
  });

  it("takes some hundred megabytes more where a phone has eight gigabytes and is drawn as fine as its screen", () => {
    for (const share of [1, 0.71, 0.45]) {
      expect(taken(true, 2.4e6, share, 12, false, undefined, true)).toBeLessThan(270);
      for (const mirror of [undefined, "floor", "ceiling"] as const) expect(taken(true, 2.4e6, share, 12, true, mirror, true), `at ${share}, with a garden and a mirror ${mirror}`).toBeLessThan(330);
    }
    // And has the garden in its mirrors as any other has.
    expect(planFor(true, true).mirrored.rest(2.4e6, true)).toBe(1);
  });

  it("holds the marble's slabs whole on a phone, each half as large", () => {
    const [marble] = scans.filter(({ floor }) => floor === "marble");
    const [wide, high] = planFor(true).scan(marble.wide, marble.high);
    expect([wide % 3, high % 3]).toEqual([0, 0]);
    expect(wide / high).toBeCloseTo(marble.wide / marble.high, 2);
    expect((wide * high) / (marble.wide * marble.high)).toBeLessThan(0.251);
    // Any other floor is as fine there as anywhere, and so is this one on a computer.
    for (const { floor, wide: across, high: up } of scans) if (floor !== "marble" && floor !== "tiles") expect(planFor(true).scan(across, up)).toEqual([across, up]);
    expect(planFor(false).scan(marble.wide, marble.high)).toEqual([marble.wide, marble.high]);
  });

  it("stays near seven hundred on the largest picture a computer draws, over marble, whose slabs take twice what another floor's picture does", () => {
    expect(taken(false, 3840 * 2160, 1, 24)).toBeLessThan(702);
    expect(taken(false, 1536 * 864 * 1.5625, 1, 12)).toBeLessThan(330);
  });

  it("takes little more for the garden in a mirror: four megabytes on a phone, a fifteenth on a computer", () => {
    const more = (phone: boolean, page: number) => taken(phone, page, 1, 12, true, "ceiling") - taken(phone, page, 1, 12, true);
    expect(more(true, 412 * 915 * 4)).toBeGreaterThan(2);
    expect(more(true, 412 * 915 * 4)).toBeLessThan(4);
    // The largest phones have no room for it beside the floor's small pictures; every phone has it over a floor polished until it needs none.
    expect(more(true, 448 * 998 * 4)).toBe(0);
    expect(planFor(true).mirrored.rest(448 * 998 * 4, false)).toBe(1);
    for (const page of [1200 * 800, 1920 * 1080, 3840 * 2160]) {
      expect(more(false, page)).toBeGreaterThan(5);
      expect(more(false, page) / taken(false, page, 1, 12, true)).toBeLessThan(1 / 15);
    }
    // A phone draws it only once the visitor stands still.
    expect(planFor(true).mirrored.move).toBe(0);
  });

  it("draws the sky dot for dot only where the dots are large", () => {
    expect([planFor(true).sky(1e6), planFor(false).sky(1e6), planFor(false).sky(5e6)]).toEqual([0.5, 1, 0.5]);
  });

  it("smooths edges with four looks where there is room for them", () => {
    expect([planFor(true).edges(0.7e6), planFor(true).edges(1.5e6), planFor(false).edges(1.5e6), planFor(false).edges(5e6)]).toEqual([4, 2, 4, 2]);
  });
});
