import { connection } from "next/server";

import { answer } from "@/lib/beacon-answer";
import { readJson } from "@/lib/read-json";
import { sameSite } from "@/lib/same-site";
import { log } from "@/server/log";
import { recordHeat } from "@/server/page-heat";

/**
 * One page view's heatmap summary (D656, `docs/heatmaps-and-recordings.md` 8.1), sent by the storefront's collector for a visitor who
 * allowed statistics while the store's heatmaps are on. POST only, from the same site, at most 8,000 bytes, and always answered with an
 * empty 204 that is never cached, whether it was kept or not, so a script learns nothing from it. `recordHeat()` keeps daily totals only.
 */

const MAX_BYTES = 8000;

export async function POST(request: Request) {
  await connection();
  try {
    if (!sameSite(request)) return answer(403);
    const read = await readJson(request, MAX_BYTES, "bytes");
    if (!read.ok) return answer(read.status);
    await recordHeat({ headers: request.headers, body: read.value });
  } catch (error) {
    // Measuring is never worth an error in a visitor's browser.
    log("warn", "heat.record_failed", {}, error);
  }
  return answer(204);
}
