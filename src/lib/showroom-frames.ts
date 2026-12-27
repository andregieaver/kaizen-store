/**
 * Which frame each work of a showroom hangs in where the owner chose *As it suits each work* (D1080, `ShowroomLook.frames`). Pure. The server asks here for the page and for the light's job, and
 * *Customise* inside the room as the choice is made; a visitor's browser is handed the answer (`ShowroomWork.frame`) and never loads this.
 */
import { hungSize, type ShowroomWork } from "./showroom";
import type { ShowroomLook } from "./showroom-choices";
import { framesFor } from "./showroom/framing";
import type { Made } from "./showroom/made";
import type { GivenFrame } from "./showroom/options";

/** What of a work its frame goes by. */
export type FramedWork = Pick<ShowroomWork, "id" | "size" | "aspect"> & { /** What its product says of how it is made, where it says anything. */ made?: Made };

/**
 * The frame that suits each work, by its product's id; empty in a room with one frame for all. Asked with all the works of the page, also those only some shoppers are shown: what hangs beside a work
 * counts, and a work has the same frame for everyone.
 */
export function suitedFrames(look: ShowroomLook | undefined, works: readonly FramedWork[], sideCm?: number): Record<string, Exclude<GivenFrame, null>> {
  if (look?.frames !== "suited") return {};
  const frames = framesFor(works.map(({ id, made, size, aspect }) => ({ id, made, ...hungSize(size, aspect, sideCm) })));
  return Object.fromEntries(works.map((work, i) => [work.id, frames[i] ?? "canvas"]));
}
