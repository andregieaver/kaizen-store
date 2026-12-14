import type { Sides, Spacing } from "./part-styles";

/**
 * The spacing scale (D984): six named steps, XS to XXL, for the space inside a part, the space above and below it, and between a
 * row's columns. A step is a shortcut to a number of pixels: what is stored is the number, as a side typed by hand is, so a page
 * draws the same whoever set it and nothing new is read on the site. The steps grow as the eye reads space (roughly half again each
 * time), and the largest is the most a row's gap may be (`GRID_GAP_MAX`). Pure.
 */
export const SPACE_STEPS = [
  { key: "xs", label: "XS", px: 8 },
  { key: "s", label: "S", px: 16 },
  { key: "m", label: "M", px: 24 },
  { key: "l", label: "L", px: 40 },
  { key: "xl", label: "XL", px: 64 },
  { key: "xxl", label: "XXL", px: 96 },
] as const;

export type SpaceStep = (typeof SPACE_STEPS)[number]["key"];

/** The step a number of pixels is, 0 for none, or null when it is no step (typed by hand). */
export function stepOf(px: number | null | undefined): SpaceStep | 0 | null {
  if (!px) return 0;
  return SPACE_STEPS.find((step) => step.px === px)?.key ?? null;
}

const NONE: Sides = { top: 0, right: 0, bottom: 0, left: 0 };

/** The one value four sides share (inside: all four; outside: above and below, the two a step sets), or null when they differ. */
export function sharedSpace(spacing: Spacing | undefined, kind: "padding" | "margin"): number | null {
  const sides = { ...NONE, ...spacing?.[kind] };
  const used = kind === "padding" ? [sides.top, sides.right, sides.bottom, sides.left] : [sides.top, sides.bottom];
  return used.every((value) => value === used[0]) ? used[0] : null;
}

/**
 * Spacing with a step laid on: inside, all four sides; outside, above and below (the sides keep their own, so a part nudged sideways
 * stays where it is). 0 takes the space away; a kind left with nothing is left out.
 */
export function withStep(spacing: Spacing | undefined, kind: "padding" | "margin", px: number): Spacing {
  const sides = { ...NONE, ...spacing?.[kind] };
  const next: Sides = kind === "padding" ? { top: px, right: px, bottom: px, left: px } : { ...sides, top: px, bottom: px };
  const out: Spacing = { ...spacing };
  if (Object.values(next).every((value) => value === 0)) delete out[kind];
  else out[kind] = next;
  return out;
}
