/**
 * A first visit (D933): Display's *First visit* condition tells a visitor's first visit to a site from a return, read from a cookie that
 * remembers when this browser last opened a page there. The cookie is a preference (D58): written by `FirstVisitKeeper` only after the
 * visitor has allowed preference cookies, and only on a site whose published pages ask about a first visit. Without that consent nothing
 * is known, and the condition holds for nobody, either way. Pure: the browser writes, the server reads, both through these.
 */

import { CONSENT_DAYS } from "./cookie-consent";

/** A visit ends after this long without a page view, as analytics counts visits. */
export const FIRST_VISIT_GAP_MINUTES = 30;

/** How long the browser remembers it: as long as a consent choice lasts. */
export const FIRST_VISIT_DAYS = CONSENT_DAYS;

/** The cookie of Kaizena Flow's own site (null) or a store's, one per site, as the consent cookie is. */
export const firstVisitCookieName = (storeId: string | null) => `kaizen_visit_${storeId ?? "kaizen"}`;

/** What the cookie keeps: the minute of the last page view (since 1970) and whether a later visit has begun. Nothing else. */
export type VisitMemory = { last: number; returned: boolean };

const VALUE = /^(\d{1,10})\.([01])$/;

export function decodeVisit(text: string | null | undefined): VisitMemory | null {
  const found = text ? VALUE.exec(text) : null;
  return found ? { last: Number(found[1]), returned: found[2] === "1" } : null;
}

export const encodeVisit = (memory: VisitMemory) => `${Math.max(0, Math.floor(memory.last))}.${memory.returned ? 1 : 0}`;

/** The minute a moment falls in, as the cookie counts. */
export const visitMinute = (now: Date) => Math.floor(now.getTime() / 60_000);

/** What the cookie keeps after a page view at `now`: a page view after a gap of a visit's length begins a return. */
export function nextVisit(memory: VisitMemory | null, now: number): VisitMemory {
  if (!memory) return { last: now, returned: false };
  return { last: now, returned: memory.returned || now - memory.last >= FIRST_VISIT_GAP_MINUTES };
}

/**
 * Whether this page view is in the browser's first visit: null without preference consent (unknown, so neither *yes* nor *no* holds); true
 * with consent and no cookie yet (the keeper writes it on this page) or while no gap has ended the first visit; false after one.
 */
export function isFirstVisit(memory: VisitMemory | null, preferences: boolean, now: number): boolean | null {
  if (!preferences) return null;
  return !nextVisit(memory, now).returned;
}
