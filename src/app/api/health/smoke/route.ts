import { connection } from "next/server";

import { challengeSmokePages, warmStorePages } from "@/server/challenge-smoke";
import { log } from "@/server/log";

/**
 * The pages a deploy's smoke requests beyond its own list (`docs/100-day-challenge.md` F5, `scripts/await-deploy.mjs`): every store in
 * challenge mode, its front page and its cart; and `warm`, every open, public store's front pages and the pages of its sitemap
 * (`warmStorePages()`), which the deploy requests once so no visitor meets the first render (D1010, D1013). Public, as those pages are; nothing else is said. Answers empty lists when it
 * cannot read.
 */
export async function GET() {
  await connection();
  try {
    const [pages, warm] = process.env.DATABASE_URL ? await Promise.all([challengeSmokePages(), warmStorePages()]) : [[], []];
    return Response.json({ pages, warm }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    log("error", "health.smoke_pages_failed", {}, error);
    return Response.json({ pages: [], warm: [] }, { headers: { "Cache-Control": "no-store" } });
  }
}
