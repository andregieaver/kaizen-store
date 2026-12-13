/**
 * The site's own cursor and a part's (D968): started by the motion runtime's `initPage()` where the theme names a cursor
 * (`data-kz-cursor` on `<html>`, `themeAttributes()`) or a part has one of its own (`data-fx-cursor`, `partFx()`), fetched only then.
 *
 *  - The site's: a dot with a ring that trails it, a ring, or a disc that turns what is under it inside out. Over a link or a button it
 *    grows; pressed, it gives a little.
 *  - A part's: a bigger ring, a disc with a sign (an arrow, play, drag sideways, zoom), or the browser's own where the site has one.
 *    Signs, not words: a cursor needs no language. Without a cursor of the site's own, only a part with one of its own shows it.
 *
 * Drawn only on a device that points finely and hovers, for a visitor who has not asked for less motion, and never with forced
 * colours; it stops and starts again when those change. The browser's cursor is hidden only while this one is drawn (the marks on
 * `<html>` are this script's), comes back over a field one types in, over an open dialog or popover (they lie above any page), and
 * whenever the pointer leaves the page or goes into a frame. Nothing an owner types reaches it: the marks are names from a list.
 * Several starts share one cursor; it goes when the last one stops.
 */

const PART = "[data-fx-cursor]";
const PRESSABLE = 'a[href],button,[role="button"],label,summary,select,input[type="checkbox"],input[type="radio"],input[type="submit"],input[type="button"]';
const TYPING =
  'input:not([type="checkbox"],[type="radio"],[type="submit"],[type="button"],[type="range"],[type="color"],[type="file"]),textarea,[contenteditable]:not([contenteditable="false"])';
const SIGNS = ["arrow", "play", "drag", "zoom"];
const LOOKS = ["dot", "ring", "invert"];

/** A sign as a mask: drawn in black on a 24 pixel square, stroked unless `fill`. */
const sign = (d: string, fill = false) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' ${fill ? "fill='black'" : "fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'"}><path d='${d}'/></svg>`,
  )}")`;

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
/** Over a dialog or popover the browser's cursor is back: they lie above the page, and so above this one. */
const FREE = ":not(:has(:is(:modal, :popover-open)))";

export const CURSOR_CSS = `
html[data-kz-cur-live]${FREE}, html[data-kz-cur-live]${FREE} * { cursor: none; }
html[data-kz-cur-parts]${FREE} [data-fx-cursor]:not([data-fx-cursor="native"]),
html[data-kz-cur-parts]${FREE} [data-fx-cursor]:not([data-fx-cursor="native"]) * { cursor: none; }
html[data-kz-cur-live] [data-fx-cursor="native"], html[data-kz-cur-live] [data-fx-cursor="native"] * { cursor: auto; }
html[data-kz-cur-live] [data-fx-cursor="native"] :is(a[href], button, [role="button"], label, summary) { cursor: pointer; }
html:is([data-kz-cur-live], [data-kz-cur-parts]) :is(${TYPING}) { cursor: text; }
html:has(:is(:modal, :popover-open)) [data-kz-cur] { display: none; }
[data-kz-cur] {
  position: fixed; left: 0; top: 0; z-index: 2147483647; pointer-events: none; box-sizing: border-box; border-radius: 50%;
  display: grid; place-items: center; transform: translate(-50%, -50%); opacity: 0; contain: layout style;
  transition: opacity 0.2s, width 0.3s ${EASE}, height 0.3s ${EASE}, background-color 0.3s, border-color 0.3s, scale 0.15s;
  --kz-halo: color-mix(in srgb, var(--background, #fff) 60%, transparent);
}
[data-kz-cur][data-shown] { opacity: 1; }
[data-kz-cur][data-press] { scale: 0.85; }
[data-kz-cur="dot"] { width: 8px; height: 8px; background: var(--foreground, #111); box-shadow: 0 0 0 1.5px var(--kz-halo); }
[data-kz-cur="ring"] {
  width: 36px; height: 36px; border: 1.5px solid color-mix(in srgb, var(--foreground, #111) 55%, transparent);
  box-shadow: 0 0 0 1px var(--kz-halo), inset 0 0 0 1px var(--kz-halo);
}
[data-kz-cur="ring"][data-look="ring"] { width: 26px; height: 26px; border: 2px solid var(--foreground, #111); }
[data-kz-cur="ring"][data-look="invert"] { width: 22px; height: 22px; border: 0; background: #fff; mix-blend-mode: difference; box-shadow: none; }
[data-kz-cur="dot"]:is([data-look="ring"], [data-look="invert"]) { display: none; }
[data-kz-cur="dot"]:is([data-at="link"], [data-sign]) { width: 0; height: 0; box-shadow: none; }
[data-kz-cur="ring"][data-at="link"] { width: 56px; height: 56px; background: color-mix(in srgb, var(--foreground, #111) 8%, transparent); }
[data-kz-cur="ring"][data-at="grow"] { width: 96px; height: 96px; background: color-mix(in srgb, var(--foreground, #111) 10%, transparent); }
[data-kz-cur="ring"][data-look="invert"][data-at] { background: #fff; }
[data-kz-cur="ring"][data-sign] {
  width: 84px; height: 84px; border: 0; mix-blend-mode: normal; background: var(--accent, #111); color: var(--accent-foreground, #fff);
  box-shadow: 0 0 0 1px var(--kz-halo);
}
[data-kz-cur="ring"][data-sign]::after {
  content: ""; width: 28px; height: 28px; background: currentColor; mask: var(--kz-sign) center / contain no-repeat;
}
[data-sign="arrow"] { --kz-sign: ${sign("M7 17 17 7M8 7h9v9")}; }
[data-sign="play"] { --kz-sign: ${sign("M8 5v14l11-7z", true)}; }
[data-sign="drag"] { --kz-sign: ${sign("M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4")}; }
[data-sign="zoom"] { --kz-sign: ${sign("M12 5v14M5 12h14")}; }
`;

/** The devices and settings it is drawn for (each must match), and those it never is (each must not). */
const WANTED = ["(hover: hover) and (pointer: fine)", "(prefers-reduced-motion: no-preference)"];
const REFUSED = ["(forced-colors: active)"];

let shared: { refs: number; stop: () => void } | null = null;

/** Starts the cursor on the page (`initPage()`), and returns what stops this start of it. */
export function initCursor(doc: Document = document): () => void {
  if (shared) shared.refs++;
  else shared = { refs: 1, stop: watch(doc) };
  let done = false;
  return () => {
    if (done || !shared) return;
    done = true;
    if (--shared.refs === 0) {
      shared.stop();
      shared = null;
    }
  };
}

/** Draws the cursor whenever this device and the visitor's settings allow it, and takes it away when they no longer do. */
function watch(doc: Document): () => void {
  const view = doc.defaultView;
  if (!view || typeof view.matchMedia !== "function") return () => {};
  const wanted = WANTED.map((query) => view.matchMedia(query));
  const refused = REFUSED.map((query) => view.matchMedia(query));
  let erase: (() => void) | null = null;
  const check = () => {
    const allowed = wanted.every((query) => query.matches) && !refused.some((query) => query.matches);
    if (allowed && !erase) erase = draw(doc);
    else if (!allowed && erase) {
      erase();
      erase = null;
    }
  };
  check();
  for (const query of [...wanted, ...refused]) query.addEventListener("change", check);
  return () => {
    for (const query of [...wanted, ...refused]) query.removeEventListener("change", check);
    erase?.();
    erase = null;
  };
}

/** What the cursor shows at an element: a part's own cursor first, then a link's. */
export function cursorAt(target: Element | null): { at: string | null; sign: string | null; native: boolean; own: boolean } {
  const kind = target?.closest(PART)?.getAttribute("data-fx-cursor") ?? null;
  const own = kind !== null && kind !== "native";
  const native = kind === "native" || Boolean(target?.closest(TYPING));
  const at = own ? kind : target?.closest(PRESSABLE) ? "link" : null;
  return { at: at && !SIGNS.includes(at) ? at : null, sign: at && SIGNS.includes(at) ? at : null, native, own };
}

const set = (el: Element, name: string, value: string | null) => {
  if (value === null) el.removeAttribute(name);
  else if (el.getAttribute(name) !== value) el.setAttribute(name, value);
};

function draw(doc: Document): () => void {
  const html = doc.documentElement;
  const chosen = html.getAttribute("data-kz-cursor");
  const look = chosen && LOOKS.includes(chosen) ? chosen : "part";
  const mark = look === "part" ? "data-kz-cur-parts" : "data-kz-cur-live";
  const style = doc.createElement("style");
  style.textContent = CURSOR_CSS;
  const make = (name: string) => {
    const el = doc.createElement("div");
    el.setAttribute("data-kz-cur", name);
    el.setAttribute("data-look", look);
    el.setAttribute("aria-hidden", "true");
    return el;
  };
  const dot = make("dot");
  const ring = make("ring");
  doc.head.append(style);
  doc.body.append(dot, ring);
  html.setAttribute(mark, "");

  // The dot is where the pointer is; the ring catches up a share of the way each frame (the site's ring nearly at once).
  const ease = look === "dot" ? 0.2 : 0.4;
  let x = 0;
  let y = 0;
  let rx = 0;
  let ry = 0;
  let seen = false;
  let frame = 0;
  const place = () => {
    frame = 0;
    rx += (x - rx) * ease;
    ry += (y - ry) * ease;
    if (Math.abs(x - rx) < 0.1 && Math.abs(y - ry) < 0.1) {
      rx = x;
      ry = y;
    } else frame = requestAnimationFrame(place);
    dot.style.translate = `${x}px ${y}px`;
    ring.style.translate = `${rx.toFixed(1)}px ${ry.toFixed(1)}px`;
  };
  const show = (on: boolean) => {
    set(dot, "data-shown", on ? "" : null);
    set(ring, "data-shown", on ? "" : null);
  };

  const onMove = (event: PointerEvent) => {
    if (event.pointerType === "touch") return show(false);
    x = event.clientX;
    y = event.clientY;
    if (!seen) {
      rx = x;
      ry = y;
      seen = true;
    }
    const here = cursorAt(event.target instanceof Element ? event.target : null);
    for (const el of [dot, ring]) {
      set(el, "data-at", here.at);
      set(el, "data-sign", here.sign);
    }
    show(!here.native && (look !== "part" || here.own));
    if (!frame) frame = requestAnimationFrame(place);
  };
  // Out of the window, or into a frame (whose own page has the browser's cursor): the cursor goes until the pointer is back.
  const onOut = (event: PointerEvent) => {
    const to = event.relatedTarget as Element | null;
    if (!to || to.tagName === "IFRAME") show(false);
  };
  const onDown = () => set(ring, "data-press", "");
  const onUp = () => set(ring, "data-press", null);

  const listen = { passive: true } as const;
  doc.addEventListener("pointermove", onMove, listen);
  doc.addEventListener("pointerout", onOut, listen);
  doc.addEventListener("pointerdown", onDown, listen);
  doc.addEventListener("pointerup", onUp, listen);
  return () => {
    doc.removeEventListener("pointermove", onMove);
    doc.removeEventListener("pointerout", onOut);
    doc.removeEventListener("pointerdown", onDown);
    doc.removeEventListener("pointerup", onUp);
    if (frame) cancelAnimationFrame(frame);
    html.removeAttribute(mark);
    dot.remove();
    ring.remove();
    style.remove();
  };
}
