import { readFile } from "node:fs/promises";
import path from "node:path";

import { connection } from "next/server";

import { readBuildStats } from "@/lib/health";

import { challengeSmokePages, warmStorePages } from "@/server/challenge-smoke";
import { log } from "@/server/log";
import { envVar } from "@/lib/env";

/**
 * The pages a deploy's smoke requests beyond its own list (`docs/100-day-challenge.md` F5, `scripts/await-deploy.mjs`): every store in
 * challenge mode, its front page and its cart; and `warm`, every open, public store's front pages and the pages of its sitemap
 * (`warmStorePages()`), which the deploy requests once so no visitor meets the first render (D1010, D1013); and `commit`, the deployment's, as
 * `/api/health` says it: just after a deploy an older deployment may still answer, and the job reads again until the commit is its own.
 * Public, as those pages are; nothing else is said. Answers empty lists when it cannot read.
 */
export async function GET() {
  await connection();
  // A prebuilt deployment has no VERCEL_GIT_COMMIT_SHA: the build wrote the commit itself (as `/api/health` reads it).
  const stats = readBuildStats(await readFile(path.join(process.cwd(), "build-stats.json"), "utf8").catch(() => ""));
  const commit = envVar("VERCEL_GIT_COMMIT_SHA") ?? stats.commit ?? null;
  try {
    const [pages, warm] = envVar("DATABASE_URL") ? await Promise.all([challengeSmokePages(), warmStorePages()]) : [[], []];
    return Response.json({ commit, pages, warm }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    log("error", "health.smoke_pages_failed", {}, error);
    return Response.json({ commit, pages: [], warm: [] }, { headers: { "Cache-Control": "no-store" } });
  }
}
