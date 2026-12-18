"use client";

import { fillWords } from "@/lib/admin-fill";
import { COLUMN_MIN_HEIGHT_MAX, COLUMN_VERTICAL, type ColumnJustify, type ColumnVertical, type PageColumn, type PageRow } from "@/lib/page-content";
import type { ColumnPatch } from "@/lib/page-rows";
import { clearAt, inheritedAt, setAt, sizeSource, valueAt } from "@/lib/responsive";

import { useAdminText } from "./admin-text";
import { Choices } from "./block-fields";
import { NumberField } from "./page-builder-fields";
import { SizeMark, inheritedClass, useSizeEdit } from "./responsive-edit";

/** The words of a column's place top to bottom: a side-by-side column's places along it (`COLUMN_JUSTIFY`), which read the same. */
const WORDS: Record<ColumnVertical, ColumnJustify> = { top: "start", middle: "center", bottom: "end", spread: "between" };

/**
 * How tall a column is at least (per size, D1048) and where its components sit from top to bottom, one under another: *Spread out*
 * puts a heading at its top and a button at its foot. Its words are the row's height's and a side-by-side column's places.
 */
export function ColumnHeightFields({ column, onChange }: { column: PageColumn; row: PageRow; onChange: (patch: ColumnPatch) => void }) {
  const { size } = useSizeEdit();
  const w = useAdminText("builder");
  const back = (patch: { at: PageColumn["at"] }) => onChange(patch);
  return (
    <div className="flex flex-col gap-4">
      <NumberField
        label={w.row.height}
        hint={fillWords(w.row.upTo, { max: COLUMN_MIN_HEIGHT_MAX })}
        value={valueAt(column, "minHeight", size) ?? 0}
        max={COLUMN_MIN_HEIGHT_MAX}
        mark={<SizeMark part={column} field="minHeight" label={w.row.height} onPatch={back} />}
        muted={inheritedClass(sizeSource(column, size, "minHeight"), size)}
        onChange={(next) =>
          onChange(
            size !== "xl" && next === (inheritedAt(column, "minHeight", size) ?? 0)
              ? clearAt(column, size, "minHeight")
              : setAt(column, size, { minHeight: size === "xl" && next === 0 ? undefined : next }),
          )
        }
      />
      {!column.inline && (
        <Choices
          legend={w.dialogs.whereTheySit}
          options={(Object.keys(COLUMN_VERTICAL) as ColumnVertical[]).map((value) => ({ value, label: w.dialogs.justify[WORDS[value]] }))}
          value={column.vertical ?? "top"}
          onChange={(next) => onChange({ vertical: next === "top" ? undefined : next })}
        />
      )}
    </div>
  );
}
