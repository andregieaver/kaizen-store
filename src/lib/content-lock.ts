import type { PageBlock, PageColumn, PageContent, PageRow, PageType, UnlockBlock } from "./page-content";

/**
 * Locked content (D974, `docs/locked-content.md`): a page's or article's lock line. The gate row (`PageRow.gate`) is the line: the rows
 * above it are the teaser every visitor reads, the rows under it are locked, and the gate row is drawn in their place to anyone who holds
 * none of its keys. Everything here is pure: the split, what every visitor may read, the checks a page's rows must pass, and the builder's
 * edits. The server decides who holds a key (`src/server/content-lock.ts`).
 */

/**
 * The keys a gate can take: the email key (a confirmed address, D974), the members key (a plan, D979: a store's plan products, or on Kaizena
 * Flow's own pages its own plans) and the pass key (this page bought, D981: a store's hidden pass product).
 */
export const LOCK_KEYS = ["email", "members", "pass"] as const;
export type LockKey = (typeof LOCK_KEYS)[number];

/** The most plans a members lock names. */
export const LOCK_PLANS_MAX = 50;

/**
 * A gate row's lock: the keys any one of which opens it. `plans`, with the members key only: the plans whose members read on (a store's plan
 * products' ids, or Kaizena Flow's plans' on its own pages); absent is any plan. `pass`, with the pass key only: the page's pass product's id
 * (made by its lock, `src/server/page-pass.ts`), whose price the gate shows and sells. `free`, with any key (D990): a reader without the key
 * opens the page free while they have opened fewer of the site's locked pages free this month (`src/lib/free-reads.ts`). `company`, with the
 * members or the pass key on a store's page (D993): a customer whose company's main account holds the plan or bought the page reads on too.
 */
export type RowGate = { keys: LockKey[]; plans?: string[]; pass?: string; free?: number; company?: true };

/**
 * Free pages a month (D990): the most a gate lets a reader open free in a calendar month, and what the builder offers. Counted in a preference
 * cookie, so only for a reader who allowed preference cookies; anyone else meets the lock.
 */
export const LOCK_FREE_MAX = 10;
export const LOCK_FREE_START = 3;

/** A page's pass as its lock's field shows it (D981, `src/server/page-pass.ts`): its days (null: for good) and each country's price, typed or a rule's. */
export type PagePass = { productId: string; days: number | null; prices: Record<string, { minor: number; derived: boolean }> };

/** What the lock's field saves: the pass to change (null makes one), the page's title and language, each country's typed price (null: none), the days. */
export type PassInput = { productId: string | null; title: string; locale: string; prices: Record<string, number | null>; days: number | null };

/** What a lock asks of a reader, as the builder offers it: an email (to anyone), a plan, or buying the page; the email key wins. */
export type LockKind = LockKey;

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
export const lockOf = (content: Pick<PageContent, "rows">): LockKey[] | null => gateOf(content)?.keys ?? null;

/** The page's gate: its keys and, for members, its plans; null when nothing is locked. */
export const gateOf = (content: Pick<PageContent, "rows">): RowGate | null => content.rows[gateIndex(content.rows)]?.gate ?? null;

/**
 * What a lock asks of a reader (D981): `email` when an email opens it to anyone, else `members` when a plan opens it, else `pass` (the page
 * bought). The gate's starter, its box and the card's badge follow it.
 */
export const lockKind = (gate: Pick<RowGate, "keys">): LockKind =>
  gate.keys.includes("email") ? "email" : gate.keys.includes("members") ? "members" : gate.keys.includes("pass") ? "pass" : "email";

/** The blocks of one type in a row, a Columns component's (D294) included. */
export function blocksOf<T extends PageBlock["type"]>(row: Pick<PageRow, "columns">, type: T): Extract<PageBlock, { type: T }>[] {
  const found: Extract<PageBlock, { type: T }>[] = [];
  const walk = (columns: readonly PageColumn[]) => {
    for (const column of columns) {
      for (const block of column.blocks) {
        if (block.type === type) found.push(block as Extract<PageBlock, { type: T }>);
        if (block.type === "columns") walk(block.columns);
      }
    }
  };
  walk(row.columns);
  return found;
}

/** The email boxes (`unlock` components) in a row, a Columns component's (D294) included. */
export const unlockBlocks = (row: Pick<PageRow, "columns">): UnlockBlock[] => blocksOf(row, "unlock");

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
    if (gate.gate!.keys.includes("pass") && !gate.gate!.pass) return "Give the page its price in Who may read it, or choose another lock.";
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

/** Whether a row is under the lock line, for the builder's canvas. */
export function lockedRowIds(rows: readonly PageRow[]): Set<string> {
  return new Set(splitAtGate(rows).locked.map((row) => row.id));
}
