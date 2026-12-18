import type { StoreTheme, ThemeSettings } from "./theme";

/*
 * Two versions of a look compared (D358), apart from `version-compare.ts`'s pages: the theme's Versions dialog loads this alone, so the
 * admin's Design pages carry no page schema to tell two looks apart (`scripts/bundle-budget.mjs`).
 */

/** The areas of a look a person knows, each the settings it holds. */
export const LOOK_AREAS = ["base", "colours", "fonts", "headings", "buttons", "corners", "layout", "productCards", "elements", "sectionStyles", "hover", "checkout", "consent", "breakpoints", "library"] as const;
export type LookArea = (typeof LOOK_AREAS)[number];

const AREA_KEYS: Record<Exclude<LookArea, "base">, (keyof ThemeSettings)[]> = {
  colours: ["mode", "visitorSwitch", "light", "dark"],
  fonts: ["fonts"],
  headings: ["headings"],
  buttons: ["buttons"],
  corners: ["corners"],
  layout: ["layout"],
  productCards: ["productCards"],
  elements: ["elements"],
  sectionStyles: ["sectionStyles"],
  hover: ["hover"],
  checkout: ["checkout"],
  consent: ["consent"],
  breakpoints: ["breakpoints"],
  library: ["library"],
};

/** Which areas of a look differ between two versions of it (the theme it is built on, its colours, fonts, …), in `LOOK_AREAS`' order. */
export function compareLooks(before: StoreTheme, after: StoreTheme): LookArea[] {
  const out: LookArea[] = [];
  if (before.base !== after.base) out.push("base");
  for (const area of LOOK_AREAS) {
    if (area === "base") continue;
    const keys = AREA_KEYS[area];
    const a = JSON.stringify(keys.map((k) => before.settings[k] ?? null));
    const b = JSON.stringify(keys.map((k) => after.settings[k] ?? null));
    if (a !== b) out.push(area);
  }
  return out;
}
