import { readFileSync } from "node:fs";
import { join } from "node:path";

import postcss from "postcss";
import { createElement, type ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { DrawerBackground } from "@/components/drawer-background";
import { MOTION_SHEET } from "@/components/motion-support";
import { PageArticle } from "@/components/page-article";
import { HeaderStageLayers } from "@/components/site-parts";

import { LAYERS, minify, motionSheet } from "../../scripts/motion-sheet.mjs";
import type { BackgroundLayer } from "./background-layers";
import { MARBLE_CSS } from "./marble-css";
import { BACKGROUND_IDS, ENTER_IDS, GRADIENT_FLOWS, GRADIENT_STYLES, HOVER_IDS, MORE_SCROLL, SCROLL_IDS, type PartMotion } from "./motion";
import { motionNeeds } from "./motion-attrs";
import { MORE_CSS } from "./motion-more-css";
import { PATH_CSS } from "./motion-path-css";
import { newPageContent, type PageBlock, type PageColumn, type PageRow } from "./page-content";

vi.mock("server-only", () => ({}));
vi.mock("@/server/place-lang", () => ({ placeLang: async () => "nb" }));

/**
 * The catalogue (`motion.ts`) and the stylesheet (`src/app/motion.css`) are two halves of one thing: an effect an owner can
 * pick that the stylesheet does not draw would silently do nothing.
 */
const css = readFileSync(join(process.cwd(), "src/app/motion.css"), "utf8");
const globals = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
/** The admin's own Tailwind entry (bloat review step 2.11), which draws the same effects on the builder's canvas. */
const adminEntry = readFileSync(join(process.cwd(), "src/app/admin/admin-entry.css"), "utf8");

const selectorFor = (attribute: string, id: string) => new RegExp(`\\[data-fx-${attribute}="${id}"\\]`);

describe("motion.css", () => {
  it("is not in the site's stylesheet: the pages that draw motion link it (D1021)", () => {
    expect(globals).not.toMatch(/@import\s+["'][^"']*motion\.css["']/);
  });

  it("never starts an entrance that plays as the page loads at nothing, so the first row is the page's largest paint at once", () => {
    // Chrome counts an element for LCP only once it is painted visible: a heading fading in from 0 was counted 1.1 s late.
    expect(css).toMatch(/\[data-fx-trigger="load"\],\s*\[data-fx-trigger="load"\] \[data-fx-enter\] \{\s*--fx-o-floor: 0\.01;/);
    for (const name of ["fx-in", "fx-pop", "fx-clip"]) {
      const rule = css.slice(css.indexOf(`@keyframes ${name} {`));
      expect(rule.slice(0, rule.indexOf("}"))).toContain("opacity: max(var(--fx-o0), var(--fx-o-floor, 0));");
    }
  });

  it("is imported by the admin's entry too, after Tailwind", () => {
    expect(adminEntry.indexOf('@import "../motion.css"')).toBeGreaterThan(adminEntry.indexOf('@import "tailwindcss"'));
  });

  it.each(ENTER_IDS)("draws the entrance %s", (id) => expect(css).toMatch(selectorFor("enter", id)));
  // Moving with the pointer (D968) has no rule: the runtime moves the part each frame (`FOLLOW` in `motion-runtime.ts`).
  const RUNTIME_HOVER: readonly string[] = ["follow"];
  it.each(HOVER_IDS.filter((id) => !RUNTIME_HOVER.includes(id)))("draws the hover effect %s", (id) => expect(css).toMatch(selectorFor("hover", id)));
  it.each(RUNTIME_HOVER)("leaves the hover effect %s to the runtime", (id) => {
    expect(readFileSync(join(process.cwd(), "src/lib/motion-runtime.ts"), "utf8")).toMatch(selectorFor("hover", id));
  });
  // A scroll path's rules ride with the pages that have one (`PATH_CSS`), as the marbled gradient's do, and so do D962's (`MORE_CSS`).
  const sheetOf = (id: string) => (id === "path" ? PATH_CSS : (MORE_SCROLL as readonly string[]).includes(id) ? MORE_CSS : css);
  it.each(SCROLL_IDS)("draws the scroll effect %s", (id) => expect(sheetOf(id)).toMatch(selectorFor("scroll", id)));
  it.each(BACKGROUND_IDS)("draws the background effect %s", (id) => {
    const scrolls = ["parallax", "zoom-scroll", "blur-scroll", "fade-scroll"].includes(id);
    expect(css).toMatch(selectorFor(scrolls ? "scroll" : "bgm", scrolls ? `bg-${id}` : id));
  });
  // The marbled one's CSS rides with its lines (`MARBLE_CSS`), not in the stylesheet every page loads.
  it.each(Object.keys(GRADIENT_STYLES))("draws the gradient %s", (id) => expect(id === "marble" ? MARBLE_CSS : css).toMatch(selectorFor("grad", id)));
  it.each(Object.keys(GRADIENT_FLOWS).filter((f) => f !== "still"))("times the flow %s", (id) =>
    expect(css).toMatch(selectorFor("flow", id)),
  );

  it("has a keyframes rule for every animation it names", () => {
    const declared = new Set([...css.matchAll(/@keyframes ([\w-]+)/g)].map((m) => m[1]));
    const used = new Set<string>();
    for (const m of css.matchAll(/--fx-(?:en|sn|so|fn):\s*([\w-]+);/g)) used.add(m[1]);
    for (const m of css.matchAll(/animation:\s*([\w-]+)\s/g)) used.add(m[1]);
    used.delete("none");
    expect(used.size).toBeGreaterThan(15);
    for (const name of used) expect(declared, `@keyframes ${name}`).toContain(name);
  });

  it("names each keyframes rule once: a second of the same name silently takes the first one's place", () => {
    const names = [...css.matchAll(/@keyframes ([\w-]+)/g)].map((m) => m[1]);
    expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
  });

  it("puts every effect where 'reduce motion' turns it off, and never animates layout", () => {
    // Everything that moves is inside `prefers-reduced-motion: no-preference`; the ones outside are structure and the no-script rule.
    const outside = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n {2}\}\n/g, "");
    expect(outside).not.toMatch(/animation-name|animation:\s*fx-(?:in|slide|turn|blob|failsafe)\b/);
    const layout = /(?:^|[\s{;])(?:width|height|top|left|right|bottom|margin[\w-]*|padding[\w-]*)\s*:[^;{}]*;/;
    for (const keyframes of css.matchAll(/@keyframes [\w-]+ \{([\s\S]*?)\n {2,4}\}\n/g))
      expect(keyframes[1]).not.toMatch(layout);
  });

  it("shows everything without scripts, and lets the runtime stand the failsafe down", () => {
    expect(css).toContain("@media (scripting: none)");
    expect(css).toContain("html:not([data-fx-ready])");
    expect(css).toMatch(/fx-failsafe 400ms ease 4s/);
  });

  it("times an entrance by its own duration and delay (D179 phase 3), never by a parent's", () => {
    expect(css).toMatch(/@property --fx-duration \{\s*syntax: "\*";\s*inherits: false;\s*\}/);
    expect(css).toContain("--fx-dur: var(--fx-duration, 700ms);");
    expect(css).toContain("animation-delay: calc(var(--fx-delay, 0ms)");
  });

  it("uses no file of its own: colours, gradients and an inline noise only", () => {
    const urls = [...css.matchAll(/url\(([^)]*)\)/g)].map((m) => m[1]);
    expect(urls.length).toBe(1);
    expect(urls[0]).toMatch(/^"data:image\/svg\+xml,/);
    expect(css).not.toMatch(/@import/);
  });
});

// ---------------------------------------------------------------------------
// The motion sheet (D1021): what links it, and the file it is served as
// ---------------------------------------------------------------------------

/** Every `data-fx-*` attribute the sheet's selectors name. */
const styled = [...new Set([...css.matchAll(/\[data-fx-([a-z-]+)/g)].map((m) => m[1]))].sort();

/**
 * Set by the motion runtime in the browser, never by the server, and only on a part (or a page) that already carries one of the
 * attributes in `SOURCES`, so they need no page setting of their own.
 */
const RUNTIME_ONLY: Record<string, string> = {
  in: "a part that has reached its waypoint (`data-fx-trigger`, `data-fx-each`)",
  ready: "the document, once the runtime runs (a page with a waypoint, split text or a scroll effect)",
  live: "a scroll effect the runtime feeds where CSS has no scroll timelines (`data-fx-scroll`)",
  split: "text the runtime has split (`data-fx-text`, `data-fx-scroll=\"read\"`)",
  w: "a word of split text",
  g: "a group of letters of split text",
  sr: "the whole text of split text, for screen readers",
};

const doc = (text: string) => ({ type: "doc" as const, content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text }] }] });
const heading = (motion?: PartMotion): PageBlock => ({ id: "h", type: "heading", text: "Hi", level: 2, ...(motion && { motion }) }) as PageBlock;
const prose = (): PageBlock => ({ id: "t", type: "richText", doc: doc("Text") }) as PageBlock;
const column = (blocks: PageBlock[], extra: Partial<PageColumn> = {}): PageColumn => ({ id: "c", blocks, ...extra });
const row = (columns: PageColumn[], extra: Partial<PageRow> = {}): PageRow => ({ id: "r", type: "row", layout: "1", columns, ...extra }) as PageRow;
/** A page whose first row is plain, so what is tested is below the fold. */
const below = (tested: PageRow): PageRow[] => [row([column([prose()])], {}), { ...tested, id: "r2" }].map((r, i) => ({ ...r, id: `r${i}` }));
const picture = { url: "https://cdn.example/bg.webp", width: 1600, height: 900 };
const image = { type: "image" as const, image: picture, overlay: null };
const gradient = (style: "aurora" | "mesh", grain = false) => ({ type: "gradient" as const, style, colors: ["#112233", "#445566"], ...(grain && { grain }) });
const layered = (layer: BackgroundLayer): PageRow[] => [row([column([prose()])], { backgroundLayers: [layer] })];
const glow = { id: "l", type: "glow", color: "#d946ef", x: 50, y: 50, width: 60, height: 60 } as BackgroundLayer;

/**
 * For every attribute the sheet styles, a page that carries it: the server must draw the attribute on it and link the sheet with it.
 * Whatever writes a new attribute adds its page here, and `motionNeeds()` sets `css` for the setting that writes it.
 */
const SOURCES: Record<string, PageRow[]> = {
  enter: below(row([column([heading({ enter: { effect: "fade-up" } })])])),
  trigger: below(row([column([heading({ enter: { effect: "fade-up" } })])])),
  text: below(row([column([heading({ enter: { effect: "words" } })])])),
  each: below(row([column([prose()]), { ...column([prose()]), id: "c2" }], { layout: "2", motion: { enter: { effect: "fade-up", stagger: 120 } } } as Partial<PageRow>)),
  nofade: [row([column([{ id: "i", type: "image", image: { ...picture, alt: "A" }, caption: "", motion: { enter: { effect: "fade" } } } as PageBlock])])],
  hover: [row([column([{ id: "b", type: "button", label: "Go", href: "/x", motion: { hover: { effect: "lift" } } } as PageBlock])])],
  scroll: [row([column([heading({ scroll: { effect: "parallax" } })])])],
  clip: [row([column([heading({ hover: { effect: "grow" } })])])],
  gradient: [row([column([prose()])], { background: gradient("mesh") })],
  flow: [row([column([prose()])], { background: gradient("mesh") })],
  grad: [row([column([prose()])], { background: gradient("mesh") })],
  blob: [row([column([prose()], { background: gradient("aurora") })])],
  grain: [row([column([prose()])], { background: gradient("mesh", true) })],
  bgroot: [row([column([prose()])], { background: image, backgroundMotion: { effect: "ken-burns" } })],
  layer: [row([column([prose()])], { background: image, backgroundMotion: { effect: "ken-burns" } })],
  bgm: [row([column([prose()])], { background: image, backgroundMotion: { effect: "ken-burns" } })],
  tl: below(row([column([prose()])], { background: image, backgroundMotion: { effect: "parallax" } })),
  layers: layered(glow),
  bglayer: layered(glow),
  glow: layered(glow),
  soft: layered({ ...glow, blur: 12 } as BackgroundLayer),
  amb: layered({ ...glow, ambient: "breathe" } as BackgroundLayer),
  disc: layered({ id: "l", type: "horizon", color: "#d946ef", fill: "#07051a", y: 64 } as BackgroundLayer),
  pic: layered({ id: "l", type: "picture", image: picture, x: 30, y: 40, width: 60, fade: "edges" } as BackgroundLayer),
  fade: layered({ id: "l", type: "picture", image: picture, x: 30, y: 40, width: 60, fade: "edges" } as BackgroundLayer),
  pattern: layered({ id: "l", type: "pattern", pattern: "grid", color: "#ffffff", opacity: 9 } as BackgroundLayer),
};

const NO_THEME = { elements: undefined, sections: undefined };
const draw = (element: ReactElement) => renderToString(element).replace(/<!-- -->/g, "");
const drawPage = (rows: PageRow[]) =>
  draw(createElement(PageArticle, { content: { ...newPageContent(), title: "Motion", slug: "motion", rows }, place: { pageId: "p", owner: null, theme: NO_THEME } }));
const linksSheet = (html: string) => html.split(`href="${MOTION_SHEET}"`).length - 1;

describe("the motion sheet (D1021)", () => {
  it("is named by every attribute the sheet styles: a page that carries one links the sheet", () => {
    expect(styled.length).toBeGreaterThan(30);
    for (const name of styled) {
      if (name in RUNTIME_ONLY) continue;
      expect(SOURCES[name], `motion.css styles [data-fx-${name}]; add the page setting that writes it to SOURCES and make motionNeeds() set css for it`).toBeDefined();
    }
    // No stale entries: each names an attribute the sheet still styles.
    expect(Object.keys(SOURCES).filter((name) => !styled.includes(name))).toEqual([]);
    expect(Object.keys(RUNTIME_ONLY).filter((name) => !styled.includes(name))).toEqual([]);
  });

  it.each(Object.entries(SOURCES))("is linked by a page that draws data-fx-%s", (name, rows) => {
    expect(motionNeeds(rows).css).toBe(true);
    const html = drawPage(rows);
    expect(html).toContain(`data-fx-${name}`);
    expect(linksSheet(html)).toBe(1);
  });

  it.each(Object.keys(RUNTIME_ONLY))("leaves data-fx-%s to the runtime: the server never draws it", (name) => {
    for (const rows of Object.values(SOURCES)) expect(drawPage(rows)).not.toMatch(new RegExp(`data-fx-${name}[=\\s>]`));
  });

  it("is not linked by a page without motion, a still picture behind it included", () => {
    const rows = [row([column([prose()])], { background: image }), { ...row([column([heading()])]), id: "r2" }];
    expect(motionNeeds(rows).css).toBe(false);
    const html = drawPage(rows);
    expect(html).not.toContain("data-fx-");
    expect(html).not.toContain("/kaizen/motion.");
  });

  it("is linked by a phone drawer's gradient or layers, and by a header stage's gradient, which no page's rows say", () => {
    expect(linksSheet(draw(createElement(DrawerBackground, { drawer: { background: gradient("mesh") } })))).toBe(1);
    expect(linksSheet(draw(createElement(DrawerBackground, { drawer: { backgroundLayers: [glow] } })))).toBe(1);
    expect(linksSheet(draw(createElement(DrawerBackground, { drawer: { background: { type: "color", color: "#ffffff" } } } as never)))).toBe(0);
    const overlay = { where: "everywhere" as const, categories: [], tags: [], top: { background: gradient("mesh") } };
    expect(linksSheet(draw(createElement(HeaderStageLayers, { overlay } as never)))).toBe(1);
    expect(linksSheet(draw(createElement(HeaderStageLayers, { overlay: { ...overlay, top: {} } })))).toBe(0);
  });

  it("is served from /kaizen/ under its content's hash, and the committed name is the current one", () => {
    expect(MOTION_SHEET).toMatch(/^\/kaizen\/motion\.[0-9a-f]{8}\.css$/);
    expect(MOTION_SHEET, "run node scripts/motion-sheet.mjs").toBe(motionSheet().href);
  });

  it("is motion.css with comments and empty space taken out, every rule and declaration as written, in the components layer", () => {
    const { text } = motionSheet();
    expect(text.startsWith(LAYERS)).toBe(true);
    const shape = (source: string) => {
      const out: string[] = [];
      const tidy = (value: string) => value.replace(/\s+/g, " ").replace(/\s*([,{};])\s*/g, "$1").replace(/:\s+/g, ":").trim();
      postcss.parse(source).walk((node) => {
        if (node.type === "rule") out.push(`rule ${tidy(node.selector)}`);
        else if (node.type === "decl") out.push(`decl ${node.prop}:${tidy(node.value)}${node.important ? "!" : ""}`);
        else if (node.type === "atrule") out.push(`at ${node.name} ${tidy(node.params)}`);
      });
      return out;
    };
    expect(shape(text)).toEqual(["at layer theme,base,components,utilities", ...shape(css)]);
    expect(text.length).toBeLessThan(css.length * 0.6);
    // Strings and what follows a colon in a selector stay as they are.
    expect(minify('a :is(b) , c { content: "x  /* y */"; }')).toBe('a :is(b),c{content:"x  /* y */";}');
  });
});
