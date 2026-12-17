import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { forgetWhere, remembered } from "./short-memory";
import { col, typedRow } from "./typed-rows";

/**
 * Which store a store's own domain belongs to (P8, bloat review step 2.35), looked up when a request arrives rather than compiled into the
 * deployment: one indexed read (`store_domains_active_hostname_idx`) per host and instance a minute, so another instance follows a change
 * within 60 seconds and a removed domain can answer for up to a minute. It reads the host name only, nothing of the visitor (P6). A leaf the
 * proxy imports: the database client, typed rows and the short memory, nothing else of `src/server`.
 */

export type OwnHost = {
  slug: string;
  storeId: string;
  /** Whether this host is the store's primary domain. */
  primary: boolean;
  /** The store's active primary domain (this host when it is the primary), or null when it has none. */
  primaryHost: string | null;
  /** The language this host is the store's address for (D313), else null. */
  language: string | null;
  /** The country this host is the store's address for (D338), as a market code in lower case, else null. */
  market: string | null;
};

export const OWN_HOST_MS = 60_000;

const KEY = "own-host:";

/** A host as the lookup keys it: lower case, without a port or a trailing dot. */
function nameOf(host: string): string {
  return host.toLowerCase().trim().split(":")[0].replace(/\.$/, "");
}

/** The store whose active domain the host is, or null; remembered for a minute per instance, a null answer too. A failed read throws and is not remembered. */
export async function storeOfOwnHost(host: string): Promise<OwnHost | null> {
  const name = nameOf(host);
  if (!name) return null;
  return remembered(
    KEY + name,
    async () => {
      const row = await typedRow(
        z.object({
          slug: col.text,
          store_id: col.uuid,
          is_primary: col.bool,
          language: col.textOrNull,
          market: col.textOrNull,
          primary_host: col.textOrNull,
        }),
        sql`select s.slug, s.id as store_id, d.is_primary, d.language, lower(d.market) as market,
                   (select p.hostname from commerce.store_domains p where p.store_id = d.store_id and p.is_primary and p.status = 'active' limit 1) as primary_host
              from commerce.store_domains d join commerce.stores s on s.id = d.store_id
             where d.hostname = ${name} and d.status = 'active'
             limit 1`,
      );
      return row
        ? { slug: row.slug, storeId: row.store_id, primary: row.is_primary, primaryHost: row.primary_host, language: row.language, market: row.market }
        : null;
    },
    OWN_HOST_MS,
  );
}

/**
 * Forgets every host this instance remembers: a writer of a store's domains calls it, so this instance follows at once (a new primary
 * changes what each of the store's hosts answers, so not one host alone).
 */
export function forgetOwnHosts(): void {
  forgetWhere((key) => key.startsWith(KEY));
}
