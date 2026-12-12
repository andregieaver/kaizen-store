/**
 * Spin the product (D964): the CSS, drawn with the part (`spin-view.tsx`), so the site's stylesheet every page loads does not carry it, and
 * the arithmetic of a drag. The photos lie on one another in a box of the first one's shape, only the one turned to showing; the box
 * takes a drag sideways and leaves an upward or downward one to the page, so a phone still scrolls past it.
 */

export const SPIN_CSS = `.kz-spin-stage{position:relative;overflow:hidden;cursor:grab;touch-action:pan-y;user-select:none;-webkit-user-select:none;border-radius:inherit}
.kz-spin-stage:active{cursor:grabbing}
.kz-spin-stage:focus-visible{outline:2px solid currentColor;outline-offset:3px}
.kz-spin-frame{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;opacity:0;-webkit-user-drag:none;pointer-events:none}
.kz-spin-on{opacity:1}
.kz-spin-hint{position:absolute;left:50%;bottom:.75rem;translate:-50% 0;display:flex;align-items:center;gap:.375rem;padding:.25rem .75rem;border-radius:999px;background:rgb(0 0 0/.62);color:#fff;font-size:.8125rem;line-height:1.5;white-space:nowrap;pointer-events:none;transition:opacity .3s}
.kz-spin-hint[data-gone]{opacity:0}`;

/** The photo a drag has turned to: `moved` pixels sideways from `start`, a photo every `step` pixels, round and round. */
export function spinFrame(start: number, moved: number, step: number, count: number, reverse = false): number {
  if (count < 1 || step <= 0) return 0;
  const steps = Math.trunc(moved / step) * (reverse ? -1 : 1);
  return (((start + steps) % count) + count) % count;
}

/** The pixels of a drag that turn one photo on: a whole turn as the pointer crosses the picture once, at least two pixels a photo. */
export const spinStep = (width: number, count: number): number => Math.max(2, width / Math.max(1, count));
