import { after, connection } from "next/server";

import { readJson } from "@/lib/read-json";
import { sameSite } from "@/lib/same-site";
import { recordVisit } from "@/server/analytics-visits";
import { noteFirstRequest } from "@/server/instance-start";
import { log } from "@/server/log";

/**
 * A page view from a store's own pages (D152, docs/analytics.md, "Visit counting"), sent by `VisitBeacon` while the store
 * counts visits. POST only. From the same site only, at most 1000 bytes, and always answered with an empty 204 that is
 * never cached, whether the view was counted or not, so a script learns nothing from it. No cookie is set or read.
 * `recordVisit()` drops robots and visitors who send Global Privacy Control or Do Not Track, drops a request whose
 * Origin/Referer is not a page of the store named in the body, bounds the new rows an address and a store can start in a
 * day, and keeps no IP address and no user agent. The bounds make inflating the count harder; they do not prevent it. While the store
 * recognises companies (D890), a counted page view's address is looked up after the answer (`recordCompanyVisit()`) and only the company
 * is kept.
 */

const MAX_BYTES = 1000;
const quiet = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  await connection();
  noteFirstRequest("beacon", after);
  try {
    if (!sameSite(request)) return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });
    const read = await readJson(request, MAX_BYTES, "bytes");
    if (!read.ok) return new Response(null, { status: read.status, headers: { "Cache-Control": "no-store" } });
    const outcome = await recordVisit({ headers: request.headers, body: read.value });
    // Which companies visited (D890): looked up after the answer, so the visitor's browser never waits on it. Loaded only for a store that
    // recognises companies, so the beacon stays light for every other.
    if (outcome.recorded && outcome.company) {
      const company = outcome.company;
      after(async () => {
        const { recordCompanyVisit } = await import("@/server/company-visits");
        await recordCompanyVisit(company);
      });
    }
  } catch (error) {
    // Counting is never worth an error in a visitor's browser.
    log("warn", "visits.record_failed", {}, error);
  }
  return quiet();
}
