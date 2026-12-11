/**
 * Where a part dragged in the page builder lands (code review FB7): what is dragged and what it is dropped on, turned into one
 * outcome the builder carries out. Pure, so every drop rule is unit tested here rather than only in the signed-in browser specs;
 * the builder measures the pointer (above or below the middle, where among a row's columns) and passes what it found.
 */
import type { PageRow, ProductPart, RowLayout, SitePart, BlockType } from "./page-content";
import { findBlock, findHolder, linesOf, locateColumn, type ColumnSpot } from "./page-rows";
import type { SavedPartKind } from "./saved-parts";
import type { ShopPart } from "./store-parts";
import type { ThemeStorePart } from "./theme-store-parts";

/** A component's part, from the palette. */
export type PalettePart = ProductPart | SitePart | ShopPart | ThemeStorePart;

/** What is dragged, and what it is dropped on. */
export type DragData =
  /** A row's layout from the Rows tab, or a ready-made row (`ready`: the Window, D951), which is a row and never nested columns. */
  | { kind: "palette-row"; layout: RowLayout; ready?: "window" }
  | { kind: "palette-block"; type: BlockType; part?: PalettePart }
  | { kind: "row"; rowId: string }
  | { kind: "block"; blockId: string; columnId: string }
  | { kind: "palette-column" }
  | { kind: "column"; columnId: string; rowId: string; line: number; holdsColumns?: boolean }
  | { kind: "saved"; partId: string; part: SavedPartKind }
  /** The place for a column on a line of its own in a row (D187): above the first line, between two, or under the last (`at` counts the lines as they are). */
  | { kind: "line"; rowId: string; at: number }
  /** The place to nest columns in a column (D294): a new Columns component above its components or below them. */
  | { kind: "nest"; columnId: string; at: "start" | "end" }
  | { kind: "canvas-end" };

/** What the builder measured of the pointer at the drop. */
export type DropPointer = {
  /** Below the middle of what it is over. */
  after: boolean;
  /** Right of the middle of what it is over (for a column dropped beside a column). */
  afterX: boolean;
  /** Where among a row's columns the pointer is (D189), for a drop on a row; null where it was not measured. */
  slot: { line: number; index: number } | null;
};

/** Where a saved part is placed (the builder's `placeSaved`). */
export type SavedPlace = {
  index?: number;
  spot?: ColumnSpot;
  columnId?: string | null;
  blockIndex?: number;
  blockRow?: number;
  nestIn?: { columnId: string; index: number };
};

/** What a drop does. `lastColumn` is the column the next new component goes to, where the drop names one. */
export type DropOutcome = (
  | { do: "nothing" }
  /** A column on the page nested in another column, in a new Columns component (D294). */
  | { do: "nest-column"; columnId: string; into: string; index: number }
  /** A new Columns component in a column, with a row layout's columns (or one column). */
  | { do: "nest-new"; into: string; index: number; layout: RowLayout }
  | { do: "place-saved"; partId: string; at: SavedPlace }
  | { do: "add-row"; layout: RowLayout; index: number; ready?: "window" }
  /** A row on the page moved to an index, or to the end of the page as it is when the move is made. */
  | { do: "move-row"; rowId: string; index: number | "end" }
  /** A row of its own at the end of the page, holding one new column. */
  | { do: "column-row" }
  | { do: "insert-column"; spot: ColumnSpot }
  | { do: "move-column"; columnId: string; spot: ColumnSpot }
  /** A new component: in a column at an index, or (`columnId` null) in a row of its own at `rowIndex`. */
  | { do: "add-block"; type: BlockType; part?: PalettePart; columnId: string | null; index: number; rowIndex?: number }
  /** A component on the page moved out of its column into a row of its own. */
  | { do: "block-row"; blockId: string; rowIndex: number }
  | { do: "move-block"; blockId: string; columnId: string; index: number }
) & { lastColumn?: string };

export type DropContext = {
  pointer: DropPointer;
  rowsFull: boolean;
  blocksFull: boolean;
  /** A saved part's kind by id (the copy from a dual page's other side included); undefined where there is none. */
  kindOfPart: (partId: string) => SavedPartKind | undefined;
};

const END = Number.MAX_SAFE_INTEGER;

/** A column on the page, a new one or a saved one on its way to the page. */
export const movesColumn = (data: DragData | null) =>
  data?.kind === "column" || data?.kind === "palette-column" || (data?.kind === "saved" && data.part === "column");

/** The indicator shown while dragging: on what (a droppable's id), and on which side of it. */
export type DragTarget = { id: string; after: boolean };

/**
 * Where the indicator goes while `from` is held over `over` (the droppable's id and data). A column shows where it lands beside
 * another line's columns (in its own line they make room), or among a row's columns (`columnSlot`, measured by the builder, D189);
 * a row or a component shows above or below the row or component it is over. Null: no indicator.
 */
export function dragTarget(
  from: DragData | null,
  over: { id: string; data: DragData | null } | null,
  pointer: Pick<DropPointer, "after" | "afterX">,
  columnSlot: (rowId: string) => DragTarget | null,
): DragTarget | null {
  if (!over) return null;
  const { id, data } = over;
  if (movesColumn(from)) {
    if (data?.kind === "column" && (from?.kind !== "column" || data.rowId !== from.rowId || data.line !== from.line)) return { id, after: pointer.afterX };
    return data?.kind === "row" ? columnSlot(data.rowId) : null;
  }
  return data?.kind === "row" || data?.kind === "block" ? { id, after: pointer.after } : null;
}
const NOTHING: DropOutcome = { do: "nothing" };

/** Where a new row goes for a drop on a row (before it, or after when the pointer is in its lower half) or below the last. */
export function dropRow(rows: readonly PageRow[], to: DragData, after: boolean): number {
  if (to.kind !== "row") return rows.length;
  const index = rows.findIndex((r) => r.id === to.rowId);
  return index < 0 ? rows.length : index + (after ? 1 : 0);
}

/**
 * Where a column dropped on `to` goes (D187): on a line of its own where the drop was on a line's strip; beside the column it was
 * dropped on (before it, or after it where the pointer is in its right half), in that column's line; last in the row's last line
 * where the drop was on the row itself. `own` is the column being moved, which takes the place of the one it is over in its own line.
 */
export function columnSpot(
  rows: PageRow[],
  to: DragData,
  pointer: DropPointer,
  own: { columnId: string; rowId: string; line: number } | null,
): ColumnSpot | null {
  if (to.kind === "line") return { rowId: to.rowId, newLine: to.at };
  if (to.kind === "row") {
    const row = findHolder(rows, to.rowId);
    if (!row) return null;
    // Where the pointer is among the columns (D189): between two, before the first, after the last, in the line it is in.
    if (pointer.slot) {
      let index = pointer.slot.index;
      // In its own line a column takes the place it is dropped at, the others closing up where it was: it is counted without it.
      if (own && own.rowId === row.id && own.line === pointer.slot.line) {
        const at = locateColumn(row, own.columnId)?.index ?? -1;
        if (at >= 0 && index > at) index -= 1;
      }
      return { rowId: row.id, line: pointer.slot.line, index };
    }
    return { rowId: row.id, line: linesOf(row).length - 1, index: END };
  }
  if (to.kind !== "column") return null;
  const row = findHolder(rows, to.rowId);
  const place = row ? locateColumn(row, to.columnId) : null;
  if (!row || !place) return null;
  const sameLine = own !== null && own.rowId === row.id && own.line === place.line;
  return { rowId: row.id, line: place.line, index: sameLine ? place.index : place.index + (pointer.afterX ? 1 : 0) };
}

/** The index of the row a row is dropped on, the page's end for the canvas's end, or -1 for anything else. */
const rowIndexAt = (rows: readonly PageRow[], to: DragData): number =>
  to.kind === "canvas-end" ? rows.length : to.kind === "row" ? rows.findIndex((r) => r.id === to.rowId) : -1;

/** What dropping `from` on `to` does on the page `rows` (as it is at the drop). */
export function dropOutcome(rows: PageRow[], from: DragData, to: DragData, context: DropContext): DropOutcome {
  const { pointer, rowsFull, blocksFull, kindOfPart } = context;
  const { after } = pointer;

  // Nested in a column (D294): a new Columns component there, holding the column moved, a new one or the layout's columns.
  if (to.kind === "nest") {
    const index = to.at === "start" ? 0 : END;
    const lastColumn = to.columnId;
    if (from.kind === "column") return { do: "nest-column", columnId: from.columnId, into: to.columnId, index, lastColumn };
    if (blocksFull) return NOTHING;
    if (from.kind === "palette-row") return { do: "nest-new", into: to.columnId, index, layout: from.layout, lastColumn };
    if (from.kind === "palette-column") return { do: "nest-new", into: to.columnId, index, layout: "1", lastColumn };
    if (from.kind === "saved" && kindOfPart(from.partId) === "column") {
      return { do: "place-saved", partId: from.partId, at: { nestIn: { columnId: to.columnId, index } }, lastColumn };
    }
    return { do: "nothing", lastColumn };
  }

  if (from.kind === "saved") {
    const kind = kindOfPart(from.partId);
    if (!kind || kind === "page") return NOTHING;
    const partId = from.partId;
    if (kind === "row") {
      const index = rowIndexAt(rows, to);
      return index < 0 ? NOTHING : { do: "place-saved", partId, at: { index: to.kind === "row" && after ? index + 1 : index } };
    }
    if (kind === "column") {
      if (to.kind === "canvas-end") return { do: "place-saved", partId, at: {} };
      const spot = columnSpot(rows, to, pointer, null);
      return spot ? { do: "place-saved", partId, at: { spot } } : NOTHING;
    }
    if (to.kind === "column" || to.kind === "block") {
      const at = to.kind === "block" ? findBlock(rows, to.blockId) : null;
      return { do: "place-saved", partId, at: { columnId: to.columnId, blockIndex: at ? at.index + (after ? 1 : 0) : undefined }, lastColumn: to.columnId };
    }
    // Outside any column: a row of its own for it.
    if (to.kind === "row" || to.kind === "canvas-end") return { do: "place-saved", partId, at: { columnId: null, blockRow: dropRow(rows, to, after) } };
    return NOTHING;
  }

  if (from.kind === "palette-row" || from.kind === "row") {
    const index = rowIndexAt(rows, to);
    if (index < 0) return NOTHING;
    if (from.kind === "palette-row") return { do: "add-row", layout: from.layout, index: to.kind === "row" && after ? index + 1 : index, ready: from.ready };
    // A row already on the page takes the place of the row it is over.
    return { do: "move-row", rowId: from.rowId, index: to.kind === "canvas-end" ? "end" : index };
  }

  // A new column from the sidebar goes where a moved one would (D187): beside the columns of a line, last in a row, or on a line of its own.
  if (from.kind === "palette-column") {
    // At the end of the page: a row of its own, with the one column.
    if (to.kind === "canvas-end") return rowsFull ? NOTHING : { do: "column-row" };
    const spot = columnSpot(rows, to, pointer, null);
    return spot ? { do: "insert-column", spot } : NOTHING;
  }

  if (from.kind === "column") {
    const spot = columnSpot(rows, to, pointer, { columnId: from.columnId, rowId: from.rowId, line: from.line });
    return spot ? { do: "move-column", columnId: from.columnId, spot } : NOTHING;
  }

  if (from.kind !== "palette-block" && from.kind !== "block") return NOTHING;

  // A component dropped outside every column, on a row's edge, between rows or below the last, gets a row of its own.
  if (to.kind === "row" || to.kind === "canvas-end") {
    const rowIndex = dropRow(rows, to, after);
    if (from.kind === "palette-block") return { do: "add-block", type: from.type, part: from.part, columnId: null, index: END, rowIndex };
    return rowsFull ? NOTHING : { do: "block-row", blockId: from.blockId, rowIndex };
  }
  if (to.kind !== "column" && to.kind !== "block") return NOTHING;
  const columnId = to.columnId;
  const place = to.kind === "block" ? findBlock(rows, to.blockId) : null;
  if (from.kind === "palette-block") {
    return { do: "add-block", type: from.type, part: from.part, columnId, index: place ? place.index + (after ? 1 : 0) : END, lastColumn: columnId };
  }
  // In its own column a block takes the place of the one it is over; elsewhere it goes before or after it.
  const index = !place ? END : from.columnId === columnId ? place.index : place.index + (after ? 1 : 0);
  return { do: "move-block", blockId: from.blockId, columnId, index };
}
