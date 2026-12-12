/**
 * The builder canvas's window onto a fixed background (D951, `window-row.ts`): where its picture lies so the canvas shows the window as
 * the site does, and what places it there as the canvas scrolls. It imports only a class name, so it reaches no schema, and the canvas's
 * motion module fetches it with `import()` when the motion preview is turned on, so the builder's first scripts do not carry it.
 */
import { PAGE_CONTAINER } from "./breakpoints";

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

/**
 * Places the canvas's windows (`data-canvas-window`, drawn by `PartBackground` with `windowed`) at once, and again, once a frame at most,
 * whenever anything scrolls, the window or the canvas changes size, or parts come and go on the canvas. Returns what stops it.
 */
export function followWindows(canvas: HTMLElement): () => void {
  let frame = 0;
  const place = () => {
    frame = 0;
    placeScreen(canvas);
    placeWindows(canvas);
  };
  const ask = () => {
    if (!frame) frame = requestAnimationFrame(place);
  };
  // A scroll does not bubble: caught on its way down, the canvas's own scroller's and the page's alike.
  document.addEventListener("scroll", ask, { capture: true, passive: true });
  window.addEventListener("resize", ask);
  const resized = new ResizeObserver(ask);
  resized.observe(canvas);
  // Only parts that come and go: the places written here are attributes, so they never ask again.
  const changed = new MutationObserver(ask);
  changed.observe(canvas, { childList: true, subtree: true });
  place();
  return () => {
    cancelAnimationFrame(frame);
    document.removeEventListener("scroll", ask, { capture: true });
    window.removeEventListener("resize", ask);
    resized.disconnect();
    changed.disconnect();
  };
}

/**
 * How tall the screen is on the canvas (`--fx-vh` on its page, D962): what of the canvas's scroller is in view, in the page's own pixels. A
 * row that scrolls sideways or holds is the screen's height on the site (`100svh`), which on the canvas is this.
 */
function placeScreen(canvas: HTMLElement) {
  const page = canvas.querySelector<HTMLElement>(`.${PAGE_CONTAINER}`);
  if (!page) return;
  const scroller = scrollerOf(page);
  const shown = scroller?.getBoundingClientRect();
  const screen = inView(
    shown && scroller ? { top: shown.top + scroller.clientTop, bottom: shown.top + scroller.clientTop + scroller.clientHeight } : null,
    window.innerHeight,
  );
  const scale = page.offsetWidth ? page.getBoundingClientRect().width / page.offsetWidth : 1;
  const height = Math.round(screen.size / (scale > 0 ? scale : 1));
  const value = `${height}px`;
  if (height > 0 && page.style.getPropertyValue("--fx-vh") !== value) page.style.setProperty("--fx-vh", value);
}

/** Each window's picture over what of the page is in view, across the page's width, as a fixed picture lies over the browser's window. */
function placeWindows(canvas: HTMLElement) {
  const layers = canvas.querySelectorAll<HTMLElement>("[data-canvas-window]");
  if (layers.length === 0) return;
  const page = canvas.querySelector<HTMLElement>(`.${PAGE_CONTAINER}`)?.getBoundingClientRect();
  for (const layer of layers) {
    const frame = layer.parentElement;
    if (!frame) continue;
    const box = frame.getBoundingClientRect();
    const scroller = scrollerOf(frame);
    const shown = scroller && scroller.getBoundingClientRect();
    const screen = inView(shown && { top: shown.top + scroller.clientTop, bottom: shown.top + scroller.clientTop + scroller.clientHeight }, window.innerHeight);
    const across = page ? { start: page.left, size: page.width } : { start: box.left, size: box.width };
    // A screen size drawn zoomed (D179): the browser measures the frame larger or smaller than its own pixels.
    const at = canvasWindowBox(box, screen, across, frame.offsetWidth ? box.width / frame.offsetWidth : 1);
    Object.assign(layer.style, { inset: "auto", top: `${at.top}px`, left: `${at.left}px`, width: `${at.width}px`, height: `${at.height}px` });
  }
}

/** The nearest box around an element that scrolls up and down (the canvas's column, a screen size's device), or none: the window does. */
function scrollerOf(element: HTMLElement): HTMLElement | null {
  for (let at = element.parentElement; at; at = at.parentElement) {
    const { overflowY } = getComputedStyle(at);
    if ((overflowY === "auto" || overflowY === "scroll") && at.scrollHeight > at.clientHeight) return at;
  }
  return null;
}
