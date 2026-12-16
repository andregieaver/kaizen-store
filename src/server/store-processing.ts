import "server-only";

import type { Officer } from "@/lib/privacy-officer";
import { storeRecord, type StoreRecordRow } from "@/lib/store-processing";
import { todayIn } from "@/lib/work-dates";

import { officerForStore } from "./privacy-officers";
import { recordingsOpenNow } from "./recordings-admin";
import { retentionRules } from "./retention";
import type { Store } from "./stores";

export type StoreProcessing = {
  rows: StoreRecordRow[];
  /** The country whose periods apply (the store's business details), or null for the default periods. */
  country: string | null;
  officer: Officer | null;
};

/**
 * A store's record of processing (D1034, `src/lib/store-processing.ts`): its purposes by the features it uses, the retention schedule as the
 * platform keeps it, read through the one door (`retentionRules()`), for the store's country on the store's day, and its data protection
 * officer (D763). Nothing here is a person's data but the officer the store named to be shown.
 */
export async function storeProcessing(store: Pick<Store, "id" | "organisationId" | "features" | "house" | "timeZone" | "details">): Promise<StoreProcessing> {
  const [rules, open, resolved] = await Promise.all([retentionRules(), store.house ? Promise.resolve(true) : recordingsOpenNow(), officerForStore(store)]);
  const country = store.details.country;
  return {
    rows: storeRecord({ features: store.features, recordings: open }, country, todayIn(store.timeZone), rules),
    country,
    officer: resolved.officer,
  };
}
