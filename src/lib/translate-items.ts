import type { RichTextDoc } from "./page-content";

/**
 * The texts AI translates (D109), as the browser handles them: each text as an item, a rich text as the runs of its formatting, and
 * the items in batches a model answers in one reply. Pure, without zod or the page model, so a client part that sends texts (the
 * store's translator) reaches neither; `page-translate-ai.ts` checks what comes back and re-exports these.
 */

/** Which texts to translate: the ones a language lacks, or all of them again (replacing what is there). */
export type TranslateMode = "missing" | "all";

/** One text of the page: its place, what it is, its longest length, and its words (a rich text as its runs). */
export type TranslateItem = {
  key: string;
  label: string;
  /** The longest length; 0 for rich text, which is checked on its own. */
  max: number;
  rich: boolean;
  /** A plain text is one run; a rich text's runs are those of its formatting, in order. */
  runs: string[];
};

/** A text the model left as it was: which, and why. */
export type Skipped = { key: string; label: string; reason: string };

/** What came back: each translated text (a plain one as a string, a rich one as its runs), and those left alone. */
export type Translated = { done: Record<string, string | string[]>; skipped: Skipped[] };

/** What the translate action answers with: the texts, or why not. */
export type TranslateResult = ({ ok: true } & Translated) | { ok: false; problem: string };

// ---------------------------------------------------------------------------
// Rich text as runs
// ---------------------------------------------------------------------------

type Json = Record<string, unknown>;

function eachRun(node: unknown, visit: (run: Json) => void): void {
  if (!node || typeof node !== "object") return;
  const n = node as Json;
  if (n.type === "text" && typeof n.text === "string") visit(n);
  if (Array.isArray(n.content)) for (const child of n.content) eachRun(child, visit);
}

/** A rich text's words as the runs of its formatting, in the order they are read. */
export function richRuns(doc: RichTextDoc): string[] {
  const runs: string[] = [];
  eachRun(doc, (run) => runs.push(String(run.text)));
  return runs;
}

/** The same document with its runs replaced; null when there are not as many. */
export function withRichRuns(doc: RichTextDoc, runs: readonly string[]): RichTextDoc | null {
  if (runs.length !== richRuns(doc).length) return null;
  let i = 0;
  const walk = (node: unknown): unknown => {
    if (!node || typeof node !== "object") return node;
    const n = node as Json;
    if (n.type === "text" && typeof n.text === "string") return { ...n, text: runs[i++] };
    return Array.isArray(n.content) ? { ...n, content: n.content.map(walk) } : n;
  };
  return walk(doc) as RichTextDoc;
}

/** The items in groups a model can answer in one reply. */
export function batchItems(items: readonly TranslateItem[], maxCharacters = 5000, maxItems = 30): TranslateItem[][] {
  const batches: TranslateItem[][] = [];
  let current: TranslateItem[] = [];
  let size = 0;
  for (const item of items) {
    const n = item.runs.reduce((sum, run) => sum + run.length, 0);
    if (current.length > 0 && (size + n > maxCharacters || current.length >= maxItems)) {
      batches.push(current);
      current = [];
      size = 0;
    }
    current.push(item);
    size += n;
  }
  if (current.length > 0) batches.push(current);
  return batches;
}
