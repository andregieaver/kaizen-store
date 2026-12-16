import "server-only";

import { waitUntil } from "@vercel/functions";

import { add, flushCacheEvents } from "./cache-events";

let flushScheduled = false;

/**
 * One draw of a site's frame: a store's layout (`store`, its id; Kaizena Flow's site is its own store), the platform's own routes
 * (`platform`) or the docs (`docs`), counted as `draw` by `render` in `commerce.cache_events_daily` (bloat review step 1.25, again since
 * step 2.15, D1024). Written with Vercel's `waitUntil`, never Next's `after()`: one in the store layout kept a miss's 404 from being drawn
 * again in the background (17 November 2026, `e2e/redirects.spec.ts`), and draws went uncounted from then. Cache components may draw a
 * frame more than once in one prerender, so the figure compares days; it is not every render. Not while Next builds. Never throws. A file of
 * its own so that only the three frames load it, not every page that refreshes a tag.
 */
export function countDraw(family: "store" | "platform" | "docs", subject: string): void {
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  try {
    add("draw", family, subject, "render", 0);
    if (!flushScheduled) {
      flushScheduled = true;
      waitUntil(
        Promise.resolve().then(() => {
          flushScheduled = false;
          return flushCacheEvents();
        }),
      );
    }
  } catch {
    // A count never stops a draw.
  }
}
