import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { MARBLE_CSS } from "./marble-css";
import { MORE_CSS } from "./motion-more-css";
import { PATH_CSS } from "./motion-path-css";
import { BACKGROUND_IDS, ENTER_IDS, GRADIENT_FLOWS, GRADIENT_STYLES, HOVER_IDS, MORE_SCROLL, SCROLL_IDS } from "./motion";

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
  it("is imported by the global stylesheet, after Tailwind", () => {
    expect(globals.indexOf('@import "./motion.css"')).toBeGreaterThan(globals.indexOf('@import "tailwindcss"'));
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
