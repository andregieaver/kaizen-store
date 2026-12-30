// What the walls have been through since they were built (D1080), one thing at a time: where it is, and why there. `glsl/worn.ts` draws it. Pure arithmetic, no three.js.
//
// Judges were shown the same rooms with and without. A field of soft clouds over every wall, though photographs have one as strong, is taken for a texture, and a crack or a few dark scuffs on a wall
// that is even otherwise for decoration. What speaks for a photograph is faint and has a cause that one sees with it: a joint between two boards, two holes over a work from the one before, the place where
// hands turn round a corner. A smear by itself in the middle of a wall was "placed, not worn in".
// So no picture somebody has of a room shows two of a kind, which were taken for something laid on with a stamp; and they are where one looks: as near to the works as a wall has room for them.

import { allGlass } from "./glass-pieces";
import { wallsOf } from "./hanging";
import type { HangingPlan, PlanRoom, Wall } from "./hanging";
import { MARK_KINDS, seenStretch, taken } from "./marks";
import type { Mark } from "./marks";
import type { Pair, PlaqueKey, Triple } from "./options";
import { LEAF, leafOf, LEDGE, SKIRT } from "./solid";

/**
 * Each kind by its number in the shader. `joint`: two boards stand beside each other there. `lap`: so far up the roller went under the ledge, lane by lane. `filled`: the two holes a work hung from before.
 * `plate`: a socket nobody needs, closed and painted over, and the slot its cable came down in. `touched`: gone over with a small roller, which shines a little more than the paint round it. `hands`:
 * where people hold on to the wall as they turn round the edge of an opening. `rubbed`: something was carried past and touched the wall: that is grey, so it is darker than white paint and chalk on dark.
 * `length`: two lengths of skirting meet there. The last two are seen on dark paint alone. `dust`: what lies on the skirting. `lanes`: how the roller went up and down all of a wall.
 */
export const TRACES = ["joint", "lap", "filled", "plate", "touched", "hands", "rubbed", "length", "dust", "lanes"] as const;
export type TraceKind = (typeof TRACES)[number];
/** One of them: its wall, how far along it and how high its middle is, half its length and half its width, and a chance number of its own from 0 to 1. `up`: its length runs up the wall, not along it. */
export interface Trace { wall: Wall; kind: TraceKind; s: number; y: number; half: Pair; lot: number; up?: true }

/** Skirting comes in this length. */
export const LENGTH = 2.4;
/** So far a trace keeps from an opening and from the service door, what hung there before no further than that did, and what was carried through them hardly at all; from the ends of its wall; from sockets, switches and ducts; from what hangs there; from what is mended there; and from the next one. */
export const CLEAR = { door: 0.6, before: 0.4, carried: 0.1, corner: 0.35, fixed: 0.25, work: 0.05, mended: 0.1, next: 0.25 } as const;
/** Two hooks of one wire were so far apart. */
export const HOOKS: Pair = [0.6, 1.1];
/** Hands hold on to the wall so far from the edge they turn round, as far as the middle of what they leave there. The edge itself has marks of its own. */
export const HOLD: Pair = [0.15, 0.2];
/** Half of the place that was gone over for each hole; half of a closed socket with its rim; half of what shows of a joint; and a small roller's width. */
const [DAB, PLATE, SEAM, ROLLER] = [0.05, 0.05, 0.05, 0.095];
/** What is on a wall is the better placed the nearer it is to so far beside a work; and a wall has one of them on about so many metres. */
const [BESIDE, EACH] = [0.3, 3];
/** What the walls are dealt, beside the hands at an opening: in this order, begun by chance. */
const TURNS: readonly Exclude<TraceKind, "hands" | "length" | "dust" | "lanes">[] = ["plate", "rubbed", "touched", "joint", "filled", "lap"];
/** Two of a kind are at least this share of the room from each other, along it and across: no picture shows both. */
export const ACROSS = 0.5;
type Box = readonly [from: number, to: number, low: number, high: number];

/** One chance number after the other from 0 to 1, always the same ones for the same showroom. */
function chances(seed: number): () => number {
  let last = seed;
  return () => {
    last = (Math.imul(last, 1664525) + 1013904223) >>> 0;
    return last / 2 ** 32;
  };
}

/** The way through to the other room, or the service door with its frame, where a wall has one. */
function wayIn(plan: HangingPlan, room: PlanRoom, wall: Wall, leaf: ReturnType<typeof leafOf>): { kind: "passage" | "door"; box: Box } | null {
  const { passage } = plan, middle = wall.length / 2;
  if (passage && wall.dz === 0 && [passage.south, passage.north].some((z) => Math.abs(wall.oz - z) < 1e-6)) return { kind: "passage", box: [middle - passage.x / 2, middle + passage.x / 2, 0, passage.h] };
  if (room.index > 0 || leaf?.wall.name !== wall.name) return null;
  return { kind: "door", box: [leaf.at - LEAF.wide / 2 - LEAF.frame, leaf.at + LEAF.wide / 2 + LEAF.frame, 0, LEAF.high + LEAF.frame] };
}

/**
 * All of a showroom's. `own`: its own two numbers, so that no two have the same and one that is opened again has its own. `plates`: the middles of what is screwed to its walls. `loose`: what runs up a wall in
 * each room. `marks`: what is mended on them (`marksOf`), which has its places first.
 */
export function tracesOf(plan: HangingPlan, plaques: PlaqueKey, own: readonly [number, number], plates: readonly Triple[] = [], loose: readonly (Mark | null)[] = [], marks: readonly Mark[] = []): Trace[] {
  const chance = chances(Math.imul(3 + own[0] + 256 * own[1], 104729));
  const between = (low: number, high: number) => low + (high - low) * chance();
  const lot = () => 0.02 + 0.96 * chance();
  const leaf = leafOf(plan, plaques), { passage } = plan;
  // What is on the wall that the passage goes through: through that one sees the far wall of the second room with it.
  const before = new Set<TraceKind>();
  return plan.rooms.flatMap((room) => {
    const ledge = room.h - LEDGE.under - LEDGE.thick;
    const works = plan.placements.filter((p) => p.room === room.index);
    const parts = wallsOf(room).filter((wall) => !allGlass(plan, room, wall.name)).flatMap((wall) => {
      const alongOf = (x: number, z: number) => (x - wall.ox) * wall.dx + (z - wall.oz) * wall.dz, run = loose[room.index];
      const way = wayIn(plan, room, wall, leaf), opened = way?.kind === "passage", door = way?.kind === "door" ? leaf : null, doors = way ? [way.box] : [];
      const fixed: Box[] = [
        ...plates.filter(([x, , z]) => Math.abs((x - wall.ox) * wall.nx + (z - wall.oz) * wall.nz) < 0.05).map(([x, y, z]): Box => [alongOf(x, z), alongOf(x, z), y, y]),
        ...(run?.wall.name === wall.name ? [[run.s, run.s, run.y, room.h] as const] : []),
      ];
      // The way through and the door are asked for by themselves: how near to them something may be is not the same for all.
      const covers = taken(plan, room, wall, plaques).filter(([from, to]) => !doors.some(([left, right]) => from < left + 1e-6 && to > right - 1e-6));
      const mended = marks.filter((one) => one.wall.name === wall.name && Math.hypot(one.wall.ox - wall.ox, one.wall.oz - wall.oz) < 1e-6).map(({ s, y, kind }): Box => {
        const [a, b] = MARK_KINDS[kind].half;
        return [s - a, s + a, y - b, y + b];
      });
      const hung = works.filter((p) => p.nx === wall.nx && p.nz === wall.nz).map((p) => ({ s: alongOf(p.x, p.z), y: p.y, w: p.w, h: p.h }));
      const stretch = seenStretch(plan, room, wall, plaques), [from, to] = stretch;
      // An opening parts its wall in two, and a long wall has a thing for every three metres.
      const many = opened ? 2 : Math.max(1, Math.round((to - from) / EACH));
      return Array.from({ length: many }, (_, k) => ({ wall, stretch, opened, door, doors, fixed, covers, mended, hung, part: [from + ((to - from) * k) / many, from + ((to - from) * (k + 1)) / many] as Pair }));
    });
    type One = (typeof parts)[number];
    const made: { wall: Wall; box: Box }[] = [];
    const spot = (wall: Wall, s: number) => [wall.ox + s * wall.dx, wall.oz + s * wall.dz] as const;
    const apart = (boxes: readonly Box[], [left, right, low, high]: Box, far: number) => boxes.every(([l, r, under, over]) => right < l - far || left > r + far || high < under - far || low > over + far);
    /** Whether a place is on the wall, clear of its ends and its doors, and has no other trace beside it. What hangs may cover a joint, and what is mended lie over it, but over nothing else. */
    const clear = ({ wall, stretch: [from, to], doors, covers, mended, fixed }: One, box: Box, { covered = false, door = CLEAR.door as number, plate = CLEAR.fixed as number, patch = CLEAR.mended as number } = {}) => {
      const [x, z] = spot(wall, (box[0] + box[1]) / 2);
      const beside = (other: (typeof made)[number]) => { const [ox, oz] = spot(other.wall, (other.box[0] + other.box[1]) / 2); return Math.hypot(x - ox, z - oz) < 2 * CLEAR.next; };
      return (
        box[0] > from + CLEAR.corner && box[1] < to - CLEAR.corner && box[2] >= SKIRT.high && box[3] <= ledge && apart(doors, box, door) && apart(fixed, box, plate) && (covered || (apart(covers, box, CLEAR.work) && apart(mended, box, patch))) &&
        made.every((other) => (other.wall === wall ? apart([other.box], box, CLEAR.next) : !beside(other)))
      );
    };
    /** How far a place is from where whoever looks at a work sees it at once. */
    const off = ({ wall }: One, s: number) => { const [x, z] = spot(wall, s); return works.length ? Math.min(...works.map((p) => Math.abs(Math.hypot(x - p.x, z - p.z) - p.w / 2 - BESIDE))) : 0; };
    /** The best placed of some; none where the wall has no room for it. Not always the very nearest: no two showrooms are to look as if one hand had done them. */
    const best = (one: One, make: () => Trace | null): Trace | null => {
      let [found, least]: [Trace | null, number] = [null, Infinity];
      for (let tried = 0; tried < 40; tried += 1) {
        const some = make(), wide = some?.kind === "filled" ? some.half[0] - DAB : 0;
        const far = some ? Math.min(off(one, some.s - wide), off(one, some.s + wide)) + 0.5 * chance() : Infinity;
        if (far < least) [found, least] = [some, far];
      }
      return found;
    };
    /** One of the works that hang in a part of a wall, any of them. */
    const anyOf = ({ hung, part }: One) => { const here = hung.filter(({ s }) => s > part[0] && s < part[1]); return here.length ? here[Math.floor(chance() * here.length)] : null; };
    const put: Record<Exclude<TraceKind, "length" | "dust" | "lanes">, (one: One) => Trace | null> = {
      // From the skirting to the ledge, and behind a work as well.
      joint: (one) => best(one, () => {
        const half: Pair = [(ledge - SKIRT.high) / 2, 0.12], s = between(...one.part);
        return clear(one, [s - SEAM, s + SEAM, SKIRT.high, ledge], { covered: true }) ? { wall: one.wall, kind: "joint", s, y: SKIRT.high + half[0], half, lot: lot(), up: true } : null;
      }),
      // Over the works, where the lamps' light falls along the wall and shows how it was rolled.
      lap: (one) => best(one, () => {
        const half: Pair = [between(0.5, 1), 0.6], s = between(...one.part), y = ledge - half[1];
        return clear(one, [s - half[0], s + half[0], y - half[1], ledge]) ? { wall: one.wall, kind: "lap", s, y, half, lot: lot() } : null;
      }),
      // What hung there before was a little wider than what hangs there now, or higher.
      filled: (one) => best(one, () => {
        const work = anyOf(one);
        if (!work) return null;
        const over = work.w > HOOKS[1] - 0.2 || chance() < 0.4, far = over ? between(...HOOKS) / 2 : Math.max(HOOKS[0] / 2, work.w / 2 + between(0.1, 0.14));
        const s = work.s + between(-0.03, 0.03), y = over ? work.y + work.h / 2 + CLEAR.work + DAB + between(0.02, 0.25) : work.y + between(0.05, 0.5) * work.h;
        const holes = [-far, far].map((aside): Box => [s + aside - DAB, s + aside + DAB, y - DAB, y + DAB]);
        return y > 1.45 && holes.every((hole) => clear(one, hole, { door: CLEAR.before, patch: CLEAR.before })) ? { wall: one.wall, kind: "filled", s, y, half: [far + DAB, DAB], lot: lot() } : null;
      }),
      plate: (one) => best(one, () => {
        const low = 0.3 - PLATE, s = between(...one.part), half: Pair = [(ledge - low) / 2, PLATE];
        return clear(one, [s - PLATE, s + PLATE, low, ledge]) ? { wall: one.wall, kind: "plate", s, y: low + half[0], half, lot: lot(), up: true } : null;
      }),
      // Something of the work before was painted over right beside this one, which hides a part of that.
      touched: (one) => best(one, () => {
        const work = anyOf(one), side = chance() < 0.5 ? 1 : -1, half: Pair = [between(0.16, 0.3), ((chance() < 0.6 ? 2 : 3) * ROLLER) / 2 + 0.01];
        if (!work) return null;
        const edge = work.s + (side * work.w) / 2, s = edge + side * half[1] * between(-0.1, 0.6), y = work.y + between(-0.2, 0.5) * work.h, shown = [edge + side * (CLEAR.work + 0.001), s + side * half[1]];
        return clear(one, [Math.min(...shown), Math.max(...shown), y - half[0], y + half[0]]) ? { wall: one.wall, kind: "touched", s, y, half, lot: lot(), up: true } : null;
      }),
      hands: (one) => best(one, () => {
        const half: Pair = [0.12, 0.08], hold = between(...HOLD), y = between(1.24, 1.42), side = chance() < 0.5 ? 1 : -1;
        // At the service door they are on the side it opens at.
        const s = one.opened ? one.wall.length / 2 + side * (passage!.x / 2 + hold) : one.door ? one.door.at - one.door.hinge * (LEAF.wide / 2 + LEAF.frame + hold) : NaN;
        return clear(one, [s - half[1], s + half[1], y - half[0], y + half[0]], { door: 0.06, plate: 0.05 }) ? { wall: one.wall, kind: "hands", s, y, half, lot: lot(), up: true } : null;
      }),
      // Beside a way in, no higher than a trolley is; and where there is none, under a corner of a work, which went along the wall there as it was hung.
      rubbed: (one) => best(one, () => {
        const work = anyOf(one), side = chance() < 0.5 ? 1 : -1, [way] = one.doors;
        if (way) {
          const half: Pair = [between(0.16, 0.3), 0.04], s = way[side > 0 ? 1 : 0] + side * (half[0] + between(CLEAR.carried, 0.6)), y = between(0.5, 0.9);
          return clear(one, [s - half[0], s + half[0], y - half[1], y + half[1]], { door: CLEAR.carried - 0.001 }) ? { wall: one.wall, kind: "rubbed", s, y, half, lot: lot() } : null;
        }
        if (!work) return null;
        const half: Pair = [between(0.09, 0.15), 0.035], s = work.s + side * (work.w / 2 - between(0.04, 0.12)), y = work.y - work.h / 2 - CLEAR.work - half[0] - between(0.001, 0.04);
        return clear(one, [s - half[1], s + half[1], y - half[0], y + half[0]]) ? { wall: one.wall, kind: "rubbed", s, y, half, lot: lot(), up: true } : null;
      }),
    };
    const all: Trace[] = [];
    const add = (one: Trace | null) => {
      if (!one) return false;
      const { wall, kind, s, y, half, up } = one, [a, b] = kind === "joint" ? [SEAM, half[0]] : up ? [half[1], half[0]] : half;
      made.push({ wall, box: [s - a, s + a, y - b, y + b] });
      all.push(one);
      return true;
    };
    // First the edge people turn round. Then the walls, the far ones first: a visitor comes in from the south and sees those before the others.
    const edge = parts.find(({ opened }) => opened) ?? parts.find(({ door }) => door), first = Math.floor(chance() * TURNS.length);
    if (edge) add(put.hands(edge));
    const far = ({ wall, part }: One) => spot(wall, (part[0] + part[1]) / 2)[1];
    /** One picture can show both, but for two that stand across the room from each other, corner to corner. */
    const together = (one: Trace, other: Trace) => { const [x, z] = spot(one.wall, one.s), [u, v] = spot(other.wall, other.s); return Math.abs(x - u) < ACROSS * room.x || Math.abs(z - v) < ACROSS * room.z; };
    let next = [...TURNS.slice(first), ...TURNS.slice(0, first)];
    for (const one of [...parts].sort((a, b) => far(a) - far(b))) {
      // Where there is no room for what comes next there may be for what comes after it.
      const found = next.find((kind) => {
        const trace = room.index > 0 && one.wall.nz > 0.5 && before.has(kind) ? null : put[kind](one);
        return trace !== null && !all.some((other) => other.kind === kind && together(trace, other)) && add(trace);
      });
      if (found) next = [...next.filter((kind) => kind !== found), found];
    }
    for (const { wall, kind } of all) if (wall === edge?.wall && edge.opened && room.index === 0) before.add(kind);
    return all;
  });
}

/** What every wall of a showroom has, all along it: the roller's lanes, dust on the skirting, and the places where two lengths of that meet. */
export function allAlong(plan: HangingPlan, plaques: PlaqueKey, own: readonly [number, number]): Trace[] {
  const chance = chances(Math.imul(5 + own[0] + 256 * own[1], 15485863)), leaf = leafOf(plan, plaques);
  return plan.rooms.flatMap((room) =>
    wallsOf(room).filter((wall) => !allGlass(plan, room, wall.name)).flatMap((wall) => {
      const [from, to] = seenStretch(plan, room, wall, plaques), way = wayIn(plan, room, wall, leaf);
      const runs: Pair[] = way ? [[from, way.box[0]], [way.box[1], to]] : [[from, to]];
      return runs.filter(([a, b]) => b - a > 0.3).flatMap(([a, b]): Trace[] => {
        const half: Pair = [(b - a) / 2 - SKIRT.thick, SKIRT.thick / 2], first = chance() < 0.5;
        // Whoever laid it began at one end with a whole length, and what is left at the other was cut off the last.
        const meet = Array.from({ length: Math.floor((b - a - 0.3) / LENGTH) }, (_, k) => (first ? a + (k + 1) * LENGTH : b - (k + 1) * LENGTH));
        const lot = () => 0.02 + 0.96 * chance(), up: Pair = [(room.h - LEDGE.under - LEDGE.thick - SKIRT.high) / 2, (b - a) / 2];
        return [{ wall, kind: "lanes", s: (a + b) / 2, y: SKIRT.high + up[0], half: up, lot: lot(), up: true }, { wall, kind: "dust", s: (a + b) / 2, y: SKIRT.high, half, lot: lot() }, ...meet.map((s): Trace => ({ wall, kind: "length", s, y: SKIRT.high / 2, half: [0.3, SKIRT.high / 2], lot: lot() }))];
      });
    }),
  );
}

/** So far before its wall a trace is drawn, or before the skirting, or over it. */
export const BEFORE = 0.0008;
/**
 * How far the graphics card pulls a trace to the eye besides, in how much deeper a wall lies from one dot to the next. A corner of the trace is not rounded as its wall's is, and that is all it has to make up for. A whole dot
 * of it would be more than a label is thick, on a wall seen at a slant from three metres on: then the traces under labels lay over them.
 */
export const PULLED = 0.03;
/** Light comes to a wall from over it, and by so much for each metre from the side where its room's middle is (`comes` in `glsl/paint.ts`). */
const ASIDE = 0.12;
/**
 * The same as the graphics card is told them, a flat piece for each. `on`: where on it a corner is, in metres from its middle, along it and across, and how much light comes along the wall there, from the
 * right as whoever faces it sees it. `what`: its kind, its chance number and half of its size.
 */
export function tracePieces(traces: readonly Trace[]): Record<"position" | "on" | "what", Float32Array<ArrayBuffer>> & { index: number[] } {
  const [position, on, what] = [3, 3, 4].map((n) => new Float32Array(traces.length * 4 * n));
  const index: number[] = [];
  traces.forEach(({ wall, kind, s, y, half: [a, b], lot, up }, i) => {
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([h, v], k) => {
      // Along the wall as whoever faces it reads it, from left to right, and up it.
      const [along, high] = up ? [h * b, v * a] : [h * a, v * b], c = i * 4 + k;
      // Dust lies flat: what is up for the others is towards the wall for it.
      const [out, over] = kind === "dust" ? [b - high, BEFORE] : [kind === "length" ? SKIRT.thick + BEFORE : BEFORE, high];
      position.set([wall.ox + (s + along) * wall.dx + out * wall.nx, y + over, wall.oz + (s + along) * wall.dz + out * wall.nz], c * 3);
      on.set([...(up ? [high, along] : [along, high]), ASIDE * (wall.length / 2 - s)], c * 3);
      what.set([TRACES.indexOf(kind), lot, a, b], c * 4);
    });
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  return { position, on, what, index };
}
