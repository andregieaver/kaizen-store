"use client";

import dynamic from "next/dynamic";

/**
 * The builder sidebar's Theme and Layers tabs (D978), each fetched when its tab is first opened (`Sidebar` in `page-builder.tsx`), in
 * the browser only: the builder's first scripts carry only the tabs. The `import()` stays inside `dynamic()`, as Next finds the script by it.
 */
export const ThemePanel = dynamic(() => import("../builder-theme-panel").then((m) => m.ThemePanel), { ssr: false, loading: () => null });
export const LayersPanel = dynamic(() => import("../builder-layers").then((m) => m.LayersPanel), { ssr: false, loading: () => null });
/** The bar of editing together (D987), fetched when there is someone else on the page or a newer version to name (`page-editor.tsx`). */
export const CoEditBar = dynamic(() => import("../page-presence-bar").then((m) => m.CoEditBar), { ssr: false, loading: () => null });
/**
 * The CSS panel (D100), fetched the first time it is opened (`page-editor.tsx`, `dual-page-editor.tsx`) and kept drawn after, so what was
 * written in it and not saved stays.
 */
export const CssPanel = dynamic(() => import("../css-panel").then((m) => m.CssPanel), { ssr: false, loading: () => null });
