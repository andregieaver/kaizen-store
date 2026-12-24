// Where a room has its service door (D1080). It stands apart from the pieces it is made of (`solid.ts`), which only the photoreal look loads: a visitor's first view
// looks for the door too (`arrival.ts`).

import { builtStretch, wallsOf } from "./hanging";
import type { HangingPlan, Wall } from "./hanging";
import { PLAQUE, plaquePlace } from "./options";
import type { PlaqueKey } from "./options";

/**
 * A service door: its leaf so wide and so high, its lever so high over the floor and so far in from the leaf's edge. The leaf hangs so far behind the wall's face and so high over the
 * floor, in a frame of sheet steel whose face is so broad, stands so far before the wall, and hides so much of it round the opening.
 */
export const LEAF = { wide: 0.9, high: 2.1, lever: 1.05, in: 0.07, back: 0.01, air: 0.007, frame: 0.055, proud: 0.014, hides: 0.025 };

/** A service door: its wall, how far along that the middle of its leaf is, and to which side its hinges are, where the nearest corner is. */
export interface Leaf { wall: Wall; at: number; hinge: 1 | -1 }
/**
 * Where a room has its service door: beside a corner of the first room, on a stretch of wall that no work, plaque or glass comes near. A work that is hung there
 * later has its way: then the door is somewhere else, or there is none. The corners a visitor sees on coming in come first, those behind them last.
 */
export function leafOf(plan: HangingPlan, plaques: PlaqueKey): Leaf | null {
  const [room] = plan.rooms;
  const [west, north, east, south] = wallsOf(room);
  // In a room with a passage a bench once stood before that corner, and it has its place from then.
  const far = plan.passage ? 0.7 : 0.35;
  const corners: [Wall, 1 | -1, number][] = [[east, -1, far], [west, 1, far], ...(plan.passage ? [] : ([[north, 1, 0.35], [north, -1, 0.35]] as [Wall, 1 | -1, number][])), [west, -1, 0.3], [east, 1, 0.3], [south, 1, 0.35], [south, -1, 0.35]];
  for (const [wall, hinge, off] of corners) {
    if (wall.name === "east" && plan.windows.some((pane) => pane.room === room.index)) continue;
    const at = hinge < 0 ? off + LEAF.wide / 2 : wall.length - off - LEAF.wide / 2;
    const [from, to] = builtStretch(plan, room, wall);
    if (at - LEAF.wide / 2 < from + 0.2 || at + LEAF.wide / 2 > to - 0.2) continue;
    const free = plan.placements.every((p) => {
      if (p.room !== room.index || p.nx !== wall.nx || p.nz !== wall.nz) return true;
      const middle = (p.x - wall.ox) * wall.dx + (p.z - wall.oz) * wall.dz;
      const right = Math.max(p.w / 2, plaquePlace(plaques, p.w, p.h, p.y, PLAQUE.high, p.rows).x + PLAQUE.wide / 2);
      return middle + right < at - LEAF.wide / 2 - 0.3 || middle - p.w / 2 > at + LEAF.wide / 2 + 0.3;
    });
    if (free) return { wall, at, hinge };
  }
  return null;
}
