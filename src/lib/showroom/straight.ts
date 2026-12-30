// What the browser has to know to work out the light that comes straight from the sun and the spots (D1080, `photo-shaders.ts`): which lamps
// reach each piece of the room and which works can stand in their way, so a dot on a wall asks after three lamps and not after thirty, and
// what the roof's glazing lets past of the sun. Pure arithmetic, no three.js.

import { ROUND } from "./glsl/round";
import type { HangingPlan, PlanRoom } from "./hanging";
import { facing } from "./light-map";
import type { LitRoom, Piece } from "./light-map";
import { PROUD, REVEAL, ROOFS, WELL_DEEP } from "./options";
import type { Pair, RoofKey, RoomBench, Triple } from "./options";
import { asHung } from "./slats";
import { beam, BENCH, benchPlace, cross, dot, HEAD, HEADS, long, roofOf } from "./solid";
import type { HungBox, Leaf, SpotLamp, Stuff } from "./solid";

/** What a spot's light falls straight on: walls, works and what is on the walls. Everywhere else that light is on the sheet, with the rest (`LIVE` in `services/light/trace.py`). */
export const LIVE: readonly Stuff[] = ["wall", "frame", "mount", "work", "side", "card", "plate"];
/** So little is taken off what a spot sends: where a work's middle gets 1 it is not seen, and nobody has to ask after a lamp that far off. */
export const LEAST = 0.003;
/** How far beside a work, and below it, its frame can throw a shadow on the wall. */
const SHADE = 0.16;
/** So many lamps, and so many works, fit in a piece's list. */
const LAMPS = 9;
const WORKS = 3;

type Four = [number, number, number, number];
/** A piece of the room as the browser draws it. */
export interface DrawnPiece extends Piece {
  /** Where its light lies on the sheet, as shares of it: its first sample's middle, and how far it is to its last. */
  lit: Four;
  /** The lamps that reach it, strongest first, and the works that can stand between: each by its place in the plan and one more, in eight bits, three to a number. */
  near: Four;
  /** Its number among the pieces a ray is asked against, once they are sorted (`raysOf`). */
  is?: number;
  /** The colour it mirrors in, of a frame that is gilded or of metal (`tinted` in rays.ts). */
  tint?: number;
}

/** Where a piece's light lies, as shares of the sheet: its first sample's middle, and how far it is to its last. */
export const lightPlace = ([x, y, w, h]: readonly number[], size: number): Four => [(x + 0.5) / size, (y + 0.5) / (size + ROUND), (w - 1) / size, (h - 1) / (size + ROUND)];

const minus = (a: Triple, b: Triple): Triple => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const on = (p: Pick<Piece, "o" | "u" | "v">, s: number, t: number): Triple => [p.o[0] + p.u[0] * s + p.v[0] * t, p.o[1] + p.u[1] * s + p.v[1] * t, p.o[2] + p.u[2] * s + p.v[2] * t];

type Room = Pick<PlanRoom, "cx" | "cz" | "x" | "z">;
/** A lamp lights its own room, and the plaster in its doorway. */
const inside = (one: Room, p: Triple) => Math.abs(p[0] - one.cx) < one.x / 2 + REVEAL + 0.01 && Math.abs(p[2] - one.cz) < one.z / 2 + REVEAL + 0.01;

/**
 * Whether the browser works out what the spots send straight to a piece. Not in a passage that is painted like the walls: it lies in neither room, and lamps of both shine into it past the edge of
 * its ceiling. There that light is on the sheet with the rest, for the tracer is told which pieces those are (`baked` in `light-job.ts`).
 */
export const litHere = (piece: Pick<Piece, "stuff" | "o" | "u" | "v">, rooms: readonly Room[]): boolean => LIVE.includes(piece.stuff) && rooms.some((one) => inside(one, on(piece, 0.5, 0.5)));

/** What a spot sends straight to a place that faces `n`, with nothing in between: the shader's own sum (`spotsAt`). */
export function spotAt(spot: SpotLamp, p: Triple, n: Triple): number {
  const d = minus(p, spot.at);
  const far = long(d);
  const z = dot(d, spot.aim) / far;
  const falls = -dot(d, n) / far;
  if (z < 0.1 || falls <= 0) return 0;
  const up = cross(spot.side, spot.aim);
  return (spot.power * beam(dot(d, spot.side) / far / z / spot.wide[0], dot(d, up) / far / z / spot.wide[1], z) * falls) / (far * far);
}

const packed = (list: readonly number[], from: number) => [0, 1, 2].reduce((sum, k) => sum + (from + k < list.length ? (list[from + k] + 1) * 2 ** (8 * k) : 0), 0);

/** The room's pieces, each with the light and the lamps it has to do with. One that has too many of them is cut in two. */
export function drawnPieces(room: Pick<LitRoom, "pieces" | "size" | "spots">, works: readonly HungBox[], rooms: readonly Room[]): DrawnPiece[] {
  const lampsOf = (piece: Piece, n: Triple): number[] => {
    const middle = on(piece, 0.5, 0.5);
    const own = rooms.filter((one) => inside(one, middle));
    const [across, up] = [piece.u, piece.v].map((edge) => Math.min(40, Math.max(1, Math.ceil(long(edge) / 0.25))));
    const most = room.spots.map((spot, i) => {
      if (!own.some((one) => inside(one, spot.at))) return { i, light: 0 };
      let light = 0;
      for (let a = 0; a <= across; a += 1) for (let b = 0; b <= up; b += 1) light = Math.max(light, spotAt(spot, on(piece, a / across, b / up), n));
      return { i, light };
    });
    return most
      .filter(({ light }) => light > LEAST)
      .sort((a, b) => b.light - a.light)
      .map(({ i }) => i);
  };
  const worksBy = (piece: Piece, n: Triple): number[] => {
    // Nothing but its own frame's edge stands over what a work is made of.
    if (piece.work >= 0 && piece.stuff !== "card") return [piece.work];
    const corners = [on(piece, 0, 0), on(piece, 1, 1)];
    return works.flatMap(({ at, x, half, card }, i) => {
      const out: Triple = [-x[2], 0, x[0]];
      if (dot(out, n) < 0.5 || corners.some((p) => Math.abs(dot(minus(p, at), out)) > 0.03)) return [];
      const [a, b] = corners.map((p): Pair => [dot(minus(p, at), x), p[1] - at[1]]);
      const meets = (left: number, right: number, low: number, high: number) => Math.max(a[0], b[0]) > left && Math.min(a[0], b[0]) < right && Math.max(a[1], b[1]) > low && Math.min(a[1], b[1]) < high;
      return meets(-half[0] - SHADE, half[0] + SHADE, -half[1] - SHADE, half[1] + 0.02) || meets(card[0] - 0.1, card[0] + 0.1, card[1] - 0.07, card[1] + 0.07) ? [i] : [];
    });
  };
  const listed = (piece: DrawnPiece): DrawnPiece[] => {
    const n = facing(piece);
    const [lamps, close] = [lampsOf(piece, n), worksBy(piece, n)];
    const lies = long(piece.u) > long(piece.v);
    if ((lamps.length > LAMPS || close.length > WORKS) && piece.hole < 0 && Math.max(long(piece.u), long(piece.v)) > 0.2) return halves(piece, lies).flatMap(listed);
    return [{ ...piece, near: [packed(lamps, 0), packed(lamps, 3), packed(lamps, 6), packed(close, 0)] }];
  };
  return asHung(room.pieces).flatMap((piece) => {
    const whole: DrawnPiece = { ...piece, lit: piece.rect ? lightPlace(piece.rect, room.size) : [0, 0, 0, 0], near: [0, 0, 0, 0] };
    return litHere(piece, rooms) ? listed(whole) : [whole];
  });
}

/**
 * How large the shader takes a piece to be. Paint goes over a whole work, so each part of one that was cut is told the size of all of it: told its own, it would have its brushwork and its varnish at
 * another scale than the part beside it, and an edge between them.
 */
export const sizeTold = (p: Pick<DrawnPiece, "stuff" | "u" | "v" | "at">): Pair => (p.stuff === "work" ? [long(p.u) / p.at[2], long(p.v) / p.at[3]] : [long(p.u), long(p.v)]);

/** A piece cut across its longer way: each half has its own part of the pattern and of the light. */
function halves(piece: DrawnPiece, lies: boolean): DrawnPiece[] {
  const k = lies ? 0 : 1;
  const part = (four: Four, second: boolean): Four => {
    const made: Four = [...four];
    made[k + 2] /= 2;
    if (second) made[k] += made[k + 2];
    return made;
  };
  return [false, true].map((second) => ({
    ...piece,
    o: second ? on(piece, lies ? 0.5 : 0, lies ? 0 : 0.5) : piece.o,
    u: lies ? (piece.u.map((v) => v / 2) as Triple) : piece.u,
    v: lies ? piece.v : (piece.v.map((v) => v / 2) as Triple),
    at: part(piece.at, second),
    lit: part(piece.lit, second),
  }));
}

/** What sets one lamp apart from the next, from 0 to 1: always the same for the same lamp in the same place. `dice`: others for each purpose, or a lamp with a hot lens would always be one that hangs askew. */
export const lotOf = (spot: Pick<SpotLamp, "at">, i: number, dice: Readonly<Four> = [91.7, 57.3, 12.9898, 78.233]) => (k: number) => {
  const v = Math.sin(spot.at[0] * dice[0] + spot.at[2] * dice[1] + i * dice[2] + k * dice[3]) * 43758.5453;
  return v - Math.floor(v);
};
/** What a lamp's lens makes of its beam is told in rings: so many to a width of the beam, and so many in all. */
export const RINGS = { each: 7, all: 28 };
/**
 * How much more than the even beam (`beam`) a lamp throws, by how far from its middle a place is, in widths of the beam. No two lenses are alike,
 * though they come out of one box: each has a middle hotter than all the rest and faint rings of two to four parts in a hundred, and each sends light astray
 * past its beam, one hardly any and the next as much again as the beam has there. That ends where the tube is in its way, two beams out or so, by a quarter or a half:
 * the faint scallop over a lit picture, by which anybody knows a wall with spots. What falls on a work is as much as it was.
 */
export function lensOf(spot: Pick<SpotLamp, "at" | "warm">, i: number): (r: number) => number {
  const lot = lotOf(spot, i);
  // An old one is all core.
  const [core, hot, astray] = [0.35 + 0.3 * lot(0), 0.1 + 0.25 * lot(3) + 1.3 * Math.max(0, spot.warm), 0.4 + 0.8 * lot(4)];
  const [fine, often, turn] = [0.02 + 0.025 * lot(6), 1.7 + lot(8), 6.28 * lot(9)];
  // Where the tube ends what is astray, with a breath more just before: softly, for the lens is wide and near.
  const [ends, less] = [1.5 + 1.1 * lot(15), 0.2 + 0.35 * lot(16)];
  const tube = (r: number) => 1 - less / (1 + Math.exp((ends - r) / 0.085)) + 0.04 * Math.exp(-(((r - ends + 0.3) / 0.16) ** 2));
  const made = (r: number) => (1 + hot * Math.exp(-((r / core) ** 2))) * (1 + (astray * r * r) / (2 + r * r)) * (1 + (fine * Math.sin(6.2832 * often * r + turn)) / (1 + 0.3 * r * r)) * tube(r);
  const all = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7].map((r) => ({ r, weighs: r * beam(r, 0, 1) }));
  const mean = all.reduce((sum, { r, weighs }) => sum + weighs * made(r), 0) / all.reduce((sum, { weighs }) => sum + weighs, 0);
  return (r) => made(r) / mean;
}
/** The same for the shader: from each ring to the next a curve of its own that joins the one before it, as the four numbers of a cubic. */
export function ringsOf(lens: (r: number) => number): Four[] {
  const at = (k: number) => lens(Math.min(Math.abs(k), RINGS.all - 1) / RINGS.each);
  return Array.from({ length: RINGS.all }, (_, k): Four => {
    const [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
    return [(3 * (b - c) + d - a) / 2, a - 2.5 * b + 2 * c - d / 2, (c - a) / 2, b];
  });
}

/** Dots each work takes in the picture of numbers that says how it hangs and is lit: seven, then its lamp's rings, and four for what else that lamp has of its own. */
export const HUNG_DOTS = 7 + RINGS.all + 4;
/**
 * The seven: where its lamp's light starts and its power; where it points, and its beam's width to the side; the way across it, and its
 * height; the work's middle on its wall, and half its width; its right (x and z), half its height, and how far its picture came out with its frame (`moved`); where it starts and ends out from the
 * wall, and half its frame's opening (nothing where it has none); its plaque's middle, and half that card's size. The last four: where a flap ends the lamp's light, how warm it is, and how
 * far off along the rail (x and z) the lamp is that a fifth of its light comes from; how far beside the middle its hottest place lies, how much the facets of its
 * reflector show, and how much warmer its light is at the rim; and the way its head points (`heads`: as it was hung, for the head is made of the room's own pieces, and its light may point a little beside);
 * and the way out of the shade a beam throws it into (`shades`: `shadeOf` in breaks.ts).
 * After the works a row for each lit strip: its middle and how wide it is, half its length along the way it runs, and the way it faces.
 */
export function hungNumbers(spots: readonly SpotLamp[], works: readonly HungBox[], strips: readonly Pick<Piece, "o" | "u" | "v">[] = [], heads: readonly SpotLamp[] = spots, shades: readonly Triple[] = []): Float32Array<ArrayBuffer> {
  const lamps = Math.max(works.length, spots.length);
  const made = new Float32Array(Math.max(1, lamps + strips.length) * HUNG_DOTS * 4);
  spots.forEach((spot, i) => {
    made.set([...spot.at, spot.power, ...spot.aim, spot.wide[0], ...spot.side, spot.wide[1]], i * HUNG_DOTS * 4);
    made.set(ringsOf(lensOf(spot, i)).flat(), (i * HUNG_DOTS + 7) * 4);
    const lot = lotOf(spot, i);
    // Two lamps of five have a reflector with facets, and of three neighbours one is warmer at the rim, by some 200 K, and one is colder; an old one is as warm all over.
    const [round, rim] = [6.28 * lot(13), spot.warm > 0.05 ? 0.01 : [0.1, 0.05, -0.05][i % 3]];
    const [far, facets] = [0.14 + 0.2 * lot(14), (i * 2 + 1) % 5 < 2 ? 0.11 : 0.045];
    // Along the work's wall, as the rail runs: across the beam the next lamp of one that hangs far to one side would be in the wall.
    const [along, next] = [works[spot.work]?.x ?? spot.side, (lot(11) < 0.5 ? -1 : 1) * (0.9 + 0.7 * lot(12))];
    made.set([spot.cut, spot.warm + 0.03 * (lot(10) - 0.5), next * along[0], next * along[2], far * Math.cos(round), far * Math.sin(round), facets, rim, ...(heads[i] ?? spot).aim, 0, ...(shades[i] ?? [])], (i * HUNG_DOTS + 7 + RINGS.all) * 4);
  });
  works.forEach(({ at, x, half, deep, open, card, cut, moved }, i) => made.set([...at, half[0], x[0], x[2], half[1], moved ?? 0, ...deep, ...(open?.half ?? [0, 0]), ...card, ...cut], (i * HUNG_DOTS + 3) * 4));
  strips.forEach((strip, i) => {
    const [run, wide] = long(strip.u) > long(strip.v) ? [strip.u, strip.v] : [strip.v, strip.u];
    const n = facing(strip);
    made.set([...on(strip, 0.5, 0.5), long(wide), ...run.map((v) => v / 2), 0, ...n, 0], (lamps + i) * HUNG_DOTS * 4);
  });
  return made;
}

/**
 * A piece whose samples are drawn on the sheet of light once more. `own`: those of them that no other such piece has. Pieces cut from one sheet share the samples on their seam, and what is added there twice
 * is a line on the wall.
 */
export interface Cell { piece: Piece; own: Four }
export function cellsOf(pieces: readonly Piece[], some: (piece: Piece) => boolean): Cell[] {
  const cells = pieces.flatMap((piece) => (piece.rect && some(piece) ? [{ piece, rect: piece.rect }] : []));
  return cells.map(({ piece, rect: [x, y, w, h] }) => {
    const left = Number(cells.some(({ rect: [a, b, c, d] }) => a + c - 1 === x && b < y + h - 1 && b + d - 1 > y));
    const below = Number(cells.some(({ rect: [a, b, c, d] }) => b + d - 1 === y && a < x + w - 1 && a + c - 1 > x));
    return { piece, own: [x + left, y + below, w - left, h - below] };
  });
}
const TRIANGLES: readonly Pair[] = [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]];
interface Drawing { position: Float32Array; place: Float32Array }
/** Rectangles of samples as one drawing on a sheet `side` samples wide, for `MIX_VERTEX`: two triangles for each. `tells`: what is told of a corner, by how far along both edges of the whole piece it lies. */
function drawingOf(parts: readonly { rect: Four; own: Four; tells: (s: number, t: number) => Triple }[], side: number): Drawing {
  const corners = parts.flatMap((part) => TRIANGLES.map(([i, j]) => ({ ...part, x: part.own[0] + i * part.own[2], y: part.own[1] + j * part.own[3] })));
  return {
    position: new Float32Array(corners.flatMap(({ x, y }) => [(2 * x) / side - 1, (2 * y) / side - 1, 0])),
    // The outermost samples lie on a piece's edges, half a sample inside its rectangle.
    place: new Float32Array(corners.flatMap(({ rect, tells, x, y }) => tells((x - rect[0] - 0.5) / (rect[2] - 1), (y - rect[1] - 0.5) / (rect[3] - 1)))),
  };
}
/** Such pieces, and where in the room each sample lies. */
export const squaresOf = (cells: readonly Cell[], side: number): Drawing =>
  drawingOf(cells.map(({ piece, own }) => ({ rect: piece.rect ?? own, own, tells: (s, t) => on(piece, s, t) })), side);

/** One of the sixteen sides of a lamp's head, seen from without. */
const isSide = ({ stuff, at }: Piece): boolean => stuff === "metal" && at[2] === 1 && Math.abs(at[1] - HEAD.back) < 1e-3;
/**
 * The lamps' heads. A side of one is so narrow that what the tracer finds there is half chance: striped from side to side, a white lamp looked like glass. So every side takes of what the four to its left and
 * its right have as well, the nearer the more: light goes softly round a tube. For each side and each of those: how far off on the sheet that one lies, and how much of its light comes from there (of its own,
 * how much more or less than all).
 */
export function roundOf(pieces: readonly Piece[], side: number): Drawing {
  const tubes = new Map<number, Four>(pieces.flatMap((piece): [number, Four][] => (piece.rect && isSide(piece) ? [[piece.at[0], piece.rect]] : [])));
  const near = [-4, -3, -2, -1, 0, 1, 2, 3, 4];
  // By the angle from a place on the tube, one of a side's two edges, to the middle of another.
  const much = (sides: number) => ((1 + Math.cos((sides * Math.PI) / 8)) / 2) ** 4;
  const [left, right] = [0.5, -0.5].map((edge) => near.map((k) => much(k + edge)));
  const whole = left.reduce((sum, one) => sum + one);
  return drawingOf(
    [...tubes].flatMap(([at, rect]) => {
      const k = (at - HEADS.from) % HEADS.each;
      return near.flatMap((far, i) => {
        const other = tubes.get(at - k + ((k + far + 16) % 16));
        if (!other) return [];
        const takes = (s: number) => (left[i] + s * (right[i] - left[i])) / whole - Number(far === 0);
        return [{ rect, own: rect, tells: (s: number): Triple => [(other[0] - rect[0]) / side, (other[1] - rect[1]) / side, takes(s)] }];
      });
    }),
    side,
  );
}
/**
 * What of the room is lit by the passage's own strips, for `MIX_FRAGMENT`. `run`: where along the passage they lie, how far they reach from there, and how far off its middle. Those over slats have no edge to be seen by,
 * and the last number is nothing. Their light comes out at both mouths and lies on the rooms' floors, too: these are counted in, and so are the jambs, as far as the cloth behind the slats goes.
 */
export function within({ pieces, strips }: Pick<LitRoom, "pieces" | "strips">): { run: Triple; cells: Cell[] } {
  // Those on a ledge shine out into the room, those behind a frame to its side as much as up or down, and these up and down.
  const own = strips.find(({ way }) => Math.abs(way[1]) > 0.9);
  if (!own) return { run: [0, 0, 0], cells: [] };
  const [middle, reach] = [own.at[2], long(own.half)], off = (piece: Piece) => Math.abs(on(piece, 0.5, 0.5)[2] - middle);
  const cloth = pieces.find(({ stuff }) => stuff === "felt"), far = cloth ? Math.abs(cloth.u[2] + cloth.v[2]) / 2 : 0;
  if (cloth) return { run: [middle, far, 0], cells: cellsOf(pieces, (piece) => piece.stuff === "floor" || off(piece) < far) };
  // Their ends stop a little short of the lining's, which ends where the plaster of the doorways begins.
  return { run: [middle, reach, Math.abs(own.at[0])], cells: cellsOf(pieces, (piece) => off(piece) < reach + REVEAL + 0.02) };
}
/**
 * What of the house the sun lights less than it was traced, for `MIX_FRAGMENT`: a taller house keeps it off the second room's roof (`glsl/patch.ts`), and the passage goes from the one light to the
 * other. `run`: where the first room ends and the next begins, and how much of the sun is gone from there on. The two rooms' ceilings lie at one height, and the passage's lower.
 */
export function shaded(pieces: readonly Piece[], high: number): { run: Triple; cells: Cell[] } {
  const ends = (piece: Piece): Pair => [Math.min(on(piece, 0, 0)[2], on(piece, 1, 1)[2]), Math.max(on(piece, 0, 0)[2], on(piece, 1, 1)[2])];
  const above = pieces.filter((piece) => piece.stuff === "ceiling" && Math.abs(on(piece, 0.5, 0.5)[1] - high) < 0.01).map(ends);
  let end = Math.max(...above.map(([, near]) => near));
  for (const [far, near] of above.sort((a, b) => b[1] - a[1])) {
    if (near < end - 0.1) return { run: [end, near, 1], cells: cellsOf(pieces, (piece) => on(piece, 0.5, 0.5)[2] < end) };
    end = Math.min(end, far);
  }
  return { run: [0, 0, 0], cells: [] };
}

/** How the roof lets the sun in, for the shader: each opening's middle and half its size, how long a pane is, and what the well and the bars keep back. `walls`: the room under it, left, right, far and near. */
export interface RoofNumbers { roof: [Four, Four]; panes: Pair; rim: Four; bars: Four; glazed: Triple; high: Pair; walls: [Four, Four] }
/**
 * What is told of an opening is told where the glass lies: a ray that comes in there `s` metres from an edge, slanting, may still meet the
 * well under it or a bar's lower end. `way`: towards the sun, which stands to the right (+x) and in front (+z).
 */
export function roofNumbers(rooms: readonly PlanRoom[], way: Triple, kind: RoofKey = "large"): RoofNumbers {
  const [sx, sz] = [way[0] / way[1], way[2] / way[1]];
  const deep = WELL_DEEP + 0.004;
  const { stem, slim, gasket, edge, lip, across, deep: hangs } = ROOFS[kind];
  const seal = edge + lip; // the rubber along an opening's edge, beside its bar
  const four = (room?: PlanRoom): Four => (room ? [room.cx, room.cz, ...roofOf(room).half] : [1000, 1000, 0, 0]);
  const walls = (room?: PlanRoom): Four => (room ? [room.cx - room.x / 2, room.cx + room.x / 2, room.cz - room.z / 2, room.cz + room.z / 2] : [0, 0, 0, 0]);
  const pane = (room?: PlanRoom) => (room ? (2 * roofOf(room).half[1]) / roofOf(room, kind).panes : 1);
  // From where to where a bar keeps the sun back: from the edge of its rubber, under the glass, to its foot, which is further over for a ray that slants.
  const bar = (slope: number, hang: number): Pair => [-gasket / 2, Math.max(gasket / 2, stem / 2 + slope * hang)];
  return {
    roof: [four(rooms[0]), four(rooms[1])],
    panes: [pane(rooms[0]), pane(rooms[1])],
    rim: [Math.max(seal, sx * deep), seal, Math.max(seal, sz * deep), seal],
    // Where there is none down the middle it is told of far outside.
    bars: [...(across > 1 ? bar(sx, slim) : ([9, 9] as Pair)), ...bar(sz, hangs)],
    glazed: [gasket / 2, seal, across],
    high: [rooms[0].h + deep, rooms[0].h],
    walls: [walls(rooms[0]), walls(rooms[1])],
  };
}

/** The two rooms whose looks all round matt paint mirrors on a walk (`lookRound` in `photo.ts`): the walls of each, and the opening in the roof over it. Where there is only one room both are that, its roof too: the further half of its walls looks itself up in the second. */
export const roomsRound = ({ walls, roof }: Pick<RoofNumbers, "walls" | "roof">): { walls: Four; hole: Four }[] => [0, walls[1][1] > walls[1][0] ? 1 : 0].map((i) => ({ walls: walls[i], hole: roof[i] }));

/** The opening between the rooms as the paint knows it: half its width and its height, where the plaster ends, and the two walls it is in; nothing where there is none. */
export const doorNumbers = (passage: HangingPlan["passage"]): Four => (passage ? [passage.x / 2 - PROUD, passage.h - PROUD, passage.south, passage.north] : [0, 0, 0, 0]);

/** Where the benches stand (`benchPlace` in `solid.ts`): each one's middle on the floor, and which way from there one of its ends is and how far its legs stand that way, along x and along z.
 * There are four benches at most; one that is not there stands far off. */
export function standNumbers(benches: readonly RoomBench[]): Four[] {
  const made = benches.slice(0, 4).map((bench, i): Four => {
    const { o, z } = benchPlace(bench, i);
    return [o[0], o[2], BENCH.legs[1] * z[0], BENCH.legs[1] * z[2]];
  });
  while (made.length < 4) made.push([1e5, 1e5, BENCH.legs[1], 0]);
  return made;
}

/** Where the service door's leaf is (`leafOf` in `solid.ts`): its middle at the foot of the wall, and the way from there to its lever, along x and along z. Where there is none it stands far off. */
export function leafNumbers(leaf: Leaf | null): Four {
  if (!leaf) return [1e5, 1e5, 1, 0];
  const { wall, at, hinge } = leaf;
  return [wall.ox + at * wall.dx, wall.oz + at * wall.dz, -hinge * wall.dx, -hinge * wall.dz];
}

/** What a camera sees: where it is, its way ahead, to the right and up, and half its picture's width and height a metre off. */
export interface View { eye: Triple; ahead: Triple; right: Triple; up: Triple; half: Pair }
/** What is left of a flat shape, its corners in turn, where `inside` is not below nothing. */
export const cut = (shape: readonly Triple[], inside: (p: Triple) => number): Triple[] =>
  shape.flatMap((p, i) => {
    const q = shape[(i + 1) % shape.length];
    const [a, b] = [inside(p), inside(q)];
    const edge = (): Triple => [0, 1, 2].map((k) => p[k] + ((q[k] - p[k]) * a) / (a - b)) as Triple;
    return a >= 0 ? (b >= 0 ? [p] : [p, edge()]) : b >= 0 ? [edge()] : [];
  });

/** How much of the picture a flat shape takes, from 0 to 1: cut off where the picture ends. */
export function shareOf(corners: readonly Triple[], { eye, ahead, right, up, half }: View): number {
  let shape = corners.map((p): Triple => {
    const d = minus(p, eye);
    return [dot(d, right) / half[0], dot(d, up) / half[1], dot(d, ahead)];
  });
  // Every side of the picture, and what lies behind the camera, cuts a piece off.
  const sides: ((p: Triple) => number)[] = [(p) => p[2] - 0.01, (p) => p[2] - p[0], (p) => p[2] + p[0], (p) => p[2] - p[1], (p) => p[2] + p[1]];
  for (const inside of sides) shape = cut(shape, inside);
  const flat = shape.map(([x, y, z]): Pair => [x / z, y / z]);
  return Math.abs(flat.reduce((sum, [x, y], i) => sum + x * flat[(i + 1) % flat.length][1] - flat[(i + 1) % flat.length][0] * y, 0)) / 8;
}

/** How much of what is bright a mirror shows again: the coated floor less than the ceiling's silver, and the more the flatter it is seen (`COATED` in photo-look.ts). */
const AGAIN = [0.45, 0.8] as const;
/** A flat shape as a mirror shows it that lies `up` metres high. */
const twin = (shape: readonly Triple[], up: number) => shape.map(([x, y, z]): Triple => [x, 2 * up - y, z]);

const soft = (v: number) => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};

/**
 * How far an eye opens in a dark room, from 0 to 1: as far as it can where nothing lit is before it, and not at all before a work under its
 * lamp. The middle of the picture tells, as in a camera. Each work counts with the light round it, and one in the other room as far as it is
 * seen through the passage (`door`, as the shader has it). `mirrors`: whether the floor is one, and the ceiling: they show it a second time.
 */
export function widensFor(view: View, works: readonly Pick<HungBox, "at" | "x" | "half">[], door: Four, high: number, mirrors: readonly [boolean, boolean] = [false, false]): number {
  const { eye, half } = view;
  const middle: View = { ...view, half: [0.8 * half[0], 0.8 * half[1]] };
  const lit = works.reduce((sum, { at, x, half: [w, h] }) => {
    let pool = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]): Triple => [at[0] + x[0] * s * (w + 0.3), at[1] + t * (h + 0.4), at[2] + x[2] * s * (w + 0.3)]);
    for (const end of door[0] > 0 ? [door[2], door[3]] : []) {
      // Only where this end of the passage lies between the visitor and the work is the work seen through it.
      const [near, far] = [end - eye[2], at[2] - eye[2]];
      if (near * far <= 0 || Math.abs(near) > Math.abs(far)) continue;
      for (const [k, edge, side] of [[0, -door[0], 1], [0, door[0], -1], [1, door[1], -1]])
        pool = cut(pool, (p) => side * Math.sign(near) * ((p[k] - eye[k]) * near - (edge - eye[k]) * (p[2] - eye[2])));
    }
    return sum + shareOf(pool, middle) + (mirrors[0] ? AGAIN[0] * shareOf(twin(pool, 0), middle) : 0) + (mirrors[1] ? AGAIN[1] * shareOf(twin(pool, high), middle) : 0);
  }, 0);
  return 1 - soft((lit - 0.004) / 0.056);
}

/** How much of a picture is burnt out: sky in the roof, and sun on the floor and the walls. `mirrors` as in `closesFor`. */
function burnt(view: View, { roof, rim, high, walls }: RoofNumbers, way: Triple, mirrors: readonly [boolean, boolean]): { sun: number; sky: number } {
  let [sun, sky] = [0, 0];
  const seen = (shape: readonly Triple[], overhead = false) => shareOf(shape, view) + (mirrors[0] ? AGAIN[0] * shareOf(twin(shape, 0), view) : 0) + (mirrors[1] && !overhead ? AGAIN[1] * shareOf(twin(shape, high[1]), view) : 0);
  roof.forEach(([x, z, a, b], i) => {
    if (a === 0) return;
    const [left, right, far, near] = walls[i];
    const at = (y: number, [l, r, f, n]: Four): Triple[] => [[l, f], [r, f], [r, n], [l, n]].map(([p, q]): Triple => [x + p, y, z + q]);
    const opening = at(high[0], [rim[0] - a, a - rim[1], rim[2] - b, b - rim[3]]);
    /** Where the sun's light lands on a surface `off` that way from each corner of the opening, as far as that surface goes. */
    const lands = (off: (p: Triple) => number, ...ends: [number, number, number][]): number => {
      const on = (from: readonly Triple[], to: Triple) => {
        const shape = from.map((p): Triple => [0, 1, 2].map((k) => p[k] - to[k] * off(p)) as Triple);
        return seen(ends.reduce((rest, [k, least, most]) => cut(cut(rest, (p) => p[k] - least), (p) => most - p[k]), shape));
      };
      return on(opening, way) + (mirrors[0] ? AGAIN[0] * on(twin(opening, 0), [way[0], -way[1], way[2]]) : 0);
    };
    sky += seen(at(high[1], [-a, a, -b, b]), true);
    // Over the second room's roof stands a taller house (glsl/patch.ts).
    if (i > 0) return;
    // The sun stands to the right and in front, so its light goes to the floor, the wall on the left and the one ahead.
    sun += (mirrors[0] ? 0.3 : 0.7) * lands((p) => p[1] / way[1], [0, left, right], [2, far, near])
      + lands((p) => (p[0] - left) / way[0], [1, 0, high[1]], [2, far, near])
      + lands((p) => (p[2] - far) / way[2], [1, 0, high[1]], [0, left, right]);
  });
  return { sun, sky };
}

/**
 * How much a camera closes, in stops, for a picture that is mostly sky, or sun on the floor and the walls: a little of either burns out, as in
 * any photograph of a room. `besides`: how much of the picture is as bright by the windows (glass-light.ts). `mirrors`: whether the floor is
 * one, and the ceiling. A mirror shows all that is bright a second time, and a part of the sun that falls on a mirror floor goes on to the walls.
 * `shines`: how much of the sun the clouds let by.
 */
export function closesFor(view: View, room: RoofNumbers, way: Triple, besides = 0, mirrors: readonly [boolean, boolean] = [false, false], shines = 1): number {
  const { sun: bare, sky } = burnt(view, room, way, mirrors);
  const sun = shines * bare;
  // Who looks up at the sky itself sees its blue and its clouds, and the roof round it dark, as in any photograph of one.
  const all = 1.3 * soft((besides + sun + sky - 0.1) / 0.5) + 1.2 * soft((sky - 0.15) / 0.35);
  // And who stands before the sun's patch and looks into it sees the boards in it: there the middle of the picture counts most, as in any camera. At the edge of a wide view it stays as it is.
  const middle = burnt({ ...view, half: [view.half[0] / 2, view.half[1] / 2] }, room, way, [false, false]).sun * shines;
  return Math.max(all, 1.1 * soft((0.4 * sun + 0.6 * middle - 0.15) / 0.2));
}
