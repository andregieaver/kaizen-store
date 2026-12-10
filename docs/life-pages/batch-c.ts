// Batch C's helpers (For families, Shopping list, Money; docs/life-pages/site-map.md, *Part 2*): what the kit (life.ts) does not have yet for
// a page's own CSS. A window's parts are drawn in one grid (src/components/app-preview-view.tsx: `.content-start`, a part a child), so a
// signature touch names a part by its place; the sidebar always marks its first item, so a window of another area moves the mark to its own.
import { PAPER } from "../site-pages/ink";

/** The nth part of the window inside `scope` (a block's or a column's class), for the page's CSS. */
export const partOf = (scope: string) => (n: number) => `${scope} .content-start>div:nth-child(${n})`;

/**
 * The app's menu with its nth item chosen instead of the first (the menu keeps the app's own order: Today, Calendar, Planning, Life,
 * Health, Cash Flow, `components/app-shell/nav-defs.tsx`).
 */
export const sideChosen = (scope: string, n: number) =>
  `${scope} .w-32>span:first-of-type{background:none!important;color:var(--muted);font-weight:400}` +
  `${scope} .w-32>span:nth-of-type(${n}){background:color-mix(in srgb,var(--accent) 16%,transparent);color:var(--accent);font-weight:500}`;

/**
 * A checklist's line ticked as you watch: drawn done, it starts as not done (an empty mark, its words in Paper and not struck through) and
 * becomes done when its animation runs, so without motion the window reads as it ends. The mark's ring takes `--b` (`MARKS`).
 */
export const TICK = `@keyframes kl-tick{from{background:transparent;--b:#5b5e6a;color:${PAPER};text-decoration-color:transparent}}`;

/**
 * A checklist's marks as the app draws them, inside `scope`: a grey ring, green once done (the ink look rings every mark in Saffron, for what
 * waits for a yes; a shopping list waits for nobody). A done mark is the one drawn with a background (`app-preview-view.tsx`, `Mark`).
 */
export const MARKS = (scope: string) =>
  `${scope} .kz-app-preview li>span.size-4.border{border-color:var(--b,#5b5e6a)!important}${scope} li>span[style*=background]{--b:#22a04b}`;

/** Something that appears: hidden until its animation runs. */
export const SHOW = "@keyframes kl-show{from{opacity:0}}";
