// What breaks the plain box of a showroom's first room (D1080). In one of its corners pipes are boxed in from the floor to the ceiling, with a hatch to get at them; what goes on from there runs along the wall
// under the ceiling, in two pieces of unlike size; and a beam comes down where nobody who drew the room would have put one. Judges who looked once at a wide picture took the room with them for a converted
// building, and the same room without them for a drawing: four unbroken walls under one tray of a ceiling.
// Where they are is worked out from what hangs in the room, the same on the server and in the browser. Works come first: pipes stand in a corner that nothing else has, and a room without one has none of it all.
// They are made of the same flat sheets as the rest of the room (`solid.ts`), so the tracer lights them. Pure arithmetic: no three.js and no page.

import { wallsOf } from "./hanging";
import type { HangingPlan, PlanRoom, Wall } from "./hanging";
import { HEAD_BACK, HEAD_RADIUS, PLAQUE, plaquePlace, RAIL_OFFSET } from "./options";
import type { Pair, PlaqueKey, Triple } from "./options";
import type { Sheet } from "./solid";
import { cross, dot, plus, times } from "./triples";

const SIDES = ["x-", "x+", "y-", "y+", "z-", "z+"] as const;
export type Side = (typeof SIDES)[number];
/** Something square, from its lowest corner to its highest. */
export interface Block { low: Triple; high: Triple }
/** One that stands or hangs in the room: which of its sides are seen, for the others lie against a wall, the ceiling or the floor, and whether it is painted with the walls or with the ceiling. */
export interface Boxed extends Block { seen: readonly Side[]; stuff: "wall" | "ceiling" }
type Flat = Pick<Sheet, "o" | "u" | "v"> & { disc?: true };

/** The pipes' box: so far out from the wall on its side of the room, and along so much of it. */
export const PIPES = { deep: 0.35, along: 0.45 };
/** What goes on from there under the ceiling: so far out from the wall, so high and so long, and then a slimmer piece, which ends before the corner. */
export const RUNS = [{ deep: 0.55, high: 0.3, long: 2.35 }, { deep: 0.33, high: 0.245, long: 1.45 }] as const;
/** The beam: so high and so broad; how far it keeps off the lamps' rail before it, whose heads turn there, and off the opening in the roof; and how far beside that it lies where it runs along it. */
export const BEAM = { high: 0.38, broad: 0.24, clear: 0.12, off: 0.05, beside: 0.19 };
/** The opening in the roof starts so far from the end walls, as a share of the room's length, and reaches so far to either side, as a share of its width (`roofOf` in `solid.ts`). */
const OPENS = { from: 0.19, half: 0.18 };
/** Under a lower ceiling than this nothing comes down from it. */
export const LOWEST = 3.3;
/** So far all of it keeps from works, from their plaques and from the service door; from glass, and one piece of it from the next, so that no stub of a ledge is left between the two; and so far over all that hangs. */
export const CLEAR = { work: 0.3, plaque: 0.12, door: 0.2, glass: 0.5, over: 0.15 };
/** The hatch: half its size, how thick its lid is, and how high its middle is. The shader knows it by this number (`plateNear` in `glsl/paint.ts`): it counts down from the plain plates, for a door's fittings count up. */
export const HATCH = { half: [0.105, 0.15] as Pair, thick: 0.005, high: 1.24, kind: -1 };
/** Where the pattern of all its plaster starts: that tells it from the walls and the ceiling, whose paint it has (`paintNear`). */
export const BOXED = 100;
/** An edge of plaster board has a bead in it, and the filler over that is rubbed round: as a cut of so much off each side. */
const EASED = 0.005;
/** How many samples of light a metre of it is given: of a side, as a wall has them, and of what is small. The round over a corner has so many across it, for those on its edge are not of it. */
const FINE = { side: 52, small: 40, hatch: 60, round: 4 };

const axisOf = (side: Side) => "xyz".indexOf(side[0]);
const upper = (side: Side) => side[1] === "+";
const wayOut = (side: Side): Triple => [0, 1, 2].map((k) => (k === axisOf(side) ? (upper(side) ? 1 : -1) : 0)) as Triple;
const at = (block: Block, side: Side) => (upper(side) ? block.high : block.low)[axisOf(side)];
/** A sheet that is seen from the side `n` points to, whichever way its two edges were told. */
const facing = (o: Triple, u: Triple, v: Triple, n: Triple): Flat => (dot(cross(u, v), n) > 0 ? { o, u, v } : { o: plus(o, u), u: times(u, -1), v });
/** Whether two things are apart: beside each other by so much, or one so much over the other. */
const apart = (a: Block, b: Block, beside: number, over = CLEAR.over) => [0, 1, 2].some((k) => Math.max(b.low[k] - a.high[k], a.low[k] - b.high[k]) >= (k === 1 ? over : beside));

/** A stretch of a wall as a thing: from where to where along it, how high, and how far out. */
function onWall(wall: Wall, [from, to]: Pair, [low, high]: Pair, deep: number): Block {
  const [a, b] = [[from, 0], [to, deep]].map(([s, out]): Pair => [wall.ox + wall.dx * s + wall.nx * out, wall.oz + wall.dz * s + wall.nz * out]);
  return { low: [Math.min(a[0], b[0]), low, Math.min(a[1], b[1])], high: [Math.max(a[0], b[0]), high, Math.max(a[1], b[1])] };
}

/** Where the service door is: its wall, how far along that its middle is, and half its breadth and its height with its frame. */
export interface DoorPlace { wall: Wall; at: number; half: number; high: number }
/** All at the first room's walls that has its place before the pipes, each with how far they keep from it: works, their plaques, the service door and glass. */
function taken(plan: HangingPlan, plaques: PlaqueKey, door: DoorPlace | null): { block: Block; off: number }[] {
  const [room] = plan.rooms, walls = wallsOf(room);
  const works = plan.placements.filter((work) => work.room === room.index).flatMap((work) => {
    const wall = walls.find(({ nx, nz }) => nx === work.nx && nz === work.nz)!;
    const s = (work.x - wall.ox) * wall.dx + (work.z - wall.oz) * wall.dz, label = plaquePlace(plaques, work.w, work.h, work.y, PLAQUE.high, work.rows);
    const around = (x: number, y: number, w: number, h: number) => onWall(wall, [x - w / 2, x + w / 2], [y - h / 2, y + h / 2], 0.1);
    return [{ block: around(s, work.y, work.w, work.h), off: CLEAR.work }, { block: around(s + label.x, work.y + label.y, PLAQUE.wide, PLAQUE.high), off: CLEAR.plaque }];
  });
  const glass = [
    ...plan.windows.filter((one) => one.room === room.index).map(({ x, z0, z1, h }): Block => ({ low: [x - 0.1, 0, z0], high: [x, h, z1] })),
    // A corner window is glass along both of the walls that meet there.
    ...plan.corners.filter((one) => one.room === room.index).flatMap(({ x, z, sign, end, wide, h }) =>
      [[wide, 0.1], [0.1, wide]].map(([a, b]): Block => ({ low: [Math.min(x, x + sign * a), 0, Math.min(z, z - end * b)], high: [Math.max(x, x + sign * a), h, Math.max(z, z - end * b)] }))),
  ];
  return [...works, ...glass.map((block) => ({ block, off: CLEAR.glass })), ...(door ? [{ block: onWall(door.wall, [door.at - door.half, door.at + door.half], [0, door.high], 0.1), off: CLEAR.door }] : [])];
}

/**
 * All of it that a room has: the beam and what runs under the ceiling first, and last the pipes' box, which stands in the first corner of these that nothing else has. In a single room it stands behind whoever looks
 * at the far wall; where a passage leads on, beside that. None comes down from a low ceiling or from one that is a mirror, where metal would hang in metal, nor where a wall is a window.
 * `door`: where the service door is.
 */
export function boxesOf(plan: HangingPlan, { plaques, mirrored, door }: { plaques: PlaqueKey; mirrored: boolean; door: DoorPlace | null }): Boxed[] {
  const [room] = plan.rooms, { h } = room, stand = taken(plan, plaques, door);
  const [x0, x1, z0, z1] = [room.cx - room.x / 2, room.cx + room.x / 2, room.cz - room.z / 2, room.cz + room.z / 2];
  const free = (block: Block) => stand.every(({ block: other, off }) => apart(block, other, off));
  /** Something on the wall to the left (-1) or the right, from so far to so far from the near end (1) or the far one, and so far out. */
  const beside = (side: 1 | -1, end: 1 | -1, [from, to]: Pair, deep: number, [low, high]: Pair): Block => {
    const [x, z] = [side < 0 ? [x0, x0 + deep] : [x1 - deep, x1], end < 0 ? [z0 + from, z0 + to] : [z1 - to, z1 - from]];
    return { low: [x[0], low, z[0]], high: [x[1], high, z[1]] };
  };
  const corners: [1 | -1, 1 | -1][] = plan.passage ? [[-1, -1], [-1, 1], [1, 1], [1, -1]] : [[-1, 1], [1, 1], [-1, -1], [1, -1]];
  const corner = corners.find(([side, end]) => free(beside(side, end, [0, PIPES.along], PIPES.deep, [0, h])));
  if (!corner) return [];
  const [side, end] = corner, out: Side = side < 0 ? "x+" : "x-", [on, back]: [Side, Side] = end < 0 ? ["z+", "z-"] : ["z-", "z+"];
  const pipes: Boxed = { ...beside(side, end, [0, PIPES.along], PIPES.deep, [0, h]), seen: [out, on], stuff: "wall" };
  if (h < LOWEST || mirrored || plan.windows.some((one) => one.room === room.index)) return [pipes];

  // The beam runs across the room before its far wall, behind the lamps of that. A short room has no place for it there: then it runs the length of the room, beside the opening in the roof.
  const near = z0 + RAIL_OFFSET + BEAM.clear, left = room.cx - OPENS.half * room.x - BEAM.beside, across = OPENS.from * room.z - BEAM.off >= RAIL_OFFSET + BEAM.clear + BEAM.broad;
  const beam: Boxed = across
    ? { low: [x0, h - BEAM.high, near], high: [x1, h, near + BEAM.broad], seen: ["y-", "z-", "z+"], stuff: "ceiling" }
    : { low: [left - BEAM.broad, h - BEAM.high, z0], high: [left, h, z1], seen: ["y-", "x-", "x+"], stuff: "ceiling" };
  // In the narrowest rooms the lamps' rail itself runs there, or so near that their heads would turn into it: those have none.
  const offRail = across || x0 + RAIL_OFFSET + Math.hypot(HEAD_BACK, HEAD_RADIUS) <= beam.low[0];
  const over: Boxed[] = offRail && free(beam) ? [beam] : [];
  let from: number = PIPES.along;
  for (const [i, { deep, high, long }] of RUNS.entries()) {
    const run = beside(side, end, [from, from + long], deep, [h - high, h]);
    if (!free(run) || !apart(run, beam, CLEAR.glass, Infinity) || from + long > room.z - 1) break;
    // The first is deeper than the pipes' box is: beside that its other end is seen as well.
    over.push({ ...run, seen: ["y-", out, on, ...(i === 0 ? [back] : [])], stuff: "ceiling" });
    from += long;
  }
  return [...over, pipes];
}

/** One side of a box, with its second edge up where it stands upright. `ends`: how far it stops before each of its box's own sides. */
function sideOf(block: Block, side: Side, ends: (other: Side) => number): Flat {
  const k = axisOf(side), [from, to] = [[...block.low], [...block.high]] as [Triple, Triple];
  for (const other of SIDES) {
    if (axisOf(other) === k) continue;
    if (upper(other)) to[axisOf(other)] -= ends(other);
    else from[axisOf(other)] += ends(other);
  }
  const o: Triple = [...from];
  o[k] = at(block, side);
  const run = (axis: number): Triple => [0, 1, 2].map((i) => (i === axis ? to[axis] - from[axis] : 0)) as Triple;
  return facing(o, run(k === 0 ? 2 : 0), run(k === 1 ? 2 : 1), wayOut(side));
}

/** All that is seen of a box: its sides, the eased edge where two of them meet, and the corner where three do. */
export function easedSheets(box: Boxed, eased = EASED): Flat[] {
  const has = (side: Side) => box.seen.includes(side);
  const flat = box.seen.map((side) => sideOf(box, side, (other) => (has(other) ? eased : 0)));
  const edges = box.seen.flatMap((a, i) =>
    box.seen.slice(i + 1).flatMap((b): Flat[] => {
      const [j, k] = [axisOf(a), axisOf(b)];
      if (j === k) return [];
      const along = 3 - j - k;
      const [from, to] = (["-", "+"] as const).map((end) => {
        const side = `${"xyz"[along]}${end}` as Side;
        return at(box, side) + (has(side) ? (end === "+" ? -eased : eased) : 0);
      });
      const o: Triple = [0, 0, 0], run: Triple = [0, 0, 0];
      [o[j], o[k], o[along]] = [at(box, a), at(box, b), from];
      run[along] = to - from;
      // From the edge of the one side to the edge of the other.
      const [first, second] = [plus(o, wayOut(b), -eased), plus(o, wayOut(a), -eased)], across = plus(second, first, -1), n = plus(wayOut(a), wayOut(b));
      return [along === 1 ? facing(first, across, run, n) : facing(first, run, across, n)];
    }),
  );
  // Three eased edges leave a small three-cornered hole: a dab of filler lies over it.
  const corners = box.seen.flatMap((a, i) => box.seen.slice(i + 1).flatMap((b, j) => box.seen.slice(i + j + 2).flatMap((c): Flat[] => {
    if (new Set([a, b, c].map(axisOf)).size < 3) return [];
    const point: Triple = [0, 0, 0];
    for (const side of [a, b, c]) point[axisOf(side)] = at(box, side);
    const [x, y, z] = [a, b, c].map(wayOut);
    // Each of its corners lies where the edge of one side ends: as far in from the other two.
    const middle = [x, y, z].reduce((sum, way) => plus(sum, way, (-2 / 3) * eased), point), r = eased * Math.sqrt(2 / 3);
    const [p, q] = [times(plus(x, y, -1), Math.SQRT1_2 * r), times(plus(plus(x, y), z, -2), r / Math.sqrt(6))];
    return [{ ...facing(plus(plus(middle, p, -1), q, -1), times(p, 2), times(q, 2), plus(plus(x, y), z)), disc: true }];
  })));
  return [...flat, ...edges, ...corners];
}

/** A sheet of it, as `solid.ts` lays its own. */
export type BreakSheet = Pick<Sheet, "stuff" | "o" | "u" | "v" | "fine"> & Partial<Pick<Sheet, "at" | "cut">>;

/** All that is seen of it, and where it lies against the room or against itself: no light is worked out for what is covered there. `skirt`: the board at the foot of the walls, which goes on round the pipes' box. */
export function breakSheets(boxes: readonly Boxed[], skirt: { high: number; thick: number }): { sheets: BreakSheet[]; touches: Flat[] } {
  const whole = () => 0;
  // Its plaster begins over the board, as the walls' does.
  const over = (box: Boxed): Boxed => (box.stuff === "wall" ? { ...box, low: [box.low[0], skirt.high, box.low[2]] } : box);
  const sheets = boxes.flatMap((box) => easedSheets(over(box)).map(({ disc, ...flat }): BreakSheet => {
    const [a, b] = [Math.hypot(...flat.u), Math.hypot(...flat.v)];
    return { ...flat, stuff: box.stuff, at: [BOXED, 0, a, b], fine: disc ? FINE.round / a : Math.min(a, b) < 0.05 ? FINE.small : FINE.side, ...(disc ? { cut: { kind: "disc", hole: 0 } } : {}) };
  }));
  const touches = boxes.flatMap((box) => SIDES.filter((side) => !box.seen.includes(side)).map((side) => sideOf(box, side, whole)));
  const pipes = boxes.find(({ stuff }) => stuff === "wall");
  if (!pipes) return { sheets, touches };
  const [out, on] = pipes.seen;
  // What runs on from it begins against its narrow side, and covers the upper end of that.
  const first = boxes.find(({ seen }) => seen.length > 3);
  if (first) touches.push(sideOf({ low: [Math.max(first.low[0], pipes.low[0]), first.low[1], pipes.low[2]], high: [Math.min(first.high[0], pipes.high[0]), first.high[1], pipes.high[2]] }, on, whole));
  // The skirting at its foot goes on from the one wall's to the other's (`buildRoom` in `solid.ts`), round the corner between its two sides: there and at both ends the faces of two boards meet, and the upper side of
  // the one along the narrow side runs through. The other's reaches in under the eased edge.
  const { high: top, thick } = skirt, wallward = (side: Side) => at(pipes, `${side[0]}${upper(side) ? "-" : "+"}` as Side), sign = (side: Side) => (upper(side) ? 1 : -1);
  const [x, z] = [at(pipes, out), at(pipes, on)], [far, front] = [x + sign(out) * thick, z + sign(on) * thick], [x0, z0] = [wallward(out), wallward(on)];
  const flat = (n: Triple, [x, z]: Pair, [xx, zz]: Pair, [y, yy]: Pair) => facing([x, y, z], n[1] ? [xx - x, 0, 0] : [xx - x, 0, zz - z], n[1] ? [0, 0, zz - z] : [0, yy - y, 0], n);
  const [up, down] = [[0, 1, 0], [0, -1, 0]] as Triple[], high: Pair = [0, top];
  const boards = [
    flat(wayOut(out), [far, front], [far, z0 + sign(on) * thick], high), flat(wayOut(on), [x0 + sign(out) * thick, front], [far, front], high),
    flat(up, [x - sign(out) * EASED, z], [far, z0 + sign(on) * thick], [top, top]), flat(up, [x0, front], [far, z], [top, top]),
  ];
  sheets.push(...boards.map((board): BreakSheet => ({ ...board, stuff: "wall", fine: FINE.side })));
  touches.push(flat(down, [x, front], [far, z0], [0, 0]), flat(down, [x0, front], [far, z], [0, 0]));
  // The hatch, in the middle of the narrow side: a lid of sheet steel in its frame, painted with the wall. Its edges say that they are of it, but no part of its picture.
  const [w, tall] = HATCH.half, stands = z + sign(on) * HATCH.thick, middle = (x0 + x) / 2;
  const lid: Block = { low: [middle - w, HATCH.high - tall, Math.min(z, stands)], high: [middle + w, HATCH.high + tall, Math.max(z, stands)] };
  sheets.push({ ...sideOf(lid, on, whole), stuff: "plate", fine: FINE.hatch, at: [10 * HATCH.kind - w, -tall, 2 * w, 2 * tall] });
  for (const side of ["x-", "x+", "y-", "y+"] as const) sheets.push({ ...sideOf(lid, side, whole), stuff: "plate", fine: FINE.small, at: [10 * HATCH.kind + 4, 0, 0, 0] });
  touches.push(sideOf(lid, on === "z+" ? "z-" : "z+", whole));
  return { sheets, touches };
}

/** The lowest and the highest corner of the pipes' box, for the look's programs: or a place high over the room, where there is none. */
export function pipesOf(boxes: readonly Boxed[]): [Triple, Triple] {
  const pipes = boxes.find(({ stuff }) => stuff === "wall");
  return [pipes?.low ?? [0, 1e5, 0], pipes?.high ?? [0, 1e5, 0]];
}
/** The beam is seen from below and from its two long sides; what runs along a wall shows one of its sides and an end. */
export const isBeam = ({ stuff, seen }: Boxed): boolean => stuff === "ceiling" && seen.length === 3 && seen[1][0] === seen[2][0];
/**
 * Where a lamp's light is shaded by the beam: over the slant that comes down from its head past the lower edge of the side it hangs before. Told as the way out of that slant, down and across the beam: along it
 * from a place to the lamp it is less than nothing in the light, and more in the shade. Nothing at all where there is no beam, as in the second room (`room`: the first one). Nothing else here can stand between a lamp and
 * what it lights: what runs under the ceiling along a wall lies higher, and the pipes' box is a corner.
 */
export function shadeOf(boxes: readonly Boxed[], room: Pick<PlanRoom, "cz" | "z">, at: Triple): Triple {
  const beam = boxes.find(isBeam);
  if (!beam || Math.abs(at[2] - room.cz) > room.z / 2) return [0, 0, 0];
  const k = beam.seen[1] === "x-" ? 0 : 2, slant = (beam.low[1] - at[1]) / ((at[k] < beam.low[k] ? beam.low : beam.high)[k] - at[k]);
  return k ? [0, -1, slant] : [slant, -1, 0];
}

/**
 * How far along a rail a lamp has to move so that it does not hang in one of the boxes, nor so near before one that half of its light lies on that as a glaring patch: `p` is where it was to hang, `way` the way the rail
 * runs, and `within` how far it goes on there, back and on. The lamp goes to the nearer side that has a rail, and keeps so far off;
 * where neither has one it goes to the rail's end, never past it.
 */
export function clearOf(boxes: readonly Block[], p: Triple, way: Triple, within: Pair = [-Infinity, Infinity], off = 0.55): number {
  const k = Math.abs(way[0]) > 0.5 ? 0 : 2, on = Math.sign(way[k]);
  for (const { low, high } of boxes) {
    if ([0, 1, 2].some((i) => p[i] <= low[i] - (i === k ? off : 0) || p[i] >= high[i] + (i === k ? off : 0))) continue;
    const ways = [low[k] - off - p[k], high[k] + off - p[k]].map((v) => v * on), there = ways.filter((v) => v > within[0] - 1e-6 && v < within[1] + 1e-6);
    const nearest = (there.length > 0 ? there : ways).reduce((best, v) => (Math.abs(v) < Math.abs(best) ? v : best));
    return Math.min(within[1], Math.max(within[0], nearest));
  }
  return 0;
}

/** Whether a place on a wall, or on the ceiling, is clear of all of them by so much. */
export const isClear = (boxes: readonly Block[], p: Triple, off: number) => boxes.every((box) => apart(box, { low: p, high: p }, off, off));

/** What is left of a stretch of a wall at some height, and so far out from it, once the boxes that stand there have taken theirs; and whether it ends at one. */
export function besideBoxes(boxes: readonly Block[], wall: Wall, [from, to]: Pair, high: number, deep: number): { from: number; to: number; ends: [boolean, boolean] }[] {
  let left = [{ from, to, ends: [false, false] as [boolean, boolean] }];
  for (const box of boxes) {
    if (box.low[1] > high || box.high[1] < high) continue;
    const [[a, b], [near, far]] = ([[wall.dx, wall.dz], [wall.nx, wall.nz]] as const).map(([x, z]) => [box.low, box.high].map((p) => (p[0] - wall.ox) * x + (p[2] - wall.oz) * z).sort((p, q) => p - q));
    if (near >= deep || far <= 1e-6) continue;
    left = left.flatMap((part) => (b <= part.from + 1e-6 || a >= part.to - 1e-6 ? [part] : [
      ...(a > part.from + 1e-6 ? [{ from: part.from, to: a, ends: [part.ends[0], true] as [boolean, boolean] }] : []),
      ...(b < part.to - 1e-6 ? [{ from: b, to: part.to, ends: [true, part.ends[1]] as [boolean, boolean] }] : []),
    ]));
  }
  return left;
}
