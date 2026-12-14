/**
 * Gift links (D992, `docs/locked-content.md`): a link that opens one locked page or article for whoever has it, without the lock's key,
 * until it ends or is stopped. Followed, it leaves its token in the site's gift cookie (`kaizen_gift_{store id|kaizen}`, necessary: set
 * because the reader asked for the page by following the link), and the page's locked rows open while the gift is good. The rules a form,
 * the route and the page share; the token is made and hashed on the server (`src/server/page-gifts.ts`). Pure.
 */

/** How long a gift may be good for, in days: the choices offered, the one chosen to start with (a month, for Homer), and the most. */
export const GIFT_DAY_CHOICES = [7, 30, 90, 365] as const;
export const GIFT_DEFAULT_DAYS = 30;
export const GIFT_MAX_DAYS = 365;
/** How many gifts still good one page may have at once. */
export const GIFTS_PER_PAGE = 20;
/** How many gift tokens the cookie keeps, newest last: a reader given more pages than this keeps the latest. */
export const GIFT_COOKIE_KEEP = 5;
/** How long the cookie is kept, in days: as long as the longest gift. */
export const GIFT_COOKIE_DAYS = 366;

const TOKEN = /^gf_[A-Za-z0-9_-]{43}$/;

/** Whether something has a gift token's shape (anything else is never looked up). */
export const isGiftToken = (value: unknown): value is string => typeof value === "string" && TOKEN.test(value);

/** The site's gift cookie: a store's, or Kaizena Flow's own (`null`). */
export const giftCookieName = (storeId: string | null): string => `kaizen_gift_${storeId ?? "kaizen"}`;

/** The tokens a gift cookie holds, oldest first; anything not a token's shape is dropped. */
export function giftTokensOf(value: string | undefined): string[] {
  if (!value) return [];
  return [...new Set(value.split(".").filter(isGiftToken))].slice(-GIFT_COOKIE_KEEP);
}

/** The cookie's value with `token` added as the newest (once), keeping the last `GIFT_COOKIE_KEEP`. */
export function withGiftToken(value: string | undefined, token: string): string {
  return [...giftTokensOf(value).filter((kept) => kept !== token), token].slice(-GIFT_COOKIE_KEEP).join(".");
}

/** The path a gift's token opens, on the page's own host: the unlock route, which keeps the token and sends the reader on to the page. */
export const giftPath = (token: string): string => `/api/unlock?gift=${token}`;

/** The days a gift is good for, from what a form sent: one of the choices, else the default. */
export function giftDays(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return (GIFT_DAY_CHOICES as readonly number[]).includes(n) ? n : GIFT_DEFAULT_DAYS;
}

/** A gift as the page's owner sees it (never its token, which is shown once when made): until when, how often it was followed, by whom. */
export type PageGiftItem = { id: string; createdAt: string; expiresAt: string; by: string | null; live: boolean; revokedAt: string | null; opens: number };

/** What a gift says to the reader of its page: good (the page opens), or ended (a line over the lock says so); null without one. */
export type GiftState = "open" | "ended" | null;
