import { useSyncExternalStore } from "react";

/**
 * Whether this device asks for less motion, for the builder's canvas and its Motion tab (D128). In a module of its own so the canvas
 * (`motion-canvas.tsx`, in the builder's first scripts) reads it without bringing the Motion tab, which loads where it is drawn (D962).
 */
const QUERY = "(prefers-reduced-motion: reduce)";
function subscribe(callback: () => void) {
  if (typeof matchMedia !== "function") return () => {};
  const query = matchMedia(QUERY);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}
const snapshot = () => typeof matchMedia === "function" && matchMedia(QUERY).matches;

/** Whether this device asks for less motion; where it does, nothing is played in the builder either. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, snapshot, () => false);
}
