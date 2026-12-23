import { describe, expect, it } from "vitest";

import { planFor } from "./photo-plan";
import { drawnBytes, megabytes, readBytes } from "./photo-plan-test-support";

describe("what the photoreal room takes of a device's memory", () => {
  const taken = (phone: boolean, page: number, share: number, works: number, garden = false) => {
    const plan = planFor(phone);
    const walk = page * share * share;
    const dots = page * plan.garden ** 2;
    return megabytes({ ...drawnBytes({ page, walk, edges: plan.edges(walk), adds: true, garden: garden ? { dots, edges: plan.edges(dots) } : null, sky: plan.sky(page) }), ...readBytes({ light: 2048, works, small: plan.small(works), clouds: plan.clouds }) });
  };

  it("stays under two hundred megabytes on a phone, whatever the pace of its walk", () => {
    // Points of the page at two dots each way: an iPhone, the owner's Android, a large one.
    for (const [w, h] of [[393, 852], [412, 915], [448, 998]]) for (const share of [1, 0.89, 0.7, 0.45]) {
      expect(taken(true, w * h * 4, share, 12), `${w} x ${h} at ${share}`).toBeLessThan(200);
      expect(taken(true, w * h * 4, share, 12, true), `${w} x ${h} at ${share}, with a garden`).toBeLessThan(232); // the clouds' picture is counted in it
    }
  });

  it("stays under seven hundred on the largest picture a computer draws", () => {
    expect(taken(false, 3840 * 2160, 1, 24)).toBeLessThan(700);
    expect(taken(false, 1536 * 864 * 1.5625, 1, 12)).toBeLessThan(330);
  });

  it("draws the sky dot for dot only where the dots are large", () => {
    expect([planFor(true).sky(1e6), planFor(false).sky(1e6), planFor(false).sky(5e6)]).toEqual([0.5, 1, 0.5]);
  });

  it("smooths edges with four looks where there is room for them", () => {
    expect([planFor(true).edges(0.7e6), planFor(true).edges(1.5e6), planFor(false).edges(1.5e6), planFor(false).edges(5e6)]).toEqual([4, 2, 4, 2]);
  });
});
