"use client";

import dynamic from "next/dynamic";

/**
 * Who edits what on the canvas (D989), loaded only once someone else is editing the page live, in the browser only (`ssr: false`): it
 * measures the drawn canvas. The `import()` stays inside `dynamic()`, as Next finds the script by it.
 */
export const LiveLayer = dynamic(() => import("../builder-live").then((m) => m.LiveLayer), { ssr: false, loading: () => null });
