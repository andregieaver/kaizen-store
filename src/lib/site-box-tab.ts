import type { SiteBox } from "./part-css";
import { themeTabValue, withThemeTab, type ThemeSettings, type ThemeTabValue } from "./theme";

/*
 * The page builder's Theme tab with the boxed site in it (D1051), apart from `themeTabValue()` and `withThemeTab()`: theme.ts ships
 * whole on the admin's Design page, which has no room for the box, and `site-box.ts` stays free of theme.ts for a site's pages.
 */

/**
 * A site's box as a theme keeps it: none when nothing is boxed and there is no exception. The exceptions are as the Theme tab made them
 * and `siteBoxSchema` checked them on the way in (a kind or a term, at most 40); this file reaches no part-css.ts, so the server's
 * theme reads stay small (`route-load.baseline.json`).
 */
export function cleanBox(box: SiteBox | undefined): SiteBox | undefined {
  if (!box || (!box.boxed && !box.rules?.length)) return undefined;
  return {
    boxed: box.boxed,
    ...(box.width !== undefined && { width: box.width }),
    ...(box.outside && { outside: box.outside }),
    ...(box.rules?.length && { rules: box.rules }),
  };
}

/** The page builder's Theme tab's value (`themeTabValue()`) with the site's box in it; null: not boxed. */
export const boxTabValue = (settings: ThemeSettings): ThemeTabValue => ({ ...themeTabValue(settings), box: settings.layout.box ? structuredClone(settings.layout.box) : null });

/** The theme with the tab's value in it (`withThemeTab()`), its box too: null takes the box away, left out (a tab from before it) keeps it. */
export function withBoxTab(settings: ThemeSettings, value: ThemeTabValue): ThemeSettings {
  const next = withThemeTab(settings, value);
  if (value.box === undefined) return next;
  const { box: _box, ...layout } = next.layout;
  void _box;
  const box = cleanBox(value.box ?? undefined);
  return { ...next, layout: { ...layout, ...(box && { box }) } };
}
