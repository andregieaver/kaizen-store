/**
 * The builder's clipboard (D980): a row, column or component copied or cut with Ctrl or ⌘ + C or X, and put back with Ctrl or ⌘ + V
 * after the part chosen, on this page or any other the same person opens in the builder (a store's, or Kaizena Flow's own). It is kept
 * in the browser (`localStorage`), never on the server and never in the system's clipboard, so copying words while writing is untouched.
 * Pure but for `keepClip()` and `keptClip()`, which write and read the browser's storage: the builder's keys (`builder-precision.tsx`)
 * and its part menu go through these.
 */

import { dropProblem, findDualPart, type DualPart } from "./dual-page";
import { withoutUses } from "./global-parts";
import { ROWS_MAX, pageRowSchema, pageColumnSchema, pageBlockSchema, type PageBlock, type PageColumn, type PageRow, type PageType } from "./page-content";
import { findLayer, pageLayers } from "./builder-layers";
import { lockProblem } from "./content-lock";
import {
  copyBlock,
  copyColumn,
  copyRow,
  findBlock,
  findHolder,
  htmlIds,
  insertBlock,
  insertChild,
  insertColumnAt,
  insertRow,
  linesOf,
  locateColumn,
  newRow,
  partsIn,
  relinkClicks,
  type ColumnSpot,
  type NewId,
  type Styled,
} from "./page-rows";

/** Where the clip is kept in the browser. */
export const CLIP_KEY = "kaizen:builder-clip";

/** A part copied or cut: whose page it came from (a store's id, or null for Kaizena Flow's), which page, and whether it was cut. */
export type Clip = { v: 1; owner: string | null; page: string | null; cut: boolean; part: DualPart };

/** The clip for a part on the page, or null where it is not there. */
export function clipOf(rows: PageRow[], target: Styled, from: { owner: string | null; page: string | null }, cut = false): Clip | null {
  const part = findDualPart(rows, target.kind, target.id);
  return part ? { v: 1, owner: from.owner, page: from.page, cut, part } : null;
}

/**
 * A clip read back from the browser: null where there is none, or it is not one this builder wrote (another version's, or changed by
 * hand). The part is read by the page's own schema, so what is pasted is what a save would take.
 */
export function readClip(text: string | null): Clip | null {
  if (!text) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object") return null;
  const clip = raw as Partial<Clip>;
  if (clip.v !== 1 || !clip.part || typeof clip.part !== "object") return null;
  const owner = typeof clip.owner === "string" ? clip.owner : null;
  const page = typeof clip.page === "string" ? clip.page : null;
  const schema = clip.part.kind === "row" ? pageRowSchema : clip.part.kind === "column" ? pageColumnSchema : clip.part.kind === "block" ? pageBlockSchema : null;
  const read = schema?.safeParse(clip.part.content);
  if (!read?.success) return null;
  return { v: 1, owner, page, cut: clip.cut === true, part: { kind: clip.part.kind, content: read.data } as DualPart };
}

/** Keeps a clip in this browser; false where the browser refuses (its storage full or switched off). */
export function keepClip(clip: Clip): boolean {
  try {
    window.localStorage.setItem(CLIP_KEY, JSON.stringify(clip));
    return true;
  } catch {
    return false;
  }
}

/** The clip kept in this browser, or null. */
export function keptClip(): Clip | null {
  try {
    return readClip(window.localStorage.getItem(CLIP_KEY));
  } catch {
    return null;
  }
}

/** Why a paste did nothing: nothing chosen to paste beside is never one (it goes to the end of the page). */
export type PasteRefusal = "rows" | "columns" | "panel" | "problem";

export type PasteResult = { rows: PageRow[]; id: string } | { refused: PasteRefusal; problem?: string };

/** Whether any of a part's ids are on the page. */
const onPage = (rows: PageRow[], part: DualPart) => {
  const ids = new Set(rows.flatMap((row) => partsIn(row).map((each) => each.id)));
  return partsIn(part.content).some((each) => ids.has(each.id));
};

/**
 * The clip as it goes on this page: a cut part put back on its own page keeps its ids, so it is a move and its translations stay; any
 * other paste is a copy with new ids throughout (clicks inside it act on the copy's parts, D966). Pasted on another owner's page, its uses
 * of globals (D98) become plain parts, since that owner does not have those globals.
 */
function prepared(rows: PageRow[], clip: Clip, to: { owner: string | null; page: string | null }, newId: NewId): DualPart {
  const own = clip.owner === to.owner;
  const kind = clip.part.kind;
  const part = (own ? clip.part : { kind, content: withoutUses(kind, clip.part.content) }) as DualPart;
  if (clip.cut && clip.page !== null && clip.page === to.page && !onPage(rows, part)) return part;
  const taken = htmlIds(rows);
  if (part.kind === "row") return { kind: "row", content: relinkClicks(part.content, copyRow(part.content, newId, taken)) };
  if (part.kind === "column") return { kind: "column", content: relinkClicks(part.content, copyColumn(part.content, newId, taken)) };
  return { kind: "block", content: relinkClicks(part.content, copyBlock(part.content, newId, taken)) };
}

/** The top-level row that holds a part (itself, when it is one), and its place. */
function rowHolding(rows: PageRow[], id: string): number {
  return rows.findIndex((row) => partsIn(row).some((each) => each.id === id));
}

/** Whether the page holds a part with this id. */
const hasPart = (rows: PageRow[], id: string) => rows.some((row) => partsIn(row).some((each) => each.id === id));

/** A row of one column holding a component, or a column, for a part pasted where only a row can go. */
function asRow(part: DualPart, newId: NewId): PageRow {
  if (part.kind === "row") return part.content;
  const row = newRow("1", newId);
  const column: PageColumn = part.kind === "column" ? part.content : { ...row.columns[0], blocks: [part.content] };
  return { ...row, columns: [column] };
}

/** The spot just after a column, in its line of its row or Columns component. */
function spotAfter(rows: PageRow[], columnId: string): ColumnSpot | null {
  const layer = findLayer(pageLayers(rows), columnId);
  const holderId = layer?.at && "holder" in layer.at ? layer.at.holder : null;
  const holder = holderId ? findHolder(rows, holderId) : undefined;
  const place = holder ? locateColumn(holder, columnId) : null;
  return holder && place ? { rowId: holder.id, line: place.line, index: place.index + 1 } : null;
}

/**
 * The page with the clip pasted after the part chosen (`at`), or at the page's end with none chosen:
 * - a row goes after the row that holds the part chosen;
 * - a column goes after the column chosen (or the one holding the component chosen) in its line, or at the end of the row chosen;
 * - a component goes after the component chosen (in its panel, when it is in one), at the end of the column chosen, or in a row of its
 *   own after the row chosen.
 * Each is refused, with the page unchanged, where the page could not take it: a page's `ROWS_MAX` rows, a line's six columns, a panel's
 * own limits, or what the page's owner and kind may not hold (`dropProblem()`, as a save asks).
 */
export function pasteClip(
  rows: PageRow[],
  clip: Clip,
  at: Styled | null,
  to: { owner: string | null; page: string | null; kind: PageType },
  newId: NewId,
): PasteResult {
  const problem = dropProblem(to.owner, to.kind, clip.part);
  if (problem) return { refused: "problem", problem };
  const done = placed(rows, clip, at, to, newId);
  // A page holds one lock line (D974): a second gate, or its email box out of it, is refused as a save would refuse it.
  const lock = "rows" in done && !lockProblem(rows) ? lockProblem(done.rows) : null;
  return lock ? { refused: "problem", problem: lock } : done;
}

function placed(rows: PageRow[], clip: Clip, at: Styled | null, to: { owner: string | null; page: string | null }, newId: NewId): PasteResult {
  const part = prepared(rows, clip, to, newId);
  const id = part.content.id;
  const asNewRow = (index: number): PasteResult => (rows.length >= ROWS_MAX ? { refused: "rows" } : { rows: insertRow(rows, asRow(part, newId), index), id });
  const held = at ? rowHolding(rows, at.id) : -1;
  if (!at || held < 0) return asNewRow(rows.length);
  if (part.kind === "row") return asNewRow(held + 1);

  if (part.kind === "column") {
    const columnId = at.kind === "column" ? at.id : at.kind === "block" ? (findBlock(rows, at.id)?.columnId ?? null) : null;
    let spot = columnId ? spotAfter(rows, columnId) : null;
    if (!spot) {
      const lines = linesOf(rows[held]);
      const last = lines.length - 1;
      spot = { rowId: rows[held].id, line: last, index: lines[last].columns.length };
    }
    const next = insertColumnAt(rows, spot, part.content);
    return hasPart(next, id) ? { rows: next, id } : { refused: "columns" };
  }

  const block = part.content as PageBlock;
  if (at.kind === "block") {
    const place = findBlock(rows, at.id);
    if (!place) return asNewRow(held + 1);
    const next = place.parent ? insertChild(rows, place.parent, block, place.index + 1) : insertBlock(rows, place.columnId, block, place.index + 1);
    return hasPart(next, id) ? { rows: next, id } : { refused: "panel" };
  }
  if (at.kind === "column") {
    const next = insertBlock(rows, at.id, block, Number.MAX_SAFE_INTEGER);
    if (hasPart(next, id)) return { rows: next, id };
  }
  return asNewRow(held + 1);
}
