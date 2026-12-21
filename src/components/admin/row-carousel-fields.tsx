"use client";

import { GRID_COLUMNS_MAX, type PageRow } from "@/lib/page-content";
import type { RowPatch } from "@/lib/page-rows";
import { carouselAnywhere, carouselAt, setAt, sizeSource } from "@/lib/responsive";
import { carouselFits, inViewAt } from "@/lib/part-css";
import { cleanCarousel } from "@/lib/carousel-settings";

import { useAdminText } from "./admin-text";
import type { PageOwnerContext } from "./page-context";
import { useBoxWords } from "./site-box-fields";
import { CarouselFields, Check, Choices } from "./block-fields";
import { SizeMark, inheritedClass, useSizeEdit } from "./responsive-edit";

/**
 * A row's columns as a carousel (D1049), as a content grid's tiles: shown as columns or as a carousel at the size edited, how many
 * in view at once, part of the next showing, and the carousel's own settings (`CarouselFields`). In the content grid's words. Only
 * on a row that can be one (`carouselFits()`: no grid row, no modal; a row of several lines is one track of all its columns).
 */
export function RowCarouselFields({
  row,
  onChange,
  load,
}: {
  row: PageRow;
  onChange: (patch: RowPatch) => void;
  /** The editor's words action: the arrows' step is named in a catalogue it answers (`site-box.{en,nb}.ts`); the field waits for it. */
  load?: PageOwnerContext["panelWords"];
}) {
  const { size } = useSizeEdit();
  const lw = useBoxWords(load ?? undefined);
  const gw = useAdminText("builder").grid;
  if (!carouselFits(row)) return null;
  const carousel = carouselAt(row, size);
  const back = (patch: { at: PageRow["at"] }) => onChange(patch);
  return (
    <div className="flex flex-col gap-4">
      <Choices
        legend={gw.showAs}
        mark={<SizeMark part={row} field="display" label={gw.showAs} onPatch={back} />}
        muted={inheritedClass(sizeSource(row, size, "display"), size)}
        options={[
          { value: "columns", label: gw.columns },
          { value: "carousel", label: gw.carousel },
        ]}
        value={carousel ? "carousel" : "columns"}
        onChange={(display) => {
          // "grid" at a smaller size: columns there, though a larger size is a carousel (`PartSizeSettings.display`).
          const patch = setAt(row, size, { display: display === "carousel" ? "carousel" : size === "xl" ? undefined : "grid" } as Partial<PageRow>);
          // Columns at every size keep no carousel setting of their own.
          onChange(carouselAnywhere({ ...row, ...patch }) ? patch : { ...patch, peek: undefined, inView: undefined });
        }}
      />
      {carouselAnywhere(row) && (
        <>
          <p className="text-xs text-muted">{carousel ? gw.carouselHint : gw.carouselElsewhere}</p>
          {carousel && (
            <Choices
              legend={gw.columns}
              mark={<SizeMark part={row} field="inView" label={gw.columns} onPatch={back} />}
              muted={inheritedClass(sizeSource(row, size, "inView"), size)}
              options={Array.from({ length: Math.min(GRID_COLUMNS_MAX.desktop, Math.max(row.columns.length, 1)) }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
              value={String(Math.min(inViewAt(row, size), row.columns.length))}
              onChange={(n) => onChange(setAt(row, size, { inView: Number(n) }))}
            />
          )}
          {carousel && lw && (
            // How many columns an arrow moves (one setting, every size): the columns in view unless set, and never more than they are.
            <Choices
              legend={lw.arrowStep}
              options={Array.from({ length: Math.min(inViewAt(row, size), row.columns.length) }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
              value={String(Math.min(row.carousel?.step ?? inViewAt(row, size), inViewAt(row, size), row.columns.length))}
              onChange={(n) => {
                const step = Number(n) >= Math.min(inViewAt(row, size), row.columns.length) ? undefined : Number(n);
                onChange({ carousel: cleanCarousel({ ...row.carousel, step }) });
              }}
            />
          )}
          <Check label={gw.peek} checked={row.peek === true} onChange={(peek) => onChange({ peek: peek || undefined })} />
          <CarouselFields value={row.carousel} onChange={(settings) => onChange({ carousel: settings })} />
        </>
      )}
    </div>
  );
}
