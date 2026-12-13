"use client";

import { useEffect } from "react";

/**
 * What only the runtime can do: waypoints, split text (words lit as read too), drawn icons, pointer effects, and a cursor of the
 * site's or a part's own (D968). Written without quotes or spaces: this file is in every store page's first scripts.
 */
export const WAITING =
  "[data-fx-trigger=view]:not([data-fx-in]),[data-fx-text],[data-fx-scroll=read],[data-fx-scroll=draw] svg,[data-fx-hover=tilt],[data-fx-hover=magnetic],[data-fx-hover=spotlight],[data-fx-hover=follow],[data-fx-cursor],[data-kz-cursor]";

/**
 * Whether anything on the page needs the runtime in this browser (scroll effects only when CSS lacks scroll timelines), or a part
 * does something when clicked (D966: the runtime starts the click script).
 */
function needed(): boolean {
  return Boolean(document.querySelector(WAITING + ",[data-kz-do]") || (!CSS.supports("animation-timeline:view()") && document.querySelector("[data-fx-scroll]")));
}

/**
 * Starts the motion runtime (`src/lib/motion-runtime.ts`) once the page is up, and stops it when the page goes. Drawn only
 * by pages that use motion that needs it (`pageUsesMotion()`) or a click (D966), and by a site whose theme has a cursor of its
 * own (D968), so no other page loads it; the code itself is fetched only when something on the page needs it in this browser.
 */
export function MotionRuntime(): null {
  useEffect(() => {
    let stop: (() => void) | undefined;
    let gone = false;
    const begin = () => {
      if (gone || !needed()) return;
      void import("@/lib/motion-runtime")
        .then((m) => {
          if (!gone) stop = m.initPage(document);
        })
        .catch(() => undefined);
    };
    // After hydration, when the browser is idle (the page's first row does not wait for this: it is CSS).
    const idle = typeof window.requestIdleCallback === "function";
    const handle = idle ? window.requestIdleCallback(begin, { timeout: 500 }) : window.setTimeout(begin, 1);
    return () => {
      gone = true;
      if (idle) window.cancelIdleCallback(handle);
      else window.clearTimeout(handle);
      stop?.();
    };
  }, []);
  return null;
}

