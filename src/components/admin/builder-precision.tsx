"use client";

import { AlignCenter, AlignLeft, AlignRight, AlignVerticalDistributeCenter, Gauge, Move, SquareStack, X } from "lucide-react";
import { useEffect, useId, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { createPortal } from "react-dom";

import { countWords, fillWords } from "@/lib/admin-fill";
import type { Breakpoints, Size } from "@/lib/breakpoints";
import {
  alignParts,
  animationFiles,
  areaFromTracks,
  distanceLines,
  effectsUsed,
  EFFECT_SCRIPTS,
  evenOffsets,
  fromSrcset,
  gridOf,
  movePlace,
  NUDGE,
  nudgeGridColumn,
  nudgePart,
  rulerMarks,
  snapMove,
  straight,
  weightGrade,
  type Box,
  type Guide,
  type EffectScript,
  type Gap,
} from "@/lib/builder-precision";
import { fontCssHref, siteFontFamilies } from "@/lib/fonts";
import type { SiteFonts } from "@/lib/fonts-schema";
import { formatBytes } from "@/lib/image-size";
import { rowsUseJsMotion } from "@/lib/motion-attrs";
import { pageFonts, type PageRow, type PageType } from "@/lib/page-content";
import { canDuplicateColumn, duplicateBlock, duplicateColumn, duplicateRow, findBlock, removeBlock, removeColumn, removeRow, type NewId, type Styled } from "@/lib/page-rows";
import { clipOf, keepClip, keptClip, pasteClip } from "@/lib/part-clip";
import { SPACING_MAX, type GridArea, type TextAlign } from "@/lib/part-styles";

import { useAdminText } from "./admin-text";

/**
 * The builder's precision tools (D977), loaded at the first sign they are wanted (`lazy/builder-precision.tsx`); Measure's switch is
 * `builder-measure-toggle.tsx`: rulers and sizes on the canvas while Measure is on, distances while Alt is held, arrow keys that
 * nudge the part that has the focus, Shift + click to choose several parts and align or space them, and the page's weight in the Checks
 * tab. The arithmetic is `src/lib/builder-precision.ts`; this measures the canvas and draws over it. Every change goes through the
 * builder's `onRows`, so Undo takes it back. The clipboard's keys (D980, `src/lib/part-clip.ts`) are here too: copy, cut, paste,
 * duplicate and delete the part with the focus, and Esc to the part around it.
 */

type Kind = Styled["kind"];

/**
 * The overlay's colours, inline rather than as utility classes: they are the builder's alone, and a class no other part uses joins the
 * stylesheet every store page loads (`e2e/performance.spec.ts`).
 */
/**
 * Where the top ruler sits above the page: in a lane of its own, above the first row's tools (the row's box reaches 16 px past the
 * page and its tools are 28 px tall over that), 4 px clear of them. The canvas gives it that room while Measure is on (`measuring` in
 * page-builder.tsx), screen marks included, which stand 12 px above the ruler.
 */
const RULER_TOP = -(16 + 28 + 4 + 18);
const INK = { rule:"#a1a1aa", ruleText: "#52525b", screen: "#8b5cf6", screenText: "#7c3aed", size: "#3b82f6", sizeFill: "rgb(59 130 246 / 0.25)", picked: "#d946ef", gap: "#ef4444", guide: "#ec4899" };
const PART = "[data-builder-item]";

/** A part taken off the page, as its tools' Delete takes it (a row's only column takes its row with it). */
const without = (rows: PageRow[], target: Styled): PageRow[] =>
  target.kind === "row" ? removeRow(rows, target.id) : target.kind === "column" ? removeColumn(rows, target.id) : removeBlock(rows, target.id);

/** The part duplicated beside itself, or null where its menu offers no Duplicate: a lock's gate row, a column its line has no room for, a component in an answer. */
function duplicated(rows: PageRow[], target: Styled, newId: NewId): PageRow[] | null {
  if (target.kind === "row") return rows.find((row) => row.id === target.id)?.gate ? null : duplicateRow(rows, target.id, newId);
  if (target.kind === "column") return canDuplicateColumn(rows, target.id) ? duplicateColumn(rows, target.id, newId) : null;
  return findBlock(rows, target.id)?.parent ? null : duplicateBlock(rows, target.id, newId);
}

/** The part around a part on the canvas (a row's column, a column's row), or null at the page's top. */
const outerOf = (element: HTMLElement, root: HTMLElement): HTMLElement | null => {
  const outer = element.parentElement?.closest<HTMLElement>(PART) ?? null;
  return outer && root.contains(outer) ? outer : null;
};

/** A part's element on the canvas, and the box the site draws for it (inside the band the builder points with). */
const elementIn = (container: HTMLElement, id: string) => container.querySelector<HTMLElement>(`[data-builder-id="${CSS.escape(id)}"]`);
const drawnOf = (element: HTMLElement) => element.querySelector<HTMLElement>(":scope > [data-builder-box]") ?? element;
const targetOf = (element: HTMLElement): Styled => ({ kind: element.dataset.builderItem as Kind, id: element.dataset.builderId ?? "" });

/** Draws a part shifted while it is dragged (D983), found by its id; none takes the shift away. */
function shift(container: HTMLElement | null, id: string, by: [number, number] | null) {
  const element = container ? elementIn(container, id) : null;
  if (element) element.style.translate = by ? `${by[0]}px ${by[1]}px` : "";
}

/** A box in the page's own pixels: the canvas's zoom (responsive mode) taken out. */
function boxIn(element: Element, base: DOMRect, zoom: number): Box {
  const r = element.getBoundingClientRect();
  return { left: (r.left - base.left) / zoom, top: (r.top - base.top) / zoom, width: r.width / zoom, height: r.height / zoom };
}

/** A part being dragged by its move handle (D983). */
type Moving = { target: Styled; origin: Box; others: Box[]; sideways: boolean; x: number; y: number; dx: number; dy: number; guides: Guide[] };

const ARROWS: Record<string, { dx: number; dy: number; way: "up" | "down" | "left" | "right" }> = {
  ArrowUp: { dx: 0, dy: -1, way: "up" },
  ArrowDown: { dx: 0, dy: 1, way: "down" },
  ArrowLeft: { dx: -1, dy: 0, way: "left" },
  ArrowRight: { dx: 1, dy: 0, way: "right" },
};

/** Where the grid drew a column the grid places itself: its cells, read from the grid's tracks. */
function drawnArea(element: HTMLElement, zoom: number): GridArea | null {
  let item: HTMLElement | null = element;
  let grid = element.parentElement;
  while (grid && getComputedStyle(grid).display !== "grid") {
    item = grid;
    grid = grid.parentElement;
  }
  if (!grid || !item) return null;
  const style = getComputedStyle(grid);
  const tracks = (value: string) => value.split(/\s+/).map((t) => Number.parseFloat(t)).filter((t) => Number.isFinite(t));
  const columns = tracks(style.gridTemplateColumns);
  const rowTracks = tracks(style.gridTemplateRows);
  if (columns.length === 0 || rowTracks.length === 0) return null;
  const g = grid.getBoundingClientRect();
  const r = item.getBoundingClientRect();
  const left = (r.left - g.left) / zoom - Number.parseFloat(style.paddingLeft);
  const top = (r.top - g.top) / zoom - Number.parseFloat(style.paddingTop);
  const x = areaFromTracks({ start: left, end: left + r.width / zoom }, columns, Number.parseFloat(style.columnGap) || 0);
  const y = areaFromTracks({ start: top, end: top + r.height / zoom }, rowTracks, Number.parseFloat(style.rowGap) || 0);
  return { x: x.at, y: y.at, w: x.span, h: y.span };
}

export type PrecisionProps = {
  /** The element around the canvas (the builder's `canvasRef`). */
  canvas: RefObject<HTMLDivElement | null>;
  /** The page's own rows, and the builder's change to them (one Undo step per run of presses). */
  rows: PageRow[];
  onRows: (update: (rows: PageRow[]) => PageRow[]) => void;
  /** The screen size edited, and the canvas's zoom at it (1 without responsive mode). */
  size: Size;
  zoom: number;
  breakpoints: Breakpoints;
  measure: boolean;
  /** Its keys work here: false on the page of a dual pair not being edited. */
  active: boolean;
  /** Something is being dragged: nothing is drawn over the canvas meanwhile. */
  dragging: boolean;
  /** Where the Checks tab keeps the page's weight while it is open, and the site's fonts, which it counts. */
  weightSlot: HTMLElement | null;
  siteFonts: SiteFonts;
  /** Whose page this is, which page and its kind (what a paste is checked against), and the builder's ids (D980). */
  clipTo: { owner: string | null; page: string | null; kind: PageType };
  newId: NewId;
  /** Opens the first chosen part's settings with the others edited together (D982): each change there is made to them all. */
  onTogether: (first: Styled, others: Styled[]) => void;
};

export function PrecisionLayer({ canvas, rows, onRows, size, zoom, breakpoints, measure, active, dragging, weightSlot, siteFonts, clipTo, newId, onTogether }: PrecisionProps) {
  const w = useAdminText("builder").precision;
  const cw = useAdminText("builderPanel").clip;
  const tw = useAdminText("builderPanel").together;
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  // The part with the focus when the tools came (they load on the canvas's first focus).
  const [focused, setFocused] = useState<string | null>(() => {
    const now = document.activeElement as HTMLElement | null;
    return now?.matches?.(PART) ? (now.dataset.builderId ?? null) : null;
  });
  const [alt, setAlt] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [said, setSaid] = useState("");
  const [, setTick] = useState(0);
  // A part dragged by its move handle (D983): where it started, the boxes it can snap to, and where it is now.
  const [moving, setMoving] = useState<Moving | null>(null);
  const sw = useAdminText("builderPanel").snap;

  // The canvas is drawn again when its screen size or the motion preview changes: its page is found again each time.
  useEffect(() => {
    const root = canvas.current;
    if (!root) return;
    const find = () => setContainer(root.querySelector<HTMLElement>("[data-builder-page]"));
    const observer = new MutationObserver(find);
    observer.observe(root, { childList: true, subtree: true });
    const frame = window.requestAnimationFrame(find);
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(frame);
    };
  }, [canvas]);

  // What is drawn follows the page's layout: a picture that loads or a font that arrives moves the boxes.
  useEffect(() => {
    if (!container) return;
    const observer = new ResizeObserver(() => setTick((n) => n + 1));
    observer.observe(container);
    return () => observer.disconnect();
  }, [container]);

  // What is said goes after a moment; a screen reader has read it by then.
  useEffect(() => {
    if (!said) return;
    const timer = window.setTimeout(() => setSaid(""), 2500);
    return () => window.clearTimeout(timer);
  }, [said]);

  const watching = measure || alt;
  // The part under the pointer, while there is something to draw for it.
  useEffect(() => {
    const root = canvas.current;
    if (!root || !watching) return;
    const onMove = (event: PointerEvent) => {
      if (event.altKey !== alt) setAlt(event.altKey);
      const part = (event.target as Element).closest?.<HTMLElement>(PART);
      setHovered(part && root.contains(part) ? (part.dataset.builderId ?? null) : null);
    };
    const onLeave = () => setHovered(null);
    root.addEventListener("pointermove", onMove, { passive: true });
    root.addEventListener("pointerleave", onLeave);
    return () => {
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerleave", onLeave);
    };
  }, [canvas, watching, alt]);

  // The part with the focus is the one distances are measured from, and the one the arrow keys move.
  useEffect(() => {
    const root = canvas.current;
    if (!root) return;
    const onFocus = (event: FocusEvent) => {
      const target = event.target as HTMLElement;
      setFocused(target.matches?.(PART) ? (target.dataset.builderId ?? null) : null);
    };
    const onBlur = (event: FocusEvent) => {
      if (!root.contains(event.relatedTarget as Node | null)) setFocused(null);
    };
    root.addEventListener("focusin", onFocus);
    root.addEventListener("focusout", onBlur);
    return () => {
      root.removeEventListener("focusin", onFocus);
      root.removeEventListener("focusout", onBlur);
    };
  }, [canvas]);

  // Alt shows the distances while it is held (Shift + R, which switches Measure, is the builder's own: it works before these load).
  useEffect(() => {
    if (!active) return;
    const down = (event: KeyboardEvent) => {
      if (event.key === "Alt") setAlt(true);
    };
    const up = (event: KeyboardEvent) => {
      if (event.key === "Alt") setAlt(false);
    };
    const away = () => setAlt(false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", away);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", away);
    };
  }, [active]);

  // Esc puts a part being dragged back where it was (D983).
  useEffect(() => {
    if (!moving) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      shift(container, moving.target.id, null);
      setMoving(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [moving, container]);

  // The arrow keys on a part, Shift + Space to choose it, and the clipboard's keys (D980).
  useEffect(() => {
    const root = canvas.current;
    if (!root || !active) return;
    const onKey = (event: KeyboardEvent) => {
      const element = event.target as HTMLElement;
      if (!element.matches?.(PART) || !root.contains(element) || element.isContentEditable) return;
      const target = targetOf(element);
      const mod = event.ctrlKey || event.metaKey;
      const letter = event.key.length === 1 ? event.key.toLowerCase() : "";
      if (mod && !event.altKey && !event.shiftKey && letter !== "" && "cxvd".includes(letter)) {
        // Words chosen on the page are the browser's to copy.
        if ((letter === "c" || letter === "x") && !(window.getSelection()?.isCollapsed ?? true)) return;
        event.preventDefault();
        if (letter === "c" || letter === "x") {
          const clip = clipOf(rows, target, clipTo, letter === "x");
          if (!clip || !keepClip(clip)) return;
          if (letter === "x") {
            const outer = outerOf(element, root);
            onRows((now) => without(now, target));
            window.requestAnimationFrame(() => outer?.focus({ preventScroll: true }));
          }
          return setSaid(letter === "x" ? cw.cut : cw.copied);
        }
        if (letter === "v") {
          const clip = keptClip();
          if (!clip) return setSaid(cw.nothing);
          const done = pasteClip(rows, clip, target, clipTo, newId);
          if ("refused" in done) return setSaid(done.refused === "problem" ? (done.problem ?? "") : cw.refused[done.refused]);
          onRows(() => done.rows);
          setSaid(cw.pasted);
          // The pasted part takes the focus, so a second paste goes after it.
          window.requestAnimationFrame(() => elementIn(root, done.id)?.focus({ preventScroll: false }));
          return;
        }
        const next = duplicated(rows, target, newId);
        if (!next) return setSaid(cw.noDuplicate);
        onRows(() => next);
        return setSaid(cw.duplicated);
      }
      if ((event.key === "Delete" || event.key === "Backspace") && !mod && !event.altKey && !event.shiftKey) {
        event.preventDefault();
        const outer = outerOf(element, root);
        onRows((now) => without(now, target));
        setSaid(cw.deleted);
        window.requestAnimationFrame(() => outer?.focus({ preventScroll: true }));
        return;
      }
      if (event.key === " " && event.shiftKey) {
        event.preventDefault();
        setPicked((list) => (list.includes(target.id) ? list.filter((id) => id !== target.id) : [...list, target.id]));
        return;
      }
      if (event.key === "Escape" && picked.length > 0) {
        setPicked([]);
        return;
      }
      if (event.key === "Escape") {
        // To the part around it: a component's column, a column's row.
        const outer = outerOf(element, root);
        if (!outer) return;
        event.preventDefault();
        outer.focus({ preventScroll: false });
        return;
      }
      const arrow = ARROWS[event.key];
      if (!arrow) return;
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) {
        // One place: a row or a component up and down, a column left and right.
        const along = target.kind === "column" ? arrow.dx : arrow.dy;
        if (along === 0) return;
        const result = movePlace(rows, target, along as -1 | 1);
        if (!result.moved) return setSaid(w.edge);
        onRows(() => result.rows);
        setSaid(fillWords(w.place, { n: result.place }));
        // The part keeps the focus where it went.
        window.requestAnimationFrame(() => elementIn(root, target.id)?.focus({ preventScroll: false }));
        return;
      }
      if (target.kind === "column" && gridOf(rows, target.id, size)) {
        const next = nudgeGridColumn(rows, target.id, size, arrow.dx, arrow.dy, event.shiftKey, drawnArea(element, zoom));
        if (!next) return;
        onRows(() => next);
        const column = next.flatMap((r) => r.columns).find((c) => c.id === target.id);
        const area = (size === "xl" ? column?.area : column?.at?.[size]?.area) ?? null;
        if (area) setSaid(fillWords(w.cell, area));
        return;
      }
      const step = event.shiftKey ? NUDGE.shift : NUDGE.step;
      const result = nudgePart(rows, target, size, arrow.dx * step, arrow.dy * step);
      if ("refused" in result) {
        if (result.refused === "limit") setSaid(fillWords(w.limit, { max: SPACING_MAX }));
        else if (result.refused === "positioned") setSaid(w.positioned);
        return;
      }
      onRows(() => result.rows);
      setSaid(fillWords(w.moved[arrow.way], { n: step }));
    };
    root.addEventListener("keydown", onKey);
    return () => root.removeEventListener("keydown", onKey);
  }, [canvas, active, rows, onRows, size, zoom, picked.length, w, cw, clipTo, newId]);

  // Shift + click chooses a part (or lets it go), and never starts writing in it or opens its settings.
  useEffect(() => {
    const root = canvas.current;
    if (!root || !active) return;
    const partOf = (event: MouseEvent): HTMLElement | null => {
      if (!event.shiftKey || event.button !== 0) return null;
      const target = event.target as HTMLElement;
      if (target.closest('[data-builder-tools], button, a[href], input, textarea, select, [contenteditable="true"]')) return null;
      const part = target.closest<HTMLElement>(PART);
      return part && root.contains(part) ? part : null;
    };
    const stop = (event: MouseEvent) => {
      if (!partOf(event)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    const onClick = (event: MouseEvent) => {
      const part = partOf(event);
      if (!part) return;
      event.preventDefault();
      event.stopPropagation();
      const id = part.dataset.builderId ?? "";
      setPicked((list) => (list.includes(id) ? list.filter((p) => p !== id) : [...list, id]));
    };
    root.addEventListener("mousedown", stop, true);
    root.addEventListener("click", onClick, true);
    root.addEventListener("dblclick", stop, true);
    return () => {
      root.removeEventListener("mousedown", stop, true);
      root.removeEventListener("click", onClick, true);
      root.removeEventListener("dblclick", stop, true);
    };
  }, [canvas, active]);

  const weight = weightSlot && createPortal(<WeightMeter canvas={canvas} rows={rows} siteFonts={siteFonts} size={size} zoom={zoom} />, weightSlot);
  if (!container) return weight;
  const present = picked.filter((id) => elementIn(container, id));
  const base = container.getBoundingClientRect();
  const boxOf = (id: string | null): Box | null => {
    const element = id ? elementIn(container, id) : null;
    return element ? boxIn(drawnOf(element), base, zoom) : null;
  };
  const label: CSSProperties = { fontSize: 10 / zoom, lineHeight: 1.4 };

  // Distances: from the part with the focus (or the one chosen) to the one pointed at; with none, from the one pointed at to the part
  // around it.
  let gaps: Gap[] = [];
  let pair: Box[] = [];
  if (alt && hovered && !dragging) {
    const anchorId = focused ?? (present.length === 1 ? present[0] : null);
    const pointed = boxOf(hovered);
    if (anchorId && anchorId !== hovered) {
      const anchor = boxOf(anchorId);
      if (anchor && pointed) {
        gaps = distanceLines(anchor, pointed);
        pair = [anchor, pointed];
      }
    } else if (pointed) {
      const element = elementIn(container, hovered);
      const around = element?.parentElement?.closest<HTMLElement>(PART);
      const outer = around && container.contains(around) ? boxIn(drawnOf(around), base, zoom) : { left: 0, top: 0, width: base.width / zoom, height: base.height / zoom };
      gaps = distanceLines(pointed, outer);
      pair = [pointed];
    }
  }
  const sized = measure && !dragging && !alt ? boxOf(hovered) : null;
  const ruled = measure ? (boxOf(focused) ?? sized) : null;
  const width = base.width / zoom;
  const height = base.height / zoom;

  // Several chosen: aligned at once, or spaced evenly when three or more lie one under another in one column (or among the rows).
  const chosen = present.map((id) => elementIn(container, id)!).filter(Boolean);
  const stacked = chosen.length >= 3 && chosen.every((element) => element.parentElement === chosen[0].parentElement);
  // Edit together (D982): two or more of one kind (rows, columns, or components of one type, such as headings).
  const targets = chosen.map(targetOf);
  const typeOf = (target: Styled) => (target.kind === "block" ? (findBlock(rows, target.id)?.block.type ?? null) : target.kind);
  const oneKind = targets.length >= 2 && targets.every((target) => target.kind === targets[0].kind && typeOf(target) !== null && typeOf(target) === typeOf(targets[0]));
  const align = (to: TextAlign) => {
    const done = alignParts(rows, chosen.map(targetOf), size, to);
    if (done.count > 0) onRows(() => done.rows);
    const missed = chosen.length - done.count;
    setSaid([countWords(done.count, w.aligned), missed > 0 ? countWords(missed, w.notAligned) : ""].filter(Boolean).join(". "));
  };
  const spread = () => {
    const ordered = [...chosen].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    const offsets = evenOffsets(ordered.map((element) => boxIn(drawnOf(element), base, zoom)));
    let next = rows;
    ordered.forEach((element, i) => {
      if (offsets[i] === 0) return;
      const moved = nudgePart(next, targetOf(element), size, 0, offsets[i]);
      if ("rows" in moved) next = moved.rows;
    });
    onRows(() => next);
    setSaid(fillWords(w.spaced, { n: ordered.length }));
  };
  // Moving a part by its handle (D983): it follows the pointer, snapping to the lines of the parts around it, and lands as the arrow
  // keys move it (its margins, at the size edited), in one step Undo takes back. Alt places it freely, Shift keeps it straight.
  const mover = measure && active && !dragging && focused ? elementIn(container, focused) : null;
  // A column placed on a grid row moves by cells (the arrow keys), not by margins: it has no handle.
  const moverBox = !moving && mover && !(mover.dataset.builderItem === "column" && gridOf(rows, focused!, size)) ? boxIn(drawnOf(mover), base, zoom) : null;
  // The handle stays the one element through the drag, so the pointer it holds keeps coming to it.
  const handleAt = moving ? { left: moving.origin.left + moving.dx, top: moving.origin.top + moving.dy, height: moving.origin.height } : moverBox;
  const startMove = (event: ReactPointerEvent<HTMLElement>) => {
    if (moving || !mover || !moverBox || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const target = targetOf(mover);
    const outer = outerOf(mover, container);
    const others = Array.from(container.querySelectorAll<HTMLElement>(PART))
      .filter((element) => element !== mover && !element.contains(mover) && !mover.contains(element))
      .map((element) => boxIn(drawnOf(element), base, zoom));
    const holder = outer ? boxIn(drawnOf(outer), base, zoom) : { left: 0, top: 0, width, height };
    const tried = nudgePart(rows, target, size, 1, 0);
    setMoving({ target, origin: moverBox, others: [holder, ...others], sideways: !("refused" in tried && tried.refused === "positioned"), x: event.clientX, y: event.clientY, dx: 0, dy: 0, guides: [] });
  };
  const followMove = (event: ReactPointerEvent<HTMLElement>) => {
    if (!moving) return;
    let [dx, dy] = [(event.clientX - moving.x) / zoom, (event.clientY - moving.y) / zoom];
    if (!moving.sideways) dx = 0;
    if (event.shiftKey) [dx, dy] = straight(dx, dy);
    const snapped = snapMove(moving.origin, moving.others, dx, dy, { free: event.altKey });
    const next = { ...moving, dx: moving.sideways ? Math.round(snapped.dx) : 0, dy: Math.round(snapped.dy), guides: snapped.guides };
    shift(container, moving.target.id, [next.dx, next.dy]);
    setMoving(next);
  };
  const endMove = () => {
    if (!moving) return;
    shift(container, moving.target.id, null);
    setMoving(null);
    const { dx, dy, target } = moving;
    if (dx === 0 && dy === 0) return;
    const done = nudgePart(rows, target, size, dx, dy);
    if ("refused" in done) {
      setSaid(done.refused === "limit" ? fillWords(w.limit, { max: SPACING_MAX }) : done.refused === "positioned" ? w.positioned : "");
      return;
    }
    onRows((current) => {
      const now = nudgePart(current, target, size, dx, dy);
      return "rows" in now ? now.rows : current;
    });
    const sideways = dx === 0 ? "" : fillWords(w.moved[dx > 0 ? "right" : "left"], { n: Math.abs(dx) });
    const down = dy === 0 ? "" : fillWords(w.moved[dy > 0 ? "down" : "up"], { n: Math.abs(dy) });
    setSaid([sideways, down].filter(Boolean).join(". "));
  };
  const barButton = "flex min-h-9 items-center gap-1.5 rounded-md px-2 text-sm hover:bg-sunken disabled:opacity-40";
  // Above the editor's own bar at the window's foot (Save, Publish), which they would cover.
  const footBar = document.querySelector<HTMLElement>("[data-bottom-bar]");
  const lift = (footBar ? Math.max(0, window.innerHeight - footBar.getBoundingClientRect().top) : 0) + 16;

  return (
    <>
      {weight}
      {/* What is said and the chosen parts' bar float at the foot of the window, over the page: the canvas never moves when they come. */}
      <div className="pointer-events-none fixed inset-x-0 z-50 flex flex-col items-center gap-2 px-4" style={{ bottom: lift }}>
      <p role="status" aria-live="polite" className={said ? "pointer-events-auto rounded-pill bg-ink px-3 py-1 text-sm text-canvas shadow" : "sr-only"}>
        {said}
      </p>
      {present.length > 0 && active && (
        <div role="toolbar" aria-label={countWords(present.length, w.picked)} className="pointer-events-auto flex flex-wrap items-center gap-1 rounded-panel border border-line bg-card px-2 py-1 text-ink shadow-md">
          <span className="px-2 text-sm font-medium">{countWords(present.length, w.picked)}</span>
          <button type="button" className={barButton} onClick={() => align("left")}>
            <AlignLeft aria-hidden className="size-4" strokeWidth={1.75} />
            {w.alignLeft}
          </button>
          <button type="button" className={barButton} onClick={() => align("center")}>
            <AlignCenter aria-hidden className="size-4" strokeWidth={1.75} />
            {w.alignCenter}
          </button>
          <button type="button" className={barButton} onClick={() => align("right")}>
            <AlignRight aria-hidden className="size-4" strokeWidth={1.75} />
            {w.alignRight}
          </button>
          <button type="button" className={barButton} onClick={spread} disabled={!stacked} title={stacked ? undefined : w.spaceHint}>
            <AlignVerticalDistributeCenter aria-hidden className="size-4" strokeWidth={1.75} />
            {w.spaceEvenly}
          </button>
          <button type="button" className={barButton} onClick={() => onTogether(targets[0], targets.slice(1))} disabled={!oneKind} title={oneKind ? undefined : tw.hint}>
            <SquareStack aria-hidden className="size-4" strokeWidth={1.75} />
            {tw.button}
          </button>
          <button type="button" className={`${barButton} ml-auto`} onClick={() => setPicked([])}>
            <X aria-hidden className="size-4" strokeWidth={1.75} />
            {w.clear}
          </button>
        </div>
      )}
      </div>
      {createPortal(
        // Over the page's parts, under the tools (z-20) of a part without a layer of its own.
        <div aria-hidden data-builder-measure="" className="pointer-events-none absolute inset-0 select-none" style={{ zIndex: 15 }}>
          {measure && (
            <>
              <div
                data-builder-ruler="top"
                className="absolute left-0 h-[18px] border-b bg-white/90"
                style={{
                  borderColor: INK.rule,
                  color: INK.ruleText,
                  top: RULER_TOP,
                  width,
                  backgroundImage: "linear-gradient(to right, #71717a 1px, transparent 1px), linear-gradient(to right, #a1a1aa 1px, transparent 1px), linear-gradient(to right, #d4d4d8 1px, transparent 1px)",
                  backgroundSize: "100px 100%, 50px 8px, 10px 4px",
                  backgroundPosition: "0 0, 0 100%, 0 100%",
                  backgroundRepeat: "repeat-x",
                }}
              >
                {ruled && <span className="absolute inset-y-0" style={{ left: ruled.left, width: ruled.width, backgroundColor: INK.sizeFill }} />}
                {rulerMarks(width).map((at) => (
                  <span key={at} className="absolute top-0" style={{ left: at, paddingLeft: 2, ...label }}>
                    {at}
                  </span>
                ))}
                {(["md", "lg", "xl"] as const)
                  .filter((key) => breakpoints[key] < width)
                  .map((key) => (
                    <span key={key} className="absolute -top-3 border-l" style={{ left: breakpoints[key], height: 30, paddingLeft: 2, borderColor: INK.screen, color: INK.screenText, ...label }}>
                      {breakpoints[key]}
                    </span>
                  ))}
              </div>
              <div
                data-builder-ruler="left"
                className="absolute top-0 w-[18px] border-r bg-white/90"
                style={{
                  borderColor: INK.rule,
                  color: INK.ruleText,
                  left: -22,
                  height,
                  backgroundImage: "linear-gradient(to bottom, #71717a 1px, transparent 1px), linear-gradient(to bottom, #a1a1aa 1px, transparent 1px), linear-gradient(to bottom, #d4d4d8 1px, transparent 1px)",
                  backgroundSize: "100% 100px, 8px 50px, 4px 10px",
                  backgroundPosition: "0 0, 100% 0, 100% 0",
                  backgroundRepeat: "repeat-y",
                }}
              >
                {ruled && <span className="absolute inset-x-0" style={{ top: ruled.top, height: ruled.height, backgroundColor: INK.sizeFill }} />}
                {rulerMarks(height).map((at) => (
                  <span key={at} className="absolute left-0 pt-0.5" style={{ top: at, writingMode: "vertical-rl", transform: "rotate(180deg) translateY(-100%)", ...label }}>
                    {at}
                  </span>
                ))}
              </div>
            </>
          )}
          {sized && (
            <div data-builder-sized="" className="absolute" style={{ left: sized.left, top: sized.top, width: sized.width, height: sized.height, outline: `1px solid ${INK.size}` }}>
              <span className="absolute left-1/2 -translate-x-1/2 rounded px-1 whitespace-nowrap text-white" style={{ top: sized.height + 4, backgroundColor: INK.size, ...label }}>
                {Math.round(sized.width)} × {Math.round(sized.height)}
              </span>
            </div>
          )}
          {present.map((id, i) => {
            const box = boxOf(id);
            return box ? (
              <div key={id} data-builder-picked="" className="absolute" style={{ left: box.left, top: box.top, width: box.width, height: box.height, outline: `2px solid ${INK.picked}`, outlineOffset: 1 }}>
                <span className="absolute flex size-4 items-center justify-center rounded-full text-white" style={{ top: -8, left: -8, backgroundColor: INK.picked, ...label }}>
                  {i + 1}
                </span>
              </div>
            ) : null;
          })}
          {handleAt && (
            // For the pointer: the arrow keys move the part with the focus as this does.
            <span
              data-builder-move=""
              title={sw.move}
              onPointerDown={startMove}
              onPointerMove={followMove}
              onPointerUp={endMove}
              onPointerCancel={endMove}
              className="absolute flex items-center justify-center rounded-full text-white shadow"
              style={{ left: handleAt.left - 10 / zoom, top: handleAt.top + handleAt.height + 4 / zoom, width: 20 / zoom, height: 20 / zoom, backgroundColor: INK.guide, pointerEvents: "auto", cursor: "move", touchAction: "none" }}
            >
              <Move aria-hidden style={{ width: 12 / zoom, height: 12 / zoom }} />
            </span>
          )}
          {moving && (
            <>
              <span
                data-builder-moving=""
                className="absolute rounded px-1 whitespace-nowrap text-white"
                style={{ left: moving.origin.left + moving.dx + 14 / zoom, top: moving.origin.top + moving.dy + moving.origin.height + 6 / zoom, backgroundColor: INK.guide, ...label }}
              >
                {`${moving.dx >= 0 ? "+" : ""}${moving.dx}, ${moving.dy >= 0 ? "+" : ""}${moving.dy}`}
              </span>
              {moving.guides.map((guide, i) => (
                <div
                  key={i}
                  data-builder-guide={guide.axis}
                  className="absolute"
                  style={
                    guide.axis === "x"
                      ? { left: guide.at, top: guide.from, width: 1 / zoom, height: guide.to - guide.from, backgroundColor: INK.guide }
                      : { left: guide.from, top: guide.at, width: guide.to - guide.from, height: 1 / zoom, backgroundColor: INK.guide }
                  }
                />
              ))}
            </>
          )}
          {pair.map((box, i) => (
            <div key={i} className="absolute" style={{ left: box.left, top: box.top, width: box.width, height: box.height, outline: `1px solid ${INK.gap}` }} />
          ))}
          {gaps.map((gap, i) => {
            const across = gap.y1 === gap.y2;
            return (
              <div
                key={i}
                data-builder-gap={gap.value}
                className="absolute"
                style={
                  across
                    ? { left: gap.x1, top: gap.y1, width: gap.x2 - gap.x1, height: 1 / zoom, backgroundColor: INK.gap }
                    : { left: gap.x1, top: gap.y1, width: 1 / zoom, height: gap.y2 - gap.y1, backgroundColor: INK.gap }
                }
              >
                <span
                  className="absolute rounded px-1 whitespace-nowrap text-white"
                  style={{ ...label, backgroundColor: INK.gap, ...(across ? { left: "50%", top: 3, transform: "translateX(-50%)" } : { top: "50%", left: 4, transform: "translateY(-50%)" }) }}
                >
                  {gap.value}
                </span>
              </div>
            );
          })}
        </div>,
        container,
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// The page's weight
// ---------------------------------------------------------------------------

/** What a file weighs, asked once a session: its `Content-Length`, else what the browser recorded when it fetched it. */
const SIZES = new Map<string, Promise<number | null>>();
function sizeOf(url: string): Promise<number | null> {
  let known = SIZES.get(url);
  if (!known) {
    known = fetch(url, { method: "HEAD", credentials: "omit" })
      .then((response) => {
        const length = Number(response.headers.get("content-length"));
        if (response.ok && length > 0) return length;
        throw new Error("no length");
      })
      .catch(() => {
        const entry = performance.getEntriesByName(new URL(url, window.location.href).href)[0] as PerformanceResourceTiming | undefined;
        return entry && entry.encodedBodySize > 0 ? entry.encodedBodySize : null;
      });
    SIZES.set(url, known);
  }
  return known;
}

/** The font files a family's stylesheet names (installed trimmed to Latin and the weights used, D59), asked once a session. */
const FONT_FILES = new Map<string, Promise<string[]>>();
function fontFiles(family: string): Promise<string[]> {
  let known = FONT_FILES.get(family);
  if (!known) {
    known = fetch(fontCssHref(family))
      .then((response) => (response.ok ? response.text() : ""))
      .then((css) => [...css.matchAll(/url\(([^)]+)\)/g)].map((match) => match[1].replace(/^['"]|['"]$/g, "")))
      .catch(() => []);
    FONT_FILES.set(family, known);
  }
  return known;
}

type Group = "pictures" | "videos" | "animations" | "fonts";
type FileWeight = { url: string; group: Group; bytes: number | null; partId: string | null };
type Weighed = { files: FileWeight[]; scripts: { key: EffectScript; bytes: number }[] };

const usable = (url: string | null | undefined): url is string => Boolean(url) && !/^(data|blob):/.test(url!);

/** The files the canvas draws for the page at the size shown: the picture file a visitor's browser takes from each `srcset`, videos, animation files, fonts. */
function filesOn(root: HTMLElement, rows: PageRow[], zoom: number): { url: string; group: Group; partId: string | null }[] {
  const found = new Map<string, { url: string; group: Group; partId: string | null }>();
  const add = (url: string | null | undefined, group: Group, element: Element | null) => {
    if (!usable(url)) return;
    const absolute = new URL(url, window.location.href).href;
    if (!found.has(absolute)) found.set(absolute, { url: absolute, group, partId: element?.closest<HTMLElement>("[data-builder-id]")?.dataset.builderId ?? null });
  };
  const page = root.querySelector("[data-builder-page]") ?? root;
  for (const img of page.querySelectorAll("img")) {
    if (img.closest("[data-builder-tools]")) continue;
    const needed = Math.ceil((img.getBoundingClientRect().width / zoom) * (window.devicePixelRatio || 1));
    add(img.currentSrc || (img.srcset ? fromSrcset(img.srcset, needed) : null) || img.src, "pictures", img);
  }
  for (const video of page.querySelectorAll("video")) {
    add(video.currentSrc || video.src || video.querySelector("source")?.src, "videos", video);
    add(video.poster, "pictures", video);
  }
  for (const styled of page.querySelectorAll<HTMLElement>('[style*="url("]')) {
    const match = /url\(["']?([^"')]+)["']?\)/.exec(getComputedStyle(styled).backgroundImage);
    add(match?.[1], "pictures", styled);
  }
  for (const file of animationFiles(rows)) {
    add(file.url, "animations", page.querySelector(`[data-builder-id="${CSS.escape(file.blockId)}"]`));
  }
  return [...found.values()];
}

async function weigh(root: HTMLElement, rows: PageRow[], families: readonly string[], zoom: number): Promise<Weighed> {
  const listed = filesOn(root, rows, zoom);
  const fonts = (await Promise.all(families.map(fontFiles))).flat();
  for (const url of new Set(fonts)) listed.push({ url: new URL(url, window.location.href).href, group: "fonts", partId: null });
  const files = await Promise.all(listed.map(async (file) => ({ ...file, bytes: await sizeOf(file.url) })));
  const scripts = effectsUsed(rows, rowsUseJsMotion(rows), root.hasAttribute("data-kz-cursor")).map((key) => ({ key, bytes: EFFECT_SCRIPTS[key] }));
  return { files, scripts };
}

/** The grade's dot, inline for the same reason as the overlay's colours. */
const GRADE_DOT = { light: "#10b981", fair: "#f59e0b", heavy: "#ef4444" } as const;

/**
 * The page's weight, in the builder's Checks tab (D977): for Homer, its size and whether that is light, fair or heavy; under it, for
 * Lisa, what it is made of and the heaviest files, each with Show. Drawn only while the tab is open, so nothing is measured unasked, and
 * never beside the canvas, which would move when it came. Measured again a moment after the page or the size shown changes.
 */
export function WeightMeter({ canvas, rows, siteFonts, size, zoom }: { canvas: RefObject<HTMLDivElement | null>; rows: PageRow[]; siteFonts: SiteFonts; size: Size; zoom: number }) {
  const w = useAdminText("builder").precision;
  const [weighed, setWeighed] = useState<Weighed | null>(null);
  const headingId = useId();
  const familyKey = [...new Set([...siteFontFamilies(siteFonts), ...pageFonts({ rows })])].join("|");

  useEffect(() => {
    let gone = false;
    const timer = window.setTimeout(() => {
      const root = canvas.current;
      if (!root) return;
      void weigh(root, rows, familyKey ? familyKey.split("|") : [], zoom).then((result) => {
        if (!gone) setWeighed(result);
      });
    }, 300);
    return () => {
      gone = true;
      window.clearTimeout(timer);
    };
  }, [canvas, rows, familyKey, size, zoom]);

  const measured = weighed?.files.filter((f) => f.bytes !== null) ?? [];
  const total = measured.reduce((sum, f) => sum + (f.bytes ?? 0), 0) + (weighed?.scripts.reduce((sum, s) => sum + s.bytes, 0) ?? 0);
  const grade = weightGrade(total);
  const groups = (["pictures", "videos", "animations", "fonts"] as const).map((group) => {
    const files = measured.filter((f) => f.group === group);
    return { group, count: files.length, bytes: files.reduce((sum, f) => sum + (f.bytes ?? 0), 0) };
  });
  const heaviest = [...measured].sort((a, b) => (b.bytes ?? 0) - (a.bytes ?? 0)).slice(0, 5);
  const unmeasured = (weighed?.files.length ?? 0) - measured.length;
  const show = (partId: string) => {
    const element = canvas.current?.querySelector<HTMLElement>(`[data-builder-id="${CSS.escape(partId)}"]`);
    if (!element) return;
    element.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    element.focus({ preventScroll: true });
  };

  return (
    <section aria-labelledby={headingId} data-builder-weight={weighed ? total : undefined} className="mt-6 flex flex-col gap-3 border-t border-line pt-4 text-sm text-ink">
      <div className="flex items-baseline justify-between gap-2">
        <h3 id={headingId} className="flex items-center gap-2 text-body-strong">
          <Gauge aria-hidden className="size-4" strokeWidth={1.75} />
          {w.weight}
        </h3>
        <p role="status" className="flex items-center gap-2 tabular-nums">
          {weighed ? (
            <>
              {formatBytes(total)}
              <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: GRADE_DOT[grade] }} />
              {w.grades[grade]}
            </>
          ) : (
            <span className="text-muted">{w.measuring}</span>
          )}
        </p>
      </div>
      <p className="text-muted">{w.weightIntro}</p>
      {weighed && (
        <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">
          {groups
            .filter((g) => g.count > 0)
            .map((g) => (
              <div key={g.group} className="contents">
                <dt>
                  {w.groups[g.group]} ({g.count})
                </dt>
                <dd className="text-right tabular-nums">{formatBytes(g.bytes)}</dd>
              </div>
            ))}
          {weighed.scripts.map((s) => (
            <div key={s.key} className="contents">
              <dt>
                {w.groups.scripts}: {w.effects[s.key]}
              </dt>
              <dd className="text-right tabular-nums">{formatBytes(s.bytes)}</dd>
            </div>
          ))}
        </dl>
      )}
      {heaviest.length > 0 && (
        <div className="flex flex-col gap-1">
          <h4 className="text-eyebrow text-muted uppercase">{w.heaviest}</h4>
          <ol className="flex flex-col gap-1">
            {heaviest.map((file) => (
              <li key={file.url} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate" title={file.url}>
                  {decodeURIComponent(file.url.split("/").pop()?.split("?")[0] ?? file.url)}
                </span>
                <span className="tabular-nums">{formatBytes(file.bytes ?? 0)}</span>
                {file.partId && (
                  <button type="button" onClick={() => show(file.partId!)} className="rounded px-1.5 underline hover:bg-sunken">
                    {w.show}
                  </button>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
      {unmeasured > 0 && <p className="text-muted">{countWords(unmeasured, w.unmeasured)}</p>}
      <p className="text-xs text-muted">{w.limits}</p>
    </section>
  );
}
