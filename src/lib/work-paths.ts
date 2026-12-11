/**
 * Where Work lives in the admin (D123): at the store owner's level, one place
 * for every store's clients, hours and invoices. `/admin/account/income` is the
 * combined view; one store's own screens are under `/admin/account/income/s/{store}`
 * (`s` is shorter than any store address, so no store can take it). Build every
 * Work link with these, never by hand.
 */
export const WORK_ROOT = "/admin/account/income";

/** One store's Work, for example `${workBase("acme")}/clients`. */
export function workBase(storeSlug: string): string {
  return `${WORK_ROOT}/s/${storeSlug}`;
}

/** Work's address before D952. */
export const WORK_OLD_ROOT = "/admin/account/work";

/**
 * Every address under Work's old root forwards for good to the same page under Income (D952), its query kept: bookmarks, Kaizen Life's
 * link (D511) and links in emails already sent keep working. `next.config.ts` serves them.
 */
export const WORK_REDIRECTS = [
  // The root by itself first: `:path*` with nothing after it would forward to `${WORK_ROOT}/`, one more hop.
  { source: WORK_OLD_ROOT, destination: WORK_ROOT, permanent: true },
  { source: `${WORK_OLD_ROOT}/:path*`, destination: `${WORK_ROOT}/:path*`, permanent: true },
] as const;
