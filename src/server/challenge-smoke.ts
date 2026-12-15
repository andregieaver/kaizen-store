import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { challengeOn, readChallenge, utcDay } from "@/lib/autopilot-challenge";
import { pooled } from "@/lib/job-pool";
import { marketHome, marketOrigin, marketPath } from "@/lib/paths";
import { sitemapLocs, warmOrder } from "@/lib/warm-pages";

import { storeSitemapEntries } from "./seo";
import { getStore } from "./stores";
import { col, typedRows } from "./typed-rows";

/**
 * The challenge stores' pages a deploy's smoke requests (`docs/100-day-challenge.md` F5, `/api/health/smoke`, `scripts/await-deploy.mjs`), and
 * the store pages it warms. A module of its own so the public route reaches nothing of the AI (`public-model-paths.scan.test.ts`).
 */

/** The most pages a deploy warms; the job requests them a few at a time, within a time limit of its own. */
export const WARM_PAGES_MAX = 1000;

/**
 * The pages of every open, public store that a deploy warms, each on its market's own origin: only the template store and Kaizena Flow's own
 * are built with the deployment (`prerenderedShops()`); every other store's pages render in Dublin for the first visitor after each deploy,
 * so the deploy job, not a visitor, meets that first render. The front page of every market first (D1010), then every page of the store's
 * sitemap (D1013: products, categories and tags, pages, blogs and articles, courses, content entries, in every language), the stores taking
 * turns (`warmOrder()`), at most `WARM_PAGES_MAX`. A private store is left out: its visitors see a landing page that is never cached (the rule
 * of `privateGate()`'s facts); a store closed to search engines has no sitemap, so only its front pages. The stores are read four at a time
 * (`pooled()`), as their number grows; `only` names the stores to read (a test's own, among the many of a shared database).
 */
export async function warmStorePages(only?: readonly string[]): Promise<string[]> {
  const scope = only ? sql` and s.slug = any(${`{${only.join(",")}}`}::text[])` : sql``;
  const rows = await typedRows(
    z.object({ slug: col.text }),
    sql`select s.slug from commerce.stores s where commerce.store_is_active(s.id) and not (s.private_mode and not (s.is_template or s.starter or s.workspace))${scope} order by s.slug`,
  );
  const read = await pooled(
    rows.map((row) => async () => {
      const [store, entries] = await Promise.all([getStore(row.slug), storeSitemapEntries(row.slug)]);
      return {
        fronts: (store?.markets ?? []).map((market) => `${marketOrigin(row.slug, market.slug)}${marketHome(row.slug, market.slug)}`),
        pages: sitemapLocs(entries ?? []),
      };
    }),
    { lanes: 4, laneMs: 10_000 },
  );
  return warmOrder(
    read.flatMap((store) => store.fronts),
    read.map((store) => store.pages),
    WARM_PAGES_MAX,
  );
}

/** The pages of every store with challenge mode on that a deploy's smoke requests: its main market's front page and its cart. */
export async function challengeSmokePages(now: Date = new Date()): Promise<string[]> {
  const rows = await typedRows(
    z.object({ slug: col.text, challenge: z.unknown() }),
    sql`select s.slug, a.challenge from commerce.autopilot_settings a join commerce.stores s on s.id = a.store_id where a.challenge is not null`,
  );
  const pages: string[] = [];
  for (const row of rows) {
    if (!challengeOn(readChallenge(row.challenge), utcDay(now))) continue;
    const store = await getStore(row.slug);
    const market = store?.markets[0];
    if (!store || !market) continue;
    const origin = marketOrigin(store.slug, market.slug);
    pages.push(`${origin}${marketHome(store.slug, market.slug)}`, `${origin}${marketPath(store.slug, market.slug, "/cart")}`);
  }
  return pages;
}
