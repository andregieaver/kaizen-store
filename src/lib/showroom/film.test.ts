import { describe, expect, it } from "vitest";

import { CURVE } from "./glsl/film";
import { openingOptions } from "./opening";
import { photoLook } from "./photo-look";

/**
 * The camera of the photoreal look (D1080). Its curve is worked out in the shader, for every dot: its own words are run here for greys, where a
 * colour's three are one number.
 */
function camera(deep: number) {
  const words = CURVE.slice(CURVE.indexOf("const float LIT"), CURVE.indexOf("// The middle one of a colour's three"))
    .replace(/\/\/[^\n]*/g, "")
    .replaceAll("dot(v, vec3(1.0 / 3.0))", "v")
    .replace(/vec3 (\w+)\(vec3 (\w+)(?:, float (\w+))?\) \{/g, (_, name: string, a: string, b?: string) => `function ${name}(${b ? `${a}, ${b}` : a}) {`)
    .replace(/const float /g, "const ")
    .replace(/^( *)vec3 (\w+) = /gm, "$1let $2 = ")
    .replaceAll("vec3(", "(");
  const make = new Function("uDeep", "max", "pow", "mix", "step", "clamp", `${words}\nreturn { on: (v) => curve(deepened(v, uDeep)), back: (y) => deepened(uncurve(y), 1 / uDeep) };`);
  return make(deep, Math.max, Math.pow, (a: number, b: number, t: number) => a + (b - a) * t, (edge: number, x: number) => (x < edge ? 0 : 1), (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))) as { on(v: number): number; back(y: number): number };
}
/** A step of a screen's 255. */
const screen = (y: number) => 255 * (y <= 0.0031308 ? 12.92 * y : 1.055 * y ** (1 / 2.4) - 0.055);

describe("the camera's curve", () => {
  it.each([0.7, 1, 1.3])("can be gone back along, so that a work keeps its own colours (shadows deepened by %s)", (deep) => {
    const { on, back } = camera(deep);
    for (const v of [0.004, 0.02, 0.1, 0.3, 0.5, 0.8, 1, 1.5, 2.5]) expect(back(on(v)) / v).toBeCloseTo(1, 4);
  });

  it("gets ever brighter with the light, however bright it is", () => {
    const { on } = camera(1.3);
    let last = -1;
    for (let v = 0; v < 40; v += 0.05) {
      expect(on(v)).toBeGreaterThan(last);
      last = on(v);
    }
    expect(last).toBeLessThan(1);
  });

  it("shows a white wall by day as white, what is painted black beside it as black, and a floor in the sun as brighter than both, with a bench's shadow plain on it", () => {
    const { bright, deep } = photoLook({ ...openingOptions({ works: [] }), mood: "daylight" });
    const { on } = camera(deep);
    const wall = screen(on(bright));
    expect(wall).toBeGreaterThan(228);
    expect(wall).toBeLessThan(243);
    // Black paint gives back two hundredths of the light, and its sheen as much again.
    expect(screen(on(0.04 * bright))).toBeLessThan(36);
    // As traced for a room with an oak floor: twice and more of a lit wall's light comes from its boards in the sun, and three quarters of it from those in the shade.
    const sun = screen(on(2.2 * bright));
    expect(sun).toBeGreaterThan(wall + 5);
    expect(sun).toBeLessThan(254);
    expect(sun - screen(on(0.75 * bright))).toBeGreaterThan(18);
    // A joint between them, half as bright, is still seen in the sun.
    expect(sun - screen(on(1.1 * bright))).toBeGreaterThan(5);
  });
});
