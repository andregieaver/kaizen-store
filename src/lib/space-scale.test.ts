import { describe, expect, it } from "vitest";

import { GRID_GAP_MAX } from "./part-styles";
import { SPACE_STEPS, sharedSpace, stepOf, withStep } from "./space-scale";

/** The spacing scale (D984): XS to XXL as shortcuts to numbers of pixels. */
describe("the spacing scale", () => {
  it("grows step by step, and its largest is the most a row's gap may be", () => {
    const px = SPACE_STEPS.map((step) => step.px);
    expect(px).toEqual([...px].sort((a, b) => a - b));
    expect(new Set(px).size).toBe(px.length);
    expect(px.at(-1)).toBe(GRID_GAP_MAX);
  });

  it("names a number that is a step, none for 0, and null for a number typed by hand", () => {
    expect(stepOf(24)).toBe("m");
    expect(stepOf(0)).toBe(0);
    expect(stepOf(undefined)).toBe(0);
    expect(stepOf(25)).toBeNull();
  });

  it("lays a step on all four sides inside, and only above and below outside", () => {
    expect(withStep(undefined, "padding", 16)).toEqual({ padding: { top: 16, right: 16, bottom: 16, left: 16 } });
    const nudged = { margin: { top: 4, right: -10, bottom: -4, left: 10 } };
    expect(withStep(nudged, "margin", 40)).toEqual({ margin: { top: 40, right: -10, bottom: 40, left: 10 } });
    expect(withStep({ padding: { top: 8, right: 8, bottom: 8, left: 8 } }, "padding", 0)).toEqual({});
  });

  it("reads the one value the sides share, or none when they differ", () => {
    expect(sharedSpace({ padding: { top: 24, right: 24, bottom: 24, left: 24 } }, "padding")).toBe(24);
    expect(sharedSpace({ padding: { top: 24, right: 8, bottom: 24, left: 24 } }, "padding")).toBeNull();
    expect(sharedSpace({ margin: { top: 40, right: -10, bottom: 40, left: 10 } }, "margin")).toBe(40);
    expect(sharedSpace(undefined, "margin")).toBe(0);
  });
});
