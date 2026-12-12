"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

import type { SpinBlock } from "@/lib/page-content";
import { SPIN_CSS, spinFrame, spinStep } from "@/lib/spin";

import { usePageLanguage } from "./page-language";
import { SizedPicture } from "./sized-picture";

/** Its words in the hand-written languages, loaded with the part only (any other language reads the English). */
const WORDS: Record<string, { drag: string; turn: string; of: string }> = {
  en: { drag: "Drag to turn", turn: "Turn the product", of: "{n} of {total}" },
  nb: { drag: "Dra for å snu", turn: "Snu produktet", of: "{n} av {total}" },
  sv: { drag: "Dra för att vända", turn: "Vänd produkten", of: "{n} av {total}" },
  da: { drag: "Træk for at dreje", turn: "Drej produktet", of: "{n} af {total}" },
};

/**
 * Spin the product (D964) on the site and in the builder's canvas: the photos on one another, the one turned to showing. A drag sideways
 * turns it (a whole turn as the pointer crosses the picture), round and round; the arrow keys turn it a photo, Home back to the first. To a
 * screen reader it is a slider named by the owner's description, saying which photo of how many shows. The server draws the first photo;
 * the others load with it, so turning never waits.
 */
export function SpinView({ block }: { block: SpinBlock }) {
  const lang = usePageLanguage();
  const w = Object.hasOwn(WORDS, lang) ? WORDS[lang] : WORDS.en;
  const [at, setAt] = useState(0);
  const [turned, setTurned] = useState(false);
  const drag = useRef<{ x: number; from: number; step: number } | null>(null);
  const frames = block.frames;
  const count = frames.length;
  if (count === 0) return null;
  const first = frames[0];
  const turns = count >= 2;
  const turn = (next: number) => {
    setAt(((next % count) + count) % count);
    setTurned(true);
  };
  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (!turns || event.button !== 0) return;
    drag.current = { x: event.clientX, from: at, step: spinStep(event.currentTarget.clientWidth, count) };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    if (!start) return;
    const next = spinFrame(start.from, event.clientX - start.x, start.step, count, block.reverse);
    if (next !== at) turn(next);
  };
  const up = () => {
    drag.current = null;
  };
  const key = (event: KeyboardEvent<HTMLDivElement>) => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
    if (by !== undefined) turn(at + by * (block.reverse ? -1 : 1));
    else if (event.key === "Home") turn(0);
    else if (event.key === "End") turn(count - 1);
    else return;
    event.preventDefault();
  };
  const name = block.alt.trim() || w.turn;
  return (
    <div data-spin="">
      <style href="kz-spin" precedence="parts">
        {SPIN_CSS}
      </style>
      <div
        className="kz-spin-stage"
        style={{ aspectRatio: `${first.width} / ${first.height}` }}
        {...(turns
          ? {
              role: "slider",
              tabIndex: 0,
              "aria-label": name,
              "aria-valuemin": 1,
              "aria-valuemax": count,
              "aria-valuenow": at + 1,
              "aria-valuetext": w.of.replace("{n}", String(at + 1)).replace("{total}", String(count)),
              onPointerDown: down,
              onPointerMove: move,
              onPointerUp: up,
              onPointerCancel: up,
              onKeyDown: key,
            }
          : { role: "img", "aria-label": name })}
      >
        {frames.map((frame, index) => (
          <SizedPicture
            key={`${index}-${frame.url}`}
            url={frame.url}
            small={frame.small}
            medium={frame.medium}
            width={frame.width}
            height={frame.height}
            sizes="100vw"
            alt=""
            draggable={false}
            className={index === at ? "kz-spin-frame kz-spin-on" : "kz-spin-frame"}
          />
        ))}
        {turns && block.hint !== false && (
          <span aria-hidden className="kz-spin-hint" data-gone={turned ? "" : undefined}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M7 8 3 12l4 4M17 8l4 4-4 4M3 12h18" />
            </svg>
            {w.drag}
          </span>
        )}
      </div>
    </div>
  );
}
