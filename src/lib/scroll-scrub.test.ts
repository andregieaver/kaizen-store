import { describe, expect, it } from "vitest";

import { playShare, reach, scrollForShare, scrubMarks, shareAt, type Pass } from "./scroll-scrub";

// A part 200 high, 1,000 down a page in a screen 600 high that scrolls 3,000.
const PASS: Pass = { top: 1000, height: 200, screen: 600, max: 3000 };

describe("the scroll scrubber (D985)", () => {
  it("scrolls to where the part is at a share of its pass, as a view() timeline counts it", () => {
    // 0: its top at the foot of the screen; 1: its bottom at the top; a half: its middle in the middle.
    expect(scrollForShare(0, PASS)).toBe(400);
    expect(scrollForShare(1, PASS)).toBe(1200);
    expect(scrollForShare(0.5, PASS)).toBe(800);
    for (const share of [0, 0.25, 0.5, 0.9, 1]) expect(shareAt(scrollForShare(share, PASS), PASS)).toBeCloseTo(share);
  });

  it("keeps to what the scroller can reach, and says what of the pass that is", () => {
    const first: Pass = { top: 100, height: 300, screen: 600, max: 2000 };
    expect(scrollForShare(0, first)).toBe(0);
    expect(reach(first).from).toBeCloseTo(500 / 900);
    expect(reach(first).to).toBe(1);
    const last: Pass = { top: 2400, height: 200, screen: 600, max: 2000 };
    expect(scrollForShare(1, last)).toBe(2000);
    expect(reach(last).to).toBeLessThan(1);
    expect(scrollForShare(2, PASS)).toBe(1200);
    expect(scrollForShare(-1, PASS)).toBe(400);
  });

  it("marks a scroll path's waypoints, and the way out only when it goes out", () => {
    expect(scrubMarks(undefined, 200, 600)).toEqual([]);
    expect(scrubMarks({ scroll: { effect: "parallax" } }, 200, 600)).toEqual([]);
    expect(scrubMarks({ scroll: { effect: "path" } }, 200, 600)).toEqual([
      { key: "from", waypoint: "enters", share: 0 },
      { key: "to", waypoint: "centre", share: 0.5 },
    ]);
    const out = scrubMarks({ scroll: { effect: "path", path: { from: "inside", to: "centre", out: { opacity: 0 } } } }, 200, 600);
    expect(out.map((mark) => mark.key)).toEqual(["from", "to", "outFrom", "outTo"]);
    expect(out[0].share).toBeCloseTo(200 / 800);
    expect(out[2].share).toBeCloseTo(600 / 800);
    expect(out[3].share).toBe(1);
  });

  it("plays there and back, eased, ending where it began", () => {
    expect(playShare(0, 4000)).toBe(0);
    expect(playShare(2000, 4000)).toBe(1);
    expect(playShare(4000, 4000)).toBe(0);
    expect(playShare(1000, 4000)).toBeCloseTo(0.5);
    expect(playShare(9000, 4000)).toBe(0);
    expect(playShare(500, 4000)).toBeLessThan(0.25);
  });
});
