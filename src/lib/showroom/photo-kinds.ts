// What a room has that many have none of (D1080). A visitor's computer has to translate every word of the look's graphics programs before it
// shows anything, and Direct3D and Metal write a function out in each place it is called from: so a room's programs hold only what is in it,
// and what of a room needs less than the rest has programs of its own.

import { DULL_FROM } from "./glsl/dull";
import { FRAMES } from "./hanging";
import { facing } from "./light-map";
import type { Piece } from "./light-map";
import { LAID, madeOf, photoLook } from "./photo-look";
import { FLOORS } from "./options";
import type { FloorKey, RoomOptions, Triple } from "./options";
import { JOINT, LEDGE } from "./solid";
import type { Stuff } from "./solid";
import type { DrawnPiece } from "./straight";

/** The words a program is made with (`#ifdef` in `photo-shaders.ts`). */
export type Words = Record<string, number>;

const PARTS: Record<string, Stuff> = { BENCHES: "seat", SLATS: "slat", LACQUER: "lacquer", BLINDS: "blind" };

/** The words all of a room's programs are made with: by its pieces, by the floor that lies in it, and by whether it has a mirror or a garden. */
export function kindsOf(pieces: readonly Pick<Piece, "stuff">[], room: { floor: FloorKey; mirrors: boolean; garden: boolean }): Words {
  const has = new Set(pieces.map(({ stuff }) => stuff));
  return {
    LAID: LAID.indexOf(room.floor),
    ...Object.fromEntries(Object.entries(PARTS).flatMap(([word, stuff]) => (has.has(stuff) ? [[word, 1]] : []))),
    ...(room.mirrors ? { MIRRORS: 1 } : {}),
    ...(room.garden ? { GARDEN: 1 } : {}),
  };
}

/**
 * What of a room is drawn by itself, each with a program that knows no more than it needs. The flat ceiling is one because it can be a mirror: the
 * wells in it and the ledge under it cannot, and go with the walls. A work is two: what lies behind its glass, and the rest of it.
 */
export type Group = "walls" | "feet" | "ceiling" | "floor" | "gap" | "things" | "pane" | "shiny" | "glazed" | "rest";
const GROUPS: Partial<Record<Stuff, Group>> = { wall: "walls", ceiling: "walls", floor: "floor", gap: "gap", pane: "pane", lacquer: "shiny", window: "shiny" };
/** How high a room's ceiling hangs: nothing of its plaster that faces the floor lies higher. */
export const ceilingOf = (pieces: readonly Pick<Piece, "stuff" | "o" | "u" | "v">[]): number => Math.max(...pieces.filter((piece) => piece.stuff === "ceiling" && facing(piece)[1] < -0.5).map(({ o }) => o[1]));
/** The group a piece belongs to, by how high the ceiling hangs. */
export function groupOf(piece: Pick<Piece, "stuff" | "work" | "o" | "u" | "v">, high: number): Group {
  if (piece.work >= 0) return piece.stuff === "work" || piece.stuff === "mount" ? "glazed" : "rest";
  if (piece.stuff === "ceiling" && facing(piece)[1] < -0.5 && piece.o[1] > high - 0.002) return "ceiling";
  return GROUPS[piece.stuff] ?? "things";
}

/**
 * The joint at the foot of a wall is a dark line a finger's breadth high, a little way in behind the plaster. On a walk it is no more than a share of a dot, and the program of the
 * wall tells that by where the dot lies. So there the wall is drawn down to the floor, in the light of its lowest edge, and the joint itself (`gap`) at rest alone.
 */
export function feetOf(pieces: readonly DrawnPiece[]): DrawnPiece[] {
  return pieces
    .filter(({ stuff, work, o, u, v }) => stuff === "wall" && work < 0 && u[1] === 0 && v[1] > 0 && Math.abs(o[1] - JOINT.high) < 1e-4)
    .map((piece) => ({ ...piece, o: [piece.o[0], 0, piece.o[2]], v: [0, JOINT.high, 0], at: [piece.at[0], piece.at[1] - JOINT.high, piece.at[2], JOINT.high], lit: [piece.lit[0], piece.lit[1], piece.lit[2], 0] }));
}

/**
 * The floor goes on into that joint, as far as its back: whoever stands in the room looks down on it there, and without it into nothing. It is a finger's breadth of floor in the light
 * the floor has at its edge, so the tracer need not know of it. Drawn at rest alone. How deep in a place of it lies is told by `at`, along or across, whichever way the joint runs.
 */
export function solesOf(pieces: readonly DrawnPiece[]): DrawnPiece[] {
  const backs = pieces.filter(({ stuff, work, u, v }) => stuff === "gap" && work < 0 && u[1] === 0 && Math.abs(v[1] - JOINT.high) < 1e-4);
  return pieces.filter(({ stuff }) => stuff === "floor").flatMap((floor) =>
    backs.flatMap((back): DrawnPiece[] => {
      const n = facing(back);
      // across: the axis one goes in by; along: the one the joint runs by. The floor's own sides lie along x and then along z.
      const [across, along] = Math.abs(n[0]) > 0.5 ? [0, 2] : [2, 0];
      const side = (axis: number) => (axis === 0 ? floor.u[0] : floor.v[2]);
      const share = (axis: number, x: number) => (x - floor.o[axis]) / side(axis);
      const end = share(across, back.o[across] + n[across] * JOINT.deep);
      const last = Math.round(end);
      const [from, to] = [back.o[along], back.o[along] + back.u[along]].map((x) => Math.min(1, Math.max(0, share(along, x)))).sort((a, b) => a - b);
      if (Math.abs(end - last) > 1e-4 || (last !== 0 && last !== 1) || to - from < 1e-3) return [];
      const way = Math.sign(side(across)) * JOINT.deep;
      // A hair lower than the floor: beside a doorway that reaches in under the wall by itself.
      const o: Triple = [0, -0.0002, 0];
      const at: DrawnPiece["lit"] = [0, 0, 0, 0];
      const lit: DrawnPiece["lit"] = [...floor.lit];
      o[across] = floor.o[across] + side(across) * last - (last ? 0 : way);
      o[along] = floor.o[along] + side(along) * from;
      const [i, j] = across === 0 ? [0, 1] : [1, 0];
      at[i] = last ? 0 : JOINT.deep;
      at[i + 2] = last ? JOINT.deep : -JOINT.deep;
      lit[i] += lit[i + 2] * last;
      lit[i + 2] = 0;
      lit[j] += lit[j + 2] * from;
      lit[j + 2] *= to - from;
      const [u, v]: [Triple, Triple] = across === 0 ? [[way, 0, 0], [0, 0, side(2) * (to - from)]] : [[side(0) * (to - from), 0, 0], [0, 0, way]];
      return [{ ...floor, stuff: "gap", o, u, v, at, lit }];
    }),
  );
}

/** So far out from a wall the strips on its ledge light the ceiling in full. */
const COVED = 0.2;
/**
 * The strips' own housing keeps their light off the last hand's breadth of the ceiling before the wall, where it fades over several dots. In the corner itself the ceiling is then just as
 * light as the wall, so nobody saw an edge there, and the cove looked like the corner of a cushion. No housing in a real cove does that: so the ceiling is cut there, and what lies nearer
 * to a wall with a ledge has the light of the cut. The edge is as sharp as the pieces are, and the stored light stays as it is.
 */
export function covedOf(pieces: readonly DrawnPiece[]): DrawnPiece[] {
  const high = ceilingOf(pieces);
  // The walls that have a ledge, by the band of wall over it: a wall of glass has none.
  const bands = pieces.filter(({ stuff, work, o, u, v }) => stuff === "wall" && work < 0 && u[1] === 0 && Math.abs(v[1] - LEDGE.under) < 1e-4 && Math.abs(o[1] + v[1] - high) < 1e-3);
  const walled = (axis: 0 | 2, x: number, from: number, to: number) => bands.some(({ o, u }) => {
    const along = 2 - axis;
    const [a, b] = [o[along], o[along] + u[along]].sort((p, q) => p - q);
    return Math.abs(u[axis]) < 1e-6 && Math.abs(o[axis] - x) < 2e-3 && Math.min(b, to) - Math.max(a, from) > 0.01;
  });
  return pieces.flatMap((piece): DrawnPiece[] => {
    if (groupOf(piece, high) !== "ceiling" || piece.hole >= 0) return [piece];
    // Where each of its two sides is cut, and the place its light is taken from at either end of every part.
    const cuts = ([[piece.u, piece.v], [piece.v, piece.u]] as const).map(([side, other]) => {
      const axis = Math.abs(side[0]) > 0.5 * Math.hypot(...side) ? 0 : 2;
      const across = 2 - axis;
      const [from, to] = [piece.o[across], piece.o[across] + other[across]].sort((a, b) => a - b);
      const share = COVED / Math.abs(side[axis]);
      const [first, last] = [0, 1].map((end) => share < 0.45 && walled(axis, piece.o[axis] + side[axis] * end, from, to));
      const whole = [first ? share : 0, last ? 1 - share : 1];
      return [...(first ? [[0, share, share, share]] : []), [whole[0], whole[1], whole[0], whole[1]], ...(last ? [[1 - share, 1, 1 - share, 1 - share]] : [])];
    });
    return cuts[0].flatMap(([s0, s1, a0, a1]) => cuts[1].map(([t0, t1, b0, b1]): DrawnPiece => {
      const part = ([x, y, w, h]: DrawnPiece["lit"], [p0, p1, q0, q1]: readonly number[]): DrawnPiece["lit"] => [x + w * p0, y + h * q0, w * (p1 - p0), h * (q1 - q0)];
      return {
        ...piece,
        o: piece.o.map((x, k) => x + piece.u[k] * s0 + piece.v[k] * t0) as Triple,
        u: piece.u.map((x) => x * (s1 - s0)) as Triple,
        v: piece.v.map((x) => x * (t1 - t0)) as Triple,
        at: part(piece.at, [s0, s1, t0, t1]),
        lit: part(piece.lit, [a0, a1, b0, b1]),
      };
    }));
  });
}

/**
 * What a visitor sees the room in while they walk: in a mirror, or in what is only so smooth that it shows more than the light around it. From
 * each dot of it goes a ray, and the programs that follow one take Direct3D's compiler ten times as long as the others.
 */
export type Rays = Partial<Record<Group, "mirror" | "shine">>;
/** Paint that is smoother than this can shine as if it were wet somewhere: it is nowhere quite as rough as it is on the whole (`glsl/paint.ts`). */
const SHINES = 0.47;
export function raysIn(options: RoomOptions): Rays {
  const { wall, ceiling, floor } = madeOf(options);
  const rays: Rays = { shiny: "mirror" };
  // The ledge under the ceiling and the sides of the roof's wells are drawn with the walls, and painted as the ceiling is.
  if (Math.min(wall.rough, ceiling.rough) < SHINES) rays.walls = "shine";
  if (wall.rough < SHINES) rays.feet = "shine";
  if (options.ceiling === "mirror") rays.ceiling = "mirror";
  else if (ceiling.rough < SHINES) rays.ceiling = "shine";
  if (FLOORS[options.floor].mirror) rays.floor = "mirror";
  else if (floor.rough < DULL_FROM) rays.floor = "shine";
  // By day the glass in the roof is brighter than all it could mirror.
  if (photoLook(options).sun[1] <= 0) rays.pane = "mirror";
  if (options.surface === "glass" && FRAMES[options.frames].bar > 0) rays.glazed = "mirror";
  return rays;
}

/** A kind of room: the words all of its programs are made with, and what of it follows rays. */
export interface Kind { words: Words; rays: Rays }

/** A program's own words, beside those of its room; null: nothing is drawn. */
type Paint = readonly string[] | null;
/**
 * What a group is drawn with: `walked` on a walk, `early` until that is made, `still` at rest. With all that is `early` the look comes on, so it
 * is another only where a much shorter program can show the group without what is mirrored in it. A mirror floor or ceiling has none: it is
 * half the room, and the look waits for it.
 */
export function paintsOf(group: Group, { rays }: Kind): Record<"early" | "walked" | "still", Paint> {
  const own = OWN[group];
  if (!own) return { early: null, walked: null, still: ["STILL"] };
  const [matt, sent] = [[own, "MATT"], rays[group] === "mirror" && own !== "WORK" ? ["GLOSS"] : [own]];
  return {
    early: rays[group] === "mirror" && (group === "floor" || group === "ceiling") ? sent : matt,
    walked: rays[group] ? sent : matt,
    still: group === "feet" ? null : own === "WORK" ? [own, "STILL"] : ["STILL"],
  };
}
/** The word that says what of a room a program draws (`photo-shaders.ts`). The joint at the foot of the walls is not drawn on a walk. */
const OWN: Record<Group, "WALLS" | "GROUND" | "THINGS" | "WORK" | null> = { walls: "WALLS", feet: "WALLS", ceiling: "WALLS", floor: "GROUND", gap: null, things: "THINGS", pane: "THINGS", shiny: "THINGS", glazed: "WORK", rest: "WORK" };
export const wordsOf = ({ words }: Kind, paint: readonly string[]): Words => ({ ...words, ...Object.fromEntries(paint.map((word) => [word, 1])) });

/**
 * The programs a room takes, by what is there with them: first the look, then what the room mirrors, and last its pictures at rest. None is
 * made twice. Only a dull floor has a small picture of what it mirrors (`DULL`).
 */
export function lotsOf(kind: Kind, groups: readonly Group[]): Words[][] {
  const paints = groups.map((group) => paintsOf(group, kind));
  const dull = kind.rays.floor ? [] : [["DULL"]];
  const made = new Set<string>();
  const fresh = (paint: Paint): paint is readonly string[] => paint !== null && !made.has(paint.join()) && Boolean(made.add(paint.join()));
  return [paints.map(({ early }) => early), [...dull, ...paints.map(({ walked }) => walked)], paints.map(({ still }) => still)].map((lot) => lot.filter(fresh).map((paint) => wordsOf(kind, paint)));
}
