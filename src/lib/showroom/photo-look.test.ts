import { describe, expect, it } from "vitest";

import { openingOptions } from "./opening";
import { LAMP_NAMES, LAMPS } from "./options";
import type { MoodKey, RoomOptions, Triple } from "./options";
import { cameraFor, photoLook } from "./photo-look";
import type { Felt } from "./photo-look";

/** The photoreal look's camera (D1080): what the owner's dimmers and hues do to a picture, and what they must leave alone. */

const MOOD_NAMES: readonly MoodKey[] = ["daylight", "evening", "spotlight"];
const room = (change: Partial<RoomOptions>): RoomOptions => ({ ...openingOptions({ works: [] }), ...change });
const camera = (change: Partial<RoomOptions>, felt: Felt = {}) => {
  const options = room(change);
  return cameraFor(options, photoLook(options), felt);
};
const all = (level: number) => Object.fromEntries(LAMP_NAMES.map((key) => [key, level])) as Partial<RoomOptions>;
const tilt = ([r, g, b]: Triple) => [r / g, b / g];

describe("the photoreal look's camera", () => {
  it("does not make up for a colour the owner gives the lamps: the daylight beside them stays white", () => {
    const [red, blue] = tilt(camera({ mood: "daylight" }).white);
    const [pinkRed, pinkBlue] = tilt(camera({ mood: "daylight", spotsColour: "#ff2080", stripsColour: "#ff2080" }).white);
    expect(Math.abs(pinkRed / red - 1)).toBeLessThan(0.15);
    expect(Math.abs(pinkBlue / blue - 1)).toBeLessThan(0.15);
  });

  it.each(MOOD_NAMES)("shows a dimmed room darker, but by less than its light went down (%s)", (mood) => {
    const [first, dimmed] = [camera({ mood }), camera({ mood, ...all(0.3) })];
    expect(dimmed.usual).toBeLessThan(first.usual);
    expect(dimmed.open).toBeGreaterThan(first.open);
    expect(dimmed.usual * 2 ** dimmed.open).toBeLessThan(first.usual * 2 ** first.open);
  });

  it("shows the works in as good a light in every mood", () => {
    const shown = MOOD_NAMES.map((mood) => camera({ mood })).map(({ usual, open }) => usual * 2 ** open);
    for (const one of shown) expect(one).toBeGreaterThan(1);
    expect(Math.max(...shown) / Math.min(...shown)).toBeLessThan(1.4);
  });

  it.each(MOOD_NAMES)("opens further among dark walls, and holds back the light on what hangs there (%s)", (mood) => {
    const dark = camera({ mood, wallColour: "#2f2d2b", ceilingColour: "#2f2d2b", floorColour: "#383735" });
    const [pale, green] = [camera({ mood }), camera({ mood, wallColour: "#1e4b38" })];
    expect(pale.works).toBeGreaterThan(0.98);
    // By day by less: there is a bright sky in the roof, and sun on the floor.
    const day = mood === "daylight";
    expect(green.open - pale.open).toBeGreaterThan(day ? 0.2 : 0.4);
    expect(dark.open - pale.open).toBeGreaterThan(day ? 0.9 : 1.6);
    expect(dark.open - pale.open).toBeLessThanOrEqual(2.3);
    expect(dark.deep).toBeLessThan(0.95);
    expect(pale.deep).toBeGreaterThanOrEqual(0.99);
    for (const one of [green, dark]) {
      // What counts as very bright, and is held back in a dull mirror, is so by how it comes out.
      expect(one.usual * 2 ** one.open).toBeCloseTo(pale.usual * 2 ** pale.open, 6);
      const works = one.open + Math.log2(one.works) - pale.open - Math.log2(pale.works);
      expect(works).toBeGreaterThan(0);
      expect(works).toBeLessThan(0.4);
    }
  });

  it("leaves the works their own colours: a breath of the lamps' warmth in the evening, none by day, and nothing of an owner's hue", () => {
    const [evening, day] = [camera({ mood: "evening" }).cast, camera({ mood: "daylight" }).cast];
    expect(evening[0]).toBeGreaterThan(1.01);
    expect(evening[0]).toBeLessThan(1.08);
    expect(evening[2]).toBeGreaterThan(0.88);
    expect(evening[2]).toBeLessThan(0.98);
    for (const c of day) expect(Math.abs(c - 1)).toBeLessThan(0.02);
    camera({ mood: "evening", spotsColour: "#ff2080" }).cast.forEach((c, i) => expect(c).toBeCloseTo(evening[i], 6));
  });

  it("shows a white card in the spots' light as nearly white after sunset, and the strips' light as colder than theirs", () => {
    for (const mood of ["evening", "spotlight"] as const) {
      const { lens, lights } = photoLook(room({ mood }));
      const { white } = camera({ mood });
      const shown = lens.map((c, i) => c / white[i]);
      for (const c of shown) expect(Math.abs(c / shown[1] - 1)).toBeLessThan(0.1);
      expect(shown[0]).toBeGreaterThan(shown[2]);
      expect(lights.strips[2] / lights.strips[0]).toBeGreaterThan((1.2 * lights.spots[2]) / lights.spots[0]);
    }
  });

  it("closes a little where the sun comes in by whole windows, and only by day", () => {
    // What the tracer found in a room with a roof alone, and in one with a glass wall on the garden as well.
    const roof: Felt = { sky: [0.089, 0.097, 0.111], sun: [0.147, 0.135, 0.111], spots: [0.152, 0.136, 0.113] };
    const glass: Felt = { sky: [0.133, 0.146, 0.164], sun: [0.337, 0.318, 0.263], spots: [0.068, 0.062, 0.053] };
    const white = (mood: MoodKey, felt: Felt) => camera({ mood }, felt).open + Math.log2(camera({ mood }, felt).usual);
    expect(white("daylight", roof) - white("daylight", glass)).toBeGreaterThan(0.2);
    expect(white("daylight", roof) - white("daylight", glass)).toBeLessThan(0.5);
    expect(white("evening", roof) - white("evening", glass)).toBeCloseTo(0, 5);
  });

  it("lets a dimmer be felt evenly, and leaves a lamp that is off without light", () => {
    const at = (spots: number) => photoLook(room({ mood: "evening", spots })).lens[1];
    expect(at(0)).toBe(0);
    expect(at(LAMPS.spots.level / 2) * 4).toBeCloseTo(at(LAMPS.spots.level), 6);
  });
});
