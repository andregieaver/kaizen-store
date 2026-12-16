import { describe, expect, it } from "vitest";

import { styleOver, styleSummary, type StyleRow } from "./style-reading";

const row = (cssBytes: number, pages = 0, motionPages = 0, storeId: string | null = "s"): StyleRow => ({ storeId, slug: null, name: null, cssBytes, pages, motionPages });

describe("style reading", () => {
  it("takes the median and counts the stores over the line", () => {
    const summary = styleSummary([row(1_000), row(12_000), row(25_600)]);
    expect(summary.medianBytes).toBe(12_000);
    expect(summary.over).toBe(1);
    expect(summary.triggers).toEqual(expect.arrayContaining(["median", "store"]));
  });

  it("marks a store only above 20,000 bytes", () => {
    expect(styleOver(row(20_000))).toBe(false);
    expect(styleOver(row(20_001))).toBe(true);
  });

  it("triggers on motion once half or more of the stores' published pages use it again (D1021), Kaizena Flow's own apart", () => {
    const four = styleSummary([row(0, 10, 4)]);
    expect(four.motionShare).toBe(0.4);
    expect(four.triggers).not.toContain("motion");
    expect(styleSummary([row(0, 10, 5)]).triggers).toContain("motion");
    const withOwn = styleSummary([row(0, 10, 4), row(0, 40, 35, null)]);
    expect(withOwn.pages).toBe(10);
    expect(withOwn.motionShare).toBe(0.4);
    expect(withOwn.triggers).not.toContain("motion");
  });

  it("reads no rows as nothing", () => {
    const none = styleSummary([]);
    expect(none.medianBytes).toBe(0);
    expect(none.motionShare).toBeNull();
    expect(none.triggers).toEqual([]);
  });
});
