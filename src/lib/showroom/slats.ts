// The oak slats of a passage as they are made and hung (D1080). They come glued to black felt in panels two feet broad, and each panel was sawn
// from boards of its own and oiled by itself: where two meet the tone jumps and the gap is a hair too wide. Within a panel no slat is quite like the one beside it.
// What is each slat's own is worked out here once, so that the same slat looks the same from near, from afar, in a mirror and to every visitor.

import type { Triple } from "./options";

/** How many slats a panel has. */
export const PANEL = 12;
/** How many of the first panel's were sawn off, on the left, on the right and overhead: a fitter begins where he likes. */
const BEGINS = [2, 4, 0];

export interface OwnSlat {
  /** How much lighter, and how much redder or greyer, it is than the lining on the whole. */
  tone: Triple;
  /** A chance number for all else, and which of its panel's slats it is. */
  luck: number;
  inPanel: number;
  /** How far up it has a knot (along from the left overhead), and how broad the pale wood from under the bark is along its edge; below nothing where it has none. In metres. */
  knot: number;
  sapwood: number;
}

/** A chance number for the k-th slat of a side and for one use, the same on every device. */
function luck(side: number, k: number, use: number): number {
  let h = Math.imul(side + 1, 374761393) ^ Math.imul(k + 7, 668265263) ^ Math.imul(use + 3, 1274126177);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

/** Of so many slats a side: those on the left, on the right and overhead. On the whole a side is neither lighter nor darker than its light was worked out with. */
export function ownSlats(count: number): OwnSlat[][] {
  return BEGINS.map((off, side) => {
    const slats = Array.from({ length: count }, (_, k): OwnSlat => {
      const panel = 1000 + Math.floor((k + off) / PANEL);
      const [light, hue, own, other] = [2 * luck(side, panel, 0) - 1, 2 * luck(side, panel, 1) - 1, 2 * luck(side, k, 0) - 1, 2 * luck(side, k, 1) - 1];
      // Most differ by a little, one in ten by a lot: dark as heartwood, or pale. The two at the ends are strips of solid oak that hide where the panels stop, from another tree.
      const end = k === 0 || k === count - 1;
      const level = (1 + 0.08 * light) * (1 + own * (0.1 + 0.14 * own ** 4)) * (end ? 1.14 : 1);
      const warm = 0.03 * hue + 0.035 * other;
      return {
        tone: [level * (1 + warm), level, level * (1 - 1.7 * warm)],
        luck: luck(side, k, 2),
        inPanel: (k + off) % PANEL,
        knot: luck(side, k, 3) < 0.09 ? 0.3 + 1.9 * luck(side, k, 4) : -9,
        sapwood: luck(side, k, 5) < 0.13 ? 0.006 + 0.008 * luck(side, k, 6) : -1,
      };
    });
    const mean = [0, 1, 2].map((c) => slats.reduce((sum, { tone }) => sum + tone[c], 0) / count);
    return slats.map((slat) => ({ ...slat, tone: slat.tone.map((v, c) => v / mean[c]) as Triple }));
  });
}
