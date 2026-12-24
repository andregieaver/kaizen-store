import { describe, expect, it } from "vitest";

import { CURVE, DAZZLES } from "./glsl/film";
import { openingOptions } from "./opening";
import { glowOf, photoLook, veilOf } from "./photo-look";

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

/** What a lens lays round what is bright, along one line of dots: the passes of `HALF_FRAGMENT` and `WIDER_FRAGMENT`, one after the other as `scatter` in `photo.ts` has them. */
function scattered(light: number[], shares: number[]): number[] {
  const at = (from: number[], i: number) => from[Math.min(from.length - 1, Math.max(0, i))];
  const between = (from: number[], x: number) => at(from, Math.floor(x)) * (1 - (x % 1)) + at(from, Math.floor(x) + 1) * (x % 1);
  const three = (read: (k: number) => number) => 0.25 * read(-1) + 0.5 * read(0) + 0.25 * read(1);
  const wider = (from: number[], many: number) => Array.from({ length: many }, (_, i) => three((k) => between(from, Math.max(0, ((i + 0.5) * from.length) / many - 0.5 + k))));
  const halved = (from: number[]) => Array.from({ length: from.length / 2 }, (_, i) => three((k) => (at(from, 2 * i + k) + at(from, 2 * i + 1 + k)) / 2));
  const levels = [halved(light)];
  while (levels.length < shares.length) levels.push(halved(levels[levels.length - 1]));
  const sum = levels.reduceRight<number[]>((small, level, k) => {
    const spread = small.length ? wider(small, level.length) : level.map(() => 0);
    return level.map((v, i) => v * shares[k] + spread[i]);
  }, []);
  return light.map((_, i) => between(sum, Math.max(0, (i + 0.5) / 2 - 0.5)));
}

describe("the glow of a lens", () => {
  const { glow, beyond, close } = photoLook({ ...openingOptions({ works: [] }), mood: "daylight" });
  const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
  /** How many times its share of the glow something has that comes out so many times as bright as a white wall: the shader's own words. */
  const dazzling = new Function("b", "uBeyond", "smoothstep", "min", "max", `return ${DAZZLES.match(/return x \* (\(.*\));/)![1]};`);
  const more = (b: number): number => dazzling(b, beyond, (a: number, z: number, x: number) => { const t = clamp((x - a) / (z - a), 0, 1); return t * t * (3 - 2 * t); }, Math.min, Math.max);

  it("is many times stronger from the sky than from a lit wall or a floor in the sun, and from a lamp no stronger than from the sky", () => {
    expect(more(1)).toBe(1);
    expect(more(3)).toBeLessThan(1.7);
    expect(more(12)).toBeGreaterThan(5);
    expect(400 * (more(400) - 1)).toBeLessThan(25 * beyond + 1);
    // After sunset the sky is darker than the walls, and each lamp has a glare of its own.
    for (const mood of ["evening", "spotlight"] as const) expect(photoLook({ ...openingOptions({ works: [] }), mood }).beyond).toBe(0);
  });

  it.each([800, 1600])("eats into a bar before the sky and lays a veil over the ceiling beside it, that thins out within a metre (a picture %s dots high)", (height) => {
    const [sky, many, one] = [7, 2048, height / 800];
    const lit = (dark: (i: number) => boolean) => scattered(Array.from({ length: many }, (_, i) => (dark(i - many / 2) ? 0 : sky * more(sky))), glowOf(height, 7, close)).map((v) => glow * v);
    // Black paint by daylight comes out at some 35 of 255. A bar twelve dots wide, seen against a bright cloud, is of a middle grey, and lighter towards its edges.
    const bar = lit((i) => Math.abs(i) < 6 * one).map(screen);
    expect(bar[many / 2]).toBeGreaterThan(80);
    expect(bar[many / 2]).toBeLessThan(150);
    expect(bar[many / 2 + 4 * one]).toBeGreaterThan(bar[many / 2] + 8);
    // A ceiling at 174 of 255, from the opening's rim on: a hand's breadth is some twenty dots from the middle of the room, a metre some two hundred.
    const beside = lit((i) => i >= 0);
    const veil = [35, 100, 200].map((far) => screen(0.42 + beside[many / 2 + far * one]) - screen(0.42));
    expect(veil[0]).toBeGreaterThan(3);
    expect(veil[0]).toBeLessThan(8);
    expect(veil[1]).toBeLessThan(1);
    expect(screen(beside[many / 2 + 200 * one])).toBeLessThan(1);
  });

  it.each([600, 1200, 2160])("before a window lays a veil that thins out over all of the picture, and no ring round each post (a picture %s dots high)", (height) => {
    const [sky, many, one] = [7, 4096, height / 600];
    const shares = veilOf(height, 8);
    expect(shares.reduce((sum, share) => sum + share, 0)).toBeLessThan(1);
    const lit = (dark: (i: number) => boolean) => scattered(Array.from({ length: many }, (_, i) => (dark(i - many / 2) ? 0 : sky * more(sky))), shares).map((v) => glow * v);
    // A post eleven dots wide is lifted from black to a dark grey, all over alike.
    const post = lit((i) => Math.abs(i) < 5.5 * one || Math.abs(i) > 400 * one).map(screen);
    expect(post[many / 2]).toBeGreaterThan(60);
    expect(post[many / 2]).toBeLessThan(135);
    expect(post[many / 2 + Math.round(4 * one)] - post[many / 2]).toBeLessThan(12);
    // And the wall beside the glass has less and less of it, but some of it two metres off.
    const wall = lit((i) => i >= 0);
    const veil = [10, 40, 80, 160].map((far) => wall[many / 2 + Math.round(far * one)]);
    veil.slice(1).forEach((v, k) => expect(v).toBeLessThan(0.9 * veil[k]));
    expect(veil[2]).toBeGreaterThan(0.004);
  });
});
