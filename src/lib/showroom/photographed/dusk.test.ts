import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { PLACES } from "./places";

const bright = ([r, g, b]: readonly number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

describe("a photographed garden after sunset", () => {
  it("grows darker from evening to spotlight, sky and ground alike", () => {
    for (const { hours } of Object.values(PLACES)) for (const part of ["sky", "room", "high", "low"] as const) expect(bright(hours.spotlight[part])).toBeLessThan(bright(hours.evening[part]));
  });

  it("has its sky palest and least blue along the trees", () => {
    for (const { hours } of Object.values(PLACES)) for (const { high, low } of Object.values(hours)) {
      expect(bright(low)).toBeGreaterThan(bright(high));
      expect(low[2] / low[0]).toBeLessThan(high[2] / high[0]);
    }
  });

  // The pane tells sky from all else by the picture's last number: whatever the house has built out there covers it.
  it("takes nothing the house has built for sky", () => {
    for (const [file, many] of [["terrace.ts", 2], ["eaves.ts", 2]] as const) {
      const code = readFileSync(new URL(file, import.meta.url), "utf8"), solid = code.match(/outColor = vec4\(.*, [01]\.0\);/g) ?? [];
      expect(solid.filter((line) => line.endsWith(", 0.0);"))).toHaveLength(many);
    }
  });
});
