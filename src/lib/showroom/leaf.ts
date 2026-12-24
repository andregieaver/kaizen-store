// Where a room has its service door (D1080). It stands apart from the pieces it is made of (`solid.ts`), which only the photoreal look loads: a visitor's first view
// looks for the door too (`arrival.ts`).

import { builtStretch, wallsOf } from "./hanging";
import type { HangingPlan, Wall } from "./hanging";
import { NAME, PLAQUE, plaquePlace } from "./options";
import type { PlaqueKey } from "./options";

/**
 * A service door: its leaf so wide and so high, its lever so high over the floor and so far in from the leaf's edge. The leaf hangs so far behind the wall's face and so high over the
 * floor, in a frame of sheet steel whose face is so broad, stands so far before the wall, and hides so much of it round the opening.
 */
export const LEAF = { wide: 0.9, high: 2.1, lever: 1.05, in: 0.07, back: 0.01, air: 0.007, frame: 0.055, proud: 0.014, hides: 0.025 };

/** How far from a corner of the room a door's leaf begins. */
const OFF = 0.35;
/** A service door: its wall, how far along that the middle of its leaf is, and to which side its hinges are, where the nearest corner is. */
export interface Leaf { wall: Wall; at: number; hinge: 1 | -1 }

/**
 * Where the first room may have its service door: beside each of its corners, on a stretch of wall that no work, plaque, glass or lettering comes near, and never on the wall with the way
 * to the second room. `leafOf()` in `arrival.ts` says which of them it has. None where the owner wants no details of a real building.
 */
export function leavesOf(plan: HangingPlan, plaques: PlaqueKey): Leaf[] {
  if (plan.building === false) return [];
  const [room] = plan.rooms;
  const here = plan.placements.filter((p) => p.room === room.index);
  return wallsOf(room).flatMap((wall) => {
    if ((wall.name === "north" && plan.passage) || (wall.name === "east" && plan.windows.some((pane) => pane.room === room.index))) return [];
    const [from, to] = builtStretch(plan, room, wall);
    /** What hangs on this wall, from where to where along it. */
    const taken = here.filter((p) => p.nx === wall.nx && p.nz === wall.nz).map((p) => {
      const middle = (p.x - wall.ox) * wall.dx + (p.z - wall.oz) * wall.dz;
      return [middle - p.w / 2, middle + Math.max(p.w / 2, plaquePlace(plaques, p.w, p.h, p.y, PLAQUE.high, p.rows).x + PLAQUE.wide / 2)];
    });
    if (wall.name === "south" && !taken.length) taken.push([(wall.length - NAME.wide(room)) / 2, (wall.length + NAME.wide(room)) / 2]);
    return ([-1, 1] as const).flatMap((hinge) => {
      const at = hinge < 0 ? OFF + LEAF.wide / 2 : wall.length - OFF - LEAF.wide / 2, [near, far] = [at - LEAF.wide / 2, at + LEAF.wide / 2];
      return near > from + 0.2 && far < to - 0.2 && taken.every(([a, b]) => b < near - 0.3 || a > far + 0.3) ? [{ wall, at, hinge }] : [];
    });
  });
}
