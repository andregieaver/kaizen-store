import { FX_NOSCRIPT_CSS, type MotionNeeds } from "@/lib/motion-attrs";

import { MotionRuntime } from "./motion-runtime";

/** Where the motion sheet is served, named by its content's hash. Written by `node scripts/motion-sheet.mjs` (D1021): do not edit. */
export const MOTION_SHEET = "/kaizen/motion.c2a550e0.css";

/**
 * The motion sheet (D1021): `src/app/motion.css`, which the site's own stylesheet no longer holds, linked by what draws something it
 * styles. React puts the link in the head once however often it is drawn, and holds the paint (and a client navigation) until it has
 * loaded, so nothing is drawn unstyled first.
 */
export function MotionSheet() {
  return <link rel="stylesheet" href={MOTION_SHEET} precedence="motion" />;
}

/**
 * What a page with motion (D128) adds to what it draws: the motion sheet when anything on it is drawn by it (`needs.css`), a
 * `<noscript>` style that shows every part still waiting for a waypoint (no scripts, no waypoints), and the runtime when something
 * needs it (`motionNeeds()`), so pages without motion carry and load none of them; the runtime starts the click script too, where a
 * part does something when clicked (D966).
 */
export function MotionSupport({ needs }: { needs: MotionNeeds }) {
  return (
    <>
      {needs.css && <MotionSheet />}
      {needs.view && (
        <noscript>
          <style dangerouslySetInnerHTML={{ __html: FX_NOSCRIPT_CSS }} />
        </noscript>
      )}
      {(needs.js || needs.clicks) && <MotionRuntime />}
    </>
  );
}
