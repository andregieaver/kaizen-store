import { describe, expect, it } from "vitest";

import { openingOptions } from "./opening";
import { LAMP_NAMES, LAMPS } from "./options";
import type { MoodKey, RoomOptions, Triple } from "./options";
import { cameraFor, photoLook } from "./photo-look";

/** The photoreal look's camera (D1080): what the owner's dimmers and hues do to a picture, and what they must leave alone. */

const MOOD_NAMES: readonly MoodKey[] = ["daylight", "evening", "spotlight"];
const room = (change: Partial<RoomOptions>): RoomOptions => ({ ...openingOptions({ works: [] }), ...change });
const camera = (change: Partial<RoomOptions>) => {
  const options = room(change);
  return cameraFor(options, photoLook(options), {});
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
    expect(green.open - pale.open).toBeGreaterThan(0.3);
    expect(dark.open - pale.open).toBeGreaterThan(1.2);
    expect(dark.open - pale.open).toBeLessThanOrEqual(1.8);
    for (const one of [green, dark]) {
      const works = one.open + Math.log2(one.works) - pale.open - Math.log2(pale.works);
      expect(works).toBeGreaterThan(0);
      expect(works).toBeLessThan(0.4);
    }
  });

  it("lets a dimmer be felt evenly, and leaves a lamp that is off without light", () => {
    const at = (spots: number) => photoLook(room({ mood: "evening", spots })).lens[1];
    expect(at(0)).toBe(0);
    expect(at(LAMPS.spots.level / 2) * 4).toBeCloseTo(at(LAMPS.spots.level), 6);
  });
});
