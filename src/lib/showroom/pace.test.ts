import { describe, expect, it } from "vitest";

import { FADED, lingers, paced, paceFrom, restraint, tooWeak } from "./pace";
import type { Pace } from "./pace";

/** A walk on a device that takes `cost(share)` milliseconds over a picture and shows one every sixtieth of a second, or every second one. */
function walk(pace: Pace, pictures: number, cost: (share: number, i: number) => number): { pace: Pace; shares: number[] } {
  const shares: number[] = [];
  let now = pace;
  for (let i = 0; i < pictures; i += 1) {
    now = paced(now, Math.max(1, Math.ceil(cost(now.share, i) / 16.67 - 0.02)) * 16.67);
    shares.push(now.share);
  }
  return { pace: now, shares };
}

describe("how sharp a walk is drawn", () => {
  it("stays as it is while there is time", () => {
    expect(walk(paceFrom(1), 600, () => 9).pace.share).toBe(1);
  });

  it("gives up dots until a picture is done in time, by steps too small to see, and stays there", () => {
    const { pace, shares } = walk(paceFrom(1), 400, (share) => 30 * share * share);
    expect(30 * pace.share ** 2).toBeLessThan(17);
    expect(pace.share).toBeGreaterThan(0.6);
    shares.reduce((before, share) => {
      expect(share / before).toBeGreaterThan(0.92);
      expect(share / before).toBeLessThan(1.04);
      return share;
    }, 1);
    expect(new Set(shares.slice(250)).size).toBeLessThanOrEqual(3);
  });

  it("gets its sharpness back when what was heavy is out of sight", () => {
    const { pace, shares } = walk(paceFrom(1), 3000, (share, i) => (i < 200 ? 30 : 8) * share * share);
    expect(Math.min(...shares)).toBeLessThan(0.8);
    expect(pace.share).toBeGreaterThan(0.85);
  });

  it("keeps its sharpness where the clock is held by something else: a phone that saves power shows thirty a second whatever it is given", () => {
    const { pace, shares } = walk(paceFrom(1), 600, () => 33);
    expect(Math.min(...shares)).toBeGreaterThan(0.6);
    expect(new Set(shares.slice(60))).toEqual(new Set([1]));
    expect(pace.share).toBe(1);
  });

  it("never goes below what is still a picture, nor by a pause", () => {
    const { pace } = walk(paceFrom(0.1), 900, (share) => 400 * share);
    expect([pace.share, pace.thrift, walk(paceFrom(0.1), 900, (share) => 30 * share).pace.thrift]).toEqual([0.42, true, false]);
    expect(paced(paceFrom(0.9), 5000).share).toBe(0.9);
    expect(paced(paceFrom(0.9), 0).share).toBe(0.9);
  });

  it("is no walk at all where a picture takes a second, and one wherever the fewest dots are enough for ten a second", () => {
    // A browser that draws without a graphics card, timed at half the dots each way.
    expect(tooWeak(1500, 0.5)).toBe(true);
    // An old phone: thirty milliseconds at half the dots, and one timed with all of them.
    expect(tooWeak(30, 0.5)).toBe(false);
    expect(tooWeak(400, 1)).toBe(false);
    expect(tooWeak(700, 1)).toBe(true);
  });

  it("leaves the processors to the look's programs where they draw the garden as well, and a graphics card's garden alone", () => {
    expect([8, 25].map(restraint)).toEqual([0, 0]);
    // More than half of the time is the compiler's, whatever a picture takes.
    for (const took of [30, 60, 100, 125, 200]) expect(took / restraint(took), `${took} ms`).toBeLessThanOrEqual(0.4);
  });
});

describe("the change to the picture at rest", () => {
  /** How much of the walk's picture is on show from one picture to the next, on a card that makes so many a second. */
  const shown = (hz: number) => Array.from({ length: 3 * hz }, (_, count) => lingers(count, (1000 / hz) * count));

  it.each([60, 90, 120, 240])("takes as long on a screen of %i pictures a second as on any other, and none of its steps can be seen", (hz) => {
    const all = shown(hz);
    expect(all.findIndex((much) => much === 0) / hz).toBeCloseTo(0.8, 1);
    all.slice(1).forEach((much, i) => {
      expect(all[i] - much).toBeGreaterThanOrEqual(0);
      expect(all[i] - much).toBeLessThan(3 / hz);
    });
  });

  it("waits on a slow card until the still picture is worth showing", () => {
    expect(lingers(5, 5000)).toBe(1);
    expect(lingers(FADED - 1, 5000)).toBeGreaterThan(0);
    expect(lingers(FADED, 5000)).toBe(0);
  });
});
