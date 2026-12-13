import type { HoverTiming } from "./hover-timing";

/**
 * Motion (D128): a curated set of effects an owner picks for a row, column or component and for their backgrounds:
 * an *entrance* (when it comes into view, or when the page loads), a *hover* effect, a *scroll* effect (tied to
 * how far the page is scrolled: parallax, fades, scale, blur) and a *background* effect. Owners choose from lists; they
 * never write animation code. What is stored is only these names and a few named amounts, checked by the schemas below
 * (shared by the browser and the server), so nothing an owner types reaches a style or a script.
 *
 * How it is drawn (`src/components/motion.tsx`, `motion.css`, the `motion` runtime): CSS does what it can by itself
 * (entrances on load, hover, scroll-linked effects where the browser has `animation-timeline`); a small runtime loaded
 * only on pages that use motion (`inView` for waypoints, `scroll()` where the CSS is missing, pointer effects) does the
 * rest. Without JavaScript, or with "reduce motion", every part is simply shown. Effects only move, fade, scale, blur
 * or clip (`transform`, `opacity`, `filter`, `clip-path`), so nothing shifts the layout.
 */

/** Which kind of part an effect can go on. `text` effects are for headings and rich text only. */
export type MotionTarget = "row" | "column" | "block" | "text";

/** An effect's name and group in English, and the parts it can go on; its hint is in `motion-hints.ts` (not every screen needs it). */
type Catalogue<Id extends string> = Record<Id, { label: string; group: string; targets: readonly MotionTarget[] }>;
const ALL: readonly MotionTarget[] = ["row", "column", "block", "text"];

// ---------------------------------------------------------------------------
// Entrances
// ---------------------------------------------------------------------------

export const ENTER_EFFECTS = {
  fade: { label: "Fade in", group: "Fade", targets: ALL },
  "fade-up": { label: "Fade up", group: "Fade", targets: ALL },
  "fade-down": { label: "Fade down", group: "Fade", targets: ALL },
  "fade-left": { label: "Fade from the right", group: "Fade", targets: ALL },
  "fade-right": { label: "Fade from the left", group: "Fade", targets: ALL },
  "zoom-in": { label: "Zoom in", group: "Zoom", targets: ALL },
  "zoom-out": { label: "Zoom out", group: "Zoom", targets: ALL },
  pop: { label: "Pop", group: "Zoom", targets: ALL },
  "blur-in": { label: "Blur in", group: "Blur", targets: ALL },
  "blur-up": { label: "Blur and rise", group: "Blur", targets: ALL },
  "wipe-left": { label: "Wipe from the left", group: "Reveal", targets: ALL },
  "wipe-up": { label: "Wipe up", group: "Reveal", targets: ALL },
  iris: { label: "Iris", group: "Reveal", targets: ALL },
  "flip-x": { label: "Flip up", group: "3D", targets: ALL },
  "flip-y": { label: "Flip sideways", group: "3D", targets: ALL },
  "rotate-in": { label: "Turn in", group: "3D", targets: ALL },
  words: { label: "Words, one by one", group: "Text", targets: ["text"] },
  "words-blur": { label: "Words, out of focus", group: "Text", targets: ["text"] },
  chars: { label: "Letters, one by one", group: "Text", targets: ["text"] },
  lines: { label: "Lines, one by one", group: "Text", targets: ["text"] },
} as const satisfies Catalogue<string>;
export type EnterEffect = keyof typeof ENTER_EFFECTS;
export const ENTER_IDS = Object.keys(ENTER_EFFECTS) as [EnterEffect, ...EnterEffect[]];

/** How fast, how far and how softly an entrance moves; the milliseconds and pixels are in the CSS, by these names. */
export const MOTION_SPEEDS = { fast: "Quick", normal: "Normal", slow: "Slow" } as const;
export type MotionSpeed = keyof typeof MOTION_SPEEDS;
export const MOTION_DISTANCES = { small: "Short", medium: "Medium", large: "Long" } as const;
export type MotionDistance = keyof typeof MOTION_DISTANCES;
export const MOTION_EASES = { smooth: "Smooth", snappy: "Snappy", soft: "Soft", bounce: "Bounce" } as const;
export type MotionEase = keyof typeof MOTION_EASES;
export const MOTION_INTENSITIES = { subtle: "Subtle", medium: "Medium", strong: "Strong" } as const;
export type MotionIntensity = keyof typeof MOTION_INTENSITIES;

/** Where a waypoint is: how far into the screen the part must come before its entrance starts. */
export const MOTION_STARTS = { early: "Just as it appears", middle: "A little way in", late: "Well into view" } as const;
export type MotionStart = keyof typeof MOTION_STARTS;

/** An entrance's delay and duration (D179 phase 3, Beaver's Animation): 0–10 s and 0.1–5 s, in milliseconds, set in steps of 0.1 s. */
export const DELAY_MAX = 10_000;
export const DURATION_MIN = 100;
export const DURATION_MAX = 5000;
export const STAGGER_MAX = 600;

/**
 * An entrance. `trigger` is `view` (a waypoint: when it comes into view, at `start`) or `load` (when the page opens).
 * `once` (the default) plays it the first time only; off, it plays again each time the part comes into view.
 * `stagger` (milliseconds) plays a row's columns, a column's components, or a text's words one after another.
 */
export type EnterMotion = {
  effect: EnterEffect;
  speed?: MotionSpeed;
  ease?: MotionEase;
  distance?: MotionDistance;
  /** Milliseconds before it starts (the builder sets tenths of a second; plans and older pages steps of 50). */
  delay?: number;
  /** Milliseconds it takes, over its speed's (D179 phase 3); its speed's when left out. */
  duration?: number;
  trigger?: "view" | "load";
  start?: MotionStart;
  once?: boolean;
  stagger?: number;
};

// ---------------------------------------------------------------------------
// Hover
// ---------------------------------------------------------------------------

export const HOVER_EFFECTS = {
  lift: { label: "Lift", group: "Move", targets: ["row", "column", "block", "text"] },
  grow: { label: "Grow", group: "Move", targets: ["row", "column", "block", "text"] },
  float: { label: "Float", group: "Move", targets: ["column", "block", "text"] },
  tilt: { label: "Tilt", group: "Pointer", targets: ["column", "block"] },
  magnetic: { label: "Magnetic", group: "Pointer", targets: ["block"] },
  spotlight: { label: "Spotlight", group: "Pointer", targets: ["row", "column", "block"] },
  follow: { label: "Move with the pointer", group: "Pointer", targets: ["column", "block", "text"] },
  glow: { label: "Glow", group: "Light", targets: ["column", "block"] },
  shine: { label: "Shine", group: "Light", targets: ["column", "block"] },
  "image-zoom": { label: "Picture zoom", group: "Picture", targets: ["column", "block"] },
  dim: { label: "Dim the rest", group: "Focus", targets: ["column"] },
} as const satisfies Catalogue<string>;
export type HoverEffect = keyof typeof HOVER_EFFECTS;
export const HOVER_IDS = Object.keys(HOVER_EFFECTS) as [HoverEffect, ...HoverEffect[]];
export type HoverMotion = { effect: HoverEffect; intensity?: MotionIntensity };

// ---------------------------------------------------------------------------
// Scroll-linked
// ---------------------------------------------------------------------------

export const SCROLL_EFFECTS = {
  parallax: { label: "Parallax", group: "Move", targets: ALL },
  "parallax-fast": { label: "Reverse parallax", group: "Move", targets: ALL },
  "drift-left": { label: "Drift left", group: "Move", targets: ALL },
  "drift-right": { label: "Drift right", group: "Move", targets: ALL },
  "fade-scroll": { label: "Fade with scroll", group: "Fade", targets: ALL },
  "scale-up": { label: "Grow with scroll", group: "Scale", targets: ALL },
  "scale-down": { label: "Settle with scroll", group: "Scale", targets: ALL },
  "blur-scroll": { label: "Focus with scroll", group: "Blur", targets: ALL },
  rotate: { label: "Turn with scroll", group: "3D", targets: ["column", "block"] },
  path: { label: "Scroll path", group: "Path", targets: ALL },
  read: { label: "Light up as you read", group: "Text", targets: ["text"] },
  unveil: { label: "Grow to full screen", group: "Reveal", targets: ["row", "column", "block"] },
  draw: { label: "Draw with scroll", group: "Draw", targets: ["block"] },
  sideways: { label: "Scroll sideways", group: "Move", targets: ["row"] },
} as const satisfies Catalogue<string>;
export type ScrollEffect = keyof typeof SCROLL_EFFECTS;
export const SCROLL_IDS = Object.keys(SCROLL_EFFECTS) as [ScrollEffect, ...ScrollEffect[]];
/**
 * The scroll effects drawn by a sheet of their own rather than motion.css (D962, `MORE_CSS` in `src/lib/motion-more-css.ts`): a page
 * carries it only when one of its parts has one, as a path carries `PATH_CSS`.
 */
export const MORE_SCROLL = ["read", "unveil", "draw", "sideways"] as const satisfies readonly ScrollEffect[];
/** The components whose lines a `draw` can draw: a separator's line, a timeline's line and markers, and icons. */
export const DRAWN_BLOCKS = ["separator", "timeline", "iconList", "cards"] as const;
/** Scroll effects with no amount to choose: a path has its own settings, and a sideways row moves as far as its columns reach. */
export const SCROLL_WITHOUT_INTENSITY: readonly ScrollEffect[] = ["path", "sideways"];

/**
 * A scroll path (D961): where a part is as it comes in (and, if set, where it goes as it leaves), tied to the scroll between two
 * waypoints, so it moves exactly as far as the page has scrolled and runs backwards when the page is scrolled up. Each channel is
 * left out where it is the part's own: no offset, its size, fully shown, upright, sharp.
 */
export type ScrollPose = {
  /** Pixels to the right (negative: to the left) of its place. */
  x?: number;
  /** Pixels below (negative: above) its place. */
  y?: number;
  /** Percent of its size. */
  scale?: number;
  /** Percent shown: 0 is invisible. */
  opacity?: number;
  /** Degrees turned clockwise. */
  rotate?: number;
  /** Pixels of blur. */
  blur?: number;
};
export const POSE_LIMITS = {
  x: { min: -1000, max: 1000, neutral: 0 },
  y: { min: -1000, max: 1000, neutral: 0 },
  scale: { min: 0, max: 300, neutral: 100 },
  opacity: { min: 0, max: 100, neutral: 100 },
  rotate: { min: -360, max: 360, neutral: 0 },
  blur: { min: 0, max: 40, neutral: 0 },
} as const satisfies Record<keyof ScrollPose, { min: number; max: number; neutral: number }>;
export const POSE_KEYS = Object.keys(POSE_LIMITS) as (keyof ScrollPose)[];

/**
 * Where on the screen a path starts and ends, in the order a part passes them going down the page (it comes into view, is fully
 * in view, is in the middle of the screen, starts to leave, is gone), each as the CSS scroll timeline's point (`animation-range`);
 * where CSS has none, the runtime places the same point with `waypointShare`
 * (`motion-waypoint-share.ts`, apart so the runtime loads no catalogue).
 */
export const SCROLL_WAYPOINTS = {
  enters: "cover 0%",
  inside: "entry 100%",
  centre: "cover 50%",
  leaves: "exit 0%",
  gone: "cover 100%",
} as const;
export type ScrollWaypoint = keyof typeof SCROLL_WAYPOINTS;
export const WAYPOINT_IDS = Object.keys(SCROLL_WAYPOINTS) as [ScrollWaypoint, ...ScrollWaypoint[]];
/** Whether `a` comes before `b` going down the page. */
export const waypointBefore = (a: ScrollWaypoint, b: ScrollWaypoint) => WAYPOINT_IDS.indexOf(a) < WAYPOINT_IDS.indexOf(b);

/** The easing of a path: `even` keeps pace with the scroll; the others are the entrances' curves (the way out runs them backwards). */
export const PATH_EASES = ["smooth", "even", "snappy", "soft", "bounce"] as const;
export type PathEase = (typeof PATH_EASES)[number];

export type ScrollPath = {
  /** Where it is when it starts coming in; its own place when left out. */
  in?: ScrollPose;
  /** The waypoint where it starts coming in (`enters` unless set) and where it has arrived (`centre` unless set). */
  from?: ScrollWaypoint;
  to?: ScrollWaypoint;
  /** Where it goes as it leaves; it stays where it is when left out. */
  out?: ScrollPose;
  /** The waypoints of the way out (`leaves` and `gone` unless set). */
  outFrom?: ScrollWaypoint;
  outTo?: ScrollWaypoint;
  ease?: PathEase;
};
export const PATH_DEFAULTS = { from: "enters", to: "centre", outFrom: "leaves", outTo: "gone", ease: "smooth" } as const satisfies Required<
  Pick<ScrollPath, "from" | "to" | "outFrom" | "outTo" | "ease">
>;

/** Coming in from the right, unseen and a little small: a new path's way in (the presets the builder offers: `src/lib/motion-path.ts`). */
export const FROM_THE_RIGHT = { x: 160, scale: 90, opacity: 0 } as const satisfies ScrollPose;
/** A new path: in from the right, fading in and growing to its size, arriving in the middle of the screen. */
export const DEFAULT_PATH: ScrollPath = { in: FROM_THE_RIGHT };

export type ScrollMotion = {
  effect: ScrollEffect;
  intensity?: MotionIntensity;
  /** A scroll path's own points and places (`effect: "path"`, D961); a path without one is `DEFAULT_PATH`. */
  path?: ScrollPath;
};

// ---------------------------------------------------------------------------
// Interactions (D966)
// ---------------------------------------------------------------------------

/**
 * A look a part takes while pointed at or while switched on (D966): a scroll pose's moves (where, size, how seen, turn, blur) and
 * colours and a shadow of its own. What is left out stays as it is.
 */
export type StateLook = ScrollPose & {
  /** Its background, its text and its border, each `#rrggbb`. */
  background?: string;
  color?: string;
  border?: string;
  /** One of the shadows a part can have (`SHADOWS`, `src/lib/grid-view.ts`). */
  shadow?: string;
};
export const LOOK_COLOURS = ["background", "color", "border"] as const;

/** A part's states (D966): its looks while pointed at and while switched on, and whether it starts on or stays hidden until it is. */
export type PartStates = {
  /** While the pointer is on it, or the keyboard is on something it holds. */
  hover?: StateLook;
  /** While it is switched on: a click on it or on another part switches it (`PartClick`). */
  on?: StateLook;
  /** It starts switched on. */
  startOn?: true;
  /** It is hidden until it is switched on: a click shows it. */
  hidden?: true;
  /** One at a time: switching it on switches off the parts of the same group (an accordion, tabs made of parts). */
  group?: string;
};

/** What a click can do (D966): switch a part on or off, show it, hide it, scroll to it, or play its entrance again. */
export const CLICK_ACTIONS = ["toggle", "show", "hide", "scroll", "replay"] as const;
export type ClickAction = (typeof CLICK_ACTIONS)[number];

/** What a click on a part does, to the part with the id `to`, or to itself when it is left out. */
export type PartClick = { do: ClickAction; to?: string };

// ---------------------------------------------------------------------------
// The pointer (D968)
// ---------------------------------------------------------------------------

/**
 * What the pointer becomes over a part (D968, `src/lib/pointer-cursor.ts`): a bigger ring, a disc with a sign (an arrow, play, drag
 * sideways, zoom), or the browser's own where the site has a cursor of its own. Signs, not words, so no language is needed.
 */
export const PART_CURSORS = {
  grow: "Bigger",
  arrow: "An arrow",
  play: "Play",
  drag: "Drag sideways",
  zoom: "Zoom",
  native: "The browser's own",
} as const;
export type PartCursor = keyof typeof PART_CURSORS;
export const PART_CURSOR_IDS = Object.keys(PART_CURSORS) as [PartCursor, ...PartCursor[]];

/** What can be on one part: an entrance, a hover effect and a scroll effect together. */
export type PartMotion = {
  enter?: EnterMotion;
  hover?: HoverMotion;
  scroll?: ScrollMotion;
  /** How long its hover changes (and those of what it holds) take, and their easing (D206, `src/lib/hover-timing.ts`). */
  hoverTime?: HoverTiming;
  /** A row stays on the screen while the next row slides over it (D962, rows only). */
  hold?: true;
  /** Its looks while pointed at and switched on, and whether it starts on or hidden (D966). */
  states?: PartStates;
  /** What a click on it does (D966). */
  click?: PartClick;
  /** What the pointer becomes over it (D968), on a computer with a mouse. */
  cursor?: PartCursor;
};

// ---------------------------------------------------------------------------
// Backgrounds
// ---------------------------------------------------------------------------

export const BACKGROUND_EFFECTS = {
  parallax: { label: "Parallax", group: "Scroll", targets: ["row", "column"] },
  "zoom-scroll": { label: "Zoom with scroll", group: "Scroll", targets: ["row", "column"] },
  "blur-scroll": { label: "Focus with scroll", group: "Scroll", targets: ["row", "column"] },
  "fade-scroll": { label: "Fade with scroll", group: "Scroll", targets: ["row", "column"] },
  "ken-burns": { label: "Slow zoom", group: "Ambient", targets: ["row", "column"] },
  drift: { label: "Slow drift", group: "Ambient", targets: ["row", "column"] },
} as const satisfies Catalogue<string>;
export type BackgroundEffect = keyof typeof BACKGROUND_EFFECTS;
export const BACKGROUND_IDS = Object.keys(BACKGROUND_EFFECTS) as [BackgroundEffect, ...BackgroundEffect[]];
export type BackgroundMotion = { effect: BackgroundEffect; intensity?: MotionIntensity };

/**
 * A background made of colours that move (`type: "gradient"` in `Background`): no picture to load. `flow` is how fast it
 * moves by itself. `grain` lays a fine noise over it.
 */
export const GRADIENT_STYLES = {
  shift: { label: "Shifting" },
  aurora: { label: "Aurora" },
  mesh: { label: "Mesh" },
  conic: { label: "Sweep" },
  radial: { label: "Radial blur" },
  marble: { label: "Marbled ink" },
} as const;
export type GradientStyle = keyof typeof GRADIENT_STYLES;
export const GRADIENT_FLOWS = { still: "Still", slow: "Slow", medium: "Medium", fast: "Fast" } as const;
export type GradientFlow = keyof typeof GRADIENT_FLOWS;
export const GRADIENT_COLORS_MIN = 2;
export const GRADIENT_COLORS_MAX = 4;
/** Where a radial blur's colours spread from (D531): percent across and down the row or column; the centre unless set. */
export type GradientFocus = { x: number; y: number };
export const GRADIENT_FOCUS_DEFAULT: GradientFocus = { x: 50, y: 50 };

// ---------------------------------------------------------------------------
// Schemas, shared by the browser and the server
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Whether an effect can go on this kind of part. */
export const enterFits = (effect: EnterEffect, target: MotionTarget) => (ENTER_EFFECTS[effect].targets as readonly MotionTarget[]).includes(target);
export const hoverFits = (effect: HoverEffect, target: MotionTarget) => (HOVER_EFFECTS[effect].targets as readonly MotionTarget[]).includes(target);
export const scrollFits = (effect: ScrollEffect, target: MotionTarget) => (SCROLL_EFFECTS[effect].targets as readonly MotionTarget[]).includes(target);

/** The effects a kind of part can take, grouped for a list, in the catalogue's order. */
export function effectsFor<Id extends string>(
  catalogue: Catalogue<Id>,
  target: MotionTarget,
): { group: string; effects: { id: Id; label: string }[] }[] {
  const groups: { group: string; effects: { id: Id; label: string }[] }[] = [];
  for (const id of Object.keys(catalogue) as Id[]) {
    const entry = catalogue[id];
    if (!(entry.targets as readonly MotionTarget[]).includes(target)) continue;
    let bucket = groups.find((g) => g.group === entry.group);
    if (!bucket) groups.push((bucket = { group: entry.group, effects: [] }));
    bucket.effects.push({ id, label: entry.label });
  }
  return groups;
}

/** Whether a part holds any motion of its own (not its children's). */
export const hasMotion = (part: { motion?: PartMotion; backgroundMotion?: BackgroundMotion }): boolean =>
  Boolean(part.motion?.enter || part.motion?.hover || part.motion?.scroll || part.motion?.hold || part.backgroundMotion);
