import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { audit, type Account } from "./auth";
import { refreshTag } from "./refresh";
import { storeTag } from "./stores";
import { col, typedRow } from "./typed-rows";

/**
 * Marks a store as a demo store, or as real again (D1045): only a platform admin, on Platform → Stores. A demo store's figures stay on its
 * own dashboard but leave the platform's figures and the owner's total across stores; templates, store templates, sandboxes and Kaizena
 * Flow's own store are left out already and cannot be marked. Its own module, so the store pages that read store features never load it.
 */
export async function setStoreDemo(account: Account, storeId: string, on: boolean): Promise<boolean> {
  const row = await typedRow(
    z.object({ slug: col.text }),
    sql`update commerce.stores set demo = ${on} where id = ${storeId}::uuid and not (is_template or starter or sandbox or house) returning slug`,
  );
  if (!row) return false;
  await audit(account.id, storeId, "platform.store_demo_set", { on });
  refreshTag(storeTag(row.slug));
  return true;
}
