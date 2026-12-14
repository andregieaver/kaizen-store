import type { PageBlock, PageColumn, PageRow } from "./page-content";
import { blocksOf, gateIndex, GATE_AFTER_ROWS, LOCK_FREE_MAX, lockKind, type LockKey, type LockKind, type RowGate } from "./content-lock";

/**
 * The builder's edits of a page's lock (D974, D979, D981, `docs/locked-content.md`): a new gate row, where it goes, a lock changed or taken
 * away. Apart from `content-lock.ts`, which the page's schema reads on every screen: only the *Who may read it* field loads these
 * (`page-reader-fields.tsx`, loaded where it is drawn), so the builder's first scripts do not carry them.
 */

/** The gate row's heading in the page's main language: Norwegian, Swedish and Danish written by hand, English for the rest. */
const GATE_HEADINGS: Record<LockKind, Record<string, string>> = {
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
  pass: {
    en: "Read the rest",
    nb: "Les resten",
    nn: "Les resten",
    sv: "Läs resten",
    da: "Læs resten",
  },
};

/** The gate row's heading for a locale (`nb-NO`) and the lock's kind, English where none is written. */
export function gateHeading(locale: string, kind: LockKind = "email"): string {
  const words = GATE_HEADINGS[kind];
  return words[locale.split("-")[0]?.toLowerCase() ?? ""] ?? words.en;
}

/**
 * A new gate row: one column, centred, with a heading in the page's language and the email box, whose button, note and newsletter words are
 * the visitor's language's until the owner writes their own (`lockText(lang)`). A members gate (D979) puts the plans that open it between
 * them, and its box signs members in. A paid gate (D981) names its pass; its box shows the price and the button that buys the page, and signs
 * in a reader who paid already.
 */
export function gateRow(
  id: () => string,
  locale: string,
  keys: LockKey[] = ["email"],
  plans?: readonly string[],
  pass?: string,
  kept: GateKept = {},
): PageRow {
  const kind = lockKind({ keys });
  const heading: PageBlock = { id: id(), type: "heading", text: gateHeading(locale, kind), level: 2, typography: { text: { align: "center" } } };
  const offer: PageBlock[] =
    kind === "members"
      ? // Its buttons' words are each reader's own language's (*Choose*) until the owner writes some.
        [{ id: id(), type: "plans", buttonLabel: "", buttonHref: "", ...(plans?.length ? { planIds: [...plans] } : {}) }]
      : [];
  // A members or paid lock's box offers no newsletter: they sign in (the site leaves it out whatever the box says).
  const unlock: PageBlock = { id: id(), type: "unlock", ...(kind !== "email" ? { news: false } : {}) };
  return {
    id: id(),
    type: "row",
    layout: "1",
    gate: gateOfKind(keys, plans, pass, kept),
    columns: [{ id: id(), blocks: [heading, ...offer, unlock] }],
    style: { padding: { top: 48, right: 20, bottom: 48, left: 20 } },
  };
}

/** What a gate keeps when its key changes: the free pages a month (D990), and its company (D993) while a plan or the page opens it. */
type GateKept = Pick<RowGate, "free" | "company">;

/**
 * A gate's lock as kept: the plans with the members key alone, the pass with the pass key alone, free pages a month (D990) with any, and the
 * company (D993) with the members or the pass key.
 */
function gateOfKind(keys: LockKey[], plans: readonly string[] | undefined, pass: string | undefined, { free, company }: GateKept = {}): RowGate {
  const kind = lockKind({ keys });
  return {
    keys,
    ...(kind === "members" && plans?.length ? { plans: [...plans] } : {}),
    ...(kind === "pass" && pass ? { pass } : {}),
    ...(free ? { free } : {}),
    ...(company && kind !== "email" ? { company } : {}),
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
 * The page locked: a gate row put in place, or the gate it has changed. A gate that changes kind (email, members or paid) is a new starter
 * in the same place, as its words and parts are the other kind's; one that keeps its kind keeps the owner's rows and words, its plans and its
 * Plans components' (`planIds`) following the plans chosen, and a paid one its pass. Either way the free pages a month (D990) stay, and the
 * company (D993) while a plan or the page still opens it.
 */
export function withLock(
  rows: readonly PageRow[],
  keys: LockKey[],
  id: () => string,
  locale: string,
  plans?: readonly string[],
  pass?: string,
): PageRow[] {
  const at = gateIndex(rows);
  if (at < 0) {
    const place = gatePlace(rows);
    return [...rows.slice(0, place), gateRow(id, locale, keys, plans, pass), ...rows.slice(place)];
  }
  const kind = lockKind({ keys });
  const old = rows[at];
  const kept: GateKept = { free: old.gate!.free, company: old.gate!.company };
  if (lockKind(old.gate!) !== kind) return rows.map((row, i) => (i === at ? gateRow(id, locale, keys, plans, pass, kept) : row));
  const gate = gateOfKind(keys, plans, pass ?? old.gate!.pass, kept);
  return rows.map((row, i) => (i === at ? { ...withPlanIds(row, kind === "members" ? gate.plans : undefined), gate } : row));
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

/**
 * Free pages a month (D990): how many of the site's locked pages a reader without the key may open free in a month before this one locks,
 * or none (null, 0). Only the gate changes; a page with no lock is left as it is.
 */
export function withFreeReads(rows: readonly PageRow[], free: number | null): PageRow[] {
  const at = gateIndex(rows);
  if (at < 0) return [...rows];
  const gate: RowGate = { ...rows[at].gate! };
  delete gate.free;
  const kept: RowGate = free ? { ...gate, free: Math.min(LOCK_FREE_MAX, Math.max(1, Math.round(free))) } : gate;
  return rows.map((row, i) => (i === at ? { ...row, gate: kept } : row));
}

/**
 * A whole company (D993): whether the people of a company (D108) whose main account holds the plan or bought the page read on too. Only a
 * members or a paid gate takes it; a page with no lock, or one that asks for an email, is left as it is.
 */
export function withCompany(rows: readonly PageRow[], company: boolean): PageRow[] {
  const at = gateIndex(rows);
  if (at < 0 || lockKind(rows[at].gate!) === "email") return [...rows];
  const gate: RowGate = { ...rows[at].gate! };
  delete gate.company;
  return rows.map((row, i) => (i === at ? { ...row, gate: company ? { ...gate, company: true } : gate } : row));
}
