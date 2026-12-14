/**
 * The builder's precision tools (D977), the parts that are arithmetic: a nudge that moves one part and nothing else, a part moved one
 * place, a part on a grid row moved or grown by a cell, several parts aligned and spaced evenly, the distances between two boxes, and
 * what a page weighs. The canvas measures; this decides. Pure, so `builder-precision.test.ts` holds every rule.
 */
import type { Size } from "./breakpoints";
import { columnsAsRow, pageParts, type PageBlock, type PageColumn, type PageRow, type Spacing } from "./page-content";
import { findBlock, linesOf, locateColumn, moveBlock, moveChild, moveColumn, moveRow, partOf, patchPart, type Styled } from "./page-rows";
import { areaOn, GRID_ROWS_MAX, GRID_TRACKS, SPACING_MAX, type GridArea, type TextAlign } from "./part-styles";
import { setAt, spacingAt, valueAt } from "./responsive";
import { textRoles, typographyPatch } from "./typography";

type Part = PageRow | PageColumn | PageBlock;

// ---------------------------------------------------------------------------
// Nudging
// ---------------------------------------------------------------------------

/** What an arrow key moves a part by: one pixel, ten with Shift (as in drawing programs). */
export const NUDGE = { step: 1, shift: 10 } as const;

/**
 * The spacing that moves a part `dx` to the right and `dy` down and leaves every other part where it is: the margin before it grows by
 * what the margin after it loses, so the room it takes in its column or row is the same. Null when a margin would pass the most a
 * margin may be (`SPACING_MAX`, either way).
 */
export function nudgedSpacing(current: Spacing, dx: number, dy: number): Spacing | null {
  const m = current.margin ?? { top: 0, right: 0, bottom: 0, left: 0 };
  const margin = { top: m.top + dy, right: m.right - dx, bottom: m.bottom - dy, left: m.left + dx };
  if (Object.values(margin).some((side) => Math.abs(side) > SPACING_MAX)) return null;
  const none = Object.values(margin).every((side) => side === 0);
  const next: Spacing = { ...(none ? {} : { margin }), ...(current.padding && { padding: current.padding }) };
  return next;
}

/** The components whose place in their column is their Position (`align`), so a margin sideways would fight it. */
const POSITIONED: ReadonlySet<string> = new Set(["image", "animation", "beforeAfter", "button", "dualButton", "site", "menu"]);

/** Why a nudge did nothing, for the canvas to say. */
export type NudgeRefusal = "limit" | "positioned" | "missing";

/**
 * A part nudged at a screen size: its spacing there changed as `nudgedSpacing()` says. A component placed in the middle or at the
 * right by its Position does not move sideways (its Position decides that), only up and down.
 */
export function nudgePart(rows: PageRow[], target: Styled, size: Size, dx: number, dy: number): { rows: PageRow[] } | { refused: NudgeRefusal } {
  const part = partOf(rows, target);
  if (!part) return { refused: "missing" };
  if (dx !== 0 && target.kind === "block" && POSITIONED.has((part as PageBlock).type)) {
    const align = valueAt(part as PageBlock & { align?: TextAlign }, "align", size);
    if (align === "center" || align === "right") return { refused: "positioned" };
  }
  const next = nudgedSpacing(spacingAt(part, size), dx, dy);
  if (!next) return { refused: "limit" };
  const style = next.margin || next.padding ? next : undefined;
  return { rows: patchPart(rows, target, setAt(part, size, { style }) as Partial<Part>) };
}

/** A column's area on its grid row at a size, moved by whole cells (`grow`: made wider or taller instead), kept on the grid. */
export function movedArea(area: GridArea, tracks: number, dx: number, dy: number, grow: boolean): GridArea {
  const on = areaOn(area, tracks);
  if (grow) {
    const w = Math.min(Math.max(1, on.w + dx), tracks - on.x + 1);
    const h = Math.min(Math.max(1, on.h + dy), GRID_ROWS_MAX - on.y + 1);
    return { ...on, w, h };
  }
  const x = Math.min(Math.max(1, on.x + dx), tracks - on.w + 1);
  const y = Math.min(Math.max(1, on.y + dy), GRID_ROWS_MAX - on.h + 1);
  return { ...on, x, y };
}

/** The grid row a column is placed on at a size, with its tracks there; null for a column on a line of columns. */
export function gridOf(rows: PageRow[], columnId: string, size: Size): { row: PageRow; tracks: number } | null {
  const row = rows.find((r) => r.columns.some((c) => c.id === columnId));
  const tracks = row ? (valueAt(row, "tracks", size) ?? row.tracks) : undefined;
  return row && tracks && tracks >= GRID_TRACKS.min ? { row, tracks } : null;
}

/**
 * A column on a grid row moved or grown by a cell at a size. `drawn` is where the canvas drew it, for a column the grid places in its
 * next free cell: the first move gives it that place of its own.
 */
export function nudgeGridColumn(rows: PageRow[], columnId: string, size: Size, dx: number, dy: number, grow: boolean, drawn: GridArea | null): PageRow[] | null {
  const grid = gridOf(rows, columnId, size);
  const column = grid?.row.columns.find((c) => c.id === columnId);
  if (!grid || !column) return null;
  const area = valueAt(column, "area", size) ?? drawn;
  if (!area) return null;
  const next = movedArea(area, grid.tracks, dx, dy, grow);
  if (next.x === area.x && next.y === area.y && next.w === area.w && next.h === area.h) return rows;
  return patchPart(rows, { kind: "column", id: columnId }, setAt(column, size, { area: next }) as Partial<Part>);
}

/**
 * Where a box lies on a grid, in cells, from the grid's drawn tracks (`getComputedStyle()` gives each in pixels): the first track its
 * start is in, and how many it spans.
 */
export function areaFromTracks(box: { start: number; end: number }, tracks: readonly number[], gap: number): { at: number; span: number } {
  let edge = 0;
  let at = tracks.length;
  let last = tracks.length;
  for (let i = 0; i < tracks.length; i++) {
    const end = edge + tracks[i];
    if (at === tracks.length && box.start < end - 0.5) at = i;
    if (box.end <= end + 0.5) {
      last = i;
      break;
    }
    edge = end + gap;
  }
  const first = Math.min(at, tracks.length - 1);
  return { at: first + 1, span: Math.max(1, Math.min(last, tracks.length - 1) - first + 1) };
}

// ---------------------------------------------------------------------------
// Moving one place
// ---------------------------------------------------------------------------

/**
 * A part moved one place (`by` is -1 or 1): a row among the page's rows, a component in its column (or in its answer or tab), a
 * column in its line. `moved` is false at the end it cannot pass.
 */
export function movePlace(rows: PageRow[], target: Styled, by: -1 | 1): { rows: PageRow[]; moved: boolean; place: number } {
  if (target.kind === "row") {
    const from = rows.findIndex((r) => r.id === target.id);
    const to = from + by;
    if (from < 0 || to < 0 || to >= rows.length) return { rows, moved: false, place: from + 1 };
    return { rows: moveRow(rows, target.id, to), moved: true, place: to + 1 };
  }
  if (target.kind === "block") {
    const found = findBlock(rows, target.id);
    if (!found) return { rows, moved: false, place: 0 };
    const to = found.index + by;
    const holder = found.parent ? null : (partOf(rows, { kind: "column", id: found.columnId }) as PageColumn | undefined);
    const count = holder ? holder.blocks.length : Number.POSITIVE_INFINITY;
    if (to < 0 || to >= count) return { rows, moved: false, place: found.index + 1 };
    const next = found.parent ? moveChild(rows, target.id, to) : moveBlock(rows, target.id, found.columnId, to);
    const after = findBlock(next, target.id);
    const moved = after !== null && after.index !== found.index;
    return { rows: moved ? next : rows, moved, place: (after?.index ?? found.index) + 1 };
  }
  const before = columnPlace(rows, target.id);
  if (!before) return { rows, moved: false, place: 0 };
  const to = before.index + by;
  if (to < 0 || to >= before.count) return { rows, moved: false, place: before.index + 1 };
  const next = moveColumn(rows, target.id, to);
  return { rows: next, moved: true, place: to + 1 };
}

/** A column's place in its line, and how many columns the line holds: a row's lines (D187) or a Columns component's (D294). */
function columnPlace(rows: PageRow[], columnId: string): { index: number; count: number } | null {
  const holders: PageRow[] = [...rows];
  for (const part of allParts(rows)) if ("type" in part && part.type === "columns") holders.push(columnsAsRow(part));
  for (const holder of holders) {
    const place = locateColumn(holder, columnId);
    if (place) return { index: place.index, count: linesOf(holder)[place.line].columns.length };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Several parts at once
// ---------------------------------------------------------------------------

/**
 * One part aligned at a size, the way its own settings align it: a picture, button, animation, logo or menu by its Position (`align`);
 * anything else by its text's alignment (the Text kind of its typography), which what it holds inherits. Null for a part whose text
 * has no alignment of its own.
 */
export function alignedPart(part: Part, size: Size, align: TextAlign): Partial<Part> | null {
  if ("type" in part && part.type !== "row" && POSITIONED.has(part.type)) return setAt(part as PageBlock, size, { align } as Partial<PageBlock>);
  const text = textRoles(part as { type?: string }).find((role) => role.role === "text");
  if (!text || text.align === false) return null;
  return typographyPatch(part, size, "text", "align", align) as Partial<Part>;
}

/** Several parts aligned at once; `count` says how many took it. */
export function alignParts(rows: PageRow[], targets: readonly Styled[], size: Size, align: TextAlign): { rows: PageRow[]; count: number } {
  let next = rows;
  let count = 0;
  for (const target of targets) {
    const part = partOf(next, target);
    const patch = part && alignedPart(part, size, align);
    if (!patch) continue;
    next = patchPart(next, target, patch);
    count++;
  }
  return { rows: next, count };
}

/**
 * How far each box moves so the spaces between them are equal, the first and last staying where they are (as drawing programs
 * spread three or more). `boxes` are one under another, in that order; the moves are whole pixels.
 */
export function evenOffsets(boxes: readonly { top: number; height: number }[]): number[] {
  if (boxes.length < 3) return boxes.map(() => 0);
  const first = boxes[0];
  const last = boxes[boxes.length - 1];
  const heights = boxes.reduce((sum, box) => sum + box.height, 0);
  const space = (last.top + last.height - first.top - heights) / (boxes.length - 1);
  let top = first.top;
  return boxes.map((box, i) => {
    const wanted = top;
    top += box.height + space;
    return i === 0 || i === boxes.length - 1 ? 0 : Math.round(wanted - box.top);
  });
}

// ---------------------------------------------------------------------------
// Distances
// ---------------------------------------------------------------------------

export type Box = { left: number; top: number; width: number; height: number };
/** A line the canvas draws between two edges, with its length in pixels. */
export type Gap = { x1: number; y1: number; x2: number; y2: number; value: number };

const right = (b: Box) => b.left + b.width;
const bottom = (b: Box) => b.top + b.height;
const contains = (outer: Box, inner: Box) =>
  outer.left <= inner.left + 0.5 && outer.top <= inner.top + 0.5 && right(outer) >= right(inner) - 0.5 && bottom(outer) >= bottom(inner) - 0.5;
/** Pixels to one decimal, as the canvas says them. */
export const px = (value: number) => Math.round(value * 10) / 10;

/** The four distances from a box to the inner edges of a box around it, drawn through its middle. */
function inside(inner: Box, outer: Box): Gap[] {
  const cx = inner.left + inner.width / 2;
  const cy = inner.top + inner.height / 2;
  return [
    { x1: cx, y1: outer.top, x2: cx, y2: inner.top, value: px(inner.top - outer.top) },
    { x1: cx, y1: bottom(inner), x2: cx, y2: bottom(outer), value: px(bottom(outer) - bottom(inner)) },
    { x1: outer.left, y1: cy, x2: inner.left, y2: cy, value: px(inner.left - outer.left) },
    { x1: right(inner), y1: cy, x2: right(outer), y2: cy, value: px(right(outer) - right(inner)) },
  ].filter((gap) => gap.value > 0);
}

/**
 * What holding Alt shows (as in drawing programs): from the chosen part to the one pointed at. One inside the other: the four
 * distances to the outer one's edges. Apart: the space between them across and down, drawn where they face each other (or from the
 * chosen one's middle). Overlapping: how far their edges are apart.
 */
export function distanceLines(from: Box, to: Box): Gap[] {
  if (contains(to, from)) return inside(from, to);
  if (contains(from, to)) return inside(to, from);
  const gaps: Gap[] = [];
  const overlapY = Math.max(from.top, to.top) < Math.min(bottom(from), bottom(to));
  const overlapX = Math.max(from.left, to.left) < Math.min(right(from), right(to));
  const midY = overlapY ? (Math.max(from.top, to.top) + Math.min(bottom(from), bottom(to))) / 2 : from.top + from.height / 2;
  const midX = overlapX ? (Math.max(from.left, to.left) + Math.min(right(from), right(to))) / 2 : from.left + from.width / 2;
  if (right(from) <= to.left) gaps.push({ x1: right(from), y1: midY, x2: to.left, y2: midY, value: px(to.left - right(from)) });
  else if (right(to) <= from.left) gaps.push({ x1: right(to), y1: midY, x2: from.left, y2: midY, value: px(from.left - right(to)) });
  if (bottom(from) <= to.top) gaps.push({ x1: midX, y1: bottom(from), x2: midX, y2: to.top, value: px(to.top - bottom(from)) });
  else if (bottom(to) <= from.top) gaps.push({ x1: midX, y1: bottom(to), x2: midX, y2: from.top, value: px(from.top - bottom(to)) });
  if (gaps.length > 0) return gaps.filter((gap) => gap.value > 0);
  // Overlapping: each pair of edges that differ.
  const edges: Gap[] = [
    { x1: midX, y1: Math.min(from.top, to.top), x2: midX, y2: Math.max(from.top, to.top), value: px(Math.abs(from.top - to.top)) },
    { x1: midX, y1: Math.min(bottom(from), bottom(to)), x2: midX, y2: Math.max(bottom(from), bottom(to)), value: px(Math.abs(bottom(from) - bottom(to))) },
    { x1: Math.min(from.left, to.left), y1: midY, x2: Math.max(from.left, to.left), y2: midY, value: px(Math.abs(from.left - to.left)) },
    { x1: Math.min(right(from), right(to)), y1: midY, x2: Math.max(right(from), right(to)), y2: midY, value: px(Math.abs(right(from) - right(to))) },
  ];
  return edges.filter((gap) => gap.value > 0);
}

/** A ruler's numbered marks: every `step` pixels from 0 to the length. */
export function rulerMarks(length: number, step = 100): number[] {
  const marks: number[] = [];
  for (let at = 0; at <= length; at += step) marks.push(at);
  return marks;
}

// ---------------------------------------------------------------------------
// Snapping (D983)
// ---------------------------------------------------------------------------

/** A line a dragged part lies on: across (`x`, a vertical line at `at`) or down (`y`), drawn from `from` to `to`. */
export type Guide = { axis: "x" | "y"; at: number; from: number; to: number };

/** How near, in pixels, a part's edge or middle comes to another's before it snaps there. */
export const SNAP_REACH = 6;

const linesX = (box: Box) => [box.left, box.left + box.width / 2, box.left + box.width];
const linesY = (box: Box) => [box.top, box.top + box.height / 2, box.top + box.height];

/** The move on one axis that brings one of `own` lines (moved by `by`) onto the nearest of `targets`, within `reach`; else `by`. */
function snapAxis(own: readonly number[], targets: readonly number[], by: number, reach: number): number {
  let best: number | null = null;
  for (const line of own) {
    for (const target of targets) {
      const gap = target - (line + by);
      if (Math.abs(gap) <= reach && (best === null || Math.abs(gap) < Math.abs(best))) best = gap;
    }
  }
  return best === null ? by : by + best;
}

/**
 * A part dragged by `dx` and `dy`, snapped to the parts around it (smart guides): on each axis, when one of its edges or its middle
 * comes within `reach` of another part's edge or middle, it goes there, the nearest line winning. `free` drags without snapping (Alt
 * held). `guides` are the lines it then lies on, each drawn across it and the part it lines up with. Pure.
 */
export function snapMove(box: Box, others: readonly Box[], dx: number, dy: number, { reach = SNAP_REACH, free = false } = {}): { dx: number; dy: number; guides: Guide[] } {
  const x = free ? dx : snapAxis(linesX(box), others.flatMap(linesX), dx, reach);
  const y = free ? dy : snapAxis(linesY(box), others.flatMap(linesY), dy, reach);
  const moved = { ...box, left: box.left + x, top: box.top + y };
  const guides = new Map<string, Guide>();
  const add = (axis: Guide["axis"], at: number, from: number, to: number) => {
    const key = `${axis}:${Math.round(at * 2) / 2}`;
    const now = guides.get(key);
    guides.set(key, now ? { ...now, from: Math.min(now.from, from), to: Math.max(now.to, to) } : { axis, at, from, to });
  };
  for (const other of others) {
    for (const line of linesX(moved)) {
      if (linesX(other).some((target) => Math.abs(target - line) < 0.5)) add("x", line, Math.min(moved.top, other.top), Math.max(moved.top + moved.height, other.top + other.height));
    }
    for (const line of linesY(moved)) {
      if (linesY(other).some((target) => Math.abs(target - line) < 0.5)) add("y", line, Math.min(moved.left, other.left), Math.max(moved.left + moved.width, other.left + other.width));
    }
  }
  return { dx: x, dy: y, guides: [...guides.values()] };
}

/** A drag kept straight (Shift held): only along the axis it has gone furthest on. */
export const straight = (dx: number, dy: number): [number, number] => (Math.abs(dx) >= Math.abs(dy) ? [dx, 0] : [0, dy]);

// ---------------------------------------------------------------------------
// A page's weight
// ---------------------------------------------------------------------------

/**
 * What the scripts an effect brings weigh, compressed as a visitor's browser receives them (Brotli of the built chunks, measured on the
 * build of 14 December 2026; the meter's grade, not a budget): the motion runtime and its scroll part, the click script (D966), the cursor
 * script (D968), Lottie's light player and Rive's player with its WebAssembly (D972). A Spline scene loads nothing until a visitor
 * presses it.
 */
export const EFFECT_SCRIPTS = {
  motion: 7_020,
  clicks: 849,
  cursor: 2_245,
  lottie: 40_118,
  rive: 354_679,
} as const;
export type EffectScript = keyof typeof EFFECT_SCRIPTS;

/** Every row, column and component of the page, those inside Columns components (D294), answers and tabs included. */
export const allParts = (rows: readonly PageRow[]): Part[] => pageParts([...rows]);

type Moving = { motion?: { click?: unknown; cursor?: unknown } };

/** The effect scripts a page loads, as the site decides (`initPage()`): motion where `motionUsed`, a click, a cursor, an animation file. */
export function effectsUsed(rows: readonly PageRow[], motionUsed: boolean, siteCursor: boolean): EffectScript[] {
  const parts = allParts(rows);
  const used = new Set<EffectScript>();
  if (motionUsed) used.add("motion");
  if (parts.some((part) => (part as Moving).motion?.click)) used.add("clicks").add("motion");
  if (siteCursor || parts.some((part) => (part as Moving).motion?.cursor)) used.add("cursor").add("motion");
  for (const file of animationFiles(rows)) used.add(file.kind);
  return (Object.keys(EFFECT_SCRIPTS) as EffectScript[]).filter((key) => used.has(key));
}

/** The Lottie and Rive files of the page's Animation components (D972), with the component each is in. */
export function animationFiles(rows: readonly PageRow[]): { url: string; kind: "lottie" | "rive"; blockId: string }[] {
  const files: { url: string; kind: "lottie" | "rive"; blockId: string }[] = [];
  for (const part of allParts(rows)) {
    if (!("type" in part) || part.type !== "animation") continue;
    const vector = (part as { vector?: { kind?: string; url?: string } | null }).vector;
    if (vector?.url && (vector.kind === "lottie" || vector.kind === "rive")) files.push({ url: vector.url, kind: vector.kind, blockId: part.id });
  }
  return files;
}

/**
 * How heavy a page is for a visitor, by what it loads in all (decimal megabytes, as files are counted): light to 1 MB, fair to 3 MB
 * (about what a page on the web weighs), heavy above.
 */
export const WEIGHT_LIMITS = { light: 1_000_000, fair: 3_000_000 } as const;
export type WeightGrade = "light" | "fair" | "heavy";
export const weightGrade = (bytes: number): WeightGrade => (bytes <= WEIGHT_LIMITS.light ? "light" : bytes <= WEIGHT_LIMITS.fair ? "fair" : "heavy");

/**
 * The file a browser takes from a `srcset` of widths for a box `needed` device pixels wide: the narrowest that is wide enough, else the
 * widest. Null for a `srcset` with no widths.
 */
export function fromSrcset(srcset: string, needed: number): string | null {
  const candidates = srcset
    .split(/,\s+/)
    .map((entry) => /^(\S+)\s+(\d+)w$/.exec(entry.trim()))
    .filter((match): match is RegExpExecArray => match !== null)
    .map((match) => ({ url: match[1], width: Number(match[2]) }))
    .sort((a, b) => a.width - b.width);
  if (candidates.length === 0) return null;
  return (candidates.find((c) => c.width >= needed) ?? candidates[candidates.length - 1]).url;
}
