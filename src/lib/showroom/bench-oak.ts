// The oak bench as a visitor sees it (D1080): two thick boards on two upright slabs. The light, the rays and every mirror know it as a few flat pieces (`buildOakBench` in `solid.ts`), and
// flat pieces with sharp edges are what gave it away as a model. So in the picture itself every edge of it is rounded as a hand rounds it, no board is quite straight, and it has a program of
// its own (`glsl/bench-oak.ts`), in the light those pieces have. Pure arithmetic, no three.js.

import type { Shape, Stand } from "./bench";
import type { Pair, Triple } from "./options";
import { OAK_BENCH } from "./solid";

/** The four things a bench is made of, as the light counts them: its boards, left and right, and its slabs. The middle of each, and half of what it measures: across the bench, up and along it. */
export const TIMBER: { middle: Triple; half: Triple }[] = (() => {
  const { half: [a, b], high, thick, air, stand, under } = OAK_BENCH;
  const [wide, tall] = [(a - air / 2) / 2, (high - thick) / 2];
  return [
    ...[-1, 1].map((s) => ({ middle: [s * (air / 2 + wide), high - thick / 2, 0] as Triple, half: [wide, thick / 2, b] as Triple })),
    ...[-1, 1].map((s) => ({ middle: [0, tall, s * stand] as Triple, half: [a - under, tall, thick / 2] as Triple })),
  ];
})();

/** A number between 0 and 1 that goes smoothly from one whole place to the next, another line of them for each `row`. */
function drift(row: number, at: number): number {
  const lot = (i: number) => {
    const x = Math.sin(row * 127.1 + i * 311.7 + 4.2) * 43758.5453;
    return x - Math.floor(x);
  };
  const [i, t] = [Math.floor(at), at - Math.floor(at)];
  return lot(i) + (lot(i + 1) - lot(i)) * t * t * (3 - 2 * t);
}
/** How far an edge is rounded there: sanded by hand and rubbed ever since, one place has lost more than the next, and here and there something has knocked a bit off. `edge`: one of a thing's four long ones. */
function rounded(part: number, edge: number, along: number): number {
  const row = 4 * part + edge, knock = Math.max(0, drift(row + 50, 23 * along) - 0.82) / 0.18;
  return OAK_BENCH.round * (0.5 + 1.1 * drift(row, 5 * along) + 0.7 * knock);
}
/** How far no board is straight: it has bent as it dried, a millimetre or so between the slabs and the other way beyond them. */
function bent(part: number, along: number): Pair {
  if (part > 1) return [0, 0];
  const [x, y, twice] = part ? [0.0007, -0.0011, 0.0005] : [-0.0009, 0.0013, -0.0006], at = along / OAK_BENCH.stand;
  return [x * (1 - at * at), y * (1 - at * at) + twice * at * (1 - at * at)];
}

/** One bench, its middle on the floor at 0: across it, up, and along it. `on`: where on the bench a place would be, were its edges sharp and flat. */
export function oakShape(): Shape {
  const shape: Shape = { place: [], normal: [], on: [], index: [] };
  /** Round one edge, over the flat and round the other: how far the face has turned there, and how far along the flat it is. */
  const steps = (flat: number): Pair[] => [
    ...[-1, -0.67, -0.33].map((turn): Pair => [turn, -1]), ...Array.from({ length: flat + 1 }, (_, i): Pair => [0, (2 * i) / flat - 1]), ...[0.33, 0.67, 1].map((turn): Pair => [turn, 1]),
  ];
  TIMBER.forEach(({ middle, half }, part) => {
    // The way its grain runs: a board's along the bench, a slab's up.
    const long = part < 2 ? 2 : 1, [one, two] = [0, 1, 2].filter((axis) => axis !== long);
    const flat = (axis: number) => steps(axis === long ? (part < 2 ? 56 : 14) : 1);
    for (let axis = 0; axis < 3; axis += 1) for (const side of [-1, 1]) {
      const [b, c] = [(axis + 1) % 3, (axis + 2) % 3];
      const first = shape.place.length / 3, [down, over] = [flat(b), flat(c)];
      for (const [s, to] of down) for (const [t, by] of over) {
        const n: Triple = [0, 0, 0], at: Triple = [0, 0, 0];
        n[axis] = side;
        n[b] = Math.tan((s * Math.PI) / 4);
        n[c] = Math.tan((t * Math.PI) / 4);
        const far = Math.hypot(...n);
        at[axis] = side;
        at[b] = to;
        at[c] = by;
        const round = rounded(part, (at[one] > 0 ? 1 : 0) + (at[two] > 0 ? 2 : 0), at[long] * half[long]);
        const p = at.map((x, i) => middle[i] + x * (half[i] - round) + (round * n[i]) / far), [aside, up] = bent(part, p[2]);
        shape.on.push(...p);
        shape.place.push(p[0] + aside, p[1] + up, p[2]);
        shape.normal.push(...n.map((x) => x / far));
      }
      const wide = over.length;
      for (let row = 0; row < down.length - 1; row += 1) for (let k = 0; k < wide - 1; k += 1) {
        const [p, q, r, s] = [0, 1, wide, wide + 1].map((d) => first + row * wide + k + d);
        // b, c and the axis are a right-handed three: which way round is out goes by the side.
        shape.index.push(...(side > 0 ? [p, r, s, p, s, q] : [p, s, r, p, q, s]));
      }
    }
  });
  return shape;
}
/** The first corner of each of the four things, and how many there are of all. */
export const CORNERS = TIMBER.map((_, part) => {
  const count = (long: number, flat: number) => [0, 1, 2].reduce((sum, axis) => sum + 2 * [(axis + 1) % 3, (axis + 2) % 3].reduce((n, way) => n * ((way === long ? flat : 1) + 7), 1), 0);
  return TIMBER.slice(0, part).reduce((sum, _, i) => sum + (i < 2 ? count(2, 56) : count(1, 14)), 0);
});

/** Six sides of each board and four of each slab. What a slab has no side for lies in the dark under the boards. */
export const OAK: Stand = { seats: 2 * 6 + 2 * 4, lit: [[0, 1, 2, 3, 4, 5], [6, 7, 8, 9, 10, 11], [12, 13, 2, 2, 14, 15], [16, 17, 2, 2, 18, 19]] };
