// The leather bench as a visitor sees it (D1080; the oak one is in `bench-oak.ts`): a long cushion of black leather, sewn down in squares and buttoned where the seams cross, in a flat
// edge of steel on four round legs. It is a bench of our own: no maker's has these measures, squares and feet. The light, the rays and every mirror know it as a few flat pieces (`buildBench` in `solid.ts`), and flat
// pieces are what gave it away as a model. So in the picture itself it is drawn as round as it is, with a program of its own
// (`glsl/bench.ts`), in the light those pieces have. How the leather lies between its seams is in a small picture (`bench.webp`): a sheet of
// it, cut a little too large, was sewn down over foam and left to settle (`services/light/leather`). Pure arithmetic, no three.js.

import type { Triple } from "./options";
import { measuring } from "./rays";
import { BENCH, dot } from "./solid";
import type { DrawnPiece } from "./straight";

/** The top of the cushion: half its sheet of leather, how round the corners are, and the cord that is sewn in along its edge: how thick that is, and how far under the crown. */
export const TOP = { half: [0.24, 0.788], round: 0.042, cord: 0.004, under: 0.0305 } as const;
/** A button: half its breadth, how high it is domed, and how far under the crown it sits. */
export const BUTTON = { half: 0.0085, dome: 0.0045, under: 0.0265 } as const;
/** What a corner of the mesh is part of. Each leg has a number of its own, and so has the glide under it. */
export const PARTS = { top: 0, side: 1, cord: 2, button: 3, edge: 4, leg: 5, glide: 9 } as const;
/** Where the picture of the leather is read: finest along the seams, where it turns. */
const CUTS = [0, 0.025, 0.06, 0.12, 0.25, 0.5, 0.75, 0.88, 0.94, 0.975];
/** How far a glide lifts a leg off the floor. */
export const GLIDE = 0.005;
/** How far the face of the steel edge is rounded forward. */
const ROUNDED = 0.005;

export interface Shape { place: number[]; normal: number[]; on: number[]; index: number[] }
/** A sheet of corners in rows. Which way round its triangles go is told by the way they face. */
function lay(shape: Shape, rows: number, across: number, at: (row: number, k: number) => [Triple, Triple, Triple]) {
  const first = shape.place.length / 3;
  const all = Array.from({ length: rows * across }, (_, i) => at(Math.floor(i / across), i % across));
  for (const [place, normal, on] of all) {
    shape.place.push(...place);
    shape.normal.push(...normal);
    shape.on.push(...on);
  }
  for (let i = 0; i < (rows - 1) * across; i += 1) {
    if (i % across === across - 1) continue;
    const [a, b, c, d] = [i, i + 1, i + across, i + across + 1];
    const [p, q, r] = [all[a][0], all[d][0], all[b][0]].map(([x, y, z], k, [o]) => (k === 0 ? [x, y, z] : [x - o[0], y - o[1], z - o[2]]) as Triple);
    const s = [0, 1, 2].map((k) => all[c][0][k] - p[k]) as Triple;
    const turn = (u: Triple, v: Triple): Triple => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const n = [0, 1, 2].map((k) => all[a][1][k] + all[b][1][k] + all[c][1][k] + all[d][1][k]) as Triple;
    const out = dot(turn(r, q), n) + dot(turn(q, s), n) > 0;
    for (const k of out ? [a, b, d, a, d, c] : [a, d, b, a, c, d]) shape.index.push(first + k);
  }
}
interface Edge { x: number; z: number; out: [number, number]; along: number }
interface Way { whole: number; corners: number[]; at: (along: number) => Edge }
/** The way round a rectangle with round corners: how long it is, where on it the middles of its corners lie, and what is at a place so far along it: where that is, and which way is out. */
function wayRound([a, b]: readonly [number, number], round: number): Way {
  const arc = (Math.PI / 2) * round;
  // From corner to corner: it starts at the one where x and z are greatest, and goes across the end, down the long side, back across the other end and up again.
  const runs = [a, b, a, b].map((half) => 2 * (half - round));
  const starts = runs.map((_, k) => runs.slice(0, k).reduce((sum, run) => sum + arc + run, 0));
  const whole = starts[3] + arc + runs[3];
  return {
    whole,
    corners: starts.map((start) => start + arc / 2),
    at: (along) => {
      const on = Math.min(Math.max(along, 0), whole);
      const k = starts.findLastIndex((start) => on >= start);
      const [bent, straight] = [Math.min(on - starts[k], arc), Math.max(0, on - starts[k] - arc)];
      const turn = k * (Math.PI / 2) + bent / round;
      const out: [number, number] = [Math.cos(turn), Math.sin(turn)];
      const [sx, sz] = [k === 0 || k === 3 ? 1 : -1, k < 2 ? 1 : -1];
      return { x: sx * (a - round) + round * out[0] - out[1] * straight, z: sz * (b - round) + round * out[1] + out[0] * straight, out, along: on };
    },
  };
}
/** The places on such a way where a mesh has its corners: so many on each bend, on the straight no two further apart than `each`, and `more`. */
function placesOn({ whole, corners, at }: Way, round: number, steps: number, each: number, more: readonly number[] = []): Edge[] {
  const arc = (Math.PI / 2) * round;
  const all = [0, whole, ...more.map((on) => ((on % whole) + whole) % whole)];
  corners.forEach((middle, k) => {
    for (let i = 0; i <= steps; i += 1) all.push(middle + arc * (i / steps - 0.5));
    const [from, to] = [middle + arc / 2, k < 3 ? corners[k + 1] - arc / 2 : whole];
    const parts = Math.max(1, Math.ceil((to - from) / each));
    for (let i = 1; i < parts; i += 1) all.push(from + ((to - from) * i) / parts);
  });
  all.sort((p, q) => p - q);
  return all.filter((on, i) => i === 0 || on - all[i - 1] > 1e-4).map(at);
}
/** The way round the cushion, along the cords in its two edges, and how high its side stands between them. */
const RIM = { half: [TOP.half[0] + TOP.cord - 0.001, TOP.half[1] + TOP.cord - 0.001] as const, round: TOP.round + TOP.cord };
const ROUND = wayRound(RIM.half, RIM.round);
const LOW = BENCH.high - BENCH.thick + TOP.cord;
const SIDE = BENCH.high - TOP.under - LOW;
/** Chance, told by a whole number and a second for what it is asked for: from 0 to 1. */
const lot = (i: number, what: number): number => {
  const v = Math.sin(127.1 * (i + 1) + 311.7 * (what + 1)) * 43758.5453;
  return v - Math.floor(v);
};
/** Where on that way a seam of the top ends: the k-th of a long side, or of an end of the bench. */
const endOf = (side: number, k: number): number => {
  const long = side % 2 === 1;
  const [half, many] = long ? [TOP.half[1], BENCH.squares[1]] : [TOP.half[0], BENCH.squares[0]];
  const place = ((2 * k) / many - 1) * half * (side < 2 ? -1 : 1);
  return ROUND.corners[side] + (Math.PI / 4) * RIM.round + (long ? RIM.half[1] : RIM.half[0]) - RIM.round + place;
};
/** Each of those seams pulls at the side below it: a soft fold that runs down from there, aslant, and is lost on the way. No two are as deep, or go as far. */
const FOLDS = [0, 1, 2, 3].flatMap((side) => Array.from({ length: BENCH.squares[side % 2] - 1 }, (_, k) => {
  const own = 20 * side + k;
  return { on: endOf(side, k + 1), deep: 0.0004 + 0.0026 * lot(own, 1) ** 1.6, slant: 0.7 * (lot(own, 2) - 0.5), far: 0.05 + 0.08 * lot(own, 3) };
}));
/** Where the strips of leather that make the side are sewn together: under the fourth and the ninth seam of each long side. */
export const SEAMS = [endOf(1, 4), endOf(1, 9), endOf(3, 4), endOf(3, 9)] as const;
/** The corner that everybody brushes against, on the same way round. */
export const RUBBED = ROUND.corners[1];
/** How far it is from one place on that way to another, the shorter way. */
const apart = (from: number, to: number) => from - to - ROUND.whole * Math.round((from - to) / ROUND.whole);
/** Up and down so many times on the way round the cushion (`round`: how far that has come, from 0 to 1), and never twice alike. */
const wave = (round: number, times: number, k: number) => Math.sin(2 * Math.PI * times * round + 1.7 * k + 1.1 * Math.sin(2 * Math.PI * Math.round(times / 2.3) * round + k));
/** How far the leather of the side stands out between its two cords, `on` along the way round and `t` of the way up: it is full of foam, so it is round like a barrel, and no hand stuffs that quite evenly. */
const swells = (on: number, t: number): number => {
  const [round, full, down] = [on / ROUND.whole, Math.sin(Math.PI * t), (1 - t) * SIDE];
  let out = 0.0155 * full ** 0.85 + full * (0.0012 * wave(round, 5, 1 + 0.5 * t) + 0.0006 * wave(round, 13, 2 - t)) - 0.0006;
  for (const fold of FOLDS) {
    const wide = 0.007 + 0.17 * down;
    const off = apart(on, fold.on + fold.slant * down) / wide;
    if (Math.abs(off) < 3) out -= fold.deep * Math.exp(-off * off - (down / fold.far) ** 2);
  }
  for (const seam of SEAMS) out -= 0.0014 * Math.exp(-((apart(on, seam) / 0.007) ** 2));
  return out;
};
/** Nor is a cord sewn in quite straight: how far it lies too high, or too far out. */
const strays = (round: number, k: number): number => 0.0009 * wave(round, 11, k) + 0.0007 * wave(round, 29, k + 1);
/** A tube: for each place along it, where its middle is, the two ways across it, and how much thicker or thinner it is there. */
function tube(shape: Shape, half: number, sides: number, line: readonly { o: Triple; a: Triple; b: Triple; on: number; thick?: number }[], part: number) {
  lay(shape, line.length, sides + 1, (row, k) => {
    const { o, a, b, on, thick = 1 } = line[row];
    const [c, s] = [Math.cos((2 * Math.PI * k) / sides), Math.sin((2 * Math.PI * k) / sides)];
    const n = [0, 1, 2].map((i) => a[i] * c + b[i] * s) as Triple;
    return [o.map((v, i) => v + half * thick * n[i]) as Triple, n, [on, k / sides, part]];
  });
}

/** One bench, its middle on the floor at 0: across it, up, and along it. The leather's top is as flat as its picture finds it. `on`: where on its part, and which part that is. */
export function benchShape(): Shape {
  const shape: Shape = { place: [], normal: [], on: [], index: [] };
  const { half: [wide, long], high, thick, squares: [m, n], edge: tall, bar, inset, legs: [across, along], leg } = BENCH;
  const { half: [a, b], round, cord, under } = TOP;
  const cuts = (many: number) => [...Array.from({ length: many }, (_, i) => CUTS.map((t) => (i + t) / many)).flat(), 1];
  const [us, vs] = [cuts(m), cuts(n)];
  // A corner of the sheet is drawn in to the round of the cushion's own.
  const drawnIn = (x: number, z: number): [number, number] => {
    const [p, q] = [(Math.abs(x) - a + round) / round, (Math.abs(z) - b + round) / round];
    return p <= 0 || q <= 0 ? [x, z] : [Math.sign(x) * (a - round + round * p * Math.sqrt(1 - (q * q) / 2)), Math.sign(z) * (b - round + round * q * Math.sqrt(1 - (p * p) / 2))];
  };
  lay(shape, vs.length, us.length, (row, k) => {
    const [x, z] = drawnIn((2 * us[k] - 1) * a, (2 * vs[row] - 1) * b);
    return [[x, high, z], [0, 1, 0], [us[k], vs[row], PARTS.top]];
  });
  // The cord along its edge, the side, a second cord, and the leather turned in under it.
  const edge = placesOn(ROUND, RIM.round, 8, 0.02);
  const { whole } = ROUND;
  const cordAt = (y: number, k: number) =>
    tube(shape, cord, 8, edge.map(({ x, z, out, along: on }) => {
      const [up, off] = [strays(on / whole, k), 0.7 * strays(on / whole, k + 5)];
      return { o: [x + off * out[0], y + up, z + off * out[1]], a: [out[0], 0, out[1]], b: [0, 1, 0], on, thick: 1 + 0.09 * wave(on / whole, 61, k) + 0.07 * wave(on / whole, 97, k + 3) };
    }), PARTS.cord);
  cordAt(high - under, 4);
  cordAt(LOW, 9);
  // Closer together near the cords, where it turns.
  const ups = [0, 0.012, 0.035, 0.08, 0.15, 0.25, 0.38, 0.5, 0.62, 0.75, 0.85, 0.92, 0.965, 0.988, 1];
  // And closer together where a fold comes down.
  const sides = placesOn(ROUND, RIM.round, 8, 0.02, FOLDS.flatMap(({ on }) => [-0.012, -0.006, 0, 0.006, 0.012].map((off) => on + off)));
  lay(shape, sides.length, ups.length, (row, k) => {
    const { x, z, out, along: on } = sides[row];
    const t = ups[k];
    const swell = swells(on, t);
    const [lean, turn] = [(swells(on, Math.min(1, t + 0.004)) - swells(on, Math.max(0, t - 0.004))) / ((Math.min(1, t + 0.004) - Math.max(0, t - 0.004)) * SIDE), (swells(on + 0.002, t) - swells(on - 0.002, t)) / 0.004];
    const n: Triple = [out[0] + out[1] * turn, -lean, out[1] - out[0] * turn];
    const far = Math.hypot(...n);
    return [[x + swell * out[0], LOW + SIDE * t, z + swell * out[1]], [n[0] / far, n[1] / far, n[2] / far], [on, high - LOW - SIDE * t, PARTS.side]];
  });
  for (let i = 1; i < m; i += 1) {
    for (let j = 1; j < n; j += 1) {
      const [x, z] = [((2 * i) / m - 1) * a, ((2 * j) / n - 1) * b];
      lay(shape, 4, 11, (row, k) => {
        const [far, turn] = [row / 3, (2 * Math.PI * k) / 10];
        const up = Math.sqrt(1 - 0.92 * far * far);
        const [c, s] = [Math.cos(turn) * far, Math.sin(turn) * far];
        const size = Math.hypot(0.96 * far, up);
        return [[x + BUTTON.half * c, high - BUTTON.under + BUTTON.dome * up, z + BUTTON.half * s], [(0.96 * c) / size, up / size, (0.96 * s) / size], [c, s, PARTS.button]];
      });
    }
  }
  // The steel edge under it: a bar with a rounded face, bent round the corners. So it mirrors the wall along its upper half and the floor along its lower.
  const half = tall / 2;
  const face = [-75, -55, -35, -17, 0, 17, 35, 55, 75].map((deg): [number, number, number, number] => {
    const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
    const steep = Math.hypot(c / ROUNDED, s / half);
    return [ROUNDED * (c - 1), half * s, c / ROUNDED / steep, s / half / steep];
  });
  const bent: [number, number, number, number][] = [[-bar, -half, 0, -1], [-ROUNDED, -half, 0, -1], ...face, [-ROUNDED, half, 0, 1], [-bar, half, 0, 1]];
  const turned = round + cord - inset + 0.008;
  const rim = placesOn(wayRound([wide - inset, long - inset], turned), turned, 7, Infinity);
  lay(shape, rim.length, bent.length, (row, k) => {
    const [{ x, z, out, along: on }, [off, up, flat, rise]] = [rim[row], bent[k]];
    return [[x + off * out[0], high - thick - half + up, z + off * out[1]], [flat * out[0], rise, flat * out[1]], [on, up, PARTS.edge]];
  });
  [-across, across].forEach((x, i) => [-along, along].forEach((z, j) => {
    const upright = (from: number, to: number, half: number, part: number) => tube(shape, half, 20, [from, to].map((y) => ({ o: [x, y, z], a: [1, 0, 0], b: [0, 0, 1], on: y })), part + 2 * i + j);
    upright(GLIDE, high - thick - tall, leg, PARTS.leg);
    upright(0, GLIDE, 1.02 * leg, PARTS.glide);
  }));
  return shape;
}

/** Dots each face takes in the table of a bench's light: two to tell where on it a place is, and one for where it lies on the sheet of light. */
export const FACE_DOTS = 3;
/** What stands in for a bench in the light: how many of its pieces are its seat, which come first, and for each of its parts the piece whose light that has on its six sides, across, up and along. */
export interface Stand { seats: number; lit: readonly (readonly number[])[] }
/** The cushion, the steel edge, and the legs. What a part has no side for lies in the dark under the cushion. */
export const LEATHER: Stand = { seats: 6, lit: [[0, 1, 2, 3, 4, 5], [6, 7, 10, 2, 8, 9], ...[0, 1, 2, 3].map((leg) => [0, 1, -1, -1, 2, 3].map((side) => (side < 0 ? 10 : 11 + 4 * leg + side)))] };
/** For each bench a row: where on the sheet of light the light on each side of each part of it is found, and at its end that of the floor it stands on, which steel mirrors. */
export function benchLight(drawn: readonly DrawnPiece[], { seats, lit }: Stand): { values: Float32Array<ArrayBuffer>; rows: number; wide: number } {
  // The pieces of a bench come one after the other. A door's handle is of steel too, but no seat.
  const starts = drawn.flatMap(({ stuff }, i) => (stuff === "seat" ? [i] : [])).filter((_, i) => i % seats === 0);
  const [rows, wide] = [starts.length, (lit.length * 6 + 1) * FACE_DOTS];
  const values = new Float32Array(Math.max(1, rows) * wide * 4);
  const told = (piece: DrawnPiece) => measuring(piece).map((way) => [...way, -dot(way, piece.o)]);
  for (let row = 0; row < rows; row += 1) {
    const place = drawn[starts[row]].o;
    const under = drawn.find((piece) => piece.stuff === "floor" && told(piece).every(([x, y, z, off]) => Math.abs(x * place[0] + y * place[1] + z * place[2] + off - 0.5) <= 0.5));
    [...lit.flat().map((k) => drawn[starts[row] + k]), under].forEach((piece, i) => {
      if (!piece) return;
      const at = (row * wide + i * FACE_DOTS) * 4;
      told(piece).forEach((way, j) => values.set(way, at + 4 * j));
      values.set(piece.lit, at + 8);
    });
  }
  return { values, rows, wide };
}

/** How the picture of the leather is written: the steepest it leans, and how high it reaches over its crown and how far under it, in metres. */
const WRITTEN = { lean: 1.7, over: 0.006, under: 0.036 } as const;
/**
 * The picture of the leather, four grey ones beside one another, as numbers a graphics card can read between: how it leans across the bench and
 * along it, how high it lies over the crown, in metres, and how much of what is overhead it sees. `half`: a number as half as long a one.
 */
export function leatherOf(dots: Uint8ClampedArray, wide: number, high: number, half: (value: number) => number): { values: Uint16Array<ArrayBuffer>; wide: number } {
  const each = wide / 4;
  const values = new Uint16Array(each * high * 4);
  for (let y = 0; y < high; y += 1) {
    for (let x = 0; x < each; x += 1) {
      const told = (plane: number) => dots[(y * wide + plane * each + x) * 4] / 255;
      const lean = (plane: number) => (2 * told(plane) - 1) * WRITTEN.lean;
      values.set([lean(0), lean(1), told(2) * (WRITTEN.over + WRITTEN.under) - WRITTEN.under, told(3)].map(half), (y * each + x) * 4);
    }
  }
  return { values, wide: each };
}
