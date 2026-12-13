import type { BackgroundEffect, EnterEffect, GradientStyle, HoverEffect, ScrollEffect } from "./motion";

/** An effect's hint by its list and name, as the admin's languages key them (`blocks.motion.hints`: `enter.blur-up`, `gradient.marble`). */
export type MotionHintKey =
  | `enter.${EnterEffect}`
  | `hover.${HoverEffect}`
  | `scroll.${ScrollEffect}`
  | `background.${BackgroundEffect}`
  | `gradient.${GradientStyle}`;

/**
 * The motion library's hints in English: one short line on what each effect does, shown under it in the builder's pickers (`useHint` in
 * motion-fields.tsx) where the admin's language has none. Apart from the catalogues in motion.ts, which the builder's canvas needs for
 * each effect's parts (`targets`), so the canvas's first scripts carry no hint (the builder's budget, `e2e/signed-in/admin-scripts.spec.ts`):
 * only the pickers, loaded where they are drawn, bring them. Every effect has one, and nothing else (`Record`).
 */
export const MOTION_HINTS: Record<MotionHintKey, string> = {
  "enter.fade": "Appears gently.",
  "enter.fade-up": "Rises into place.",
  "enter.fade-down": "Drops into place.",
  "enter.fade-left": "Slides in from the right.",
  "enter.fade-right": "Slides in from the left.",
  "enter.zoom-in": "Grows from a little smaller.",
  "enter.zoom-out": "Settles down from a little larger.",
  "enter.pop": "Springs in with a small overshoot.",
  "enter.blur-in": "Comes into focus.",
  "enter.blur-up": "Comes into focus as it rises.",
  "enter.wipe-left": "Uncovered from the left.",
  "enter.wipe-up": "Uncovered from the bottom.",
  "enter.iris": "Opens from the centre.",
  "enter.flip-x": "Turns up around its top edge.",
  "enter.flip-y": "Turns around its left edge.",
  "enter.rotate-in": "Straightens from a slight tilt.",
  "enter.words": "Each word rises in turn.",
  "enter.words-blur": "Each word comes into focus in turn.",
  "enter.chars": "Each letter appears in turn (short texts).",
  "enter.lines": "Each line rises in turn.",
  "hover.lift": "Rises with a soft shadow.",
  "hover.grow": "Gets a little bigger.",
  "hover.float": "Bobs gently while pointed at.",
  "hover.tilt": "Leans towards the pointer, in 3D.",
  "hover.magnetic": "Follows the pointer a little.",
  "hover.spotlight": "A soft light follows the pointer.",
  "hover.follow": "Drifts after the pointer wherever it is on the screen; give layers different strengths for depth.",
  "hover.glow": "A soft glow in the site's accent colour.",
  "hover.shine": "A glint sweeps across.",
  "hover.image-zoom": "The picture inside grows, cropped by its frame.",
  "hover.dim": "Its neighbours fade back.",
  "scroll.parallax": "Drifts slower than the page.",
  "scroll.parallax-fast": "Drifts faster than the page.",
  "scroll.drift-left": "Slides sideways as the page scrolls.",
  "scroll.drift-right": "Slides the other way.",
  "scroll.fade-scroll": "Fades in on the way in, out on the way out.",
  "scroll.scale-up": "Grows as it comes into view.",
  "scroll.scale-down": "Shrinks to its size as it comes into view.",
  "scroll.blur-scroll": "Sharpens as it comes into view.",
  "scroll.rotate": "Turns slightly as the page scrolls.",
  "scroll.path": "Slides, fades, grows and turns between two points as the page scrolls, and back on the way up.",
  "scroll.read": "Its words go from faint to full, one by one, as the page scrolls.",
  "scroll.unveil": "Starts as a smaller card with round corners and opens out to fill its place as it comes into view.",
  "scroll.draw": "Its lines and icons draw themselves as they come into view.",
  "scroll.sideways": "Holds still while its columns slide past sideways as the page scrolls.",
  "background.parallax": "The background moves slower than the page.",
  "background.zoom-scroll": "Grows as the page scrolls.",
  "background.blur-scroll": "Sharpens as it comes into view.",
  "background.fade-scroll": "Fades in as it comes into view.",
  "background.ken-burns": "Zooms and pans very slowly, on its own.",
  "background.drift": "Glides sideways very slowly, on its own.",
  "gradient.shift": "Two to four colours flowing across, at an angle.",
  "gradient.aurora": "Soft blobs of colour drifting and blending.",
  "gradient.mesh": "Soft spots of colour, still.",
  "gradient.conic": "Colours turning slowly around the centre.",
  "gradient.radial": "Colours spreading softly from a point you place.",
  "gradient.marble": "Lines of ink stirred into waves on water: the first colour is the water, the others the ink.",
};
