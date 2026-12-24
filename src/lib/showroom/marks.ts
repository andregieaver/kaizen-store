// What a gallery's walls have been through since they were painted (D1080): places gone over again with a small roller or a brush, holes filled where works hung before, a rub where a
// frame was carried past; and the one thing in each room that somebody put there afterwards, a duct or a cable up the wall. Rare and quiet, and never where a work, its plaque or a door is.
// Worked out from the plan by the room's own numbers. Pure arithmetic, no three.js.

import { arrival } from "./arrival";
import { besideBoxes } from "./breaks";
import { allGlass } from "./glass-pieces";
import { builtStretch, wallsOf } from "./hanging";
import type { HangingPlan, PlanRoom, Wall } from "./hanging";
import { PLAQUE, plaquePlace, PROUD } from "./options";
import type { Pair, PlaqueKey, Triple } from "./options";
import { breaksOf, CARD, DOOR_TOP, LEAF, leafOf, SKIRT } from "./solid";
import type { Sheet } from "./solid";

/** So many a showroom has at most: the shader asks each of them for every dot of a wall. */
export const MARKS = 24;
/** What each kind is, by its number in the shader (`mended` in `glsl/paint.ts`): how far it reaches from its middle, along the wall and up, how high its middle lies, and how many of so many are of it. */
export const MARK_KINDS: readonly { name: "odd" | "rolled" | "brushed" | "filled" | "rubbed" | "touched"; half: Pair; high: Pair; often: number }[] = [
  // Gone over on another day with another roller: the one place or two that whoever looks along the wall does see.
  { name: "odd", half: [0.17, 0.4], high: [0.75, 2.1], often: 0 },
  { name: "rolled", half: [0.17, 0.24], high: [0.6, 2.5], often: 9 },
  { name: "brushed", half: [0.13, 0.12], high: [0.4, 2.4], often: 5 },
  { name: "filled", half: [0.32, 0.06], high: [1.5, 2.1], often: 4 },
  { name: "rubbed", half: [0.16, 0.05], high: [0.5, 1.2], often: 2 },
  // The grey that hands leave round a switch: only where there is one, never by chance.
  { name: "touched", half: [0.15, 0.13], high: [1, 1.1], often: 0 },
];
/** A wall has one of them on so many metres, or on more where a showroom has long walls. */
const EACH = 2.3;
/** So far they keep from works and plaques, from each other and from the corners. */
const CLEAR = { work: 0.07, next: 0.9, corner: 0.35 };
/** Most of what is gone over is gone over when works are hung anew: so many of all marks lie beside a work, no further from it than this. */
const BESIDE = { share: 0.6, far: 0.45 };

/** What runs up a wall keeps so far from works, plaques and the door beside it, lies so near a corner, and is this by its number in the shader (`loose` in `glsl/paint.ts`). */
const RUNS = { clear: 0.12, near: 1, kinds: ["duct", "cable"] } as const;
/** The plates by the number `fittings` in `solid.ts` gives them, and half the height of a socket's. */
const PLATE = { socket: 1, switch: 2, half: 0.0405 } as const;

/** One of them: its wall, how far along it and how high its middle is, which kind it is, and a chance number of its own from 0 to 1. */
export interface Mark { wall: Wall; s: number; y: number; kind: number; lot: number }
type Box = readonly [from: number, to: number, low: number, high: number];

/** What a wall has that paint must leave alone, along it and up. */
export function taken(plan: HangingPlan, room: PlanRoom, wall: Wall, plaques: PlaqueKey): Box[] {
  const boxes: Box[] = plan.placements
    .filter((p) => p.room === room.index && p.nx === wall.nx && p.nz === wall.nz)
    .flatMap((p): Box[] => {
      const s = (p.x - wall.ox) * wall.dx + (p.z - wall.oz) * wall.dz;
      const label = plaquePlace(plaques, p.w, p.h, p.y, CARD.high, p.rows);
      const [x, y] = [s + label.x, p.y + label.y];
      return [[s - p.w / 2, s + p.w / 2, p.y - p.h / 2, p.y + p.h / 2], [x - PLAQUE.wide / 2, x + PLAQUE.wide / 2, y - CARD.high / 2, y + CARD.high / 2]];
    });
  const { passage } = plan;
  if (passage && wall.dz === 0 && [passage.south, passage.north].some((z) => Math.abs(wall.oz - z) < 1e-6)) boxes.push([(wall.length - passage.x) / 2 - 0.1, (wall.length + passage.x) / 2 + 0.1, 0, passage.h + 0.3]);
  const leaf = room.index === 0 ? leafOf(plan, plaques) : null;
  if (leaf?.wall.name === wall.name) boxes.push([leaf.at - LEAF.wide / 2 - LEAF.frame, leaf.at + LEAF.wide / 2 + LEAF.frame, 0, DOOR_TOP]);
  return boxes;
}

/** The screen it is judged by, a wide one. */
const WIDE = { width: 1440, height: 810, focal: 405 / Math.tan((21 * Math.PI) / 180) };
/** Where a visitor comes in: the room, and the walls of it that are turned to them by more than a quarter. */
export function frontOf(plan: HangingPlan): { room: number; walls: readonly Wall["name"][] } {
  const { x, z, yaw } = arrival(plan, WIDE);
  const room = plan.rooms.find((one) => Math.abs(x - one.cx) <= one.x / 2 && Math.abs(z - one.cz) <= one.z / 2) ?? plan.rooms[0];
  return { room: room.index, walls: wallsOf(room).filter(({ nx, nz }) => nx * Math.sin(yaw) + nz * Math.cos(yaw) > 0.25).map(({ name }) => name) };
}

/** From where to where a wall is seen: beside a corner window, and beside the pipes that are boxed in there (`breaks.ts`), which are a corner to whatever is on it. */
export function seenStretch(plan: HangingPlan, room: PlanRoom, wall: Wall, plaques: PlaqueKey): Pair {
  const whole = builtStretch(plan, room, wall), [part] = besideBoxes(breaksOf(plan, { plaques }), wall, whole, 0, CARD.thick);
  return [part.from, part.to];
}

const numbered = (name: (typeof MARK_KINDS)[number]["name"]) => MARK_KINDS.findIndex((kind) => kind.name === name);
const kindBy = (lot: number): number => {
  let left = lot * MARK_KINDS.reduce((sum, { often }) => sum + often, 0);
  return Math.max(0, MARK_KINDS.findIndex(({ often }) => (left -= often) < 0));
};

/** Where the sockets are, or the light is switched on: the middles of those plates. Without a kind, of all that is screwed to the walls. */
export const platesAmong = (pieces: readonly Pick<Sheet, "stuff" | "at" | "o" | "u" | "v">[], kind?: "socket" | "switch"): Triple[] =>
  pieces.filter(({ stuff, at }) => stuff === "plate" && (!kind || Math.round(at[0] / 10) === PLATE[kind])).map(({ o, u, v }) => o.map((x, i) => x + (u[i] + v[i]) / 2) as Triple);

/** A passage that is painted as the rooms are is rubbed at the height of an elbow, where two who meet in it keep to its sides: twice on one of them, once on the other. */
function rubbedThrough({ passage }: HangingPlan, own: readonly [number, number]): Mark[] {
  if (!passage) return [];
  const { x, south, north, length } = passage;
  const kind = numbered("rubbed");
  const side = own[0] % 2 ? 1 : -1;
  return [0.27, 0.71, 0.45].map((share, k) => {
    const lot = (0.618034 * (own[1] + 1) + 0.37 * k) % 1;
    const s = k < 2 ? side : -side;
    const wall: Wall = { name: s < 0 ? "west" : "east", ox: s * (x / 2 - PROUD), oz: s < 0 ? south : north, dx: 0, dz: s, nx: -s, nz: 0, length };
    return { wall, s: length * (share + 0.12 * (lot - 0.5)), y: 0.98 + 0.17 * ((lot * 7) % 1), kind, lot: 0.02 + 0.96 * lot };
  });
}

const alongOf = (wall: Wall, x: number, z: number) => (x - wall.ox) * wall.dx + (z - wall.oz) * wall.dz;
const isOn = (wall: Wall, x: number, z: number) => Math.abs((x - wall.ox) * wall.nx + (z - wall.oz) * wall.nz) < 0.05;

/**
 * The one thing in each room that somebody put there after the painters: a duct, or a cable that two clips hold, painted over with the wall. It runs from a socket up to the ledge, or, where no
 * socket has its wall to itself so far, up beside a corner from the skirting. None where there is no such place. In the room a visitor comes into it is on a wall they face, if it can be: what lies
 * behind them tells them nothing. A floor that mirrors is too soft to show a cable: over one it is always the duct. Where the owner wants no details of a real building there is none.
 */
export function looseOf(plan: HangingPlan, plaques: PlaqueKey, own: readonly [number, number], sockets: readonly Triple[] = [], mirrored = false): (Mark | null)[] {
  if (plan.building === false) return plan.rooms.map(() => null);
  const front = frontOf(plan);
  return plan.rooms.map((room) => {
    const lot = 0.02 + 0.96 * ((0.618034 * (own[0] + 1) + 0.414214 * (own[1] + 1) + 0.37 * room.index) % 1);
    const walls = wallsOf(room).filter((wall) => !allGlass(plan, room, wall.name)).map((wall) => ({ wall, stretch: seenStretch(plan, room, wall, plaques), boxes: taken(plan, room, wall, plaques) }));
    const free = (places: (one: (typeof walls)[number]) => { s: number; y: number }[]) =>
      walls.flatMap((one) =>
        places(one)
          .filter(({ s }) => s > one.stretch[0] + 0.05 && s < one.stretch[1] - 0.05 && Math.min(s, one.wall.length - s) < RUNS.near)
          .filter(({ s }) => one.boxes.every(([left, right]) => s < left - RUNS.clear || s > right + RUNS.clear))
          .map((place) => ({ wall: one.wall, ...place })),
      );
    const over = free(({ wall }) => sockets.filter(([x, , z]) => isOn(wall, x, z)).map(([x, y, z]) => ({ s: alongOf(wall, x, z), y: y + PLATE.half })));
    const corners = free(({ wall }) => [0.13, wall.length - 0.13].map((s) => ({ s, y: SKIRT.high })));
    const faced = [over, corners].map((places) => places.filter(({ wall }) => room.index === front.room && front.walls.includes(wall.name)));
    const all = [...faced, over, corners].find((places) => places.length > 0) ?? [];
    return all.length ? { ...all[Math.floor(lot * all.length)], kind: !mirrored && (lot * 7) % 1 < 0.5 ? 1 : 0, lot } : null;
  });
}

/**
 * All of a showroom's. `own`: its own two numbers (`ownNumber`), so no two showrooms have the same and one that is opened again has its own. `switches`: where the light is switched on.
 * `painted`: whether the passage between its rooms is painted as they are. `loose`: what runs up a wall, where nothing is mended.
 */
export function marksOf(plan: HangingPlan, plaques: PlaqueKey, own: readonly [number, number], switches: readonly Triple[] = [], painted = false, loose: readonly (Mark | null)[] = []): Mark[] {
  const through = painted ? rubbedThrough(plan, own) : [];
  const walls = plan.rooms.flatMap((room) => wallsOf(room).filter((wall) => !allGlass(plan, room, wall.name)).map((wall) => ({ room, wall, stretch: seenStretch(plan, room, wall, plaques) })));
  const each = Math.max(EACH, walls.reduce((sum, { stretch: [from, to] }) => sum + to - from, 0) / (MARKS - switches.length - through.length - walls.length / 2));
  const made: Mark[] = [...through];
  walls.forEach(({ room, wall, stretch: [from, to] }, k) => {
    let last = Math.imul(1 + own[0] + 256 * own[1], 7919) + Math.imul(k + 1, 104729);
    const chance = () => {
      last = (Math.imul(last, 1664525) + 1013904223) >>> 0;
      return last / 2 ** 32;
    };
    const run = loose[room.index];
    const boxes = [...taken(plan, room, wall, plaques), ...(run?.wall.name === wall.name ? [[run.s, run.s, run.y, room.h] as const] : [])];
    const here: Mark[] = switches
      .filter(([x, , z]) => isOn(wall, x, z))
      .map(([x, y, z]) => ({ wall, s: alongOf(wall, x, z), y, kind: numbered("touched"), lot: 0.02 + 0.96 * chance() }));
    // Two or three of a room's walls have one that is seen.
    const place = walls.filter((one) => one.room === room).findIndex((one) => one.wall === wall);
    const odd = (place + own[0] + room.index) % 4 < 2 + (own[1] % 2);
    const count = Math.max(1, Math.round((to - from) / each));
    const works = plan.placements.filter((p) => p.room === room.index && p.nx === wall.nx && p.nz === wall.nz);
    for (let i = 0; i < count; i += 1) {
      const wanted = odd && i === 0 ? numbered("odd") : kindBy(chance());
      const near = works.length > 0 && chance() < BESIDE.share;
      for (let tried = 0; tried < 60; tried += 1) {
        // Where a wall is full there is no room for what was wanted, but for something smaller, and somewhere else.
        const kind = tried < 30 ? wanted : kindBy(chance());
        const { half: [a, b], high: [low, high] } = MARK_KINDS[kind];
        let s = from + ((i + chance()) * (to - from)) / count;
        let y = low + (high - low) * chance();
        if (near && tried < 30) {
          const work = works[Math.floor(chance() * works.length)];
          s = alongOf(wall, work.x, work.z) + (chance() < 0.5 ? -1 : 1) * (work.w / 2 + a + CLEAR.work + BESIDE.far * chance());
          y = Math.min(high, Math.max(low, work.y + work.h * (chance() - 0.35)));
        }
        const lot = 0.02 + 0.96 * chance();
        if (s - a < from + CLEAR.corner || s + a > to - CLEAR.corner || y + b > room.h - 0.5) continue;
        if (boxes.some(([left, right, under, over]) => s + a > left - CLEAR.work && s - a < right + CLEAR.work && y + b > under - CLEAR.work && y - b < over + CLEAR.work)) continue;
        if (here.some((other) => Math.hypot(other.s - s, other.y - y) < CLEAR.next)) continue;
        here.push({ wall, s, y, kind, lot });
        break;
      }
    }
    made.push(...here);
  });
  return made.slice(0, MARKS);
}

/** The same as the shader is told them: where each one's middle is, and its kind with its chance number after the point. One that is not there lies far off. After all of them what runs up a wall in each of two rooms. */
export function markNumbers(marks: readonly Mark[], loose: readonly (Mark | null)[] = []): [number, number, number, number][] {
  const told = (one: Mark | null | undefined): [number, number, number, number] => (one ? [one.wall.ox + one.s * one.wall.dx, one.y, one.wall.oz + one.s * one.wall.dz, one.kind + one.lot] : [1e5, 0, 1e5, 0]);
  return [...Array.from({ length: MARKS }, (_, i) => told(marks[i])), ...[0, 1].map((i) => told(loose[i]))];
}
