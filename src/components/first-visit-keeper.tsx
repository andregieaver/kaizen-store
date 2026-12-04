"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { CONSENT_CHANGED_EVENT, mayRemember } from "@/lib/cookie-consent";
import { decodeVisit, encodeVisit, FIRST_VISIT_DAYS, firstVisitCookieName, nextVisit, visitMinute } from "@/lib/first-visit";

/**
 * Keeps when this browser last opened a page of the site (D933), for Display's *First visit* condition: on every page view, the first and
 * each one the router opens after it, and when the visitor has just allowed preferences. Only while they allow preference cookies; without
 * that it writes nothing (the consent manager deletes the cookie when the choice is withdrawn). Drawn only on a site whose published pages
 * ask about a first visit (`SiteConsent`). Draws nothing.
 */
export function FirstVisitKeeper({ storeId }: { storeId: string | null }) {
  const path = usePathname();
  useEffect(() => {
    const keep = () => {
      try {
        if (!mayRemember(document.cookie, storeId)) return;
        const name = firstVisitCookieName(storeId);
        const kept = document.cookie.split("; ").find((cookie) => cookie.startsWith(`${name}=`));
        const memory = nextVisit(decodeVisit(kept?.slice(name.length + 1)), visitMinute(new Date()));
        const secure = location.protocol === "https:" ? "; Secure" : "";
        document.cookie = `${name}=${encodeVisit(memory)}; Max-Age=${FIRST_VISIT_DAYS * 86400}; Path=/; SameSite=Lax${secure}`;
      } catch {
        // A first visit is never worth an error on a page.
      }
    };
    keep();
    window.addEventListener(CONSENT_CHANGED_EVENT, keep);
    return () => window.removeEventListener(CONSENT_CHANGED_EVENT, keep);
  }, [storeId, path]);
  return null;
}
