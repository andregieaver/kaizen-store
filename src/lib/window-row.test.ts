import { describe, expect, it } from "vitest";

import { pageInput, type PageRow } from "./page-content";
import { patchRow } from "./page-rows";
import { canvasWindowBox, inView } from "./canvas-window";
import { fixedPatch, hasHeight, windowRow } from "./window-row";

/** Window rows for Homer (D951): the Rows tab's Window, what ticking Fixed background does, and the canvas's window. */

const picture = { type: "image", image: { url: "https://x.test/a.jpg", width: 100, height: 100 }, overlay: null } as const;
const gradient = { type: "gradient", style: "shift", colors: ["#6366f1", "#ec4899"] } as const;
const rowOf = (extra: Partial<PageRow> = {}): PageRow => ({ id: "r", type: "row", layout: "1", columns: [{ id: "c", blocks: [] }], ...extra });
const base = { title: "T", slug: "t", thumbnail: null, seo: { title: "", description: "" }, searchEngines: true, aiAssistants: true, categories: [], tags: [] };

describe("the Rows tab's Window", () => {
  it("is one empty column, the screen's width, filling the screen, its background fixed and waiting for a picture", () => {
    let n = 0;
    const row = windowRow(() => `id${++n}`);
    expect(row).toEqual({ id: "id1", type: "row", layout: "1", columns: [{ id: "id2", blocks: [] }], width: "full", fullHeight: true, backgroundFixed: true });
  });

  it("is a page a store can save, with or without its picture, and steady on phones", () => {
    const save = (row: PageRow) => pageInput.safeParse({ ...base, rows: [row] }).success;
    const row = windowRow(() => crypto.randomUUID());
    expect(save(row)).toBe(true);
    expect(save({ ...row, background: picture, backgroundSteady: true })).toBe(true);
    expect(pageInput.safeParse({ ...base, rows: [{ ...row, backgroundSteady: "yes" }] }).success).toBe(false);
  });
});

describe("ticking Fixed background", () => {
  it("makes a row with a picture or video and no height of its own fill the screen", () => {
    expect(fixedPatch(rowOf({ background: picture }), true)).toEqual({ backgroundFixed: true, fullHeight: true });
    const video = { type: "video", video: { url: "https://x.test/v.mp4" }, overlay: null } as never;
    expect(fixedPatch(rowOf({ background: video }), true)).toEqual({ backgroundFixed: true, fullHeight: true });
  });

  it("keeps a height the owner gave, at any screen size", () => {
    expect(fixedPatch(rowOf({ background: picture, height: 60 }), true)).toEqual({ backgroundFixed: true });
    expect(fixedPatch(rowOf({ background: picture, at: { sm: { height: 80 } } }), true)).toEqual({ backgroundFixed: true });
    expect(fixedPatch(rowOf({ background: picture, fullHeight: true }), true)).toEqual({ backgroundFixed: true });
  });

  it("leaves a gradient's row as it is: a fixed gradient joins rows rather than opening a window", () => {
    expect(fixedPatch(rowOf({ background: gradient as never }), true)).toEqual({ backgroundFixed: true });
  });

  it("unticked, keeps the row's height and drops what only a fixed background reads", () => {
    const rows = patchRow([rowOf({ background: picture, fullHeight: true, backgroundFixed: true, backgroundSteady: true })], "r", fixedPatch(rowOf(), false));
    expect(rows[0]).toMatchObject({ fullHeight: true });
    expect(rows[0]).not.toHaveProperty("backgroundFixed");
    expect(rows[0]).not.toHaveProperty("backgroundSteady");
  });

  it("knows a height in any of its forms, and none in a size that clears it", () => {
    expect(hasHeight(rowOf())).toBe(false);
    expect(hasHeight(rowOf({ at: { md: { height: null } } as never }))).toBe(false);
    expect(hasHeight(rowOf({ fullHeight: true }))).toBe(true);
    expect(hasHeight(rowOf({ height: 40 }))).toBe(true);
    expect(hasHeight(rowOf({ at: { lg: { height: 40 } } }))).toBe(true);
  });
});

describe("the canvas's window onto a fixed background", () => {
  it("lies over what of the page is in view, across the page, in the frame's own pixels", () => {
    // The row's frame starts 300 px down the window and 40 px in; the canvas shows 100 to 700 down; the page is 20 to 1020 across.
    expect(canvasWindowBox({ top: 300, left: 40 }, { start: 100, size: 600 }, { start: 20, size: 1000 }, 1)).toEqual({ top: -200, left: -20, width: 1000, height: 600 });
    // As the canvas scrolls the row up past the top of what is in view, the picture stays where it is on the screen.
    expect(canvasWindowBox({ top: -150, left: 40 }, { start: 100, size: 600 }, { start: 20, size: 1000 }, 1).top).toBe(250);
  });

  it("is measured in the frame's own pixels when a screen size is drawn zoomed", () => {
    expect(canvasWindowBox({ top: 300, left: 40 }, { start: 100, size: 600 }, { start: 20, size: 1000 }, 0.5)).toEqual({ top: -400, left: -40, width: 2000, height: 1200 });
    // A scale the browser could not measure counts as none.
    expect(canvasWindowBox({ top: 0, left: 0 }, { start: 0, size: 10 }, { start: 0, size: 10 }, 0).height).toBe(10);
    expect(canvasWindowBox({ top: 0, left: 0 }, { start: 0, size: 10 }, { start: 0, size: 10 }, Number.NaN).height).toBe(10);
  });

  it("takes what of the canvas's scroller is in the browser's window, or the window itself", () => {
    expect(inView({ top: 120, bottom: 900 }, 800)).toEqual({ start: 120, size: 680 });
    expect(inView({ top: -50, bottom: 500 }, 800)).toEqual({ start: 0, size: 500 });
    expect(inView(null, 800)).toEqual({ start: 0, size: 800 });
    expect(inView({ top: 900, bottom: 1200 }, 800)).toEqual({ start: 900, size: 0 });
  });
});
