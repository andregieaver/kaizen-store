import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { DEFAULT_BREAKPOINTS } from "./breakpoints";
import { pageInput, type PageColumn, type PageRow } from "./page-content";
import { partCss, rowGridStyle } from "./part-css";
import { WIDTHS, partStyleAt } from "./part-css.testing";
import { setAt } from "./responsive";

/** A column that stays in view while the rest of its row scrolls past (9 December 2026), where the columns are side by side. */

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
const firstColumnAt = (row: PageRow, width: number) => {
  const grid = rowGridStyle(row).className.split(" ").filter(Boolean);
  return partStyleAt(partCss([row], "site", DEFAULT_BREAKPOINTS), [], width, (s) => grid.some((c) => s.replace(/^:where\((.*)\)$/, "$1") === `.${c} > :nth-child(1)`));
};

describe("a sticky column", () => {
  it("rests under the header where the columns are side by side, fitting its content", () => {
    const at = firstColumnAt(rowOf({ sticky: true }), WIDTHS.xl);
    expect(at).toMatchObject({ position: "sticky", top: "var(--kz-sticky-top, 6rem)", "align-self": "start" });
  });

  it("never sticks where the row stacks its columns (Small unless set)", () => {
    expect(firstColumnAt(rowOf({ sticky: true }), WIDTHS.sm).position).toBeUndefined();
    const stackedOnLarge = rowOf({ sticky: true }, { stack: true });
    expect(firstColumnAt(stackedOnLarge, WIDTHS.xl).position).toBeUndefined();
  });

  it("can be switched off at a smaller size", () => {
    const column: PageColumn = { id: "c1", blocks: [], sticky: true };
    const off = { ...column, ...setAt(column, "md", { sticky: false }) };
    const row = rowOf(off);
    expect(firstColumnAt(row, WIDTHS.xl).position).toBe("sticky");
    expect(firstColumnAt(row, WIDTHS.md).position).toBeUndefined();
  });

  it("rests where the column says, per size, under the header's 6rem unless set", () => {
    const column: PageColumn = { id: "c1", blocks: [], sticky: true, stickyTop: 120 };
    const row = rowOf({ ...column, ...setAt(column, "md", { stickyTop: 24 }) });
    expect(firstColumnAt(row, WIDTHS.xl).top).toBe("120px");
    expect(firstColumnAt(row, WIDTHS.md).top).toBe("24px");
    expect(firstColumnAt(rowOf({ sticky: true, stickyTop: 0 }), WIDTHS.xl).top).toBe("0px");
  });

  it("is saved as a column's setting, also per size", () => {
    const page = (row: PageRow) => ({ title: "T", slug: "t", thumbnail: null, seo: { title: "", description: "" }, searchEngines: true, aiAssistants: true, categories: [], tags: [], rows: [row] });
    expect(pageInput.safeParse(page(rowOf({ sticky: true, at: { md: { sticky: false } } }))).success).toBe(true);
    expect(firstColumnAt(rowOf(), WIDTHS.xl).position).toBeUndefined();
    expect(pageInput.safeParse(page(rowOf({ sticky: true, stickyTop: 112, at: { md: { stickyTop: 0 } } }))).success).toBe(true);
    expect(pageInput.safeParse(page(rowOf({ sticky: true, stickyTop: 401 }))).success).toBe(false);
  });
});
