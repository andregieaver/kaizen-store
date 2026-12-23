// How the glass on the garden lets the sun into the photoreal room (D1080), as numbers for the shader (`glsl/windows.ts`): which stretches of
// it the sun stands before, their bars, and the blinds before them. Pure arithmetic, so a test can hold it against a sum done by hand.

import type { Glass } from "./glass-pieces";
import { SILL_DEEP } from "./glass-pieces";
import { BLIND } from "./options";
import type { Triple } from "./options";
import { shareOf } from "./straight";
import type { View } from "./straight";

type Four = [number, number, number, number];
/** At most so many stretches of glass have the sun before them: it stands to the right (+x) and in front (+z), so a room's east wall and the first room's south end. */
export const SUNNY = 4;
/** Nearer to the glass than this, in metres, a ray alone tells what stands in the sun's way: the frame, and the blinds with their wand. */
export const NEAR_GLASS = { bare: SILL_DEEP / 2 + 0.004, hung: BLIND.inside + BLIND.wide / 2 + 0.024 };

/**
 * For each stretch four numbers of each kind. `at`: where it starts on the floor (x, z), how long and how high it is. `way`: the way it runs
 * and the way out (x, z of each). `bars`: how long a pane is, and half of what its bars take: of one between two panes, of the post it starts
 * with, and of the one it ends with. `row`: the blinds' first middle, how far apart they hang, how many there are (none: 0) and their turn.
 */
export interface GlassNumbers { at: Four[]; way: Four[]; bars: Four[]; row: Four[] }

export function glassNumbers(glasses: readonly Glass[], sun: Triple): GlassNumbers {
  const none = (): Four => [0, 0, 0, 0];
  const made: GlassNumbers = { at: [], way: [], bars: [], row: [] };
  for (const { o, along, out, long, high, bars, panes, row } of glasses.filter((one) => one.out[0] * sun[0] + one.out[2] * sun[2] > 0.05).slice(0, SUNNY)) {
    const barAt = (s: number) => (bars.find((bar) => Math.abs(bar.at - s) < 1e-6)?.wide ?? 0) / 2;
    made.at.push([o[0], o[2], long, high]);
    made.way.push([along[0], along[2], out[0], out[2]]);
    made.bars.push([panes[0][1] - panes[0][0], barAt(panes[0][1]), barAt(0), barAt(long)]);
    made.row.push(row ? [row.first, row.pitch, row.count, row.turn] : none());
  }
  for (const list of Object.values(made) as Four[][]) while (list.length < SUNNY) list.push(none());
  return made;
}

/** Half of what a slat hides of a line that goes `lean` metres along the glass for each metre out through it: edge on it hides next to nothing. */
export const slatHides = (turn: number, lean: number): number => (BLIND.wide / 2) * Math.abs(Math.sin(turn) - Math.cos(turn) * lean);

/** How much of the sun gets past a stretch's bars and blinds, taken over all of it: for the camera, which closes for sunlit walls. */
export function sunShare(glass: Glass, sun: Triple): number {
  const straight = glass.out[0] * sun[0] + glass.out[2] * sun[2];
  if (straight <= 0.05) return 0;
  const lean = (glass.along[0] * sun[0] + glass.along[2] * sun[2]) / straight;
  const bars = glass.bars.reduce((sum, bar) => sum + bar.wide + Math.abs(lean) * bar.deep, 0) / glass.long;
  const cloth = glass.row ? Math.min(1, (2 * slatHides(glass.row.turn, lean)) / glass.row.pitch) : 0;
  return Math.max(0, 1 - bars) * (1 - cloth);
}
/** How much a stretch of garden counts beside one of sunlit floor, when the camera closes for what is bright. */
const GARDEN_COUNTS = 0.35;

/** How much of the garden is seen past a stretch's blinds, looking `lean` metres along it for each metre out. */
export const seenPast = (glass: Glass, lean: number): number => (glass.row ? Math.max(0, 1 - (2 * slatHides(glass.row.turn, lean)) / glass.row.pitch) : 1);

/**
 * How much of the picture is garden, or floor the sun falls on through the glass, as far as the camera closes for them (`closesFor` in
 * `straight.ts`). A room is photographed for the room: for the garden it closes little, and what is outside comes out pale, and its sky all but white.
 */
export function glassBright(view: View, glasses: readonly Glass[], sun: Triple): number {
  return glasses.reduce((sum, glass) => {
    const { o, along, out, long, high } = glass;
    const at = (s: number, y: number, off = 0): Triple => [0, 1, 2].map((k) => o[k] + along[k] * s + (k === 1 ? y : 0) + out[k] * off) as Triple;
    // Looked at aslant, slats hide more.
    const from = [0, 1, 2].map((k) => view.eye[k] - o[k]);
    const off = Math.max(0.3, -(from[0] * out[0] + from[2] * out[2]));
    const lean = (long / 2 - (from[0] * along[0] + from[2] * along[2])) / off;
    const garden = shareOf([at(0, 0), at(long, 0), at(long, high), at(0, high)], view) * seenPast(glass, lean);
    const lit = sunShare(glass, sun);
    if (lit <= 0) return sum + GARDEN_COUNTS * garden;
    // The patch on the floor reaches so far in, and aside, as the sun is low and slanting.
    const straight = out[0] * sun[0] + out[2] * sun[2];
    const [aside, reach] = [((along[0] * sun[0] + along[2] * sun[2]) / sun[1]) * high, (straight / sun[1]) * high];
    return sum + GARDEN_COUNTS * garden + 0.6 * lit * shareOf([at(0, 0), at(long, 0), at(long - aside, 0, -reach), at(-aside, 0, -reach)], view);
  }, 0);
}
