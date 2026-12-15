/**
 * The order a deploy warms store pages in (D1013, `warmStorePages()` in `src/server/challenge-smoke.ts`): pure, so it is tested without a
 * database.
 */

/** The addresses in a sitemap's `<url>` entries (`<loc>`), unescaped, in their order. */
export function sitemapLocs(entries: readonly string[]): string[] {
  const out: string[] = [];
  for (const entry of entries) {
    const match = /<loc>([^<]*)<\/loc>/.exec(entry);
    if (!match) continue;
    out.push(match[1].replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
  }
  return out;
}

/**
 * Every front page first, then each store's other pages taking turns (one of each store's, then the next of each), each address once, at
 * most `max`: under the cap a store with hundreds of products never crowds out another store's pages.
 */
export function warmOrder(fronts: readonly string[], perStore: readonly (readonly string[])[], max: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const add = (page: string) => {
    if (out.length >= max || seen.has(page)) return;
    seen.add(page);
    out.push(page);
  };
  for (const page of fronts) add(page);
  const longest = Math.max(0, ...perStore.map((pages) => pages.length));
  for (let i = 0; i < longest && out.length < max; i++) for (const pages of perStore) if (i < pages.length) add(pages[i]);
  return out;
}
