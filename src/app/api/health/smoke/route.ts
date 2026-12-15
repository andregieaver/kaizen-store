import { connection } from "next/server";

import { challengeSmokePages, warmFrontPages } from "@/server/challenge-smoke";
import { log } from "@/server/log";

/**
 * The pages a deploy's smoke requests beyond its own list (`docs/100-day-challenge.md` F5, `scripts/await-deploy.mjs`): every store in
 * challenge mode, its front page and its cart; and `warm`, the front page of every market of every open, public store, which the deploy
 * requests once so no visitor meets the first render (D1010). Public, as those pages are; nothing else is said. Answers empty lists when it
 * cannot read.
 */
export async function GET() {
  await connection();
  try {
    const [pages, warm] = process.env.DATABASE_URL ? await Promise.all([challengeSmokePages(), warmFrontPages()]) : [[], []];
    return Response.json({ pages, warm }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    log("error", "health.smoke_pages_failed", {}, error);
    return Response.json({ pages: [], warm: [] }, { headers: { "Cache-Control": "no-store" } });
  }
}
