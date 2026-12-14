"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

import { fillWords } from "@/lib/admin-fill";
import type { PartMotion } from "@/lib/motion";
import { playShare, scrollForShare, scrubMarks, shareAt, type Pass, type ScrubMark } from "@/lib/scroll-scrub";

import { useAdminText } from "./admin-text";
import { useReducedMotion } from "./reduced-motion";

/** How long Play through takes, there and back. */
const PLAY_MS = 4000;

/** The nearest box that scrolls around an element on the canvas, or the page itself. */
function scrollerOf(element: HTMLElement): HTMLElement | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight + 1) return node;
  }
  return null;
}

/**
 * The part on the canvas and its pass, while the canvas plays motion (its box carries the scroll effect only then, `canvasFx()`). It is
 * measured by the part's outer element, which the effect never moves: the effect is on its box inside.
 */
function canvasPass(partId: string | undefined): { scroller: HTMLElement; pass: Pass } | null {
  if (!partId) return null;
  const item = document.querySelector<HTMLElement>(`[data-builder-item][data-builder-id="${CSS.escape(partId)}"]`);
  if (!item?.querySelector("[data-builder-box]")?.hasAttribute("data-fx-scroll")) return null;
  const rect = item.getBoundingClientRect();
  const scroller = scrollerOf(item);
  if (!scroller) {
    const page = document.documentElement;
    return { scroller: page, pass: { top: rect.top + window.scrollY, height: rect.height, screen: window.innerHeight, max: page.scrollHeight - window.innerHeight } };
  }
  const frame = scroller.getBoundingClientRect();
  return {
    scroller,
    pass: {
      top: rect.top - frame.top - scroller.clientTop + scroller.scrollTop,
      height: rect.height,
      screen: scroller.clientHeight,
      max: scroller.scrollHeight - scroller.clientHeight,
    },
  };
}

/** The sample's pass across the Motion tab's little scroll box, measured by the sample's holder, which the effect never moves. */
function samplePass(box: HTMLElement | null, sample: HTMLElement | null): Pass | null {
  if (!box || !sample) return null;
  const top = sample.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientTop + box.scrollTop;
  return { top, height: sample.offsetHeight, screen: box.clientHeight, max: box.scrollHeight - box.clientHeight };
}

/**
 * The scroll scrubber (D985): under the Motion tab's scroll sample, a slider from where the part comes into view to where it has
 * gone, which scrolls the sample there, and, while the canvas plays motion, the canvas too, so the part on the page is seen at the
 * same moment. A scroll path's waypoints are marked on it; Play through runs it there and back. It moves nothing itself: what is seen
 * is the effect as the page plays it.
 */
export function ScrollScrubber({
  box,
  sample,
  motion,
  partId,
}: {
  box: RefObject<HTMLDivElement | null>;
  sample: RefObject<HTMLDivElement | null>;
  motion: PartMotion | undefined;
  partId?: string;
}) {
  const w = useAdminText("blocksPanel").scrub;
  const names = useAdminText("blocksPanel").scrollPath.waypoints;
  const reduced = useReducedMotion();
  const [share, setShare] = useState(0);
  const [marks, setMarks] = useState<ScrubMark[]>([]);
  const [playing, setPlaying] = useState(false);
  const [onPage, setOnPage] = useState(false);
  const frame = useRef(0);

  // The slider follows the box scrolled by hand, and the marks follow the sample's size.
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const read = () => {
      const pass = samplePass(element, sample.current);
      if (!pass) return;
      setShare(shareAt(element.scrollTop, pass));
      setMarks(scrubMarks(motion, pass.height, pass.screen));
      setOnPage(Boolean(canvasPass(partId)));
    };
    const first = requestAnimationFrame(read);
    element.addEventListener("scroll", read, { passive: true });
    return () => {
      cancelAnimationFrame(first);
      element.removeEventListener("scroll", read);
    };
  }, [box, sample, motion, partId]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const scrubTo = (next: number) => {
    setShare(next);
    const element = box.current;
    const pass = samplePass(element, sample.current);
    if (element && pass) element.scrollTo({ top: scrollForShare(next, pass), behavior: "instant" });
    const page = canvasPass(partId);
    setOnPage(Boolean(page));
    if (page) page.scroller.scrollTo({ top: scrollForShare(next, page.pass), behavior: "instant" });
  };
  const stop = () => {
    cancelAnimationFrame(frame.current);
    setPlaying(false);
  };
  const play = () => {
    if (playing) return stop();
    setPlaying(true);
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = now - start;
      scrubTo(playShare(elapsed, PLAY_MS));
      if (elapsed < PLAY_MS) frame.current = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    frame.current = requestAnimationFrame(tick);
  };

  const percent = Math.round(share * 100);
  return (
    <div className="flex flex-col gap-2" data-scroll-scrubber="">
      <div>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={percent}
          aria-label={w.label}
          aria-valuetext={fillWords(w.at, { n: percent })}
          onChange={(event) => {
            stop();
            scrubTo(Number(event.target.value) / 100);
          }}
          className="block w-full"
          style={{ accentColor: "var(--color-brand)" }}
        />
        {/* A path's waypoints, where the thumb's middle is at them (the thumb is about 16 pixels wide). */}
        <div aria-hidden className="relative h-2">
          {marks.map((mark) => (
            <span
              key={mark.key}
              data-scrub-mark={mark.key}
              title={`${w.marks[mark.key]}: ${names[mark.waypoint]}`}
              className="absolute top-0 h-2 w-0.5 rounded bg-brand"
              style={{ left: `calc(8px + ${mark.share} * (100% - 16px))` }}
            />
          ))}
        </div>
      </div>
      <div className="flex flex-col items-start gap-1.5">
        <button
          type="button"
          onClick={play}
          disabled={reduced}
          aria-pressed={playing}
          className="min-h-9 shrink-0 rounded-pill border border-edge bg-card px-3 text-sm disabled:opacity-40"
        >
          {playing ? w.stop : w.play}
        </button>
        <p className="text-xs text-muted">{onPage ? w.pageOn : w.page}</p>
      </div>
    </div>
  );
}
