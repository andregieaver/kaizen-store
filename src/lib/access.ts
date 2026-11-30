/**
 * Access in a store's own app (D922, D912 step 2): what a plan's subscriber may do in the app the plan is linked to, derived from the
 * subscription so the app never reads Flow's subscription states; what was bought once of a product linked to the app (D923); and the paths of the store's own domains that belong to the app (the
 * signed hand-off is `access-handoff.ts`). Pure.
 */

import { z } from "zod";

/** How access stands: `active` and `ending` give access; `pending` (not paid yet), `payment_due`, `paused` and `ended` do not. */
export const ACCESS_STATES = ["pending", "active", "ending", "payment_due", "paused", "ended"] as const;
export type AccessState = (typeof ACCESS_STATES)[number];

const id = z.guid();
const when = z.iso.datetime({ offset: true });

/**
 * A subscriber's access as the store's own app gets it: the `access` of the access.* events (`WEBHOOK_SUBJECTS.access`) and every answer
 * of `GET /access` (`apiAccess`), one shape. Kept here, apart from the webhook catalogue, so the Admin API's declarations do not load it.
 */
export const ACCESS_SHAPE = z.object({
  id: id.describe("The subscription's id: the same in every event and answer about this subscriber's access."),
  ref: z.string().nullable().describe("The app's own reference for its user, from the signed hand-off; null when the plan was bought without one."),
  email: z.string().describe("The subscriber's email, as the subscription has it."),
  active: z.boolean().describe("Whether they have access now."),
  state: z.enum(ACCESS_STATES).describe("active and ending give access (ending: a cancellation waits for `until`); pending, payment_due, paused and ended do not."),
  until: when.nullable().describe("When access ends unless it renews: the end of the period paid for; null without access."),
  renews: z.boolean().describe("Whether it renews at `until`."),
  plan: z
    .object({
      product_id: id,
      handle: z.string(),
      title: z.string(),
      variant_id: id,
      sku: z.string().nullable(),
      interval: z.string().describe("month or year, as the plan's billing period."),
      interval_count: z.int(),
    })
    .nullable()
    .describe("The plan they are on; null when it is no longer a plan linked to this app."),
  started_at: when,
  updated_at: when,
});

/**
 * A purchase as the store's own app gets it (D923): the `purchase` of purchase.paid and purchase.refunded, built when sent. Only the order's
 * one-off lines of products linked to the app; amounts in the currency's units, as every payload's are.
 */
export const PURCHASE_SHAPE = z.object({
  id: id.describe("The order's id: the same in every event about this purchase. Do the work once per order (paid) and per delivery id (refunded)."),
  number: z.string().describe("The order's number, as the buyer sees it."),
  ref: z.string().nullable().describe("The app's own reference for its user, from the signed hand-off; null when it was bought without one."),
  email: z.string().describe("The buyer's email, as the order has it."),
  currency: z.string().describe("ISO 4217, as the order was paid in."),
  paid_at: when.nullable().describe("When it was paid."),
  total: z.number().describe("The whole order's total, in the currency's units (199.5, not minor units)."),
  refunded: z
    .number()
    .describe("What has been refunded of the whole order so far, in the currency's units; when the order holds only these lines, refunded ÷ total of each is taken back."),
  lines: z
    .array(
      z.object({
        id: id.describe("The order line's id."),
        product_id: id,
        handle: z.string(),
        title: z.string(),
        variant_id: id,
        sku: z.string().nullable(),
        quantity: z.int(),
        total: z.number().describe("The line's total after discounts, in the currency's units."),
      }),
    )
    .describe("The order's one-off lines of products linked to this app, nothing else it holds."),
});

export type AccessFacts = {
  status: string;
  cancelAtPeriodEnd: boolean;
  cancelAt: Date | string | null;
  currentPeriodEnd: Date | string | null;
};

const iso = (value: Date | string | null): string | null => (value === null ? null : new Date(value).toISOString());

/**
 * A subscription's access: active (a trial counts) gives it until the period's end and renews; a cancellation that waits keeps it until
 * then and does not renew; a payment failing, a pause or an end takes it away.
 */
export function accessOf(s: AccessFacts): { active: boolean; state: AccessState; until: string | null; renews: boolean } {
  if (s.status === "active") {
    const ending = s.cancelAtPeriodEnd || s.cancelAt !== null;
    return ending
      ? { active: true, state: "ending", until: iso(s.cancelAt) ?? iso(s.currentPeriodEnd), renews: false }
      : { active: true, state: "active", until: iso(s.currentPeriodEnd), renews: true };
  }
  const state: AccessState = s.status === "pending" ? "pending" : s.status === "past_due" ? "payment_due" : s.status === "paused" ? "paused" : "ended";
  return { active: false, state, until: null, renews: false };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The app's address and its paths
// ---------------------------------------------------------------------------------------------------------------------------------

/** An app's address as it is kept: an https origin, lower case, no path (`https://app.kaizenalife.com`); null when it is not one. */
export function appOrigin(text: string): string | null {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  if (!/^[a-z0-9.-]+$/.test(url.hostname) || !url.hostname.includes(".") || /^[0-9.]+$/.test(url.hostname)) return null;
  return url.origin;
}

/** The most paths an app keeps on the store's domains. */
export const APP_PATHS_MAX = 20;

/**
 * The paths an owner gives (one per line or comma), as kept: each `/` and a name (`/app`, `/sign-in`), lower case, no trailing slash, never
 * the front page; null when one is not a path or there are too many.
 */
export function appPathsOf(text: string): string[] | null {
  const given = text.split(/[\s,]+/).filter(Boolean);
  if (given.some((p) => /^\/+$/.test(p))) return null;
  const parts = given.map((p) => p.toLowerCase().replace(/\/+$/, ""));
  const paths = [...new Set(parts)];
  if (paths.length > APP_PATHS_MAX) return null;
  return paths.every((p) => /^\/[a-z0-9._-]+(\/[a-z0-9._-]+)*$/.test(p) && !p.startsWith("/_next") && !p.startsWith("/api/")) ? paths : null;
}

/** Where a request on the store's own domain goes when its path is one of an app's: kept with the store's addresses (`store-address.ts`). */
export { appAddressOf } from "./store-address";
