import { after, connection } from "next/server";

import { recordTouch } from "@/server/analytics-visits";
import { readJson } from "@/lib/read-json";
import { sameSite } from "@/lib/same-site";
import { noteFirstRequest } from "@/server/instance-start";
import { log } from "@/server/log";

/**
 * A visitor's first visit in 30 days (D303 I3), from `TouchKeeper` while they allow statistics cookies: kept on today's visit by
 * `recordTouch()`. Same site, small, always an empty 204 that is never cached, so a script learns nothing from it.
 */
export async function POST(request: Request) {
  await connection();
  noteFirstRequest("beacon", after);
  const quiet = new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  try {
    if (!sameSite(request)) return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });
    const read = await readJson(request, 600);
    if (!read.ok) return read.status === 413 ? new Response(null, { status: 413, headers: { "Cache-Control": "no-store" } }) : quiet;
    await recordTouch({ headers: request.headers, body: read.value });
  } catch (error) {
    log("warn", "visits.touch_failed", {}, error);
  }
  return quiet;
}
