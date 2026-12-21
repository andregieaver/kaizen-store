import type { Widen } from "./common.en";

/**
 * The boxed site's settings in the builder's Theme tab and a page's settings (D1051), in a catalogue of their own as a showroom's are
 * (`showroom-settings.en.ts`): answered by the editor's words action when they open (`panelWords` asked with `"box"`).
 */
export const siteBoxEn = {
  legend: "Boxed layout",
  boxed: "Box the whole site",
  boxedHint: "The header, the pages and the footer sit in a box in the middle of the window, with a colour around it. No row spreads wider than the box, full-width rows included.",
  width: "Box width",
  outside: "Colour around the box",
  outsideHint: "Empty: a shade of the page's background.",
  exceptions: "Exceptions",
  exceptionsHint: "Box or unbox some pages. A page's own choice wins, then a category's or tag's, then a kind of page's, then the whole site's.",
  where: "Where",
  kinds: { page: "Pages", article: "Articles", product: "Products", listing: "Category, tag and blog pages" },
  category: "Category: {name}",
  tag: "Tag: {name}",
  boxedChoice: "Boxed",
  fullChoice: "Full width",
  siteWidth: "The site's width",
  add: "Add an exception",
  remove: "Remove",
  page: "Layout",
  pageChoices: { site: "As the site", boxed: "Boxed", full: "Full width" },
  pageHint: "Boxed puts this page, its header and its footer in a box in the middle of the window.",
  /** A carousel row's arrows (D1049), here because the builder's own words have no room left (`admin-text-reach.scan.test.ts`). */
  arrowStep: "Columns an arrow moves",
} as const;

export type SiteBoxMessages = Widen<typeof siteBoxEn>;
