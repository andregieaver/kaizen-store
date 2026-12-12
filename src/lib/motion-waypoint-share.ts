/**
 * Where a scroll path's waypoint (D961, `SCROLL_WAYPOINTS` in motion.ts) is in a part's pass across the screen, for the runtime where
 * CSS has no scroll timelines: 0 as its top comes into view, 1 as its bottom leaves, from its height and the screen's. As CSS has them,
 * *fully in view* is all of it on the screen or, taller than the screen, the screen full of it; *starts to leave* the same on the way
 * out. Apart from motion.ts so the runtime loads no catalogue. Undefined for a name that is no waypoint.
 */
export function waypointShare(waypoint: string, height: number, screen: number): number | undefined {
  const total = Math.max(1, height + screen);
  switch (waypoint) {
    case "enters":
      return 0;
    case "inside":
      return Math.min(height, screen) / total;
    case "centre":
      return 0.5;
    case "leaves":
      return Math.max(height, screen) / total;
    case "gone":
      return 1;
    default:
      return undefined;
  }
}
