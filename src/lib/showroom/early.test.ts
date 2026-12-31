import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { roomChoices } from "../showroom";
import type { ShowroomLook } from "../showroom-choices";
import { filesOf } from "./early";
import { openingOptions } from "./opening";

const device = (hand: boolean, side = 390, memory = 4) => {
  vi.stubGlobal("window", { devicePixelRatio: 3 });
  vi.stubGlobal("navigator", { deviceMemory: memory });
  vi.stubGlobal("matchMedia", () => ({ matches: hand }));
  Object.assign(globalThis, { innerWidth: side, innerHeight: 844 });
};
afterEach(() => void vi.unstubAllGlobals());
const files = (look: ShowroomLook) => filesOf(openingOptions({ works: [1, 2], options: roomChoices({ photo: true, ...look }, 2) }), "https://light.example/1", 16384);
const source = (file: string) => readFileSync(join(process.cwd(), "src/lib/showroom", file), "utf8");

describe("what is fetched while a visitor is at the door of a photoreal room", () => {
  it("is there, every file of it, and each is named once", () => {
    for (const hand of [true, false]) {
      device(hand, 390, 8);
      for (const look of [{ garden: true }, { garden: true, outside: "lawn" }, { floor: "oak", bench: "oak" }, { mood: "evening", bench: "leather" }] satisfies ShowroomLook[]) {
        const all = files(look), own = all.filter((file) => file.startsWith("/"));
        expect(new Set(all).size).toBe(all.length);
        expect(own.filter((file) => !existsSync(join(process.cwd(), "public", file)))).toEqual([]);
      }
    }
  });

  it("is what this room needs and no more: no sun's patch without a sun, no clouds at night, no garden without glass, and a garden's photograph once, as fine as the device has it", () => {
    device(true);
    const court = files({ garden: true });
    expect(court.filter((file) => /colour|large/.test(file))).toEqual(["/showroom/photographed/court/colour.webp"]);
    expect(court).toContain("/showroom/photographed/court/small/behind.webp");
    expect(court).toContain("/showroom/photographed/court/ground.webp");
    // The strip along the horizon is for a phone with memory to spare; a computer's photograph is as fine as it.
    const strip = "/showroom/photographed/court/horizon.webp";
    expect(court).not.toContain(strip);
    device(true, 390, 8);
    expect(files({ garden: true })).toContain(strip);
    device(false, 1440, 8);
    expect(files({ garden: true })).not.toContain(strip);
    device(true);
    expect(files({ mood: "evening" }).join()).not.toMatch(/sky-disc|photographed|bench|sun/);
    expect(files({ mood: "evening" }).join()).toContain("clouds");
    expect(files({ mood: "spotlight" }).join()).not.toMatch(/clouds|sky-disc/);
    expect(files({ garden: true, outside: "drawn" }).join()).not.toContain("photographed");
    device(false, 1440);
    expect(files({ garden: true }).filter((file) => /colour|large/.test(file))).toEqual(["/showroom/photographed/court/large.webp"]);
  });

  // Whoever has the look or a garden read one more file is told here that the door does not know of it.
  it("leaves out nothing that the look and the photographed gardens ask for", () => {
    device(true);
    const known = [...files({ garden: true, bench: "leather" }), ...files({ garden: true, outside: "lawn", floor: "oak", bench: "oak" })].map((file) => file.split("/").at(-1));
    const read = [...source("photographed/terrace.ts").matchAll(/from\("([^"]+)"\)/g), ...source("photographed/garden.ts").matchAll(/picture\("([^"]+)"/g), ...source("photo.ts").matchAll(/(?:setup\.materials\}|material\(")([\w-]+\.\w+)/g)].map(([, file]) => file);
    expect(read.length).toBeGreaterThan(9);
    expect(read.filter((file) => !known.includes(file))).toEqual([]);
  });
});
