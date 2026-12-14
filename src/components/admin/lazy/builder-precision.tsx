"use client";

import dynamic from "next/dynamic";

/**
 * The builder's precision tools (D977), loaded at the first sign they are wanted (`page-builder.tsx`: the pointer or the focus on the
 * canvas, Measure, or the Checks tab), in the browser only (`ssr: false`): they measure the drawn canvas, which the server has not drawn.
 * They draw over the canvas, at the window's foot and in the Checks tab, never beside the canvas, so it does not move when they come (a
 * drag begun meanwhile would miss). Measure's switch (`builder-measure-toggle.tsx`) and its Shift + R are in the builder's first scripts.
 * The `import()` stays inside `dynamic()`, as Next finds the script by it.
 */
export const PrecisionLayer = dynamic(() => import("../builder-precision").then((m) => m.PrecisionLayer), { ssr: false, loading: () => null });
