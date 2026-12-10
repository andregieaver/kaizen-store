import type { PageRow } from "./page-content";
import { newRow, type NewId, type RowPatch } from "./page-rows";

/**
 * Window rows for Homer (D951, building on D184's fixed background): a row whose picture stays still on the screen while the page
 * scrolls over it, made in one step. The Rows tab's *Window* tile adds `windowRow()`, ticking *Fixed background* makes a row with a
 * picture or video fill the screen unless it has a height of its own (`fixedPatch()`), and the builder's canvas draws the window with
 * its motion preview on by placing the picture over what of the page is in view (`canvasWindowBox()` in `canvas-window.ts`).
 */

/**
 * The Rows tab's *Window*: one column, the screen's width, filling the screen (`fullHeight`, the Layout tab's *Fills the screen*, as
 * advertising pages show it), its background fixed and waiting for a picture.
 */
export function windowRow(id: NewId): PageRow {
  return { ...newRow("1", id), width: "full", fullHeight: true, backgroundFixed: true };
}

/** Whether a row has a height of its own: it fills the screen, or has a share of it at any screen size (D184). */
export const hasHeight = (row: Pick<PageRow, "height" | "at" | "fullHeight">): boolean =>
  Boolean(row.fullHeight) || Boolean(row.height) || Object.values(row.at ?? {}).some((size) => Boolean(size?.height));

/**
 * What ticking *Fixed background* changes. Ticked, a picture or video on a row with no height of its own becomes a window that fills the
 * screen (without one the window is only as tall as the words in it); a gradient keeps the row as it is, since a fixed gradient joins
 * rows rather than opening a window. Unticked, the row keeps its height and loses what only a fixed background reads.
 */
export function fixedPatch(row: Pick<PageRow, "background" | "height" | "at" | "fullHeight">, fixed: boolean): RowPatch {
  if (!fixed) return { backgroundFixed: undefined, backgroundSteady: undefined };
  const media = row.background?.type === "image" || row.background?.type === "video";
  return { backgroundFixed: true, ...(media && !hasHeight(row) ? { fullHeight: true } : {}) };
}
