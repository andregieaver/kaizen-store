"use client";

import type { CSSProperties } from "react";

import type { TickerBlock } from "@/lib/page-content";
import { TICKER_CSS, tickerPlan } from "@/lib/ticker";

import { usePageLanguage } from "./page-language";

/**
 * The Pause switch's name in the hand-written languages: it loads with the band, only on a page that has one, so the visitor text every
 * page carries (`browserText()`) does not grow for it; any other language reads the English.
 */
const PAUSE: Record<string, string> = {
  en: "Pause the moving text",
  nb: "Sett den rullende teksten på pause",
  sv: "Pausa den rullande texten",
  da: "Sæt den rullende tekst på pause",
};

/**
 * A ticker band (D963) on the site and in the builder's canvas: the owner's lines passing across without end, moved by CSS alone
 * (`TICKER_CSS`, drawn with the band so other pages do not load it). The server draws it (`lazy/blocks.tsx`, as other page parts), and its
 * script loads only on a page that has one. Screen readers read the lines once: every copy that only continues the band (`data-copy`) is
 * hidden from them, and from a visitor who prefers less motion, who sees the lines still. Its Pause switch (WCAG 2.2.2) is a checkbox the
 * CSS reads (`:has(:checked)`): Pause while off, Play while on.
 */
export function TickerView({ block }: { block: TickerBlock }) {
  const lang = usePageLanguage();
  const texts = block.items.map((item) => item.text.trim()).filter(Boolean);
  if (texts.length === 0) return null;
  const mark = block.mark ?? "•";
  const { copies, seconds } = tickerPlan(texts, mark, block.speed);
  const set = (hidden: boolean) =>
    Array.from({ length: copies }, (_, copy) =>
      texts.map((text, i) => (
        <li key={`${copy}-${i}`} data-copy={hidden || copy > 0 ? "" : undefined} aria-hidden={hidden || copy > 0 || undefined}>
          <span>{text}</span>
          {mark && (
            <span aria-hidden className="kz-tk-mark">
              {mark}
            </span>
          )}
        </li>
      )),
    );
  return (
    <div data-ticker="" data-dir={block.reverse ? "right" : undefined} data-kz-ambient="" style={{ "--kz-tk-t": `${seconds}s` } as CSSProperties}>
      <style href="kz-ticker" precedence="parts">
        {TICKER_CSS}
      </style>
      <div className="kz-tk-window">
        <div className="kz-tk-track">
          <ul className="kz-tk-set">{set(false)}</ul>
          {/* The second set only continues the first as it leaves. */}
          <ul className="kz-tk-set" aria-hidden data-copy="">
            {set(true)}
          </ul>
        </div>
      </div>
      <label className="kz-tk-pause">
        <input type="checkbox" className="sr-only" aria-label={Object.hasOwn(PAUSE, lang) ? PAUSE[lang] : PAUSE.en} />
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className="kz-tk-stop">
          <rect x="6" y="5" width="4" height="14" rx="1" />
          <rect x="14" y="5" width="4" height="14" rx="1" />
        </svg>
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className="kz-tk-play">
          <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
        </svg>
      </label>
    </div>
  );
}
