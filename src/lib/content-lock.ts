import type { PageBlock, PageColumn, PageContent, PageRow, PageType, UnlockBlock } from "./page-content";

/**
 * Locked content (D974, `docs/locked-content.md`): a page's or article's lock line. The gate row (`PageRow.gate`) is the line: the rows
 * above it are the teaser every visitor reads, the rows under it are locked, and the gate row is drawn in their place to anyone who holds
 * none of its keys. Everything here is pure: the split, what every visitor may read, the checks a page's rows must pass, and the builder's
 * edits. The server decides who holds a key (`src/server/content-lock.ts`).
 */

/** The keys a gate can take: phase 1 the email key (a confirmed address); members (a plan) and buying the page come later. */
export const LOCK_KEYS = ["email"] as const;
export type LockKey = (typeof LOCK_KEYS)[number];

/** A gate row's lock: the keys any one of which opens it. */
export type RowGate = { keys: LockKey[] };

/** The kinds of page that may be locked: pages, articles and the versions of a page made for an A/B test (D148). */
export const LOCKABLE_TYPES: readonly PageType[] = ["page", "article", "variant"];

/** The words of an email box's own settings, at most so long. */
export const UNLOCK_BUTTON_MAX = 60;
export const UNLOCK_NOTE_MAX = 200;
export const UNLOCK_NEWS_TEXT_MAX = 300;

/** Where the builder puts a new gate: under the page's second row in the flow (a modal is not in it), or at the end of a shorter page. */
export const GATE_AFTER_ROWS = 2;

/** The rows split at the gate: the teaser above it, the gate row, and the locked rows under it. A page with no gate is all open. */
export type GateSplit<T extends RowLike> = { open: T[]; gate: T | null; locked: T[] };

type RowLike = Pick<PageRow, "gate" | "modal">;

/** Where the gate row is, or -1. The first one counts: a page holds one (`lockProblem()`). */
export const gateIndex = (rows: readonly RowLike[]): number => rows.findIndex((row) => row.gate !== undefined);

/**
 * A page's rows split at its gate. Made on the page's rows as stored, before any row is left out for having nothing to show, so a gate
 * row emptied of its words still locks what is under it: the lock never opens by being left out.
 */
export function splitAtGate<T extends RowLike>(rows: readonly T[]): GateSplit<T> {
  const at = gateIndex(rows);
  if (at < 0) return { open: [...rows], gate: null, locked: [] };
  return { open: rows.slice(0, at), gate: rows[at], locked: rows.slice(at + 1) };
}

/** The rows every visitor may read: those above the gate (all of them on a page with none). */
export const openRows = <T extends RowLike>(rows: readonly T[]): T[] => splitAtGate(rows).open;

/** A page as every visitor reads it: its rows above the gate. What a page says about itself to anyone (its pictures in a sitemap) reads this. */
export const openContent = <C extends Pick<PageContent, "rows">>(content: C): C => (gateIndex(content.rows) < 0 ? content : { ...content, rows: openRows(content.rows) });

/** The page's lock: its gate's keys, or null when nothing is locked. */
export function lockOf(content: Pick<PageContent, "rows">): LockKey[] | null {
  const gate = content.rows[gateIndex(content.rows)];
  return gate?.gate ? gate.gate.keys : null;
}

/** The email boxes (`unlock` components) in a row, a Columns component's (D294) included. */
export function unlockBlocks(row: Pick<PageRow, "columns">): UnlockBlock[] {
  const found: UnlockBlock[] = [];
  const walk = (columns: readonly PageColumn[]) => {
    for (const column of columns) {
      for (const block of column.blocks) {
        if (block.type === "unlock") found.push(block);
        if (block.type === "columns") walk(block.columns);
      }
    }
  };
  walk(row.columns);
  return found;
}

/**
 * What is wrong with a page's lock, in the builder's words, or null: one gate, in the page's flow, shown to everyone, with at least one email
 * box, which stands nowhere else. Checked by `pageInput` for every kind of page; `lockTypeProblem()` says which kinds may have one.
 */
export function lockProblem(rows: readonly PageRow[]): string | null {
  const gates = rows.filter((row) => row.gate !== undefined);
  if (gates.length > 1) return "A page has one lock line. Remove the second gate row.";
  const [gate] = gates;
  if (gate) {
    if (gate.modal) return "The lock's gate row cannot be a modal. Make it a row of the page.";
    const show = gate.visibility?.show;
    if (show !== undefined && show !== "always") return "Everyone sees the lock's gate row: set its Display to Always.";
    if (gate.gate!.keys.length === 0) return "Choose who can read past the lock line.";
    if (unlockBlocks(gate).length === 0) return "The lock's gate row needs its email box. Undo, or remove the lock.";
  }
  const elsewhere = rows.some((row) => row !== gate && unlockBlocks(row).length > 0);
  if (elsewhere) return "An email box that opens the lock stands only in the lock's gate row.";
  return null;
}

/** Whether a kind of page may hold a lock: a header, footer, product layout or entry layout may not. */
export function lockTypeProblem(rows: readonly RowLike[], type: PageType): string | null {
  return gateIndex(rows) >= 0 && !LOCKABLE_TYPES.includes(type) ? "Only pages and articles can be locked." : null;
}

// ---------------------------------------------------------------------------
// The builder's edits
// ---------------------------------------------------------------------------

/** The gate row's heading in the page's main language: Norwegian, Swedish and Danish written by hand, English for the rest. */
const GATE_HEADINGS: Record<string, string> = {
  en: "Keep reading, free",
  nb: "Les videre, gratis",
  nn: "Les vidare, gratis",
  sv: "Läs vidare, gratis",
  da: "Læs videre, gratis",
};

/** The gate row's heading for a locale (`nb-NO`), English where none is written. */
export const gateHeading = (locale: string): string => GATE_HEADINGS[locale.split("-")[0]?.toLowerCase() ?? ""] ?? GATE_HEADINGS.en;

/**
 * A new gate row: one column, centred, with a heading in the page's language and the email box, whose button, note and newsletter words are
 * the visitor's language's until the owner writes their own (`t(lang).lock`).
 */
export function gateRow(id: () => string, locale: string, keys: LockKey[] = ["email"]): PageRow {
  const heading: PageBlock = { id: id(), type: "heading", text: gateHeading(locale), level: 2, typography: { text: { align: "center" } } };
  const unlock: PageBlock = { id: id(), type: "unlock" };
  return {
    id: id(),
    type: "row",
    layout: "1",
    gate: { keys },
    columns: [{ id: id(), blocks: [heading, unlock] }],
    style: { padding: { top: 48, right: 20, bottom: 48, left: 20 } },
  };
}

/** Where a new gate goes among the rows: after the second row of the flow, or at the end. */
export function gatePlace(rows: readonly RowLike[]): number {
  let flow = 0;
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].modal) continue;
    flow += 1;
    if (flow === GATE_AFTER_ROWS) return i + 1;
  }
  return rows.length;
}

/** The page locked: a gate row put in place, or the keys of the gate it has changed. */
export function withLock(rows: readonly PageRow[], keys: LockKey[], id: () => string, locale: string): PageRow[] {
  const at = gateIndex(rows);
  if (at >= 0) return rows.map((row, i) => (i === at ? { ...row, gate: { keys } } : row));
  const place = gatePlace(rows);
  return [...rows.slice(0, place), gateRow(id, locale, keys), ...rows.slice(place)];
}

/** The page open again: the gate row taken away with its words and email box; what was locked becomes part of the page. */
export const withoutLock = (rows: readonly PageRow[]): PageRow[] => rows.filter((row) => row.gate === undefined);

/** Whether a row is under the lock line, for the builder's canvas. */
export function lockedRowIds(rows: readonly PageRow[]): Set<string> {
  return new Set(splitAtGate(rows).locked.map((row) => row.id));
}
