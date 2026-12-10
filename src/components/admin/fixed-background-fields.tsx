"use client";

import type { BackgroundAlign, RowBackground } from "@/lib/page-content";
import { backgroundMoves } from "@/lib/motion-edit";
import { useAdminText } from "./admin-text";
import { Check, Choices } from "./block-fields";

/**
 * A row's fixed background (D184) in its Background fields: the box that fixes a picture, video or gradient to the screen, and while it
 * is fixed, which part of a picture or video shows and whether it stays steady on phones (D951, Lisa's, off unless set).
 */
export function FixedBackgroundFields({
  value,
  fixed,
  onFixed,
  align,
  onAlign,
  steady,
  onSteady,
}: {
  value: RowBackground | undefined;
  fixed: boolean | undefined;
  onFixed: (fixed: boolean) => void;
  align: BackgroundAlign | undefined;
  onAlign?: (align: BackgroundAlign | undefined) => void;
  steady: boolean | undefined;
  onSteady?: (steady: boolean) => void;
}) {
  const bw = useAdminText("builder").background;
  if (!backgroundMoves(value)) return null;
  const media = value?.type === "image" || value?.type === "video";
  return (
    <>
      <Check label={bw.fixed} hint={bw.fixedHint} checked={Boolean(fixed)} onChange={onFixed} />
      {onAlign && fixed && media && (
        <Choices
          legend={bw.position}
          hint={bw.positionHint}
          options={[
            { value: "top", label: bw.top },
            { value: "middle", label: bw.middle },
            { value: "bottom", label: bw.bottom },
          ]}
          value={align ?? "middle"}
          onChange={(next) => onAlign(next === "middle" ? undefined : next)}
        />
      )}
      {onSteady && fixed && media && <Check label={bw.steady} hint={bw.steadyHint} checked={Boolean(steady)} onChange={onSteady} />}
    </>
  );
}
