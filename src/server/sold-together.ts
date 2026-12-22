import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import type { Market } from "@/lib/markets";
import { showroomText } from "@/lib/showroom-text";

import { uuidList } from "./sql-arrays";
import { col, typedRows } from "./typed-rows";

/**
 * What a product sold only together with others says where a button to buy it would stand (D1078), by product: the bundle that sells it
 * (`commerce.sold_together()`), by its handle, and the sentence, in the market's language. Asked only for a product `commerce.buying_dates()` holds
 * with no date to say, and loaded with import() then, so nearly every store loads neither this nor a showroom's words (the route-load budget).
 */
export async function togetherSaid(
  storeId: string,
  market: Pick<Market, "lang" | "locale">,
  productIds: readonly string[],
): Promise<Map<string, { title: string; handle: string; text: string }>> {
  if (productIds.length === 0) return new Map();
  const rows = await typedRows(
    z.object({ product_id: col.uuid, handle: col.text, title: col.text }),
    sql`
      select t.product_id, b.handle,
             coalesce((select tr.title from commerce.product_translations tr where tr.product_id = b.id and tr.locale = ${market.locale}),
                      (select tr.title from commerce.product_translations tr where tr.product_id = b.id order by tr.locale limit 1), b.handle) as title
        from commerce.sold_together(${storeId}::uuid, ${uuidList(productIds)}) t
        join commerce.products b on b.store_id = ${storeId}::uuid and b.id = t.bundle_id
    `,
    db(),
  );
  const words = showroomText(market.lang);
  return new Map(rows.map((row) => [row.product_id, { title: row.title, handle: row.handle, text: words.onlyInSet.replace("{title}", () => row.title) }]));
}
