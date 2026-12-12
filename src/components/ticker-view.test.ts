import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { blockShowsUnbound as blockShows, blockText, pageBlockUnion, type TickerBlock } from "@/lib/page-content";
import { MIN_CHARACTERS, TICKER_CSS, TICKER_PACE, tickerPlan } from "@/lib/ticker";

import { TickerView } from "./ticker-view";

const draw = (block: TickerBlock) => renderToStaticMarkup(createElement(TickerView, { block }));

const band = (patch: Partial<TickerBlock> = {}): TickerBlock => ({
  id: "t1",
  type: "ticker",
  items: [
    { id: "a", text: "Free shipping" },
    { id: "b", text: "New this week" },
  ],
  ...patch,
});

describe("a ticker band (D963)", () => {
  it("repeats its lines until a set is wider than a screen, and moves as fast however long it is", () => {
    const short = tickerPlan(["Sale"], "•");
    expect(short.copies).toBe(Math.ceil(MIN_CHARACTERS / 7));
    const long = tickerPlan(["x".repeat(120)], "•");
    expect(long.copies).toBe(1);
    // Seconds a character, whatever the length: a set of 123 characters at the normal pace.
    expect(long.seconds).toBeCloseTo(123 * TICKER_PACE.normal, 1);
    expect(tickerPlan(["x".repeat(120)], "•", "slow").seconds).toBeGreaterThan(long.seconds);
    expect(tickerPlan(["x".repeat(120)], "•", "fast").seconds).toBeLessThan(long.seconds);
  });

  it("shows with a written line, and its words are the page's", () => {
    expect(blockShows(band())).toBe(true);
    expect(blockShows(band({ items: [{ id: "a", text: "  " }] }))).toBe(false);
    expect(blockText(band())).toBe("Free shipping. New this week");
  });

  it("is read once by a screen reader: every copy that only continues the band is hidden", () => {
    const html = draw(band());
    const readable = html.match(/<li(?![^>]*aria-hidden)[^>]*>/g) ?? [];
    expect(readable).toHaveLength(2);
    expect(html).toContain('<ul class="kz-tk-set" aria-hidden="true" data-copy="">');
    expect(html).toContain('<style data-precedence="parts" data-href="kz-ticker">');
    expect(html).toMatch(/--kz-tk-t:\d+(\.\d)?s/);
    // Its Pause switch is named (in the page's language once in the browser; the server draws the English).
    expect(html).toContain('aria-label="Pause the moving text"');
  });

  it("draws the owner's mark, or none when it is empty, and runs the other way when reversed", () => {
    expect(draw(band())).toContain('class="kz-tk-mark">•</span>');
    expect(draw(band({ mark: "✦" }))).toContain('class="kz-tk-mark">✦</span>');
    expect(draw(band({ mark: "" }))).not.toContain('class="kz-tk-mark"');
    expect(draw(band({ reverse: true }))).toContain('data-dir="right"');
  });

  it("moves only for a visitor with no preference for less motion, stops on hover, focus and Pause, and is still otherwise", () => {
    const [moving, still] = TICKER_CSS.split("@media (prefers-reduced-motion:reduce)");
    expect(moving).toContain("@media (prefers-reduced-motion:no-preference){.kz-tk-track{animation:kz-tk");
    expect(moving).toContain("[data-ticker]:is(:hover,:focus-within) .kz-tk-track");
    expect(moving).toContain("[data-ticker]:has(.kz-tk-pause :checked) .kz-tk-track{animation-play-state:paused}");
    expect(still).toContain(".kz-tk-track [data-copy],.kz-tk-pause,.kz-tk-mark{display:none}");
    expect(still).not.toContain("animation:");
    // Its size is a heading's unless the owner's Typography sets one: the default weighs nothing.
    expect(TICKER_CSS).toMatch(/^:where\(\[data-ticker\]\)\{[^}]*font-size:/);
  });

  it("keeps to its limits as it is saved", () => {
    expect(pageBlockUnion.safeParse(band()).success).toBe(true);
    expect(pageBlockUnion.safeParse(band({ items: Array.from({ length: 13 }, (_, i) => ({ id: `i${i}`, text: "x" })) })).success).toBe(false);
    expect(pageBlockUnion.safeParse(band({ mark: "abcd" })).success).toBe(false);
    expect(pageBlockUnion.safeParse({ ...band(), speed: "normal" }).success).toBe(false);
  });
});
