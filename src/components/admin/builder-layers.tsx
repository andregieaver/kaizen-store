"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, Columns2, Eye, EyeOff, Heading, Image as ImageIcon, MousePointerClick, Pilcrow, Rows3, Square, UsersRound, Video, Wrench } from "lucide-react";

import { fillWords } from "@/lib/admin-fill";
import { movePlace } from "@/lib/builder-precision";
import { applyLayerMove, findLayer, flatLayers, layerDrop, layerPath, layerSpots, pageLayers, type Layer, type LayerSpot } from "@/lib/builder-layers";
import { LAYER_NAME_MAX, type BlockType, type PageRow } from "@/lib/page-content";
import { partOf, patchPart, type NewId } from "@/lib/page-rows";
import { useAdminText } from "./admin-text";
import { EmptyState } from "./ui/empty-state";

/**
 * Layers (D978): the page as a tree in the builder's sidebar, beside Building blocks and Theme. Its own module, fetched when the tab is
 * first opened. Choosing a layer scrolls the canvas to its part and marks it; choosing a part on the canvas marks its layer. A layer is
 * dragged to move its part (by the canvas's own rules, `layerDrop`), renamed with a double-click or F2 (`layerName`, never shown to
 * visitors), hidden from visitors with its eye, and opened with Enter or its wrench. The keys are a tree's (WAI-ARIA tree view), and
 * Ctrl or ⌘ with an arrow moves a part one place, as on the canvas (D977).
 */

type Rows = (update: (rows: PageRow[]) => PageRow[]) => void;

/** What a layer opens: a component's settings, or its row's with the column chosen. */
export type LayerOpen = { kind: "edit-block"; blockId: string } | { kind: "edit-row"; rowId: string; columnId: string | null };

const BLOCK_ICONS: Partial<Record<BlockType, typeof Square>> = {
  heading: Heading,
  richText: Pilcrow,
  image: ImageIcon,
  button: MousePointerClick,
  video: Video,
  columns: Columns2,
};

const iconOf = (layer: Layer) => (layer.kind === "row" ? Rows3 : layer.kind === "column" ? Columns2 : (BLOCK_ICONS[layer.type!] ?? Square));

/** A part's box on the canvas, in the canvas page's own pixels (it may be zoomed, D179), to mark it. */
function boxOf(canvas: HTMLElement | null, id: string | null): { page: HTMLElement; left: number; top: number; width: number; height: number } | null {
  const page = canvas?.querySelector<HTMLElement>("[data-builder-page]");
  if (!page || !id) return null;
  const part = page.querySelector<HTMLElement>(`[data-builder-id="${CSS.escape(id)}"]`);
  if (!part) return null;
  const base = page.getBoundingClientRect();
  const zoom = page.offsetWidth > 0 ? base.width / page.offsetWidth : 1;
  const box = (part.querySelector<HTMLElement>(":scope > [data-builder-box]") ?? part).getBoundingClientRect();
  return { page, left: (box.left - base.left) / zoom, top: (box.top - base.top) / zoom, width: box.width / zoom, height: box.height / zoom };
}

export function LayersPanel({
  rows,
  onRows,
  canvas,
  open,
  globalName,
  readOnly,
  newId,
}: {
  rows: PageRow[];
  onRows: Rows;
  canvas: RefObject<HTMLElement | null>;
  open: (what: LayerOpen) => void;
  globalName: (id: string) => string;
  /** While translating (D55): the tree finds parts but changes none. */
  readOnly: boolean;
  newId: NewId;
}) {
  const w = useAdminText("builder");
  const lw = useAdminText("builderPanel").layers;
  const layers = useMemo(() => pageLayers(rows), [rows]);
  // Columns components and panels start folded; rows and columns open.
  const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set(flatLayers(layers).flatMap(({ layer }) => (layer.kind === "block" && layer.children.length > 0 ? [layer.id] : []))));
  const shown = useMemo(() => {
    const out: { layer: Layer; parent: string | null; depth: number }[] = [];
    const walk = (list: Layer[], parent: string | null, depth: number) => {
      for (const layer of list) {
        out.push({ layer, parent, depth });
        if (!closed.has(layer.id)) walk(layer.children, layer.id, depth + 1);
      }
    };
    walk(layers, null, 0);
    return out;
  }, [layers, closed]);
  const [current, setCurrent] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [drag, setDrag] = useState<{ from: Layer; over: string | null; spot: LayerSpot | null } | null>(null);
  const tree = useRef<HTMLUListElement>(null);
  const keysId = useId();
  const focusOnSelect = useRef(false);

  const nameOf = (layer: Layer): string => {
    if (layer.own) return layer.own;
    if (layer.kind === "row") return fillWords(w.tools.row, { n: layer.n });
    if (layer.kind === "column") return fillWords(lw.column, { n: layer.n });
    return w.blockNames[layer.type!];
  };

  // A part chosen on the canvas marks its layer, opening the tree down to it.
  useEffect(() => {
    const onFocus = (event: FocusEvent) => {
      const target = event.target as Element | null;
      const part = target?.closest?.("[data-builder-id]");
      if (!part || !canvas.current?.contains(part)) return;
      const id = part.getAttribute("data-builder-id")!;
      setCurrent(id);
      const path = layerPath(pageLayers(rows), id);
      if (path.some((each) => closed.has(each))) setClosed((now) => new Set([...now].filter((each) => !path.includes(each))));
    };
    document.addEventListener("focusin", onFocus);
    return () => document.removeEventListener("focusin", onFocus);
  }, [canvas, rows, closed]);

  // The tree keeps the chosen layer in view; the keys move the focus with it.
  useEffect(() => {
    if (!current) return;
    const item = tree.current?.querySelector<HTMLElement>(`[data-layer-id="${CSS.escape(current)}"]`);
    item?.scrollIntoView({ block: "nearest" });
    if (focusOnSelect.current) {
      focusOnSelect.current = false;
      item?.focus();
    }
  }, [current, shown]);

  /** Chooses a layer from the tree: its part is scrolled into view on the canvas. */
  const choose = (id: string, focus = false) => {
    focusOnSelect.current = focus;
    setCurrent(id);
    const part = canvas.current?.querySelector<HTMLElement>(`[data-builder-id="${CSS.escape(id)}"]`);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    part?.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
  };

  const openLayer = (layer: Layer) => {
    if (layer.kind === "block") open({ kind: "edit-block", blockId: layer.id });
    else if (layer.kind === "row") open({ kind: "edit-row", rowId: layer.id, columnId: null });
    else if (layer.at && "holder" in layer.at) open({ kind: "edit-row", rowId: layer.at.holder, columnId: layer.id });
  };

  const rename = (layer: Layer, name: string) => {
    setRenaming(null);
    const next = name.trim().slice(0, LAYER_NAME_MAX);
    if (next === layer.own) return;
    onRows((now) => patchPart(now, { kind: layer.kind, id: layer.id }, { layerName: next || undefined }));
  };

  const toggleHidden = (layer: Layer) =>
    onRows((now) => {
      const part = partOf(now, { kind: layer.kind, id: layer.id });
      if (!part) return now;
      const hideAt = part.visibility?.hideAt;
      const visibility = { ...(hideAt && { hideAt }), ...(!layer.hidden && { show: "never" as const }) };
      return patchPart(now, { kind: layer.kind, id: layer.id }, { visibility: Object.keys(visibility).length > 0 ? visibility : undefined });
    });

  const moveBy = (layer: Layer, by: -1 | 1) => {
    if (readOnly) return;
    const target = { kind: layer.kind, id: layer.id };
    const done = movePlace(rows, target, by);
    setSaid(done.moved ? fillWords(w.precision.place, { n: done.place }) : w.precision.edge);
    if (done.moved) onRows((now) => movePlace(now, target, by).rows);
  };

  const onKey = (event: KeyboardEvent<HTMLLIElement>, index: number) => {
    const { layer, parent } = shown[index];
    if (renaming) return;
    const go = (to: number) => {
      event.preventDefault();
      const next = shown[Math.max(0, Math.min(shown.length - 1, to))];
      if (next) choose(next.layer.id, true);
    };
    if ((event.ctrlKey || event.metaKey) && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault();
      moveBy(layer, event.key === "ArrowUp" ? -1 : 1);
      return;
    }
    switch (event.key) {
      case "ArrowDown":
        return go(index + 1);
      case "ArrowUp":
        return go(index - 1);
      case "Home":
        return go(0);
      case "End":
        return go(shown.length - 1);
      case "ArrowRight":
        event.preventDefault();
        if (layer.children.length === 0) return;
        if (closed.has(layer.id)) setClosed((now) => new Set([...now].filter((each) => each !== layer.id)));
        else choose(layer.children[0].id, true);
        return;
      case "ArrowLeft":
        event.preventDefault();
        if (layer.children.length > 0 && !closed.has(layer.id)) setClosed((now) => new Set([...now, layer.id]));
        else if (parent) choose(parent, true);
        return;
      case "Enter":
        event.preventDefault();
        openLayer(layer);
        return;
      case "F2":
        event.preventDefault();
        if (!readOnly) setRenaming(layer.id);
        return;
    }
  };

  // Dragging a layer: where it would land is worked out from the layer under the pointer, by the canvas's own rules.
  const startDrag = (event: ReactPointerEvent, layer: Layer) => {
    if (readOnly || event.button !== 0 || (event.target as Element).closest("button, input")) return;
    const start = { x: event.clientX, y: event.clientY };
    let moving = false;
    let landing: { over: Layer; spot: LayerSpot } | null = null;
    const onMove = (move: PointerEvent) => {
      if (!moving && Math.hypot(move.clientX - start.x, move.clientY - start.y) < 5) return;
      moving = true;
      const item = document.elementFromPoint(move.clientX, move.clientY)?.closest<HTMLElement>("[data-layer-id]");
      const over = item && tree.current?.contains(item) ? findLayer(layers, item.dataset.layerId!) : null;
      const spots = over ? layerSpots(layer, over) : [];
      let spot: LayerSpot | null = null;
      if (over && item && spots.length > 0) {
        const box = item.getBoundingClientRect();
        const at = (move.clientY - box.top) / box.height;
        spot = spots.includes("inside") && (spots.length === 1 || (at > 0.25 && at < 0.75)) ? "inside" : at < 0.5 ? "before" : "after";
        if (!spots.includes(spot)) spot = null;
      }
      landing = over && spot ? { over, spot } : null;
      setDrag({ from: layer, over: over?.id ?? null, spot });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      setDrag(null);
      if (!moving || !landing) return;
      const move = layerDrop(rows, layer, landing.over, landing.spot);
      if (!move) return;
      onRows((now) => applyLayerMove(now, move, newId));
      setSaid(fillWords(lw.moved, { what: nameOf(layer) }));
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  // The chosen part, and the one the pointer is over in the tree, marked on the canvas.
  const [, redraw] = useState(0);
  useEffect(() => {
    const page = canvas.current?.querySelector("[data-builder-page]");
    if (!page) return;
    const observer = new ResizeObserver(() => redraw((n) => n + 1));
    observer.observe(page);
    return () => observer.disconnect();
  }, [canvas]);
  const marks = [
    { id: current, dashed: false },
    { id: hover !== current ? hover : null, dashed: true },
  ].flatMap(({ id, dashed }) => {
    const box = boxOf(canvas.current, id);
    return box ? [{ ...box, id: id!, dashed }] : [];
  });

  if (layers.length === 0) return <EmptyState compact title={lw.empty} />;

  return (
    <div className="flex flex-col gap-3" data-builder-layers="">
      <p className="text-xs text-muted">{lw.intro}</p>
      <ul ref={tree} role="tree" aria-label={lw.tree} aria-describedby={keysId} className="flex flex-col" onPointerLeave={() => setHover(null)}>
        {shown.map(({ layer, depth }, index) => {
          const name = nameOf(layer);
          const Icon = iconOf(layer);
          const tabbable = current ? current === layer.id : index === 0;
          const isDrop = drag?.over === layer.id && drag.spot;
          const mark = layer.mark === "global" ? fillWords(w.tools.globalMark, { name: globalName(rowsPartGlobal(rows, layer)) }) : layer.mark === "local" ? w.tools.onlyThisPage : null;
          return (
            <li
              key={layer.id}
              role="treeitem"
              data-layer-id={layer.id}
              aria-level={depth + 1}
              aria-selected={current === layer.id}
              aria-expanded={layer.children.length > 0 ? !closed.has(layer.id) : undefined}
              aria-label={[name, layer.kind === "block" && !layer.own ? layer.words : "", layer.hidden ? lw.hidden : layer.some ? lw.some : ""].filter(Boolean).join(", ")}
              tabIndex={tabbable ? 0 : -1}
              onKeyDown={(event) => onKey(event, index)}
              onClick={() => choose(layer.id)}
              onDoubleClick={() => !readOnly && setRenaming(layer.id)}
              onPointerDown={(event) => startDrag(event, layer)}
              onPointerEnter={() => setHover(layer.id)}
              style={{
                paddingLeft: 4 + depth * 14,
                ...(isDrop === "before" && { boxShadow: "inset 0 2px 0 var(--color-brand)" }),
                ...(isDrop === "after" && { boxShadow: "inset 0 -2px 0 var(--color-brand)" }),
                ...(isDrop === "inside" && { outline: "2px solid var(--color-brand)", outlineOffset: -2 }),
                ...(drag?.from.id === layer.id && { opacity: 0.5 }),
              }}
              className={`group flex min-h-8 cursor-default items-center gap-1 rounded-md pr-1 text-sm select-none hover:bg-sunken focus-visible:outline-2 aria-selected:bg-sunken aria-selected:text-ink ${layer.hidden ? "text-muted" : ""}`}
            >
              {layer.children.length > 0 ? (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-hidden
                  onClick={(event) => {
                    event.stopPropagation();
                    setClosed((now) => (now.has(layer.id) ? new Set([...now].filter((each) => each !== layer.id)) : new Set([...now, layer.id])));
                  }}
                  className="flex size-6 shrink-0 items-center justify-center rounded-pill text-muted hover:text-ink"
                >
                  <ChevronRight aria-hidden className="size-3.5 transition-transform motion-reduce:transition-none" style={closed.has(layer.id) ? undefined : { transform: "rotate(90deg)" }} strokeWidth={2} />
                </button>
              ) : (
                <span aria-hidden className="size-6 shrink-0" />
              )}
              <Icon aria-hidden className="size-4 shrink-0 text-muted" strokeWidth={1.75} />
              {renaming === layer.id ? (
                <input
                  autoFocus
                  aria-label={fillWords(lw.rename, { what: name })}
                  defaultValue={layer.own}
                  placeholder={name}
                  maxLength={LAYER_NAME_MAX}
                  onKeyDown={(event) => {
                    event.stopPropagation();
                    if (event.key === "Enter") rename(layer, event.currentTarget.value);
                    if (event.key === "Escape") {
                      setRenaming(null);
                      choose(layer.id, true);
                    }
                  }}
                  onBlur={(event) => rename(layer, event.currentTarget.value)}
                  className="min-h-7 min-w-0 flex-1 rounded-md border border-line bg-card px-1.5 text-sm text-ink"
                />
              ) : (
                <span className="flex min-w-0 flex-1 items-baseline gap-1.5 truncate">
                  {/* A kind's name is short and never cut; its own words are, beside it. */}
                  <span className="truncate" style={layer.own ? undefined : { flexShrink: 0 }}>
                    {name}
                  </span>
                  {layer.kind === "block" && !layer.own && layer.words && <span className="truncate text-xs text-muted">{layer.words}</span>}
                  {layer.modal && <span className="shrink-0 text-xs text-muted">{w.tools.modal}</span>}
                  {mark && <span className="shrink-0 truncate text-xs text-muted">{mark}</span>}
                </span>
              )}
              {layer.some && !layer.hidden && <UsersRound aria-hidden className="size-3.5 shrink-0 text-muted" strokeWidth={1.75} aria-label={lw.some} />}
              {!readOnly && !layer.some && (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={fillWords(layer.hidden ? lw.show : lw.hide, { what: name })}
                  title={fillWords(layer.hidden ? lw.show : lw.hide, { what: name })}
                  onClick={(event) => {
                    event.stopPropagation();
                    toggleHidden(layer);
                  }}
                  className={`flex size-7 shrink-0 items-center justify-center rounded-pill text-muted hover:bg-card hover:text-ink ${layer.hidden || current === layer.id ? "" : "opacity-0 group-hover:opacity-100"}`}
                >
                  {layer.hidden ? <EyeOff aria-hidden className="size-4" strokeWidth={1.75} /> : <Eye aria-hidden className="size-4" strokeWidth={1.75} />}
                </button>
              )}
              <button
                type="button"
                tabIndex={-1}
                aria-label={`${w.tools.settings} (${name.toLowerCase()})`}
                title={w.tools.settings}
                onClick={(event) => {
                  event.stopPropagation();
                  openLayer(layer);
                }}
                className={`flex size-7 shrink-0 items-center justify-center rounded-pill text-muted hover:bg-card hover:text-ink ${current === layer.id ? "" : "opacity-0 group-hover:opacity-100"}`}
              >
                <Wrench aria-hidden className="size-4" strokeWidth={1.75} />
              </button>
            </li>
          );
        })}
      </ul>
      <p id={keysId} className="text-xs text-muted">
        {lw.keys}
      </p>
      <p role="status" aria-live="polite" className="sr-only">
        {said}
      </p>
      {marks.length > 0 &&
        createPortal(
          <div aria-hidden className="pointer-events-none absolute inset-0" style={{ zIndex: 15 }}>
            {marks.map((box) => (
              <div
                key={`${box.id}:${box.dashed}`}
                data-layer-mark={box.dashed ? "hover" : "chosen"}
                className="absolute rounded-sm"
                style={{ left: box.left - 2, top: box.top - 2, width: box.width + 4, height: box.height + 4, outline: `2px ${box.dashed ? "dashed" : "solid"} var(--color-brand)` }}
              />
            ))}
          </div>,
          marks[0].page,
        )}
    </div>
  );
}

/** The global a part is a use of (D98), for its mark's name. */
function rowsPartGlobal(rows: PageRow[], layer: Layer): string {
  return partOf(rows, { kind: layer.kind, id: layer.id })?.global ?? "";
}
