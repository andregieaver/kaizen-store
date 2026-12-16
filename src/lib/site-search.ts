/**
 * A website's search of its own pages and articles (D1027 part 3): what the store has published, in the visitor's language, found by
 * the words typed. Every word must start a word in the page's title or text (case and accents aside: "kafe" finds "Kafé"); a word in
 * the title counts for more, the whole phrase more still. Pure: the server reads the documents (`src/server/site-search.ts`).
 */

import { pageInMarket } from "./page-markets";

/** A page or article the search can find, in one language: its id, kind and address (the store's path), title and visible words. */
export type SiteDoc = { id: string; kind: "page" | "article"; path: string; title: string; text: string; markets?: string[] };

/** A part of a hit's snippet: the words typed are marked. */
export type SnippetPart = { text: string; hit: boolean };

export type SiteHit = { id: string; kind: SiteDoc["kind"]; path: string; title: string; snippet: SnippetPart[] };

/** The most words a search reads, and the most hits it returns. */
export const MAX_TERMS = 8;
export const SITE_HITS = 20;

const folds = new Map<string, string>();

/** One UTF-16 unit, lower case and without its accent, as one unit (`ß`, a ligature or a lone mark keep their place in the text). */
function foldUnit(unit: string): string {
  let folded = folds.get(unit);
  if (folded === undefined) {
    const plain = unit.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
    folded = plain.length === 1 ? plain : unit.toLowerCase().length === 1 ? unit.toLowerCase() : unit;
    if (folds.size < 4096) folds.set(unit, folded);
  }
  return folded;
}

/** Text lower case and without accents, unit for unit: an index in the folded text is the same index in the text. */
export function foldText(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) out += foldUnit(text[i]);
  return out;
}

/** The words of what was typed, folded: at most `MAX_TERMS`, each once. */
export function searchTerms(query: string): string[] {
  const words = foldText(query.normalize("NFC")).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return [...new Set(words)].slice(0, MAX_TERMS);
}

const WORD = /[\p{L}\p{N}]/u;

/** Where `term` first starts a word in `folded` at or after `from`, or -1. */
function wordAt(folded: string, term: string, from = 0): number {
  for (let at = folded.indexOf(term, from); at !== -1; at = folded.indexOf(term, at + 1)) {
    if (at === 0 || !WORD.test(folded[at - 1])) return at;
  }
  return -1;
}

/**
 * The documents every word is found in, best first: a word in the title scores 10, in the text 3, the phrase whole in the title 10
 * more and in the text 3 more. Equal scores keep the documents' order (pages as the store lists them, then articles newest first).
 */
export function searchSiteDocs(docs: readonly SiteDoc[], query: string, limit = SITE_HITS): SiteHit[] {
  const terms = searchTerms(query);
  if (terms.length === 0) return [];
  const phrase = terms.join(" ");
  const scored: { doc: SiteDoc; score: number; at: number; text: string }[] = [];
  for (const doc of docs) {
    const title = foldText(doc.title);
    const text = foldText(doc.text);
    let score = 0;
    let at = -1;
    let found = true;
    for (const term of terms) {
      const inTitle = wordAt(title, term) !== -1;
      const inText = wordAt(text, term);
      if (!inTitle && inText === -1) {
        found = false;
        break;
      }
      score += (inTitle ? 10 : 0) + (inText !== -1 ? 3 : 0);
      if (inText !== -1 && (at === -1 || inText < at)) at = inText;
    }
    if (!found) continue;
    if (terms.length > 1 && wordAt(title, phrase) !== -1) score += 10;
    if (terms.length > 1 && wordAt(text, phrase) !== -1) score += 3;
    scored.push({ doc, score, at, text });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(({ doc, at, text }) => ({
    id: doc.id,
    kind: doc.kind,
    path: doc.path,
    title: doc.title,
    snippet: snippetOf(doc.text, text, at, terms),
  }));
}

/** About this many characters around the first word found; a title-only hit shows the text's start. */
const BEFORE = 60;
const LENGTH = 200;

/** The text around `at`, cut at spaces, with an ellipsis where it is cut and each word typed marked where it starts a word. */
export function snippetOf(text: string, folded: string, at: number, terms: readonly string[]): SnippetPart[] {
  let start = Math.max(0, at - BEFORE);
  if (start > 0) {
    const space = text.indexOf(" ", start);
    if (space !== -1 && space < at) start = space + 1;
  }
  let end = Math.min(text.length, start + LENGTH);
  if (end < text.length) {
    const space = text.lastIndexOf(" ", end);
    end = space > start + LENGTH / 2 ? space : end;
  }
  const marks: [number, number][] = [];
  for (const term of terms) {
    for (let i = wordAt(folded, term, start); i !== -1 && i < end; i = wordAt(folded, term, i + term.length)) {
      marks.push([i, Math.min(end, i + term.length)]);
    }
  }
  marks.sort((a, b) => a[0] - b[0]);
  const parts: SnippetPart[] = [];
  let cursor = start;
  for (const [from, to] of marks) {
    if (to <= cursor) continue;
    if (from > cursor) parts.push({ text: text.slice(cursor, from), hit: false });
    parts.push({ text: text.slice(Math.max(from, cursor), to), hit: true });
    cursor = to;
  }
  if (cursor < end) parts.push({ text: text.slice(cursor, end), hit: false });
  if (start > 0) parts.unshift({ text: "…", hit: false });
  if (end < text.length) parts.push({ text: "…", hit: false });
  return parts;
}

/**
 * The documents a market's visitor may find: those for its country (D338), the front page at the market's own address, and none of
 * the pages a place of the store's draws (D143: search, the cart, a 404) nor, while the store sells, the page All products draws.
 */
export function docsForMarket(
  docs: readonly SiteDoc[],
  store: { frontPageId: string | null; productsPageId: string | null; pageRoles: Partial<Record<string, string>> },
  country: string,
  selling: boolean,
): SiteDoc[] {
  const placed = new Set(Object.values(store.pageRoles).filter((id): id is string => Boolean(id)));
  if (selling && store.productsPageId) placed.add(store.productsPageId);
  return docs.flatMap((doc) => {
    if (placed.has(doc.id) || !pageInMarket(doc, country)) return [];
    return [doc.id === store.frontPageId ? { ...doc, path: "" } : doc];
  });
}
