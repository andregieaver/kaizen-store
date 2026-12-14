import type { PageContent, PageRow } from "./page-content";

/**
 * A page's locked layout (D986): while `layoutLocked` is on, someone who may not lock it (`mayLock`: the store's `settings:write`, the
 * platform's owners) may change the page's words, pictures and links and its page settings (title, address, search texts…), never its
 * layout: its rows, columns and components, their order and every other setting they have, the page's own CSS, its header and how the
 * header lies over it; nor lock or unlock it. Who may lock it changes anything. Pure; the server holds every save to it (`savePage`).
 */

/** What a part says: its words. */
export const WORD_KEYS = [
  "text", "doc", "title", "heading", "eyebrow", "intro", "body", "excerpt", "quote", "author", "caption", "captionStart", "captionEnd",
  "label", "buttonLabel", "submitLabel", "linkLabel", "ctaLabel", "allLabel", "emptyText", "successMessage", "placeholder", "badge", "note",
  "newsText", "priceText", "prefix", "suffix", "subject", "sideTitle", "legendFirst", "legendSecond", "consent", "moreLines", "aside",
  "incentive", "question", "answer", "name", "date", "tags", "second", "turns", "beforeLabel", "afterLabel",
] as const;

/** What a part shows and where it leads: its pictures, media and links. */
export const MEDIA_KEYS = ["image", "images", "alt", "src", "video", "poster", "file", "href", "link", "url", "newTab", "animation", "before", "after"] as const;

const FREE = new Set<string>([...WORD_KEYS, ...MEDIA_KEYS]);

/** The page's settings that are part of its layout, beside its rows. */
const PAGE_LAYOUT = ["css", "header", "overlay", "footerReveal", "readingBar", "layoutLocked"] as const;

/**
 * A part's layout: every setting but its words, pictures and links, at any depth (a list's items, a size's own settings). A use of a
 * global part (D98) is the part it uses, which its own page keeps: only where it is counts here.
 */
function layoutOfValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(layoutOfValue);
  if (typeof value !== "object" || value === null) return value;
  const record = value as Record<string, unknown>;
  if (typeof record.global === "string") return { global: record.global, id: record.id };
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(record).sort()) {
    if (FREE.has(key) || record[key] === undefined) continue;
    out[key] = layoutOfValue(record[key]);
  }
  return out;
}

/** The rows' layout, as text to compare. */
export const rowsLayout = (rows: readonly PageRow[]): string => JSON.stringify(layoutOfValue(rows));

/**
 * Whether a global part (D98) changed from a locked page keeps its layout: only its words, pictures and links differ. Its own content is
 * compared, not where it is used.
 */
export function samePartLayout(a: object, b: object): boolean {
  const own = (part: object) => JSON.stringify(layoutOfValue(Object.fromEntries(Object.entries(part).filter(([key]) => key !== "global"))));
  return own(a) === own(b);
}

/** Whether two pages' rows lie out the same: only words, pictures and links differ. */
export const sameRowsLayout = (a: readonly PageRow[], b: readonly PageRow[]): boolean => rowsLayout(a) === rowsLayout(b);

/** A page's whole layout, as text to compare: its rows' and the page settings that are layout. */
export function pageLayout(page: Pick<PageContent, "rows"> & Partial<Record<(typeof PAGE_LAYOUT)[number], unknown>>): string {
  const own = Object.fromEntries(PAGE_LAYOUT.map((key) => [key, layoutOfValue(page[key] ?? null)]));
  return JSON.stringify({ rows: layoutOfValue(page.rows), ...own });
}

/** Whether two versions of a page lie out the same (`pageLayout()`). */
export const samePageLayout = (a: Parameters<typeof pageLayout>[0], b: Parameters<typeof pageLayout>[0]): boolean => pageLayout(a) === pageLayout(b);

export const isLayoutLocked = (page: { layoutLocked?: boolean } | null | undefined): boolean => page?.layoutLocked === true;

export type LockProblem = "lock" | "layout";

/**
 * Why a save may not be made to a page's lock, for someone who may not lock it: `lock` when it locks or unlocks the layout, `layout`
 * when the page stays locked and its layout changed. Null when the save may be made, and always for who may lock it (`mayLock`). A new
 * page (`before` null) is only asked about its lock.
 */
export function layoutLockProblem(
  before: (Pick<PageContent, "rows"> & { layoutLocked?: boolean }) | null,
  after: Pick<PageContent, "rows"> & { layoutLocked?: boolean },
  mayLock: boolean,
): LockProblem | null {
  if (mayLock) return null;
  const was = isLayoutLocked(before);
  if (was !== isLayoutLocked(after)) return "lock";
  if (!was || !before) return null;
  return pageLayout(before) === pageLayout(after) ? null : "layout";
}
