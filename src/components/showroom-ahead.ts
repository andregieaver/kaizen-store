"use client";

import { useEffect, useEffectEvent, type RefObject } from "react";

import type { ShowroomLook } from "@/lib/showroom-choices";

/** What a browser says of the net it is on, where it says anything. */
type Net = { saveData?: boolean; effectiveType?: string };

/**
 * A photoreal room's files are fetched while its visitor is still at the door (D1080, `early.ts`): when the door comes near the screen, the page has loaded and has nothing left to do. Not for whoever saves
 * data or is on a slow net, and not on the builder's canvas. A room in the ordinary look fetches nothing before the press.
 */
export function useRoomAhead(root: RefObject<HTMLElement | null>, look: ShowroomLook | undefined, works: number, light: string | null, code: () => Promise<unknown>) {
  const asks = look?.photo === true && light !== null;
  // Once for each door, with what the page has: what its owner changes from inside the room is fetched by the room. What does not come here the press fetches.
  const fetches = useEffectEvent(() => Promise.all([code(), import("@/lib/showroom/early").then(({ early }) => early(look!, works, light!))]).catch(() => undefined));
  useEffect(() => {
    const box = root.current;
    const { saveData, effectiveType = "4g" } = (navigator as { connection?: Net }).connection ?? {};
    if (!asks || !box || saveData || effectiveType !== "4g" || typeof IntersectionObserver !== "function" || box.closest("[data-theme-canvas], [data-theme-preview]")) return;
    let gone = false;
    const start = () => {
      if (!gone) void fetches();
    };
    const idle = () => (typeof requestIdleCallback === "function" ? requestIdleCallback(start) : setTimeout(start, 300));
    const near = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        near.disconnect();
        if (document.readyState === "complete") idle();
        else window.addEventListener("load", idle, { once: true });
      },
      { rootMargin: "240px" },
    );
    near.observe(box);
    return () => {
      gone = true;
      near.disconnect();
      window.removeEventListener("load", idle);
    };
  }, [asks, root]);
}
