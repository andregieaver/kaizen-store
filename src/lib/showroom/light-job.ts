// The room a showroom is, as its light is traced (D1080): worked out by the server from the same works and choices the browser opens the
// room with (`opening.ts`), so the light it gets back fits what the browser builds. Pure, and without three.js.

import { litRoom, writeRoom } from "./light-map";
import type { WrittenRoom } from "./light-map";
import { hangingOf, hungWorks, openingOptions } from "./opening";
import type { RoomChoices, RoomWork, Triple } from "./options";
import { mirrorsOf, photoDraws, tracedColours } from "./photo-look";
import type { Mirrors } from "./photo-look";
import type { Stuff } from "./solid";
import { solidRoom } from "./solid";

/** `mirrors` is there only in a room that has one: any other room's job, and so the key its light is kept under, is what it was before mirrors were traced. */
export interface LightJob { room: WrittenRoom; colours: Partial<Record<Stuff, Triple>>; mirrors?: Mirrors }

type Shape = Pick<RoomWork, "width" | "height" | "bare">;

/** What the tracer is asked for a room: its sheets and lamps, and what colour each stuff throws back. */
export function jobOf(works: readonly Shape[], choices: RoomChoices): LightJob {
  const options = openingOptions({ works, options: choices });
  const { shown, items } = hungWorks(works, options);
  const plan = hangingOf(items, options);
  const mirrors = mirrorsOf(options);
  return {
    room: writeRoom(litRoom(solidRoom(plan, shown.map(({ width, height, bare }) => ({ width, height, bare: bare === true })), options))),
    colours: tracedColours(options),
    ...(mirrors.floor || mirrors.ceiling ? { mirrors } : {}),
  };
}

/** The same for a showroom's own works and look. Null: there is nothing to light, or the photoreal look does not draw such a room. */
export const lightJob = (works: readonly Shape[], choices: RoomChoices): LightJob | null =>
  works.length > 0 && photoDraws(openingOptions({ works, options: choices })) ? jobOf(works, choices) : null;
