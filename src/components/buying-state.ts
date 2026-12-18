"use client";

import { useCallback, useSyncExternalStore } from "react";

import { buyingState, nextChange, type BuyingState } from "@/lib/buying-dates";

/** A timer rings within about 24 days at most: a change further off is planned again when this one rings. */
const LONGEST_TIMER_MS = 2_000_000_000;

/**
 * Where this browser's clock is among a showroom's dates (D1053), told again as each date passes, so what is said of them follows the clock
 * while the page stays open: the site's door, and the builder's canvas. None on the server and before the page wakes: a page is kept for
 * hours, and what it would say could be past.
 */
export function useBuyingState(dates: { from: string | null; until: string | null } | null): BuyingState | null {
  const on = dates !== null;
  const from = dates?.from ?? null;
  const until = dates?.until ?? null;
  const subscribe = useCallback(
    (tick: () => void) => {
      if (!on) return () => {};
      let timer = 0;
      const plan = () => {
        const next = nextChange({ from, until }, Date.now());
        if (next === null) return;
        timer = window.setTimeout(
          () => {
            tick();
            plan();
          },
          Math.min(next - Date.now() + 250, LONGEST_TIMER_MS),
        );
      };
      plan();
      return () => window.clearTimeout(timer);
    },
    [on, from, until],
  );
  return useSyncExternalStore(
    subscribe,
    () => (on ? buyingState({ from, until }, Date.now()) : null),
    () => null,
  );
}
