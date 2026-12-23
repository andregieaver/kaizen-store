// Where the garden lies before a room's glass, in numbers alone: the drawn garden is laid out by them (`garden-layout.ts`), and the light
// that comes in from outside is traced by them (`outside-pieces.ts`, D1080). No three.js.

import type { HangingPlan } from "./hanging";

/** From the glass to the hedge at the garden's far end, in metres. */
export const GARDEN_DEEP = 34;
/** Round a house the grounds reach so far west of its west wall, where the west hedge stands. */
export const GROUNDS = 12;

/**
 * The house behind the glass, where a room looks out of it on other sides too (a corner window): how wide it is (west of the
 * glass), how far it goes on beyond the north and the south end of the stretch the garden lies before, and which of its ends
 * have corner windows. An end that has them is the stretch's own end.
 */
export interface GardenHouse { wide: number; north: number; south: number; ends: { north: boolean; south: boolean } }
/** From the axis to the hedge on the garden's north side and on its south. */
export interface Halves { north: number; south: number }

/**
 * From the axis to the hedge on either side, before a stretch so long. An end of the house that has a corner
 * window has a terrace, a lawn and a bed between its wall and the hedge: that side is as wide as they need,
 * however far the house goes on beyond the stretch.
 */
export function halvesFor(length: number, house: GardenHouse | null): Halves {
  const side = (beyond: number, glazed: boolean) => Math.max(15, Math.ceil(length / 2 + 4.5), glazed ? Math.ceil(length / 2 + beyond + 9.4) : 0);
  return { north: side(house?.north ?? 0, house?.ends.north ?? false), south: side(house?.south ?? 0, house?.ends.south ?? false) };
}

/**
 * Where the garden lies before a house built so. Its long axis runs out from the middle of a stretch of the
 * east wall: of the rooms whose east wall is a window, so that a window wall looks down the axis, or, where
 * no room has one, of the rooms that have a corner window. `house` says how the house stands to that stretch
 * where a corner window sees round it (`GardenHouse`), and is null where none does.
 */
export function gardenSite(plan: Pick<HangingPlan, "rooms" | "windows" | "corners">) {
  const { rooms, windows, corners } = plan;
  const first = rooms[0];
  const last = rooms[rooms.length - 1];
  const walled = rooms.filter((room) => windows.some((pane) => pane.room === room.index));
  const before = walled.length > 0 ? walled : rooms.filter((room) => corners.some((corner) => corner.room === room.index));
  const stretch = before.length > 0 ? before : [first];
  const south = Math.max(...stretch.map((room) => room.cz + room.z / 2));
  const north = Math.min(...stretch.map((room) => room.cz - room.z / 2));
  const house: GardenHouse | null =
    corners.length > 0
      ? {
          wide: first.x,
          north: north - (last.cz - last.z / 2),
          south: first.cz + first.z / 2 - south,
          ends: { north: corners.some((corner) => corner.end < 0), south: corners.some((corner) => corner.end > 0) },
        }
      : null;
  return { origin: { x: first.cx + first.x / 2, y: 0, z: (north + south) / 2 }, length: south - north, height: first.h, house, north, south };
}
