// The oak slats of a passage as they are made and hung (D1080). They come glued to black felt in panels two feet broad, and each panel was sawn
// from boards of its own and oiled by itself: where two meet the tone jumps and the gap is a hair too wide or too narrow. Within a panel no slat is quite
// like the one beside it. What is each slat's own is worked out here once, so that the same slat looks the same from near, from afar, in a mirror and to every visitor.

import type { Pair, Triple } from "./options";
import { HALVES } from "./glsl/flanks";
import type { Piece } from "./light-map";
import { add, SLAT, times } from "./solid";
import type { Sheet } from "./solid";

/** How many slats a panel has. */
export const PANEL = 12;
/** How many of the first panel's were sawn off, on the left and on the right: a fitter begins where he likes. The third is of the boards across the two mouths, which are no panel. */
const BEGINS = [2, 4, 0];
/** How much shorter than its place a panel is made, for a fitter leaves a joint open rather than have two of them press; how far a panel is off its place at most, and a slat on it, to either side; how far a slat stands out or back, and one in six that was glued badly or has come loose; how much further out than the other one of
 * its edges is, for none was glued quite flat; how far its top is aside of its foot; how much broader or narrower one was planed; and how much too long or too short a panel was sawn, and half as much askew. In metres. */
export const OFF = { short: 0.002, panel: 0.0007, own: 0.0008, out: 0.0004, loose: 0.0015, turn: 0.0009, lean: 0.0013, broad: 0.0007, sawn: 0.0028 };
/** One slat in so many was put together from two lengths, which meet between these two heights; the upper one is of another board, and so much darker or lighter at most (`ownOak` in wood.ts). */
export const JOINT = { one: 5, from: 0.45, to: 2.15, off: 0.16 };
/** The boards of the two jambs, at the second room's mouth and at the first's: how much lighter each is than the lining, on the left, on the right and across, and how much redder. No two are from one tree. */
const BOARDS: Pair[][] = [[[1.06, 0.012], [0.97, -0.01], [1.02, 0]], [[0.96, -0.012], [1.08, 0.014], [1.01, 0.004]]];
/** The parts of a slat in the list of pieces: its face and its two flanks, on the left and on the right. After the last slat comes what is left of the jambs at the two mouths, for each as many parts: the
 * board across with its two edges, and all three boards' outer sides. */
export const PARTS = 6;

export interface OwnSlat {
  /** How much lighter, and how much redder or greyer, it is than the lining on the whole. */
  tone: Triple;
  /** A chance number for all else, and which of its panel's slats it is. */
  luck: number;
  inPanel: number;
  /** How broad the pale wood from under the bark is along its edge, in metres; below nothing where it has none. */
  sapwood: number;
  /** How high up it two lengths of wood meet; nothing where it is of one piece. In centimetres it ends in the slat's chance number, which so goes to the shader with it. */
  joint: number;
  /** Where its two edges are, from the middle of its place; how far it stands out from where its light was worked out, and its second edge further than its first; how far its top is aside of its foot; and how much
   *  higher than there its foot and its top are. */
  edges: Pair;
  out: number;
  turn: number;
  lean: number;
  ends: Pair;
}

/** A chance number for the k-th slat of a side and for one use, the same on every device. */
function luck(side: number, k: number, use: number): number {
  let h = Math.imul(side + 1, 374761393) ^ Math.imul(k + 7, 668265263) ^ Math.imul(use + 3, 1274126177);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

/**
 * Of so many slats a side: those on the left and on the right; and as many again, of which only the first and the last are there, the boards across the two mouths. On the whole a side is neither lighter nor darker than its light was worked out with.
 * more: how much broader the first and the last are, which are the jambs at the two mouths.
 */
export function ownSlats(count: number, more: number): OwnSlat[][] {
  return BEGINS.map((off, side) => {
    const slats = Array.from({ length: count }, (_, k): OwnSlat => {
      const panel = 1000 + Math.floor((k + off) / PANEL);
      const [light, hue, moved] = [0, 1, 2].map((use) => 2 * luck(side, panel, use) - 1);
      const [own, other, aside, out, lean] = [0, 1, 7, 8, 9].map((use) => 2 * luck(side, k, use) - 1);
      const end = k === 0 ? -1 : k === count - 1 ? 1 : 0;
      // The panels were oiled on different days, and each is of a tree of its own. In one, most slats differ by a little and one in ten by a lot: dark and brown as heartwood, or pale. (On a wall of battens in a photograph one was, on the mean, an
      // eighth lighter or darker than the next.) A few had to be replaced, and are new: paler than the others and greyer, for no light has tanned them yet.
      const fresh = luck(side, k, 13) < 0.05 ? 1 : 0, board = BOARDS[k === 0 ? 0 : 1][side];
      const level = end ? board[0] : (1 + 0.13 * light) * (1 + own * (0.09 + 0.12 * own ** 4)) * (1 + 0.15 * fresh);
      const warm = end ? board[1] : 0.04 * hue + 0.015 * other - 0.05 * own ** 3 - 0.06 * fresh;
      const by = OFF.panel * moved + OFF.own * aside - OFF.short * (((k + off) % PANEL) / (PANEL - 1) - 0.5), wide = SLAT.wide / 2, planed = wide + (OFF.broad / 2) * (2 * luck(side, k, 19) - 1);
      const two = !end && luck(side, k, 3) < 1 / JOINT.one, chance = luck(side, k, 2), inPanel = (k + off) % PANEL;
      const [foot, top] = [14, 15].map((use) => OFF.sawn * (2 * luck(side, panel, use) - 1 + (2 * luck(side, panel, use + 2) - 1) * (inPanel / (PANEL - 1) - 0.5)) + 0.6 * OFF.own * (2 * luck(side, k, use) - 1));
      return {
        tone: [level * (1 + warm), level, level * (1 - 1.7 * warm)],
        luck: end ? 0.4 + 0.2 * chance : chance,
        inPanel,
        sapwood: !end && !two && luck(side, k, 5) < 0.13 ? 0.006 + 0.008 * luck(side, k, 6) : -1,
        joint: two ? (Math.floor(100 * (JOINT.from + (JOINT.to - JOINT.from) * luck(side, k, 4))) + chance) / 100 : 0,
        edges: end ? [-wide - (end < 0 ? more : 0), wide + (end > 0 ? more : 0)] : [by - planed, by + planed],
        out: end ? 0 : luck(side, k, 10) < 1 / 6 ? OFF.loose * (luck(side, k, 12) < 0.6 ? 1 : -1) : OFF.out * out,
        turn: end ? 0 : OFF.turn * (2 * luck(side, k, 18) - 1),
        lean: end ? 0 : OFF.lean * lean,
        ends: end ? [0, 0] : [foot, top],
      };
    });
    const mean = [0, 1, 2].map((c) => slats.reduce((sum, { tone }) => sum + tone[c], 0) / count);
    return slats.map((slat) => ({ ...slat, tone: slat.tone.map((v, c) => v / mean[c]) as Triple }));
  });
}

/** How many slats a side has in a room of these pieces of oak, with the jambs at both ends. */
export const slatsAmong = (oak: readonly unknown[]) => Math.max(oak.length / PARTS - 2, 0);

/** What is each slat's own in a room of these pieces, or nothing where it has no slats. */
export function slatsIn(pieces: readonly Pick<Sheet, "stuff" | "u" | "v">[]): OwnSlat[][] | null {
  const oak = pieces.filter(({ stuff }) => stuff === "slat");
  return oak.length === 0 ? null : ownSlats(slatsAmong(oak), Math.abs(oak[0].u[2] + oak[0].v[2]) - SLAT.wide);
}

/**
 * The pieces as the fitter left them. The room is reckoned, and its light traced, with every slat plumb, in line, as long and as far from the next as all are; drawn, each has its own edges, stands out or back by a
 * hair and leans a little, and no panel ends quite where the next one does. What its light misses by is a few millimetres. The jambs are joiner's work, and stay.
 */
export function asHung<P extends Pick<Sheet, "stuff" | "o" | "u" | "v">>(pieces: readonly P[]): readonly P[] {
  const own = slatsIn(pieces);
  if (!own) return pieces;
  const oak = pieces.filter(({ stuff }) => stuff === "slat"), count = own[0].length;
  let i = -1;
  return pieces.map((piece) => {
    if (piece.stuff !== "slat") return piece;
    i += 1;
    const k = Math.floor(i / PARTS), lies = Math.floor((i % PARTS) / 3);
    if (k === 0 || k >= count - 1) return piece;
    const { edges, out, turn, lean, ends } = own[lies][k], { o: from, u, v } = oak[k * PARTS + lies * 3], to = add(add(from, u), v);
    const [foot, high, middle] = [Math.min(from[1], to[1]), Math.abs(to[1] - from[1]), (from[2] + to[2]) / 2];
    const placed = ([x, y, z]: Triple): Triple => [x + (lies === 0 ? 1 : -1) * (out + (z < middle ? -0.5 : 0.5) * turn), y + ends[y < foot + high / 2 ? 0 : 1], middle + edges[z < middle ? 0 : 1] + lean * ((y - foot) / high - 0.5)];
    const o = placed(piece.o), beside = (edge: Triple) => add(placed(add(piece.o, edge)), times(o, -1));
    return { ...piece, o, u: beside(piece.u), v: beside(piece.v) };
  });
}

/**
 * The flanks of the slats as they lie on a sheet of light `side` samples wide, for `FLANK_VERTEX`: two triangles for each. Of every corner: where its column of the flank is read under the middle and over it, the
 * same on the slat's front, and how far up the slat it lies. The jambs are deeper, and their light has no step.
 */
export function flanksOf(pieces: readonly Pick<Piece, "stuff" | "u" | "v" | "rect">[], side: number) {
  const oak = pieces.filter(({ stuff }) => stuff === "slat"), count = slatsAmong(oak);
  const position: number[] = [], own: number[] = [], front: number[] = [], up: number[] = [];
  // From the floor up: along which edge of its rectangle a piece runs so, and from which end. The outermost samples lie on a piece's edges, half a sample inside.
  const runs = ({ u, v, rect }: (typeof oak)[number]) => {
    const long_ = Math.abs(u[1]) > Math.abs(v[1]), [x, y, w, h] = rect!, back = (long_ ? u[1] : v[1]) < 0, [from, many] = long_ ? [x, w] : [y, h];
    return { long_, x, y, w, h, at: (share: number) => (from + 0.5 + (back ? 1 - share : share) * (many - 1)) / side, share: (place: number) => ((s) => (back ? 1 - s : s))((place - from - 0.5) / (many - 1)) };
  };
  for (let i = PARTS; i < (count - 1) * PARTS; i += 1) {
    if (i % 3 === 0 || !oak[i].rect) continue;
    const flank = runs(oak[i]), face = runs(oak[i - (i % 3)]), { x, y, w, h, long_ } = flank;
    const middle = (face.long_ ? face.y + face.h / 2 : face.x + face.w / 2) / side;
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) {
      const [px, py] = [x + a * w, y + b * h];
      position.push((2 * px) / side - 1, (2 * py) / side - 1, 0);
      for (const share of [HALVES.under, HALVES.over]) {
        own.push(...(long_ ? [flank.at(share), py / side] : [px / side, flank.at(share)]));
        front.push(...(face.long_ ? [face.at(share), middle] : [middle, face.at(share)]));
      }
      up.push(flank.share(long_ ? px : py));
    }
  }
  return { position: new Float32Array(position), own: new Float32Array(own), front: new Float32Array(front), up: new Float32Array(up) };
}
