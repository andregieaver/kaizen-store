/**
 * The marbled background's CSS (`MarbleInk`), in the layer of the other gradients (motion.css). Not in the site's stylesheet: a page with
 * a marbled part carries it once (a `<style>` React hoists and keeps once per page, as `FORM_LOOK_CSS`), so the stylesheet budgets of
 * pages without one do not pay for it (`e2e/performance.spec.ts`). The lines lie on the first colour, the water; each group takes an ink
 * and keeps its width at any size. The picture is a little larger than the frame, so its drift (a slow glide and the smallest turn, only
 * while motion is welcome and the flow is not still) never shows an edge.
 */
export const MARBLE_CSS = `@layer components{
[data-fx-grad="marble"]{background-color:var(--fx-c1)}
[data-fx-grad="marble"] svg{position:absolute;inset:-6%;width:112%;height:112%;fill:none;stroke-linejoin:round;stroke-linecap:round;stroke-width:1px}
[data-fx-grad="marble"] path{vector-effect:non-scaling-stroke}
[data-fx-ink="0"]{stroke:var(--fx-c2);stroke-width:1.4px}
[data-fx-ink="1"]{stroke:var(--fx-c3)}
[data-fx-ink="2"]{stroke:var(--fx-c4)}
@media (prefers-reduced-motion:no-preference){[data-fx-flow]:not([data-fx-flow="still"]) [data-fx-grad="marble"] svg{animation:fx-marble calc(48s * var(--fx-gf)) ease-in-out infinite alternate}}
@keyframes fx-marble{to{translate:-3.5% 2.5%;rotate:1.2deg}}
}`;
