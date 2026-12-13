import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { DEFAULT_BREAKPOINTS } from "./breakpoints";
import { pageInput, type PageColumn, type PageRow } from "./page-content";
import { partCss, rowGridStyle } from "./part-css";
import { WIDTHS, partStyleAt } from "./part-css.testing";
import { GRID_PRESET_IDS, GRID_PRESETS, areaOn, gridRowsOf, isGridRow, type GridArea } from "./part-styles";
import { columnsLostToGrid, fromGrid, insertColumnAt, moveColumnAt, toGrid } from "./page-rows";
import { setAt } from "./responsive";

/** Grid rows (D969): a row's columns on a grid of its own, each in an area, overlapping where they are set to. */

/** Whether two areas share a cell: drawn over each other, the higher layer (or the later column) on top. */
const overlaps = (a: GridArea, b: GridArea): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

let n = 0;
const id = () => `n${++n}`;
const column = (cid: string, extra: Partial<PageColumn> = {}): PageColumn => ({ id: cid, blocks: [], ...extra });
const gridRow = (columns: PageColumn[], extra: Partial<PageRow> = {}): PageRow => ({
  id: "r",
  type: "row",
  layout: String(columns.length) as PageRow["layout"],
  columns,
  tracks: 4,
  ...extra,
});
const page = (...rows: PageRow[]) => ({ title: "T", slug: "t", thumbnail: null, seo: { title: "", description: "" }, searchEngines: true, aiAssistants: true, categories: [], tags: [], rows });
const css = (row: PageRow) => partCss([row], "site", DEFAULT_BREAKPOINTS);
const classes = (row: PageRow) => rowGridStyle(row).className.split(" ").filter(Boolean);
const bare = (selector: string) => selector.replace(/^:where\((.*)\)$/, "$1");
const rowAt = (row: PageRow, width: number) => partStyleAt(css(row), [], width, (s) => classes(row).some((c) => bare(s) === `.${c}`));
const columnAt = (row: PageRow, i: number, width: number) =>
  partStyleAt(css(row), [], width, (s) => classes(row).some((c) => bare(s) === `.${c} > :nth-child(${i + 1})`));

describe("a grid row", () => {
  const row = gridRow([column("a", { area: { x: 1, y: 1, w: 2, h: 2 } }), column("b", { area: { x: 2, y: 2, w: 3, h: 1 }, layer: 2 }), column("c")], {
    cellHeight: 120,
    gap: 16,
  });

  it("lays its columns on equal tracks, rows at least as tall as set, the holes filled", () => {
    expect(rowAt(row, WIDTHS.xl)).toMatchObject({
      display: "grid",
      "grid-template-columns": "repeat(4, minmax(0, 1fr))",
      "grid-auto-rows": "minmax(120px, auto)",
      "grid-auto-flow": "row dense",
      "align-items": "stretch",
      gap: "16px",
    });
    expect(rowAt(gridRow([column("a")]), WIDTHS.xl)["grid-auto-rows"]).toBe("minmax(160px, auto)");
  });

  it("puts each column in its area, the higher layer over the lower, and one without an area in the next free cell", () => {
    expect(columnAt(row, 0, WIDTHS.xl)).toMatchObject({ "grid-column": "1 / span 2", "grid-row": "1 / span 2" });
    expect(columnAt(row, 1, WIDTHS.xl)).toMatchObject({ "grid-column": "2 / span 3", "grid-row": "2 / span 1", "z-index": "2" });
    expect(columnAt(row, 2, WIDTHS.xl)["grid-column"]).toBeUndefined();
    expect(overlaps(row.columns[0].area!, row.columns[1].area!)).toBe(true);
  });

  it("places what a column holds as the row's Column content says, as each column fills its area", () => {
    expect(columnAt(row, 0, WIDTHS.xl)["justify-content"]).toBeUndefined();
    const bottom = { ...row, align: "bottom" as const };
    expect(columnAt(bottom, 0, WIDTHS.xl)["justify-content"]).toBe("end");
    expect(columnAt({ ...row, align: "middle" }, 2, WIDTHS.xl)["justify-content"]).toBe("center");
    expect(columnAt(bottom, 0, WIDTHS.sm)["justify-content"]).not.toBe("end");
  });

  it("stacks its columns on phones as any row does, unless set, and keeps an area on the grid it is drawn on", () => {
    expect(rowAt(row, WIDTHS.sm)).toMatchObject({ display: "flex", "flex-direction": "column" });
    expect(columnAt(row, 0, WIDTHS.sm)["grid-column"]).toBeUndefined();
    const two = { ...row, ...setAt(row, "md", { tracks: 2 }) };
    expect(rowAt(two, WIDTHS.md)["grid-template-columns"]).toBe("repeat(2, minmax(0, 1fr))");
    // Three tracks wide from the second on a grid of two: as wide as the grid, from its first.
    expect(columnAt(two, 1, WIDTHS.md)["grid-column"]).toBe("1 / span 2");
    expect(areaOn({ x: 11, y: 0, w: 4, h: 0 }, 12)).toEqual({ x: 9, y: 1, w: 4, h: 1 });
  });

  it("is a row of lines where it has no tracks: its columns side by side as always", () => {
    const plain: PageRow = { ...row, tracks: undefined };
    expect(isGridRow(plain)).toBe(false);
    expect(rowAt(plain, WIDTHS.xl)["grid-template-columns"]).toBe("minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)");
    expect(columnAt(plain, 1, WIDTHS.xl)["z-index"]).toBeUndefined();
    expect(isGridRow({ at: { md: { tracks: 3 } } })).toBe(true);
  });

  it("is saved with its grid, per size, in one line of columns", () => {
    expect(pageInput.safeParse(page(row)).success).toBe(true);
    expect(pageInput.safeParse(page({ ...row, at: { md: { tracks: 2, cellHeight: 80 } }, columns: row.columns.map((c, i) => (i === 0 ? { ...c, at: { md: { area: null, layer: 1 } } } : c)) })).success).toBe(true);
    expect(pageInput.safeParse(page({ ...row, tracks: 13 })).success).toBe(false);
    expect(pageInput.safeParse(page({ ...row, cellHeight: 20 })).success).toBe(false);
    expect(pageInput.safeParse(page({ ...row, columns: [column("a", { area: { x: 1, y: 1, w: 13, h: 1 } }), ...row.columns.slice(1)] })).success).toBe(false);
    expect(pageInput.safeParse(page({ ...row, columns: [column("a", { layer: 11 }), ...row.columns.slice(1)] })).success).toBe(false);
    const twoLines: PageRow = { ...row, layout: "2", moreLines: ["1"] };
    expect(pageInput.safeParse(page(twoLines)).success).toBe(false);
  });
});

describe("the builder's grids", () => {
  it("each fills its grid without a hole, its areas within its tracks, at most six columns", () => {
    for (const preset of GRID_PRESET_IDS) {
      const { tracks, areas } = GRID_PRESETS[preset];
      expect(areas.length, preset).toBeLessThanOrEqual(6);
      for (const area of areas) expect(areaOn(area, tracks), preset).toEqual(area);
      // Bento grids cover every cell once; the layered ones overlap on purpose.
      if (!("layers" in GRID_PRESETS[preset])) {
        const cells = areas.reduce((sum, a) => sum + a.w * a.h, 0);
        expect(cells, preset).toBe(tracks * gridRowsOf(areas));
        expect(areas.some((a, i) => areas.some((b, j) => i !== j && overlaps(a, b))), preset).toBe(false);
      }
    }
  });

  it("makes a row a grid row: one line of as many columns as the grid has areas, what they held kept", () => {
    const words = { id: "t", type: "heading", text: "Hei", level: 2 } as PageColumn["blocks"][number];
    const start: PageRow = { id: "r", type: "row", layout: "2", moreLines: ["2"], columns: [column("a", { blocks: [words], width: 2 }), column("b"), column("c"), column("d", { blocks: [{ ...words, id: "u" }] })] };
    expect(columnsLostToGrid(start, "feature").map((c) => c.id)).toEqual(["d"]);
    const [grid] = toGrid([start], "r", "feature", id);
    expect(grid).toMatchObject({ layout: "3", tracks: 3, cellHeight: 200 });
    expect(grid.moreLines).toBeUndefined();
    expect(grid.columns.map((c) => c.id)).toEqual(["a", "b", "c"]);
    expect(grid.columns[0]).toMatchObject({ area: { x: 1, y: 1, w: 2, h: 2 }, blocks: [words] });
    expect(grid.columns[0].width).toBeUndefined();
    // What the column that went held moved to the last that stays, unless deleted with it.
    expect(grid.columns[2].blocks.map((b) => b.id)).toEqual(["u"]);
    expect(toGrid([start], "r", "feature", id, "delete")[0].columns[2].blocks).toEqual([]);
    expect(pageInput.safeParse(page(grid)).success).toBe(true);
  });

  it("adds empty columns to fill a larger grid, and layers the ones on top", () => {
    const [grid] = toGrid([{ id: "r", type: "row", layout: "1", columns: [column("a")] }], "r", "layers", id);
    expect(grid.columns).toHaveLength(3);
    expect(grid.columns.map((c) => c.layer)).toEqual([undefined, 1, 2]);
    expect(grid).toMatchObject({ tracks: 12, cellHeight: 80 });
  });

  it("takes a smaller size's grid and places back when another grid is chosen, and all of it when the row leaves the grid", () => {
    const [grid] = toGrid([gridRow([column("a", { at: { md: { area: { x: 1, y: 1, w: 1, h: 1 } } } }), column("b")], { at: { md: { tracks: 2 } } })], "r", "feature", id);
    expect(grid.at?.md?.tracks).toBeUndefined();
    expect(grid.columns[0].at?.md?.area).toBeUndefined();
    const [plain] = fromGrid([grid], "r");
    expect(isGridRow(plain)).toBe(false);
    expect(plain.cellHeight).toBeUndefined();
    expect(plain.columns.every((c) => c.area === undefined && c.layer === undefined)).toBe(true);
    expect(plain.layout).toBe("3");
  });

  it("never gives a grid row a second line, and a column leaving it for a row of lines leaves its place behind", () => {
    const [grid] = toGrid([{ id: "r", type: "row", layout: "2", columns: [column("a"), column("b")] }], "r", "feature", id);
    const rows: PageRow[] = [grid, { id: "s", type: "row", layout: "1", columns: [column("x")] }];
    expect(insertColumnAt(rows, { rowId: "r", newLine: 1 }, column("y"))).toBe(rows);
    const moved = moveColumnAt(rows, grid.columns[0].id, { rowId: "s", line: 0, index: 1 });
    const joined = moved.find((r) => r.id === "s")!.columns.find((c) => c.id === grid.columns[0].id)!;
    expect(joined.area).toBeUndefined();
    // Into a grid row's line it takes the next free cell.
    const back = moveColumnAt(moved, "x", { rowId: "r", line: 0, index: 0 });
    expect(back.find((r) => r.id === "r")!.columns.map((c) => c.id)[0]).toBe("x");
  });

  it("gives a column from another grid row, or a copy, the next free place, and keeps a place moved within its row", () => {
    const [one] = toGrid([{ id: "r", type: "row", layout: "2", columns: [column("a"), column("b")] }], "r", "card", id);
    const [two] = toGrid([{ id: "s", type: "row", layout: "1", columns: [column("x")] }], "s", "feature", id);
    const rows = [one, two];
    const over = one.columns[1];
    expect(over.layer).toBe(1);
    const moved = moveColumnAt(rows, over.id, { rowId: "s", line: 0, index: 3 });
    const joined = moved.find((r) => r.id === "s")!.columns.find((c) => c.id === over.id)!;
    expect([joined.area, joined.layer]).toEqual([undefined, undefined]);
    const within = moveColumnAt(rows, over.id, { rowId: "r", line: 0, index: 0 });
    expect(within[0].columns[0]).toMatchObject({ id: over.id, area: over.area, layer: 1 });
    const copied = insertColumnAt(rows, { rowId: "r", line: 0, index: 2 }, { ...over, id: "copy" });
    expect(copied[0].columns[2]).toEqual({ id: "copy", blocks: [] });
  });
});
