import "server-only";

import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { z } from "zod";

import type { LockKey } from "@/lib/content-lock";

import type { GridPlace } from "./content-grid";
import { getCustomer } from "./customers";
import { houseStoreIdCached } from "./house-customers";
import { perRequest } from "./request-memo";
import { col, typedRow } from "./typed-rows";

/**
 * Locked content (D974, `docs/locked-content.md`): who holds a lock's key. The email key is a confirmed address: on a store's page a signed-in customer of the store whose email is proven (`email_verified_at`); on Kaizena
 * Flow's own pages a customer of Kaizena Flow's own store (D467) proven so and signed in on its site, or a person signed in to the admin.
 * Opening a lock is `content-unlock.ts`, loaded by its route alone: this module is read by every locked page.
 */

/**
 * Whether the visitor of this request holds one of a lock's keys. Read inside the locked rows' `<Suspense>` hole only (`LockedRows`): it
 * asks for the request's cookies, so the page around stays prerendered.
 */
export async function holdsKey(place: Pick<GridPlace, "owner">, keys: readonly LockKey[]): Promise<boolean> {
  await connection();
  if (!keys.includes("email")) return false;
  if (place.owner) return provenCustomer(place.owner);
  // Kaizena Flow's own pages: a person of the admin has given and proven their email already (its sign-in loaded only here).
  const { getAccount } = await import("./auth");
  if (await getAccount()) return true;
  const house = await houseStoreIdCached();
  return house ? provenCustomer(house) : false;
}

/** Whether the request's customer of a store (its session cookie) has a proven email, read once per request. */
async function provenCustomer(storeId: string): Promise<boolean> {
  const customer = await getCustomer(storeId);
  if (!customer) return false;
  return perRequest(`lock:proven:${storeId}:${customer.id}`, async () => {
    const row = await typedRow(
      z.object({ proven: col.bool }),
      sql`select email_verified_at is not null as proven from commerce.customers where store_id = ${storeId}::uuid and id = ${customer.id}::uuid`,
    );
    return row?.proven ?? false;
  });
}
