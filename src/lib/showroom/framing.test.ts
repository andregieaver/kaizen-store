import { describe, expect, it } from "vitest";

import { framesFor, type Framed } from "./framing";
import { ringsOf } from "./frame-rings";
import { FRAMES } from "./hanging";
import { frameFor } from "./options";

const work = (id: string, more: Partial<Framed> = {}): Framed => ({ id, width: 0.6, height: 0.8, ...more });
const mixed: Framed[] = Array.from({ length: 24 }, (_, i) =>
  work(`work-${i}`, { width: 0.3 + 0.07 * (i % 9), height: 0.4 + 0.05 * (i % 7), made: [{ on: "canvas" as const, year: 1880 }, { on: "canvas" as const, year: 1921 }, { on: "canvas" as const }, { on: "paper" as const }][i % 4] }));
const look = (frame: ReturnType<typeof framesFor>[number]) => (frame ? `${frame.make} ${frame.leaf ? "leaf" : ""} ${frame.wood ? "wood" : ""} ${frame.gap ? "gap" : ""}` : "none");

describe("the frame that suits each work (D1080)", () => {
  it("is the same at every visit and on every device", () => {
    expect(framesFor(structuredClone(mixed))).toEqual(framesFor(mixed));
    expect(framesFor([])).toEqual([]);
  });

  it("goes by what the work is made of: a sheet of paper lies behind glass in a narrow frame, an old painting in a wide one without", () => {
    const [sheet, old] = framesFor([work("sheet", { made: { on: "paper" } }), work("old", { made: { on: "canvas", year: 1870 } })]);
    expect(sheet).toMatchObject({ glass: true });
    expect(sheet!.bar).toBeLessThan(0.03);
    expect(old!.glass).toBeUndefined();
    expect(old!.make).toBe("moulded");
    expect(old!.bar).toBeGreaterThan(0.04);
  });

  it("takes a work of which nothing is told, or that nobody gave a size, for a sheet of paper unless it is large", () => {
    const [small, unsized, large] = framesFor([work("a"), work("b", { width: 1.2, height: 1.2, unsized: true }), work("c", { width: 1.4, height: 1.1 })]);
    expect(small?.glass).toBe(true);
    expect(unsized?.glass).toBe(true);
    expect(large?.glass).toBeUndefined();
  });

  it("is the one its product names, before anything else", () => {
    const named = (frame: "none" | "floating" | "gold" | "metal" | "wood") => framesFor([...mixed, work("named", { made: { on: "canvas", frame } })]).at(-1)!;
    expect(named("none")).toBeNull();
    expect(named("floating")).toMatchObject({ make: "floating" });
    expect(named("gold").leaf).toBeDefined();
    expect(named("metal")).toMatchObject({ make: "metal" });
    expect(named("wood")).toMatchObject({ wood: true });
  });

  it("is one for the works of a set, and not the same for two others side by side", () => {
    const set = framesFor([work("i", { made: { on: "paper", set: "tide" } }), work("ii", { made: { on: "paper", set: "tide" } })]);
    expect(set[0]).toEqual(set[1]);
    const looks = framesFor(mixed).map(look);
    // Two next to each other can both be a canvas without a frame.
    expect(looks.filter((one, i) => one !== "none" && JSON.stringify(framesFor(mixed)[i]) === JSON.stringify(framesFor(mixed)[i + 1]))).toEqual([]);
    expect(new Set(looks).size).toBeGreaterThan(2);
  });

  it("is a frame that can be built and drawn: wider than its gap or slip, never deeper than a hand", () => {
    for (const frame of framesFor(mixed)) {
      if (!frame) continue;
      expect(frame.bar).toBeGreaterThan((frame.gap ?? 0) + (frame.slip ?? 0));
      expect(frame.depth).toBeLessThan(0.09);
      expect(frame.sunk).toBeLessThan(frame.depth);
      for (const tone of frame.tone) expect(tone).toBeLessThan(1);
      const rings = ringsOf(frame);
      expect(rings.reduce((sum, { bar }) => sum + bar, 0)).toBeCloseTo(frame.bar, 6);
      expect(rings).toHaveLength(frame.gap || frame.slip ? 2 : 1);
    }
  });
});

describe("the frame a work hangs in", () => {
  const [own] = framesFor([work("old", { made: { on: "canvas", year: 1870 } })]);
  it("is the room's until the work has its own, and a product sold without a frame has none whatever is chosen", () => {
    expect(frameFor({ frames: "oak", workFrames: [] }, 0)).toBe(FRAMES.oak);
    expect(frameFor({ frames: "oak", workFrames: [null, own] }, 0)).toBe(FRAMES.oak);
    expect(frameFor({ frames: "oak", workFrames: [null, own] }, 1)).toBe(own);
    expect(frameFor({ frames: "oak", workFrames: ["canvas"] }, 0).bar).toBe(0);
    expect(frameFor({ frames: "oak", workFrames: [own] }, 0, true).bar).toBe(0);
  });
  it("is drawn as one ring for each of the room's own", () => {
    for (const key of ["black", "oak", "white"] as const) expect(ringsOf(FRAMES[key])).toHaveLength(1);
    expect(ringsOf(FRAMES.canvas)).toEqual([]);
  });
});
