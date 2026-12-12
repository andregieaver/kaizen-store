/**
 * The CSS of the scroll effects of D962 (`docs/scroll-effects.md`): a text that lights up as it is read, a part that grows to full screen,
 * lines that draw themselves, a row whose columns scroll sideways, and a row that holds while the next slides over it. Not in the site's
 * stylesheet, which every page loads: like a path's (`PATH_CSS`) it rides with the pages that have one (`PartStyles`), the builder's canvas
 * fetches it with its motion preview (`drawMoreSheet`) and the Motion tab draws it beside its sample.
 *
 * - **Light up as you read** (`read`): the runtime splits the text into words, each with its place (`--fx-i`) and the text its count
 *   (`--fx-n`); each word goes from faint (`--fx-dim`, fainter with a stronger amount) to whole over its share of the text's pass, on the
 *   text's own timeline (`--fx-read`). The pose a split text waits in is cleared, as nothing waits here.
 * - **Grow to full screen** (`unveil`): a clip from a smaller card with round corners to the part's own box, from the moment it appears until
 *   it is wholly in view (or fills the screen), in the scroll slot motion.css gives every part.
 * - **Draw with scroll** (`draw`): a separator's line widens from its middle and each stroked shape of an icon is drawn (`pathLength` 1, set by
 *   the runtime) as it rises into the screen, each on its own timeline; a timeline's line grows down to the middle of the screen.
 * - **Scroll sideways** (`sideways`, rows): the row's outer box is as tall as the screen and the way its columns travel (`data-fx-side`,
 *   `--fx-n` columns), the row stays on the screen meanwhile, and its columns (`data-row-grid`) slide past by their own width less the
 *   row's (`cqw` of the row's inner box). Where it cannot be drawn so (less motion, no scroll timelines) the columns are a strip to swipe.
 * - **Hold** (`motion.hold`, rows): the row stays on the screen (`data-fx-held`) for one screen's height of scrolling while what follows
 *   slides over it; its outer box (`data-row-hold`) takes that room back, so nothing else moves.
 *
 * The structure of a sideways row and a held row is outside the `components` layer, so it outweighs the row's own utility classes
 * (`relative`, `grid`); every effect is inside "no preference" for motion and each selector names its attribute twice, as a path's does.
 */
export const MORE_CSS = `[data-fx-side]{--fx-pw:min(85cqw,clamp(18rem,40cqw,38rem));--fx-pg:2rem}
[data-fx-side] [data-row-grid]{display:flex;flex-direction:row;flex-wrap:nowrap;gap:var(--fx-pg);overflow-x:auto;scroll-snap-type:x mandatory;overscroll-behavior-x:contain}
[data-fx-side] [data-row-grid]>*{flex:0 0 var(--fx-pw);min-width:0;scroll-snap-align:start}
@media (prefers-reduced-motion:no-preference){
[data-row-hold]{padding-bottom:var(--fx-vh,100svh);margin-bottom:calc(var(--fx-vh,100svh) * -1)}
[data-row-hold]>[data-fx-held]{position:sticky;top:0}
[data-row-hold]~*{position:relative}
@supports (animation-timeline:view()){
[data-fx-side]{--fx-run:max(40svh,calc(var(--fx-n,3) * (var(--fx-pw) + var(--fx-pg)) - 100cqw));height:calc(var(--fx-vh,100svh) + var(--fx-run));view-timeline:--fx-side block}
[data-fx-side]>[data-fx-scroll="sideways"]{position:sticky;top:0;height:var(--fx-vh,100svh);min-height:0;display:flex;flex-direction:column;justify-content:center}
[data-fx-side] [data-row-inner]{container-type:inline-size;width:100%;flex:none}
[data-fx-side] [data-row-grid]{overflow:visible;scroll-snap-type:none;width:max-content;animation:fx-s-side linear both;animation-timeline:--fx-side;animation-range:contain 0% contain 100%}
}}
@layer components{@media (prefers-reduced-motion:no-preference){
[data-fx-scroll="sideways"][data-fx-scroll],[data-fx-scroll="draw"][data-fx-scroll]{--fx-sn:none}
[data-fx-scroll="read"][data-fx-scroll]{--fx-sn:none;--fx-t0:none;--fx-o0:1;--fx-f0:none;--fx-dim:clamp(.08,calc(.5 - .3 * var(--fx-sk)),.4)}
[data-fx-scroll="unveil"][data-fx-scroll]{--fx-sn:fx-s-unveil;--fx-range:cover 0% entry 100%;--fx-r1:.5}
[data-fx-scroll="draw"][data-fx-scroll]{--fx-de:calc(.3 + .12 * var(--fx-sk))}
[data-fx-scroll="draw"] [data-fx-line]{transform-origin:top}
@supports (animation-timeline:view()){
[data-fx-scroll="read"][data-fx-split]{view-timeline:--fx-read block}
[data-fx-scroll="read"][data-fx-split] [data-fx-w][data-fx-w]{animation:fx-s-read linear both;animation-timeline:--fx-read;animation-range:cover calc(12% + 38% * var(--fx-i) / var(--fx-n,1)) cover calc(18% + 38% * var(--fx-i) / var(--fx-n,1))}
[data-fx-scroll="draw"][data-fx-scroll]{view-timeline:--fx-draw block}
[data-fx-scroll="draw"] svg:has([data-fx-d]){view-timeline:--fx-ico block}
[data-fx-scroll="draw"] [data-fx-d]{stroke-dasharray:1 1;animation:fx-s-stroke linear both;animation-timeline:--fx-ico;animation-range:cover 8% cover calc(var(--fx-de) * 100%)}
[data-fx-scroll="draw"] hr{animation:fx-s-draw linear both;animation-timeline:view();animation-range:cover 8% cover calc(var(--fx-de) * 100%)}
[data-fx-scroll="draw"] [data-fx-line]{animation:fx-s-draw-y linear both;animation-timeline:--fx-draw;animation-range:cover 50svh cover calc(100% - 50svh)}
}
@supports not (animation-timeline:view()){
[data-fx-scroll="read"][data-fx-live] [data-fx-w][data-fx-w]{opacity:clamp(var(--fx-dim),calc(var(--fx-dim) + (1 - var(--fx-dim)) * (var(--fx-p,1) - .12 - .38 * var(--fx-i) / var(--fx-n,1)) / .06),1)}
[data-fx-scroll="draw"][data-fx-live] [data-fx-d]{stroke-dasharray:1 1;stroke-dashoffset:clamp(0,calc(1 - (var(--fx-p,1) - .08) / (var(--fx-de) - .08)),1)}
[data-fx-scroll="draw"][data-fx-live] hr{scale:clamp(0,calc((var(--fx-p,1) - .08) / (var(--fx-de) - .08)),1) 1}
}
@keyframes fx-s-read{from{opacity:var(--fx-dim)}to{opacity:1}}
@keyframes fx-s-unveil{from{clip-path:inset(calc(var(--fx-sk) * 7%) calc(var(--fx-sk) * 11%) round calc(var(--fx-sk) * 28px))}to{clip-path:inset(0 round 0)}}
@keyframes fx-s-stroke{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes fx-s-draw{from{scale:0 1}to{scale:1 1}}
@keyframes fx-s-draw-y{from{scale:1 0}to{scale:1 1}}
}}
@keyframes fx-s-side{to{translate:min(0px,calc(100cqw - 100%)) 0}}`;

/** The sheet in a document drawn without React's help (the builder's canvas): once, and left there. */
export function drawMoreSheet(doc: Document): void {
  if (doc.querySelector("style[data-kz-more]")) return;
  const sheet = doc.createElement("style");
  sheet.setAttribute("data-kz-more", "");
  sheet.textContent = MORE_CSS;
  doc.head.append(sheet);
}
