import type { PageBlock, PageColumn, PageRow } from "./page-content";
import { blocksOf, gateIndex, GATE_AFTER_ROWS, membersOnly, type LockKey, type RowGate } from "./content-lock";

/**
 * The builder's edits of a page's lock (D974, D979, `docs/locked-content.md`): a new gate row, where it goes, a lock changed or taken
 * away. Apart from `content-lock.ts`, which the page's schema reads on every screen: only the *Who may read it* field loads these
 * (`page-reader-fields.tsx`, loaded where it is drawn), so the builder's first scripts do not carry them.
 */

/** The gate row's heading in the page's main language: Norwegian, Swedish and Danish written by hand, English for the rest. */
const GATE_HEADINGS: Record<"email" | "members", Record<string, string>> = {
  email: {
    en: "Keep reading, free",
    nb: "Les videre, gratis",
    nn: "Les vidare, gratis",
    sv: "Läs vidare, gratis",
    da: "Læs videre, gratis",
  },
  members: {
    en: "For members",
    nb: "For medlemmer",
    nn: "For medlemmer",
    sv: "För medlemmar",
    da: "For medlemmer",
  },
};

/** The gate row's heading for a locale (`nb-NO`) and the lock's kind, English where none is written. */
export function gateHeading(locale: string, kind: "email" | "members" = "email"): string {
  const words = GATE_HEADINGS[kind];
  return words[locale.split("-")[0]?.toLowerCase() ?? ""] ?? words.en;
}

/**
 * A new gate row: one column, centred, with a heading in the page's language and the email box, whose button, note and newsletter words are
 * the visitor's language's until the owner writes their own (`lockText(lang)`). A members gate (D979) puts the plans that open it between
 * them, and its box signs members in.
 */
export function gateRow(id: () => string, locale: string, keys: LockKey[] = ["email"], plans?: readonly string[]): PageRow {
  const members = membersOnly({ keys });
  const heading: PageBlock = { id: id(), type: "heading", text: gateHeading(locale, members ? "members" : "email"), level: 2, typography: { text: { align: "center" } } };
  const offer: PageBlock[] = members
    ? // Its buttons' words are each reader's own language's (*Choose*) until the owner writes some.
      [{ id: id(), type: "plans", buttonLabel: "", buttonHref: "", ...(plans?.length ? { planIds: [...plans] } : {}) }]
    : [];
  // A members lock's box offers no newsletter: they sign in (the site leaves it out whatever the box says).
  const unlock: PageBlock = { id: id(), type: "unlock", ...(members ? { news: false } : {}) };
  return {
    id: id(),
    type: "row",
    layout: "1",
    gate: { keys, ...(members && plans?.length ? { plans: [...plans] } : {}) },
    columns: [{ id: id(), blocks: [heading, ...offer, unlock] }],
    style: { padding: { top: 48, right: 20, bottom: 48, left: 20 } },
  };
}

/** Where a new gate goes among the rows: after the second row of the flow, or at the end. */
export function gatePlace(rows: readonly Pick<PageRow, "modal">[]): number {
  let flow = 0;
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].modal) continue;
    flow += 1;
    if (flow === GATE_AFTER_ROWS) return i + 1;
  }
  return rows.length;
}

/**
 * The page locked: a gate row put in place, or the gate it has changed. A gate that changes kind (email to members, or back) is a new starter
 * in the same place, as its words and parts are the other kind's; one that keeps its kind keeps the owner's rows and words, its plans and its
 * Plans components' (`planIds`) following the plans chosen.
 */
export function withLock(rows: readonly PageRow[], keys: LockKey[], id: () => string, locale: string, plans?: readonly string[]): PageRow[] {
  const at = gateIndex(rows);
  if (at < 0) {
    const place = gatePlace(rows);
    return [...rows.slice(0, place), gateRow(id, locale, keys, plans), ...rows.slice(place)];
  }
  const members = membersOnly({ keys });
  const old = rows[at];
  if (membersOnly(old.gate!) !== members) return rows.map((row, i) => (i === at ? gateRow(id, locale, keys, plans) : row));
  const chosen = members && plans?.length ? [...plans] : undefined;
  const gate: RowGate = { keys, ...(chosen ? { plans: chosen } : {}) };
  return rows.map((row, i) => (i === at ? { ...withPlanIds(row, members ? chosen : undefined), gate } : row));
}

/** A row whose Plans components show these plans (`planIds`), or every plan again when none. */
function withPlanIds(row: PageRow, planIds: string[] | undefined): PageRow {
  if (blocksOf(row, "plans").length === 0) return row;
  const set = (columns: readonly PageColumn[]): PageColumn[] =>
    columns.map((column) => ({
      ...column,
      blocks: column.blocks.map((block): PageBlock => {
        if (block.type === "columns") return { ...block, columns: set(block.columns) };
        if (block.type !== "plans") return block;
        const rest = { ...block };
        delete rest.planIds;
        return planIds ? { ...rest, planIds } : rest;
      }),
    }));
  return { ...row, columns: set(row.columns) };
}

/** The page open again: the gate row taken away with its words and email box; what was locked becomes part of the page. */
export const withoutLock = (rows: readonly PageRow[]): PageRow[] => rows.filter((row) => row.gate === undefined);
