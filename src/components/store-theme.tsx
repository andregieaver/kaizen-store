import { siteFontFamilies } from "@/lib/fonts";
import { type SiteFonts } from "@/lib/fonts-schema";
import { pageMoveCss } from "@/lib/page-move";
import { STORE_THEME_SELECTOR, themeCss, type StoreTheme } from "@/lib/theme";

import { breakpointsOf, type Breakpoints } from "@/lib/breakpoints";
import { boxCss, breakpointClassCss } from "@/lib/part-css";

import { FontLinks } from "./font-links";
import { BreakpointSheet } from "./part-styles";

/** A short name for a stylesheet's text, so a changed theme is a new stylesheet to React. */
function hash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/**
 * A store's look in the head of each of its pages (D60): its fonts from
 * Kaizen's copies (D59), their files found through those stylesheets, not preloaded (D1007), and its theme's colours and sizes. The `<html>`
 * carries the theme's choices (`themeAttributes`). Its screen sizes' breakpoint
 * classes (D179) serve what is drawn outside a page's rows: the standard header,
 * the listing, the gallery. On the routes whose pages give way smoothly (`moves`: a store's or Kaizena Flow's site's), the theme's
 * sheet ends with how (D965, `pageMoveCss()`): once a page, not in each page's template.
 */
export function StoreThemeStyles({
  store,
  rowSizes,
  moves,
}: {
  store: { id: string; theme: StoreTheme; fonts: SiteFonts };
  rowSizes?: Breakpoints;
  moves?: boolean;
}) {
  // On a site's routes (`moves`), its box too (D1051): the whole site in a box of so many pixels, with its exceptions.
  const box = moves ? boxCss(store.theme.settings.layout.box) : "";
  const css = themeCss(store.theme.settings, STORE_THEME_SELECTOR) + (moves ? pageMoveCss(store.theme.settings.pageMove) : "") + (box && `\n${box}`);
  return (
    <>
      <FontLinks families={siteFontFamilies(store.fonts)} />
      <BreakpointSheet breakpoints={breakpointsOf(store.theme.settings)} />
      {/* Rows on Kaizena Flow's own pages are drawn at the default sizes (owner null), so its layouts pass the defaults and keep
          that sheet if the theme's sizes ever differ. Store layouts pass nothing. */}
      {rowSizes && breakpointClassCss(rowSizes, "media") !== breakpointClassCss(breakpointsOf(store.theme.settings), "media") && <BreakpointSheet breakpoints={rowSizes} />}
      <style href={`theme-${store.id}-${hash(css)}`} precedence="theme">
        {css}
      </style>
    </>
  );
}
