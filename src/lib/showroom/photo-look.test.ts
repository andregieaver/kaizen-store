import { describe, expect, it } from "vitest";

import { openingOptions } from "./opening";
import { FRAME_LOOKS, LAMP_NAMES, LAMPS, whiteMetal } from "./options";
import type { MoodKey, RoomOptions, Triple } from "./options";
import { barsOf, cameraFor, glowOf, labelTone, LIGHTS, madeOf, onSheet, photoLook, railsOf, thrownMore, tracedColours } from "./photo-look";
import type { Felt } from "./photo-look";
import { PHOTO_FRAGMENT } from "./photo-shaders";

/** The photoreal look's camera (D1080): what the owner's dimmers and hues do to a picture, and what they must leave alone. */

const MOOD_NAMES: readonly MoodKey[] = ["daylight", "evening", "spotlight"];
const room = (change: Partial<RoomOptions>): RoomOptions => ({ ...openingOptions({ works: [] }), ...change });
const camera = (change: Partial<RoomOptions>, felt: Felt = {}, own = 0) => {
  const options = room(change);
  return cameraFor(options, photoLook(options), felt, own);
};
const all = (level: number) => Object.fromEntries(LAMP_NAMES.map((key) => [key, level])) as Partial<RoomOptions>;
const tilt = ([r, g, b]: Triple) => [r / g, b / g];

describe("the photoreal look's camera", () => {
  it("has a garden photographed at noon lit by that sun: out at once, and twice as strong, in a room with glass on it by day alone", () => {
    const court = (change: Partial<RoomOptions>) => photoLook(room({ mood: "daylight", garden: true, outside: "court", ...change }));
    const [there, drawn] = [court({}), court({ outside: "drawn" })];
    expect([there.clear, drawn.clear, court({ outside: "lawn" }).clear, court({ mood: "evening" }).clear, court({ garden: false }).clear]).toEqual([true, false, false, false, false]);
    there.sun.forEach((c, i) => expect(c / drawn.sun[i]).toBeCloseTo(2, 6));
    expect(there.lights.sky).toEqual(drawn.lights.sky);
    expect(court({ garden: false }).sun).toEqual(drawn.sun);
  });

  it("does not make up for a colour the owner gives the lamps: the daylight beside them stays white", () => {
    const [red, blue] = tilt(camera({ mood: "daylight" }).white);
    const [pinkRed, pinkBlue] = tilt(camera({ mood: "daylight", spotsColour: "#ff2080", stripsColour: "#ff2080" }).white);
    expect(Math.abs(pinkRed / red - 1)).toBeLessThan(0.15);
    expect(Math.abs(pinkBlue / blue - 1)).toBeLessThan(0.15);
  });

  it("has a light to take for white in a room of any paint, pitch black too", () => {
    for (const wallColour of ["#000000", "#010101", "#ff0000", "#ffffff"]) for (const part of camera({ mood: "daylight", wallColour }).white) expect(part).toBeGreaterThan(0.01);
  });

  it.each(MOOD_NAMES)("shows a dimmed room darker, but by less than its light went down (%s)", (mood) => {
    const first = camera({ mood });
    for (const level of [0.5, 0.3, 0]) {
      const dimmed = camera({ mood, ...all(level) });
      expect(dimmed.usual).toBeLessThan(first.usual);
      expect(dimmed.open).toBeGreaterThan(first.open);
      expect(dimmed.usual * 2 ** dimmed.open).toBeLessThan(first.usual * 2 ** first.open);
    }
  });

  it("shows the works in as good a light in every mood", () => {
    const shown = MOOD_NAMES.map((mood) => camera({ mood })).map(({ usual, open }) => usual * 2 ** open);
    for (const one of shown) expect(one).toBeGreaterThan(0.95);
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
    expect(evening[0]).toBeGreaterThan(1.02);
    expect(evening[0]).toBeLessThan(1.08);
    expect(evening[2]).toBeGreaterThan(0.88);
    expect(evening[2]).toBeLessThan(0.96);
    for (const c of day) expect(Math.abs(c - 1)).toBeLessThan(0.02);
    camera({ mood: "evening", spotsColour: "#ff2080" }).cast.forEach((c, i) => expect(c).toBeCloseTo(evening[i], 6));
  });

  it("shows lamplight as warm after sunset, in one showroom more than in the next and in none as blue, and the strips' light as of the same white", () => {
    for (const mood of ["evening", "spotlight"] as const) {
      const { lens, lights } = photoLook(room({ mood }));
      /** How much more red than blue there is in a white card under a spot. In photographs of galleries by lamplight it is from 1 to 2.4 times. */
      const warmth = [-1, -0.5, 0, 0.5, 1].map((own) => (lens[0] / lens[2] / camera({ mood }, {}, own).white[0]) * camera({ mood }, {}, own).white[2]);
      expect(warmth[0]).toBeGreaterThan(1);
      expect(warmth[4]).toBeLessThan(1.8);
      warmth.slice(1).forEach((one, i) => expect(one).toBeGreaterThan(1.05 * warmth[i]));
      expect(lights.strips[2] / lights.strips[0]).toBeCloseTo(lights.spots[2] / lights.spots[0], 6);
    }
    // By day it is next to nothing: the wall beside the works stays white.
    const [cold, warm] = [-1, 1].map((own) => tilt(camera({ mood: "daylight" }, {}, own).white));
    expect(cold[0] / warm[0]).toBeLessThan(1.04);
    expect(warm[1] / cold[1]).toBeLessThan(1.08);
  });

  it("opens as far and shows its shadows as deep whatever it takes for white", () => {
    for (const mood of MOOD_NAMES) {
      const [{ white, cast, ...one }, { white: other, cast: turned, ...two }] = [camera({ mood }, {}, -1), camera({ mood }, {}, 1)];
      expect(one).toEqual(two);
      expect(white).not.toEqual(other);
      expect(cast).not.toEqual(turned);
    }
  });

  it("lets the eye open further only where it is dark away from the works: between ink walls by lamplight, not between white ones, and never by day", () => {
    const ink: Felt = { sky: [0.032, 0.039, 0.052], sun: [0.005, 0.005, 0.004], spots: [0.0064, 0.0061, 0.0056], strips: [0.017, 0.017, 0.017], halo: [0.0006, 0.0006, 0.0005] };
    for (const mood of ["evening", "spotlight"] as const) {
      expect(camera({ mood, walls: "ink", ceiling: "ink" }, ink).dim).toBeGreaterThan(0.9);
      expect(camera({ mood }).dim).toBe(0);
      // With the spots off no work is lit more than the walls are, and the whole camera has opened for that already.
      expect(camera({ mood, walls: "ink", ceiling: "ink", spots: 0 }, ink).dim).toBe(0);
    }
    expect(camera({ mood: "daylight", walls: "ink", ceiling: "ink" }, ink).dim).toBe(0);
  });

  // What the tracer found where the works hang, by day: under chalk walls over marble, over oak boards and oak laid in herringbone, and between clay and green walls over oak.
  const marble: Felt = { sky: [0.128, 0.137, 0.152], sun: [0.29, 0.27, 0.224], spots: [0.288, 0.259, 0.213], strips: [0.611, 0.546, 0.444] };
  const tinted: [string, Felt][] = [
    ["oak boards", { sky: [0.097, 0.088, 0.091], sun: [0.175, 0.11, 0.06], spots: [0.175, 0.126, 0.088], strips: [0.402, 0.306, 0.225] }],
    ["oak in herringbone", { sky: [0.099, 0.088, 0.09], sun: [0.207, 0.12, 0.06], spots: [0.239, 0.172, 0.122], strips: [0.336, 0.252, 0.186] }],
    ["clay walls", { sky: [0.071, 0.062, 0.068], sun: [0.106, 0.053, 0.026], spots: [0.082, 0.037, 0.021], strips: [0.229, 0.143, 0.109] }],
    ["green walls", { sky: [0.057, 0.059, 0.066], sun: [0.069, 0.046, 0.023], spots: [0.032, 0.025, 0.016], strips: [0.14, 0.124, 0.1] }],
  ];
  const options = room({ mood: "daylight" });
  const look = photoLook(options);
  const over = (light: Triple, white: Triple) => light.map((c, i) => c / white[i]) as Triple;

  it.each(tinted)("shows what the sky alone lights, as the black bars in the roof, no bluer than in a white room (%s)", (_, felt) => {
    const [red, blue] = tilt(over(look.seenSky, cameraFor(options, look, felt).white));
    const [plainRed, plainBlue] = tilt(over(look.seenSky, cameraFor(options, look, marble).white));
    expect(red / plainRed).toBeGreaterThan(0.96);
    expect(blue / plainBlue).toBeLessThan(1.03);
  });

  it.each(tinted)("leaves a white wall a little of the room's warmth by day, and never turns it yellow (%s)", (_, felt) => {
    /** A chalk wall at the height of the works, between the spots' pools. */
    const wall = (there: Felt) => {
      const sheets = LIGHTS.map((name) => onSheet(name, look.lights[name], there[name]).map((c, i) => c * (there[name]?.[i] ?? 0)));
      return tilt(over([0, 1, 2].map((i) => sheets.reduce((sum, light) => sum + light[i], 0)) as Triple, cameraFor(options, look, there).white));
    };
    const [[red, blue], [plainRed, plainBlue]] = [wall(felt), wall(marble)];
    expect(red).toBeLessThan(1.1);
    expect(blue).toBeGreaterThan(0.93);
    // Beside a white room, whose ledge gives its walls a breath of warmth that no green or clay wall leaves in it.
    expect(red / plainRed).toBeGreaterThan(0.94);
    expect(blue / plainBlue).toBeLessThan(1.075);
  });

  it.each(tinted)("has floor and walls throw about all of the sun once it is out, and no more than at all times while it is veiled (%s)", (_, felt) => {
    const [there, always] = [felt.sun ?? ([0.1, 0.1, 0.1] as Triple), onSheet("sun", look.lights.sun, felt.sun)];
    expect(thrownMore(look.lights.sun, 0.06, felt.sun)).toEqual([0, 0, 0]);
    // One number on the sheet, the green of it, stands for all three.
    const more = thrownMore(look.lights.sun, 1, felt.sun).map((c, i) => (c * there[1]) / (always[i] * there[i]));
    for (const one of more) expect(one).toBeCloseTo(4, 5);
    const [red, , blue] = thrownMore(look.lights.sun, 0.7, felt.sun);
    expect(red).toBeGreaterThan(blue);
  });

  it.each(tinted)("takes back hue, not light, and only the daylight's (%s)", (_, felt) => {
    const bright = (light: Triple, there: Triple) => 0.2126 * light[0] * there[0] + 0.7152 * light[1] * there[1] + 0.0722 * light[2] * there[2];
    for (const name of LIGHTS) {
      const light = look.lights[name];
      const there: Triple = felt[name] ?? [0.1, 0.1, 0.1];
      const kept = onSheet(name, light, felt[name]);
      if (name === "sky" || name === "sun") expect(Math.abs(bright(kept, there) / bright(light, there) - 1)).toBeLessThan(0.03);
      else expect(kept).toEqual(light);
    }
  });

  it.each(tinted)("lights the works by day with lamps that are warmer than the daylight on the wall beside them (%s)", (_, felt) => {
    const [sky, sun] = (["sky", "sun"] as const).map((name) => onSheet(name, look.lights[name], felt[name]).map((c, i) => c * felt[name]![i]));
    const [[red, blue], [dayRed, dayBlue]] = [tilt(look.lens), tilt(sky.map((c, i) => c + sun[i]) as Triple)];
    expect(red).toBeGreaterThan(1.1 * dayRed);
    expect(blue).toBeLessThan(0.9 * dayBlue);
  });

  it.each(MOOD_NAMES)("has nothing lit behind the frames until the owner turns it up (%s)", (mood) => {
    const lit = (halo: number) => photoLook(room({ mood, halo })).lights.halo[1];
    expect(lit(LAMPS.halo.level)).toBe(0);
    expect(lit(LAMPS.halo.level / 2)).toBe(0);
    expect(lit(1)).toBeGreaterThan(0);
    // By day a lamp starts out at half of what it had: against that the lights behind the frames, all the way up, are an eighth.
    expect(lit(1)).toBeLessThan(0.13 * photoLook(room({ mood })).lens[1]);
  });

  it("lays most of its glow close round what is bright, in a picture of any size, and next to none over what is black", () => {
    for (const height of [400, 800, 1600, 2400]) {
      const { glow, close } = photoLook(room({ mood: "daylight" }));
      const shares = glowOf(height, 7, close);
      expect(shares.reduce((sum, one) => sum + one, 0)).toBeCloseTo(1, 9);
      // Wider than a fiftieth of the picture's height: what a black rail across a white ceiling would be veiled by.
      const wide = shares.reduce((sum, one, k) => sum + (2 ** (k + 1) >= height / 50 ? one : 0), 0);
      expect(wide * glow).toBeLessThan(0.006);
      shares.slice(1).forEach((one, k) => expect(one).toBeLessThan(shares[k]));
    }
  });

  it("lets the strips glow with their own dimmer and hue, and not at all without the owner's glow", () => {
    const lines = (change: Partial<RoomOptions>) => photoLook(room({ mood: "evening", strips: 1, ...change })).lines;
    expect(lines({ strips: 0 })).toEqual([0, 0, 0]);
    expect(lines({ glow: false })).toEqual([0, 0, 0]);
    expect(lines({ stripsColour: "#ff2080" })[1]).toBeLessThan(0.1 * lines({ stripsColour: "#ff2080" })[0]);
  });

  it.each(MOOD_NAMES)("starts out with a lit ceiling by day, one lit at its edge in the evening and a dark one under spotlights, and lets the owner turn the strips off, down and up from there (%s)", (mood) => {
    const lit = (strips: number) => photoLook(room({ mood, strips })).lights.strips[1];
    const { level } = LAMPS.strips;
    expect(lit(0)).toBe(0);
    if (mood === "daylight") expect(lit(level)).toBeGreaterThan(0.75 * lit(1));
    else expect(lit(1)).toBeGreaterThan((mood === "evening" ? 2.5 : 10) * lit(level));
    // Beside a lamp's light on a work: enough that what no lamp points at is not black, and the walls are still the lamps'.
    const beside = lit(level) / photoLook(room({ mood })).lens[1];
    if (mood === "evening") expect([beside > 0.05, beside < 0.15]).toEqual([true, true]);
    for (let at = 0.05; at < 1; at += 0.05) expect(lit(at + 0.05)).toBeGreaterThan(lit(at));
  });

  it("stands the camera lower by day for a lit ledge, by as much less as the owner turns the strips down", () => {
    const bright = (mood: MoodKey, strips: number) => photoLook(room({ mood, strips })).bright;
    const { level } = LAMPS.strips;
    expect(bright("daylight", level)).toBeCloseTo(1, 2);
    expect(bright("daylight", 1)).toBe(bright("daylight", level));
    expect(bright("daylight", 0)).toBeGreaterThan(1.1);
    expect(bright("daylight", level / 2)).toBeGreaterThan(bright("daylight", level));
    expect(bright("evening", 1)).toBe(bright("evening", 0));
  });

  it("lights the ledge in the white of the day by day, and in the owner's own colour as soon as they choose one", () => {
    const strips = (change: Partial<RoomOptions>) => photoLook(room(change)).lights.strips;
    const [day, evening] = [strips({ mood: "daylight" }), strips({ mood: "evening" })];
    expect(day[2]).toBeGreaterThan(day[0]);
    expect(evening[2]).toBeLessThan(0.7 * evening[0]);
    const [dayPink, eveningPink] = [strips({ mood: "daylight", stripsColour: "#ff2080" }), strips({ mood: "evening", stripsColour: "#ff2080" })];
    dayPink.forEach((part, i) => expect(part / dayPink[0]).toBeCloseTo(eveningPink[i] / eveningPink[0], 6));
  });

  it.each(MOOD_NAMES)("keeps the foot of black lacquer dark until the owner turns the strips up, and gives it all their light then (%s)", (mood) => {
    const look = (strips: number, passage: RoomOptions["passage"] = "black") => photoLook(room({ mood, strips, passage }));
    const { level } = LAMPS.strips;
    for (const none of [look(level).passage, look(level).strip[1], look(level).lines]) expect(none).toEqual([0, 0, 0]);
    expect(look(level).lights.strips[1]).toBeGreaterThan(0);
    for (let at = level; at < 1; at += 0.05) expect(look(at + 0.05).passage[1]).toBeGreaterThan(look(at).passage[1]);
    look(1).passage.forEach((part, i) => expect(part).toBeCloseTo(look(1).lights.strips[i], 9));
    // Over slats they are out of sight, and on from the start: by day a breath of them. They go by the same dimmer, off at nothing, and are on another sheet than the ledges'.
    expect([look(level, "slats").beside, look(level).beside]).toEqual(["halo", "strips"]);
    for (let at = 0; at < 1; at += 0.05) expect(look(at + 0.05, "slats").passage[1]).toBeGreaterThan(look(at, "slats").passage[1]);
    expect(look(0, "slats").passage).toEqual([0, 0, 0]);
    // No strip lies in a painted passage: what is in it is lit by those on the ledges as the rooms are.
    for (const at of [level, 1]) expect(look(at, "painted").passage).toEqual(look(at, "painted").lights.strips);
  });

  it("lets a dimmer be felt evenly, and leaves a lamp that is off without light", () => {
    const at = (spots: number) => photoLook(room({ mood: "evening", spots })).lens[1];
    expect(at(0)).toBe(0);
    expect(at(LAMPS.spots.level / 2) * 4).toBeCloseTo(at(LAMPS.spots.level), 6);
  });
});

describe("a label's card", () => {
  it("is as grey in a mirror as on its own wall, and told to the tracer as a white one either way: no room needs new light for it", () => {
    const [ink, clay, chalk] = ["#2f2d2b", "#b47d64", "#eeeae3"].map((wallColour) => {
      const made = madeOf(room({ wallColour }));
      expect(tracedColours(room({ wallColour })).card).toEqual(tracedColours(room({})).card);
      return labelTone(made).map((v, i) => v / made.card.tone[i]);
    });
    chalk.forEach((share) => expect(share).toBeCloseTo(1, 9));
    ink.forEach((share, i) => {
      expect(share).toBeCloseTo([0.66, 0.64, 0.61][i], 9);
      expect(clay[i]).toBeGreaterThan(share + 0.01);
      expect(clay[i]).toBeLessThan(0.99);
    });
    // Its lettering is laid over that card, and is as light where a mirror finds it as where it is looked at.
    const [itself, mirrored] = [/s\.tone \*= ([\d.]+) \* mix\(vec3\(1\.0\), print/, /o\.tone \*= ([\d.]+) \* textureLod\(uCard/].map((line) => line.exec(PHOTO_FRAGMENT)![1]);
    expect(mirrored).toBe(itself);
    // White card is white, but no paper gives back all the light that falls on it.
    madeOf(room({})).card.tone.forEach((v) => expect(Number(itself) * v).toBeLessThan(0.98));
  });
});

describe("the rails, the lamps and the bars in the roof", () => {
  const dark: Partial<RoomOptions>[] = [{ wallColour: "#2f4a3c" }, { wallColour: "#b47d64" }, { wallColour: "#ffc0c0" }, { ceilingColour: "#2f2d2b" }, { ceilingColour: "#b47d64" }, { ceiling: "mirror" }];

  it("are white in a pale room whatever its frames, and black where walls or ceiling are dark, have a colour of their own or are a mirror", () => {
    for (const frames of Object.keys(FRAME_LOOKS) as RoomOptions["frames"][]) for (const wallColour of ["#eeeae3", "#ffffff", "#d9d7d2"]) expect(whiteMetal(room({ frames, wallColour }))).toBe(true);
    for (const change of dark) expect(whiteMetal(room(change))).toBe(false);
  });

  it("are told to the tracer as black ones either way, so that no room needs new light for them", () => {
    const { metal } = tracedColours(room({}));
    expect(Math.max(...metal!)).toBeLessThan(0.02);
    for (const change of dark) expect(tracedColours(room(change)).metal).toEqual(metal);
  });

  it("are as light as white lacquer is, and lighter than paper nowhere", () => {
    const { tone } = madeOf(room({})).metal;
    const seen = ([r, g, b]: readonly number[], more = 1) => [r, g, b].map((v, i) => v * tone[i] * more);
    const rails = railsOf(true);
    for (const parts of [seen(rails), seen(rails, rails[3]), seen(barsOf(true, true)), seen(barsOf(false, true))]) {
      expect(Math.min(...parts)).toBeGreaterThan(0.7);
      expect(Math.max(...parts)).toBeLessThan(0.86);
    }
    for (const parts of [seen(railsOf(false)), seen(barsOf(true, false)), seen(barsOf(false, false))]) expect(Math.max(...parts)).toBeLessThan(0.06);
  });
});
