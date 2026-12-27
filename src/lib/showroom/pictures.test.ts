import { describe, expect, it } from "vitest";

import { BARE, FRAMES } from "./hanging";
import { behindGlass, glassInOrdinary, painted, saysFlat, saysPainted, sharpest } from "./pictures";

const work = (key: string, sizes = [480, 800, 1600]) => ({ key, sizes });

describe("which works are drawn from their largest file (D1080)", () => {
  it("takes those that need more dots than their middle size has, the largest on the screen first", () => {
    const wide = new Map([[work("far"), 400], [work("near"), 1300], [work("nearer"), 2100], [work("just"), 860]]);
    expect(sharpest(wide)).toEqual(["nearer", "near"]);
  });

  it("holds no more than a few at once, however many are close by", () => {
    const wide = new Map(Array.from({ length: 6 }, (_, i) => [work(`w${i}`), 1000 + i] as const));
    expect(sharpest(wide)).toEqual(["w5", "w4", "w3"]);
    expect(sharpest(wide, 1)).toEqual(["w5"]);
  });

  it("asks for nothing more of a work that has no larger file", () => {
    expect(sharpest(new Map([[work("one", [1200]), 3000], [work("two", [480, 800]), 3000]]))).toEqual([]);
  });

  it("leaves the ordinary look as it is: there no work takes any dots", () => {
    expect(sharpest(new Map([[work("a"), 0], [work("b"), 0]]))).toEqual([]);
  });
});

describe("which works get the strokes of a brush (D1080)", () => {
  /** Dots of a picture, each by its place among so many. */
  const dots = (many: number, at: (share: number) => number[]) => Uint8ClampedArray.from(Array.from({ length: many }, (_, i) => [...at(i / many), 255]).flat());

  it("are paintings: many hues beside each other", () => {
    expect(painted(dots(2100, (s) => (s < 0.3 ? [180, 70, 40] : s < 0.6 ? [60, 90, 150] : [200, 190, 120])))).toBe(1);
  });

  it("are no photographs: from black to white in one hue, toned or not", () => {
    expect(painted(dots(2100, (s) => [255 * s, 255 * s, 255 * s]))).toBe(0);
    expect(painted(dots(2100, (s) => [250 * s, 232 * s, 200 * s]))).toBe(0);
  });

  it("are not those whose own words say that no brush made them so, in any store's language", () => {
    for (const words of ["Kyoto, poster", "Print on canvas", "Kunstdruck auf Leinwand", "Lerretstrykk 50 × 70", "Giclée", "Fotokunst", "Color woodblock print, 1834", "Watercolor, 1899", "Akvarell på papir", "Umělecký tisk"]) expect(saysFlat(["Uten tittel", words]), words).toBe(true);
    for (const words of ["Oil on jute canvas, 1888", "Impression, soleil levant", "Fjellheimen en vintermorgen", "Olje på lerret", "Printemps", "50 × 70 cm", "Acryl auf Leinwand"]) expect(saysFlat([words]), words).toBe(false);
  });

  it("are those whose words say oil or the like, though they be black and white", () => {
    for (const words of ["Oil on linen", "Olje på lerret", "Oliemaleri", "Öl auf Leinwand", "Ölgemälde", "Huile sur toile", "Óleo sobre lienzo", "Olio su tela", "Olej na plátně", "Öljy kankaalle", "Acrylic on board", "Akryl på duk", "Acrílico", "Tempera on panel", "Oljemaleri", "Olieverf op doek", "Oliemålning", "Acrylic on plexiglass"]) expect(saysPainted(["Untitled", words]), words).toBe(true);
    for (const words of ["Print of an oil painting", "Soil and boiler", "Linocut", "Olivia", "Öland, vinter", "Oljeplattform i Nordsjøen", "Oil rig at dawn", "Temperature", "Temperament", "Photograph on acrylic glass", "Under Acrylglas"]) expect(saysPainted([words]), words).toBe(false);
  });

  it("hang without a pane as it suits them, where a print has one, and behind glass where the owner says so", () => {
    const [print, oil] = [{ bare: false, oil: false }, { bare: false, oil: true }];
    for (const frame of [FRAMES.black, FRAMES.oak, FRAMES.white]) for (const surface of ["suits", "glass"] as const) expect(behindGlass(surface, frame, print)).toBe(true);
    for (const frame of [FRAMES.black, FRAMES.oak]) expect([behindGlass("suits", frame, oil), behindGlass("glass", frame, oil)]).toEqual([false, true]);
    // On a card within a mount it is a small study, and framed as paper is.
    expect(behindGlass("suits", FRAMES.white, oil)).toBe(true);
    for (const work of [print, oil]) {
      for (const frame of [FRAMES.black, FRAMES.white]) expect(behindGlass("canvas", frame, work)).toBe(false);
      for (const surface of ["suits", "glass"] as const) {
        expect(behindGlass(surface, FRAMES.canvas, work)).toBe(false);
        expect(behindGlass(surface, BARE, { ...work, bare: true })).toBe(false);
      }
    }
  });

  it("all have the ordinary look's one glass, also where nobody chose, but for a room without any and one without frames", () => {
    for (const frame of [FRAMES.black, FRAMES.oak, FRAMES.white]) expect((["suits", "glass", "canvas"] as const).map((surface) => glassInOrdinary(surface, frame))).toEqual([true, true, false]);
    expect(glassInOrdinary("suits", FRAMES.canvas)).toBe(false);
  });

  it("go by what has a hue: a picture all but black gets none", () => {
    expect(painted(dots(700, (s) => (s < 0.5 ? [20, 4, 0] : [0, 6, 24])))).toBe(0);
  });
});
