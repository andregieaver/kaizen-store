import { readFileSync } from "node:fs";

import type * as THREE from "three";
import { describe, expect, it } from "vitest";

import type { Garden } from "../garden";
import { PROFILE } from "../glass-pieces";
import { SASH } from "../glsl/windows";
import { openingOptions } from "../opening";
import type { OutsideKey } from "../options";
import { gardenLit, photoGarden } from "../photo-garden";
import { asSeen, cameraFor, photoLook } from "../photo-look";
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

  it("is white under a white sky, and not the clear one's blue it was traced in", () => {
    const [clear, white] = [photoLook({ ...room, outside: "court" }), photoLook({ ...room, outside: "lawn" })].map(({ lights }) => lights.sky);
    // What a white thing lying under the tracer's own sky gives back (`services/light/sky.hdr`).
    const lit = [0.885, 1, 1.22].map((c, i) => (c * white[i]) / clear[i]);
    expect(lit[2] / lit[0]).toBeGreaterThan(1.05);
    expect(lit[2] / lit[0]).toBeLessThan(1.15);
    expect(0.2126 * white[0] + 0.7152 * white[1] + 0.0722 * white[2]).toBeCloseTo(0.2126 * clear[0] + 0.7152 * clear[1] + 0.0722 * clear[2], 1);
  });

  it("is taken for white by the camera too, which would else take the blue's mending back and leave the walls cold", () => {
    const white = (outside: OutsideKey) => {
      const options = { ...room, outside };
      return cameraFor(options, photoLook(options), {}).white;
    };
    const [clear, overcast] = [white("court"), white("lawn")];
    // Neither is taken for more than a breath warmer or colder than the other.
    overcast.forEach((c, i) => expect(Math.abs(c / clear[i] - 1)).toBeLessThan(0.05));
    expect(overcast[2] / overcast[0]).toBeGreaterThan(0.98);
    for (const mood of ["evening", "spotlight"] as const) expect(photoLook({ ...room, mood, outside: "lawn" }).overcast).toBe(false);
    for (const outside of ["drawn", "court"] as const) expect(photoLook({ ...room, outside }).overcast).toBe(false);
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
  const takenAt = { value: { x: 3.65, y: 1.5, z: 0.2, w: 1 } };
  const garden = photoGarden({} as THREE.WebGLRenderer, { at: takenAt as never, made: () => null, lively: () => false, edges: () => 1, fine: true });

  it("are told from those before the drawn garden, which keeps its light and both its reflections", () => {
    for (const mood of ["daylight", "evening", "spotlight"] as const) {
      garden.light(mood, "summer", "drawn");
      expect(garden.lit.value.toArray()).toEqual(gardenLit(mood));
      expect(garden.lit.value.w).toBeGreaterThanOrEqual(0);
      for (const kind of ["lawn", "court"] as const) {
        garden.light(mood, "summer", kind);
        expect(garden.lit.value.w).toBeLessThan(0);
        expect(garden.lit.value.w).toBeGreaterThan(-2e-5);
      }
    }
    expect(PHOTO_FRAGMENT).toContain("outer = uRest * fract(shift.x + uFrame * 0.6180339887) > 0.5;");
    expect(PHOTO_FRAGMENT).toMatch(/if \(window_ && uGardenLit\.w < 0\.0\) \{\n\s*outer = false;\n\s*if \(uSunLit\.g > 0\.0\) s\.f0 = 0\.03;/);
  });

  it("are mirrored as they are seen from where a look goes out, beside the middle of the first room's window too, and the drawn one from the one place its picture was taken at", () => {
    const { uGardenBy, uGardenAt } = garden.mirrored;
    garden.light("daylight", "summer", "court");
    garden.glaze([], { rooms: [{ index: 0, cx: 0, cz: 0, x: 6.5, z: 8.8, h: 3.6 }], windows: [{ room: 0 }], corners: [] } as never);
    const [aside, high, along] = uGardenBy.value.toArray();
    expect([aside, along]).toEqual([0, 5.4]);
    expect(high).toBeGreaterThan(10);
    garden.light("daylight", "summer", "drawn");
    expect(Math.min(...uGardenBy.value.toArray())).toBeGreaterThan(100);
    expect(uGardenAt.value).toBe(takenAt.value);
    expect(PHOTO_FRAGMENT).toContain("vec3 by = p - uGardenAt.xyz, to = by * step(abs(by), uGardenBy) + d * (d.y < -0.0005 ? min(p.y / -d.y, 45.0) : 45.0);");
  });

  it("has a pane that opens, and a gasket round each, before a photograph alone: drawn on the glass, so that the room is the one its light was traced for", () => {
    // The sash lies between the glass and the post's own face, and is seen past the rubber and the posts.
    expect(SASH.deep * SASH.wide).toBeLessThan(PROFILE.post);
    expect(SASH.wide).toBeGreaterThan(5 * SASH.gasket);
    expect(PHOTO_FRAGMENT).toMatch(/if \(window_ && uGardenLit\.w < 0\.0\) \{\n(?:\s*\/\/[^\n]*\n)+\s*vec2 bar = sashAt\(/);
    expect(PHOTO_FRAGMENT.split("sashAt(")).toHaveLength(3);
    // Its metal is as light as the posts beside it: by day many times what it is by lamplight.
    const garden = photoGarden({} as THREE.WebGLRenderer, { at: takenAt as never, made: () => null, lively: () => false, edges: () => 1, fine: true }), light = (mood: "daylight" | "evening") => (garden.light(mood, "summer", "court"), -garden.lit.value.w);
    expect(light("daylight") / light("evening")).toBeGreaterThan(8);
  });
});

describe("the pictures of a photographed garden", () => {
  it("lie on a concrete floor without an edge where that is a little smoother", () => {
    expect(PHOTO_FRAGMENT).toContain("even = even || below && uGardenLit.w < -1e-5;");
  });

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

describe("the court", () => {
  it("has nothing behind its limes that a step aside would uncover: all of it was made up", () => {
    const [, across, rows, near, nearEnds, nearest] = new Int32Array(new Uint8Array(readFileSync("public/showroom/photographed/court/shape.bin")).buffer, 0, 16);
    expect([across * rows > 0, near, nearEnds, nearest]).toEqual([true, 0, 0, 0]);
  });
});
