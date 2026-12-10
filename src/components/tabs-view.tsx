"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";

import type { TabsAlign, TabsLook } from "@/lib/page-content";

// Written out whole so Tailwind finds every class.
const LISTS: Record<TabsLook, string> = {
  underline: "",
  pills: "gap-2",
  boxed: "gap-1",
};
/**
 * The line under the tabs, drawn inside the list's own box (an inset shadow the tabs' lower edges cover), not as a border the tabs reach
 * over: a list that scrolls sideways when the tabs are wider than the page then has nothing below its box, and shows no scrollbar.
 */
const LINE: Partial<Record<TabsLook, CSSProperties>> = {
  underline: { boxShadow: "inset 0 -1px 0 var(--color-border)" },
  boxed: { boxShadow: "inset 0 -1px 0 var(--color-border)" },
};
const TABS: Record<TabsLook, string> = {
  underline: "border-b-2 border-transparent px-4 aria-selected:border-current aria-selected:font-semibold",
  pills: "rounded-button px-4 aria-selected:bg-foreground aria-selected:text-background",
  boxed: "rounded-t-md border border-transparent px-4 aria-selected:border-border aria-selected:border-b-background aria-selected:bg-background aria-selected:font-semibold",
};
const ALIGN: Record<TabsAlign, string> = { start: "justify-start", center: "justify-center", stretch: "[&>*]:flex-1" };
/**
 * The line of tabs that move on by themselves, drawn beside the tabs that have one: a `<style>` React hoists into the head and keeps
 * once a page (as `FormLookStyle`), so the stylesheet every page loads does not carry it (its budget, `e2e/performance.spec.ts`). The
 * line fills as its time runs, over the chosen tab's own line or along the foot of its pill, over a faint track where the look has a
 * line of its own; the animation is the clock, paused by the view.
 */
const CYCLE_CSS =
  "@keyframes kz-tab-cycle{from{transform:scaleX(0)}}" +
  "[data-tab-cycle]{position:absolute;height:.125rem;transform-origin:left;background-color:currentColor;pointer-events:none;animation:kz-tab-cycle var(--kz-cycle,6s) linear forwards}" +
  "[data-tab-cycle=underline]{bottom:-.125rem;left:0;right:0}" +
  "[data-tab-cycle=pills]{bottom:.25rem;left:1rem;right:1rem;border-radius:9999px}" +
  "[data-tab-cycle=boxed]{bottom:-1px;left:0;right:0}" +
  "[data-tabs-cycle] [role=tab][aria-selected=true]{border-bottom-color:currentColor;border-bottom-color:color-mix(in srgb,currentColor 25%,transparent)}" +
  "@media (prefers-reduced-motion:reduce){[data-tab-cycle]{display:none}}";

const MOTION_WELCOME = "(prefers-reduced-motion: no-preference)";
const watchMotion = (changed: () => void) => {
  const query = window.matchMedia(MOTION_WELCOME);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
};

/**
 * Tabs (D91) as the ARIA pattern has them: the tab list's buttons choose
 * the panel shown, arrow keys move between tabs (Home and End to the
 * ends) and choose as they go. Every panel is in the page, the others
 * hidden, so search engines and the browser read them all.
 *
 * With `cycle` (seconds) they move on by themselves: the chosen tab has a
 * line that fills as its time runs (`CYCLE_CSS`), and
 * when it is full the next tab is chosen. The line's animation is the
 * clock, so pausing is pausing it: while the tabs are off screen, pointed
 * at or holding the focus. A visitor choosing a tab stops it for good, and
 * it never starts for visitors who prefer less motion (WCAG 2.2.2).
 */
export function TabsView({
  titles,
  look,
  align,
  cycle,
  panels,
}: {
  titles: ReactNode[];
  look: TabsLook;
  align: TabsAlign;
  /** Seconds on each tab when they move on by themselves. */
  cycle?: number;
  /** Each tab's panel, drawn by the server. */
  panels: ReactNode[];
}) {
  const [chosen, setChosen] = useState(0);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  // Off on the server and until the browser says motion is welcome, so the server's drawing and the first render agree; off
  // again at once if the visitor asks for less motion while the page is open.
  const welcome = useSyncExternalStore(watchMotion, () => window.matchMedia(MOTION_WELCOME).matches, () => false);
  const [stopped, setStopped] = useState(false);
  const [seen, setSeen] = useState(false);
  const [held, setHeld] = useState(false);
  const [focused, setFocused] = useState(false);
  const plays = cycle !== undefined && welcome && !stopped && titles.length > 1;

  useEffect(() => {
    if (cycle === undefined || titles.length < 2) return;
    const element = root.current;
    if (!element || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver((entries) => setSeen(entries.some((entry) => entry.isIntersecting)), { threshold: 0.3 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [cycle, titles.length]);

  /** The visitor chose: the tabs stay where they put them. */
  const pick = (index: number) => {
    setStopped(true);
    setChosen(index);
  };
  const choose = (index: number) => {
    const next = (index + titles.length) % titles.length;
    pick(next);
    tabs.current[next]?.focus();
  };
  const paused = !seen || held || focused;
  // Tabs that move on by themselves keep every panel in one cell, the others unseen (visibility hides them from the tab order and
  // from screen readers as `hidden` does): the block is as tall as its tallest panel, so the page under it never jumps as they move.
  const stacked = cycle !== undefined;
  const drawn = panels.map((panel, index) => (
    <div
      key={index}
      id={`${id}-panel-${index}`}
      role="tabpanel"
      aria-labelledby={`${id}-tab-${index}`}
      hidden={stacked ? undefined : chosen !== index}
      tabIndex={0}
      className={`focus-visible:outline-2 focus-visible:outline-offset-4${stacked ? ` col-start-1 row-start-1${chosen === index ? "" : " invisible"}` : ""}`}
    >
      {panel}
    </div>
  ));
  return (
    <div
      ref={root}
      className="flex flex-col gap-4"
      data-tabs-cycle={plays ? "" : undefined}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
      }}
    >
      {stacked && (
        <style href="kz-tab-cycle" precedence="medium">
          {CYCLE_CSS}
        </style>
      )}
      {/* Tabs wider than the page scroll sideways, by touch or keys, with no scrollbar drawn. */}
      <div role="tablist" className={`flex overflow-x-auto [scrollbar-width:none] ${LISTS[look]} ${ALIGN[align]}`} style={LINE[look]}>
        {titles.map((title, index) => (
          <button
            key={index}
            ref={(element) => {
              tabs.current[index] = element;
            }}
            id={`${id}-tab-${index}`}
            type="button"
            role="tab"
            aria-selected={chosen === index}
            aria-controls={`${id}-panel-${index}`}
            tabIndex={chosen === index ? 0 : -1}
            onClick={() => pick(index)}
            onKeyDown={(event) => {
              const to = { ArrowRight: chosen + 1, ArrowLeft: chosen - 1, Home: 0, End: titles.length - 1 }[event.key];
              if (to === undefined) return;
              event.preventDefault();
              choose(to);
            }}
            className={`relative min-h-11 shrink-0 whitespace-nowrap text-sm transition focus-visible:outline-2 focus-visible:outline-offset-2 kzb-md-text-base ${TABS[look]}`}
          >
            {title}
            {plays && chosen === index && (
              <span
                // Keyed by the tab, so each tab's line starts empty.
                key={`cycle-${index}`}
                aria-hidden
                data-tab-cycle={look}
                style={{ "--kz-cycle": `${cycle}s`, animationPlayState: paused ? "paused" : "running" } as CSSProperties}
                onAnimationEnd={() => setChosen((chosen + 1) % titles.length)}
              />
            )}
          </button>
        ))}
      </div>
      {stacked ? <div className="grid">{drawn}</div> : drawn}
    </div>
  );
}
