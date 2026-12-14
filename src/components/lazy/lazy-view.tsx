"use client";

import { lazy, Suspense, useEffect, useState, useSyncExternalStore, type ComponentType, type ReactNode } from "react";

/**
 * A client component loaded only where it is drawn (D211). Every client component a route's server code imports joins one group of
 * scripts that every page of the route loads, drawn or not; one made with `next/dynamic` is a script of its own. The server still
 * draws it into the page and asks the browser for its script with the page's own (`PreloadChunks`), so it is ready when the page
 * wakes up; while the page hydrates React keeps the server's HTML. `fallback` is what shows when it is first drawn in the browser
 * (after a client navigation): nothing, or the children it wraps. The `import()` must be written inside `dynamic()` in each
 * `lazy/*.tsx`, as Next finds the scripts to preload by it.
 */
export function lazyView<P extends object>(View: ComponentType<P>, fallback: (props: P) => ReactNode = () => null) {
  function LazyView(props: P) {
    return (
      <Suspense fallback={fallback(props)}>
        <View {...props} />
      </Suspense>
    );
  }
  return LazyView;
}

/** The fallback of a component that wraps the server's content: the content itself. */
export const showChildren = (props: { children?: ReactNode }) => props.children;

const subscribeNever = () => () => {};

/**
 * A client component drawn in the browser only, fetched by `load` where it is first drawn (as `next/dynamic` with `ssr: false`): the server
 * and the hydrating page draw `fallback`, and so does the browser while its chunk is on its way. For a part that is never drawn on the
 * server and that a warm-up fetches ahead of a press: the warm-up calls the same `load`, so the press finds the chunk it fetched. Turbopack
 * gives an `import()` written inside `dynamic()` a loader and chunks of its own, so a plain `import()` of the same module next to a
 * `dynamic()` fetches a copy no press uses (14 December 2026, `lazy/builder-dialogs.tsx`).
 */
export function drawnInBrowser<P extends object>(load: () => Promise<ComponentType<P>>, fallback: (props: P) => ReactNode = () => null) {
  const Loaded = lazy(() => load().then((View) => ({ default: View })));
  function InBrowser(props: P) {
    const inBrowser = useSyncExternalStore(
      subscribeNever,
      () => true,
      () => false,
    );
    if (!inBrowser) return fallback(props);
    return (
      <Suspense fallback={fallback(props)}>
        <Loaded {...props} />
      </Suspense>
    );
  }
  return InBrowser;
}

/** Draws nothing until the browser is idle (or two seconds have passed), on the server too, so the first render agrees. */
export function whenIdle<P extends object>(View: ComponentType<P>) {
  function Idle(props: P) {
    const [ready, setReady] = useState(false);
    useEffect(() => {
      const ready = () => setReady(true);
      if ("requestIdleCallback" in window) {
        const id = window.requestIdleCallback(ready, { timeout: 2000 });
        return () => window.cancelIdleCallback(id);
      }
      const id = setTimeout(ready, 1000);
      return () => clearTimeout(id);
    }, []);
    return ready ? <View {...props} /> : null;
  }
  return Idle;
}
