import { describe, expect, it } from "vitest";
import { FOOT } from "./glsl/foot";
import { OVER } from "./photo-shaders";
import { JOINT } from "./solid";

/** The shader's own words for how much of a dot the joint fills, as a sum that can be done here. */
const jointShare = (() => {
  const body = /float jointShare\(float y, float high\) \{([^}]*)\}/.exec(FOOT)?.[1];
  if (!body) throw new Error("the shader has no jointShare");
  const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x));
  const made = new Function("clamp", "min", "max", "JOINT_HIGH", "y", "high", body);
  return (y: number, high: number) => made(clamp, Math.min, Math.max, JOINT.high, y, high) as number;
})();

describe("the dark joint at the foot of a wall, on a walk", () => {
  it("weighs the same wherever the dots happen to lie, so that it does not break up into dashes", () => {
    for (const wide of [0.004, 0.0139, 0.02, 0.05])
      for (const moved of [0, 0.23, 0.5, 0.81]) {
        const dots = Array.from({ length: 81 }, (_, i) => jointShare((i - 40 + moved) * wide, wide));
        expect(dots.reduce((sum, share) => sum + share * wide, 0)).toBeCloseTo(JOINT.high, 9);
        // And no single dot tells more of it than there is room for.
        expect(Math.max(...dots)).toBeLessThanOrEqual(Math.min(1, JOINT.high / wide) + 1e-9);
      }
  });

  it("is all of a dot close by, and nothing of one that lies beside it", () => {
    expect(jointShare(JOINT.high / 2, 0.002)).toBe(1);
    expect(jointShare(JOINT.high + 0.002, 0.002)).toBe(0);
    expect(jointShare(-0.002, 0.002)).toBe(0);
  });
});

describe("two pieces that meet without sharing their corners", () => {
  it("reach further over each other than a card can misplace them", () => {
    // The coarsest grid a card may count corners on has sixteen steps to a dot: each edge is off by half a step at most, both ways, and there are two of them.
    const off = 2 * Math.hypot(1 / 32, 1 / 32);
    // Of two walls in a corner one at least is seen at 45 degrees or more, and the hair with it.
    expect(OVER * Math.SQRT1_2).toBeGreaterThan(off);
  });
});
