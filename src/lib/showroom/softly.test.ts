import { afterEach, describe, expect, it, vi } from "vitest";

import { softly } from "./softly";

afterEach(() => vi.restoreAllMocks());

/** After how many milliseconds it is all there, where each picture takes so long; and its shares on the way. */
function comes(time: number, picture: number) {
  let now = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  const share = softly(time), seen = [share()];
  while (seen.at(-1)! < 1 && seen.length < 1000) {
    now += picture;
    seen.push(share());
  }
  return { took: now - 1000, seen };
}

describe("what comes in softly", () => {
  it("takes its time where pictures are quick, and only ever grows", () => {
    const { took, seen } = comes(500, 10);
    expect(took).toBeGreaterThanOrEqual(500);
    expect(took).toBeLessThanOrEqual(520);
    expect(seen[0]).toBe(0);
    expect(seen.every((share, i) => i === 0 || share >= seen[i - 1])).toBe(true);
  });

  it("is not over with one slow picture", () => {
    expect(comes(500, 300).seen[1]).toBeLessThan(0.1);
  });

  it.each([100, 300, 900])("is there within twice its time and one picture, where each takes %i ms", (picture) => {
    expect(comes(500, picture).took).toBeLessThanOrEqual(1000 + picture);
  });
});
