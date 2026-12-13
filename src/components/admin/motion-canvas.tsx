"use client";

import { hoverTimingVars } from "@/lib/hover-timing";
import { useEffect, useId, type RefObject } from "react";

import { POINTER_HOVER, partFx, type FxProps } from "@/lib/motion-attrs";
import { initMotion } from "@/lib/motion-runtime";
import type { BackgroundMotion, EnterMotion, MotionTarget, PartMotion } from "@/lib/motion";
import { useReducedMotion } from "./reduced-motion";
import { useAdminText } from "./admin-text";

/**
 * The canvas's motion preview (D128): off, the canvas draws exactly as it always did; on, rows, columns, components
 * and backgrounds carry the same attributes and styles the site gives them, with every entrance playing at once, and the
 * small runtime runs over the canvas (pointer effects, waypoints, text splitting).
 */

export const NO_FX: FxProps = { attrs: {}, style: {} };

export type CanvasFxOptions = {
  firstRow?: boolean;
  image?: boolean;
  index?: number;
  parentStagger?: number;
  /** The parent's entrance, which a child with none of its own takes when the parent staggers. */
  parentEnter?: EnterMotion;
};

/** A part's attributes and styles for the canvas: with the preview off, only what answers the pointer (its hover). */
export function canvasFx(
  on: boolean,
  motion: PartMotion | undefined,
  target: MotionTarget,
  options: CanvasFxOptions = {},
): FxProps {
  // A part with no motion of its own may still take part in its parent's stagger, so the renderer decides.
  // Hover timing (D206) and a hover effect drawn by CSS alone are no motion to preview: they answer the pointer, so the canvas
  // always shows them (the pointer-following ones need the runtime, which runs only with the preview on).
  // A part that starts switched on (D966) shows its look as the page first does.
  if (!on) {
    const start: FxProps["attrs"] = motion?.states?.startOn ? { "data-kz-on": "" } : {};
    const hover = motion?.hover && !(POINTER_HOVER as readonly string[]).includes(motion.hover.effect) ? motion.hover : undefined;
    if (hover) {
      const fx = partFx({ hover, hoverTime: motion?.hoverTime }, target);
      return { attrs: { ...fx.attrs, ...start }, style: fx.style };
    }
    const style = hoverTimingVars(motion?.hoverTime);
    return Object.keys(style).length > 0 || motion?.states?.startOn ? { attrs: start, style } : NO_FX;
  }
  return partFx(motion, target, { ...options, preview: true });
}

/** What a background is given to move by the preview; nothing when it is off. */
export function canvasBackground(
  on: boolean,
  motion: BackgroundMotion | undefined,
  firstRow = false,
): { motion?: BackgroundMotion; firstRow?: boolean; preview?: boolean } {
  return on ? { motion, firstRow, preview: true } : {};
}

/**
 * Runs the motion runtime over the canvas while the preview is on, and again when the motion on the page changes. With it on, a fixed
 * background's window (D951) shows as on the site: its picture lies over what of the page is in view, placed again as the canvas scrolls.
 */
export function useCanvasMotion(ref: RefObject<HTMLElement | null>, on: boolean, signature: string, run: number) {
  useEffect(() => {
    const canvas = ref.current;
    if (!on || !canvas) return;
    return initMotion(canvas);
  }, [ref, on, signature, run]);
  useEffect(() => {
    const canvas = ref.current;
    if (!on || !canvas) return;
    // Fetched when the preview is turned on, not with the builder (its first scripts' budget, `admin-scripts.spec.ts`).
    let stop: (() => void) | undefined;
    let gone = false;
    void import("@/lib/canvas-window").then(({ followWindows }) => {
      if (!gone) stop = followWindows(canvas);
    });
    // A scroll path's rules (D961) ride with the pages that have one, not in the stylesheet: the canvas fetches them with its preview.
    void import("@/lib/motion-path-css").then(({ drawPathSheet }) => drawPathSheet(canvas.ownerDocument));
    // So are the scroll effects of D962 (`MORE_CSS`).
    void import("@/lib/motion-more-css").then(({ drawMoreSheet }) => drawMoreSheet(canvas.ownerDocument));
    // And what a click does (D966): a part hidden until a click shows it is hidden, and a click on the canvas acts as on the site.
    let stopClicks: (() => void) | undefined;
    void import("@/lib/part-states-css").then(({ drawStateSheet }) => drawStateSheet(canvas.ownerDocument));
    void import("@/lib/part-clicks").then(({ initClicks }) => {
      if (!gone) stopClicks = initClicks(canvas);
    });
    return () => {
      gone = true;
      stop?.();
      stopClicks?.();
    };
  }, [ref, on]);
}

/** The switch above the canvas: "Preview motion", with a Replay button while it is on. */
export function MotionPreviewToggle({
  on,
  onChange,
  onReplay,
}: {
  on: boolean;
  onChange: (on: boolean) => void;
  onReplay: () => void;
}) {
  const reduced = useReducedMotion();
  const help = useId();
  const w = useAdminText("builder").motion;
  const reducedNote = useAdminText("blocks").motion.reduced;
  return (
    <div role="toolbar" aria-label={w.canvas} className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={() => onChange(!on)}
        aria-describedby={help}
        className="flex min-h-9 items-center gap-2 rounded-pill border border-edge px-3 text-sm aria-checked:border-brand aria-checked:bg-sunken aria-checked:font-medium"
      >
        <span
          aria-hidden
          className={`flex h-4 w-7 items-center rounded-full p-0.5 ${on ? "justify-end bg-brand" : "justify-start bg-line"}`}
        >
          <span className="size-3 rounded-full bg-card" />
        </span>
        {w.preview}
      </button>
      {on && (
        <button type="button" onClick={onReplay} className="min-h-9 rounded-pill border border-edge px-3 text-sm">
          {w.replay}
        </button>
      )}
      <p id={help} className="text-xs text-muted">
        {reduced ? reducedNote : w.plays}
      </p>
    </div>
  );
}

/** The little wave in a part's tools that says it has motion (`hasMotion`). */
export function MotionMark() {
  const w = useAdminText("builder").motion;
  return (
    <span title={w.has} className="ml-1 inline-flex items-center align-middle">
      <svg
        viewBox="0 0 24 24"
        aria-hidden
        className="size-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      >
        <path d="M2 12c3-7 6-7 10 0s7 7 10 0" />
      </svg>
      <span className="sr-only">{w.has}</span>
    </span>
  );
}
