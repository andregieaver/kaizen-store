"use client";

import { useEffect } from "react";

/** The parts of the admin that say on `<html data-ready>` when they answer presses. */
export type ReadyPart = "account-menu" | "switcher" | "builder" | "delete";

/** The parts named on the element now, without empty words. */
export function readyParts(value: string | undefined): string[] {
  return (value ?? "").split(" ").filter(Boolean);
}

/** The attribute's value with the part added or taken away, each part once, in the order they came. */
export function withReadyPart(value: string | undefined, part: ReadyPart, ready: boolean): string {
  const parts = readyParts(value).filter((name) => name !== part);
  return (ready ? [...parts, part] : parts).join(" ");
}

/**
 * Says on `<html data-ready="…">` that a part answers presses (incident 5d86f488, 17 December 2026). The page is drawn on the server and
 * shown before React takes each part over; a press before then opens nothing. An effect runs only once React has taken over the part that
 * holds it and its handlers are on the page, so the name is there exactly when a press would be heard, and gone when the part goes. The
 * signed-in browser tests wait for it (`e2e/awake.ts`) and press once, rather than pressing until something opens. It costs a person
 * nothing: one attribute, written once per part.
 */
export function useReadyMark(part: ReadyPart): void {
  useEffect(() => {
    const html = document.documentElement;
    html.dataset.ready = withReadyPart(html.dataset.ready, part, true);
    return () => {
      html.dataset.ready = withReadyPart(html.dataset.ready, part, false);
    };
  }, [part]);
}
