// How a photographed garden (D1080) lies round a house. A photograph is right only within a few metres of the place it was taken from, so each room looks at it from its own
// window, as if it had been taken there. The garden, its terrace and its eaves are laid out once, before a window wall in the east that ends at a corner in the south;
// for a corner that lies another way all of it is seen as in a mirror. Pure arithmetic.

import type { HangingPlan } from "../hanging";
import type { Triple } from "../options";
import { GLASS } from "./outdoors";

/**
 * One such window: the corner of the house it is laid out from, which way each of the garden's axes runs there, how much higher than usual the room is, and how
 * far the photograph is turned round (`turn`, in radians: what is seen straight out stood so much further to the right). Its room, whether it is the glass on that room's west, and how long the room is (`deep`).
 */
export interface GardenView { room: number; west: boolean; x: number; z: number; sx: 1 | -1; sz: 1 | -1; up: number; turn: number; deep: number }

/** The height of the room the eaves were measured for. */
const HIGH = 3.6;
/**
 * The first room looks at the photograph as it was taken. Whoever goes on to the second sees the same tree there where it would stand if there were one garden: aside, and not
 * straight ahead again. And two corner windows in one room do not look at one another's likeness.
 */
const TURNS = { second: 0.61, west: 0.35 };

export function viewsOf({ rooms, windows, corners }: Pick<HangingPlan, "rooms" | "windows" | "corners">): GardenView[] {
  return rooms.flatMap((room) => {
    const own = corners.filter((corner) => corner.room === room.index), sz = room.index === 0 ? 1 : -1;
    const view = (west: boolean): GardenView => ({
      room: room.index,
      west,
      x: room.cx + ((west ? -1 : 1) * room.x) / 2,
      z: room.cz + (sz * room.z) / 2,
      sx: west ? -1 : 1,
      sz,
      up: room.h - HIGH,
      deep: room.z,
      // With a corner there the photograph has to reach round it, and does so only if it is turned less.
      turn: west ? TURNS.west : room.index === 0 ? 0 : own.some(({ side }) => side === "east") ? TURNS.second / 2 : TURNS.second,
    });
    const east = windows.some((pane) => pane.room === room.index) || own.some(({ side }) => side === "east");
    return [...(east ? [view(false)] : []), ...(own.some(({ side }) => side === "west") ? [view(true)] : [])];
  });
}

/** Which of them a pane at `at` belongs to: its own room's, and there the one whose glass it is part of. */
export function viewAt(views: readonly GardenView[], at: Triple): GardenView | undefined {
  const far = (view: GardenView) => {
    // Along the wall in the east a window goes on from end to end; on the end wall each corner has its own.
    const east = Math.abs(at[0] - view.x), end = Math.abs(at[2] - view.z);
    return Math.min(east, end) + 0.01 * (east + end);
  };
  const along = (view: GardenView) => view.sz * (view.z - at[2]);
  return views.filter((view) => along(view) > -0.3 && along(view) < view.deep + 0.3).sort((a, b) => far(a) - far(b))[0];
}

/** A place in the room as the garden's own measure has it, and back. */
export const intoGarden = (view: GardenView, [x, y, z]: Triple): Triple => [GLASS.x + view.sx * (x - view.x), y, GLASS.z + view.sz * (z - view.z)];
export const outOfGarden = (view: GardenView, [x, y, z]: Triple): Triple => [view.x + view.sx * (x - GLASS.x), y, view.z + view.sz * (z - GLASS.z)];
