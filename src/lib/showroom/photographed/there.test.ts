import { readFileSync } from "node:fs";

import type * as THREE from "three";
import { describe, expect, it } from "vitest";

import type { Garden } from "../garden";
import { openingOptions } from "../opening";
import type { OutsideKey } from "../options";
import { gardenLit, photoGarden } from "../photo-garden";
import { asSeen, photoLook } from "../photo-look";
import { PHOTO_FRAGMENT } from "../photo-shaders";
import { kindOf } from "../room-garden";

const read = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");
const there = (kind: OutsideKey) => ({ outside: () => kind });

describe("the light of a room whose garden is another than its owner chose", () => {
  const room = { ...openingOptions({ works: [] }), garden: true, mood: "daylight" as const };

  it("is that of the garden that is there: the drawn one until a photograph has come, and for good if it does not", () => {
    const chosen = { ...room, outside: "lawn" as const }, drawn = photoLook({ ...room, outside: "drawn" });
    expect(photoLook(asSeen(chosen, there("drawn")))).toEqual(drawn);
    expect(photoLook(asSeen(chosen, there("lawn"))).sun[1]).toBeLessThan(0.001 * drawn.sun[1]);
    // And the other way round, while the drawn garden comes back.
    expect(photoLook(asSeen({ ...room, outside: "drawn" }, there("lawn")))).toEqual(photoLook(chosen));
    expect(asSeen(chosen, null)).toBe(chosen);
  });

  it("tells a photograph from the drawn garden by its kind", () => {
    expect(kindOf({} as Garden)).toBe("drawn");
    expect(kindOf({ kind: "court" } as never)).toBe("court");
  });

  it("is asked for nowhere but by way of that", () => {
    const code = read("../photo.ts");
    expect(code.match(/\b(photoLook|cameraFor)\(/g)).toHaveLength(3);
    expect(code).toContain("options = asSeen(options, setup.garden);\n    look = photoLook(options);");
    expect(code).toContain("cameraFor(asSeen(options, setup.garden), look");
  });
});

describe("the panes before a photograph", () => {
  const garden = photoGarden({} as THREE.WebGLRenderer, { made: () => null, lively: () => false, edges: () => 1, fine: true });

  it("are told from those before the drawn garden, which keeps its light and both its reflections", () => {
    for (const mood of ["daylight", "evening", "spotlight"] as const) {
      garden.light(mood, "summer", "drawn");
      expect(garden.lit.value.toArray()).toEqual(gardenLit(mood));
      expect(garden.lit.value.w).toBeGreaterThanOrEqual(0);
      for (const kind of ["lawn", "court"] as const) {
        garden.light(mood, "summer", kind);
        expect(garden.lit.value.w).toBeLessThan(0);
        expect(garden.lit.value.w).toBeGreaterThan(-1e-5);
      }
    }
    expect(PHOTO_FRAGMENT).toContain("outer = uRest > 0.5 && fract(shift.x + uFrame * (window_ ? 0.5 : 0.6180339887)) > 0.5;");
    expect(PHOTO_FRAGMENT).toMatch(/if \(window_ && uGardenLit\.w < 0\.0\) \{\n\s*outer = false;\n\s*if \(uSunLit\.g > 0\.0\) s\.f0 = 0\.02;/);
  });
});

describe("the pictures of a photographed garden", () => {
  it("are shown anew to whoever stands still once the finer one is there", () => {
    expect(read("garden.ts")).toMatch(/shows\(fine\);\n[^\n]*\n\s*setup\.onPicture\?\.\(\);/);
    expect(read("../photo.ts")).toMatch(/dirty: \(\) => \{\n\s*stale = true;\n\s*layeredFrom\.elements\.fill\(0\);/);
  });

  // A graphics card tells how much of a picture a dot takes from the dots beside it, and cannot where those went another way or are gone.
  it("are never asked how much of them a dot takes after a dot was left out, or inside a branch", () => {
    for (const file of ["seam.ts", "terrace.ts", "eaves.ts", "garden.ts"]) {
      for (const [, body] of read(file).matchAll(/void main\(\) \{\n([\s\S]*?)\n\}`/g)) {
        const [first] = body.split("discard;");
        expect(body.slice(first.length), file).not.toMatch(/[^a-zA-Z]texture\(/);
        // Whatever stands further in than the program's own lines is in a branch or a loop.
        expect(body.split("\n").filter((line) => /^ {4,}.*[^a-zA-Z]texture\(/.test(line)), file).toEqual([]);
      }
    }
  });
});
