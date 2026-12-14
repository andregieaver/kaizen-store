import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * A part that draws a checkbox or radio React follows (`checked=` or `onChange=`), or a dropdown's box (a `<div role="combobox">`),
 * draws `<EarlyPresses />` beside it (`docs/rules/storefront.md`, `src/lib/early-press.ts`), so a press made before the part's scripts
 * arrive is heard once they have.
 * It is drawn by the parts, not by the store's layout: only a document with such a box pays for the first script (the front page's
 * document and the order page's first scripts have no room for it). The admin draws it once in its layout, for every screen.
 */
const root = path.resolve(__dirname, "../..");

/** Parts whose boxes are never drawn by the server, so no press can come before their scripts. */
const DRAWN_AFTER_SCRIPTS: Record<string, string> = {
  "src/components/filter-panel.tsx": "the listing's filter dialog, fetched and drawn when it is opened",
  "src/components/consent/consent-manager.tsx": "the purposes' boxes, drawn when Customise is pressed",
};

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) return entry === "admin" ? [] : files(full);
    return full.endsWith(".tsx") ? [full] : [];
  });
}

/** Whether the file draws an `<input>` of type checkbox or radio that React follows, or a dropdown's box. */
function followsABox(source: string): boolean {
  const boxes = [...source.matchAll(/<input\b[\s\S]*?\/>/g)].some(([input]) => /"(checkbox|radio)"/.test(input) && /\b(checked|onChange)=/.test(input));
  return boxes || /<div\b[^>]*?\brole="combobox"/.test(source);
}

describe("a box React follows is drawn with EarlyPresses", () => {
  const parts = [...files(path.join(root, "src/app")), ...files(path.join(root, "src/components"))]
    .map((full) => ({ file: path.relative(root, full), source: readFileSync(full, "utf8") }))
    .filter(({ source }) => source.startsWith('"use client"') && followsABox(source));

  it("in every client part outside the admin, or the part says why its boxes are drawn after the scripts", () => {
    expect(parts.length).toBeGreaterThan(10);
    const missing = parts.filter(({ file, source }) => !source.includes("<EarlyPresses />") && !DRAWN_AFTER_SCRIPTS[file]).map(({ file }) => file);
    expect(missing).toEqual([]);
  });

  it("names no part that is gone or now draws it", () => {
    const named = Object.keys(DRAWN_AFTER_SCRIPTS);
    expect(named.filter((file) => !parts.some((part) => part.file === file && !part.source.includes("<EarlyPresses />")))).toEqual([]);
  });

  it("the admin draws it once, in its layout", () => {
    expect(readFileSync(path.join(root, "src/app/admin/layout.tsx"), "utf8")).toContain("<EarlyPresses />");
  });
});
