import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { trackAttrs, trackStyle } from "@/components/page-parts";

import { DEFAULT_BREAKPOINTS } from "./breakpoints";
import { pageInput, type PageColumn, type PageRow } from "./page-content";
import { carouselFits, inViewAt, partCss, rowCarousel, rowCarouselAt, rowGridStyle } from "./part-css";
import { WIDTHS, partStyleAt } from "./part-css.testing";
import { setAt } from "./responsive";

/** A row whose columns are a carousel (D1049), as a content grid's tiles are. */

const columns = (n: number): PageColumn[] => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, blocks: [] }));
const rowOf = (extra: Partial<PageRow> = {}): PageRow => ({ id: "r", type: "row", layout: "4", columns: columns(4), ...extra });
const classes = (row: PageRow) => rowGridStyle(row).className.split(" ").filter(Boolean);
const unwrap = (s: string) => s.replace(/^:where\((.*)\)$/, "$1");
const trackAt = (row: PageRow, width: number) =>
  partStyleAt(partCss([row], "site", DEFAULT_BREAKPOINTS), [], width, (s) => classes(row).some((c) => unwrap(s) === `.${c}[data-carousel-track]` || unwrap(s) === `.${c}`));
const controlsAt = (row: PageRow, width: number) =>
  partStyleAt(partCss([row], "site", DEFAULT_BREAKPOINTS), [], width, (s) => classes(row).some((c) => unwrap(s) === `.${c} ~ [data-carousel-controls]`));
const page = (row: PageRow) => ({ title: "T", slug: "t", thumbnail: null, seo: { title: "", description: "" }, searchEngines: true, aiAssistants: true, categories: [], tags: [], rows: [row] });

describe("a row's columns as a carousel", () => {
  it("is a row like any other unless set", () => {
    const row = rowOf();
    expect(rowCarousel(row)).toBe(false);
    expect(trackAttrs(row)).toEqual({});
    expect(trackAt(row, WIDTHS.xl).display).toBe("grid");
  });

  it("scrolls sideways with so many columns in view, three, two and one unless set", () => {
    const row = rowOf({ display: "carousel" });
    expect(trackAttrs(row)).toEqual({ "data-carousel-track": "" });
    expect(trackAt(row, WIDTHS.xl)).toMatchObject({ display: "flex", "flex-direction": "row", "--grid-cols": "3", "--gap": "2rem" });
    expect(trackAt(row, WIDTHS.md)["--grid-cols"]).toBe("2");
    expect(trackAt(row, WIDTHS.sm)).toMatchObject({ display: "flex", "flex-direction": "row", "--grid-cols": "1" });
    expect(inViewAt({ ...row, inView: 4 }, "xl")).toBe(4);
  });

  it("lies still as columns at a size that says so, its arrows and dots hidden there", () => {
    const row = rowOf({ ...setAt(rowOf(), "sm", { display: "carousel" }) });
    expect(rowCarouselAt(row, "sm")).toBe(true);
    expect(rowCarouselAt(row, "xl")).toBe(false);
    expect(trackAt(row, WIDTHS.xl)).toMatchObject({ display: "grid", "overflow-x": "visible", "scroll-snap-type": "none" });
    expect(controlsAt(row, WIDTHS.xl).display).toBe("none");
    expect(trackAt(row, WIDTHS.sm)).toMatchObject({ display: "flex", "--grid-cols": "1" });
    expect(controlsAt(row, WIDTHS.sm).display).toBeUndefined();
  });

  it("takes where a column rests and part of the next showing", () => {
    const row = rowOf({ display: "carousel", peek: true, carousel: { snap: "center", dots: true } });
    expect(trackAttrs(row)).toEqual({ "data-carousel-track": "", "data-snap": "center" });
    expect(trackStyle(row)).toEqual({ "--peek": 0.25 });
  });

  it("takes every column of a row of several lines, line after line, as one track", () => {
    const row = rowOf({ layout: "2", moreLines: ["2"], display: "carousel" });
    expect(carouselFits(row)).toBe(true);
    const css = partCss([row], "site", DEFAULT_BREAKPOINTS);
    const ruleAt = (width: number, tail: string) =>
      partStyleAt(css, [], width, (s) => classes(row).some((c) => unwrap(s) === `.${c}${tail}`));
    // The lines draw no box of their own, so their columns are the track's tiles, each a tile's width.
    expect(ruleAt(WIDTHS.xl, " > :nth-child(1)").display).toBe("contents");
    expect(ruleAt(WIDTHS.xl, "[data-carousel-track] > * > *")).toMatchObject({ "scroll-snap-align": "start" });
    expect(ruleAt(WIDTHS.xl, "[data-carousel-track] > * > *").flex).toContain("var(--cols)");
    // Where it lies still, each line is its own box again.
    const still = rowOf({ layout: "2", moreLines: ["2"], ...setAt(rowOf(), "sm", { display: "carousel" }) });
    const stillAt = (width: number) =>
      partStyleAt(partCss([still], "site", DEFAULT_BREAKPOINTS), [], width, (s) => classes(still).some((c) => unwrap(s) === `.${c} > :nth-child(1)`));
    expect(stillAt(WIDTHS.xl).display).toBe("grid");
    expect(stillAt(WIDTHS.sm).display).toBe("contents");
  });

  it("is only for a row that is no grid row and no modal", () => {
    expect(carouselFits(rowOf({ tracks: 12 }))).toBe(false);
    expect(rowCarousel(rowOf({ display: "carousel", tracks: 12 }))).toBe(false);
  });

  it("never sticks a column while it scrolls sideways", () => {
    const row = rowOf({ display: "carousel", columns: [{ id: "c0", blocks: [], sticky: true }, ...columns(3).slice(1)] });
    const first = partStyleAt(partCss([row], "site", DEFAULT_BREAKPOINTS), [], WIDTHS.xl, (s) => classes(row).some((c) => unwrap(s) === `.${c} > :nth-child(1)`));
    expect(first.position).toBeUndefined();
  });

  it("is saved with its settings, per size, within their bounds", () => {
    expect(pageInput.safeParse(page(rowOf({ display: "carousel", inView: 3, peek: true, carousel: { dots: true, autoplay: { seconds: 5 } }, at: { sm: { inView: 1 } } }))).success).toBe(true);
    expect(pageInput.safeParse(page(rowOf({ inView: 9 }))).success).toBe(false);
    expect(pageInput.safeParse(page(rowOf({ display: "grid" as never }))).success).toBe(false);
  });
});
