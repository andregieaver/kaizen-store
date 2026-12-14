"use client";

import { useEffect } from "react";

/**
 * Free pages a month (D990): drawn under a page the reader opens free and that counts, it asks `/api/unlock` to keep the page in the site's
 * free pages cookie and count it, which the server does only while the reader allows preference cookies. A page already kept is not counted
 * twice, so drawing it again (the router, React's checks) changes nothing. Draws nothing.
 */
export function FreeReadKeeper({ store, page }: { store: string | null; page: string }) {
  useEffect(() => {
    void fetch("/api/unlock", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ free: true, store, page }),
      keepalive: true,
    }).catch(() => {
      // A free page not kept is read again next time; never an error on the page.
    });
  }, [store, page]);
  return null;
}
