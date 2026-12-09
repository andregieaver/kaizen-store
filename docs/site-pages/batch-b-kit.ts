// Batch B's helpers for the drawn moments of its pages (page builder, integrations, custom extensions, get started, themes), which the kit
// (ink.ts, ink-rows.ts) does not have: the frame of an HTML component in the look's fonts and colours, its words in both languages, the
// script that shows Norwegian on the Norwegian page and starts the one motion once it is in view, and a row of one column for a full-width
// block (the integrations directory, the theme list). Made as the front page's octopus is (home.test.ts, `octopusHtml()`): an HTML component
// is a sandboxed frame of its own (src/lib/html-frame.ts) with the page's address as its base, so its words are swapped by its own script.
import { GRAPHITE, INDIGO, INK, MIST, PAPER, SAFFRON, SEAM, STONE } from "./ink";
import { pad } from "./parts";

export { GRAPHITE, INDIGO, INK, MIST, PAPER, SAFFRON, SEAM, STONE };

const FONT = "/api/fonts/files";
/** Mona Sans's Latin file and Inter's, as the site serves them (the front page's, home.test.ts). */
const MONA_FILE = "44e710b0717b17343dd52dd731b9d9ef";
const INTER_FILE = "c940764593d0fe5d596be327ca755885";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** A drawn word in English, with its Norwegian beside it for the script to show on `/no`. */
export const say = (en: string, nb: string, cls = "", tag = "span") => `<${tag}${cls ? ` class="${cls}"` : ""} data-no="${esc(nb)}">${esc(en)}</${tag}>`;

/** A drawing's label for a screen reader, in both languages. */
export const label = (en: string, nb: string) => `role="img" aria-label="${esc(en)}" data-no-label="${esc(nb)}"`;

/** The frame's own CSS: the look's fonts, a see-through frame (or the browser paints it opaque), Inter in Mist. */
export const FRAME_CSS = [
  `@font-face{font-family:"Mona Sans";font-weight:400 700;font-display:swap;src:url(${FONT}/${MONA_FILE}.woff2) format("woff2")}`,
  `@font-face{font-family:Inter;font-weight:400 700;font-display:swap;src:url(${FONT}/${INTER_FILE}.woff2) format("woff2")}`,
  ":root{color-scheme:normal}html,body{background:transparent;margin:0}",
  `body{font-family:Inter,system-ui,sans-serif;color:${MIST};-webkit-font-smoothing:antialiased}*{box-sizing:border-box}`,
  `.d{font-family:"Mona Sans",Inter,system-ui,sans-serif;letter-spacing:-.01em;color:${PAPER}}`,
].join("");

/**
 * The frame's script: Norwegian on a Norwegian page (`/no/…`, the house store's `/s/kaizenaflow/no/…` locally); then, with motion allowed and
 * a way to see the drawing come into view, the class `ready` (the start of the motion) and `go` once it is in view, or after nine seconds.
 * Without it the drawing stays at its end, which reads whole.
 */
export const FRAME_SCRIPT =
  "<script>(()=>{const r=document.documentElement;" +
  "if(/\\/no(\\/|$)/.test(new URL(document.baseURI).pathname)){r.lang='nb';" +
  "for(const e of document.querySelectorAll('[data-no]'))e.textContent=e.getAttribute('data-no');" +
  "for(const e of document.querySelectorAll('[data-no-label]'))e.setAttribute('aria-label',e.getAttribute('data-no-label'))}" +
  "if(!matchMedia('(prefers-reduced-motion:no-preference)').matches||!('IntersectionObserver' in window))return;" +
  "r.classList.add('ready');let done=false;const go=()=>{if(done)return;done=true;requestAnimationFrame(()=>requestAnimationFrame(()=>r.classList.add('go')))};" +
  "const o=new IntersectionObserver((e)=>{if(e.some((x)=>x.isIntersecting))go()},{threshold:.35});o.observe(document.body);setTimeout(go,9000)})()</script>";

/** An HTML component's document: its CSS (the frame's, then its own), its body and the script. */
export const frameHtml = (css: string, body: string) => `<style>${FRAME_CSS}${css}</style>${body}${FRAME_SCRIPT}`;

/** A row of one column on ink: a headline and its paragraph, then blocks across the page's width (a directory, the theme list). */
export const wideRow = (
  id: () => string,
  o: { head: unknown[]; blocks: unknown[]; htmlId?: string; graphite?: boolean; top?: number; bottom?: number },
) => ({
  id: id(),
  type: "row",
  layout: "1",
  moreLines: ["1"],
  ...(o.htmlId ? { htmlId: o.htmlId } : {}),
  gap: 40,
  contentMax: 1200,
  style: pad(o.top ?? 112, 24, o.bottom ?? 120),
  background: { type: "color", color: o.graphite ? GRAPHITE : INK },
  ...(o.graphite ? { border: { style: "solid", color: SEAM, width: { top: 1, left: 0, right: 0, bottom: 1 } } } : {}),
  at: { md: { gap: 32 }, sm: { gap: 28, contentMax: 440, style: pad(72, 20, 72) } },
  columns: [{ id: id(), blocks: o.head }, { id: id(), blocks: o.blocks }],
});

/** The look's own CSS for cards on ink (the directory): the title in Paper and Mona Sans, the filter chips on hairlines. */
export const CARDS_CSS = [
  `.kz-cards [data-kz-text=title]{font-family:"Mona Sans",ui-sans-serif,system-ui,sans-serif;color:${PAPER};letter-spacing:-.01em}`,
  `.kz-cards [data-kz-text=body]{color:${MIST}}`,
];
