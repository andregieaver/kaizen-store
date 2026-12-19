import "server-only";

import { sql } from "drizzle-orm";
import type { Browser } from "playwright-core";

import { z } from "zod";

import { db } from "@/db/client";
import { browserGone, scanWithin } from "@/lib/cookie-scan-browser";

import { launchBrowser } from "./browser";
import { SCAN_EVERY, scanTarget } from "./cookie-scans";
import { owned } from "./owned";
import { col, typedRow } from "./typed-rows";

/**
 * How a scan ended. `failed` is a broken scan (the browser or a page let it down), which the job counts as a failed run; `closed` is a
 * site that is not open, a normal answer (incident 74c699bf: every scan failed for three days while the job showed no failures).
 */
export type ScanOutcome =
  | { status: "done" }
  | { status: "closed" }
  | { status: "failed"; error: string; later?: true };

const CLOSED = "The site is not open, so there is nothing to scan.";

/** Runs a claimed scan to the end, recording what it found or why it failed on the scan's row, and answers how it ended. */
export async function runScan(
  scan: { id: string; storeId: string | null },
  launch: () => Promise<Browser> = launchBrowser,
): Promise<ScanOutcome> {
  try {
    const target = await scanTarget(scan.storeId);
    if (!target) {
      await markFailed(scan.id, CLOSED);
      return { status: "closed" };
    }
    const { pages, items } = await scanWithin(launch, target);
    await db().execute(sql`
      update commerce.cookie_scans
      set status = 'done', finished_at = now(), pages = ${JSON.stringify(pages)}::jsonb,
        items = ${JSON.stringify(items)}::jsonb, error = null
      where id = ${scan.id}::uuid
    `);
    return { status: "done" };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await markFailed(scan.id, message);
    return (await willRetry(scan, message)) ? { status: "failed", error: message, later: true } : { status: "failed", error: message };
  }
}

async function markFailed(id: string, message: string) {
  await db().execute(sql`
    update commerce.cookie_scans set status = 'failed', finished_at = now(), error = ${message.slice(0, 500)}
    where id = ${id}::uuid
  `);
}


/**
 * Whether the schedule tries this site again within the hour, so one failure is not yet a failing job (incident 1ba470d6, reopened twice:
 * on 12 and 19 December 2026 Chromium died under the weekly scan of one site, and the scan an hour later finished both times). That holds
 * only for a browser that died, on a site due its weekly scan, whose scan before this one did not fail: a second failure in a row, or a
 * site the browser cannot open, still counts as a failed run.
 */
async function willRetry(scan: { id: string; storeId: string | null }, message: string): Promise<boolean> {
  if (!browserGone(message)) return false;
  const row = await typedRow(
    z.object({ previous: col.textOrNull, fresh: col.bool }),
    sql`
      select
        (select c.status from commerce.cookie_scans c
          where ${owned(scan.storeId, sql`c.store_id`)} and c.id <> ${scan.id}::uuid
          order by c.created_at desc limit 1) as previous,
        exists (select 1 from commerce.cookie_scans c
          where ${owned(scan.storeId, sql`c.store_id`)} and c.status = 'done'
            and c.finished_at > now() - ${SCAN_EVERY}::interval) as fresh
    `,
  );
  return row !== null && row.previous !== "failed" && !row.fresh;
}
