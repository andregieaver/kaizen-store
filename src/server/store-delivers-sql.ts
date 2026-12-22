import { sql } from "drizzle-orm";

/**
 * Digital goods with no file to download (D1075), on `commerce.product_variants v` and `commerce.products p`: the store delivers them itself.
 * Read by the product's page, the cart and `placeOrder()`, so the words agreed to are the ones the order keeps. No `server-only`: it is only a
 * fragment of SQL.
 */
export const STORE_DELIVERS = sql`(v.delivery = 'digital' and p.kind = 'goods' and not exists (
  select 1 from commerce.product_files f
  where f.store_id = p.store_id and f.product_id = p.id and (f.variant_id is null or f.variant_id = v.id) and f.removed_at is null
))`;
