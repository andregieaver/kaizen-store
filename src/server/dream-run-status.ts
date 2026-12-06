import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { col, typedRow } from "./typed-rows";

/**
 * The status of a store's newest Dream Factory run (the status `latestDreamRun()` of `dream-factory.ts` reads, alone), for a page that only
 * asks whether a run is going. Home reads it here (D937), so it does not load the conductor and the AI manager behind it.
 */
export async function latestDreamStatus(storeId: string): Promise<string | null> {
  const row = await typedRow(z.object({ status: col.text }), sql`select status from commerce.dream_runs where store_id = ${storeId}::uuid order by created_at desc limit 1`);
  return row?.status ?? null;
}
