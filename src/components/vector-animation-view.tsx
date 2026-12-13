"use client";

import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";

import { ANIMATION_VISIBLE_SHARE } from "@/lib/animation";
import type { AnimationVector, VectorPlay } from "@/lib/animation-model";
import { scrollShare, splineFrameUrl } from "@/lib/animation-vector";
import { browserText as t } from "@/lib/browser-text";

import { usePageLanguage } from "./page-language";
import { RIVE_FALLBACK_WASM, RIVE_WASM } from "./rive-wasm";

/**
 * A Lottie, Rive or Spline animation as the site plays it (D972, `src/lib/animation.ts`). Its box holds its shape from the start, so
 * nothing moves when it loads. A Lottie or Rive file's player is loaded from the site itself when the box comes near the screen (never in
 * the page's first scripts), and plays as `play` says: when a quarter of it is on the screen, while the pointer is over it (and back
 * when it leaves), when pressed (and back on the next press), or with the scroll. Visitors who prefer less motion get its last frame
 * (a Rive file its first), still. A Spline scene is Spline's own viewer, from another company, so it waits for a press.
 */
export function VectorAnimation({
  vector,
  alt,
  width,
  height,
  play = "view",
  loop = false,
}: {
  vector: AnimationVector;
  alt: string;
  /** The size it is drawn at, in pixels; it shrinks to a narrower place, keeping its shape. */
  width: number;
  height: number;
  play?: VectorPlay;
  loop?: boolean;
}) {
  const box: CSSProperties = { display: "block", position: "relative", width, maxWidth: "100%", aspectRatio: `${width} / ${height}` };
  const named: Named = alt.trim() ? { role: "img", "aria-label": alt.trim() } : { "aria-hidden": true };
  if (vector.kind === "spline") return <SplineScene url={vector.url} title={alt} style={box} />;
  return vector.kind === "lottie" ? (
    <LottiePlayer url={vector.url} play={play} loop={loop} style={box} named={named} />
  ) : (
    <RivePlayer url={vector.url} stateMachine={vector.stateMachine} play={play} style={box} named={named} />
  );
}

type Named = { role: string; "aria-label": string } | { "aria-hidden": true };

/** Runs `start` once the box is within a screen's height of being seen, and gives what it returns back on unmount. */
function useWhenNear(ref: RefObject<HTMLElement | null>, start: (box: HTMLElement) => () => void, deps: unknown[]) {
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    let stop: (() => void) | null = null;
    const near = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        near.disconnect();
        stop = start(box);
      },
      { rootMargin: "100% 0px" },
    );
    near.observe(box);
    return () => {
      near.disconnect();
      stop?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `start` is made each render; what it reads is in `deps`
  }, deps);
}

/** Calls `onSeen` once a quarter of the box is on the screen; gives back a way to stop watching. */
function whenSeen(box: HTMLElement, onSeen: () => void): () => void {
  const seen = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      seen.disconnect();
      onSeen();
    },
    { threshold: ANIMATION_VISIBLE_SHARE },
  );
  seen.observe(box);
  return () => seen.disconnect();
}

/** Follows the page's scroll with how far the box is through its crossing of the screen (0 to 1), once a frame at most. */
function followScroll(box: HTMLElement, onShare: (share: number) => void): () => void {
  let frame = 0;
  const update = () => {
    frame = 0;
    const rect = box.getBoundingClientRect();
    onShare(scrollShare({ top: rect.top, height: rect.height }, window.innerHeight));
  };
  const ask = () => {
    if (frame === 0) frame = requestAnimationFrame(update);
  };
  window.addEventListener("scroll", ask, { passive: true });
  window.addEventListener("resize", ask);
  update();
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("scroll", ask);
    window.removeEventListener("resize", ask);
  };
}

/** Pointer over and away, and presses, on the box; gives back a way to stop listening. */
function onPointer(box: HTMLElement, play: VectorPlay, forward: () => void, back: () => void): () => void {
  if (play === "hover") {
    box.addEventListener("pointerenter", forward);
    box.addEventListener("pointerleave", back);
    return () => {
      box.removeEventListener("pointerenter", forward);
      box.removeEventListener("pointerleave", back);
    };
  }
  let on = false;
  const press = () => {
    on = !on;
    if (on) forward();
    else back();
  };
  box.addEventListener("click", press);
  return () => box.removeEventListener("click", press);
}

const lessMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A Lottie file, drawn as SVG by lottie-web's light player (no expressions: nothing in a file runs as code). */
function LottiePlayer({ url, play, loop, style, named }: { url: string; play: VectorPlay; loop: boolean; style: CSSProperties; named: Named }) {
  const ref = useRef<HTMLSpanElement>(null);
  useWhenNear(
    ref,
    (box) => {
      let gone = false;
      const stops: (() => void)[] = [];
      let destroy: (() => void) | null = null;
      void import("lottie-web/build/player/lottie_light").then(({ default: lottie }) => {
        if (gone) return;
        const animation = lottie.loadAnimation({
          container: box,
          renderer: "svg",
          loop: play === "view" && loop,
          autoplay: false,
          path: url,
          rendererSettings: { preserveAspectRatio: "xMidYMid meet" },
        });
        destroy = () => animation.destroy();
        animation.addEventListener("DOMLoaded", () => {
          const last = Math.max(0, animation.totalFrames - 1);
          box.setAttribute("data-kz-vector", "ready");
          if (lessMotion()) return animation.goToAndStop(last, true);
          if (play === "view") stops.push(whenSeen(box, () => animation.play()));
          else if (play === "scroll") stops.push(followScroll(box, (share) => animation.goToAndStop(share * last, true)));
          else {
            const go = (direction: 1 | -1) => () => {
              animation.setDirection(direction);
              animation.play();
            };
            stops.push(onPointer(box, play, go(1), go(-1)));
          }
        });
        animation.addEventListener("data_failed", () => box.setAttribute("data-kz-vector", "failed"));
      });
      return () => {
        gone = true;
        for (const stop of stops) stop();
        destroy?.();
      };
    },
    [url, play, loop],
  );
  return <span ref={ref} style={style} data-kz-vector="" {...named} />;
}

/**
 * A Rive file on a canvas. Its state machine (the named one, else its first) runs as the file says, pointer and all; without one, its
 * first timeline plays. `scroll`: the state machine's first number input follows the scroll from 0 to 100. The pointer's choices are a
 * Lottie's (`vectorPlays()`): a Rive given one starts at once.
 */
function RivePlayer({ url, stateMachine, play, style, named }: { url: string; stateMachine?: string; play: VectorPlay; style: CSSProperties; named: Named }) {
  const ref = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useWhenNear(
    ref,
    (box) => {
      let gone = false;
      const stops: (() => void)[] = [];
      let cleanup: (() => void) | null = null;
      const surface = canvas.current;
      if (!surface) return () => undefined;
      void import("@rive-app/canvas-lite").then(({ Rive, RuntimeLoader, Layout, Fit, Alignment }) => {
        if (gone) return;
        RuntimeLoader.setWasmUrl(RIVE_WASM);
        RuntimeLoader.setWasmFallbackUrl(RIVE_FALLBACK_WASM);
        const rive: InstanceType<typeof Rive> = new Rive({
          src: url,
          canvas: surface,
          autoplay: false,
          ...(stateMachine ? { stateMachines: stateMachine } : {}),
          layout: new Layout({ fit: Fit.Contain, alignment: Alignment.Center }),
          onLoad: () => {
            if (gone) return;
            rive.resizeDrawingSurfaceToCanvas();
            const machine = stateMachine ?? rive.stateMachineNames[0];
            const start = () => (machine ? rive.play(machine) : rive.play());
            box.setAttribute("data-kz-vector", "ready");
            if (lessMotion()) return;
            if (play === "view") stops.push(whenSeen(box, start));
            else if (play === "scroll") {
              start();
              const input = machine ? rive.stateMachineInputs(machine)?.find((one) => typeof one.value === "number") : undefined;
              if (input) stops.push(followScroll(box, (share) => (input.value = Math.round(share * 100))));
            } else start();
          },
          onLoadError: () => box.setAttribute("data-kz-vector", "failed"),
        });
        const resize = () => rive.resizeDrawingSurfaceToCanvas();
        window.addEventListener("resize", resize);
        cleanup = () => {
          window.removeEventListener("resize", resize);
          rive.cleanup();
        };
      });
      return () => {
        gone = true;
        for (const stop of stops) stop();
        cleanup?.();
      };
    },
    [url, stateMachine, play],
  );
  return (
    <span ref={ref} style={style} data-kz-vector="" {...named}>
      <canvas ref={canvas} style={{ display: "block", width: "100%", height: "100%" }} />
    </span>
  );
}

/** A Spline scene: Spline's own viewer in a frame, loaded when the visitor presses, as content from another company is (D91, D325). */
function SplineScene({ url, title, style }: { url: string; title: string; style: CSSProperties }) {
  const [shown, setShown] = useState(false);
  const m = t(usePageLanguage());
  const frame = splineFrameUrl(url);
  if (!frame) return null;
  return (
    <span style={style} data-kz-vector="spline">
      {shown ? (
        <iframe
          src={frame}
          title={title.trim() || m.embeddedContent}
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          allow="fullscreen"
          className="absolute inset-0 block size-full border-0"
        />
      ) : (
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-lg border border-border p-6 text-center">
          <span className="text-sm text-muted">{m.htmlFromElsewhere}</span>
          <button type="button" onClick={() => setShown(true)} className="button-primary rounded-button px-4 py-2 text-sm font-medium">
            {m.showContent}
          </button>
        </span>
      )}
    </span>
  );
}
