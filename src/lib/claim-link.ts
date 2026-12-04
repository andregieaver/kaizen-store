import { CODE_PATTERN, normalizeCode } from "./discounts";
import { isStorePath } from "./store-links";

/**
 * A link that claims a discount (D932): `/cart/code/{CODE}` in a store's page puts the code on the shopper's cart, making the cart if
 * there is none yet, and opens the cart, or the store's own path given as `?to=`. A popup's *Claim your discount* button is such a link.
 *
 * It sits under the cart, a pay path (`isPayPath()`), so a press is always a full page load and nothing fetches it ahead: a link fetched on
 * intent would put the code on the cart of a visitor who only passed over it. Like every store path in a page it is drawn under the market
 * the visitor is in (`withStoreLinks()`), so one popup in the footer claims the code in each country's own cart. Pure: the builder, the
 * route and the tests share it.
 */

const CLAIM_PREFIX = "/cart/code/";

/** The claim link of a code, with the store path to open afterwards (the cart unless given). */
export function claimHref(code: string, to?: string): string {
  const path = `${CLAIM_PREFIX}${encodeURIComponent(normalizeCode(code))}`;
  return to && claimTarget(to) ? `${path}?to=${encodeURIComponent(to)}` : path;
}

/** The code a claim link claims, as it is kept (capitals, no spaces); null for any other address or a code no store could have. */
export function claimCodeOf(href: string): string | null {
  const found = /^\/cart\/code\/([^/?#]+)(?:[?#].*)?$/.exec(href.trim());
  if (!found) return null;
  let text: string;
  try {
    text = decodeURIComponent(found[1]);
  } catch {
    return null;
  }
  return claimableCode(text);
}

/** The store path a claim link opens afterwards (`?to=`), or null for the cart. */
export function claimToOf(href: string): string | null {
  const query = href.split("#")[0].split("?")[1];
  return query ? claimTarget(new URLSearchParams(query).get("to")) : null;
}

/**
 * Where a claim sends the shopper afterwards: a path of the store's own site (`isStorePath()`: no other site, no Kaizena Flow area, no file),
 * which the route draws under the shopper's market; null for anything else, and the cart is opened instead. Never another site, so a claim
 * link is no open redirect.
 */
export function claimTarget(to: string | null | undefined): string | null {
  const path = (to ?? "").trim();
  if (path.length === 0 || path.length > 500 || /[\\\s]/.test(path)) return null;
  return isStorePath(path) ? path : null;
}

/**
 * Kaizena Flow's own site (D934): a plan's discount code is claimed at sign-up. `/sign-up?code={CODE}` opens the sign-up with the code, which
 * travels in its form and is kept with the request (`createAccessRequest()`), then saved for the new store's first plan when it is made.
 * The sign-up is a platform route, so the link is the same on Kaizena Flow's own pages and its store's.
 */
export const planClaimHref = (code: string) => `/sign-up?code=${encodeURIComponent(normalizeCode(code))}`;

/** The plan code a sign-up link carries (`?code=`), as codes are kept; null for any other address. */
export function planCodeOf(href: string): string | null {
  const found = /^\/sign-up\?([^#]*)/.exec(href.trim());
  return found ? planCodeText(new URLSearchParams(found[1]).get("code")) : null;
}

/** A plan code from a sign-up's address or form, as codes are kept; null where it cannot be one. */
export const planCodeText = (text: string | null | undefined) => (text ? claimableCode(text) : null);

/** A code as typed or carried in an address, kept as the store keeps codes; null where it cannot be one (`CODE_PATTERN`). */
export function claimableCode(text: string): string | null {
  const code = normalizeCode(text);
  return CODE_PATTERN.test(code) ? code : null;
}
