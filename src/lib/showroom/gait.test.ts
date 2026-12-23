import { describe, expect, it } from "vitest";

import { COAST, carried, coasting, stride, timeFor } from "./gait";

/** Metres a second at every hundredth of a walk so many metres long. */
function speeds(metres: number) {
  const time = timeFor(metres, 0);
  return Array.from({ length: 100 }, (_, i) => ((stride((i + 1) / 100, time) - stride(i / 100, time)) * metres) / (time / 100_000));
}

/** A visitor walks as people do in a gallery, a little brisker: never at a run, never with a jerk. */
describe("how a visitor moves", () => {
  it("walks at 2.3 metres a second at most and starts and stops gently, however short the way", () => {
    for (const metres of [0.3, 1, 2.5, 5, 8, 11.9]) {
      const all = speeds(metres);
      expect(Math.max(...all)).toBeLessThanOrEqual(2.31);
      expect(Math.min(...all)).toBeGreaterThanOrEqual(0);
      expect(all[0]).toBeLessThan(0.1);
      expect(all[99]).toBeLessThan(0.1);
      // No two pictures of a walk are far apart in speed.
      for (let i = 1; i < 100; i += 1) expect(Math.abs(all[i] - all[i - 1])).toBeLessThan(0.35);
    }
    expect([stride(0, 3000), stride(0.5, 3000), stride(1, 3000)]).toEqual([0, 0.5, 1]);
  });

  it("goes to the next work within two seconds, through both rooms within six, and turns round in little more than two", () => {
    expect(timeFor(2.5, 0)).toBeLessThan(2000);
    const across = timeFor(8, 1.5);
    expect(8000 / across).toBeGreaterThan(1.7);
    expect(8000 / across).toBeLessThan(2);
    expect(timeFor(40, 3)).toBe(6000);
    expect(timeFor(0, Math.PI)).toBeLessThan(2400);
    // The label under the work changes its size: the room moves aside for it in less than half a second.
    expect(stride(0.5, 420)).toBeCloseTo(0.5, 9);
  });

  it("keeps the speed of a walk it is called away from, and loses it as the next one begins", () => {
    expect(carried(0, 3000)).toBe(0);
    expect(carried(1, 3000)).toBeCloseTo(1, 1);
    // A walk at full speed goes on by a foot, not into the wall it led to.
    const most = Math.max(...Array.from({ length: 100 }, (_, i) => carried(i * 10, 3000)));
    expect((most / 1000) * 2.3).toBeLessThan(0.3);
    // All of it is gone when the next one is at its end, however short.
    for (const time of [420, 1300, 6000]) expect(carried(time, time)).toBe(0);
    expect(carried(799, 3000)).toBeCloseTo(0, 2);
  });

  it("lets the look go on for a moment at the finger's speed, and come to rest", () => {
    // A finger that turns the look by a radian a second lets go: the look turns by a third of the time's worth of it.
    const bit = COAST / 1000 / 3;
    const at = (ms: number) => coasting(ms / COAST) * bit;
    expect(at(1) * 1000).toBeCloseTo(1, 1);
    expect(at(COAST)).toBeCloseTo(0.1, 9);
    expect(at(COAST) - at(COAST - 10)).toBeLessThan(1e-4);
  });
});
