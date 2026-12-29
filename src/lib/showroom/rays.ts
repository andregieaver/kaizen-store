// The room as a graphics card can ask it "what lies that way?" (D1080): its pieces sorted into boxes within boxes, written into a small
// picture of numbers that the photoreal look's shader reads (`photo-shaders.ts`). A ray opens only the boxes it goes through, so a
// reflection asks after a dozen of the room's two thousand pieces. Pure arithmetic, no three.js.

import { cross, dot, long, SLAT, SLOT, STUFFS, times } from "./solid";
import type { LitRoom, Piece } from "./light-map";
import type { Triple } from "./options";
import { PARTS, slatsAmong, slatsIn } from "./slats";
import { HUNG_DOTS, lightPlace } from "./straight";
import type { DrawnPiece } from "./straight";

/** How wide the picture is, in dots. */
export const RAY_WIDTH = 1024;
/** Dots a box takes, and a piece. */
export const BOX_DOTS = 2;
export const PIECE_DOTS = 6;
/** Pieces that are left together in one box. */
const LEAF = 2;

export interface Rays {
  /** Two dots a box: its lower corner and where what is in it starts, its upper corner and how many pieces that is (0: two more boxes). */
  boxes: Float32Array<ArrayBuffer>;
  /** Six dots a piece: its corner and what it is, its two measuring vectors, its pattern's place, its place on the light, and the lamps and works it has to do with. */
  pieces: Float32Array<ArrayBuffer>;
  boxRows: number;
  pieceRows: number;
  /** Where each of the pieces lies among them, for they are sorted. */
  places: Int32Array;
  /** How deep the boxes lie in one another. */
  deep: number;
}


/** What tells how far along its two edges a place on a piece is: the place, from its corner, times each. */
export function measuring(piece: Pick<Piece, "u" | "v">): [Triple, Triple] {
  const n = cross(piece.u, piece.v);
  const nn = dot(n, n);
  return [times(cross(piece.v, n), 1 / nn), times(cross(n, piece.u), 1 / nn)];
}

interface Held { piece: DrawnPiece; i: number; low: Triple; high: Triple; middle: Triple }
const empty = (): [Triple, Triple] => [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
function widen(box: [Triple, Triple], low: Triple, high: Triple) {
  for (let i = 0; i < 3; i += 1) {
    box[0][i] = Math.min(box[0][i], low[i]);
    box[1][i] = Math.max(box[1][i], high[i]);
  }
}
function outside([low, high]: [Triple, Triple]) {
  const [x, y, z] = [high[0] - low[0], high[1] - low[1], high[2] - low[2]];
  return x < 0 ? 0 : x * y + y * z + z * x;
}

/** Of a tint one is so many steps. */
export const TINTS = 511;
/** The colour that gold or metal mirrors in, in the number that tells whether a piece is a rectangle: how much of the red and of the blue there is beside the green, ten bits each above that one. */
export const tinted = ([r, g, b]: Triple): number => 2 * Math.round(Math.min(2, r / g) * TINTS) + 2048 * Math.round(Math.min(2, b / g) * TINTS);

/** The pieces a ray can meet, sorted. */
export function raysOf(pieces: readonly DrawnPiece[]): Rays {
  const held = pieces.map((piece, i): Held => {
    const box = empty();
    for (const [s, t] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const at = [0, 1, 2].map((i) => piece.o[i] + piece.u[i] * s + piece.v[i] * t) as Triple;
      widen(box, at, at);
    }
    return { piece, i, low: box[0], high: box[1], middle: [0, 1, 2].map((i) => (box[0][i] + box[1][i]) / 2) as Triple };
  });
  const boxes: number[][] = [[]];
  const order: Held[] = [];
  let deep = 0;
  // A box is split where the two halves are smallest for what they hold, tried at sixteen places each way.
  const split = (index: number, inside: Held[], depth: number) => {
    deep = Math.max(deep, depth);
    const whole = empty();
    const spread = empty();
    for (const one of inside) {
      widen(whole, one.low, one.high);
      widen(spread, one.middle, one.middle);
    }
    let best = { cost: outside(whole) * inside.length, axis: -1, at: 0 };
    if (inside.length > 1) {
      for (let axis = 0; axis < 3; axis += 1) {
        const [from, wide] = [spread[0][axis], spread[1][axis] - spread[0][axis]];
        if (wide < 1e-6) continue;
        const places = 16;
        const bins = Array.from({ length: places }, () => ({ count: 0, box: empty() }));
        for (const one of inside) {
          const bin = bins[Math.min(places - 1, Math.floor(((one.middle[axis] - from) / wide) * places))];
          bin.count += 1;
          widen(bin.box, one.low, one.high);
        }
        for (let cut = 1; cut < places; cut += 1) {
          const [left, right] = [empty(), empty()];
          let [a, b] = [0, 0];
          bins.forEach((bin, i) => {
            if (bin.count === 0) return;
            widen(i < cut ? left : right, bin.box[0], bin.box[1]);
            if (i < cut) a += bin.count;
            else b += bin.count;
          });
          const cost = outside(left) * a + outside(right) * b + outside(whole) * 0.6;
          if (a > 0 && b > 0 && (cost < best.cost || (best.axis < 0 && inside.length > LEAF))) best = { cost, axis, at: from + (cut / places) * wide };
        }
      }
    }
    let [left, right]: [Held[], Held[]] = [[], []];
    if (best.axis >= 0) {
      left = inside.filter((one) => one.middle[best.axis] < best.at);
      right = inside.filter((one) => one.middle[best.axis] >= best.at);
    } else if (inside.length > 4) {
      // Pieces with one middle: any halves will do.
      [left, right] = [inside.slice(0, inside.length >> 1), inside.slice(inside.length >> 1)];
    }
    if (left.length === 0 || right.length === 0) {
      boxes[index] = [...whole[0], order.length, ...whole[1], inside.length];
      order.push(...inside);
      return;
    }
    const first = boxes.length;
    boxes.push([], []);
    boxes[index] = [...whole[0], first, ...whole[1], 0];
    split(first, left, depth + 1);
    split(first + 1, right, depth + 1);
  };
  split(0, held, 1);

  const rowsFor = (dots: number) => Math.max(1, Math.ceil(dots / RAY_WIDTH));
  const boxRows = rowsFor(boxes.length * BOX_DOTS);
  // A piece's dots lie in one row.
  const across = Math.floor(RAY_WIDTH / PIECE_DOTS);
  const pieceRows = Math.max(1, Math.ceil(order.length / across));
  const made: Rays = { boxes: new Float32Array(boxRows * RAY_WIDTH * 4), pieces: new Float32Array(pieceRows * RAY_WIDTH * 4), boxRows, pieceRows, places: new Int32Array(order.length), deep };
  made.boxes.set(boxes.flat());
  order.forEach(({ piece, i: first }, i) => {
    const [s, t] = measuring(piece);
    made.places[first] = i;
    made.pieces.set([...piece.o, STUFFS.indexOf(piece.stuff) + 64 * (piece.work + 1), ...s, piece.hole, ...t, (piece.rect ? 1 : 0) + (piece.tint ?? 0), ...piece.at, ...piece.lit, ...piece.near], (Math.floor(i / across) * RAY_WIDTH + (i % across) * PIECE_DOTS) * 4);
  });
  return made;
}

/** How many rows of numbers are kept of the passage's slats. */
export const FAR_ROWS = 15;
/** Where the light of each of the passage's slats lies, for when they are seen from so far that several meet in one dot, and what is each one's own. */
export interface FarSlats {
  /** A dot for each slat, in nine rows: its front and its two flanks, on the left and on the right, and of the boards across the two mouths, which are the first and the last. In each where its light starts,
   *  in its middle, and how far it is to its end. Then three rows of each one's own tone and chance number, before whose point stands how high it is put together, in centimetres; and three of its pale edge,
   *  how far its middle is off its place, half its breadth and that joint in metres (slats.ts). */
  values: Float32Array<ArrayBuffer>;
  count: number;
  /** The first slat's middle, half the passage's width between them, and its height. */
  first: number;
  half: number;
  high: number;
}

/** How far down a flank its light is read: one sees no more of it than the next slat lets one, and behind that it falls off fast. */
const DOWN = 0.2;

export function farSlats(room: Pick<LitRoom, "pieces" | "size">): FarSlats | null {
  const oak = room.pieces.filter((piece) => piece.stuff === "slat"), count = slatsAmong(oak);
  if (count === 0) return null;
  const values = new Float32Array(count * FAR_ROWS * 4);
  oak.forEach(({ rect, o, u, v }, i) => {
    // After the slats comes the rest of the jambs: of that the boards across, for their edges' sake.
    const [k, row] = i < count * PARTS ? [Math.floor(i / PARTS), i % PARTS] : [i < (count + 1) * PARTS ? 0 : count - 1, (i % PARTS) + 6];
    if (row > 8) return;
    const [x, y, w, h] = lightPlace(rect!, room.size);
    const lies = long(u) > long(v), [way, short] = lies ? [u, v] : [v, u];
    // From the floor up, and overhead from the left to the right.
    const [start, go] = way[0] + way[1] > 0 ? [0, 1] : [1, -1];
    const down = row > 5 || Math.abs(short[0]) < 1e-6 ? 0.5 : Math.abs(o[0]) < Math.abs(o[0] + short[0]) ? DOWN : 1 - DOWN;
    values.set(lies ? [x + start * w, y + down * h, go * w, 0] : [x + down * w, y + start * h, 0, go * h], (row * count + k) * 4);
  });
  slatsIn(room.pieces)!.forEach((side, lies) =>
    side.forEach(({ tone, luck, joint, sapwood, edges: [a, b] }, k) => {
      values.set([...tone, joint > 0 ? 100 * joint : luck], ((9 + lies) * count + k) * 4);
      values.set([sapwood, (a + b) / 2, (b - a) / 2, joint], ((12 + lies) * count + k) * 4);
    }),
  );
  // The first of all is a jamb, broader than the slats, and stands before them: so what these have in common is told by the second.
  const { o, u, v } = oak[PARTS];
  return { values, count, first: o[2] + (u[2] + v[2]) / 2 - SLAT.wide - SLAT.gap, half: -o[0], high: Math.max(o[1], o[1] + u[1] + v[1]) - SLOT.top };
}

/** The rows of the picture of numbers: first those with a column for each lamp and the work it lights (`hungNumbers`), then those with one for each slat of the passage, the boxes, and the pieces. */
export const SLAT_ROW = HUNG_DOTS;
export const BOX_ROW = SLAT_ROW + FAR_ROWS;
/**
 * All that is told in numbers is one picture. A graphics card has places for sixteen in a program, and a room with a garden, a mirror and slats in its passage has use for each of them:
 * with three pictures of numbers the program that follows the rays at rest asked for seventeen, and no phone and no Mac makes such a one.
 */
export function numbersOf(hung: Float32Array, slats: FarSlats | null, rays: Rays): Float32Array<ArrayBuffer> {
  const values = new Float32Array((BOX_ROW + rays.boxRows + rays.pieceRows) * RAY_WIDTH * 4);
  for (let i = 0; i < hung.length; i += 4) values.set(hung.subarray(i, i + 4), ((i / 4) % HUNG_DOTS) * RAY_WIDTH * 4 + Math.floor(i / 4 / HUNG_DOTS) * 4);
  if (slats) for (let row = 0; row < FAR_ROWS; row += 1) values.set(slats.values.subarray(row * slats.count * 4, (row + 1) * slats.count * 4), (SLAT_ROW + row) * RAY_WIDTH * 4);
  values.set(rays.boxes, BOX_ROW * RAY_WIDTH * 4);
  values.set(rays.pieces, (BOX_ROW + rays.boxRows) * RAY_WIDTH * 4);
  return values;
}
