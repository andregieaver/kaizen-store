/**
 * Layers (D978): the page as a tree of its rows, their columns and the components in them, at every depth (a Columns component's
 * columns, the components in an FAQ's, accordion's or tabs' panels), and where a layer dragged in the tree lands. Pure: the builder's
 * sidebar draws the tree (`builder-layers.tsx`) and carries the move out with the same functions the canvas's drops use.
 */
import { blockText, columnsAsRow, holdsPanels, ROWS_MAX, type BlockType, type PageBlock, type PageColumn, type PageRow, type PartBase } from "./page-content";
import { findBlock, findHolder, insertRow, linesOf, locateColumn, moveBlock, moveColumnAt, moveRow, newRow, removeBlock, type ColumnSpot, type NewId } from "./page-rows";

export type LayerKind = "row" | "column" | "block";

export type Layer = {
  kind: LayerKind;
  id: string;
  /** Its place among its own (1 for the first), which names it where it has no name of its own: Row 2, Column 1. */
  n: number;
  /** A component's kind. */
  type?: BlockType;
  /** A component's first words, a picture's description: what tells two of one kind apart. */
  words: string;
  /** The name it was given (`layerName`); empty where it has none. */
  own: string;
  /** Hidden from every visitor (`visibility.show` is never). */
  hidden: boolean;
  /** Shown only to some visitors (signed in, signed out, its conditions) or left out at some screen sizes. */
  some: boolean;
  /** A use of a global part (D98), or the page's own part inside one. */
  mark: "global" | "local" | null;
  /** A row that opens as a popup (D121). */
  modal: boolean;
  /** Where it is, for a move: a row's index, a column's holder (a row or a Columns component) and line, a component's column. */
  at: { holder: string; line: number } | { column: string } | null;
  /** In a panel of an FAQ, accordion or tabs (D208): it moves within its panel only, with the keys, not by dragging. */
  inPanel: boolean;
  children: Layer[];
};

/** How many characters of a component's words a layer shows. */
const WORDS = 48;

const words = (text: string) => {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > WORDS ? `${flat.slice(0, WORDS - 1)}…` : flat;
};

function layerOf(part: PartBase, kind: LayerKind, id: string, n: number): Omit<Layer, "at" | "inPanel" | "children" | "words"> {
  const show = part.visibility?.show;
  return {
    kind,
    id,
    n,
    own: part.layerName ?? "",
    hidden: show === "never",
    some: (show !== undefined && show !== "never" && show !== "always") || (part.visibility?.hideAt?.length ?? 0) > 0,
    mark: part.global ? "global" : part.local ? "local" : null,
    modal: false,
  };
}

function columnLayers(holder: PageRow): Layer[] {
  let n = 0;
  return linesOf(holder).flatMap((line, lineIndex) =>
    line.columns.map((column) => ({
      ...layerOf(column, "column", column.id, ++n),
      words: "",
      at: { holder: holder.id, line: lineIndex },
      inPanel: false,
      children: blockLayers(column, false),
    })),
  );
}

function blockLayers(column: PageColumn | { id: string; blocks: PageBlock[] }, inPanel: boolean): Layer[] {
  return column.blocks.map((block, index) => ({
    ...layerOf(block, "block", block.id, index + 1),
    type: block.type,
    words: words(blockText(block)),
    at: { column: column.id },
    inPanel,
    children:
      block.type === "columns"
        ? columnLayers(columnsAsRow(block))
        : holdsPanels(block)
          ? block.items.flatMap((item) => blockLayers({ id: item.id, blocks: item.blocks ?? [] }, true))
          : [],
  }));
}

/** The page's layers, in page order: each row with its columns (line by line) and their components. */
export function pageLayers(rows: PageRow[]): Layer[] {
  return rows.map((row, index) => ({
    ...layerOf(row, "row", row.id, index + 1),
    modal: Boolean(row.modal),
    words: "",
    at: null,
    inPanel: false,
    children: columnLayers(row),
  }));
}

/** Every layer, in the order the tree shows them, each with its parent's id (null for a row). */
export function flatLayers(layers: Layer[], parent: string | null = null): { layer: Layer; parent: string | null; depth: number }[] {
  return layers.flatMap((layer) => [{ layer, parent, depth: 0 }, ...flatLayers(layer.children, layer.id).map((each) => ({ ...each, depth: each.depth + 1 }))]);
}

/** The layer with this id, anywhere in the tree. */
export function findLayer(layers: Layer[], id: string): Layer | null {
  for (const layer of layers) {
    if (layer.id === id) return layer;
    const inner = findLayer(layer.children, id);
    if (inner) return inner;
  }
  return null;
}

/** The ids of the layers that hold this one, outermost first (to open the tree down to it). */
export function layerPath(layers: Layer[], id: string): string[] {
  for (const layer of layers) {
    if (layer.id === id) return [];
    const inner = layerPath(layer.children, id);
    if (inner.length > 0 || findLayer(layer.children, id)) return [layer.id, ...inner];
  }
  return [];
}

/** Where a layer is dropped on another: above it, below it, or into it (a component into a column, a column into a row). */
export type LayerSpot = "before" | "after" | "inside";

/** A move the tree makes. */
export type LayerMove =
  | { do: "row"; rowId: string; index: number }
  | { do: "column"; columnId: string; spot: ColumnSpot }
  | { do: "block"; blockId: string; columnId: string; index: number }
  /** A component taken out of its column into a row of its own, at this place among the rows. */
  | { do: "block-row"; blockId: string; rowIndex: number };

/** The spots a layer of one kind can be dropped at on a layer of another; none where it cannot go there. */
export function layerSpots(from: Layer, to: Layer): readonly LayerSpot[] {
  if (from.inPanel || to.inPanel || from.id === to.id || findLayer(from.children, to.id)) return [];
  if (from.kind === "row") return to.kind === "row" ? ["before", "after"] : [];
  if (from.kind === "column") {
    if (to.kind === "column") return ["before", "after"];
    // Into a row, or a Columns component: last in its last line.
    return to.kind === "row" || to.type === "columns" ? ["inside"] : [];
  }
  if (to.kind === "block") return ["before", "after"];
  if (to.kind === "column") return ["inside"];
  // Between rows: a row of its own.
  return ["before", "after"];
}

/**
 * What dropping `from` at `spot` of `to` does on the page as it is, or null where it does nothing (it cannot go there, or it is
 * already there). Places are counted with the moved part taken out, as `moveRow`, `moveColumnAt` and `moveBlock` count them.
 */
export function layerDrop(rows: PageRow[], from: Layer, to: Layer, spot: LayerSpot): LayerMove | null {
  if (!layerSpots(from, to).includes(spot)) return null;
  const after = spot === "after" ? 1 : 0;
  if (from.kind === "row") {
    const without = rows.filter((row) => row.id !== from.id);
    const index = without.findIndex((row) => row.id === to.id) + after;
    return index === rows.findIndex((row) => row.id === from.id) ? null : { do: "row", rowId: from.id, index };
  }
  if (from.kind === "column") {
    const holderId = to.kind === "column" && to.at && "holder" in to.at ? to.at.holder : to.id;
    const holder = findHolder(rows, holderId);
    if (!holder) return null;
    if (spot === "inside") {
      const lines = linesOf(holder);
      const last = lines.length - 1;
      return { do: "column", columnId: from.id, spot: { rowId: holder.id, line: last, index: lines[last].columns.filter((c) => c.id !== from.id).length } };
    }
    const place = locateColumn(holder, to.id);
    if (!place) return null;
    const line = linesOf(holder)[place.line].columns.filter((c) => c.id !== from.id);
    const index = line.findIndex((c) => c.id === to.id) + after;
    const own = from.at && "holder" in from.at && from.at.holder === holder.id && from.at.line === place.line ? locateColumn(holder, from.id) : null;
    return own && own.index === index ? null : { do: "column", columnId: from.id, spot: { rowId: holder.id, line: place.line, index } };
  }
  // A component.
  if (to.kind === "row") {
    if (rows.length >= ROWS_MAX) return null;
    return { do: "block-row", blockId: from.id, rowIndex: rows.findIndex((row) => row.id === to.id) + after };
  }
  const place = findBlock(rows, from.id);
  if (!place) return null;
  if (to.kind === "column") {
    const count = columnBlocks(rows, to.id).filter((b) => b.id !== from.id).length;
    return place.columnId === to.id && place.index === count ? null : { do: "block", blockId: from.id, columnId: to.id, index: count };
  }
  const target = findBlock(rows, to.id);
  if (!target) return null;
  const index = columnBlocks(rows, target.columnId).filter((b) => b.id !== from.id).findIndex((b) => b.id === to.id) + after;
  return place.columnId === target.columnId && place.index === index ? null : { do: "block", blockId: from.id, columnId: target.columnId, index };
}

/** A column's components, wherever the column is (a row's, or a Columns component's). */
function columnBlocks(rows: PageRow[], columnId: string): PageBlock[] {
  for (const holder of holders(rows)) {
    for (const line of linesOf(holder)) {
      const column = line.columns.find((c) => c.id === columnId);
      if (column) return column.blocks;
    }
  }
  return [];
}

/** The page's rows and every Columns component, as rows. */
function holders(rows: PageRow[]): PageRow[] {
  const found: PageRow[] = [];
  const walk = (blocks: PageBlock[]) => {
    for (const block of blocks) {
      if (block.type === "columns") {
        found.push(columnsAsRow(block));
        for (const column of block.columns) walk(column.blocks);
      } else if (holdsPanels(block)) {
        for (const item of block.items) walk(item.blocks ?? []);
      }
    }
  };
  for (const row of rows) {
    found.push(row);
    for (const line of linesOf(row)) for (const column of line.columns) walk(column.blocks);
  }
  return found;
}

/** The page with a tree's move made, by the canvas's own functions. */
export function applyLayerMove(rows: PageRow[], move: LayerMove, id: NewId): PageRow[] {
  switch (move.do) {
    case "row":
      return moveRow(rows, move.rowId, move.index);
    case "column":
      return moveColumnAt(rows, move.columnId, move.spot);
    case "block":
      return moveBlock(rows, move.blockId, move.columnId, move.index);
    case "block-row": {
      const place = findBlock(rows, move.blockId);
      if (!place || place.parent) return rows;
      const row = newRow("1", id);
      row.columns[0].blocks.push(place.block);
      // The row's place is counted among the rows as they are; taking the component out can leave its own row empty, which stays.
      return insertRow(removeBlock(rows, move.blockId), row, move.rowIndex);
    }
  }
}
