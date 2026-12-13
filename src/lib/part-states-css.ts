/**
 * The rules every page with states or clicks carries once (D966, `PartStyles` loads them only there, as a scroll path's; the canvas
 * fetches them with its motion preview): a part hidden until switched on is not shown while scripts run (without them it always is,
 * so nothing is out of reach), it comes in as it is shown (not for a visitor who prefers less motion, nor over a part's own motion), and
 * a part a click acts on shows that it can be pressed and where the keyboard is. A part's own looks are in the part stylesheet
 * (`stateRules()`).
 */
export const STATE_CSS = `@media (scripting:enabled){[data-kz-hide]:not([data-kz-on]){display:none!important}}
@media (prefers-reduced-motion:no-preference){[data-kz-hide][data-kz-on="shown"]:not([data-fx-enter],[data-fx-scroll]){animation:kz-shown .3s var(--kz-hover-ease,ease) both}}
@keyframes kz-shown{from{opacity:0;translate:0 .5rem}}
[data-kz-do]{cursor:pointer}
[data-kz-do][role="button"]:focus-visible{outline:2px solid currentColor;outline-offset:2px}`;

/** The sheet in a document drawn without React's help (the builder's canvas): once, and left there. */
export function drawStateSheet(doc: Document): void {
  if (doc.querySelector("style[data-kz-states]")) return;
  const sheet = doc.createElement("style");
  sheet.setAttribute("data-kz-states", "");
  sheet.textContent = STATE_CSS;
  doc.head.append(sheet);
}
