"use client";

import { hoverTimingVars } from "@/lib/hover-timing";
import { useEffect, useId, type RefObject } from "react";

import { PAGE_CONTAINER } from "@/lib/breakpoints";
import { POINTER_HOVER, partFx, type FxProps } from "@/lib/motion-attrs";
import { initMotion } from "@/lib/motion-runtime";
import type { BackgroundMotion, EnterMotion, MotionTarget, PartMotion } from "@/lib/motion";
import { canvasWindowBox, inView } from "@/lib/canvas-window";
import { useReducedMotion } from "./motion-fields";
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
  if (!on) {
    const hover = motion?.hover && !(POINTER_HOVER as readonly string[]).includes(motion.hover.effect) ? motion.hover : undefined;
    if (hover) return partFx({ hover, hoverTime: motion?.hoverTime }, target);
    const style = hoverTimingVars(motion?.hoverTime);
    return Object.keys(style).length > 0 ? { attrs: {}, style } : NO_FX;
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
    return followWindows(canvas);
  }, [ref, on]);
}

/**
 * Places the canvas's windows (`data-canvas-window`, drawn by `PartBackground` with `windowed`) at once, and again, once a frame at most,
 * whenever anything scrolls, the window or the canvas changes size, or parts come and go on the canvas. Returns what stops it.
 */
function followWindows(canvas: HTMLElement): () => void {
  let frame = 0;
  const place = () => {
    frame = 0;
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
