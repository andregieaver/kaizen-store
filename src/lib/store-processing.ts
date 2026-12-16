import { PERSONAL_DATA, type PersonalEntry } from "./personal-data";
import { processingRecord, type ProcessingRecordRow, type PurposeKey } from "./personal-purposes";
import { RETENTION_KINDS, periodFor, ruleFor, type Period, type RetentionBasis, type RetentionKind, type RetentionRuleRow } from "./retention";

/**
 * A store's own record of processing (D1034, GDPR Art. 30(1)). For its shoppers' and visitors' data the store is the controller and Kaizena
 * Flow its processor (the DPA), so the store keeps a record as Kaizena Flow keeps its own (`/admin/platform/processing`). It is drawn from the
 * same register and purposes (`processingRecord()`): only the store's purposes (`controller: "store"`), only those the store uses by its
 * features, and each with how long its data is kept in the store's country (the retention schedule, `periodFor()`). Pure.
 */

/** What decides whether a store uses a purpose: its features, and whether it may record visits (the house store, or every store once D656 opens them). */
export type StoreUses = { features: readonly string[]; recordings: boolean };

/**
 * The purposes a store has only with a feature on. A purpose not named here is every store's: it keeps books, has a privacy statement, a
 * cookie notice, forms, sign-in security, privacy requests, newsletters and the services it connects, website or shop.
 */
const NEEDS: Partial<Record<PurposeKey, (uses: StoreUses) => boolean>> = {
  orders: (u) => u.features.includes("shop"),
  consumer_rights: (u) => u.features.includes("shop"),
  programmes: (u) => u.features.includes("shop"),
  account: (u) => u.features.includes("shop") || u.features.includes("courses"),
  business_customers: (u) => u.features.includes("business") || u.features.includes("projects"),
  sales: (u) => u.features.includes("sales"),
  recordings: (u) => u.recordings,
};

export const storeUsesPurpose = (purpose: PurposeKey, uses: StoreUses): boolean => NEEDS[purpose]?.(uses) ?? true;

/** How long one kind of the purpose's data is kept in the store's country, and where the period comes from. */
export type KeptFor = { kind: RetentionKind; period: Period; source: string | null; basis: RetentionBasis | null };

export type StoreRecordRow = ProcessingRecordRow & { keptFor: KeptFor[] };

const isKind = (value: string): value is RetentionKind => (RETENTION_KINDS as readonly string[]).includes(value);

/**
 * The store's record: one row per purpose it uses, in the platform record's order. `country` is the store's (its business details), so a
 * Norwegian store reads Norway's bookkeeping period; `rules` is the schedule as the platform keeps it, `today` a `YYYY-MM-DD` day.
 */
export function storeRecord(
  uses: StoreUses,
  country: string | null,
  today: string,
  rules: readonly RetentionRuleRow[],
  entries: readonly PersonalEntry[] = PERSONAL_DATA,
): StoreRecordRow[] {
  return processingRecord(entries)
    .filter((row) => row.controller === "store" && storeUsesPurpose(row.purpose, uses))
    .map((row) => ({
      ...row,
      keptFor: row.retention.filter(isKind).map((kind) => {
        const rule = ruleFor(kind, country, today, rules);
        return { kind, period: periodFor(kind, country, today, rules), source: rule?.source ?? null, basis: rule?.basis ?? null };
      }),
    }));
}
