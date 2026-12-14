"use client";

import { useEffect, useState, type RefObject } from "react";

/**
 * The page drawn in the builder's canvas (`[data-builder-page]`), for what draws over it (the precision tools, D977; who edits what,
 * D989). The canvas is drawn again when its screen size or the motion preview changes: its page is found again each time.
 */
export function useBuilderPage(canvas: RefObject<HTMLDivElement | null>): HTMLElement | null {
  const [container, setContainer] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const root = canvas.current;
    if (!root) return;
    const find = () => setContainer(root.querySelector<HTMLElement>("[data-builder-page]"));
    const observer = new MutationObserver(find);
    observer.observe(root, { childList: true, subtree: true });
    const frame = window.requestAnimationFrame(find);
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(frame);
    };
  }, [canvas]);
  return container;
}
