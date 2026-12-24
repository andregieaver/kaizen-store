// The oak slats of a passage as they are made and hung (D1080). They come glued to black felt in panels two feet broad, and each panel was sawn
// from boards of its own and oiled by itself: where two meet the tone jumps and the gap is a hair too wide or too narrow. Within a panel no slat is quite
// like the one beside it. What is each slat's own is worked out here once, so that the same slat looks the same from near, from afar, in a mirror and to every visitor.

import { REVEAL } from "./options";
import type { Pair, Triple } from "./options";
import { add, INSIDE, long, SLAT, times } from "./solid";
import type { Sheet } from "./solid";

/** How many slats a panel has. */
export const PANEL = 12;
/** How many of the first panel's were sawn off, on the left, on the right and overhead: a fitter begins where he likes. */
const BEGINS = [2, 4, 0];
/** How far a panel is off its place at most, and a slat on it, to either side; how far a slat stands out or back, and one in fourteen that has come loose; and how far its top is aside of its foot. In metres. */
export const OFF = { panel: 0.0012, own: 0.0005, out: 0.0003, loose: 0.0017, lean: 0.0009 };
/** The strips of solid oak that hide where the panels end stand so far before the slats, with a joint so wide to the plaster, and those on the sides reach from so far over the floor to so far under the slats overhead. */
export const STRIP = { out: 0.002, joint: 0.0025, foot: 0.002, head: 0.006 };
/** The parts of a slat in the list of pieces: its face and its two flanks, on the left, on the right and overhead. */
const PARTS = 9;

export interface OwnSlat {
  /** How much lighter, and how much redder or greyer, it is than the lining on the whole. */
  tone: Triple;
  /** A chance number for all else, and which of its panel's slats it is. */
  luck: number;
  inPanel: number;
  /** How far up it has a knot (along from the left overhead), and how broad the pale wood from under the bark is along its edge; below nothing where it has none. In metres. */
  knot: number;
  sapwood: number;
  /** Where its two edges are, from the middle of its place; how far it stands out of the lining's face; and how far its top is aside of its foot. */
  edges: Pair;
  out: number;
  lean: number;
}

/** A chance number for the k-th slat of a side and for one use, the same on every device. */
function luck(side: number, k: number, use: number): number {
  let h = Math.imul(side + 1, 374761393) ^ Math.imul(k + 7, 668265263) ^ Math.imul(use + 3, 1274126177);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

/**
 * Of so many slats a side: those on the left, on the right and overhead. On the whole a side is neither lighter nor darker than its light was worked out with.
 * spare: how much room is left between the last slat and the plaster at each end. The strip that hides it is one with that slat.
 */
export function ownSlats(count: number, spare: number): OwnSlat[][] {
  return BEGINS.map((off, side) => {
    const slats = Array.from({ length: count }, (_, k): OwnSlat => {
      const panel = 1000 + Math.floor((k + off) / PANEL);
      const [light, hue, moved] = [0, 1, 2].map((use) => 2 * luck(side, panel, use) - 1);
      const [own, other, aside, out, lean] = [0, 1, 7, 8, 9].map((use) => 2 * luck(side, k, use) - 1);
      const end = k === 0 ? -1 : k === count - 1 ? 1 : 0;
      // Most differ by a little, one in ten by a lot: dark as heartwood, or pale. The strips at the ends are from another tree.
      const level = (1 + 0.08 * light) * (1 + own * (0.1 + 0.14 * own ** 4)) * (end ? 1.14 : 1);
      const warm = 0.03 * hue + 0.035 * other;
      const by = OFF.panel * moved + OFF.own * aside, wide = SLAT.wide / 2, more = Math.max(spare - STRIP.joint, 0);
      return {
        tone: [level * (1 + warm), level, level * (1 - 1.7 * warm)],
        luck: luck(side, k, 2),
        inPanel: (k + off) % PANEL,
        knot: luck(side, k, 3) < 0.055 ? 0.3 + 1.9 * luck(side, k, 4) : -9,
        sapwood: luck(side, k, 5) < 0.13 ? 0.006 + 0.008 * luck(side, k, 6) : -1,
        edges: end ? [-wide - (end < 0 ? more : 0), wide + (end > 0 ? more : 0)] : [by - wide, by + wide],
        out: end ? STRIP.out : luck(side, k, 10) < 0.07 ? OFF.loose : OFF.out * out,
        lean: end ? 0 : OFF.lean * lean,
      };
    });
    const mean = [0, 1, 2].map((c) => slats.reduce((sum, { tone }) => sum + tone[c], 0) / count);
    return slats.map((slat) => ({ ...slat, tone: slat.tone.map((v, c) => v / mean[c]) as Triple }));
  });
}

/** What is each slat's own in a room of these pieces, or nothing where it has no slats. */
export function slatsIn(pieces: readonly Pick<Sheet, "stuff" | "o" | "u" | "v">[]): OwnSlat[][] | null {
  const slats = pieces.filter(({ stuff }) => stuff === "slat"), cloth = pieces.find(({ stuff }) => stuff === "felt");
  if (!cloth || slats.length === 0) return null;
  const middle = ({ o, u, v }: Pick<Sheet, "o" | "u" | "v">) => o[2] + (u[2] + v[2]) / 2;
  // The cloth runs from doorway to doorway, and the slats stand in the middle of it.
  const [first, all] = [middle(slats[0]), middle(cloth)];
  return ownSlats(slats.length / PARTS, Math.abs(cloth.u[2] + cloth.v[2]) / 2 + INSIDE - REVEAL - Math.abs(first - all) - SLAT.wide / 2);
}

/**
 * The pieces as the fitter left them. The room is reckoned, and its light traced, with every slat plumb, in line and as far from the next as all are; drawn, each has its own edges, stands out or back by a hair
 * and leans a little, and the last at each end is one with the strip that closes the lining. What its light misses by is a millimetre or two.
 */
export function asHung<P extends Pick<Sheet, "stuff" | "o" | "u" | "v" | "at">>(pieces: readonly P[]): readonly P[] {
  const own = slatsIn(pieces);
  if (!own) return pieces;
  const slats = pieces.filter(({ stuff }) => stuff === "slat"), count = own[0].length, high = slats[6].o[1];
  let i = -1;
  return pieces.map((piece) => {
    if (piece.stuff !== "slat") return piece;
    i += 1;
    const [k, lies] = [Math.floor(i / PARTS), Math.floor((i % PARTS) / 3)];
    const { edges, out, lean } = own[lies][k], up = lies === 2 ? 0 : 1, strip = (k === 0 || k === count - 1) && up === 1;
    const face = slats[k * PARTS + lies * 3], [from, to] = [face.o, add(add(face.o, face.u), face.v)];
    const [foot, top, middle] = [Math.min(from[up], to[up]), Math.max(from[up], to[up]), (from[2] + to[2]) / 2];
    const placed = (p: Triple): Triple => {
      const far = (p[up] - foot) / (top - foot), z = middle + edges[p[2] < middle ? 0 : 1] + lean * (far - 0.5);
      if (lies === 2) return [p[0], p[1] - out, z];
      return [p[0] + (lies === 0 ? out : -out), strip ? STRIP.foot + far * (high - STRIP.head - STRIP.foot) : p[1], z];
    };
    const o = placed(piece.o), [u, v] = [piece.u, piece.v].map((edge) => add(placed(add(piece.o, edge)), times(o, -1)));
    return { ...piece, o, u, v, at: [piece.at[0], piece.at[1], (piece.at[2] * long(u)) / long(piece.u), (piece.at[3] * long(v)) / long(piece.v)] };
  });
}
