/**
 * A heading's words that take turns (D963, `HeadingBlock.turns`): the CSS, drawn with the heading that has them (`page-block.tsx`), so the
 * site's stylesheet every page loads does not carry it.
 *
 * The words sit on one another in one cell of an inline grid, so the heading keeps the widest word's room and nothing moves around them.
 * Each word rises in and out over its share of the cycle (`kz-turn-<n>` for n words, `TURN_KEYFRAMES`), started a turn after the word
 * before it. With less motion, and before CSS animation, only the first word shows (the second part as written); screen readers read
 * every word once, from a hidden line beside them.
 */

/** Seconds each word shows, unless the heading sets its own. */
export const TURN_SECONDS = 3;

/** The share of a word's turn its rise in (and out) takes, at most. */
const RISE = 0.12;

/** The keyframes of `n` words taking turns: a word is shown for 1/n of the cycle, rising in at its start and out at its end. */
export function turnKeyframes(n: number): string {
  const share = 100 / n;
  const rise = Math.min(share * RISE, 4);
  const pct = (value: number) => `${Math.round(value * 100) / 100}%`;
  return `@keyframes kz-turn-${n}{0%{opacity:0;translate:0 .45em}${pct(rise)},${pct(share - rise)}{opacity:1;translate:0 0}${pct(share)},100%{opacity:0;translate:0 -.45em}}`;
}

/** The most words taking turns: the second part and `HEADING_TURNS_MAX` others (the page model's, never imported in the browser). */
export const MOST_WORDS = 6;

const COUNTS = Array.from({ length: MOST_WORDS - 1 }, (_, i) => i + 2);

export const TURNS_CSS = `.kz-turns{display:inline grid;vertical-align:bottom}
.kz-turns>span{grid-area:1/1;white-space:nowrap}
.kz-turns>span+span{visibility:hidden}
@media (prefers-reduced-motion:no-preference){.kz-turns>span+span{visibility:visible}
.kz-turns>span{animation:var(--kz-turn-k) calc(var(--kz-turn-t) * var(--kz-turn-n)) ease-in-out calc(var(--i) * var(--kz-turn-t)) infinite both}
${COUNTS.map((n) => `.kz-turns[data-n="${n}"]{--kz-turn-n:${n};--kz-turn-k:kz-turn-${n}}`).join("\n")}}
${COUNTS.map(turnKeyframes).join("\n")}`;
