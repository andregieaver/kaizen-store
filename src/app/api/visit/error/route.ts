import { connection } from "next/server";

import { readJson } from "@/lib/read-json";
import { sameSite } from "@/lib/same-site";
import { recordPageError } from "@/server/analytics-visits";
import { log } from "@/server/log";

/**
 * A store page that failed to render (`docs/100-day-challenge.md` F4, D663), sent by the store's error page where the visit beacon runs. POST
 * only, from the same site, at most 1000 bytes, always an empty 204 that is never cached. `recordPageError()` marks the visitor's counted visit
 * of the day with the time of its first error, with the same checks as a page view; it starts no visit, so an error never counts a visitor.
 */

const MAX_BYTES = 1000;
const quiet = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  await connection();
  try {
    if (!sameSite(request)) return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });
    const read = await readJson(request, MAX_BYTES, "bytes");
    if (!read.ok) return new Response(null, { status: read.status, headers: { "Cache-Control": "no-store" } });
    await recordPageError({ headers: request.headers, body: read.value });
  } catch (error) {
    log("warn", "visits.error_failed", {}, error);
  }
  return quiet();
}
