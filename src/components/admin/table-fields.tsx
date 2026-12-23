"use client";

import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useRef, type ReactNode } from "react";

import { ListIcon } from "@/components/list-icon";
import { fillWords } from "@/lib/admin-fill";
import { ICONS, type IconName } from "@/lib/icons";
import { TABLE_CELL_MAX, TABLE_COLUMNS_MAX, TABLE_FIXED, TABLE_MAX_HEIGHT_MAX, TABLE_MOBILE, TABLE_ROWS_MAX, type TableBlock } from "@/lib/page-content";
import { addColumn, addRowTo, entriesOf, moveEntry, removeColumn, removeRowFrom, setCell, setSection, type TableData } from "@/lib/table-edit";
import { iconToken } from "@/lib/table-icons";

import { useAdminText } from "./admin-text";
import { Choices, NumberField, OptionalColor, TextField, optionsOf, type BlockEditorProps } from "./block-fields";
import { useBlocksPanelText } from "./builder-panel-text";
import { Check } from "./check-field";

const ICON_BUTTON = "inline-flex size-7 shrink-0 items-center justify-center rounded border border-line text-xs hover:bg-card disabled:opacity-40";

/**
 * A table's cells (D194) as a grid of fields: every column has its own add and remove buttons above it and every row at its end,
 * and "Add row" and "Add column" put one at the end. The first row is the header while the header is on.
 */
export function TableFields({ block, onChange }: BlockEditorProps<TableBlock>) {
  const rows = block.rows;
  const columns = rows[0]?.length ?? 1;
  const set = (next: string[][]) => onChange({ rows: next });
  const setTable = (next: TableData) => onChange({ rows: next.rows, sections: next.sections });
  const table: TableData = { rows, sections: block.sections };
  const w = useAdminText("blocksPanel").table;
  const isHeader = (r: number) => Boolean(block.header) && r === 0;
  // The cell last typed in: an icon from the palette goes into it, at the cursor (D201).
  const lastCell = useRef<{ r: number; c: number; input: HTMLInputElement } | null>(null);
  const putIcon = (name: IconName) => {
    const at = lastCell.current;
    const r = at ? Math.min(at.r, rows.length - 1) : rows.length - 1;
    const c = at ? Math.min(at.c, columns - 1) : 0;
    const text = rows[r]?.[c] ?? "";
    const pos = at && at.input.isConnected ? (at.input.selectionStart ?? text.length) : text.length;
    const next = `${text.slice(0, pos)}${iconToken(name)}${text.slice(pos)}`;
    if (next.length <= TABLE_CELL_MAX) set(setCell(rows, r, c, next));
  };
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  // Rows and dividers are each dragged by their own handle (D202); a header stays first.
  const start = block.header ? 1 : 0;
  const order = entriesOf(table, start).map((entry, i) => ("divider" in entry ? `div-${i}` : `row-${i}`));
  const dropped = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = order.indexOf(String(active.id));
    const to = order.indexOf(String(over.id));
    if (from >= 0 && to >= 0) setTable(moveEntry(table, start, from, to));
  };
  const dividerLine = (r: number, handle: ReactNode) => (
    <tr>
      <td colSpan={columns}>
        <input
          value={block.sections?.[r] ?? ""}
          maxLength={200}
          placeholder={w.sectionTitle}
          aria-label={fillWords(w.sectionAbove, { n: r + 1 })}
          className="h-8 w-full rounded border border-dashed border-line bg-sunken px-2 font-medium"
          onChange={(event) => setTable(setSection(table, r, event.target.value))}
        />
      </td>
      <td>
        <span className="flex items-center gap-1">
          {handle}
          <button type="button" className={ICON_BUTTON} aria-label={fillWords(w.removeDivider, { n: r + 1 })} title={w.removeDividerTitle} onClick={() => setTable(setSection(table, r, null))}>
            ×
          </button>
        </span>
      </td>
    </tr>
  );
  const rowLine = (cells: string[], r: number, handle: ReactNode) => (
              <tr>
                {cells.map((text, c) => (
                  <td key={c}>
                    <input
                      value={text}
                      maxLength={TABLE_CELL_MAX}
                      aria-label={block.header && r === 0 ? fillWords(w.headingOf, { c: c + 1 }) : fillWords(w.cell, { r: r + 1, c: c + 1 })}
                      className={`h-8 w-32 rounded border border-line bg-card px-2 ${block.header && r === 0 ? "font-medium" : ""}`}
                      onFocus={(event) => (lastCell.current = { r, c, input: event.currentTarget })}
                      onChange={(event) => set(setCell(rows, r, c, event.target.value))}
                    />
                  </td>
                ))}
                <td>
                  <span className="flex items-center gap-1">
                    {handle}
                    <button type="button" className={ICON_BUTTON} aria-label={fillWords(w.addRowAfter, { n: r + 1 })} title={w.addRowAfterTitle} disabled={rows.length >= TABLE_ROWS_MAX} onClick={() => setTable(addRowTo(table, r))}>
                      +
                    </button>
                    <button type="button" className={ICON_BUTTON} aria-label={fillWords(w.removeRow, { n: r + 1 })} title={w.removeRowTitle} disabled={rows.length <= 1} onClick={() => setTable(removeRowFrom(table, r))}>
                      ×
                    </button>
                    {!isHeader(r) && block.sections?.[r] == null && (
                      <button type="button" className={ICON_BUTTON} aria-label={fillWords(w.addDivider, { n: r + 1 })} title={w.addDividerTitle} onClick={() => setTable(setSection(table, r, ""))}>
                        ―
                      </button>
                    )}
                  </span>
                </td>
              </tr>
  );
  return (
    <>
      <Check label={w.header} hint={w.headerHint} checked={Boolean(block.header)} onChange={(header) => onChange({ header: header || undefined })} />
      <TextField label={w.caption} markup value={block.caption ?? ""} max={200} placeholder={w.captionPlaceholder} onChange={(caption) => onChange({ caption: caption || undefined })} />
      <div className="overflow-x-auto rounded border border-line p-2">
        <table className="border-separate border-spacing-1 text-sm">
          <thead>
            <tr>
              {rows[0]?.map((_, c) => (
                <th key={c} scope="col" className="font-normal">
                  <span className="flex items-center justify-center gap-1">
                    <button type="button" className={ICON_BUTTON} aria-label={fillWords(w.addColumnAfter, { n: c + 1 })} title={w.addColumnAfterTitle} disabled={columns >= TABLE_COLUMNS_MAX} onClick={() => set(addColumn(rows, c))}>
                      +
                    </button>
                    <button type="button" className={ICON_BUTTON} aria-label={fillWords(w.removeColumn, { n: c + 1 })} title={w.removeColumnTitle} disabled={columns <= 1} onClick={() => set(removeColumn(rows, c))}>
                      ×
                    </button>
                  </span>
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={dropped}>
            <SortableContext items={order} strategy={verticalListSortingStrategy}>
              {rows.slice(0, start).map((cells, r) => (
                <tbody key={`head-${r}`}>{rowLine(cells, r, null)}</tbody>
              ))}
              {(() => {
                let index = 0;
                return rows.slice(start).flatMap((cells, i) => {
                  const r = i + start;
                  const out: ReactNode[] = [];
                  if (block.sections?.[r] != null) {
                    out.push(
                      <SortableRows key={`div-${r}`} id={`div-${index}`} label={fillWords(w.dividerAbove, { n: r + 1 })}>
                        {(handle) => dividerLine(r, handle)}
                      </SortableRows>,
                    );
                    index++;
                  }
                  out.push(
                    <SortableRows key={`row-${r}`} id={`row-${index}`} label={fillWords(w.row, { n: r + 1 })}>
                      {(handle) => rowLine(cells, r, handle)}
                    </SortableRows>,
                  );
                  index++;
                  return out;
                });
              })()}
            </SortableContext>
          </DndContext>
        </table>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="min-h-9 rounded border border-line px-3 text-sm hover:bg-card disabled:opacity-40" disabled={rows.length >= TABLE_ROWS_MAX} onClick={() => setTable(addRowTo(table))}>
          {w.addRow}
        </button>
        <button type="button" className="min-h-9 rounded border border-line px-3 text-sm hover:bg-card disabled:opacity-40" disabled={columns >= TABLE_COLUMNS_MAX} onClick={() => set(addColumn(rows))}>
          {w.addColumn}
        </button>
      </div>
      <p className="text-xs text-muted">{fillWords(w.limits, { rows: TABLE_ROWS_MAX, columns: TABLE_COLUMNS_MAX })}</p>
      <TableIconPalette onPick={putIcon} />
    </>
  );
}

/** The icons that can go in a cell (D201): the common ones as buttons, the rest from a list; each puts `{{name}}` in the cell last typed in. */
const TABLE_ICONS: IconName[] = ["check", "x", "minus", "plus", "circleCheck", "circleAlert", "star", "heart", "thumbsUp", "info"];
function TableIconPalette({ onPick }: { onPick: (name: IconName) => void }) {
  const w = useAdminText("blocksPanel").table;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm font-medium">{w.icons}</legend>
      <p className="text-xs text-muted">{fillWords(w.iconsHint, { token: "{{check}}" })}</p>
      <div className="flex flex-wrap items-center gap-1">
        {TABLE_ICONS.map((name) => (
          // The press keeps the focus in the cell, so the icon goes where the cursor is.
          <button key={name} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => onPick(name)} aria-label={fillWords(w.putIcon, { name: ICONS[name] })} title={ICONS[name]} className="flex size-9 items-center justify-center rounded border border-line hover:bg-card">
            <ListIcon name={name} className="size-5" />
          </button>
        ))}
        <select aria-label={w.moreIcons} value="" onChange={(event) => event.target.value && onPick(event.target.value as IconName)} className="h-9 rounded border border-line bg-card px-2 text-sm">
          <option value="">{w.more}</option>
          {(Object.keys(ICONS) as IconName[]).map((name) => (
            <option key={name} value={name}>
              {ICONS[name]}
            </option>
          ))}
        </select>
      </div>
    </fieldset>
  );
}

/** One row of the table's grid (a body of its own, with the divider above it) that can be dragged by its handle (D200). */
function SortableRows({ id, label, children }: { id: string; label: string; children: (handle: ReactNode) => ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const w = useAdminText("blocksPanel").table;
  const handle = (
    <button type="button" {...attributes} {...listeners} aria-label={fillWords(w.drag, { name: label })} title={w.dragTitle} className={`${ICON_BUTTON} cursor-grab touch-none active:cursor-grabbing`}>
      <span aria-hidden>⠿</span>
    </button>
  );
  return (
    <tbody ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={isDragging ? "relative z-10 bg-card shadow-lg" : undefined}>
      {children(handle)}
    </tbody>
  );
}

/** How a table looks and behaves on a phone (D194). */
export function TableStyleFields({ block, onChange }: BlockEditorProps<TableBlock>) {
  const all = useBlocksPanelText();
  const w = all.table;
  return (
    <>
      <Choices
        legend={w.onPhone}
        options={optionsOf(TABLE_MOBILE, all.lists.tableMobile)}
        value={block.mobile ?? "stack"}
        onChange={(mobile) => onChange({ mobile: mobile === "stack" ? undefined : mobile })}
      />
      <p className="text-xs text-muted">
        {(block.mobile ?? "stack") === "stack" ? w.stackHint : w.scrollHint}
      </p>
      <Choices legend={w.scrollInside} options={optionsOf(TABLE_FIXED, all.lists.tableFixed)} value={block.fixedHeader ?? "popup"} onChange={(fixedHeader) => onChange({ fixedHeader: fixedHeader === "popup" ? undefined : fixedHeader })} />
      <p className="text-xs text-muted">{w.scrollInsideHint}</p>
      {(block.fixedHeader ?? "popup") !== "never" && (
        <NumberField label={w.maxHeight} value={block.maxHeight ?? 0} min={0} max={TABLE_MAX_HEIGHT_MAX} unit="px" onChange={(maxHeight) => onChange({ maxHeight: maxHeight >= 120 ? maxHeight : undefined })} />
      )}
      <Check label={w.rowHeaders} hint={w.rowHeadersHint} checked={Boolean(block.rowHeaders)} onChange={(rowHeaders) => onChange({ rowHeaders: rowHeaders || undefined })} />
      <Check label={w.striped} checked={Boolean(block.striped)} onChange={(striped) => onChange({ striped: striped || undefined })} />
      <OptionalColor label={w.iconColour} hint={w.iconColourHint} value={block.iconColor} fallback="#16a34a" onChange={(iconColor) => onChange({ iconColor })} />
      {block.header && (
        <>
          <OptionalColor label={w.headerColour} hint={w.pageText} value={block.headerColor} fallback="#111111" onChange={(headerColor) => onChange({ headerColor })} />
          <OptionalColor label={w.headerBackground} hint={w.headerBackgroundHint} value={block.headerBackground} fallback="#f5f5f4" onChange={(headerBackground) => onChange({ headerBackground })} />
        </>
      )}
      {block.sections?.some((title) => title != null) && (
        <>
          <OptionalColor label={w.sectionColour} hint={w.pageText} value={block.sectionColor} fallback="#111111" onChange={(sectionColor) => onChange({ sectionColor })} />
          <OptionalColor label={w.sectionBackground} hint={w.surface} value={block.sectionBackground} fallback="#f5f5f4" onChange={(sectionBackground) => onChange({ sectionBackground })} />
        </>
      )}
      {block.striped && (
        <>
          <OptionalColor label={w.stripeColour} hint={w.pageText} value={block.stripeColor} fallback="#111111" onChange={(stripeColor) => onChange({ stripeColor })} />
          <OptionalColor label={w.stripeBackground} hint={w.surface} value={block.stripeBackground} fallback="#f5f5f4" onChange={(stripeBackground) => onChange({ stripeBackground })} />
        </>
      )}
    </>
  );
}
