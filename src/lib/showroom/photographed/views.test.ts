import { describe, expect, it } from "vitest";

import { planHanging } from "../hanging";
import type { Triple } from "../options";
import { GLASS } from "./outdoors";
import { type GardenView, outOfGarden, viewAt, viewsOf } from "./views";

const works = (many: number) => Array.from({ length: many }, () => ({ w: 0.7, h: 0.5 }));
const all = { garden: true, corners: { east: true, west: true } };

/** The way back: a place in the room as the garden's own measure has it. */
const intoGarden = (view: GardenView, [x, y, z]: Triple): Triple => [GLASS.x + view.sx * (x - view.x), y, GLASS.z + view.sz * (z - view.z)];

describe("how a photographed garden lies round the house", () => {
  const plan = planHanging(works(10), { rooms: 2, ...all, second: all }), views = viewsOf(plan);

  it("has a view for each room's window, and one of its own for a corner window in the west", () => {
    expect(views.map(({ room, west }) => [room, west])).toEqual([[0, false], [0, true], [1, false], [1, true]]);
    expect(views.every(({ round }) => round)).toBe(true);
    expect(viewsOf(planHanging(works(10), { rooms: 2, garden: true, corners: { west: true } })).map(({ west, round }) => [west, round])).toEqual([[false, false], [true, true]]);
    expect(viewsOf(planHanging(works(10), { rooms: 2 }))).toEqual([]);
    expect(viewsOf(planHanging(works(10), { rooms: 2, second: { garden: true } })).map(({ room }) => room)).toEqual([1]);
  });

  it("lays every room's corner where the photograph's own is, with the room on the inside", () => {
    for (const view of views) {
      expect(intoGarden(view, [view.x, 1, view.z])).toEqual([GLASS.x, 1, GLASS.z]);
      const room = plan.rooms[view.room], [x, , z] = intoGarden(view, [room.cx, 0, room.cz]);
      expect(x).toBeLessThan(GLASS.x);
      expect(z).toBeLessThan(GLASS.z);
      const at: Triple = [1.2, 1.6, -3.4];
      outOfGarden(view, intoGarden(view, at)).forEach((v, k) => expect(v).toBeCloseTo(at[k], 9));
    }
  });

  it("gives each pane its own room's view, and at the end of a room the one of its side", () => {
    for (const window of plan.windows) for (const at of [0.02, 0.3, 0.7, 0.98]) {
      const view = viewAt(views, [window.x, 1.5, window.z0 + at * (window.z1 - window.z0)]);
      expect([view?.room, view?.west]).toEqual([window.room, false]);
    }
    for (const corner of plan.corners) expect(viewAt(views, [corner.x, 1.5, corner.z])).toMatchObject({ room: corner.room, west: corner.side === "west" });
  });

  it("does not have the same tree straight ahead in both rooms", () => {
    const straight = viewsOf(planHanging(works(10), { rooms: 2, garden: true, second: { garden: true } })).map(({ turn }) => turn);
    expect(Math.abs(straight[1] - straight[0])).toBeGreaterThan(0.5);
    // And from no window is it turned so far that a visitor looks past its end: 95 degrees to the left of straight out, 130 to the right.
    for (const { turn } of views) expect(turn).toBeLessThan(0.7);
  });
});
