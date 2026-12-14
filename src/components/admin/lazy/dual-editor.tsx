"use client";

import dynamic from "next/dynamic";

import { lazyView } from "@/components/lazy/lazy-view";

/**
 * The two-page editor (D412), loaded only on a page that draws it (D211, `lazyView()`): the editor's routes import it on the server, so
 * without this every page in the builder carried it and its CSS panel in its first scripts, two pages or one. The server still draws it.
 * The `import()` stays inside `dynamic()`, as Next finds the script to preload by it.
 */
export const DualPageEditor = lazyView(dynamic(() => import("../dual-page-editor").then((m) => m.DualPageEditor)));
