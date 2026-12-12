/**
 * A shoppable picture (D964): the CSS, drawn with the part (`spots-view.tsx`), so the site's stylesheet every page loads does not carry it.
 * Each spot is a button that opens its card, a popover the browser shows over the page and closes on Escape or a press elsewhere; the card
 * sits by its spot where the browser places popovers by an anchor (`position-area`), and in the middle of the screen where it does not.
 * The ring round each spot widens and fades again and again, only for a visitor with no preference for less motion.
 */

export const SPOTS_CSS = `[data-spots]{position:relative}
.kz-sp-pic{display:block;width:100%;height:auto;border-radius:inherit}
.kz-sp-dot{position:absolute;translate:-50% -50%;display:grid;place-items:center;width:2.5rem;height:2.5rem;padding:0;border:0;border-radius:999px;background:transparent;cursor:pointer}
.kz-sp-dot::before{content:"";width:1rem;height:1rem;border-radius:999px;background:#fff;box-shadow:0 0 0 3px rgb(0 0 0/.28),0 2px 8px rgb(0 0 0/.35);transition:scale .2s}
.kz-sp-dot:hover::before,.kz-sp-dot:focus-visible::before{scale:1.25}
.kz-sp-dot::after{content:"";position:absolute;inset:.45rem;border:2px solid #fff;border-radius:999px;opacity:0;pointer-events:none}
.kz-sp-dot:focus-visible{outline:2px solid #fff;outline-offset:1px}
@media (prefers-reduced-motion:no-preference){.kz-sp-dot::after{animation:kz-sp-ring 2.4s ease-out infinite}}
@keyframes kz-sp-ring{0%{opacity:.9;scale:.55}80%,100%{opacity:0;scale:1.5}}
.kz-sp-card{width:min(18rem,calc(100vw - 2rem));height:fit-content;margin:auto;padding:.875rem;border:0;border-radius:.875rem;box-shadow:0 12px 32px rgb(0 0 0/.22)}
@supports (position-area:top){.kz-sp-card{inset:auto;margin:.625rem;position-area:top;position-try-fallbacks:flip-block,flip-inline}}
.kz-sp-card::backdrop{background:transparent}`;

/** A spot's card: its popover's id and its anchor's name, both of the part and the spot, so two pictures on a page never share one. */
export const spotIds = (blockId: string, spotId: string) => ({ popover: `kz-sp-${blockId}-${spotId}`, anchor: `--kz-sp-${blockId}-${spotId}` });

/** What a product spot's card shows (D964), read where the page is shown: the product's name, its price in the market, picture and page. */
export type SpotCard = { name: string; price: string | null; href: string; picture: { url: string; alt: string } | null };
