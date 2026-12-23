// What lies outside a room's glass, for the tracer alone (D1080): the ground, the hedges and the rows of trees where the drawn garden has
// them (`garden-layout.ts`), as plain sheets of one colour each. They hide the lower part of the sky and throw its light and the sun's back
// up into the room: green from the lawn, warm from the stone, and white from below when snow lies.

import { GARDEN_DEEP, gardenSite, GROUNDS, halvesFor } from "./garden-site";
import type { HangingPlan } from "./hanging";
import type { SeasonKey, Triple } from "./options";

/** A sheet outside: what it throws back of each colour, and its corner and edges. */
export type OutsideRow = number[];

type Ground = "stone" | "gravel" | "lawn" | "meadow" | "water" | "hedge" | "leaves" | "far";
/** What each throws back through the year, as the drawn garden's own colours come out taken over a stretch of it: shadows between leaves and blades are in it. */
const SUMMER: Record<Ground, Triple> = { stone: [0.42, 0.4, 0.36], gravel: [0.36, 0.33, 0.28], lawn: [0.08, 0.14, 0.035], meadow: [0.1, 0.14, 0.05], water: [0.05, 0.06, 0.06], hedge: [0.05, 0.085, 0.025], leaves: [0.06, 0.1, 0.03], far: [0.08, 0.11, 0.07] };
const SNOW: Triple = [0.78, 0.81, 0.85];
const YEAR: Record<SeasonKey, Partial<Record<Ground, Triple>>> = {
  spring: { lawn: [0.09, 0.17, 0.035], leaves: [0.09, 0.15, 0.04], hedge: [0.06, 0.11, 0.03] },
  summer: {},
  autumn: { lawn: [0.12, 0.13, 0.04], meadow: [0.14, 0.13, 0.06], leaves: [0.22, 0.12, 0.03], hedge: [0.13, 0.07, 0.03] },
  // A bare tree hides little of the sky.
  winter: { stone: SNOW, gravel: SNOW, lawn: SNOW, meadow: SNOW, water: [0.6, 0.65, 0.7], hedge: [0.2, 0.18, 0.17], far: [0.45, 0.47, 0.5] },
};

/** The sheets outside a room's glass; none where it has no glass. */
export function outsideOf(plan: Pick<HangingPlan, "rooms" | "windows" | "corners">, season: SeasonKey): OutsideRow[] {
  if (plan.windows.length + plan.corners.length === 0) return [];
  const { origin, length, house } = gardenSite(plan);
  const halves = halvesFor(length, house);
  const colour = { ...SUMMER, ...YEAR[season] };
  const rows: OutsideRow[] = [];
  const round = (v: number) => Math.round(v * 1e4) / 1e4 || 0;
  const sheet = (what: Ground, o: Triple, u: Triple, v: Triple) => rows.push([...colour[what], origin.x + o[0], origin.y + o[1], origin.z + o[2], ...u, ...v].map(round));
  const flat = (what: Ground, x0: number, x1: number, z0: number, z1: number, y = 0) => sheet(what, [x0, y, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1]);
  /** A hedge or a row of trees along x or along z, as thick as it is told: its sides and its top. */
  const wall = (what: Ground, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number) => {
    const up: Triple = [0, y1 - y0, 0];
    sheet(what, [x0, y0, z1], [x1 - x0, 0, 0], up);
    sheet(what, [x1, y0, z0], [x0 - x1, 0, 0], up);
    sheet(what, [x1, y0, z1], [0, 0, z0 - z1], up);
    sheet(what, [x0, y0, z0], [0, 0, z1 - z0], up);
    flat(what, x0, x1, z0, z1, y1);
  };
  const deep = GARDEN_DEEP;
  const lawnIn = 5.2;
  const [north, south] = [-halves.north + 1.1, halves.south - 1.1];
  const ends = house ? [house.ends.south ? 1 : 0, house.ends.north ? -1 : 0].filter((end) => end !== 0) : [];
  // The country all round, a hand's breadth under the rest; it is dark under the house, where no light comes.
  flat("meadow", -160, 160, -160, 160, -0.03);
  flat("stone", 0, lawnIn, north, south);
  flat("lawn", lawnIn, deep, lawnIn, south);
  flat("lawn", lawnIn, deep, north, -lawnIn);
  flat("gravel", lawnIn, deep + 8, -lawnIn, lawnIn);
  flat("water", 8.6, 29.4, -2.1, 2.1, 0.02);
  for (const [z0, z1] of [[south, south + 1.1], [north - 1.1, north]]) wall("hedge", 0.3, deep + 1.2, z0, z1, 0, 2.7);
  wall("hedge", deep, deep + 1.2, 8.2, south, 0, 3);
  wall("hedge", deep, deep + 1.2, north, -8.2, 0, 3);
  wall("hedge", deep + 6.6, deep + 7.8, -8.2, 8.2, 0, 2.9);
  if (season !== "winter") for (const z of [halves.south + 4, -halves.north - 4]) wall("leaves", 0, deep + 7, z - 2.4, z + 2.4, 3.4, 10.4);
  if (house) {
    const west = -house.wide;
    for (const end of ends) {
      const wallAt = length / 2 + (end < 0 ? house.north : house.south);
      const [half, hedge] = end < 0 ? [halves.north, -north] : [halves.south, south];
      const wide = Math.min(4.2, hedge - wallAt - 2.2);
      const span = (a: number, b: number): [number, number] => (end > 0 ? [a, b] : [-b, -a]);
      flat("stone", west - wide, 0, ...span(wallAt, wallAt + wide));
      flat("lawn", west - GROUNDS, 0, ...span(wallAt + wide, hedge));
      wall("hedge", west - GROUNDS, 0.3, ...span(hedge, half), 0, 2.7);
    }
    const [z0, z1] = [-length / 2 - house.north, length / 2 + house.south];
    flat("stone", west - 4.2, west, z0 - 4.2, z1 + 4.2, 0.002);
    flat("lawn", west - GROUNDS, west - 4.2, z0 - 4.2, z1 + 4.2, 0.002);
    wall("hedge", west - GROUNDS, west - GROUNDS + 1.1, north, south, 0, 2.7);
  }
  // The woods and hills at the edge of what is seen.
  for (const [o, u] of [[[150, 0, -150], [0, 0, 300]], [[-150, 0, 150], [0, 0, -300]], [[-150, 0, -150], [300, 0, 0]], [[150, 0, 150], [-300, 0, 0]]] as [Triple, Triple][]) sheet("far", o, u, [0, 9, 0]);
  return rows;
}
