"use client";

import type { CSSProperties } from "react";

import { inlinePlain } from "@/lib/inline-text";
import { TURNS_CSS, TURN_SECONDS } from "@/lib/heading-turns";

import { Inline } from "./inline-text";

/**
 * A dual heading's words that take turns in its second part (D963, `TURNS_CSS`): one on another, each a turn after the one before; a
 * screen reader reads them once, from the hidden line. The server draws them (`lazy/blocks.tsx`, as other page parts), and their script
 * loads only on a page that has them.
 */
export function HeadingTurns({ words, seconds = TURN_SECONDS }: { words: string[]; seconds?: number }) {
  return (
    <>
      <style href="kz-turns" precedence="parts">
        {TURNS_CSS}
      </style>
      <span className="sr-only">{words.map(inlinePlain).join(", ")}</span>
      <span aria-hidden className="kz-turns" data-n={words.length} style={{ "--kz-turn-t": `${seconds}s` } as CSSProperties}>
        {words.map((word, i) => (
          <span key={i} style={{ "--i": i } as CSSProperties}>
            <Inline text={word} />
          </span>
        ))}
      </span>
    </>
  );
}
