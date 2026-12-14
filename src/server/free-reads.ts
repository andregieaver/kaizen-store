import "server-only";

import { cookies } from "next/headers";

import type { RowGate } from "@/lib/content-lock";
import { consentCookieName, decodeConsent } from "@/lib/cookie-consent";
import { decodeFreeReads, freeReadMonth, freeReadOf, freeReadsCookieName, type FreeRead } from "@/lib/free-reads";

import type { GridPlace } from "./content-grid";

/**
 * Free pages a month (D990, `src/lib/free-reads.ts`): what a lock with free pages says to the reader of this request who holds none of its
 * keys, read from the site's consent cookie (preferences allowed) and its free pages cookie. Read inside the locked rows' hole only, after
 * `holdsKey()`, and loaded only for a lock with free pages. Writing is `/api/unlock`'s (`recordFreeRead()`): a page draws, it never sets a cookie.
 */
export async function freeReadNow(place: Pick<GridPlace, "owner" | "pageId">, gate: RowGate, now = new Date()): Promise<FreeRead | null> {
  if (!gate.free || !place.pageId) return null;
  const jar = await cookies();
  const preferences = decodeConsent(jar.get(consentCookieName(place.owner))?.value)?.choices.preferences === true;
  const marks = decodeFreeReads(jar.get(freeReadsCookieName(place.owner))?.value, freeReadMonth(now));
  return freeReadOf(marks, place.pageId, gate.free, preferences);
}
