import { PATH_DEFAULTS, type PartMotion, type ScrollWaypoint } from "./motion";
import { waypointShare } from "./motion-waypoint-share";

/**
 * The scroll scrubber (D985): a scroll effect seen at any moment of a part's pass across the screen, from 0 (its top comes into view
 * at the foot of the screen) to 1 (its bottom leaves at the top), as CSS scroll timelines count it (`view()`, *cover*). The scrubber
 * moves nothing itself: it scrolls the sample box, or the canvas, to where the part is at that share, so what is seen is the effect
 * exactly as the page plays it. Pure.
 */

/** Where a part is in a scroller: its top in the scroller's content, its height, and the scroller's height and furthest scroll. */
export type Pass = { top: number; height: number; screen: number; max: number };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** The scroll that puts the part at a share of its pass, kept to what the scroller can reach. */
export function scrollForShare(share: number, pass: Pass): number {
  const at = pass.top - pass.screen + clamp(share, 0, 1) * (pass.screen + pass.height);
  return clamp(at, 0, Math.max(0, pass.max));
}

/** The share of its pass a part is at for a scroll (the inverse of `scrollForShare()` where the scroller can reach it). */
export function shareAt(scroll: number, pass: Pass): number {
  const total = Math.max(1, pass.screen + pass.height);
  return clamp((scroll - pass.top + pass.screen) / total, 0, 1);
}

/** The shares of its pass the scroller can reach: a part at the top of the page is in view before any scroll. */
export function reach(pass: Pass): { from: number; to: number } {
  return { from: shareAt(0, pass), to: shareAt(Math.max(0, pass.max), pass) };
}

export type ScrubMark = { key: "from" | "to" | "outFrom" | "outTo"; waypoint: ScrollWaypoint; share: number };

/**
 * A scroll path's waypoints (D961) as shares of the pass, for the scrubber's marks: where it starts and arrives, and where it starts
 * to go and is gone when it goes out. Other effects run over the whole pass and have none.
 */
export function scrubMarks(motion: PartMotion | undefined, height: number, screen: number): ScrubMark[] {
  const scroll = motion?.scroll;
  if (scroll?.effect !== "path") return [];
  const path = scroll.path ?? {};
  const marks: { key: ScrubMark["key"]; waypoint: ScrollWaypoint }[] = [
    { key: "from", waypoint: path.from ?? PATH_DEFAULTS.from },
    { key: "to", waypoint: path.to ?? PATH_DEFAULTS.to },
  ];
  if (path.out !== undefined) {
    marks.push({ key: "outFrom", waypoint: path.outFrom ?? PATH_DEFAULTS.outFrom }, { key: "outTo", waypoint: path.outTo ?? PATH_DEFAULTS.outTo });
  }
  return marks.flatMap((mark) => {
    const share = waypointShare(mark.waypoint, height, screen);
    return share === undefined ? [] : [{ ...mark, share }];
  });
}

/** Play through: the share at a moment of a run there and back (0 → 1 → 0) that lasts `length` milliseconds, eased in and out. */
export function playShare(elapsed: number, length: number): number {
  const t = clamp(elapsed / Math.max(1, length), 0, 1);
  const there = t < 0.5 ? t * 2 : (1 - t) * 2;
  return there * there * (3 - 2 * there);
}
