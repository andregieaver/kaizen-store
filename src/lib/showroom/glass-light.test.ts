import { describe, expect, it } from "vitest";

import { glassBright, glassNumbers, NEAR_GLASS, seenPast, slatHides, SUNNY, sunShare } from "./glass-light";
import type { GlassNumbers } from "./glass-light";
import { glassOf, glassSheets, PROFILE } from "./glass-pieces";
import type { BlindsAsked } from "./glass-pieces";
import { MIRROR } from "./glsl/mirror";
import { BURNT, BURNT_OUT, WINDOWS } from "./glsl/windows";
import { FRAMES, outerSize, planHanging } from "./hanging";
import { openingOptions } from "./opening";
import { BLIND } from "./options";
import type { Triple } from "./options";
import { GARDEN_FRAGMENT, gardenLit } from "./photo-garden";
import { cameraFor, photoLook, SUN_WAY } from "./photo-look";
import type { Felt } from "./photo-look";
import { FALLS_FRAGMENT, PHOTO_FRAGMENT } from "./photo-shaders";
import { cross, dot, STUFFS } from "./solid";

/** The sun that comes through the photoreal room's windows (D1080): the shader's sum against the glass as it stands there. */

function windows(on: Partial<Record<"garden" | "west" | "east" | "garden2", boolean>>, asked: BlindsAsked = {}) {
  const plan = planHanging(Array.from({ length: on.garden2 ? 12 : 4 }, () => outerSize(0.9, 0.7, FRAMES.black)), { rooms: on.garden2 ? 2 : 1, garden: on.garden, corners: { west: on.west, east: on.east }, second: { garden: on.garden2, corners: {} } });
  return { plan, glasses: glassOf(plan, asked) };
}

/** Whether the sun reaches a place past the bars and the slats: the sum of `windowSun` in `glsl/windows.ts`, with a sun that is one point. */
function reaches({ at, way, bars, row }: GlassNumbers, p: Triple): boolean {
  const between = (v: number, a: number, b: number) => v > a && v < b;
  for (let i = 0; i < SUNNY; i += 1) {
    const [g, w, bar, slats] = [at[i], way[i], bars[i], row[i]];
    if (g[3] <= 0) break;
    const from = [p[0] - g[0], p[2] - g[1]];
    const inside = -(from[0] * w[2] + from[1] * w[3]);
    const straight = SUN_WAY[0] * w[2] + SUN_WAY[2] * w[3];
    if (inside < 0.002) continue;
    const lean = [(SUN_WAY[0] * w[0] + SUN_WAY[2] * w[1]) / straight, SUN_WAY[1] / straight];
    const q = [from[0] * w[0] + from[1] * w[1] + lean[0] * inside, p[1] + lean[1] * inside];
    if (q[0] < 0 || q[0] > g[2] || q[1] < 0 || q[1] > g[3]) continue;
    const deep = [-PROFILE.post * lean[0], PROFILE.cap * lean[0]];
    for (let k = 0; k * bar[0] < g[2] + 0.01; k += 1) {
      const half = k === 0 ? bar[2] : k * bar[0] > g[2] - 0.01 ? bar[3] : bar[1];
      if (half > 0 && between(q[0] - k * bar[0], -half - Math.max(...deep), half - Math.min(...deep))) return false;
    }
    if (!between(q[1], PROFILE.foot + PROFILE.post * lean[1], g[3] - PROFILE.over - PROFILE.foot - PROFILE.cap * lean[1])) return false;
    const s = q[0] - lean[0] * BLIND.inside;
    const hides = slatHides(slats[3], lean[0]);
    for (let k = 0; k < slats[2]; k += 1) if (between(s, slats[0] + k * slats[1] - hides, slats[0] + k * slats[1] + hides)) return false;
    return true;
  }
  return false;
}
/** Whether a ray to the sun goes out through a pane and meets nothing that stands in the glass. */
function past(sheets: ReturnType<typeof glassSheets>["sheets"], from: Triple): boolean {
  let out = false;
  for (const { stuff, o, u, v } of sheets) {
    const n = cross(u, v);
    const down = dot(n, SUN_WAY);
    const far = dot([o[0] - from[0], o[1] - from[1], o[2] - from[2]], n) / down;
    if (!(far > 1e-6)) continue;
    const q = [0, 1, 2].map((i) => from[i] + SUN_WAY[i] * far - o[i]) as Triple;
    const [s, t] = [dot(cross(q, v), n) / dot(n, n), dot(cross(u, q), n) / dot(n, n)];
    if (s < 0 || s > 1 || t < 0 || t > 1) continue;
    if (stuff !== "window") return false;
    out = true;
  }
  return out;
}

describe("the sun through the garden's glass", () => {
  it.each([
    [{ garden: true }, {}, 0.1],
    [{ garden: true, east: true }, {}, 0.1],
    [{ west: true, east: true }, {}, 0.03],
    [{ garden: true, garden2: true }, {}, 0.1],
    [{ garden: true }, { blinds: "vertical", blindTurn: 0.76 }, 0.05],
    [{ garden: true }, { blinds: "vertical", blindTurn: 0.5 }, 0],
    [{ garden: true, garden2: true }, { blinds: "vertical", blindTurn: 0.62 }, 0.005],
  ] as const)("falls where a ray to it finds nothing in its way (%j, %j)", (on, asked, least) => {
    const { plan, glasses } = windows(on, asked as BlindsAsked);
    const numbers = glassNumbers(glasses, SUN_WAY);
    const { sheets } = glassSheets(glasses);
    let [same, sunny, all] = [0, 0, 0];
    for (const room of plan.rooms) {
      // The floor, and the walls to the left and ahead, a hand's width off everything.
      for (let i = 0; i < 2400; i += 1) {
        const [a, b] = [((i * 0.7548776662) % 1) * 0.96 + 0.02, (i * 0.569840291) % 1];
        const [x, z] = [room.cx - room.x / 2, room.cz - room.z / 2];
        const p: Triple = i % 3 === 0 ? [x + 0.01, b * room.h, z + a * room.z] : i % 3 === 1 ? [x + a * room.x, b * room.h, z + 0.01] : [x + a * room.x, 0.001, z + b * room.z];
        const near = glasses.some(({ o, out }) => -((p[0] - o[0]) * out[0] + (p[2] - o[2]) * out[2]) < (asked && "blinds" in asked ? NEAR_GLASS.hung : NEAR_GLASS.bare));
        if (near) continue;
        const [told, true_] = [reaches(numbers, p), past(sheets, p)];
        all += 1;
        if (told) sunny += 1;
        if (told === true_) same += 1;
      }
    }
    // Slats that stand square to the glass let none of it by: the sun comes in at 45 degrees and they are wider than the gaps between them.
    expect(sunny / all).toBeGreaterThanOrEqual(least);
    if (least === 0) expect(sunny).toBe(0);
    // Slats each hang a little their own way, which moves the edge of a stripe by a millimetre or two.
    expect(same / all).toBeGreaterThan("blinds" in asked ? 0.97 : 0.997);
  });

  it("lies on the slats themselves: the sum would lay the half of each that hangs into the room in its own shadow, so on the move, too, a ray tells for them", () => {
    const { glasses } = windows({ garden: true }, { blinds: "vertical", blindTurn: 0.7 });
    const numbers = glassNumbers(glasses, SUN_WAY);
    const { sheets } = glassSheets(glasses);
    let [sunny, lost] = [0, 0];
    for (const { stuff, o, u, v } of sheets) {
      const n = cross(u, v);
      if (stuff !== "blind" || dot(n, SUN_WAY) <= 0) continue;
      for (let i = 0; i < 40; i += 1) {
        const [s, t] = [(i + 0.5) / 40, 0.05 + 0.9 * ((i * 0.569840291) % 1)];
        const p = [0, 1, 2].map((k) => o[k] + s * u[k] + t * v[k] + (0.0008 * n[k]) / Math.hypot(...n)) as Triple;
        if (glasses[0].o[0] - p[0] < BLIND.inside || !past(sheets, p)) continue;
        sunny += 1;
        if (!reaches(numbers, p)) lost += 1;
      }
    }
    expect(sunny).toBeGreaterThan(1000);
    expect(lost / sunny).toBeGreaterThan(0.7);
    expect(WINDOWS).toContain("bool near = inside < (row.z > 0.5 && uRest < 0.5 && !slatted ? ");
    // Both where a slat is looked at itself, and on the sheet of what falls straight, where all that a ray meets is looked up.
    const blind = STUFFS.indexOf("blind");
    expect(PHOTO_FRAGMENT).toMatch(new RegExp(`slatted = \\(THING && OF == ${blind}\\);\\n#endif\\n.* \\* sunHere\\(vPlace, faces, `));
    expect(FALLS_FRAGMENT).toMatch(new RegExp(`slatted = stuff == ${blind};\\n#endif\\n  vec3 sun = sunHere\\(`));
  });

  it("lays its patch on the floor as far in as a sum done by hand has it", () => {
    const { plan, glasses } = windows({ garden: true });
    const [room] = plan.rooms;
    const [glass] = glasses;
    // The sun stands 47.8 degrees high and 44.6 degrees round from the glass: a ray that comes in under the plate over the head, 3.6 - 0.056 - 0.05 * 1.55 m
    // up, is 0.645 m further in for each metre down, and 0.637 m further to the left.
    const top = glass.high - 0.056 - 0.05 * (SUN_WAY[1] / SUN_WAY[0]);
    const reach = (top * SUN_WAY[0]) / SUN_WAY[1];
    expect(SUN_WAY[0] / SUN_WAY[1]).toBeCloseTo(0.645, 2);
    const wall = room.cx + room.x / 2;
    const numbers = glassNumbers(glasses, SUN_WAY);
    // Beside the middle of a pane, where no bar stands in the way.
    const every = glass.panes[0][1];
    const z = (inside: number) => glass.o[2] + 2.5 * every - (inside * SUN_WAY[2]) / SUN_WAY[0];
    expect(reaches(numbers, [wall - reach + 0.01, 0, z(reach - 0.01)])).toBe(true);
    expect(reaches(numbers, [wall - reach - 0.01, 0, z(reach + 0.01)])).toBe(false);
    // The lower rail stands 72 mm into the room and is 44 mm high: it keeps that much of the floor in shade, and what lies behind it for the sun's height.
    const first = 0.072 + (0.044 * SUN_WAY[0]) / SUN_WAY[1];
    expect(reaches(numbers, [wall - first - 0.01, 0, z(first + 0.01)])).toBe(true);
    expect(reaches(numbers, [wall - first + 0.01, 0, z(first - 0.01)])).toBe(false);
  });

  it("tells the camera how much comes past, and how bright the picture is with it", () => {
    const { plan, glasses } = windows({ garden: true });
    const [open] = glasses;
    const shut = glassOf(plan, { blinds: "vertical", blindTurn: 0.97 })[0];
    expect(sunShare(open, SUN_WAY)).toBeGreaterThan(0.85);
    expect(sunShare(shut, SUN_WAY)).toBeLessThan(0.1);
    expect(seenPast(shut, 0)).toBeLessThan(0.1);
    const { x, z } = plan.rooms[0];
    const walls: [number, number, number, number][] = [[-x / 2, x / 2, -z / 2, z / 2]];
    const look = (way: Triple) => ({ eye: [0, 1.5, 0] as Triple, ahead: way, right: cross(way, [0, 1, 0]), up: [0, 1, 0] as Triple, half: [0.75, 0.5] as [number, number] });
    const bright = (way: Triple, glass: typeof glasses) => glassBright(look(way), glass, SUN_WAY, walls);
    expect(bright([1, 0, 0], [open])).toBeGreaterThan(0.25);
    expect(bright([1, 0, 0], [shut])).toBeLessThan(0.12);
    // Looking away from the glass there is the sun on the wall ahead, and that comes past the blinds too, as far as they let it.
    expect(bright([0, 0, -1], [open])).toBeGreaterThan(0.12);
    expect(bright([0, 0, -1], [shut])).toBeLessThan(0.05);
    // Where the sun stands behind the wall, nothing of it is on that wall.
    expect(bright([0, 0, 1], [open])).toBeLessThan(bright([0, 0, -1], [open]));
    expect(bright([-1, 0, 0], [])).toBe(0);
  });
});

describe("the garden behind the glass, in the camera's light", () => {
  // What the tracer says of the light on the works of a room with a window wall, in its `done.json`.
  const felt = { sky: [0.1327, 0.1457, 0.164], sun: [0.3367, 0.3176, 0.2628], spots: [0.0676, 0.0616, 0.0526], strips: [0.1952, 0.1779, 0.1512], halo: [0.0627, 0.0563, 0.0473] } as Felt;
  /** How many times as bright as a well lit wall something outside is that throws back so much green light, white stone in the sun just short of 1. */
  const beside = (mood: "daylight" | "evening" | "spotlight", of: number) => {
    const options = { ...openingOptions({ works: [] }), mood, garden: true };
    const [, green, , over] = gardenLit(mood);
    return (green * of + over) / cameraFor(options, photoLook(options), felt).usual;
  };

  it("is far too bright by day: stone would burn out, and the lawn be as pale as the walls", () => {
    expect(Math.log2(beside("daylight", 0.9))).toBeGreaterThan(2.5);
    expect(beside("daylight", 0.05)).toBeGreaterThan(0.7);
    expect(beside("daylight", 0.05)).toBeLessThan(2);
  });

  it("is burnt out by day, as a camera set for the works has it: stone, lawn and leaves are white, bark in the shade is still seen before them, and nothing changes places", () => {
    // The shader's own sums. In the camera's measure, in which a well lit white wall is about 0.8, and all from 3 on is white to within four of 255.
    const said = (name: string) => BURNT_OUT.match(new RegExp(`${name} = (.*?)(?:, seen|;)`))![1];
    const tools = { pow: Math.pow, sqrt: Math.sqrt, min: Math.min, max: Math.max, mix: (a: number, b: number, t: number) => a + (b - a) * t };
    const sum = (words: string, known: object) => new Function(...Object.keys(tools), ...Object.keys(known), `return ${words};`)(...Object.values(tools), ...Object.values(known)) as number;
    const share = (b: number, leaf: number) => sum(said("seen"), { b, leaf, over: b / BURNT.knee });
    const seen = (light: number, leaf = 0) => (light + BURNT.haze) * share(light + BURNT.haze, leaf);
    for (const leaf of [0, 1]) for (let light = 0.05; light < 60; light *= 1.1) expect(seen(1.1 * light, leaf)).toBeGreaterThan(seen(light, leaf));
    const wall = 0.8;
    const [stone, lawn, bark] = [0.9, 0.2, 0.01].map((of) => seen(wall * beside("daylight", of)));
    expect(stone).toBeGreaterThan(10);
    expect(lawn).toBeGreaterThan(3);
    expect(bark).toBeLessThan(2 * wall);
    expect(bark).toBeGreaterThan(0.1);
    // Leaves are the drawn garden's weakest side: they are white in the sun, and deep in a crown they are still brighter than the walls.
    expect(seen(wall * beside("daylight", 0.1), 1)).toBeGreaterThan(3);
    expect(seen(wall * beside("daylight", 0.01), 1)).toBeGreaterThan(wall);
    // The lens never has less of it than is shown, nor more than it can do with.
    for (let b = 0.05; b < 60; b *= 1.3) {
      const has = sum(said("times"), { b, seen: share(b, 0) }) * seen(b);
      expect(has).toBeGreaterThanOrEqual(seen(b) - 1e-9);
      expect(has).toBeLessThanOrEqual(Math.max(BURNT.most, seen(b)) + 1e-9);
    }
  });

  it("is burnt out wherever it is drawn, behind its own panes and in a mirror, and by day alone", () => {
    // The two lines that ask for it, run here with a word in place of the sum.
    const own = new Function("c", "uLit", "uRaw", "uShows", "leaf", "times", "burntOut", `${/if \(!uRaw && uLit\.w[^\n]+/.exec(GARDEN_FRAGMENT)![0]} return c;`);
    const mirrored = new Function("c", "uGardenLit", "uShows", "times", "burntOut", /vec3 gardenShown\(vec3 c\) \{ float times; (return [^}]+)\}/.exec(MIRROR)![1]);
    for (const [mood, is] of [["daylight", "burnt out"], ["evening", "as it is"], ["spotlight", "as it is"]] as const) {
      const lit = { w: gardenLit(mood)[3] };
      expect(own("as it is", lit, false, 1, 0, 1, () => "burnt out"), mood).toBe(is);
      expect(mirrored("as it is", lit, 1, 1, () => "burnt out"), mood).toBe(is);
    }
  });

  it("keeps the shadows in snow and the colours of an autumn", () => {
    const [summer, autumn, winter] = (["summer", "autumn", "winter"] as const).map((season) => gardenLit("daylight", season)[1]);
    expect(winter).toBeLessThan(autumn);
    expect(autumn).toBeLessThan(summer);
    // By no more than a stop: a garden in the sun stays far brighter than the room.
    expect(winter).toBeGreaterThan(summer / 2);
    expect(gardenLit("evening", "winter")).toEqual(gardenLit("evening"));
  });

  it("is dark in the evening, when the lamps light the room", () => {
    for (const mood of ["evening", "spotlight"] as const) expect(beside(mood, 0.9)).toBeLessThan(0.6);
  });
});
