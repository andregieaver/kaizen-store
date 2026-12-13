import type { PageMove } from "./theme";

/** How the page coming in starts, by the theme's choice (`ThemeSettings.pageMove`): it ends where it is, seen. */
const COMING = { fade: "", rise: ";translate:0 28px", zoom: ";scale:.96" } as const;

/**
 * How one page gives way to the next (D965), in the theme's stylesheet (`StoreThemeStyles`), once per page: React's
 * `<ViewTransition>` around each page (`PageMove`, in the templates of the store's and Kaizena Flow's own site's routes) gives the
 * leaving page and the coming one the class `kzp`. The old page fades out quickly and the new one comes in a little after, as the
 * theme says (none set: a fade). The header, the phone's bottom bar and an open dialog (the cart drawer) keep their own pictures of
 * class `kzc`, above both pages: the drawer, coming in last, above the header. On a store's pages (`products`) the picture of the
 * product card under the pointer is named `kzm`, the name of the picture of the page it opens (`MOVE_TARGET_CSS`), so the browser
 * moves the picture from the card to the page, between the pages and the header: named by the stylesheet, so a card carries no byte
 * for it, and only one card at a time (two of one name would stop the move). Where the theme says None, or for a visitor who prefers
 * less motion, nothing is named: the next page is there at once. Every byte is on every page: keep it short.
 */
export function pageMoveCss(move: PageMove | undefined, products: boolean): string {
  // `:root` weighs as much as the header's rule, both `!important`, and comes after it.
  const none = ":root,:root *{view-transition-name:none!important}";
  if (move === "none") return none;
  return [
    "::view-transition-old(.kzp){animation-duration:.15s}",
    "::view-transition-new(.kzp){animation:kzi .3s .08s both}",
    `@keyframes kzi{from{opacity:0${COMING[move ?? "fade"]}}}`,
    // `!important` over the name and class React gives the drawer as it comes in with its slot's template.
    "[data-hiding-header],[data-default-bar],dialog{view-transition-name:match-element!important;view-transition-class:kzc!important}",
    products ? ".product-card:hover .product-card-image{view-transition-name:kzm;view-transition-class:kzc}" : "",
    // Shown at once, not faded in: the drawer slides in on its own, the picture moving to the gallery is the gallery's.
    "::view-transition-group(.kzc){z-index:2}::view-transition-new(.kzc){animation:none}",
    `@media(prefers-reduced-motion){${none}}`,
  ].join("");
}

/**
 * What a card moves into (D973, D965): the page's own picture (`kzg`: a product's gallery frame, a post's picture, a category's) and
 * heading (`kzh`), drawn by that page in a sheet of its own (`MoveTargets`). They let go of their names while a card on their own page is
 * under the pointer (two of one name would stop the move), and come in with the page when no card brought them (opened from a menu).
 * The page just left stays in the document, hidden by React (`display: none !important` on its top elements), and its card still
 * counts as under the pointer while the next page is taken: a card in it lets nothing go.
 */
export const MOVE_TARGET_CSS =
  ".kzg{view-transition-name:kzm}.kzh{view-transition-name:kzt}.kzg,.kzh{view-transition-class:kzc}" +
  ":root:has(:is(.product-card,[data-item-id]):hover:not([style*='display: none'] *)) :is(.kzg,.kzh){view-transition-name:none}" +
  "::view-transition-new(kzm):only-child,::view-transition-new(kzt):only-child{animation:kzi .3s .08s both}" +
  // The title flies above the picture (the page's heading comes first, so it would pass underneath). Names and classes in these
  // pseudo-elements weigh as a type selector, and the theme's `(.kzc)` comes later: `:root` outweighs it.
  ":root::view-transition-group(kzt){z-index:3}";
