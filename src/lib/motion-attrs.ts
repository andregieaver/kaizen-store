import type { CSSProperties } from "react";

import { LAYER_AMBIENTS, layerTravel, layersScroll, type BackgroundLayer } from "./background-layers";
import { hoverTimingVars } from "./hover-timing";
import {
  DEFAULT_PATH,
  ENTER_EFFECTS,
  PATH_DEFAULTS,
  SCROLL_WAYPOINTS,
  enterFits,
  hoverFits,
  scrollFits,
  type BackgroundMotion,
  type EnterEffect,
  type EnterMotion,
  type MotionDistance,
  type MotionEase,
  type MotionIntensity,
  type MotionSpeed,
  type MotionTarget,
  type PartMotion,
  type PathEase,
  type ScrollPath,
  type ScrollPose,
} from "./motion";
import type { PageBlock, PageRow } from "./page-content";
import { flowRows } from "./page-modal";

/**
 * How motion (D128, `src/lib/motion.ts`) reaches the page: a part's stored effect names become `data-fx-*` attributes
 * and `--fx-*` custom properties, which `src/app/motion.css` turns into animation and `src/lib/motion-runtime.ts`
 * completes in the browser (waypoints, text splitting, pointer effects, scroll effects where CSS has none). Nothing an
 * owner types gets here: only the names and numbers the schemas allow, mapped through the tables below.
 *
 * Attributes (all on the part's own element): `data-fx-enter` (the entrance's name), `data-fx-trigger` (`view` or
 * `load`), `data-fx-start`, `data-fx-repeat`, `data-fx-now`, `data-fx-nofade`, `data-fx-text`, `data-fx-each` (a row or
 * column whose children enter one after another) and `data-fx-c` (such a child), `data-fx-scroll` (with a path's `data-fx-wp` and
 * `data-fx-out`, D961), `data-fx-hover`, `data-fx-cursor` (D968),
 * and on a background's layer `data-fx-bgm`/`data-fx-tl`; on a layer over a background (D534) `data-fx-scroll="layer"` with
 * `data-fx-tl` and `data-fx-amb`. The runtime adds `data-fx-in`, `data-fx-split` and `data-fx-live`, and the document's
 * `data-fx-ready`.
 */

/** What a page with waiting entrances adds inside `<noscript>`: with no scripts, nothing waits for a waypoint. */
export const FX_NOSCRIPT_CSS =
  '[data-fx-enter][data-fx-trigger="view"],[data-fx-text],[data-fx-w]{animation:none!important;opacity:1!important;transform:none!important;filter:none!important;clip-path:none!important}';

export type FxProps = { attrs: Record<string, string>; style: CSSProperties };

const none = (): FxProps => ({ attrs: {}, style: {} });

// The amounts by name. The CSS holds the same defaults (medium, normal, smooth), so only what differs is sent.
export const SPEED_MS: Record<MotionSpeed, number> = { fast: 400, normal: 700, slow: 1100 };
export const DISTANCE_PX: Record<MotionDistance, number> = { small: 16, medium: 40, large: 80 };
/** How much a scale, a blur or a turn moves, by the same choice as the distance. */
export const DISTANCE_AMOUNT: Record<MotionDistance, number> = { small: 0.4, medium: 1, large: 2 };
export const EASE_CURVES: Record<MotionEase, string> = {
  smooth: "cubic-bezier(.22,1,.36,1)",
  snappy: "cubic-bezier(.3,0,0,1)",
  soft: "cubic-bezier(.45,.05,.25,1)",
  bounce: "cubic-bezier(.34,1.56,.64,1)",
};
export const INTENSITY_FACTOR: Record<MotionIntensity, number> = { subtle: 0.6, medium: 1, strong: 1.6 };

/** Effects that work on a text's words, letters or lines (the runtime splits them). Without the runtime, and above the fold, a whole-block entrance stands in. */
const isTextEffect = (effect: EnterEffect) => {
  const targets = ENTER_EFFECTS[effect].targets as readonly MotionTarget[];
  return targets.length === 1 && targets[0] === "text";
};
export const TEXT_EFFECT_IDS = (Object.keys(ENTER_EFFECTS) as EnterEffect[]).filter(isTextEffect);
const TEXT_FALLBACK: Record<string, EnterEffect> = {
  words: "fade-up",
  "words-blur": "blur-up",
  chars: "fade",
  lines: "fade-up",
};
/** Words (and letters) come in this many milliseconds apart, unless the entrance sets its own `stagger`. */
export const TEXT_STAGGER_MS: Record<string, number> = { words: 60, "words-blur": 60, chars: 24, lines: 120 };

/** Hover effects that need pointer events (the runtime); the rest are CSS. `follow` moves with the pointer anywhere on the screen (D968). */
export const POINTER_HOVER = ["tilt", "magnetic", "spotlight", "follow"] as const;

/** Scroll effects that would fight an entrance over the same properties (opacity, filter, a text's words): the entrance wins. */
const SCROLL_CLASHES_WITH_ENTRANCE = new Set(["fade-scroll", "blur-scroll", "read"]);

/**
 * Where a scroll effect of D962 starts and ends, as a path's waypoints (`data-fx-wp`): where CSS has no scroll timelines the runtime
 * places them as shares of the part's pass. Grow to full screen opens from the moment it appears until it is wholly in view.
 */
const SCROLL_POINTS: Partial<Record<string, string>> = { unveil: "enters inside" };

export type FxOptions = {
  /** The part is in the page's first flow row: a `view` entrance behaves as `load` (no waiting for scripts) and an image never starts transparent. */
  firstRow?: boolean;
  /** The part is a picture (an image block): its entrance never starts fully transparent in the first row (LCP). */
  image?: boolean;
  /** The builder's canvas: every entrance plays at once, without a waypoint. */
  preview?: boolean;
  /** This part's place among its parent's children (for a staggered entrance). */
  index?: number;
  /** The parent's `stagger` (ms): this part enters `index × stagger` after the first. */
  parentStagger?: number;
  /** The parent's entrance, which a child with none of its own takes when the parent staggers. */
  parentEnter?: EnterMotion;
  /** The part is a button (its own link or button takes a click and the keyboard, D966). */
  control?: boolean;
};

type Resolved = { trigger: "view" | "load"; now: boolean; text: boolean };

/** When an entrance starts, and whether its text is split (only where scripts can start it in time). */
function resolveTrigger(enter: EnterMotion, options: FxOptions): Resolved {
  const text = isTextEffect(enter.effect);
  if (options.preview) return text ? { trigger: "view", now: true, text } : { trigger: "load", now: false, text };
  if ((enter.trigger ?? "view") === "load" || options.firstRow) return { trigger: "load", now: false, text: false };
  return { trigger: "view", now: false, text };
}

const px = (n: number) => `${n}px`;
const ms = (n: number) => `${n}ms`;

/** The variables an entrance's amounts set, leaving out the defaults the stylesheet has. */
function enterStyle(enter: EnterMotion, into: Record<string, string | number>) {
  if (enter.delay) into["--fx-delay"] = ms(enter.delay);
  // A duration of its own (D179 phase 3) is `--fx-duration`, which motion.css prefers to the speed's.
  if (enter.duration) into["--fx-duration"] = ms(enter.duration);
  else if (enter.speed && enter.speed !== "normal") into["--fx-dur"] = ms(SPEED_MS[enter.speed]);
  if (enter.ease && enter.ease !== "smooth") into["--fx-ease"] = EASE_CURVES[enter.ease];
  if (enter.distance && enter.distance !== "medium") {
    into["--fx-dist"] = px(DISTANCE_PX[enter.distance]);
    into["--fx-amt"] = DISTANCE_AMOUNT[enter.distance];
  }
}

function enterAttrs(enter: EnterMotion, resolved: Resolved, attrs: Record<string, string>) {
  attrs["data-fx-trigger"] = resolved.trigger;
  if (resolved.trigger === "view") {
    if (enter.start && enter.start !== "early") attrs["data-fx-start"] = enter.start;
    if (enter.once === false) attrs["data-fx-repeat"] = "";
    if (resolved.now) attrs["data-fx-now"] = "";
  }
}

// ---------------------------------------------------------------------------
// Scroll paths (D961)
// ---------------------------------------------------------------------------

type Curve = readonly [number, number, number, number];
/** A path's curves on the way in (`smooth` a gentle ease-out); `even` keeps pace with the scroll. The way out runs each backwards (`mirrored`). */
const PATH_CURVES: Record<PathEase, Curve | null> = {
  smooth: [0.33, 1, 0.68, 1],
  even: null,
  snappy: [0.3, 0, 0, 1],
  soft: [0.45, 0.05, 0.25, 1],
  bounce: [0.34, 1.56, 0.64, 1],
};
const round = (n: number) => Math.round(n * 100) / 100;
const mirrored = (c: Curve): Curve => [round(1 - c[2]), round(1 - c[3]), round(1 - c[0]), round(1 - c[1])];
const bezier = (c: Curve | null) => (c ? `cubic-bezier(${c.join(",")})` : "linear");

/** A pose's channels as the custom properties `fx-s-path-in` (`t`) or `fx-s-path-out` (`u`) reads; motion.css holds the neutral ones. */
function poseVars(pose: ScrollPose | undefined, prefix: "t" | "u", into: Record<string, string | number>) {
  if (!pose) return;
  const { x = 0, y = 0, scale = 100, opacity = 100, rotate = 0, blur = 0 } = pose;
  if (x) into[`--fx-${prefix}x`] = px(x);
  if (y) into[`--fx-${prefix}y`] = px(y);
  if (scale !== 100) into[`--fx-${prefix}s`] = round(scale / 100);
  if (opacity !== 100) into[`--fx-${prefix}o`] = round(opacity / 100);
  if (rotate) into[`--fx-${prefix}r`] = `${rotate}deg`;
  if (blur) into[`--fx-${prefix}f`] = `blur(${px(blur)})`;
}

/** Whether a pose moves anything: a way out with none is no way out. */
const moves = (pose: ScrollPose | undefined) =>
  Boolean(pose && Object.entries(pose).some(([key, value]) => value !== undefined && value !== (key === "scale" || key === "opacity" ? 100 : 0)));

/**
 * A scroll path's attributes and custom properties: its waypoints as the scroll timeline's range (`--fx-range`, and `--fx-orange`
 * for the way out), its poses, its curves, and `data-fx-wp` (the four waypoints) for the runtime where CSS has no scroll timelines.
 */
function pathFx(path: ScrollPath | undefined, attrs: Record<string, string>, style: Record<string, string | number>) {
  const { from = PATH_DEFAULTS.from, to = PATH_DEFAULTS.to, outFrom = PATH_DEFAULTS.outFrom, outTo = PATH_DEFAULTS.outTo } = path ?? {};
  const ease = path?.ease ?? PATH_DEFAULTS.ease;
  const shown = path ?? DEFAULT_PATH;
  style["--fx-range"] = `${SCROLL_WAYPOINTS[from]} ${SCROLL_WAYPOINTS[to]}`;
  poseVars(shown.in, "t", style);
  const out = moves(shown.out);
  if (out) {
    attrs["data-fx-out"] = "";
    style["--fx-orange"] = `${SCROLL_WAYPOINTS[outFrom]} ${SCROLL_WAYPOINTS[outTo]}`;
    poseVars(shown.out, "u", style);
  }
  attrs["data-fx-wp"] = out ? `${from} ${to} ${outFrom} ${outTo}` : `${from} ${to}`;
  if (ease !== PATH_DEFAULTS.ease) {
    const curve = PATH_CURVES[ease];
    style["--fx-sease"] = bezier(curve);
    if (out) style["--fx-oease"] = bezier(curve && mirrored(curve));
  }
}

/** Whether a part's scroll effect is a path it can have: a path decides how the part comes in, so its entrance is not drawn. */
const hasPath = (motion: PartMotion | undefined, target: MotionTarget) =>
  motion?.scroll?.effect === "path" && scrollFits("path", target);

/**
 * The attributes and custom properties for a part's motion (D128). `target` is the kind of part (`text` for headings
 * and rich text); an effect that does not fit it is left out. `{}` for both when nothing applies.
 */
export function partFx(motion: PartMotion | undefined, target: MotionTarget, options: FxOptions = {}): FxProps {
  const { parentEnter, parentStagger, index } = options;
  const pathed = hasPath(motion, target);
  const own = !pathed && motion?.enter && enterFits(motion.enter.effect, target) ? motion.enter : undefined;
  const staggers = !pathed && !own && parentEnter && parentStagger && parentStagger > 0 && index !== undefined;
  const inherited =
    staggers && parentEnter && enterFits(parentEnter.effect, target) && !isTextEffect(parentEnter.effect)
      ? parentEnter
      : undefined;
  if (!motion && !inherited) return none();

  const attrs: Record<string, string> = {};
  const style: Record<string, string | number> = {};

  const enter = own ?? inherited;
  if (enter) {
    const resolved = resolveTrigger(enter, options);
    const group =
      (target === "row" || target === "column") &&
      !inherited &&
      own &&
      own.stagger &&
      own.stagger > 0 &&
      !resolved.text;
    if (group) {
      // A row's columns or a column's components come in one after another, each with the entrance; this part itself holds still.
      attrs["data-fx-each"] = "";
      enterAttrs(enter, resolved, attrs);
    } else {
      attrs["data-fx-enter"] =
        resolved.trigger === "load" && isTextEffect(enter.effect) ? TEXT_FALLBACK[enter.effect] : enter.effect;
      enterAttrs(enter, resolved, attrs);
      enterStyle(enter, style);
      if (resolved.text) {
        attrs["data-fx-text"] = "";
        const stagger = enter.stagger ?? TEXT_STAGGER_MS[enter.effect];
        if (stagger !== undefined && stagger !== TEXT_STAGGER_MS[enter.effect]) style["--fx-stagger"] = ms(stagger);
      }
      if (options.image && options.firstRow && resolved.trigger === "load") attrs["data-fx-nofade"] = "";
      if (inherited) {
        attrs["data-fx-c"] = "";
        style["--fx-i"] = index!;
        style["--fx-stagger"] = ms(parentStagger!);
      }
    }
  }

  const hover = motion?.hover;
  if (hover && hoverFits(hover.effect, target)) {
    attrs["data-fx-hover"] = hover.effect;
    if (hover.intensity && hover.intensity !== "medium") style["--fx-hk"] = INTENSITY_FACTOR[hover.intensity];
  }

  const scroll = motion?.scroll;
  if (scroll && scrollFits(scroll.effect, target) && !(enter && SCROLL_CLASHES_WITH_ENTRANCE.has(scroll.effect))) {
    attrs["data-fx-scroll"] = scroll.effect;
    if (scroll.effect === "path") pathFx(scroll.path, attrs, style);
    else {
      if (scroll.intensity && scroll.intensity !== "medium" && scroll.effect !== "sideways") style["--fx-sk"] = INTENSITY_FACTOR[scroll.intensity];
      const points = SCROLL_POINTS[scroll.effect];
      if (points) attrs["data-fx-wp"] = points;
    }
  }

  // Its states and what a click on it does (D966): the looks are the part stylesheet's (`stateRules()`), the switching the small
  // script's (`src/lib/part-clicks.ts`), and a hidden part's hiding the page's state sheet (`STATE_CSS`).
  const states = motion?.states;
  if (states?.hidden) attrs["data-kz-hide"] = "";
  if (states?.startOn) attrs["data-kz-on"] = "";
  if (states?.group) attrs["data-kz-group"] = states.group;
  const click = motion?.click;
  if (click) {
    attrs["data-kz-do"] = click.do;
    if (click.to) attrs["data-kz-to"] = click.to;
    // Any part but a button becomes one for the keyboard and screen readers; not on the canvas, whose parts are chosen by a click.
    if (!options.control && !options.preview) {
      attrs.role = "button";
      attrs.tabIndex = "0";
    }
  }

  // What the pointer becomes over it (D968): the cursor script (`pointer-cursor.ts`) reads the mark; nothing else draws it.
  if (motion?.cursor) attrs["data-fx-cursor"] = motion.cursor;

  // How long its hover changes take (D206): custom properties that what it holds inherits.
  Object.assign(style, hoverTimingVars(motion?.hoverTime));

  if (Object.keys(attrs).length === 0 && Object.keys(style).length === 0) return none();
  return { attrs, style: style as CSSProperties };
}

/** Background effects that follow the scroll (the rest run by themselves). */
const BACKGROUND_SCROLL = new Set(["parallax", "zoom-scroll", "blur-scroll", "fade-scroll"]);

/**
 * The attributes for the layer a row's or column's background is drawn on. In the page's first row a background never
 * fades in (it is what the page is seen through at first), so `fade-scroll` is left out there.
 */
export function backgroundFx(
  motion: BackgroundMotion | undefined,
  options: { firstRow?: boolean; preview?: boolean } = {},
): FxProps {
  if (!motion) return none();
  if (options.firstRow && motion.effect === "fade-scroll") return none();
  const attrs: Record<string, string> = { "data-fx-bgm": motion.effect };
  const style: Record<string, string | number> = {};
  if (BACKGROUND_SCROLL.has(motion.effect)) {
    attrs["data-fx-scroll"] = `bg-${motion.effect}`;
    // The scroll is measured on the background's frame (the layer's parent), not on the layer that moves.
    attrs["data-fx-tl"] = "parent";
  }
  if (motion.intensity && motion.intensity !== "medium") style["--fx-sk"] = INTENSITY_FACTOR[motion.intensity];
  return { attrs, style: style as CSSProperties };
}

/**
 * The attributes for a layer over a background (D534, `background-layers.ts`): how far it travels against the page as it scrolls
 * (`--fx-sk`, -1 far to 1 close, measured on the layers' frame as a background's own layer is), and how it moves by itself. A layer
 * moves apart from the others because each carries its own travel on the one timeline of their frame.
 */
export function layerFx(layer: Pick<BackgroundLayer, "scroll" | "ambient"> | undefined): FxProps {
  if (!layer) return none();
  const attrs: Record<string, string> = {};
  const style: Record<string, string | number> = {};
  const travel = layerTravel(layer.scroll);
  if (travel !== 0) {
    attrs["data-fx-scroll"] = "layer";
    attrs["data-fx-tl"] = "parent";
    style["--fx-sk"] = travel;
  }
  if (layer.ambient && layer.ambient in LAYER_AMBIENTS) attrs["data-fx-amb"] = layer.ambient;
  return { attrs, style: style as CSSProperties };
}

/**
 * What a row's outer box and its own box carry when it scrolls sideways or holds (D962, `MORE_CSS`): the outer box makes the room, with
 * the count of columns that travel (`data-fx-side`) or the screen's height a hold lasts (`data-row-hold`), and a held row's own box
 * stays on the screen (`data-fx-held`). A row in a modal's panel does neither; scrolling sideways wins over holding.
 */
export function rowRoll(row: Pick<PageRow, "motion" | "columns">, inPanel = false): { outer: FxProps; box: Record<string, string> } {
  const motion = inPanel ? undefined : row.motion;
  if (motion?.scroll?.effect === "sideways")
    return { outer: { attrs: { "data-fx-side": "" }, style: { "--fx-n": row.columns.length } as CSSProperties }, box: {} };
  if (motion?.hold) return { outer: { attrs: { "data-row-hold": "" }, style: {} }, box: { "data-fx-held": "" } };
  return { outer: none(), box: {} };
}

/** The kind of part a block is, for its effects: headings and rich text take the text ones. */
export const blockTarget = (block: Pick<PageBlock, "type">): MotionTarget =>
  block.type === "heading" || block.type === "richText" ? "text" : "block";

// ---------------------------------------------------------------------------
// What a page needs
// ---------------------------------------------------------------------------

export type MotionNeeds = {
  /** A part does something when clicked (D966): the page loads the small click script (`initPage()` in `motion-runtime.ts`). */
  clicks?: boolean;
  /** Something needs the runtime: a waypoint entrance, split text, a pointer effect, or a scroll effect (for browsers without CSS scroll timelines). */
  js: boolean;
  /** Something starts hidden until a waypoint (needs the no-script fallback). */
  view: boolean;
  /** Any part has an entrance, hover or scroll effect (they move: the page keeps its sides clipped). */
  any: boolean;
  /**
   * Anything `src/app/motion.css` draws is on the page (D1021): every effect `any` counts, and a background that is a gradient, moves or
   * has layers over it. The page then links the motion sheet (`MotionSheet`); the site's own stylesheet no longer holds it.
   */
  css: boolean;
};

type Flags = { js: boolean; view: boolean; any: boolean; css: boolean; clicks?: boolean };

/**
 * Whether a part's background is drawn by motion.css (D1021): a gradient (`GradientLayer`), a background that moves (`backgroundFx()`) or
 * layers over it (`BackgroundLayers`). It counts a motion with nothing behind it, and hidden layers, too: a sheet too many costs a request,
 * one too few draws a background wrong.
 */
export function backgroundNeedsSheet(part: {
  background?: { type: string } | null;
  backgroundMotion?: unknown;
  backgroundLayers?: readonly unknown[];
}): boolean {
  return part.background?.type === "gradient" || Boolean(part.backgroundMotion) || (part.backgroundLayers?.length ?? 0) > 0;
}

/** One part's own motion; `first` is the page's first flow row (`view` acts as `load` there). */
function motionOf(motion: PartMotion | undefined, target: MotionTarget, first: boolean, into: Flags) {
  if (!motion) return;
  if (motion.click) into.clicks = true;
  // A cursor of its own (D968) is drawn by the cursor script, which the runtime starts.
  if (motion.cursor) into.js = true;
  if (motion.states?.hover || motion.states?.on) into.any = true;
  const enter = !hasPath(motion, target) && motion.enter && enterFits(motion.enter.effect, target) ? motion.enter : undefined;
  if (enter) {
    into.any = true;
    const wait = (enter.trigger ?? "view") === "view" && !first;
    if (wait) into.js = into.view = true;
  }
  if (motion.hover && hoverFits(motion.hover.effect, target)) {
    into.any = true;
    if ((POINTER_HOVER as readonly string[]).includes(motion.hover.effect)) into.js = true;
  }
  if (motion.scroll && scrollFits(motion.scroll.effect, target)) {
    into.any = true;
    into.js = true;
  }
}

/** What the rows of a page (or a header or footer) need. Rows in a modal are not in the flow: their entrances wait for the dialog to open. */
export function motionNeeds(rows: readonly PageRow[]): MotionNeeds {
  const flags: Flags = { js: false, view: false, any: false, css: false };
  const firstFlow = flowRows(rows)[0];
  for (const row of rows) {
    const first = row === firstFlow;
    motionOf(row.motion, "row", first, flags);
    if (backgroundNeedsSheet(row)) flags.css = true;
    if (row.backgroundMotion && BACKGROUND_SCROLL.has(row.backgroundMotion.effect) && row.background) flags.js = true;
    if (layersScroll(row.backgroundLayers)) flags.js = true;
    for (const column of row.columns) {
      motionOf(column.motion, "column", first, flags);
      if (backgroundNeedsSheet(column)) flags.css = true;
      if (column.backgroundMotion && BACKGROUND_SCROLL.has(column.backgroundMotion.effect) && column.background)
        flags.js = true;
      if (layersScroll(column.backgroundLayers)) flags.js = true;
      for (const block of column.blocks) {
        motionOf(block.motion, blockTarget(block), first, flags);
        // A Columns component's columns and what they hold (D294).
        if (block.type !== "columns") continue;
        for (const inner of block.columns) {
          motionOf(inner.motion, "column", first, flags);
          if (backgroundNeedsSheet(inner)) flags.css = true;
          if (inner.backgroundMotion && BACKGROUND_SCROLL.has(inner.backgroundMotion.effect) && inner.background) flags.js = true;
          if (layersScroll(inner.backgroundLayers)) flags.js = true;
          for (const child of inner.blocks) motionOf(child.motion, blockTarget(child), first, flags);
        }
      }
    }
  }
  // A staggered group's children take the parent's entrance: they wait exactly when the parent does (counted with it above).
  // Every effect `any` counts is drawn by motion.css, and so is the page's clipped side (`data-fx-clip`).
  if (flags.any) flags.css = true;
  return flags;
}

/** Whether the page's motion needs the runtime (`<MotionRuntime />`); pure CSS effects do not. */
export function pageUsesMotion(rows: readonly PageRow[]): boolean {
  return motionNeeds(rows).js;
}

/** Same as `pageUsesMotion`, under the name the builder's canvas uses for a list of rows. */
export function rowsUseJsMotion(rows: readonly PageRow[]): boolean {
  return motionNeeds(rows).js;
}
