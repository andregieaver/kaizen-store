/**
 * The motion runtime (D128), loaded only on pages that use motion (`MotionRuntime`, `src/components/motion-runtime.tsx`;
 * the builder's canvas starts it too). CSS does the drawing (`src/app/motion.css`); this only
 *
 *  - marks a part `data-fx-in` when it reaches its waypoint (one shared `IntersectionObserver` per waypoint position),
 *    and takes the mark away again when it leaves and is set to play again (`data-fx-repeat`);
 *  - splits text into words, letters or lines (text nodes only, never HTML; the whole text stays for screen readers), and a text that
 *    lights up as it is read into words (D962); measures the strokes of a part that draws with scroll;
 *  - follows the pointer for tilt, magnetic and spotlight (one delegated, passive listener; devices that hover only), and moves the
 *    parts that move with the pointer (D968) after it wherever it is on the screen, easing each frame until they settle;
 *  - where the browser has no CSS scroll timelines (Firefox), tracks the parts near the screen with `scroll()` from the
 *    `motion` package (loaded then, and only then) and feeds `--fx-p`, which the stylesheet turns into progress, and a scroll
 *    path's waypoints as shares of the part's pass (D961);
 *  - replays entrances inside a modal each time it opens.
 *
 * Nothing runs for people who prefer less motion, nothing is written to the page but attributes, custom properties and the
 * split text, and everything is undone when the last user stops it. `initMotion` may be called any number of times.
 */

import { waypointShare } from "./motion-waypoint-share";

const MARGIN = { early: 10, middle: 35, late: 60 } as const;
type Start = keyof typeof MARGIN;

/** Parts that wait for a waypoint by themselves (children of a staggered group wait with their parent). */
const WAYPOINT = '[data-fx-trigger="view"]:not([data-fx-c])';
const SELECTOR = `${WAYPOINT}, [data-fx-scroll], [data-fx-text]`;
const POINTER = '[data-fx-hover="tilt"], [data-fx-hover="magnetic"], [data-fx-hover="spotlight"]';
const POINTER_VARS = ["--fx-px", "--fx-py", "--fx-x", "--fx-y"];
/** Parts that move with the pointer anywhere on the screen (D968), by up to this many pixels at medium strength. */
const FOLLOW = '[data-fx-hover="follow"]';
const FOLLOW_PX = 18;
/** Text is split into at most this many words, or letters (longer texts keep their words). */
const MAX_WORDS = 400;
const MAX_CHARS = 300;
/** However many pieces there are, the last starts within this many milliseconds of the first. */
const MAX_SPREAD_MS = 1600;

type Engine = {
  roots: Map<ParentNode, { refs: number; observer: MutationObserver | null }>;
  bound: WeakSet<Element>;
  waypoints: Map<number, IntersectionObserver>;
  nearScreen: IntersectionObserver | null;
  trackers: Map<Element, () => void>;
  resizers: ResizeObserver[];
  pointer: boolean;
  pending: { el: HTMLElement; x: number; y: number } | null;
  frame: number;
  /** The parts that move with the pointer, each with its strength and where it is now (D968). */
  followers: Map<HTMLElement, { k: number; x: number; y: number }>;
  /** Where the pointer is on the screen, -1 to 1 from the middle each way (0 when it has left the window). */
  aim: { x: number; y: number };
  glide: number;
  scrollReady: Promise<(typeof import("./motion-scroll"))["scroll"]> | null;
  alive: boolean;
};

let engine: Engine | null = null;

const supportsScrollTimelines = () =>
  typeof CSS !== "undefined" && typeof CSS.supports === "function" && CSS.supports("animation-timeline: view()");

/**
 * Starts (or extends) the runtime on `root` and returns the function that stops this use of it. Parts added to the root
 * later (streamed in) are picked up. With "reduce motion" nothing starts, and it starts if the person changes that.
 */
/**
 * A page's start (`MotionRuntime`): its motion, the click script (D966, `part-clicks.ts`) where a part does something when
 * clicked, whatever the visitor's motion preference, and the cursor script (D968, `pointer-cursor.ts`) where the site or a part
 * has one. Both starts are here, fetched with the runtime, so the scripts every page with motion loads first carry nothing for them.
 */
export function initPage(root: Document): () => void {
  const stop = initMotion(root);
  let stopClicks: (() => void) | undefined;
  let stopCursor: (() => void) | undefined;
  let gone = false;
  if (root.querySelector("[data-kz-do]")) {
    void import("./part-clicks")
      .then((m) => {
        if (!gone) stopClicks = m.initClicks(root);
      })
      .catch(() => undefined);
  }
  // A cursor of the site's own or a part's (D968): the cursor script decides for itself whether this device and visitor get it.
  if (root.querySelector("[data-kz-cursor],[data-fx-cursor]")) {
    void import("./pointer-cursor")
      .then((m) => {
        if (!gone) stopCursor = m.initCursor(root);
      })
      .catch(() => undefined);
  }
  return () => {
    gone = true;
    stop();
    stopClicks?.();
    stopCursor?.();
  };
}

export function initMotion(given?: ParentNode): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") return () => {};
  const root: ParentNode = given ?? document;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  let held = false;
  const follow = () => {
    if (reduce.matches) {
      if (held) release(root);
      held = false;
    } else if (!held) {
      held = true;
      retain(root);
    }
  };
  follow();
  reduce.addEventListener("change", follow);
  return () => {
    reduce.removeEventListener("change", follow);
    if (held) release(root);
    held = false;
  };
}

function retain(root: ParentNode) {
  const e = (engine ??= start());
  const entry = e.roots.get(root);
  if (entry) {
    entry.refs++;
  } else {
    let observer: MutationObserver | null = null;
    if (typeof MutationObserver !== "undefined") {
      const added = new Set<Element>();
      let scheduled = 0;
      observer = new MutationObserver((records) => {
        for (const record of records) {
          record.addedNodes.forEach((node) => {
            if (node.nodeType === 1 && !isOwn(node as Element)) added.add(node as Element);
          });
        }
        if (added.size === 0 || scheduled) return;
        scheduled = requestAnimationFrame(() => {
          scheduled = 0;
          const nodes = [...added];
          added.clear();
          for (const node of nodes) if (node.isConnected) scan(node);
        });
      });
      observer.observe(root instanceof Document ? root.body : (root as Node), { childList: true, subtree: true });
    }
    e.roots.set(root, { refs: 1, observer });
  }
  scan(root);
}

function release(root: ParentNode) {
  const e = engine;
  const entry = e?.roots.get(root);
  if (!e || !entry) return;
  if (--entry.refs > 0) return;
  entry.observer?.disconnect();
  e.roots.delete(root);
  if (e.roots.size === 0) stop(e);
}

/** What the runtime made itself (split text), which is not scanned again. */
const isOwn = (el: Element) =>
  el.hasAttribute("data-fx-w") ||
  el.hasAttribute("data-fx-sr") ||
  el.hasAttribute("data-fx-sg") ||
  el.hasAttribute("data-fx-g");

function start(): Engine {
  const e: Engine = {
    roots: new Map(),
    bound: new WeakSet(),
    waypoints: new Map(),
    nearScreen: null,
    trackers: new Map(),
    resizers: [],
    pointer: false,
    pending: null,
    frame: 0,
    followers: new Map(),
    aim: { x: 0, y: 0 },
    glide: 0,
    scrollReady: null,
    alive: true,
  };
  document.addEventListener("close", onDialogClose, true);
  return e;
}

function stop(e: Engine) {
  e.alive = false;
  document.removeEventListener("close", onDialogClose, true);
  e.waypoints.forEach((io) => io.disconnect());
  e.nearScreen?.disconnect();
  for (const [el, end] of e.trackers) {
    end();
    el.removeAttribute("data-fx-live");
  }
  e.trackers.clear();
  e.resizers.forEach((ro) => ro.disconnect());
  if (e.pointer) {
    document.removeEventListener("pointermove", onMove);
    document.removeEventListener("pointerout", onOut);
  }
  if (e.frame) cancelAnimationFrame(e.frame);
  if (e.glide) cancelAnimationFrame(e.glide);
  for (const el of e.followers.keys()) el.style.removeProperty("transform");
  e.followers.clear();
  // Without the runtime, the failsafe (motion.css) reveals what still waits for a waypoint.
  document.documentElement.removeAttribute("data-fx-ready");
  engine = null;
}

// ---------------------------------------------------------------------------
// Finding the parts
// ---------------------------------------------------------------------------

function scan(root: ParentNode) {
  const e = engine;
  if (!e) return;
  try {
    const found: Element[] = [];
    if (root instanceof Element && root.matches(SELECTOR)) found.push(root);
    root.querySelectorAll(SELECTOR).forEach((el) => found.push(el));
    const fresh = found.filter((el) => !e.bound.has(el));
    for (const el of fresh) e.bound.add(el);
    // Split first, so a text is shown before it waits for its waypoint; a text that lights up as it is read (D962) is split too.
    for (const el of fresh) if (el.hasAttribute("data-fx-text") || el.getAttribute("data-fx-scroll") === "read") split(el as HTMLElement);
    for (const el of fresh) if (el.getAttribute("data-fx-scroll") === "draw") strokes(el);
    for (const el of fresh) {
      if (el.matches(WAYPOINT)) watch(el as HTMLElement);
      if (el.hasAttribute("data-fx-scroll")) follow(el as HTMLElement);
    }
    const followers: Element[] = root instanceof Element && root.matches(FOLLOW) ? [root] : [];
    root.querySelectorAll(FOLLOW).forEach((el) => followers.push(el));
    for (const el of followers) {
      const k = Number.parseFloat(getComputedStyle(el).getPropertyValue("--fx-hk")) || 1;
      if (!e.followers.has(el as HTMLElement)) e.followers.set(el as HTMLElement, { k, x: 0, y: 0 });
    }
    if (followers.length > 0 || (root instanceof Element ? root.matches(POINTER) || root.querySelector(POINTER) : root.querySelector(POINTER)))
      listenToPointer();
  } finally {
    // Said last, and always: from here the stylesheet's failsafe stands down.
    document.documentElement.setAttribute("data-fx-ready", "");
  }
}

// ---------------------------------------------------------------------------
// Waypoints
// ---------------------------------------------------------------------------

const children = (parent: Element) =>
  [...parent.querySelectorAll("[data-fx-c]")].filter((child) => child.closest("[data-fx-each]") === parent);

function reveal(el: Element) {
  el.setAttribute("data-fx-in", "");
  if (el.hasAttribute("data-fx-each")) for (const child of children(el)) child.setAttribute("data-fx-in", "");
}

function hide(el: Element) {
  el.removeAttribute("data-fx-in");
  if (el.hasAttribute("data-fx-each")) for (const child of children(el)) child.removeAttribute("data-fx-in");
}

function waypoint(percent: number): IntersectionObserver {
  const e = engine!;
  let io = e.waypoints.get(percent);
  if (!io) {
    io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const el = entry.target;
          if (entry.isIntersecting) {
            reveal(el);
            if (!el.hasAttribute("data-fx-repeat")) io!.unobserve(el);
          } else if (el.hasAttribute("data-fx-repeat")) {
            hide(el);
          }
        }
      },
      // The part's top must be `percent` of the screen's height above the bottom edge (a part taller than the screen too).
      { rootMargin: `0px 0px -${percent}% 0px`, threshold: 0 },
    );
    e.waypoints.set(percent, io);
  }
  return io;
}

function watch(el: HTMLElement) {
  if (el.hasAttribute("data-fx-now") || typeof IntersectionObserver === "undefined") {
    reveal(el);
    return;
  }
  const start = (el.getAttribute("data-fx-start") ?? "early") as Start;
  waypoint(MARGIN[start] ?? MARGIN.early).observe(el);
}

/** A modal's entrances play each time it opens: what was shown is put back to waiting when it closes. */
function onDialogClose(event: Event) {
  const dialog = event.target;
  if (!engine || !(dialog instanceof HTMLDialogElement)) return;
  dialog.querySelectorAll("[data-fx-in]").forEach((el) => {
    if (el.hasAttribute("data-fx-now")) return;
    el.removeAttribute("data-fx-in");
    if (el.matches(WAYPOINT)) watch(el as HTMLElement);
  });
}

// ---------------------------------------------------------------------------
// Scroll effects where CSS has no scroll timelines
// ---------------------------------------------------------------------------

function loadScroll() {
  const e = engine!;
  return (e.scrollReady ??= import("./motion-scroll").then((m) => m.scroll));
}

/** The nearest ancestor that scrolls, when it is not the page (the builder's canvas). */
function scroller(el: Element): HTMLElement | undefined {
  for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
    const overflow = getComputedStyle(node).overflowY;
    if ((overflow === "auto" || overflow === "scroll") && node.scrollHeight > node.clientHeight) return node;
  }
  return undefined;
}

function follow(el: HTMLElement) {
  const e = engine!;
  if (supportsScrollTimelines() || typeof IntersectionObserver === "undefined") return;
  e.nearScreen ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) (entry.isIntersecting ? track : untrack)(entry.target as HTMLElement);
    },
    // Only what is on or near the screen is measured.
    { rootMargin: "25% 0px", threshold: 0 },
  );
  e.nearScreen.observe(el);
}

function track(el: HTMLElement) {
  const e = engine;
  if (!e || e.trackers.has(el)) return;
  e.trackers.set(el, () => {});
  loadScroll()
    .then((scroll) => {
      if (!e.alive || !e.trackers.has(el)) return;
      const target = el.getAttribute("data-fx-tl") === "parent" ? (el.parentElement ?? el) : el;
      const source = scroller(el);
      // A scroll path's waypoints (D961), or another effect's (D962), placed in the pass by the part's height and the screen's.
      const points = el.hasAttribute("data-fx-wp") ? (el.getAttribute("data-fx-wp") ?? "").split(" ") : null;
      let live = false;
      let measured = "";
      const end = scroll(
        (progress: number) => {
          el.style.setProperty("--fx-p", progress.toFixed(4));
          if (points) measured = placeWaypoints(el, points, source, measured);
          if (!live) {
            live = true;
            el.setAttribute("data-fx-live", "");
          }
        },
        { target, offset: ["start end", "end start"], source },
      );
      e.trackers.set(el, end);
    })
    .catch(() => e.trackers.delete(el));
}

const SHARE_VARS = ["--fx-r0", "--fx-r1", "--fx-q0", "--fx-q1"];

/** A path's waypoints as shares of its pass (`--fx-r0` to `--fx-q1`), set again only when its height or the screen's changes. */
function placeWaypoints(el: HTMLElement, points: string[], source: HTMLElement | undefined, measured: string): string {
  const height = el.offsetHeight;
  const screen = source ? source.clientHeight : window.innerHeight;
  const now = `${height}:${screen}`;
  if (now === measured) return measured;
  points.slice(0, 4).forEach((point, i) => {
    const share = waypointShare(point, height, screen);
    if (share !== undefined) el.style.setProperty(SHARE_VARS[i], share.toFixed(4));
  });
  return now;
}

function untrack(el: HTMLElement) {
  const e = engine;
  const end = e?.trackers.get(el);
  if (!e || !end) return;
  e.trackers.delete(el);
  end();
  el.removeAttribute("data-fx-live");
}

// ---------------------------------------------------------------------------
// Pointer effects
// ---------------------------------------------------------------------------

function listenToPointer() {
  const e = engine;
  if (!e || e.pointer || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  e.pointer = true;
  document.addEventListener("pointermove", onMove, { passive: true });
  document.addEventListener("pointerout", onOut, { passive: true });
}

function onMove(event: PointerEvent) {
  const e = engine;
  if (!e || event.pointerType === "touch") return;
  if (e.followers.size > 0) {
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    aimAt(e, (event.clientX / w) * 2 - 1, (event.clientY / h) * 2 - 1);
  }
  const el = (event.target as Element | null)?.closest?.(POINTER) as HTMLElement | null | undefined;
  if (!el) return;
  e.pending = { el, x: event.clientX, y: event.clientY };
  if (e.frame) return;
  e.frame = requestAnimationFrame(() => {
    e.frame = 0;
    const p = e.pending;
    e.pending = null;
    if (!p) return;
    const box = p.el.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return;
    const x = p.x - box.left;
    const y = p.y - box.top;
    const clamp = (n: number) => Math.max(-1, Math.min(1, n));
    p.el.style.setProperty("--fx-px", clamp((x / box.width) * 2 - 1).toFixed(3));
    p.el.style.setProperty("--fx-py", clamp((y / box.height) * 2 - 1).toFixed(3));
    p.el.style.setProperty("--fx-x", `${Math.round(x)}px`);
    p.el.style.setProperty("--fx-y", `${Math.round(y)}px`);
  });
}

function onOut(event: PointerEvent) {
  const e = engine;
  // The pointer left the window: what moves with it goes home.
  if (e && !event.relatedTarget && e.followers.size > 0) aimAt(e, 0, 0);
  const el = (event.target as Element | null)?.closest?.(POINTER) as HTMLElement | null | undefined;
  if (!e || !el) return;
  const to = event.relatedTarget as Node | null;
  if (to && el.contains(to)) return;
  if (e.pending?.el === el) e.pending = null;
  for (const name of POINTER_VARS) el.style.removeProperty(name);
}

/** Where the parts that move with the pointer head (D968); each frame takes them a share of the way, until they settle. */
function aimAt(e: Engine, x: number, y: number) {
  const clamp = (n: number) => Math.max(-1, Math.min(1, n));
  e.aim = { x: clamp(x), y: clamp(y) };
  if (!e.glide) e.glide = requestAnimationFrame(glide);
}

function glide() {
  const e = engine;
  if (!e) return;
  e.glide = 0;
  let moving = false;
  for (const [el, at] of e.followers) {
    if (!el.isConnected) {
      e.followers.delete(el);
      continue;
    }
    const toX = e.aim.x * FOLLOW_PX * at.k;
    const toY = e.aim.y * FOLLOW_PX * at.k;
    at.x += (toX - at.x) * 0.12;
    at.y += (toY - at.y) * 0.12;
    if (Math.abs(toX - at.x) < 0.05 && Math.abs(toY - at.y) < 0.05) {
      at.x = toX;
      at.y = toY;
    } else moving = true;
    if (at.x === 0 && at.y === 0) el.style.removeProperty("transform");
    else el.style.transform = `translate3d(${at.x.toFixed(2)}px, ${at.y.toFixed(2)}px, 0)`;
  }
  if (moving) e.glide = requestAnimationFrame(glide);
}

// ---------------------------------------------------------------------------
// Text: words, letters, lines
// ---------------------------------------------------------------------------

const segments = (word: string): string[] => {
  const Segmenter = (
    Intl as {
      Segmenter?: new (
        locale?: string,
        options?: { granularity: string },
      ) => { segment(text: string): Iterable<{ segment: string }> };
    }
  ).Segmenter;
  return Segmenter
    ? [...new Segmenter(undefined, { granularity: "grapheme" }).segment(word)].map((s) => s.segment)
    : Array.from(word);
};

function piece(text: string, index: number): HTMLSpanElement {
  const span = document.createElement("span");
  span.setAttribute("data-fx-w", "");
  span.style.setProperty("--fx-i", String(index));
  span.textContent = text;
  return span;
}

/**
 * Splits the text nodes under `el` (never HTML) into pieces that move in turn. What is read aloud stays the whole text:
 * a heading is named (`aria-label`) with its words; other text keeps a visually hidden copy next to the pieces, which are
 * `aria-hidden`. Links, bold and the like stay where they are, around their own pieces. Whatever goes wrong, the text is
 * left as it was.
 */
function split(el: HTMLElement) {
  if (!el.hasAttribute("data-fx-split")) {
    try {
      splitText(el);
    } catch {
      // The text stays as it is, and shows.
    }
    el.setAttribute("data-fx-split", "");
  }
}

/**
 * Draw with scroll (D962): each stroked shape of the part's drawings is measured as one long (`pathLength`), so the stylesheet can draw it
 * from nothing to whole. Only shapes with a stroke, and only once.
 */
function strokes(el: Element) {
  el.querySelectorAll("svg :is(path, line, polyline, polygon, circle, ellipse, rect)").forEach((shape) => {
    if (shape.hasAttribute("data-fx-d") || getComputedStyle(shape).stroke === "none") return;
    shape.setAttribute("pathLength", "1");
    shape.setAttribute("data-fx-d", "");
  });
}

function splitText(el: HTMLElement) {
  const mode = el.getAttribute("data-fx-enter");
  const nodes: Text[] = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) =>
      node.nodeValue?.trim() && !node.parentElement?.closest("script, style, [data-fx-w], [data-fx-sr], [data-fx-sg]")
        ? NodeFilter.FILTER_ACCEPT
        : NodeFilter.FILTER_REJECT,
  });
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  if (nodes.length === 0) return;
  const words = nodes.reduce((n, text) => n + (text.data.match(/\S+/g)?.length ?? 0), 0);
  const letters = nodes.reduce((n, text) => n + text.data.replace(/\s+/g, "").length, 0);
  if (words > MAX_WORDS) return;
  const letterByLetter = mode === "chars" && letters <= MAX_CHARS;

  const heading = el.querySelector("h1, h2, h3, h4, h5, h6");
  if (heading && !heading.hasAttribute("aria-label"))
    heading.setAttribute("aria-label", (heading.textContent ?? "").replace(/\s+/g, " ").trim());

  let index = 0;
  for (const node of nodes) {
    const fragment = document.createDocumentFragment();
    if (!heading?.contains(node)) {
      const whole = document.createElement("span");
      whole.setAttribute("data-fx-sr", "");
      whole.textContent = node.data;
      fragment.append(whole);
    }
    const group = document.createElement("span");
    group.setAttribute("aria-hidden", "true");
    group.setAttribute("data-fx-sg", "");
    for (const token of node.data.split(/(\s+)/)) {
      if (token === "") continue;
      if (/^\s+$/.test(token)) {
        group.append(document.createTextNode(token));
      } else if (letterByLetter) {
        const word = document.createElement("span");
        word.setAttribute("data-fx-g", "");
        for (const letter of segments(token)) word.append(piece(letter, index++));
        group.append(word);
      } else {
        group.append(piece(token, index++));
      }
    }
    fragment.append(group);
    node.replaceWith(fragment);
  }

  if (mode === "lines") {
    layLines(el);
    const e = engine;
    if (e && typeof ResizeObserver !== "undefined") {
      let width = el.clientWidth;
      const observer = new ResizeObserver(() => {
        if (el.clientWidth === width) return;
        width = el.clientWidth;
        layLines(el);
      });
      observer.observe(el);
      e.resizers.push(observer);
      void document.fonts?.ready.then(() => layLines(el));
    }
  } else {
    spread(el, index);
  }
  // Lighting up as it is read (D962): each word knows how many there are, so it takes its share of the way.
  if (el.getAttribute("data-fx-scroll") === "read") el.style.setProperty("--fx-n", String(index));
}

/** Words on one line share a number, so a line comes in as one; the lines follow each other. */
function layLines(el: HTMLElement) {
  let line = -1;
  let top = Number.NaN;
  el.querySelectorAll<HTMLElement>("[data-fx-w]").forEach((word) => {
    const y = word.offsetTop;
    if (Number.isNaN(top) || Math.abs(y - top) > 2) {
      line++;
      top = y;
    }
    word.style.setProperty("--fx-i", String(line));
  });
  spread(el, line + 1);
}

/** A long text does not take long: the step between pieces shrinks so the last starts within `MAX_SPREAD_MS`. */
function spread(el: HTMLElement, count: number) {
  const step = Number.parseFloat(getComputedStyle(el).getPropertyValue("--fx-stagger"));
  if (Number.isFinite(step) && count > 1 && step * (count - 1) > MAX_SPREAD_MS) {
    el.style.setProperty("--fx-stagger", `${(MAX_SPREAD_MS / (count - 1)).toFixed(1)}ms`);
  }
}
