// Where a visitor comes in to a showroom in its ordinary look, and what they see first (D1080).
//
// Owners were promised that this look stays as it is until they say otherwise. So whatever `arrival.ts` learns for the photoreal look, here the place is chosen as it was before: by the
// same worth, with its wish for a service door where that stood then, though this look draws none. Only a picture with a fault in it that anybody sees makes way for the next best.

import { ACROSS, arrival, bare, cameInto, covered, filled, full, labelOn, looksIn, named, placeOf, shown, whole, worth } from "./arrival";
import type { Rooms, Screen } from "./arrival";
import { builtStretch, wallsOf } from "./hanging";
import type { HangingPlan, LookOut, Point, Wall } from "./hanging";
import { NAME, PLAQUE, plaquePlace } from "./options";
import type { PlaqueKey } from "./options";

/** That door: its leaf so wide, its lever so high over the floor. */
const LEAF = { wide: 0.9, lever: 1.05 };
/** Its wall, how far along that the middle of its leaf was, and to which side its hinges were. */
interface Leaf { wall: Wall; at: number; hinge: 1 | -1 }
/** How much of the picture's width it would take: nothing where it is not all in it, or where the label hides its lever. */
function doorway(at: LookOut, screen: Screen, { wall, at: along }: Leaf): number {
  if ((at.x - wall.ox) * wall.nx + (at.z - wall.oz) * wall.nz <= 0) return 0;
  const label = labelOn(screen);
  const across = [-0.5, 0.5].map((end) => {
    const place = placeOf(at, screen, label.down, wall.ox + wall.dx * (along + end * LEAF.wide), LEAF.lever, wall.oz + wall.dz * (along + end * LEAF.wide));
    return place && shown(place, screen, label, 0) ? place[0] : null;
  });
  return across[0] === null || across[1] === null ? 0 : Math.abs(across[1] - across[0]) / screen.width;
}
/** Where the door stood that a first view was chosen by: the corners a visitor sees on coming in went first, those behind them last. */
function doorOf(plan: HangingPlan, plaques: PlaqueKey): Leaf | null {
  const [room] = plan.rooms, [west, north, east, south] = wallsOf(room), far = plan.passage ? 0.7 : 0.35;
  const corners: [Wall, 1 | -1, number][] = [[east, -1, far], [west, 1, far], ...(plan.passage ? [] : ([[north, 1, 0.35], [north, -1, 0.35]] as [Wall, 1 | -1, number][])), [west, -1, 0.3], [east, 1, 0.3], [south, 1, 0.35], [south, -1, 0.35]];
  for (const [wall, hinge, off] of corners) {
    if (wall.name === "east" && plan.windows.some((pane) => pane.room === room.index)) continue;
    const at = hinge < 0 ? off + LEAF.wide / 2 : wall.length - off - LEAF.wide / 2, [from, to] = builtStretch(plan, room, wall);
    if (at - LEAF.wide / 2 < from + 0.2 || at + LEAF.wide / 2 > to - 0.2) continue;
    const free = plan.placements.every((p) => {
      if (p.room !== room.index || p.nx !== wall.nx || p.nz !== wall.nz) return true;
      const middle = (p.x - wall.ox) * wall.dx + (p.z - wall.oz) * wall.dz, right = Math.max(p.w / 2, plaquePlace(plaques, p.w, p.h, p.y, PLAQUE.high, p.rows).x + PLAQUE.wide / 2);
      return middle + right < at - LEAF.wide / 2 - 0.3 || middle - p.w / 2 > at + LEAF.wide / 2 + 0.3;
    });
    if (free) return { wall, at, hinge };
  }
  return null;
}

/** The places the store's name was looked for in. */
const LETTERS = { ups: NAME.reach, ends: [-0.5, -0.25, 0, 0.25, 0.5] };

/** The faults: the page's label stands before more than half of a work, or some of the store's name is in the picture. */
const spoilt = (plan: Rooms, look: LookOut, screen: Screen): boolean => {
  const room = cameInto(plan);
  return named(plan, room, look, screen, false) || plan.placements.some((p) => covered(plan, room, look, screen, p) > 0.5);
};

/** As `arrival()`, for a room whose owner has not switched the photoreal look on. */
export function ordinaryArrival(plan: HangingPlan, screen: Screen, clear: (spot: Point) => Point, plaques: PlaqueKey): LookOut & { lead: number | null } {
  const room = cameInto(plan), here = plan.placements.filter((p) => p.room === room.index), door = doorOf(plan, plaques);
  if (!here.length) return bare(room);
  const { spots, corners, towards, beside, last } = looksIn(plan, room, screen, clear);
  let best = { worth: -Infinity, look: last }, sound: typeof best | null = null;
  for (const spot of spots) for (const into of corners) {
    if (beside(spot, into)) continue;
    for (const across of ACROSS) {
      const look = towards(spot, into, across);
      if (!here.some((p) => whole(plan, room, look, screen, p))) continue;
      const seen = filled(plan, room, look, screen), largest = seen.whole.find((p) => p.room === room.index);
      if (!largest) continue;
      const found = worth(seen, Math.abs(Math.asin(Math.sin(2 * look.yaw))) / 2) + (door ? full(doorway(look, screen, door), 0.045) : 0) +
        (seen.whole.some((p) => p.index === 0) ? 0.1 : 0) - (named(plan, room, look, screen, false, LETTERS) ? 2 : 0);
      const one = { worth: found, look: { ...look, lead: largest.index } };
      if (found > best.worth) best = one;
      if (found > (sound?.worth ?? -Infinity) && !spoilt(plan, look, screen)) sound = one;
    }
  }
  if (sound) return sound.look;
  // Every picture has a fault: then as the photoreal look has it, whose visitors look less far up where that helps.
  const mended = arrival(plan, screen, clear);
  return spoilt(plan, mended, screen) ? best.look : mended;
}
