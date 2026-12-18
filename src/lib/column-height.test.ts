import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { columnBox } from "@/components/page-parts";

import { DEFAULT_BREAKPOINTS } from "./breakpoints";
import { pageInput, type PageColumn, type PageRow } from "./page-content";
import { columnStyle, partCss } from "./part-css";
import { WIDTHS, partStyleAt } from "./part-css.testing";
import { setAt } from "./responsive";

/** A column's height at least, per size, and where its components sit from top to bottom (D1048). */

const rowOf = (first: Partial<PageColumn> = {}, extra: Partial<PageRow> = {}): PageRow => ({
  id: "r",
  type: "row",
  layout: "2",
  columns: [
    { id: "c1", blocks: [], ...first },
    { id: "c2", blocks: [] },
  ],
  ...extra,
});
const columnAt = (row: PageRow, width: number) => {
  const own = columnStyle(row.columns[0]).className.split(" ").filter(Boolean);
  return partStyleAt(partCss([row], "site", DEFAULT_BREAKPOINTS), [], width, (s) => own.some((c) => s.replace(/^:where\((.*)\)$/, "$1") === `.${c}`));
};
const page = (row: PageRow) => ({ title: "T", slug: "t", thumbnail: null, seo: { title: "", description: "" }, searchEngines: true, aiAssistants: true, categories: [], tags: [], rows: [row] });

describe("a column's height", () => {
  it("is as tall as what it holds unless set", () => {
    expect(columnAt(rowOf(), WIDTHS.xl)["min-height"]).toBeUndefined();
  });

  it("is at least its height, per size, and 0 at a smaller size takes it back", () => {
    const column: PageColumn = { id: "c1", blocks: [], minHeight: 560 };
    const row = rowOf({ ...column, ...setAt(column, "sm", { minHeight: 0 }) });
    expect(columnAt(row, WIDTHS.xl)["min-height"]).toBe("560px");
    expect(columnAt(row, WIDTHS.md)["min-height"]).toBe("560px");
    expect(columnAt(row, WIDTHS.sm)["min-height"]).toBe("0px");
  });

  it("is saved as a column's setting, also per size, within its bounds", () => {
    expect(pageInput.safeParse(page(rowOf({ minHeight: 560, at: { sm: { minHeight: 320 } } }))).success).toBe(true);
    expect(pageInput.safeParse(page(rowOf({ minHeight: 2001 }))).success).toBe(false);
    expect(pageInput.safeParse(page(rowOf({ minHeight: -1 }))).success).toBe(false);
  });
});

describe("where a column's components sit, top to bottom", () => {
  const classes = (row: PageRow) => columnBox(row.columns[0], row, "site").className.split(" ");

  it("spreads them from its top to its bottom", () => {
    expect(classes(rowOf({ vertical: "spread", minHeight: 560 }))).toContain("[justify-content:space-between]");
  });

  it("places them at its middle or bottom, over the row's place for equal columns", () => {
    expect(classes(rowOf({ vertical: "bottom" }, { equalHeight: true, align: "middle" }))).toContain("[justify-content:end]");
    expect(classes(rowOf({ vertical: "bottom" }, { equalHeight: true, align: "middle" }))).not.toContain("[justify-content:center]");
    expect(classes(rowOf({}, { equalHeight: true, align: "middle" }))).toContain("[justify-content:center]");
  });

  it("leaves a column of components side by side to its own placing", () => {
    expect(classes(rowOf({ vertical: "spread", inline: true })).join(" ")).not.toContain("space-between");
  });

  it("is saved as one of its four places", () => {
    expect(pageInput.safeParse(page(rowOf({ vertical: "spread" }))).success).toBe(true);
    expect(pageInput.safeParse(page(rowOf({ vertical: "stretch" as never }))).success).toBe(false);
  });
});
