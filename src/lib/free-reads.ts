/**
 * Free pages a month (D990, `docs/locked-content.md`): a lock may let a reader without its key open a few of the site's locked pages free each
 * calendar month. The pages opened free are kept in one cookie per site, a preference (D58): written only for a reader who allowed preference
 * cookies (`/api/unlock`), so anyone else meets the lock, and deleted with the choice. It holds the month and a short mark of each page
 * opened free in it, nothing else. Pure: the server reads and the unlock route writes, both through these.
 */

/** The cookie of Kaizena Flow's own site (null) or a store's, one per site, as the consent cookie is. */
export const freeReadsCookieName = (storeId: string | null) => `kaizen_free_${storeId ?? "kaizen"}`;

/** How long the browser keeps it: past the end of any month, which its value names, so an old month counts for nothing. */
export const FREE_READS_DAYS = 32;

/** The calendar month a moment falls in, in UTC: `2026-12`. */
export const freeReadMonth = (now: Date) => now.toISOString().slice(0, 7);

/** A page's mark in the cookie: the first eight hex digits of its id, enough to tell a site's pages apart and short on every request. */
export const pageMark = (pageId: string) => pageId.replace(/-/g, "").slice(0, 8).toLowerCase();

const VALUE = /^(\d{4}-\d{2})((?:\.[0-9a-f]{8}){0,20})$/;

/** The marks of the pages opened free in `month`: none for another month or a value this does not read. */
export function decodeFreeReads(text: string | null | undefined, month: string): string[] {
  const found = text ? VALUE.exec(text) : null;
  if (!found || found[1] !== month) return [];
  return [...new Set(found[2].split(".").filter(Boolean))];
}

export const encodeFreeReads = (month: string, marks: readonly string[]) => [month, ...marks].join(".");

/**
 * What a lock that lets a reader open `free` pages a month says to a reader who has opened the pages of `marks` free this month: open (a page
 * opened free already this month stays open; another opens while fewer than `free` were), whether opening it counts one more, and how many
 * stay free after it. Without consent to preferences nothing is kept, so nothing opens.
 */
export type FreeRead = { open: true; counts: boolean; left: number } | { open: false; used: number };

export function freeReadOf(marks: readonly string[], pageId: string, free: number, preferences: boolean): FreeRead {
  if (!preferences || free < 1) return { open: false, used: marks.length };
  const mark = pageMark(pageId);
  if (marks.includes(mark)) return { open: true, counts: false, left: Math.max(0, free - marks.length) };
  if (marks.length < free) return { open: true, counts: true, left: free - marks.length - 1 };
  return { open: false, used: marks.length };
}

/** The marks after a page is opened free: added once. */
export const withFreeRead = (marks: readonly string[], pageId: string): string[] => [...new Set([...marks, pageMark(pageId)])];
