/**
 * A ticker band (D963, `TickerBlock`): what it repeats and how long a pass takes, and its CSS. The CSS rides with the band
 * (`ticker-view.tsx` draws it as a `<style>` React puts in the head once), not in the site's stylesheet every page loads.
 *
 * The band is two equal sets of lines side by side, moved by half their width without end, so the second takes the first's place as it
 * leaves. Each set repeats the owner's lines until it is about `MIN_CHARACTERS` long, wider than a screen at the band's size; a pass
 * takes `TICKER_PACE` seconds a character, so a long band moves as fast as a short one.
 */
import type { TickerSpeed } from "./page-content";

/** Seconds a character takes to pass, by speed. */
export const TICKER_PACE: Record<TickerSpeed, number> = { slow: 0.2, normal: 0.12, fast: 0.07 };

/** About as many characters as one set holds at least: wider than a large screen at the band's largest size. */
export const MIN_CHARACTERS = 100;

/** How often one set repeats the lines, and the seconds a set takes to pass. A separator counts with the room around it. */
export function tickerPlan(texts: string[], mark: string, speed: TickerSpeed = "normal"): { copies: number; seconds: number } {
  const unit = texts.reduce((sum, text) => sum + text.length + mark.length + 2, 0);
  const copies = Math.max(1, Math.ceil(MIN_CHARACTERS / Math.max(1, unit)));
  return { copies, seconds: Math.round(unit * copies * TICKER_PACE[speed] * 10) / 10 };
}

/**
 * The band's rules. Its size, font and weight are a heading's unless the owner's Typography sets them (`:where()` weighs nothing, so
 * the part's own rules win). It moves only for a visitor with no preference for less motion, and stops under the pointer, on focus
 * and while its Pause switch is on (WCAG 2.2.2); with less motion its lines stand still, wrapped, with no copies or marks. Its end
 * fades out before the Pause switch, which sits over it.
 */
export const TICKER_CSS = `:where([data-ticker]){position:relative;font-size:clamp(1.5rem,1rem + 2.5vw,3rem);font-family:var(--site-heading-font,inherit);font-weight:var(--heading-weight,600);line-height:1.25}
.kz-tk-window{overflow:hidden;padding-block:.15em;mask-image:linear-gradient(90deg,transparent,#000 3rem,#000 calc(100% - 5rem),transparent calc(100% - 2.5rem))}
.kz-tk-track{display:flex;width:max-content}
.kz-tk-set{display:flex;flex:none;margin:0;padding:0;list-style:none}
.kz-tk-set>li{display:flex;align-items:center;white-space:nowrap}
.kz-tk-mark{padding-inline:.6em;opacity:.5}
.kz-tk-set>li:not(:has(.kz-tk-mark)){padding-inline-end:1.2em}
.kz-tk-pause{position:absolute;inset-inline-end:.25rem;top:50%;translate:0 -50%;display:inline-flex;align-items:center;justify-content:center;width:2rem;height:2rem;border-radius:999px;font-size:1rem;cursor:pointer;opacity:.7;background:color-mix(in srgb,currentColor 12%,transparent);backdrop-filter:blur(6px)}
.kz-tk-pause:hover,.kz-tk-pause:has(:focus-visible){opacity:1}
.kz-tk-pause:has(:focus-visible){outline:2px solid currentColor;outline-offset:2px}
.kz-tk-pause svg{width:1rem;height:1rem}
.kz-tk-pause .kz-tk-play,.kz-tk-pause:has(:checked) .kz-tk-stop{display:none}
.kz-tk-pause:has(:checked) .kz-tk-play{display:block}
@media (prefers-reduced-motion:no-preference){.kz-tk-track{animation:kz-tk var(--kz-tk-t,30s) linear infinite}
[data-ticker][data-dir=right] .kz-tk-track{animation-direction:reverse}
[data-ticker]:is(:hover,:focus-within) .kz-tk-track,[data-ticker]:has(.kz-tk-pause :checked) .kz-tk-track{animation-play-state:paused}}
@media (prefers-reduced-motion:reduce){.kz-tk-window{mask-image:none}
.kz-tk-track{display:block;width:auto}
.kz-tk-set{flex-wrap:wrap;justify-content:center;column-gap:1em}
.kz-tk-track [data-copy],.kz-tk-pause,.kz-tk-mark{display:none}}
@keyframes kz-tk{to{translate:-50% 0}}`;
