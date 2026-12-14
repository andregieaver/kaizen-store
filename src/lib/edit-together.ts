import type { PageRow } from "./page-content";
import { partOf, patchPart, type Styled } from "./page-rows";

/**
 * Edit together (D982): several parts of one kind chosen on the canvas (Shift + click, D977) are edited as one. The first's settings
 * open; each change made there is laid on the others, setting by setting, so what they already differ in and nobody touched stays
 * theirs. What a part says and what makes it itself are never spread: its words, pictures, links, items and what it holds, its ids,
 * its custom id (used once on a page), its layer name and its global (D98). Pure.
 */

/** The settings a change in the first part never lays on the others: what it says, shows, links to and holds, and what makes it itself. */
const OWN = new Set([
  // What makes it itself.
  "id", "type", "part", "htmlId", "layerName", "global", "local", "ownContent", "bind",
  // What it holds.
  "columns", "blocks", "children", "rows", "items", "entries", "sections", "panels", "tabs", "slides", "plans", "topics", "values", "products",
  // Its words.
  "text", "doc", "title", "heading", "eyebrow", "intro", "body", "excerpt", "quote", "author", "caption", "captionStart", "captionEnd",
  "label", "buttonLabel", "submitLabel", "linkLabel", "ctaLabel", "allLabel", "emptyText", "successMessage", "placeholder", "badge", "note",
  "newsText", "priceText", "prefix", "suffix", "subject", "sideTitle", "legendFirst", "legendSecond", "consent", "moreLines", "aside",
  "incentive", "question", "answer", "name", "date", "tags", "html",
  // Its pictures, media and links.
  "image", "images", "alt", "src", "video", "poster", "file", "href", "link", "url", "fieldId", "highlightId", "stateMachine",
]);

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The settings of a part that a change altered, as a patch: a removed setting is `undefined`. Per size (`at`), each size's own settings. */
export function changedSettings(before: Record<string, unknown>, after: Record<string, unknown>): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (OWN.has(key) || key === "at" || same(before[key], after[key])) continue;
    patch[key] = after[key];
  }
  const was = (before.at ?? {}) as Record<string, Record<string, unknown>>;
  const now = (after.at ?? {}) as Record<string, Record<string, unknown>>;
  const sizes: Record<string, Record<string, unknown>> = {};
  for (const size of new Set([...Object.keys(was), ...Object.keys(now)])) {
    const changed = changedSettings(was[size] ?? {}, now[size] ?? {});
    if (Object.keys(changed).length > 0) sizes[size] = changed;
  }
  if (Object.keys(sizes).length > 0) patch.at = sizes;
  return patch;
}

/** A part's settings with a patch laid on: `undefined` takes a setting away; per size, each size's settings are laid on its own. */
function laid(part: Record<string, unknown>, patch: Record<string, unknown>): Record<string, unknown> {
  const next: Record<string, unknown> = { ...part };
  for (const [key, value] of Object.entries(patch)) {
    if (key === "at") continue;
    if (value === undefined) delete next[key];
    else next[key] = value;
  }
  if (patch.at) {
    const at: Record<string, Record<string, unknown>> = { ...((part.at ?? {}) as Record<string, Record<string, unknown>>) };
    for (const [size, settings] of Object.entries(patch.at as Record<string, Record<string, unknown>>)) {
      const now = laid(at[size] ?? {}, settings);
      if (Object.keys(now).length > 0) at[size] = now;
      else delete at[size];
    }
    if (Object.keys(at).length > 0) next.at = at;
    else delete next.at;
  }
  return next;
}

/**
 * The page after a change made to the first of the parts edited together: the same change laid on each of the others that is still
 * on the page and of the same kind. A part that is gone, or of another kind, is left as it is.
 */
export function spreadChange(before: PageRow[], after: PageRow[], first: Styled, others: readonly Styled[]): PageRow[] {
  const was = partOf(before, first) as Record<string, unknown> | undefined;
  const now = partOf(after, first) as Record<string, unknown> | undefined;
  if (!was || !now) return after;
  const patch = changedSettings(was, now);
  if (Object.keys(patch).length === 0) return after;
  let rows = after;
  for (const other of others) {
    if (other.kind !== first.kind || other.id === first.id) continue;
    const part = partOf(rows, other) as Record<string, unknown> | undefined;
    if (!part || (first.kind === "block" && part.type !== now.type)) continue;
    const next = laid(part, patch);
    // Every key of the part is given, so what the patch takes away is gone too.
    const cleared = Object.fromEntries(Object.keys(part).filter((key) => !(key in next)).map((key) => [key, undefined]));
    rows = patchPart(rows, other, { ...next, ...cleared } as never);
  }
  return rows;
}
