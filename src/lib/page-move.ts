import type { PageMove } from "./theme";

/** How the page coming in starts, by the theme's choice (`ThemeSettings.pageMove`): it ends where it is, seen. */
const COMING = { fade: "", rise: ";translate:0 28px", zoom: ";scale:.96" } as const;

/**
 * How one page gives way to the next (D965), in the theme's stylesheet (`StoreThemeStyles`), once per page: React's
 * `<ViewTransition>` around each page (`PageMove`, in the templates of the store's and Kaizena Flow's own site's routes) gives the
 * leaving page and the coming one the class `kzp`, and on a store's pages (`products`) a product's picture keeps its name from its
 * card to its page (class `kzm`, `morphName()`), so the browser moves it there. The old page fades out quickly and the new one comes
 * in a little after, as the theme says (none set: a fade). The header (`kzh`) and the phone's bottom bar (`kzb`), both of class
 * `kzc`, stay put above both, the picture flies between them. Where the theme says None, or for a visitor who prefers less motion,
 * nothing is named: the next page is there at once. Every byte is on every page: keep it short.
 */
export function pageMoveCss(move: PageMove | undefined, products: boolean): string {
  const none = "*{view-transition-name:none!important}";
  if (move === "none") return none;
  return [
    "::view-transition{pointer-events:none}",
    "::view-transition-old(.kzp){animation:kzo .15s linear both}",
    "::view-transition-new(.kzp){animation:kzi .3s ease-out .08s both}",
    "@keyframes kzo{to{opacity:0}}",
    `@keyframes kzi{from{opacity:0${COMING[move ?? "fade"]}}}`,
    "[data-hiding-header]{view-transition-name:kzh;view-transition-class:kzc}",
    "[data-default-bar]{view-transition-name:kzb;view-transition-class:kzc}",
    // The page coming in is drawn after the picture, so the picture is lifted above it; the header and the bar above all.
    products ? "::view-transition-group(.kzm){animation-duration:.4s;z-index:1}" : "",
    "::view-transition-group(.kzc){animation:none;z-index:2}",
    "::view-transition-old(.kzc){display:none}",
    "::view-transition-new(.kzc){animation:none}",
    `@media(prefers-reduced-motion:reduce){${none}}`,
  ].join("");
}
