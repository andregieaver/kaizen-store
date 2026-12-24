// Nobody hangs a picture quite straight (D1080). The room is reckoned, and its light traced, with every work plumb and flat to its wall. Drawn,
// it hangs as somebody left it: turned by a hair, and its top a little further off the wall than its foot, and no label is stuck on at quite
// the height of the next. The light on them stays that of the straight ones: what it misses by is a millimetre or two.

import type { Pair, Triple } from "./options";
import { dot } from "./solid";
import type { HungBox, Stuff } from "./solid";

/** A work is turned by up to this much either way, and a label, which is stuck on by eye, by a little more: in radians. */
export const TURNED = { work: 0.007, card: 0.0065 };
/** But no corner of a work is further from its place than this, in metres: who hangs a large one uses two hooks and a level. */
export const ASIDE = 0.0035;
/** For each metre of its height a work's top stands so much further off the wall than its foot, at most, and a tall one's no more than `TOP`. And one hangs so much further off its wall than another. */
export const LEANS = 0.0035;
export const TOP = 0.004;
export const OFF = 0.0015;
/** And so far a label is off its place, up or down and to either side, at most. */
export const BY_EYE = 0.004;

const HANGS: readonly Stuff[] = ["frame", "mount", "work", "side", "card"];
/** A number from 0 to 1, always the same one for this work. `k` tells what it is for. */
const lot = (i: number, k: number): number => {
  const v = Math.sin((i + 1) * 91.7 + k * 47.3) * 43758.5453;
  return v - Math.floor(v);
};

/** Where the label is stuck on, to its work's right and up: its own shadow has to go with it. */
export const stuckOn = ({ card }: Pick<HungBox, "card">, index: number): Pair => [card[0] + BY_EYE * (2 * lot(index, 4) - 1), card[1] + BY_EYE * (2 * lot(index, 5) - 1)];

/** How far a corner of a piece of a work is drawn from where the room was reckoned with it. */
export function byHand(work: HungBox, index: number, stuff: Stuff, corner: Triple): Triple {
  if (!HANGS.includes(stuff)) return [0, 0, 0];
  const { at, x, half, card } = work, label = stuff === "card";
  const [mx, my] = label ? card : [0, 0], [bx, by] = label ? stuckOn(work, index) : [0, 0];
  const from: Triple = [corner[0] - at[0], corner[1] - at[1], corner[2] - at[2]];
  const [along, up] = [dot(from, x) - mx, from[1] - my];
  const turn = (2 * lot(index, label ? 2 : 1) - 1) * (label ? TURNED.card : Math.min(TURNED.work, ASIDE / Math.hypot(...half)));
  const [aside, out] = [bx - mx - up * turn, label ? 0 : ((up + half[1]) / (2 * half[1])) * Math.min(2 * half[1] * LEANS, TOP) * (0.3 + 0.7 * lot(index, 3)) + OFF * lot(index, 6)];
  return [x[0] * aside - x[2] * out, by - my + along * turn, x[2] * aside + x[0] * out];
}
