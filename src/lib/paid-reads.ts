/**
 * Back on the page after paying (D994, `docs/locked-content.md`): a reader who buys a page's pass or a plan from a store page's lock is sent
 * back to the page by Stripe, through `/api/unlock`, and the page opens for the browser that paid. The route keeps the order in the store's
 * paid cookie (`kaizen_paid_{store id}`, necessary: set because the reader bought the page), as the order's id and its payment's reference,
 * which only the buyer's browser was given; the page's locked rows read it while the order still holds the key (paid, not refunded in full,
 * within its days, its plan running). The rules the route and the page share. Pure.
 */

/** How many orders the cookie keeps, newest last: a reader who bought more pages than this in one browser signs in for the older ones. */
export const PAID_COOKIE_KEEP = 5;
/** How long the cookie is kept, in days. A pass for good outlives it; a reader who signs in keeps it on every device. */
export const PAID_COOKIE_DAYS = 366;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A payment's reference as Stripe gives it for a session (`cs_…`): letters, digits and underscores. */
const REFERENCE = /^[A-Za-z0-9_]{8,250}$/;

/** One order the browser paid: its id and its payment's reference (the session Stripe returned the buyer with). */
export type PaidOrder = { order: string; ref: string };

/** Whether a value is an order's id and a payment's reference (anything else is never looked up). */
export const isPaidOrder = (value: { order: unknown; ref: unknown }): value is PaidOrder =>
  typeof value.order === "string" && UUID.test(value.order) && typeof value.ref === "string" && REFERENCE.test(value.ref);

/** A store's paid cookie. Kaizena Flow's own pages sell no pages, and its plans are bought signed in, so it has none. */
export const paidCookieName = (storeId: string): string => `kaizen_paid_${storeId}`;

/** The orders a paid cookie holds, oldest first; anything not of their shape is dropped. */
export function paidOrdersOf(value: string | undefined): PaidOrder[] {
  if (!value) return [];
  const orders = value
    .split(".")
    .map((entry) => {
      const [order = "", ref = ""] = entry.split("~");
      return { order: order.toLowerCase(), ref };
    })
    .filter(isPaidOrder);
  const seen = new Set<string>();
  return orders.filter((paid) => !seen.has(paid.order) && seen.add(paid.order)).slice(-PAID_COOKIE_KEEP);
}

/** The cookie's value with `paid` added as the newest (once), keeping the last `PAID_COOKIE_KEEP`. */
export function withPaidOrder(value: string | undefined, paid: PaidOrder): string {
  return [...paidOrdersOf(value).filter((kept) => kept.order !== paid.order.toLowerCase()), { order: paid.order.toLowerCase(), ref: paid.ref }]
    .slice(-PAID_COOKIE_KEEP)
    .map((kept) => `${kept.order}~${kept.ref}`)
    .join(".");
}

/** What a buyer bought from a lock and goes back to after paying: a page (D994), or a course (D998). */
export type PaidPlace = { page: string } | { course: string };

/**
 * The path that brings a buyer back to the page or course they bought from (Stripe adds `&session_id=…`, the payment's reference): the
 * unlock route, which keeps the order in the paid cookie and goes on to it, on the store's own host.
 */
export const paidPath = (orderId: string, place: PaidPlace): string =>
  `/api/unlock?paid=${orderId}&${"course" in place ? `course=${place.course}` : `page=${place.page}`}`;
