// What a room has that many have none of (D1080). A visitor's computer has to translate every word of the look's graphics programs before it
// shows anything, and Direct3D and Metal write a function out in each place it is called from: so a room's programs hold only what is in it,
// and what of a room needs less than the rest has programs of its own.

import { facing } from "./light-map";
import type { Piece } from "./light-map";
import { LAID } from "./photo-look";
import { FLOORS } from "./options";
import type { FloorKey } from "./options";
import type { Stuff } from "./solid";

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
export type Group = "walls" | "ceiling" | "floor" | "gap" | "things" | "pane" | "shiny" | "glazed" | "rest";
const GROUPS: Partial<Record<Stuff, Group>> = { wall: "walls", ceiling: "walls", floor: "floor", gap: "gap", pane: "pane", lacquer: "shiny", window: "shiny" };
/** How high a room's ceiling hangs: nothing of its plaster that faces the floor lies higher. */
export const ceilingOf = (pieces: readonly Pick<Piece, "stuff" | "o" | "u" | "v">[]): number => Math.max(...pieces.filter((piece) => piece.stuff === "ceiling" && facing(piece)[1] < -0.5).map(({ o }) => o[1]));
/** The group a piece belongs to, by how high the ceiling hangs. */
export function groupOf(piece: Pick<Piece, "stuff" | "work" | "o" | "u" | "v">, high: number): Group {
  if (piece.work >= 0) return piece.stuff === "work" || piece.stuff === "mount" ? "glazed" : "rest";
  if (piece.stuff === "ceiling" && facing(piece)[1] < -0.5 && piece.o[1] > high - 0.002) return "ceiling";
  return GROUPS[piece.stuff] ?? "things";
}

/** A program's own words, beside those of its room; null: nothing is drawn. */
type Paint = readonly string[] | null;
/**
 * What a group is drawn with: `walked` on a walk, `early` until that is made, `still` at rest. With all that is `early` the look comes on, so it
 * is another only where a much shorter program can show the group without what is mirrored in it.
 */
export function paintsOf(group: Group): Record<"early" | "walked" | "still", Paint> {
  const own = group === "glazed" || group === "rest" ? ["WORK"] : [];
  return { early: own, walked: own, still: [...own, "STILL"] };
}
export const wordsOf = (kind: Words, paint: readonly string[]): Words => ({ ...kind, ...Object.fromEntries(paint.map((word) => [word, 1])) });

/**
 * The programs a room takes, by what is there with them: first the look, then what the room mirrors, and last its pictures at rest. None is
 * made twice. Only a dull floor has a small picture of what it mirrors (`DULL`).
 */
export function lotsOf(kind: Words, groups: readonly Group[]): Words[][] {
  const paints = groups.map(paintsOf);
  const dull = FLOORS[LAID[kind.LAID]].mirror ? [] : [["DULL"]];
  const made = new Set<string>();
  const fresh = (paint: Paint): paint is readonly string[] => paint !== null && !made.has(paint.join()) && Boolean(made.add(paint.join()));
  return [paints.map(({ early }) => early), [...paints.map(({ walked }) => walked), ...dull], paints.map(({ still }) => still)].map((lot) => lot.filter(fresh).map((paint) => wordsOf(kind, paint)));
}
