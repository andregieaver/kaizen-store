"use client";

import { useLayoutEffect, useState } from "react";

type Calls = Record<string, (...args: never[]) => void>;

/** Functions that stay the same, each doing what the function last given under its name does. */
function steadyCalls<T extends Calls>(first: T) {
  let latest: Calls = first;
  return {
    calls: Object.fromEntries(Object.keys(first).map((name) => [name, (...args: never[]) => latest[name](...args)])) as T,
    use: (next: T) => {
      latest = next;
    },
  };
}

/**
 * The same functions for as long as the component lives, each doing what the newest render's does: what a part behind `memo` is handed,
 * so a new render of its parent is no reason to draw it again. For presses and other events only, never called while drawing.
 */
export function useSteadyCalls<T extends Calls>(calls: T): T {
  const [steady] = useState(() => steadyCalls(calls));
  useLayoutEffect(() => steady.use(calls));
  return steady.calls;
}
