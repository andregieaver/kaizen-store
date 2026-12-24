import type * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";

import { quickestOf } from "./room-timed";

/** How often a device is asked whose pictures take so long one after the other, and what is believed of it in the end. */
function timed(pictures: number[], most?: number) {
  let now = 0;
  let asked = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  const renderer = { getContext: () => ({ readPixels: () => undefined }) } as unknown as THREE.WebGLRenderer;
  return { took: quickestOf(renderer, () => void (now += pictures[asked++] ?? 0), undefined, most), asked };
}
afterEach(() => vi.restoreAllMocks());

describe("how long a device takes over a picture", () => {
  it("does not count the first, and asks a quick one no more than once besides", () => {
    expect(timed([2000, 9])).toEqual({ took: 9, asked: 2 });
  });

  it("is told by one long picture where nothing says that there is a graphics card, and asked again where something does", () => {
    // A Mac on which one picture took half a second, and all others a twentieth of one.
    const pictures = [2010, 521, 48, 52];
    expect(timed(pictures)).toEqual({ took: 521, asked: 2 });
    expect(timed(pictures, 1000)).toEqual({ took: 48, asked: 4 });
    expect(timed([900, 600, 600, 600], 1000)).toEqual({ took: 600, asked: 3 });
  });
});
