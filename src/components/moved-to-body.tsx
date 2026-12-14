"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * Moves the element its child draws to the end of the body once the page has hydrated, above every row (D627: the product's bar on a
 * phone, drawn in the product's own part, where a row's own layer kept it under the tiles of You may also like), and back into its
 * place while the page is hidden (Next keeps pages visited in the document, hidden, taking their layout effects away) and before it
 * goes, so React finds it where it left it. The place is a box of no size (`display: contents`) that only holds it.
 *
 * The element moves; the part is not drawn again (D996). Drawn again in a portal, its new elements had new state, so a tap the page
 * kept from before hydration had nothing left to open (`EarlyPresses`) and the focus went with the old ones. React keeps its hold on a
 * moved element.
 *
 * Never while a press is under way: React takes a part over inside a tap's `pointerdown`, and an element moved before the press ends
 * loses its click, which the browser gives to what holds both where the press began and where it ended (the body). Moved at once, the
 * bar lost 4 taps in 40 of `navigation.spec.ts`; the move waits for the press to end (`e2e/early-press.spec.ts` holds one). Safari on a
 * phone marks a held touch `:active` only on a page that listens for touches, and nothing does before React comes, so there a finger
 * put down before the scripts came and still down as the page takes the bar over is not seen; the press React takes it over inside is.
 */
export function MovedToBody({ children }: { children: ReactNode }) {
  const placeRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const place = placeRef.current;
    const moved = place?.firstElementChild;
    if (!place || !(moved instanceof HTMLElement)) return;
    const move = (to: HTMLElement) => {
      if (moved.parentNode === to) return;
      const focus = document.activeElement;
      to.append(moved);
      if (focus instanceof HTMLElement && focus !== document.activeElement && moved.contains(focus)) focus.focus({ preventScroll: true });
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ends = ["click", "pointercancel", "pointerup"];
    const stop = () => {
      for (const type of ends) removeEventListener(type, ended, true);
      clearTimeout(timer);
    };
    const go = () => {
      stop();
      move(document.body);
    };
    // After the click (a tap's comes just after its `pointerup`, or none if it was dragged away), once every listener has heard it;
    // heard as it starts, so a part that stops it does not keep the element where it is.
    function ended(event: Event) {
      clearTimeout(timer);
      timer = setTimeout(go, event.type === "pointerup" ? 300 : 0);
    }
    if (pressing(moved)) for (const type of ends) addEventListener(type, ended, true);
    else go();
    return () => {
      stop();
      move(place);
    };
  }, []);
  return (
    <div ref={placeRef} className="contents">
      {children}
    </div>
  );
}

/** Whether a press is under way: the one React took the page over for (it hydrates inside the press's first event), or one held on it. */
function pressing(element: HTMLElement): boolean {
  const first = window.event?.type;
  return first === "pointerdown" || first === "mousedown" || first === "touchstart" || element.matches(":active");
}
