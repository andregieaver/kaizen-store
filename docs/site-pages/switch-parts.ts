// What the Switch and Compare pages share beyond the kit (site-map.md, *Part 2*, batch E: Move your store, its two guides, Compare
// platforms and the four comparisons): the address a visitor writes to for the free move or a correction, and three checks the kit's
// `inkChecks` does not make. The claims filter in `checkPage()` reads a page's words by their keys (`text`, `title`, …), so a table's
// cells pass it unread: `claimsInEveryText` reads every text the translation view knows, cells included. `sameInNorwegian` names the
// texts that read the same in both languages, so a generator states them instead of only counting them. `wordsOf` counts what a
// visitor reads, for the comparisons' 450 to 600 words.
import { findClaims } from "../../src/lib/claims";
import { inlinePlain } from "../../src/lib/inline-text";
import type { PageContent } from "../../src/lib/page-content";
import { pageTexts } from "../../src/lib/page-translation";

/**
 * Where a visitor asks for the free move or tells us a comparison is out of date: the address in the live footer (sitemap/raw/_chrome.md,
 * 9 December 2026). The site map leaves the one support address open for the owner (*Open for the owner*); changing it here changes
 * every page of the batch.
 */
export const SUPPORT = "mailto:support@kaizenaflow.com";

/** Every text of a page as plain words: a string's inline tags (the headlines' quiet halves) dropped, a rich text's runs joined. */
function plain(value: unknown): string {
  if (typeof value === "string") return inlinePlain(value);
  const out: string[] = [];
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") {
      const node = v as Record<string, unknown>;
      if (typeof node.text === "string") out.push(node.text);
      Object.values(node).forEach(walk);
    }
  };
  walk(value);
  return out.join(" ");
}

/** The page's texts in its main language, each as plain words, by the key the translation view keeps it under. */
export const textsOf = (page: PageContent) => [...pageTexts(page)].map(([key, { value }]) => ({ key, text: plain(value).replace(/\{\{\w+\}\}/g, "").trim() }));

/** The claims filter over every text of the page, a table's cells and an accordion's answers included. */
export const claimsInEveryText = (page: PageContent) => findClaims(textsOf(page).map((t) => t.text).join("\n"));

/** The texts left as they are in Norwegian: the page's texts with no `nb-NO` translation. */
export function sameInNorwegian(page: PageContent): string[] {
  const nb = page.translations?.["nb-NO"] ?? {};
  return textsOf(page)
    .filter((t) => t.text !== "" && !(t.key in nb))
    .map((t) => t.text);
}

/** How many words a visitor reads in the main language (the window's figures and the sources' addresses count as words too). */
export const wordsOf = (page: PageContent, skip: (key: string) => boolean = () => false) =>
  textsOf(page)
    .filter((t) => !skip(t.key))
    .reduce((sum, t) => sum + (t.text.match(/[\p{L}\p{N}][\p{L}\p{N}'’.,%-]*/gu) ?? []).length, 0);

/** Every address the page links to (the buttons', the lists' and the rich texts' links), once each, in the order they come. */
export function linksOf(page: unknown): string[] {
  const out = new Set<string>();
  const walk = (v: unknown, k = ""): void => {
    if (typeof v === "string") {
      if (k === "href" && v !== "") out.add(v);
    } else if (Array.isArray(v)) v.forEach((x) => walk(x, k));
    else if (v && typeof v === "object") for (const [kk, vv] of Object.entries(v)) walk(vv, kk);
  };
  walk(page);
  return [...out];
}

/** The addresses that redirect once the site map is in (site-map.md, *Redirects*): a page links to where they go instead. */
const REDIRECTED = /^\/(?:kaizen-vs-[a-z]+|try-the-page-builder|mission-statement|ecosystem|customer-care|customer-accounts|deals-contracts|ecommerce-platform|point-of-sale|domains|dream-factory|components|theme-store|theme-page)(?:[/?#]|$)/;

/** A page's links that break the site map's rules (*Links between pages*): `#` alone, or an address that redirects. */
export const badLinks = (page: unknown) => linksOf(page).filter((href) => href === "#" || REDIRECTED.test(href));
