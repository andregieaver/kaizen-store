/**
 * A scroll path's CSS (D961, `docs/scroll-paths.md`), in the layer of the other effects (motion.css). Not in the site's stylesheet:
 * a page with a path carries it once (`PartStyles`, a `<style>` React hoists and keeps once per page, as `MARBLE_CSS`), the builder's
 * canvas fetches it when its motion preview is turned on (`drawPathSheet`) and the Motion tab's path panel draws it beside its preview,
 * so the stylesheet budgets of pages without a path do not pay for it (`e2e/performance.spec.ts`).
 *
 * A path's part has four animation slots where the others have three: entrance, the way in, the way out, ambient. The way in goes from
 * the pose its part is given (`--fx-t*`) to its own place between two waypoints (`--fx-range`); with `data-fx-out` the way out goes to
 * its pose (`--fx-u*`) between two more (`--fx-orange`), after the way in and holding only forwards, so before its first waypoint it
 * is not there at all. Every channel is reset on the part itself, so a path never takes a parent path's numbers. Each selector names
 * the attribute twice, to outweigh motion.css's rules for every part whichever sheet comes first. Where CSS has no scroll timelines
 * (Firefox) the runtime gives each part `--fx-p` and the waypoints as shares of its pass (`--fx-r0`/`--fx-r1`, `--fx-q0`/`--fx-q1`).
 */
export const PATH_CSS = `@layer components{@media (prefers-reduced-motion:no-preference){
[data-fx-scroll="path"][data-fx-scroll]{--fx-sn:fx-s-path-in;--fx-so:none;--fx-so-on:none;--fx-sease:cubic-bezier(.33,1,.68,1);--fx-oease:cubic-bezier(.32,0,.67,0);--fx-range:cover 0% cover 50%;--fx-orange:exit 0% cover 100%;--fx-r1:.5;--fx-q0:.5;--fx-q1:1;--fx-tx:0px;--fx-ty:0px;--fx-ts:1;--fx-to:1;--fx-tr:0deg;--fx-tf:none;--fx-ux:0px;--fx-uy:0px;--fx-us:1;--fx-uo:1;--fx-ur:0deg;--fx-uf:none;animation-name:var(--fx-en),var(--fx-sn-on),var(--fx-so-on),var(--fx-fn);animation-duration:var(--fx-dur,.7s),1s,1s,var(--fx-fdur,3s);animation-timing-function:var(--fx-ease,cubic-bezier(.22,1,.36,1)),var(--fx-sease),var(--fx-oease),ease-in-out;animation-delay:calc(var(--fx-delay,0s) + var(--fx-i,0) * var(--fx-stagger,0s)),0s,0s,0s;animation-fill-mode:backwards,both,forwards,both;animation-iteration-count:1,1,1,infinite;animation-direction:normal,normal,normal,alternate}
[data-fx-scroll="path"][data-fx-out]{--fx-so:fx-s-path-out}
@supports (animation-timeline:view()){[data-fx-scroll="path"][data-fx-scroll]{--fx-sn-on:var(--fx-sn);--fx-so-on:var(--fx-so);animation-duration:var(--fx-dur,.7s),auto,auto,var(--fx-fdur,3s);animation-timeline:auto,var(--fx-tl),var(--fx-tl),auto;animation-range:normal,var(--fx-range),var(--fx-orange),normal}}
@supports not (animation-timeline:view()){[data-fx-scroll="path"][data-fx-scroll][data-fx-live]{--fx-sn-on:var(--fx-sn);--fx-so-on:var(--fx-so);animation-play-state:running,paused,paused,running;animation-delay:calc(var(--fx-delay,0s) + var(--fx-i,0) * var(--fx-stagger,0s)),calc(-1s * clamp(0,(var(--fx-p,0) - var(--fx-r0)) / (var(--fx-r1) - var(--fx-r0)),1)),calc(-1s * clamp(0,(var(--fx-p,0) - var(--fx-q0)) / (var(--fx-q1) - var(--fx-q0)),1)),0s}}
@keyframes fx-s-path-in{from{translate:var(--fx-tx) var(--fx-ty);scale:var(--fx-ts);rotate:var(--fx-tr);opacity:var(--fx-to);filter:var(--fx-tf)}}
@keyframes fx-s-path-out{to{translate:var(--fx-ux) var(--fx-uy);scale:var(--fx-us);rotate:var(--fx-ur);opacity:var(--fx-uo);filter:var(--fx-uf)}}
}}`;

/** The sheet in a document drawn without React's help (the builder's canvas): once, and left there. */
export function drawPathSheet(doc: Document): void {
  if (doc.querySelector("style[data-kz-path]")) return;
  const sheet = doc.createElement("style");
  sheet.setAttribute("data-kz-path", "");
  sheet.textContent = PATH_CSS;
  doc.head.append(sheet);
}
