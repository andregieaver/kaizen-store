// The lamps as somebody set them (D1080). `solid.ts` hangs them, and the tracer knows them as they hang; what they throw straight on the walls and the works is reckoned in the browser (`spotsAt`), and here it
// gets what a hand on a ladder does to it. No light has to be worked out anew for that: a room's bounced light is the same whichever side of its picture a lamp's middle falls on.

import { clearOf } from "./breaks";
import type { Block } from "./breaks";
import type { PlanRoom } from "./hanging";
import { RAIL_OFFSET } from "./options";
import type { Triple } from "./options";
import { add, cross, dot, times, unit } from "./solid";
import type { HungBox, SpotLamp } from "./solid";
import { lotOf, spotAt } from "./straight";

/** With so much bare wall to the next one, in metres, a work hangs alone. No nearer: every lamp more is one more for each dot of the walls about it. */
const ALONE = 1.5;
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

/** A lamp at `at` that points at a place so far to the right of a work's middle and so far over it, turned in its ring by so much. */
function pointed(spot: SpotLamp, work: HungBox, at: Triple, [right, up]: readonly [number, number], turn: number): SpotLamp {
  const aim = unit(minus(add(add(work.at, times(work.x, right)), [0, up, 0]), at));
  const side = unit(cross(aim, [0, 1, 0]));
  return { ...spot, at, aim, side: unit(add(times(side, Math.cos(turn)), times(cross(side, aim), Math.sin(turn)))) };
}

/**
 * Nobody points a lamp at the very middle of what it lights: it lies a hand's breadth or two beside it, mostly too high, and turned a little in its ring. And a work that hangs alone has two lamps, from its
 * left and its right, for one alone would throw all its shadow to one side: they cross on it, each off by its own hand, one of them wider than the other and of another year's white. Each work gets as much light as
 * it had. The second lamps come after all the others: no head hangs for them. `boxes`: what comes down from the ceiling (breaks.ts), where no lamp can hang.
 */
export function aimed(spots: readonly SpotLamp[], works: readonly HungBox[], rooms: readonly Pick<PlanRoom, "cx" | "cz" | "x" | "z">[], boxes: readonly Block[] = []): SpotLamp[] {
  const second: SpotLamp[] = [];
  const first = spots.map((spot, i): SpotLamp => {
    const work = works[spot.work], had = work ? onWork(spot, work) : 0;
    if (!(had > 0)) return spot;
    const lot = lotOf(spot, i, DICE), out = outOf(work);
    const [beside, off] = [dot(minus(spot.at, work.at), work.x), dot(minus(spot.at, work.at), out)];
    const meant = add(spot.at, times(spot.aim, -off / dot(spot.aim, out)));
    const [right, up] = [dot(minus(meant, work.at), work.x), meant[1] - work.at[1]];
    const between = ([least, most]: readonly [number, number], k: number) => least + (most - least) * lot(k);
    const missed = (k: number, way: number): [number, number] => [right + way * between(MISSED.side, k), up + between(MISSED.up, k + 1)];
    // A flap was set to end beside the work: that lamp is only turned up or down, and hardly in its ring.
    const way = spot.cut ? 0 : lot(1) < 0.5 ? -1 : 1;
    const own = pointed(spot, work, spot.at, missed(2, way), (spot.cut ? 0.2 : 0.5) * (lot(4) - 0.5));
    const lit = (one: SpotLamp, share: number): SpotLamp => ({ ...one, power: (one.power * share * had) / onWork(one, work) });
    const pair = spots.filter((one) => one.work === spot.work && one.power > 0);
    // Of two one lights the work, and the other takes the edge off its shadow.
    if (pair.length > 1) return lit(own, 1 + (spot === pair[0] ? 1 : -1) * (0.15 + 0.15 * lotOf(pair[0], 0, DICE)(14)) * (pair.reduce((sum, one) => sum + onWork(one, work), 0) / pair.length / had));
    const alone = (work.free ?? Infinity) > ALONE;
    const room = rooms.find(({ cx, cz, x, z }) => Math.abs(spot.at[0] - cx) < x / 2 && Math.abs(spot.at[2] - cz) < z / 2);
    if (!alone || !room) return lit(own, 1);
    // The rail ends so far from the room's side walls. The other lamp hangs on it where it has the most room, an arm's length and more beside the work.
    const middle = dot(minus([room.cx, 0, room.cz], work.at), work.x), reach = Math.abs(work.x[0]) * (room.x / 2) + Math.abs(work.x[2]) * (room.z / 2) - RAIL_OFFSET;
    const [left, last] = [middle - reach, middle + reach].map((end) => Math.sign(end || 1) * Math.min(Math.abs(end), 0.85 + 0.5 * lot(5)));
    const there = Math.abs(left - beside) > Math.abs(last - beside) ? left : last;
    const rail = add(spot.at, times(work.x, there - beside)), at = add(rail, times(work.x, clearOf(boxes, rail, work.x, [middle - reach - there, middle + reach - there])));
    const share = 0.3 + 0.14 * lot(6), wider = (lot(7) < 0.4 ? 0.82 : 1.22) * (1 + 0.1 * (lot(8) - 0.5)), year = lot(9) < 0.5 ? -1 : 1;
    const other = pointed({ ...spot, wide: [spot.wide[0] * wider, spot.wide[1] * wider], cut: 0, warm: Math.max(0, spot.warm) }, work, at, missed(10, -Math.sign(there)), 0.5 * (lot(12) - 0.5));
    second.push({ ...lit(other, share), warm: spot.warm + 0.028 * year });
    return { ...lit(own, 1 - share), warm: spot.warm - 0.028 * year };
  });
  return [...first, ...second];
}
