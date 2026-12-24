import type * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";

import { pictureClock, quickestOf, smoothness } from "./room-timed";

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

describe("how smooth a walk is told to be", () => {
  /** What is read of pictures drawn at these moments; `hidden`: at these ones the page was hidden, or seen again. */
  function read(drawn: number[], hidden: number[] = []) {
    const page = new EventTarget();
    const clock = pictureClock(page as unknown as Document);
    const turns = [...drawn.map((at) => ({ at, draws: true })), ...hidden.map((at) => ({ at, draws: false }))].sort((a, b) => a.at - b.at);
    const gaps = turns.flatMap(({ at, draws }) => (draws ? clock.next(at) : (page.dispatchEvent(new Event("visibilitychange")), [])));
    clock.dispose();
    return smoothness(gaps.filter((gap) => gap > 0));
  }

  it("counts a picture that took a second and longer, and not the quick ones between them alone", () => {
    const { frames, average, slowest } = read([0, 16, 32, 1232, 1248, 1264, 2464].map((at) => at + 5));
    expect(frames).toBe(6);
    expect(average).toBeCloseTo(6 / 2.464, 5);
    expect(slowest).toBe(1200);
  });

  it("leaves out the time the page was hidden, and nothing else", () => {
    expect(read([100, 120, 140, 60_160, 60_180], [150, 60_150])).toEqual({ frames: 3, average: 50, usual: 20, slow: 20, slowest: 20 });
  });

  it("has nothing to tell of a walk without a picture", () => {
    expect(smoothness([])).toEqual({ frames: 0, average: 0, usual: 0, slow: 0, slowest: 0 });
  });
});
