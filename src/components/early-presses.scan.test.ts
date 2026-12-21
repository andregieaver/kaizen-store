import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * A part that draws a checkbox or radio React follows (`checked=` or `onChange=`), a dropdown's box (a `<div role="combobox">`), or a
 * form the page's scripts send (`onSubmit=`, no `action=` or `method=`, D1006), draws `<EarlyPresses />` beside it
 * (`docs/rules/storefront.md`, `src/lib/early-press.ts`), so a press made before the part's scripts arrive is heard once they have,
 * and a form sent that early is not sent by the browser with its answers in the page's address.
 * It is drawn by the parts, not by the store's layout: only a document with such a box pays for the first script (the front page's
 * document and the order page's first scripts have no room for it). The admin draws it once in its layout, for every screen.
 */
const root = path.resolve(__dirname, "../..");

/** Parts whose boxes and forms are never drawn by the server, so no press or send can come before their scripts. */
const DRAWN_AFTER_SCRIPTS: Record<string, string> = {
  "src/components/filter-panel.tsx": "the listing's filter dialog, fetched and drawn when it is opened",
  "src/components/consent/consent-manager.tsx": "the purposes' boxes, drawn when Customise is pressed",
  "src/components/chat-widget.tsx": "the chat, loaded when the page is idle and drawn closed; its forms show once it is opened",
  "src/components/chat/email-card.tsx": "a card in the opened chat (and the admin's support settings, whose layout draws it)",
  "src/components/chat/sign-in-card.tsx": "a card in the opened chat",
  "src/components/docs/docs-feedback.tsx": "its form shows once Yes or No is pressed",
  "src/components/docs/docs-guide-panel.tsx": "the docs guide, loaded and drawn when it is opened",
  "src/components/inline-edit/showroom-customise.tsx": "staff's panel in an open showroom (D1067), fetched once the room is seen and drawn when Customise is pressed",
};

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) return entry === "admin" ? [] : files(full);
    return full.endsWith(".tsx") ? [full] : [];
  });
}

/** The opening tags of the file's `<form>`s, whole (a `>` inside braces is not their end). */
function formTags(source: string): string[] {
  const tags: string[] = [];
  for (const { index } of source.matchAll(/<form[\s>]/g)) {
    let depth = 0;
    let end = index;
    for (; end < source.length; end += 1) {
      if (source[end] === "{") depth += 1;
      else if (source[end] === "}") depth -= 1;
      else if (source[end] === ">" && depth === 0) break;
    }
    tags.push(source.slice(index, end + 1));
  }
  return tags;
}

/** Whether the file draws an `<input>` of type checkbox or radio that React follows, a dropdown's box, or a form its scripts send. */
function followsABox(source: string): boolean {
  const boxes = [...source.matchAll(/<input\b[\s\S]*?\/>/g)].some(([input]) => /"(checkbox|radio)"/.test(input) && /\b(checked|onChange)=/.test(input));
  const sent = formTags(source).some((tag) => /\bonSubmit=/.test(tag) && !/\b(action|method)=/.test(tag));
  return boxes || sent || /<div\b[^>]*?\brole="combobox"/.test(source);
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
