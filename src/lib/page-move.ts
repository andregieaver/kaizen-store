import type { PageMove } from "./theme";

/** How the page coming in starts, by the theme's choice (`ThemeSettings.pageMove`): it ends where it is, seen. */
const COMING = { fade: "", rise: ";translate:0 28px", zoom: ";scale:.96" } as const;

/**
 * How one page gives way to the next (D965), in the theme's stylesheet (`StoreThemeStyles`), once per page: React's
 * `<ViewTransition>` around each page (`PageMove`, in the templates of the store's and Kaizena Flow's own site's routes) gives the
 * leaving page and the coming one the class `kzp`. The old page fades out quickly and the new one comes in a little after, as the
 * theme says (none set: a fade). The header, the phone's bottom bar and an open dialog (the cart drawer) keep their own pictures of
 * class `kzc`, above both pages: the drawer, coming in last, above the header. The picture of the card under the pointer (a product's
 * card, or any tile of a built grid, D973) and the picture of the page it opens (`kzg`: a product's gallery frame, a post's picture, a
 * category's) share the name `kzm`, so the browser moves the picture from the card to the page, between the pages and the header:
 * named by the stylesheet, so a card carries no byte for it, and only one card at a time (two of one name would stop the move). Each
 * page's box carries `kzq` (not `store-page`, which the shop's layout reads to give a built page the whole width).
 * Where the theme says None, or for a visitor who prefers less motion, nothing is named: the next page is there at once. Every byte
 * is on every page: keep it short.
 */
export function pageMoveCss(move: PageMove | undefined): string {
  // `:root` weighs as much as the header's rule, both `!important`, and comes after it.
  const none = ":root,:root *{view-transition-name:none!important}";
  if (move === "none") return none;
  return [
    "::view-transition-old(.kzp){animation-duration:.15s}",
    "::view-transition-new(.kzp){animation:kzi .3s .08s both}",
    `@keyframes kzi{from{opacity:0${COMING[move ?? "fade"]}}}`,
    // `!important` over the name and class React gives the drawer as it comes in with its slot's template.
    "[data-hiding-header],[data-default-bar],dialog{view-transition-name:match-element!important;view-transition-class:kzc!important}",
    // A page's own picture is named only while no card on it is under the pointer. Per page (`kzq`, on the box around the whole page):
    // the page left stays in the document, hidden, with its card still under the pointer, and must not stop the next page's picture.
    ".kzq:not(:has(:is(.product-card,[data-item-id]):hover)) .kzg,:is(.product-card,[data-item-id]):hover img{view-transition-name:kzm;view-transition-class:kzc}",
    // Shown at once, not faded in: the drawer slides in on its own, the picture moving to the gallery is the gallery's.
    "::view-transition-group(.kzc){z-index:2}::view-transition-new(.kzc){animation:none}",
    `@media(prefers-reduced-motion){${none}}`,
  ].join("");
}
