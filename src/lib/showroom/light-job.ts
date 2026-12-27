// The room a showroom is, as its light is traced (D1080): worked out by the server from the same works and choices the browser opens the
// room with (`opening.ts`), so the light it gets back fits what the browser builds. Pure, and without three.js.

import { litRoom, writeRoom } from "./light-map";
import type { WrittenRoom } from "./light-map";
import { glazingOf, hangingOf, hungWorks, openingOptions } from "./opening";
import type { RoomChoices, RoomWork, Triple } from "./options";
import { outsideOf } from "./outside-pieces";
import type { OutsideRow } from "./outside-pieces";
import { benchesOf } from "./hanging";
import { COATED, mirrorsOf, tracedColours, tracedThrough } from "./photo-look";
import type { Mirrors } from "./photo-look";
import type { Stuff } from "./solid";
import { solidRoom } from "./solid";
import { litHere, LIVE } from "./straight";

/**
 * `outside`, `through` (what a cloth lets through) and `mirrors` are only there for a room with glass on the garden, with blinds, and with a mirror, and `coated` (what a mirror floor is made of) for one
 * with a mirror floor: any other room's job, and so its light's key, is as it always was. So with `baked`: the pieces, by their place in the list, of which the browser would work out by itself what the
 * spots send straight to them, were they not in a passage painted like the walls (`litHere`). There the tracer lays that light on the sheet as well.
 */
export interface LightJob { room: WrittenRoom; colours: Partial<Record<Stuff, Triple>>; outside?: OutsideRow[]; through?: Partial<Record<Stuff, Triple>>; mirrors?: Mirrors; coated?: typeof COATED; baked?: number[] }

type Shape = Pick<RoomWork, "width" | "height" | "bare" | "unsized">;

/** What the tracer is asked for a room: its sheets and lamps, what colour each stuff throws back, and what lies outside its glass. */
export function jobOf(works: readonly Shape[], choices: RoomChoices): LightJob {
  const options = openingOptions({ works, options: choices });
  const { shown, items } = hungWorks(works, options);
  const plan = hangingOf(items, options, glazingOf(options));
  const solid = solidRoom(plan, shown.map(({ width, height, bare }) => ({ width, height, bare: bare === true })), options);
  const blinds = solid.sheets.some((sheet) => sheet.stuff === "blind");
  const outside = outsideOf(plan, options.season, options.outside);
  const mirrors = mirrorsOf(options);
  const room = litRoom(solid);
  const baked = room.pieces.flatMap((piece, i) => (LIVE.includes(piece.stuff) && !litHere(piece, plan.rooms) ? [i] : []));
  return {
    room: writeRoom(room),
    // Many a small room has no space for the bench that was chosen: it is told as one without, and keeps its light.
    colours: tracedColours(benchesOf(plan).length > 0 ? options : { ...options, bench: "none" }, blinds),
    ...(outside.length > 0 ? { outside } : {}),
    ...(blinds ? { through: tracedThrough(options) } : {}),
    ...(mirrors.floor || mirrors.ceiling ? { mirrors } : {}),
    ...(mirrors.floor ? { coated: COATED } : {}),
    ...(baked.length > 0 ? { baked } : {}),
  };
}

/** The same for a showroom's own works and look. Null: there is nothing to light. */
export const lightJob = (works: readonly Shape[], choices: RoomChoices): LightJob | null => (works.length > 0 ? jobOf(works, choices) : null);
