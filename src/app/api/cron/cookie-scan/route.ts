import { revalidateTag } from "next/cache";
import { after, connection } from "next/server";

import { runScan } from "@/server/cookie-scan-runner";
import { claimScan } from "@/server/cookie-scans";
import { cronAuthorised } from "@/server/cron-auth";
import { trackedRoute, trackedWork } from "@/server/cron-runs";
import { log } from "@/server/log";
import { cookiesTag } from "@/server/site-cookies";

/** A scan opens up to twelve pages in Chromium, which takes a while to start on a cold function. */
export const maxDuration = 120;

/**
 * Every minute, from Supabase's scheduler: the next cookie scan (D58), one
 * an owner asked for or a site due its weekly scan. The answer goes back at
 * once and the scan runs after it, so the scheduler never waits on a browser.
 */
async function run(request: Request) {
  await connection();
  if (!(await cronAuthorised(request))) return new Response("Unauthorized", { status: 401 });
  const scan = await claimScan();
  if (scan) {
    after(async () => {
      // The route's own record says only that it answered; the work is kept as `route.cookie-scan.work` (bloat review step 1.26).
      await trackedWork("route.cookie-scan", 60, async (report) => {
        const outcome = await runScan(scan);
        // The cookie page and banner follow what the scan found.
        revalidateTag(cookiesTag(scan.storeId), "max");
        // A broken scan is a failed run, so the platform home says the job is failing (incident 74c699bf); a closed site is not.
        // A browser that died once is tried again by the schedule within the hour (incident 1ba470d6): a warning, not yet a failure.
        if (outcome.status === "failed" && outcome.later) {
          log("warn", "cookie_scan.retry_later", { scanId: scan.id, storeId: scan.storeId, errorMessage: outcome.error.slice(0, 300) });
        } else if (outcome.status === "failed") report(new Error(`The cookie scan failed: ${outcome.error}`), "scan");
      });
    });
  }
  return Response.json({ scan: scan?.id ?? null }, { headers: { "Cache-Control": "no-store" } });
}

// Kept in commerce.cron_jobs (PSI 2026-10-24, REL-06): the platform home says when it is late or failing.
export const GET = trackedRoute("route.cookie-scan", 60, run);
export const POST = GET;
