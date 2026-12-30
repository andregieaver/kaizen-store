// @vitest-environment node
import { describe, expect, it } from "vitest";

import { FRAMES, outerSize, planHanging } from "./hanging";
import { litRoom, type LitRoom } from "./light-map";
import { HALO, REACH, SHINES, signOf } from "./signs";
import { LEAF, leafOf, PLATES, SIGN, solidRoom } from "./solid";

/** The light of the sign over the service door (D1080), which is added to the sheet of light rather than traced. */
describe("the lit sign over the service door", () => {
  const roomOf = (count: number) => {
    const works = Array.from({ length: count }, (_, i) => ({ width: 0.4 + 0.2 * (i % 3), height: 0.7, bare: false }));
    const rooms = count > 12 ? 2 : 1, plan = planHanging(works.map(({ width, height }) => outerSize(width, height, FRAMES.black)), { rooms });
    return { plan, lit: litRoom(solidRoom(plan, works, { frames: "black", passage: rooms > 1 ? "black" : "none", plaques: "beside" })) };
  };
  const signed = (lit: LitRoom) => signOf(lit.pieces)!;

  it.each([3, 6, 9, 14, 24])("is found over the door, wherever that is, in a room with %i works", (count) => {
    const { plan, lit } = roomOf(count), { wall, at } = leafOf(plan, "beside")!, { middle, along } = signed(lit);
    expect((middle[0] - wall.ox) * wall.dx + (middle[2] - wall.oz) * wall.dz).toBeCloseTo(at, 4);
    expect(middle[1]).toBeCloseTo(LEAF.high + LEAF.frame + SIGN.over + SIGN.half[1], 4);
    // It hangs a hair off level, and its light with it: less than seven tenths of a degree, but never quite straight.
    expect(Math.abs(along[1])).toBeGreaterThan(0.0069);
    expect(Math.abs(along[1])).toBeLessThan(0.0121);
    expect(Math.abs(along[0] * wall.dx + along[2] * wall.dz)).toBeCloseTo(Math.sqrt(1 - along[1] ** 2), 6);
  });

  it("lights its pane with the three edges one sees of that, the wall round it and the door's frame, and nothing of its box or of another wall", () => {
    const { lit } = roomOf(6), { middle, cells } = signed(lit);
    const plates = cells.filter(({ piece }) => piece.stuff === "plate");
    expect(plates).toHaveLength(4);
    for (const { piece } of plates) expect(piece.o[1]).toBeLessThan(middle[1] + SIGN.half[1] + 1e-6);
    const walls = cells.filter(({ piece }) => piece.stuff !== "plate").map(({ piece }) => piece);
    expect(walls.every(({ stuff }) => stuff === "wall")).toBe(true);
    // The frame's upper part, which ends a hand's breadth under the pane.
    expect(walls.some(({ o, v, u }) => Math.abs(o[1] + v[1] + u[1] - LEAF.high - LEAF.frame) < 1e-4 && Math.abs(v[1] + u[1] - LEAF.frame) < 1e-4)).toBe(true);
    // Its box has five faces of its own, which say that they are of the sign as well, for its plastic is as old.
    expect(lit.pieces.filter(({ stuff, at }) => stuff === "plate" && Math.round(at[0] / 10) === PLATES.wayOut)).toHaveLength(4 + 5);
  });

  it("is added to no sample twice, or a line of light would lie on the wall where two of its pieces meet", () => {
    for (const count of [3, 6, 14]) {
      const own = signed(roomOf(count).lit).cells.flatMap(({ own: [x, y, w, h] }) => Array.from({ length: w * h }, (_, i) => (x + (i % w)) * 4096 + y + Math.floor(i / w)));
      expect(new Set(own).size).toBe(own.length);
    }
  });

  it("is none where there is no door", () => {
    const { lit } = roomOf(6);
    expect(signOf(lit.pieces.filter(({ stuff }) => stuff !== "plate"))).toBeNull();
  });

  it("has ended on the wall long before it is no longer drawn there, or its edge would show", () => {
    expect(SHINES.evening * HALO.under * Math.exp(-REACH / HALO.falls)).toBeLessThan(0.001);
  });
});
