import { describe, expect, it } from "vitest";

import { DICE_SIDE, dice } from "./glsl/dice";
import { FLOORS } from "./options";
import type { FloorKey } from "./options";
import { kindsOf } from "./photo-kinds";
import { LETTERS_FRAGMENT, PHOTO_FRAGMENT } from "./photo-shaders";
import { wordsInPlace } from "./shader-size-test-support";
import type { Stuff } from "./solid";

const FULL: Stuff[] = ["wall", "floor", "seat", "steel"];
const kinds = (floor: FloorKey, more: Stuff[] = [], garden = false) => kindsOf([...FULL, ...more].map((stuff) => ({ stuff })), { floor, mirrors: floor === "mirror", garden });

describe("the graphics programs of the photoreal look (D1080)", () => {
  it("are made for what a room has, and for no more", () => {
    expect(kindsOf([{ stuff: "wall" }], { floor: "concrete", mirrors: false, garden: false })).toEqual({ LAID: 0 });
    expect(kinds("oak", ["slat", "felt"])).toEqual({ LAID: 1, BENCHES: 1, SLATS: 1 });
    expect(kinds("mirror", ["lacquer", "window", "blind"], true)).toEqual({ LAID: 6, BENCHES: 1, LACQUER: 1, BLINDS: 1, MIRRORS: 1, GARDEN: 1 });
  });

  // Written out in place the longest had 208,000 words before they were counted, and Windows took a minute and a half over each of the three. The numbers only fall.
  it("are short enough for a visitor to wait for", () => {
    const plain = (Object.keys(FLOORS) as FloorKey[]).filter((floor) => floor !== "mirror").map((floor) => kinds(floor, ["lacquer"]));
    const all = [kinds("mirror", ["slat", "blind"], true)];
    const longest = (rooms: Record<string, number>[], more: Record<string, number> = {}, text = PHOTO_FRAGMENT) => Math.max(...rooms.map((room) => wordsInPlace(text, { ...room, ...more })));
    expect(longest(plain)).toBeLessThan(61_000);
    expect(longest(plain, { WORK: 1 })).toBeLessThan(48_000);
    expect(longest(plain, { DULL: 1 })).toBeLessThan(42_000);
    expect(longest(all)).toBeLessThan(76_000);
    expect(longest(all, { WORK: 1 })).toBeLessThan(65_500);
    expect(longest(all, { MANY: 1 }, LETTERS_FRAGMENT)).toBeLessThan(16_500);
    // The pictures at rest have programs of their own, made after the walk's, and none is longer than those.
    const parts: Record<string, number>[] = [{}, { WORK: 1 }];
    for (const rooms of [plain, all]) for (const part of parts) expect(longest(rooms, { ...part, STILL: 1 })).toBeLessThan(longest(rooms, part));
  });
});

describe("the chance numbers", () => {
  const all = dice();
  const at = (x: number, y: number, part = 0) => all[((y % DICE_SIDE) * DICE_SIDE + (x % DICE_SIDE)) * 4 + part];
  it("come each as often as any other, and lie as they are met: a place's own, the next along, the next up and both", () => {
    const often = new Array<number>(256).fill(0);
    for (let i = 0; i < all.length; i += 4) often[all[i]]++;
    expect(new Set(often)).toEqual(new Set([256]));
    for (const [x, y] of [[0, 0], [17, 200], [255, 3], [255, 255]]) expect([1, 2, 3].map((part) => at(x, y, part))).toEqual([at(x + 1, y), at(x, y + 1), at(x + 1, y + 1)]);
  });
  it("are the same on every device, and no place knows of its neighbour", () => {
    expect([0, 1, 2, 3, 4, 5].map((x) => at(x, 0))).toEqual([166, 79, 172, 134, 206, 134]);
    let together = 0;
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) together += (at(x, y) - 127.5) * (at(x + 1, y) + at(x, y + 1) - 255);
    expect(Math.abs(together / (2 * 256 * 256 * 5461))).toBeLessThan(0.02);
  });
});
