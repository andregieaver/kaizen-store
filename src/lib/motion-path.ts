import {
  DEFAULT_PATH,
  FROM_THE_RIGHT,
  PATH_DEFAULTS,
  POSE_KEYS,
  POSE_LIMITS,
  WAYPOINT_IDS,
  waypointBefore,
  type PartMotion,
  type ScrollPath,
  type ScrollPose,
  type ScrollWaypoint,
} from "./motion";
import { lean, tidy } from "./motion-edit";
import { withParts, type PageBlock, type PageRow } from "./page-content";

/**
 * Scroll paths in the builder (D961, `docs/scroll-paths.md`): the ways in and out a person picks with one press, and the edits of a
 * path. Apart from `motion-edit.ts` so that only the path's fields, loaded when a path is chosen, carry them.
 */

/** The ways in and out a person picks with one press (their words are the builder's); the numbers are under Customise. */
export const PATH_PRESETS_IN = {
  right: FROM_THE_RIGHT,
  left: { x: -160, scale: 90, opacity: 0 },
  below: { y: 120, opacity: 0 },
  above: { y: -120, opacity: 0 },
  zoom: { scale: 60, opacity: 0 },
  turn: { y: 60, rotate: -12, opacity: 0 },
  focus: { blur: 12, opacity: 0 },
} as const satisfies Record<string, ScrollPose>;
export const PATH_PRESETS_OUT = {
  up: { y: -120, opacity: 0 },
  left: { x: -160, opacity: 0 },
  right: { x: 160, opacity: 0 },
  shrink: { scale: 70, opacity: 0 },
  fade: { opacity: 0 },
} as const satisfies Record<string, ScrollPose>;

/** A pose with only what moves: each channel within its limits, whole, and left out where it is the part's own. */
export function leanPose(pose: ScrollPose | undefined): ScrollPose | undefined {
  if (!pose) return undefined;
  const next: ScrollPose = {};
  for (const key of POSE_KEYS) {
    const value = pose[key];
    if (value === undefined || !Number.isFinite(value)) continue;
    const { min, max, neutral } = POSE_LIMITS[key];
    const kept = Math.min(max, Math.max(min, Math.round(value)));
    if (kept !== neutral) next[key] = kept;
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

/** The path a part's motion has: its own, or the one a path without numbers is drawn with. */
export const pathOf = (motion: PartMotion | undefined): ScrollPath => (motion?.scroll?.effect === "path" ? (motion.scroll.path ?? DEFAULT_PATH) : DEFAULT_PATH);

/** The waypoints that may follow `after` going down the page (a way's second point, or the way out's first). */
export const waypointsAfter = (after: ScrollWaypoint, including = false): ScrollWaypoint[] =>
  WAYPOINT_IDS.filter((point) => (including && point === after) || waypointBefore(after, point));

/**
 * Changes a scroll path: the patch's keys over the path's, each pose leaned, the defaults left out, and every waypoint kept in order
 * going down the page (a first point moved past its second takes the second along to the next one; the way out never starts before
 * the way in has arrived).
 */
export function patchPath(motion: PartMotion | undefined, patch: Partial<ScrollPath>): PartMotion | undefined {
  const merged: ScrollPath = { ...pathOf(motion), ...patch };
  const order = (first: ScrollWaypoint, second: ScrollWaypoint): [ScrollWaypoint, ScrollWaypoint] => {
    if (waypointBefore(first, second)) return [first, second];
    const at = WAYPOINT_IDS.indexOf(first);
    return at < WAYPOINT_IDS.length - 1 ? [first, WAYPOINT_IDS[at + 1]] : [WAYPOINT_IDS[at - 1], first];
  };
  const [from, to] = order(merged.from ?? PATH_DEFAULTS.from, merged.to ?? PATH_DEFAULTS.to);
  // The way out starts where the way in ends at the earliest; a path that arrives as it is gone has no way out. A way out whose
  // numbers are all the part's own is kept (`{}`), so its fields stay while a person moves them.
  const out = merged.out === undefined || to === "gone" ? undefined : (leanPose(merged.out) ?? {});
  const firstOut = merged.outFrom ?? PATH_DEFAULTS.outFrom;
  const [outFrom, outTo] = order(waypointBefore(firstOut, to) ? to : firstOut, merged.outTo ?? PATH_DEFAULTS.outTo);
  const path: ScrollPath = {
    in: leanPose(merged.in),
    from: from === PATH_DEFAULTS.from ? undefined : from,
    to: to === PATH_DEFAULTS.to ? undefined : to,
    out,
    outFrom: !out || outFrom === PATH_DEFAULTS.outFrom ? undefined : outFrom,
    outTo: !out || outTo === PATH_DEFAULTS.outTo ? undefined : outTo,
    ease: merged.ease === PATH_DEFAULTS.ease ? undefined : merged.ease,
  };
  return tidy({ ...motion, scroll: { ...motion?.scroll, effect: "path", path: lean(path) } });
}

/** Which preset a pose is, by its numbers; null where it is a person's own. */
export function presetOf<Id extends string>(presets: Record<Id, ScrollPose>, pose: ScrollPose | undefined): Id | null {
  const same = (a: ScrollPose | undefined, b: ScrollPose | undefined) => JSON.stringify(leanPose(a) ?? {}) === JSON.stringify(leanPose(b) ?? {});
  return (Object.keys(presets) as Id[]).find((id) => same(presets[id], pose)) ?? null;
}

/** Whether a part of these rows or blocks moves along a scroll path: then the page carries the path's rules (`PATH_CSS`), once. */
export function hasScrollPath(rows: PageRow[] = [], blocks: PageBlock[] = []): boolean {
  const parts = [...rows, ...rows.flatMap((row) => row.columns.flatMap((column) => [column, ...withParts(column.blocks)])), ...withParts(blocks)];
  return parts.some((part) => part.motion?.scroll?.effect === "path");
}
