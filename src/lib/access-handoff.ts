import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * The signed hand-off (D922): the store's own app links its user to the store with its own reference for them, signed with the app's
 * secret, so the purchase, the subscription and every access event carry the reference and the app never matches by email. Pure.
 */

/** How long a hand-off link is good for: the app makes it when its user presses the button. */
export const HANDOFF_SECONDS = 600;
/** The most an app's reference for its user may be. */
export const REF_MAX = 200;
const REF = /^[A-Za-z0-9._:@-]{1,200}$/;

/**
 * The hand-off's signature: the HMAC-SHA256, in lowercase hex, of `{app}.{ref}.{ts}` with the app's signing secret (the one its events are
 * signed with). `ts` is whole seconds since 1970.
 */
export function handoffSignature(secret: string, app: string, ref: string, ts: number): string {
  return createHmac("sha256", secret).update(`${app}.${ref}.${ts}`).digest("hex");
}

export type HandoffInput = { app: string | null; ref: string | null; ts: string | null; sig: string | null };

/** A hand-off's own parts, before its app's secret is known: null when one is missing or malformed. */
export function handoffParts(input: HandoffInput): { app: string; ref: string; ts: number; sig: string } | null {
  const ts = Number(input.ts);
  if (!input.app || !/^[0-9a-f-]{36}$/.test(input.app)) return null;
  if (!input.ref || !REF.test(input.ref)) return null;
  if (!Number.isInteger(ts) || !input.sig || !/^[0-9a-f]{64}$/.test(input.sig)) return null;
  return { app: input.app, ref: input.ref, ts, sig: input.sig };
}

/** Whether a hand-off is the app's and fresh: its signature with the secret, and made at most `HANDOFF_SECONDS` before `now` (a minute ahead allowed). */
export function handoffValid(parts: { app: string; ref: string; ts: number; sig: string }, secret: string, now = Math.floor(Date.now() / 1000)): boolean {
  if (parts.ts > now + 60 || now - parts.ts > HANDOFF_SECONDS) return false;
  const expected = Buffer.from(handoffSignature(secret, parts.app, parts.ref, parts.ts));
  const given = Buffer.from(parts.sig);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Where a hand-off may send the shopper on the store: a path of its own (never another site), else its front page. */
export function handoffPath(to: string | null): string {
  if (!to || !to.startsWith("/") || to.startsWith("//") || to.includes("\\") || to.length > 300) return "/";
  return to;
}

/**
 * Whether a hand-off's `to` is a product's page (`/p/{handle}`): the app sent its user to buy that product (credits, an add-on, D923), so
 * they go there even with a running plan, rather than to their subscription's page.
 */
export function handoffOpensProduct(to: string): boolean {
  return /^\/p\/[^/?#]+/.test(to);
}
