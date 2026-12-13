"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { useBuilderPanelText } from "@/components/admin/builder-panel-text";
import { countWords, fillWords } from "@/lib/admin-fill";
import type { PageColumn, PageRow } from "@/lib/page-content";
import { columnsLostToGrid, type ColumnPatch, type DroppedColumns, type RowPatch } from "@/lib/page-rows";
import { areaOn, GRID_CELL, GRID_LAYER_MAX, GRID_PRESET_IDS, GRID_PRESETS, GRID_ROWS_MAX, GRID_TRACKS, gridRowsOf, isGridRow, type GridArea, type GridPreset } from "@/lib/part-styles";
import { clearAt, inheritedAt, setAt, sizeSource, stackAt, valueAt } from "@/lib/responsive";
import { Check } from "./check-field";
import { NumberField } from "./page-builder-fields";
import { SizeMark, inheritedClass, useSizeEdit } from "./responsive-edit";

/** A button as the admin draws one (docs/admin-style.md 5.2): a pill; the plain one bordered on the card. */
const PILL = "inline-flex min-h-10 items-center justify-center gap-2 rounded-pill px-4 text-sm font-medium";
const SECONDARY = `${PILL} border border-edge bg-card hover:bg-sunken`;

/**
 * A row's grid (D969), under its columns in the Layout tab: the grids it can take in one press, each drawn as it lays the
 * columns, and the way back to columns side by side. A grid with fewer columns than the row has asks first about those that go,
 * as a layout with fewer columns does. The grid's tracks and rows, and each column's place, are under *Columns in detail* and
 * the column's own *Place on the grid*.
 */
export function GridChoice({
  row,
  onGrid,
  onLeave,
}: {
  row: PageRow;
  onGrid: (preset: GridPreset, dropped: DroppedColumns) => void;
  onLeave: () => void;
}) {
  const w = useBuilderPanelText().gridRow;
  const [asked, setAsked] = useState<GridPreset | null>(null);
  const current = presetOf(row);
  const choose = (preset: GridPreset) => {
    if (columnsLostToGrid(row, preset).length === 0) {
      setAsked(null);
      onGrid(preset, "move");
    } else setAsked(preset);
  };
  return (
    <div className="flex flex-col gap-3" data-grid-choice="">
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium">{w.title}</span>
        <span className="text-xs text-muted">{w.hint}</span>
      </div>
      <div role="radiogroup" aria-label={w.title} className="grid grid-cols-3 gap-3">
        {GRID_PRESET_IDS.map((preset) => (
          <button
            key={preset}
            type="button"
            role="radio"
            aria-checked={current === preset}
            onClick={() => choose(preset)}
            className="flex flex-col gap-2 rounded-panel border border-transparent p-2 text-left hover:bg-sunken focus-visible:outline-2 aria-checked:border-brand aria-checked:bg-sunken"
          >
            <GridPicture preset={preset} />
            <span className="text-xs">{w.presets[preset]}</span>
          </button>
        ))}
      </div>
      {asked && <LostToGrid row={row} preset={asked} onAnswer={(dropped) => (setAsked(null), dropped && onGrid(asked, dropped))} />}
      {isGridRow(row) && (
        <div className="flex flex-col gap-1">
          <button type="button" onClick={onLeave} className={`${SECONDARY} self-start`}>
            {w.leave}
          </button>
          <span className="text-xs text-muted">{w.leaveHint}</span>
        </div>
      )}
    </div>
  );
}

/** The grid a row is in, where its tracks and its columns' areas are one of the builder's grids as chosen. */
export function presetOf(row: PageRow): GridPreset | null {
  if (row.tracks === undefined) return null;
  const same = (a: GridArea, b: GridArea | undefined) => Boolean(b) && a.x === b!.x && a.y === b!.y && a.w === b!.w && a.h === b!.h;
  return (
    GRID_PRESET_IDS.find((id) => {
      const grid = GRID_PRESETS[id];
      return grid.tracks === row.tracks && grid.areas.length === row.columns.length && grid.areas.every((area, i) => same(area, row.columns[i].area));
    }) ?? null
  );
}

/** A grid as it lays the columns: each area a block, those layered over others lighter at the back. */
function GridPicture({ preset }: { preset: GridPreset }) {
  const grid: { tracks: number; areas: readonly GridArea[]; layers?: readonly number[] } = GRID_PRESETS[preset];
  const unit = 10;
  const rows = gridRowsOf(grid.areas);
  return (
    <svg aria-hidden viewBox={`0 0 ${grid.tracks * unit} ${rows * unit}`} preserveAspectRatio="none" className="h-9 w-full text-ink">
      {grid.areas.map((area, i) => (
        <rect
          key={i}
          x={(area.x - 1) * unit + 0.6}
          y={(area.y - 1) * unit + 0.6}
          width={area.w * unit - 1.2}
          height={area.h * unit - 1.2}
          rx={1.2}
          fill="currentColor"
          opacity={grid.layers ? 0.35 + 0.25 * (grid.layers[i] ?? 0) : 0.75}
          // The card's own variable, not Tailwind's colour of it: naming that one adds it to every page's stylesheet.
          style={grid.layers ? { stroke: "var(--card)" } : undefined}
          strokeWidth={grid.layers ? 1 : undefined}
        />
      ))}
    </svg>
  );
}

/** Asked when a grid has fewer columns than the row and those that go hold something (as `LostColumnsQuestion` for a layout). */
function LostToGrid({ row, preset, onAnswer }: { row: PageRow; preset: GridPreset; onAnswer: (dropped: DroppedColumns | null) => void }) {
  const words = useBuilderPanelText();
  const lw = words.layoutChoice;
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);
  const lost: PageColumn[] = columnsLostToGrid(row, preset);
  const numbers = lost.map((column) => row.columns.findIndex((c) => c.id === column.id) + 1);
  const listed = numbers.length === 1 ? String(numbers[0]) : `${numbers.slice(0, -1).join(", ")} ${lw.and} ${numbers[numbers.length - 1]}`;
  const count = countWords(
    lost.reduce((n, column) => n + column.blocks.length, 0),
    words.saved.components,
  );
  return (
    <div role="group" aria-labelledby={`lost-grid-${row.id}`} className="flex flex-col gap-3 rounded-panel bg-sunken p-3">
      <p id={`lost-grid-${row.id}`} role="status" className="text-sm">
        {fillWords(numbers.length === 1 ? lw.lostOne : lw.lostMany, { columns: listed, count })}
      </p>
      <div className="flex flex-wrap gap-2">
        <button ref={first} type="button" onClick={() => onAnswer("delete")} className={`${PILL} bg-danger-solid text-white`}>
          {lw.deleteThem}
        </button>
        <button type="button" onClick={() => onAnswer("move")} className={SECONDARY}>
          {fillWords(lw.moveThem, { n: GRID_PRESETS[preset].areas.length })}
        </button>
        <button type="button" onClick={() => onAnswer(null)} className={`${PILL} underline`}>
          {words.gridRow.keepColumns}
        </button>
      </div>
    </div>
  );
}

/**
 * A grid row's grid at the size edited (D969), under *Columns in detail*: how many equal columns it has across, and how tall its
 * rows are at least (a row grows with what is in it). Nothing on a row of lines.
 */
export function GridTrackFields({ row, onChange }: { row: PageRow; onChange: (patch: RowPatch) => void }) {
  const { size } = useSizeEdit();
  const w = useBuilderPanelText().gridRow;
  if (!isGridRow(row)) return null;
  const back = (patch: { at: PageRow["at"] }) => onChange(patch);
  return (
    <div className="flex flex-col gap-4 border-t border-line pt-4" data-grid-tracks="">
      <NumberField
        label={w.tracks}
        hint={fillWords(w.tracksHint, GRID_TRACKS)}
        value={valueAt(row, "tracks", size) ?? GRID_TRACKS.min}
        min={GRID_TRACKS.min}
        max={GRID_TRACKS.max}
        mark={<SizeMark part={row} field="tracks" label={w.tracks} onPatch={back} />}
        muted={inheritedClass(sizeSource(row, size, "tracks"), size)}
        onChange={(tracks) => onChange(setAt(row, size, { tracks }))}
      />
      <NumberField
        label={w.cellHeight}
        hint={w.cellHeightHint}
        value={valueAt(row, "cellHeight", size) ?? GRID_CELL.default}
        min={GRID_CELL.min}
        max={GRID_CELL.max}
        mark={<SizeMark part={row} field="cellHeight" label={w.cellHeight} onPatch={back} />}
        muted={inheritedClass(sizeSource(row, size, "cellHeight"), size)}
        onChange={(cellHeight) => onChange(setAt(row, size, { cellHeight }))}
      />
    </div>
  );
}

/**
 * A column's place on its row's grid at the size edited (D969): from which column and row, how many across and down, and its
 * layer where it overlaps another; or in the next free place. Where the row is no grid at that size the column's width and order
 * (`children`) show as before, and where its columns stack, those with a word on the grid's places.
 */
export function GridPlaceFields({ column, row, onChange, children }: { column: PageColumn; row: PageRow; onChange: (patch: ColumnPatch) => void; children: ReactNode }) {
  const { size } = useSizeEdit();
  const w = useBuilderPanelText().gridRow;
  const tracks = valueAt(row, "tracks", size);
  if (!tracks) return children;
  if (stackAt(row, size))
    return (
      <div className="flex flex-col gap-3">
        <p className="text-xs text-muted">{w.stacked}</p>
        {children}
      </div>
    );
  const back = (patch: { at: PageColumn["at"] }) => onChange(patch);
  const own = valueAt(column, "area", size);
  const area = own ? areaOn(own, tracks) : null;
  const others = row.columns.filter((c) => c.id !== column.id).flatMap((c) => valueAt(c, "area", size) ?? []);
  const put = (next: GridArea | null) => onChange(setAt(column, size, { area: next ? areaOn(next, tracks) : undefined }));
  const layer = valueAt(column, "layer", size) ?? 0;
  const muted = inheritedClass(sizeSource(column, size, "area"), size);
  const field = (key: keyof GridArea, label: string, max: number) =>
    area && <NumberField label={label} hint={fillWords(w.stepHint, { max })} value={area[key]} min={1} max={max} muted={muted} onChange={(n) => put({ ...area, [key]: n })} />;
  return (
    <div className="flex flex-col gap-4 border-t border-line pt-4" data-grid-place="">
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium">
          {w.place}
          <SizeMark part={column} field="area" label={w.place} onPatch={back} />
        </span>
        <span className="text-xs text-muted">{w.placeHint}</span>
      </div>
      <PlaceMap tracks={tracks} area={area} others={others.map((a) => areaOn(a, tracks))} />
      <Check
        label={w.auto}
        checked={!area}
        onChange={(auto) => put(auto ? null : { x: 1, y: gridRowsOf(others) + 1, w: 1, h: 1 })}
      />
      {area && (
        <div className="grid grid-cols-2 gap-3">
          {field("x", w.from, tracks)}
          {field("w", w.across, tracks - area.x + 1)}
          {field("y", w.fromRow, GRID_ROWS_MAX)}
          {field("h", w.down, GRID_ROWS_MAX - area.y + 1)}
        </div>
      )}
      <NumberField
        label={w.layer}
        hint={fillWords(w.layerHint, { max: GRID_LAYER_MAX })}
        value={layer}
        max={GRID_LAYER_MAX}
        mark={<SizeMark part={column} field="layer" label={w.layer} onPatch={back} />}
        muted={inheritedClass(sizeSource(column, size, "layer"), size)}
        onChange={(n) =>
          onChange(
            size !== "xl" && n === (inheritedAt(column, "layer", size) ?? 0) ? clearAt(column, size, "layer") : setAt(column, size, { layer: size === "xl" && n === 0 ? undefined : n }),
          )
        }
      />
    </div>
  );
}

/** The row's grid with the column's place drawn on it and the others' faint, so a number is seen where it lands. */
function PlaceMap({ tracks, area, others }: { tracks: number; area: GridArea | null; others: GridArea[] }) {
  const unit = 10;
  const rows = Math.max(gridRowsOf(area ? [...others, area] : others), 2);
  return (
    <svg aria-hidden viewBox={`0 0 ${tracks * unit} ${rows * unit}`} className="h-24 w-full max-w-64 rounded-md border border-line text-ink" preserveAspectRatio="none">
      {Array.from({ length: tracks - 1 }, (_, i) => (
        <line key={i} x1={(i + 1) * unit} x2={(i + 1) * unit} y1={0} y2={rows * unit} stroke="currentColor" strokeOpacity={0.15} strokeWidth={0.4} />
      ))}
      {others.map((a, i) => (
        <rect key={i} x={(a.x - 1) * unit + 0.8} y={(a.y - 1) * unit + 0.8} width={a.w * unit - 1.6} height={a.h * unit - 1.6} rx={1} fill="currentColor" opacity={0.15} />
      ))}
      {area && (
        <rect x={(area.x - 1) * unit + 0.8} y={(area.y - 1) * unit + 0.8} width={area.w * unit - 1.6} height={area.h * unit - 1.6} rx={1} style={{ fill: "var(--color-brand)" }} />
      )}
    </svg>
  );
}
