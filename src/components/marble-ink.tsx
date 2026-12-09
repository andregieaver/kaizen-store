"use client";

import { MARBLE_VIEWBOX, marbleLines } from "@/lib/marble";
import { MARBLE_CSS } from "@/lib/marble-css";

/**
 * The lines of a marbled background (`@/lib/marble`), one group a colour: the inks are the gradient's colours after the first (the
 * water), taken round, and `MARBLE_CSS` gives each group its colour. Loaded only where a part has one (`lazy/blocks`): the server
 * draws it into the page as any lazy part, and its script, with the drawing's mathematics and its CSS, is the page's alone.
 */
export function MarbleInk({ inks }: { inks: number }) {
  const groups: string[][] = [[], [], []];
  for (const line of marbleLines()) groups[line.ink % Math.max(1, inks)].push(line.d);
  return (
    <>
      <style href="kz-marble" precedence="medium">
        {MARBLE_CSS}
      </style>
      <svg viewBox={MARBLE_VIEWBOX} preserveAspectRatio="xMidYMid slice" focusable="false">
        {groups.map((lines, ink) =>
          lines.length ? (
            <g key={ink} data-fx-ink={ink}>
              {lines.map((d, i) => (
                <path key={i} d={d} />
              ))}
            </g>
          ) : null,
        )}
      </svg>
    </>
  );
}
