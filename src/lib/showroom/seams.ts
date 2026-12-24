// Where the room's pieces meet, as they are drawn (D1080). A card counts a corner's place on a grid, so of two pieces that meet without sharing their corners each is made a hair larger than it
// is (OVER in `photo-shaders.ts`), or what lies behind them would show as a thread of light. Round an outer corner that hair stands out past the other piece, and is seen: on a walk the passage's
// upper edge was a row of dark dots that ran along it, and beside its jamb a line came and went. There the two end on the very same line, and need none. Pure arithmetic, no three.js.

import type { Piece } from "./light-map";
import type { Triple } from "./options";
import { cross, dot, long, times, unit } from "./solid";

type Shape = Pick<Piece, "o" | "u" | "v" | "hole">;
/** An edge that lies along one of the room's three ways: from where to where; which way its piece goes on from it, and faces; which piece that is, and which of its four sides. */
interface Edge {
  from: number;
  to: number;
  inward: Triple;
  n: Triple;
  of: number;
  side: number;
}

/** For each piece whether another goes on round an outer corner all along each of its sides: at the start and the end of `u`, and of `v`. */
export function outerCorners(pieces: readonly Shape[]): boolean[][] {
  const lines = new Map<string, Edge[]>();
  pieces.forEach(({ o, u, v, hole }, of) => {
    if (hole >= 0) return;
    const [n, across, up] = [cross(u, v), u, v].map(unit);
    const at = (s: number, t: number) => [0, 1, 2].map((k) => Math.round(1e4 * (o[k] + u[k] * s + v[k] * t)));
    const sides: [number[], number[], Triple][] = [[at(0, 0), at(0, 1), across], [at(1, 0), at(1, 1), times(across, -1)], [at(0, 0), at(1, 0), up], [at(0, 1), at(1, 1), times(up, -1)]];
    sides.forEach(([a, b, inward], side) => {
      const along = [0, 1, 2].filter((k) => a[k] !== b[k]);
      if (along.length !== 1) return;
      const [k] = along;
      const line = [k, ...a.filter((_, i) => i !== k)].join();
      const edge = { from: Math.min(a[k], b[k]), to: Math.max(a[k], b[k]), inward, n, of, side };
      if (!lines.get(line)?.push(edge)) lines.set(line, [edge]);
    });
  });
  const found = pieces.map(() => [false, false, false, false]);
  for (const edges of lines.values()) {
    for (const { from, to, inward, n, of, side } of edges) {
      const round = edges.filter((other) => other.of !== of && dot(n, other.inward) < -0.1 && dot(other.n, inward) < -0.1);
      found[of][side] = round.reduce((sum, other) => sum + Math.max(0, Math.min(to, other.to) - Math.max(from, other.from)), 0) > 0.9 * (to - from);
    }
  }
  return found;
}

/** A disc has as many corners as the tube it closes (solid.ts), and shares them. */
const RIM = 16;
/**
 * A piece in triangles: its corners, each by where it lies along the piece's two sides and by how much of a hair it reaches on along them; and three of those for each triangle. A disc used to be
 * cut out of a square, dot by dot. On a walk a dot half on its edge was left out whole then: round a lit lens single black dots jumped about, and light ones in the smoke detector.
 * `across` and `up`: where a sheet is cut along its two sides, for one that is not drawn quite flat or straight (`cutsOf` in `by-hand.ts`).
 */
export function trianglesOf({ u, v, hole }: Shape, outer: readonly boolean[], [across, up]: readonly [readonly number[], readonly number[]] = [[0, 1], [0, 1]]): { corners: [number, number, number, number][]; triangles: number[] } {
  if (hole < 0) {
    const hair = (side: Triple, end: number, first: number) => ((end === 0 || end === 1) && long(side) > 0.05 && !outer[first + end] ? 2 * end - 1 : 0), wide = across.length;
    return {
      corners: up.flatMap((t) => across.map((s): [number, number, number, number] => [s, t, hair(u, s, 0), hair(v, t, 2)])),
      triangles: up.slice(1).flatMap((_, j) => across.slice(1).flatMap((__, i) => [0, 1, wide + 1, 0, wide + 1, wide].map((k) => j * wide + i + k))),
    };
  }
  const turns = Array.from({ length: RIM }, (_, k) => (2 * Math.PI * k) / RIM);
  return {
    corners: turns.flatMap((turn) => [1, hole].map((r): [number, number, number, number] => [0.5 + (r * Math.cos(turn)) / 2, 0.5 + (r * Math.sin(turn)) / 2, 0, 0])),
    triangles: turns.flatMap((_, k) => [0, 2, 3, 0, 3, 1].map((i) => (2 * k + i) % (2 * RIM))),
  };
}
