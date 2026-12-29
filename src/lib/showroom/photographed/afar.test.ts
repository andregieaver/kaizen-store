import { describe, expect, it } from "vitest";

import { AFAR, ROUND_AT, SEEN_AT, sidesFor } from "./afar";
import { GLASS, TOP } from "./outdoors";
import { DULL, PANE } from "./pane";
import { type GardenView, outOfGarden } from "./views";

const view = (more: Partial<GardenView> = {}): GardenView => ({ room: 0, west: false, round: false, x: 3.25, z: 4.39, sx: 1, sz: 1, up: 0, turn: 0, deep: 8.78, ...more });

describe("the photographed garden while the photoreal look is on its way", () => {
  // It came in as a dusk, four times too dark: what the picture is held back by for dull mirrors stayed in it.
  it("takes back just what its picture was held back by for dull mirrors", () => {
    expect(PANE).toContain(`c *= uRays * ${DULL.by.toFixed(2)} / (1.0 + max(c.r, max(c.g, c.b)) / ${DULL.from.toFixed(2)});`);
    expect(AFAR).toContain(`c /= max(uRays * ${DULL.by.toFixed(2)} - max(c.r, max(c.g, c.b)) / ${DULL.from.toFixed(2)}, 0.1);`);
    for (const rays of [0.65, 0.75]) {
      for (const light of [0.01, 0.2, 0.7]) {
        const held = (light * rays * DULL.by) / (1 + light / DULL.from);
        expect(rays * DULL.by - held / DULL.from).toBeGreaterThan(0.1);
        expect(held / (rays * DULL.by - held / DULL.from)).toBeCloseTo(light, 9);
      }
    }
  });

  it("reads each side from where that was taken, before the glass of the room one stands in", () => {
    const own = view(), { at, end, way } = sidesFor([own], [1.7, 1.55, 0.6]);
    expect(at).toEqual([outOfGarden(own, SEEN_AT), outOfGarden(own, SEEN_AT)]);
    expect(at[0]).toEqual([GLASS.x + 0.4, 1.5, 0]);
    expect(way).toEqual([0, 0]);
    expect(end).toHaveLength(2);
  });

  it("reads the side past the end wall from before the corner's own pane", () => {
    const east = view({ round: true }), west = view({ west: true, round: true, x: -3.25, sx: -1 }), { at, end, way } = sidesFor([east, west], [0, 1.55, 2]);
    expect(at).toEqual([outOfGarden(east, SEEN_AT), outOfGarden(west, SEEN_AT)]);
    expect(end).toEqual([outOfGarden(east, ROUND_AT), outOfGarden(west, ROUND_AT)]);
    expect(way).toEqual([1, 1]);
  });

  // The side to the east is the first room's, turned otherwise than the second's own.
  it("goes by the direction alone along another room's glass, and from the passage", () => {
    const second = view({ room: 1, z: -18, sz: -1, turn: 0.61, round: true }), views = [view(), second];
    const there = sidesFor(views, [1.7, 1.55, -14]);
    expect(there.at[0]).toEqual([GLASS.x + 0.4, 1.5, -14]);
    expect(there.way).toEqual([0, 0]);
    expect(sidesFor(views, [0, 1.55, -6.8]).at).toEqual([[0, 1.5, -6.8], [0, 1.5, -6.8]]);
  });

  it("looks for what is below the eye on the ground, never further off than 45 m", () => {
    const far = Number(/const float FAR = ([\d.]+),/.exec(AFAR)![1]);
    expect(far).toBeGreaterThan(10);
    expect(far).toBeLessThanOrEqual(45);
    expect(AFAR).toContain(`GROUND = ${TOP.toFixed(2)};`);
    expect(AFAR).toContain("float high = cameraPosition.y - GROUND, far = d.y < -0.0005 && high > 0.0 ? min(high / -d.y, FAR) : FAR");
  });
});
