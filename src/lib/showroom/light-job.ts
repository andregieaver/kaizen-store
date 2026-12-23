// The room a showroom is, as its light is traced (D1080): worked out by the server from the same works and choices the browser opens the
// room with (`opening.ts`), so the light it gets back fits what the browser builds. Pure, and without three.js.

import { litRoom, writeRoom } from "./light-map";
import type { WrittenRoom } from "./light-map";
import { hangingOf, hungWorks, openingOptions } from "./opening";
import type { RoomChoices, RoomWork, Triple } from "./options";
import { photoDraws, tracedColours } from "./photo-look";
import type { Stuff } from "./solid";
import { solidRoom } from "./solid";

export interface LightJob { room: WrittenRoom; colours: Partial<Record<Stuff, Triple>> }

/** What the tracer is asked for a room: its sheets and lamps, and what colour each stuff throws back. Null: this look does not draw it. */
export function lightJob(works: readonly Pick<RoomWork, "width" | "height" | "bare">[], choices: RoomChoices): LightJob | null {
  if (works.length === 0) return null;
  const options = openingOptions({ works, options: choices });
  if (!photoDraws(options)) return null;
  const { shown, items } = hungWorks(works, options);
  const plan = hangingOf(items, options);
  return {
    room: writeRoom(litRoom(solidRoom(plan, shown.map(({ width, height, bare }) => ({ width, height, bare: bare === true })), options))),
    colours: tracedColours(options),
  };
}
