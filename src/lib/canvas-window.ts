/**
 * The builder canvas's window onto a fixed background (D951, `window-row.ts`): where its picture lies so the canvas shows the window as
 * the site does. Pure, and imports nothing, so the canvas's motion module reaches no schema through it.
 */

/** Where an edge and a length lie, as the browser measures them. */
type Span = { start: number; size: number };
export type WindowBox = { top: number; left: number; width: number; height: number };

/**
 * Where a window row's picture lies on the builder's canvas, in its frame's own pixels. On the site the picture is fixed to the browser's
 * window; the canvas's page is a container, which would hold a fixed picture in it (D214), so the canvas places it over what of the page
 * is in view instead, again as the canvas scrolls. `frame` is the row's background frame (`top`, `left`); `screen` what is in view down
 * the page (the canvas's scroller cut to the browser's window); `page` the page across (on the site, the window is the page's width);
 * `scale` how much larger the frame is drawn than its own pixels (a zoomed screen size, D179).
 */
export function canvasWindowBox(frame: { top: number; left: number }, screen: Span, page: Span, scale: number): WindowBox {
  const s = Number.isFinite(scale) && scale > 0 ? scale : 1;
  return {
    top: (screen.start - frame.top) / s,
    left: (page.start - frame.left) / s,
    width: Math.max(0, page.size) / s,
    height: Math.max(0, screen.size) / s,
  };
}

/** What of a scroller is in view down the browser's window: its box cut to the window, or the window itself without a scroller. */
export function inView(scroller: { top: number; bottom: number } | null, windowHeight: number): Span {
  const top = Math.max(0, scroller?.top ?? 0);
  const bottom = Math.min(windowHeight, scroller?.bottom ?? windowHeight);
  return { start: top, size: Math.max(0, bottom - top) };
}
