/**
 * Hanging a showroom's works by hand (D1068): the arithmetic between a pointer on the screen, a wall of the room and what a page keeps
 * (`ShowroomBlock.hang`). Pure, in metres as the hanging plan is (`showroom/hanging.ts`), and fetched only with the tool that uses it
 * (`src/components/inline-edit/showroom-arrange.tsx`), never by a visitor's room.
 */
import { roomHanging, roomSettings } from "./showroom";
import { suitedFrames, type FramedWork } from "./showroom-frames";
import { SHOWROOM_HUNG_MAX, SHOWROOM_SCALE, SHOWROOM_SIDE_CM, type ShowroomHanging, type ShowroomHung, type ShowroomLook } from "./showroom-choices";
import { handWall, HANGING, sees, stretchAt, type HandLimits, type HangingPlan, type HangingRun, type HungWork, type Vec3 } from "./showroom/hanging";
import type { GivenFrame, Room } from "./showroom/options";

export type ScreenPoint = { x: number; y: number };
/**
 * A room that is open, for whoever hangs its works by hand: the room, the canvas it is drawn on, and the works it hangs, in its order,
 * each with its product's id, its title and its smallest picture. `all`: every work of the page, also those this browser is not shown, for the frames that suit them; what they are
 * made of is told to who may change the look alone (`toldOf()`).
 */
export type ArrangeScene = { room: Room; stage: HTMLCanvasElement; works: readonly { id: string; title: string; picture: string; bare?: boolean }[]; all: readonly FramedWork[]; sideCm?: number };
/** A place on a wall: how far along it from its left end as a visitor faces it, and how high. */
export type WallPlace = { s: number; y: number };

/** The longest side a work may hang at, in metres, however it is resized: the room stays a room (`SHOWROOM_HUNG_CM`). */
const SIDE = { min: 0.1, max: 3 };

const tenth = (cm: number) => Math.round(cm * 10) / 10;

/** The wall a hung work is on. */
export const runOf = (plan: HangingPlan, work: Pick<HungWork, "room" | "run">): HangingRun | undefined =>
  plan.runs.find((run) => run.room === work.room && run.name === work.run);

/**
 * What a hanging by hand starts from (D1080): the works nobody gave a size keep the one they hang at now, however many works hang later. Named
 * only where it is not the size they come in.
 */
export function startOf(room: Pick<Room, "workAtIndex">, count: number): ShowroomHanging {
  const free = Array.from({ length: count }, (_, i) => room.workAtIndex(i)).find((work) => work?.unsized);
  const side = free && Math.round(Math.max(free.width, free.height) * 100);
  return { ...(side && side !== SHOWROOM_SIDE_CM.usual ? { side } : {}), works: {} };
}

/**
 * The works as the room hangs them now, as a page keeps them: every work shown is named with its wall, its place and its size, so what
 * the owner sees is what is saved, whatever is added to the collection later. `scales` is each work's size beside the size it comes in,
 * in the works' order; `kept` is the hanging the page had, whose works that are not shown now keep their places while there is room.
 */
export function hangingOf(plan: HangingPlan, ids: readonly string[], scales: readonly number[], kept?: ShowroomHanging | null): ShowroomHanging {
  const works: Record<string, ShowroomHung> = {};
  ids.forEach((id, i) => {
    const hung = plan.placements[i];
    const run = hung && runOf(plan, hung);
    if (!hung || !run) return;
    const scale = Math.round((scales[i] ?? 1) * 1000) / 1000;
    works[id] = {
      at: { room: hung.room === 1 ? 1 : 0, wall: handWall(run), x: tenth((hung.s - run.length / 2) * 100), y: tenth(hung.y * 100) },
      ...(scale !== 1 ? { scale } : {}),
    };
  });
  for (const [id, one] of Object.entries(kept?.works ?? {})) {
    if (Object.keys(works).length >= SHOWROOM_HUNG_MAX) break;
    if (!Object.hasOwn(works, id)) works[id] = one;
  }
  // Never narrower than the rooms were when the works were first hung by hand, to the millimetre above: a work made larger may make
  // them grow, and made smaller again lets them back.
  return { width: kept?.width ?? Math.ceil(plan.rooms[0].x * 1000) / 10, ...(kept?.side ? { side: kept.side } : {}), works };
}

/** Each work's size beside the size it comes in, in the works' order, as a hanging says it. */
export const scalesOf = (hang: ShowroomHanging | null | undefined, ids: readonly string[]): number[] =>
  ids.map((id) => (hang && Object.hasOwn(hang.works, id) ? hang.works[id].scale : undefined) ?? 1);

/** An open room that knows what its works are made of, as the server tells who may change its look: a visitor's page does not carry it. */
export const toldOf = (scene: ArrangeScene, made: Readonly<Record<string, FramedWork["made"]>>): ArrangeScene => ({ ...scene, all: scene.all.map((work) => ({ ...work, made: made[work.id] })) });

/** The frames an open room's works hang in by a look (D1080), as the server gives them once it is saved; none where one frame is for all. */
export function framesIn(scene: ArrangeScene, look: ShowroomLook): GivenFrame[] {
  const frames = suitedFrames(look, scene.all, scene.sideCm);
  return look.frames === "suited" ? scene.works.map((work) => frames[work.id] ?? null) : [];
}

/**
 * Hangs an open room as a hanging says, at once; none: the room hangs its works by the plan again. `look`: the look that changes with it, in the same breath, or
 * the room would be built twice.
 */
export function hangRoom(scene: ArrangeScene, hang: ShowroomHanging | null, look?: ShowroomLook): void {
  scene.room.set({ ...(look ? { ...roomSettings(look, scene.works.length), workFrames: framesIn(scene, look) } : {}), ...roomHanging(hang ?? undefined, scene.works.map((work) => work.id)) });
}

/** A hanging read in one order, so two that hang the same works the same way read the same; empty for none. */
export function hangKey(hang: ShowroomHanging | null | undefined): string {
  if (!hang) return "";
  const works = Object.keys(hang.works)
    .sort()
    .flatMap((id) => {
      const { at, scale } = hang.works[id];
      if (!at && (scale === undefined || scale === 1)) return [];
      return [[id, at ? [at.room, at.wall, at.x, at.y] : null, scale === undefined || scale === 1 ? null : scale]];
    });
  return works.length === 0 ? "" : JSON.stringify([hang.width ?? null, works, ...(hang.side ? [hang.side] : [])]);
}

/** Where a line of sight meets the plane of a wall, on the wall or beyond its ends; null when it looks away from it. */
export function onPlane(run: HangingRun, origin: Vec3, direction: Vec3): (WallPlace & { t: number }) | null {
  const facing = direction.x * run.nx + direction.z * run.nz;
  if (facing >= -1e-6) return null;
  const t = ((run.ox - origin.x) * run.nx + (run.oz - origin.z) * run.nz) / facing;
  if (t <= 0) return null;
  const [x, z] = [origin.x + direction.x * t, origin.z + direction.z * t];
  return { s: (x - run.ox) * run.dx + (z - run.oz) * run.dz, y: origin.y + direction.y * t, t };
}

/** The wall a line of sight lands on, of the walls works hang on, and where; the nearest that can be seen, or null. Through the passage it goes on to the wall behind. */
export function wallAt(plan: HangingPlan, origin: Vec3, direction: Vec3): (WallPlace & { run: HangingRun }) | null {
  let best: (WallPlace & { run: HangingRun; t: number }) | null = null;
  for (const run of plan.runs) {
    const hit = onPlane(run, origin, direction);
    const high = plan.rooms[run.room]?.h ?? 0;
    if (!hit || hit.s < 0 || hit.s > run.length || hit.y < 0 || hit.y > high || (best && hit.t >= best.t)) continue;
    if (run.hole && hit.s > run.hole[0] && hit.s < run.hole[1] && hit.y < (plan.passage?.h ?? 0)) continue;
    const place = { x: run.ox + run.dx * hit.s, y: hit.y, z: run.oz + run.dz * hit.s };
    if (sees(plan, origin, place)) best = { ...hit, run };
  }
  return best && { run: best.run, s: best.s, y: best.y };
}

/**
 * A work's middle on a wall, kept clear of the wall's ends (or the passage), the floor and the ceiling as the plan keeps a work hung by
 * hand: `hand` is the plan's own (`HangingPlan.hand`), which differs where the plaques hang under the works (D1077).
 */
export function onWall(run: HangingRun, high: number, w: number, h: number, place: WallPlace, hand: HandLimits = HANGING): WallPlace {
  const within = (value: number, low: number, top: number) => Math.min(Math.max(low, top), Math.max(low, value));
  const [from, to] = stretchAt(run, place.s);
  return {
    s: within(place.s, from + w / 2 + hand.edge, to - w / 2 - hand.end),
    y: within(place.y, h / 2 + hand.low, high - h / 2 - hand.top),
  };
}

/**
 * The corners of a work on its wall, a little off the wall: top left, top right, bottom right and bottom left as a visitor faces it.
 */
export function cornersOf(run: HangingRun, place: WallPlace, w: number, h: number, off = 0.05): Vec3[] {
  const at = (along: number, up: number): Vec3 => ({
    x: run.ox + run.dx * (place.s + along) + run.nx * off,
    y: place.y + up,
    z: run.oz + run.dz * (place.s + along) + run.nz * off,
  });
  return [at(-w / 2, h / 2), at(w / 2, h / 2), at(w / 2, -h / 2), at(-w / 2, -h / 2)];
}

/**
 * The least and the most a work may be resized to on a wall, as a share of the size it comes in (`width` and `height`, in metres,
 * without its frame): within what a page keeps, never a longest side under 10 cm or over 3 m, and never larger than the wall.
 */
export function scaleLimits(width: number, height: number, run: HangingRun, high: number, hand: HandLimits = HANGING): { min: number; max: number } {
  const longest = Math.max(width, height);
  const [from, to] = stretchAt(run, 0);
  const max = Math.min(SHOWROOM_SCALE.max, SIDE.max / longest, (to - from - hand.edge - hand.end - 0.1) / width, (high - hand.low - hand.top - 0.1) / height);
  const min = Math.min(Math.max(SHOWROOM_SCALE.min, SIDE.min / longest), max);
  return { min, max };
}

/**
 * The CSS transform (`matrix3d`, from the box's top left corner) that lays a flat box of `w` by `h` pixels on four points of the screen:
 * its top left, top right, bottom right and bottom left. Null when the four points are no four-sided shape.
 */
export function quadMatrix(w: number, h: number, points: readonly ScreenPoint[]): string | null {
  if (points.length !== 4 || !(w > 0 && h > 0)) return null;
  const from = [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ];
  // Eight unknowns of the 3 by 3 matrix whose last one is 1, two rows for each corner.
  const rows: number[][] = [];
  from.forEach(([x, y], i) => {
    const { x: u, y: v } = points[i];
    rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  });
  for (let col = 0; col < 8; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < 8; row += 1) if (Math.abs(rows[row][col]) > Math.abs(rows[pivot][col])) pivot = row;
    if (Math.abs(rows[pivot][col]) < 1e-10) return null;
    [rows[col], rows[pivot]] = [rows[pivot], rows[col]];
    for (let row = 0; row < 8; row += 1) {
      if (row === col) continue;
      const share = rows[row][col] / rows[col][col];
      for (let k = col; k < 9; k += 1) rows[row][k] -= share * rows[col][k];
    }
  }
  const [a, b, c, d, e, f, g, i] = rows.map((row, n) => row[8] / row[n]);
  if (![a, b, c, d, e, f, g, i].every(Number.isFinite)) return null;
  return `matrix3d(${[a, d, 0, g, b, e, 0, i, 0, 0, 1, 0, c, f, 0, 1].map((value) => Number(value.toPrecision(10))).join(",")})`;
}
