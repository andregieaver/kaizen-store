/**
 * Comments on a page (D975): what the page builder's Comments panel and a preview link's review page show and send. A comment is the
 * team's (left in the builder by a signed-in account) or a client's (left through the page's preview link, under the name they typed); it
 * may point at one part of the page by the builder's id. Pure, for the browser and the server alike: the server checks everything again
 * (`src/server/page-comments.ts`).
 */

/** The longest comment, in characters, as the table's check holds it. */
export const COMMENT_MAX = 2000;
/** The longest name a client types. */
export const GUEST_NAME_MAX = 80;
/** The most open comments a page keeps; past it the team resolves some first. */
export const COMMENTS_PER_PAGE = 500;
/** The most comments one preview link takes, so a link that went further than meant cannot fill the team's list. */
export const REVIEW_COMMENTS_PER_LINK = 200;

/** One comment as a list shows it. `by` is the writer's name (none when an account was erased); `mine` the viewer's own. */
export type PageCommentItem = {
  id: string;
  blockId: string | null;
  body: string;
  by: string | null;
  client: boolean;
  mine: boolean;
  createdAt: string;
  resolvedAt: string | null;
};

/** A part's id as the builder gives it, or null: anything else is not sent. */
export const commentBlockId = (value: unknown): string | null => (typeof value === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(value) ? value : null);

/** The comments still open, the ones a count shows. */
export const openComments = (items: readonly PageCommentItem[]): PageCommentItem[] => items.filter((item) => item.resolvedAt === null);

/** The comments pinned on each part, open ones only, for the pins on the canvas and the review page. */
export function commentsByBlock(items: readonly PageCommentItem[]): Map<string, PageCommentItem[]> {
  const out = new Map<string, PageCommentItem[]>();
  for (const item of items) {
    if (item.resolvedAt !== null || item.blockId === null) continue;
    const list = out.get(item.blockId);
    if (list) list.push(item);
    else out.set(item.blockId, [item]);
  }
  return out;
}

/** The local storage key that remembers a client's name between visits to review pages. */
export const REVIEWER_NAME_KEY = "kz-reviewer-name";

/**
 * A comment's words or a name as kept: control characters out (a new line stays in words), spaces at the ends trimmed, no more than one
 * empty line in a row; null when nothing is left or it is longer than `max`.
 */
export function cleanCommentText(value: unknown, max: number, lines = true): string | null {
  if (typeof value !== "string") return null;
  const kept = value
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(lines ? /[\u0000-\u0009\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return kept.length === 0 || kept.length > max ? null : kept;
}
