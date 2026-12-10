import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { PartBackground, rowGrid } from "@/components/page-parts";

import { DEFAULT_BREAKPOINTS } from "./breakpoints";
import { pageInput, type PageRow } from "./page-content";
import { partCss, rowStyle } from "./part-css";
import { WIDTHS, partStyleAt } from "./part-css.testing";

/** A row as a window onto a fixed background, and a footer revealed on scroll (D184). */

const rowOf = (extra: Partial<PageRow> = {}): PageRow => ({ id: "r", type: "row", layout: "1", columns: [{ id: "c", blocks: [] }], ...extra });
const base = { title: "T", slug: "t", thumbnail: null, seo: { title: "", description: "" }, searchEngines: true, aiAssistants: true, categories: [], tags: [] };

describe("a row's height in per cent of the screen's", () => {
  it("is a least height in vh, by screen size, and nothing where it sets none", () => {
    const row = rowOf({ height: 60, at: { sm: { height: 80 }, md: { height: null } } });
    const css = partCss([row], "site", DEFAULT_BREAKPOINTS);
    const classes = rowStyle(row).className.split(" ");
    expect(partStyleAt(css, classes, WIDTHS.xl)["min-height"]).toBe("60vh");
    expect(partStyleAt(css, classes, WIDTHS.sm)["min-height"]).toBe("80vh");
    expect(partStyleAt(css, classes, WIDTHS.md)["min-height"]).toBeUndefined();
    const plain = rowOf();
    expect(partStyleAt(partCss([plain], "site", DEFAULT_BREAKPOINTS), rowStyle(plain).className.split(" "), WIDTHS.xl)["min-height"]).toBeUndefined();
  });

  it("lets its columns fill it when they sit in the middle or at the bottom, so the alignment has room", () => {
    const grows = (extra: Partial<PageRow>) => rowGrid(rowOf(extra)).className.split(" ").includes("flex-1");
    expect(grows({ height: 60, align: "middle" })).toBe(true);
    expect(grows({ height: 60, align: "bottom" })).toBe(true);
    expect(grows({ height: 60, align: "top" })).toBe(false);
    expect(grows({ height: 60 })).toBe(false);
    expect(grows({ fullHeight: true })).toBe(true);
  });

  it("is checked when a page is saved, with the fixed background", () => {
    const page = (extra: object) => pageInput.safeParse({ ...base, rows: [{ id: "r", type: "row", layout: "1", columns: [{ id: "c", blocks: [] }], ...extra }] });
    expect(page({ height: 50, backgroundFixed: true }).success).toBe(true);
    expect(page({ height: 2 }).success).toBe(false);
    expect(page({ height: 500 }).success).toBe(false);
    expect(page({ height: 50.5 }).success).toBe(false);
  });
});

describe("a fixed background", () => {
  const gradient = { type: "gradient", style: "shift", colors: ["#6366f1", "#ec4899"] } as const;
  const picture = { type: "image", image: { url: "https://x.test/a.jpg", width: 100, height: 100 }, overlay: null } as const;
  const html = (background: object, fixed: boolean, motion?: object) =>
    renderToString(createElement(PartBackground, { background: background as never, fixed, motion: motion as never }));

  it("keeps its picture on the screen, clipped to the row's window, and drops effects that would hold it in the row", () => {
    const fixed = html(picture, true, { effect: "parallax" });
    expect(fixed).toContain("fixed");
    expect(fixed).toContain("clip-path:inset(0)");
    expect(fixed).not.toContain("data-fx-layer");
    expect(html(picture, false)).not.toContain("clip-path");
  });

  it("shows the top, middle or bottom of a fixed picture", () => {
    expect(renderToString(createElement(PartBackground, { background: picture as never, fixed: true, align: "top" }))).toContain("object-top");
    expect(renderToString(createElement(PartBackground, { background: picture as never, fixed: true, align: "bottom" }))).toContain("object-bottom");
    const middle = renderToString(createElement(PartBackground, { background: picture as never, fixed: true, align: "middle" }));
    expect(middle).not.toContain("object-top");
    expect(middle).not.toContain("object-bottom");
  });

  it("is as tall as the screen at its tallest, from its top, when steady on phones (D951), and only when fixed", () => {
    const steady = renderToString(createElement(PartBackground, { background: picture as never, fixed: true, steady: true }));
    expect(steady).toContain("supports-[height:100lvh]:h-lvh");
    expect(steady).toContain("top-0");
    expect(steady).not.toContain("size-full");
    expect(html(picture, true)).toContain("size-full");
    expect(html(picture, true)).not.toContain("lvh");
    expect(renderToString(createElement(PartBackground, { background: picture as never, steady: true }))).not.toContain("lvh");
    // A blurred one reaches past the screen at its tallest by twice its blur.
    const blurred = renderToString(createElement(PartBackground, { background: { ...picture, blur: 4 } as never, fixed: true, steady: true }));
    expect(blurred).toContain("height:calc(100lvh + 16px)");
  });

  it("is a window the builder's canvas places, never fixed there, and moves with no effect (D951)", () => {
    const windowed = renderToString(createElement(PartBackground, { background: picture as never, windowed: true, motion: { effect: "parallax" } as never, preview: true }));
    expect(windowed).toContain("data-canvas-window");
    expect(windowed).not.toContain("fixed");
    expect(windowed).not.toContain("data-fx-layer");
    const gradientWindow = renderToString(createElement(PartBackground, { background: gradient as never, windowed: true }));
    expect(gradientWindow).toContain("data-canvas-window");
    expect(gradientWindow).toContain("absolute inset-0 overflow-hidden");
    expect(gradientWindow).not.toContain("fixed inset-0");
    expect(html(picture, true)).not.toContain("data-canvas-window");
  });

  it("keeps its gradient's layer fixed in a frame that is no container", () => {
    const fixed = html(gradient, true);
    expect(fixed).toContain("fixed inset-0");
    expect(fixed).toContain("container-type:normal");
    // Its box is the screen, so it clips its own wider gradient: otherwise a phone could pan the page sideways (PSI 2026-10-30).
    expect(fixed).toContain("fixed inset-0 overflow-hidden");
    expect(html(gradient, false)).not.toContain("clip-path");
  });
});

describe("a footer revealed on scroll", () => {
  const rows = [{ id: "r", type: "row", layout: "1", columns: [{ id: "c", blocks: [] }] }];
  it("is kept on a footer and checked when a page is saved", () => {
    const parsed = pageInput.safeParse({ ...base, rows, footerReveal: true });
    expect(parsed.success && parsed.data.footerReveal).toBe(true);
    expect(pageInput.safeParse({ ...base, rows, footerReveal: "yes" }).success).toBe(false);
  });
});
