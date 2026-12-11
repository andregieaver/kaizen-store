import { describe, expect, it } from "vitest";

import { columnSpot, dragTarget, dropOutcome, dropRow, type DragData, type DropContext, type DropPointer } from "./builder-drop";
import type { PageRow } from "./page-content";
import type { SavedPartKind } from "./saved-parts";

const block = (id: string) => ({ id, type: "heading" as const, text: id, level: 2 as const });

/** Two rows: r1 with one column (c1: b1, b2), r2 with two lines (c2 c3 | c4). */
const rows = (): PageRow[] =>
  [
    { id: "r1", type: "row", layout: "1", columns: [{ id: "c1", blocks: [block("b1"), block("b2")] }] },
    { id: "r2", type: "row", layout: "2", moreLines: ["1"], columns: [{ id: "c2", blocks: [] }, { id: "c3", blocks: [] }, { id: "c4", blocks: [] }] },
  ] as unknown as PageRow[];

const pointer = (over: Partial<DropPointer> = {}): DropPointer => ({ after: false, afterX: false, slot: null, ...over });
const parts: Record<string, SavedPartKind> = { sr: "row", sc: "column", sb: "block", sp: "page" };
const context = (over: Partial<Omit<DropContext, "pointer">> & { pointer?: Partial<DropPointer> } = {}): DropContext => ({
  rowsFull: false,
  blocksFull: false,
  kindOfPart: (id) => parts[id],
  ...over,
  pointer: pointer(over.pointer),
});
const drop = (from: DragData, to: DragData, over: Parameters<typeof context>[0] = {}) => dropOutcome(rows(), from, to, context(over));

const toRow = (rowId: string): DragData => ({ kind: "row", rowId });
const toColumn = (columnId: string, rowId: string): DragData => ({ kind: "column", columnId, rowId, line: 0 });
const toBlock = (blockId: string, columnId: string): DragData => ({ kind: "block", blockId, columnId });
const end: DragData = { kind: "canvas-end" };

describe("dropRow", () => {
  it("goes before the row dropped on, after it in its lower half, and last otherwise", () => {
    expect(dropRow(rows(), toRow("r2"), false)).toBe(1);
    expect(dropRow(rows(), toRow("r2"), true)).toBe(2);
    expect(dropRow(rows(), toRow("gone"), false)).toBe(2);
    expect(dropRow(rows(), end, false)).toBe(2);
  });
});

describe("columnSpot (D187, D189)", () => {
  it("puts a column on a line of its own for a line's strip", () => {
    expect(columnSpot(rows(), { kind: "line", rowId: "r2", at: 1 }, pointer(), null)).toEqual({ rowId: "r2", newLine: 1 });
  });

  it("takes the pointer's slot on a row, else last in its last line", () => {
    expect(columnSpot(rows(), toRow("r2"), pointer({ slot: { line: 0, index: 1 } }), null)).toEqual({ rowId: "r2", line: 0, index: 1 });
    expect(columnSpot(rows(), toRow("r2"), pointer(), null)).toEqual({ rowId: "r2", line: 1, index: Number.MAX_SAFE_INTEGER });
    expect(columnSpot(rows(), toRow("gone"), pointer(), null)).toBeNull();
  });

  it("counts a column moved in its own line without it", () => {
    const own = { columnId: "c2", rowId: "r2", line: 0 };
    expect(columnSpot(rows(), toRow("r2"), pointer({ slot: { line: 0, index: 2 } }), own)).toEqual({ rowId: "r2", line: 0, index: 1 });
    // In another line it is not counted out.
    expect(columnSpot(rows(), toRow("r2"), pointer({ slot: { line: 1, index: 1 } }), own)).toEqual({ rowId: "r2", line: 1, index: 1 });
  });

  it("goes beside the column dropped on, right of it in its right half, and takes its place in its own line", () => {
    expect(columnSpot(rows(), toColumn("c3", "r2"), pointer(), null)).toEqual({ rowId: "r2", line: 0, index: 1 });
    expect(columnSpot(rows(), toColumn("c3", "r2"), pointer({ afterX: true }), null)).toEqual({ rowId: "r2", line: 0, index: 2 });
    expect(columnSpot(rows(), toColumn("c3", "r2"), pointer({ afterX: true }), { columnId: "c2", rowId: "r2", line: 0 })).toEqual({ rowId: "r2", line: 0, index: 1 });
    expect(columnSpot(rows(), toColumn("c4", "r2"), pointer(), null)).toEqual({ rowId: "r2", line: 1, index: 0 });
    expect(columnSpot(rows(), toBlock("b1", "c1"), pointer(), null)).toBeNull();
  });
});

describe("dropOutcome", () => {
  describe("rows", () => {
    it("adds a row from the palette before or after the row dropped on, or at the end", () => {
      expect(drop({ kind: "palette-row", layout: "2" }, toRow("r2"))).toEqual({ do: "add-row", layout: "2", index: 1, ready: undefined });
      expect(drop({ kind: "palette-row", layout: "2", ready: "window" }, toRow("r2"), { pointer: { after: true } })).toEqual({ do: "add-row", layout: "2", index: 2, ready: "window" });
      expect(drop({ kind: "palette-row", layout: "1" }, end)).toMatchObject({ do: "add-row", index: 2 });
      expect(drop({ kind: "palette-row", layout: "1" }, toColumn("c1", "r1"))).toEqual({ do: "nothing" });
    });

    it("moves a row into the place of the row it is over, or to the end as the page is then", () => {
      expect(drop(toRow("r1"), toRow("r2"), { pointer: { after: true } })).toEqual({ do: "move-row", rowId: "r1", index: 1 });
      expect(drop(toRow("r2"), end)).toEqual({ do: "move-row", rowId: "r2", index: "end" });
    });
  });

  describe("columns", () => {
    it("adds a new column where a moved one would go, and a row of its own at the page's end unless rows are full", () => {
      expect(drop({ kind: "palette-column" }, toColumn("c2", "r2"), { pointer: { afterX: true } })).toEqual({ do: "insert-column", spot: { rowId: "r2", line: 0, index: 1 } });
      expect(drop({ kind: "palette-column" }, end)).toEqual({ do: "column-row" });
      expect(drop({ kind: "palette-column" }, end, { rowsFull: true })).toEqual({ do: "nothing" });
      expect(drop({ kind: "palette-column" }, toBlock("b1", "c1"))).toEqual({ do: "nothing" });
    });

    it("moves a column, counted out of its own line", () => {
      expect(drop({ kind: "column", columnId: "c2", rowId: "r2", line: 0 }, toRow("r2"), { pointer: { slot: { line: 0, index: 2 } } })).toEqual({
        do: "move-column",
        columnId: "c2",
        spot: { rowId: "r2", line: 0, index: 1 },
      });
      expect(drop({ kind: "column", columnId: "c2", rowId: "r2", line: 0 }, { kind: "line", rowId: "r1", at: 0 })).toEqual({ do: "move-column", columnId: "c2", spot: { rowId: "r1", newLine: 0 } });
    });
  });

  describe("components", () => {
    it("adds a new component beside the one dropped on, last in a column, or in a row of its own outside every column", () => {
      const heading: DragData = { kind: "palette-block", type: "heading" };
      expect(drop(heading, toBlock("b2", "c1"), { pointer: { after: true } })).toEqual({ do: "add-block", type: "heading", part: undefined, columnId: "c1", index: 2, lastColumn: "c1" });
      expect(drop(heading, toColumn("c3", "r2"))).toMatchObject({ do: "add-block", columnId: "c3", index: Number.MAX_SAFE_INTEGER, lastColumn: "c3" });
      expect(drop(heading, toRow("r2"), { pointer: { after: true } })).toMatchObject({ do: "add-block", columnId: null, rowIndex: 2 });
      expect(drop(heading, end)).toMatchObject({ do: "add-block", columnId: null, rowIndex: 2 });
    });

    it("moves a component into the place of the one it is over in its own column, before or after it elsewhere", () => {
      expect(drop(toBlock("b1", "c1"), toBlock("b2", "c1"), { pointer: { after: true } })).toEqual({ do: "move-block", blockId: "b1", columnId: "c1", index: 1 });
      expect(drop(toBlock("b1", "c9"), toBlock("b2", "c1"), { pointer: { after: true } })).toEqual({ do: "move-block", blockId: "b1", columnId: "c1", index: 2 });
      expect(drop(toBlock("b1", "c1"), toColumn("c3", "r2"))).toEqual({ do: "move-block", blockId: "b1", columnId: "c3", index: Number.MAX_SAFE_INTEGER });
    });

    it("moves a component out of its column into a row of its own, unless rows are full", () => {
      expect(drop(toBlock("b1", "c1"), toRow("r1"))).toEqual({ do: "block-row", blockId: "b1", rowIndex: 0 });
      expect(drop(toBlock("b1", "c1"), end, { rowsFull: true })).toEqual({ do: "nothing" });
    });
  });

  describe("saved parts", () => {
    const saved = (partId: string): DragData => ({ kind: "saved", partId, part: parts[partId] ?? "block" });

    it("places a saved row as a row", () => {
      expect(drop(saved("sr"), toRow("r2"), { pointer: { after: true } })).toEqual({ do: "place-saved", partId: "sr", at: { index: 2 } });
      expect(drop(saved("sr"), end)).toEqual({ do: "place-saved", partId: "sr", at: { index: 2 } });
      expect(drop(saved("sr"), toColumn("c1", "r1"))).toEqual({ do: "nothing" });
    });

    it("places a saved column where a column would go, or in a row of its own at the end", () => {
      expect(drop(saved("sc"), end)).toEqual({ do: "place-saved", partId: "sc", at: {} });
      expect(drop(saved("sc"), toColumn("c4", "r2"), { pointer: { afterX: true } })).toEqual({ do: "place-saved", partId: "sc", at: { spot: { rowId: "r2", line: 1, index: 1 } } });
    });

    it("places a saved component in a column, or in a row of its own outside every column", () => {
      expect(drop(saved("sb"), toBlock("b1", "c1"), { pointer: { after: true } })).toEqual({ do: "place-saved", partId: "sb", at: { columnId: "c1", blockIndex: 1 }, lastColumn: "c1" });
      expect(drop(saved("sb"), toRow("r1"))).toEqual({ do: "place-saved", partId: "sb", at: { columnId: null, blockRow: 0 } });
    });

    it("never places a page layout, or a part that is gone, by a drop", () => {
      expect(drop(saved("sp"), end)).toEqual({ do: "nothing" });
      expect(drop(saved("gone"), end)).toEqual({ do: "nothing" });
    });
  });

  describe("nesting in a column (D294)", () => {
    const top: DragData = { kind: "nest", columnId: "c1", at: "start" };
    const bottom: DragData = { kind: "nest", columnId: "c1", at: "end" };

    it("nests a column moved, a row's layout, a new column or a saved column", () => {
      expect(drop({ kind: "column", columnId: "c2", rowId: "r2", line: 0 }, top)).toEqual({ do: "nest-column", columnId: "c2", into: "c1", index: 0, lastColumn: "c1" });
      expect(drop({ kind: "palette-row", layout: "3" }, bottom)).toEqual({ do: "nest-new", into: "c1", index: Number.MAX_SAFE_INTEGER, layout: "3", lastColumn: "c1" });
      expect(drop({ kind: "palette-column" }, top)).toEqual({ do: "nest-new", into: "c1", index: 0, layout: "1", lastColumn: "c1" });
      expect(drop({ kind: "saved", partId: "sc", part: "column" }, top)).toEqual({ do: "place-saved", partId: "sc", at: { nestIn: { columnId: "c1", index: 0 } }, lastColumn: "c1" });
    });

    it("adds no new component when the page has all it may hold, though a column already there still moves", () => {
      expect(drop({ kind: "palette-column" }, top, { blocksFull: true })).toEqual({ do: "nothing" });
      expect(drop({ kind: "column", columnId: "c2", rowId: "r2", line: 0 }, top, { blocksFull: true })).toMatchObject({ do: "nest-column" });
    });

    it("nests nothing else, though the column is still the one the next component goes to", () => {
      expect(drop({ kind: "saved", partId: "sb", part: "block" }, top)).toEqual({ do: "nothing", lastColumn: "c1" });
    });
  });
});

describe("dragTarget", () => {
  const slot = (rowId: string) => ({ id: `column:slot-in-${rowId}`, after: true });
  const at = (data: DragData | null, id = "x") => ({ id, data });
  const column: DragData = { kind: "column", columnId: "c2", rowId: "r2", line: 0 };

  it("shows nothing over nothing", () => {
    expect(dragTarget(column, null, { after: true, afterX: true }, slot)).toBeNull();
  });

  it("shows a column beside another line's column by the pointer's side, and among a row's columns by the measured slot", () => {
    expect(dragTarget(column, at({ kind: "column", columnId: "c4", rowId: "r2", line: 1 }, "column:c4"), { after: false, afterX: true }, slot)).toEqual({ id: "column:c4", after: true });
    expect(dragTarget({ kind: "palette-column" }, at(toColumn("c2", "r2"), "column:c2"), { after: true, afterX: false }, slot)).toEqual({ id: "column:c2", after: false });
    expect(dragTarget(column, at(toRow("r1")), { after: false, afterX: false }, slot)).toEqual({ id: "column:slot-in-r1", after: true });
    expect(dragTarget({ kind: "saved", partId: "sc", part: "column" }, at(toBlock("b1", "c1")), { after: true, afterX: true }, slot)).toBeNull();
  });

  it("shows no indicator for a column over its own line, where the others make room", () => {
    expect(dragTarget(column, at({ kind: "column", columnId: "c3", rowId: "r2", line: 0 }), { after: false, afterX: true }, slot)).toBeNull();
  });

  it("shows a row or a component above or below the row or component it is over", () => {
    expect(dragTarget(toRow("r1"), at(toRow("r2"), "r2"), { after: true, afterX: false }, slot)).toEqual({ id: "r2", after: true });
    expect(dragTarget({ kind: "palette-block", type: "heading" }, at(toBlock("b1", "c1"), "b1"), { after: false, afterX: true }, slot)).toEqual({ id: "b1", after: false });
    expect(dragTarget(toBlock("b1", "c1"), at(toColumn("c3", "r2")), { after: true, afterX: true }, slot)).toBeNull();
  });
});
