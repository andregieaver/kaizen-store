// The lamps as somebody set them (D1080). `solid.ts` hangs them, and the tracer knows them as they hang; what they throw straight on the walls and the works is reckoned in the browser (`spotsAt`), and here it
// gets what a hand on a ladder does to it. No light has to be worked out anew for that: a room's bounced light is the same whichever side of its picture a lamp's middle falls on.

import type { Triple } from "./options";
import { add, cross, dot, times, unit } from "./solid";
import type { HungBox, SpotLamp } from "./solid";
import { lotOf, spotAt } from "./straight";

/** The most and the least a lamp's middle lies beside where it was meant to be, in metres: to one side, and up. */
export const MISSED = { side: [0.05, 0.17], up: [-0.02, 0.2] } as const;
const DICE = [43.3, 71.9, 37.719, 12.9898] as const;

const minus = (a: Triple, b: Triple): Triple => add(a, times(b, -1));
/** The way out from a work's wall. */
const outOf = ({ x }: Pick<HungBox, "x">): Triple => [-x[2], 0, x[0]];

/** What a work gets of a lamp: the mean of its middle and of four places halfway to its corners. */
export function onWork(spot: SpotLamp, work: HungBox): number {
  const places: [number, number][] = [[0, 0], [0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]];
  return places.reduce((sum, [a, b]) => sum + spotAt(spot, add(add(work.at, times(work.x, a * work.half[0])), [0, b * work.half[1], 0]), outOf(work)), 0) / places.length;
}

/** The lamp when it points at a place so far to the right of a work's middle and so far over it, turned in its ring by so much. */
function pointed(spot: SpotLamp, work: HungBox, [right, up]: readonly [number, number], turn: number): SpotLamp {
  const aim = unit(minus(add(add(work.at, times(work.x, right)), [0, up, 0]), spot.at));
  const side = unit(cross(aim, [0, 1, 0]));
  return { ...spot, aim, side: unit(add(times(side, Math.cos(turn)), times(cross(side, aim), Math.sin(turn)))) };
}

/**
 * Nobody points a lamp at the very middle of what it lights: it lies a hand's breadth or two beside it, mostly too high, and turned a little in its ring. Of two lamps on one work one lights it, and the other, of
 * another year's white, takes the edge off its shadow. Each work gets as much light as it had. Those that light a bare stretch of wall, or nothing, stay as they are.
 */
export function aimed(spots: readonly SpotLamp[], works: readonly HungBox[]): SpotLamp[] {
  return spots.map((spot, i): SpotLamp => {
    const work = works[spot.work], had = work ? onWork(spot, work) : 0;
    if (!(had > 0)) return spot;
    const lot = lotOf(spot, i, DICE), out = outOf(work);
    const meant = add(spot.at, times(spot.aim, -dot(minus(spot.at, work.at), out) / dot(spot.aim, out)));
    const [right, up] = [dot(minus(meant, work.at), work.x), meant[1] - work.at[1]];
    const between = ([least, most]: readonly [number, number], k: number) => least + (most - least) * lot(k);
    // A flap was set to end beside the work: that lamp is only turned up or down, and hardly in its ring.
    const way = spot.cut ? 0 : lot(1) < 0.5 ? -1 : 1;
    const own = pointed(spot, work, [right + way * between(MISSED.side, 2), up + between(MISSED.up, 3)], (spot.cut ? 0.2 : 0.5) * (lot(4) - 0.5));
    const pair = spots.filter((one) => one.work === spot.work && one.power > 0), first = spot === pair[0] ? 1 : -1, both = lotOf(pair[0], 0, DICE);
    const share = pair.length > 1 ? 1 + first * (0.15 + 0.15 * both(14)) * (pair.reduce((sum, one) => sum + onWork(one, work), 0) / pair.length / had) : 1;
    return { ...own, power: (own.power * share * had) / onWork(own, work), warm: spot.warm + (pair.length > 1 ? first * (both(9) < 0.5 ? 0.028 : -0.028) : 0) };
  });
}
