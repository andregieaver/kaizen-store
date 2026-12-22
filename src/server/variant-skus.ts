import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import type { ProductInput } from "@/lib/product-input";
import { madeSkuBase, withSkus } from "@/lib/variant-skus";

import { col, typedRows } from "./typed-rows";

export { variantFieldsKey } from "@/lib/variant-skus";

const SKU_ROW = z.object({ id: col.uuid, sku: col.text, options: z.record(z.string(), z.string()), own: col.bool });

/** The product's variants with the SKUs left empty filled (`withSkus()`), free in the store. */
export async function filledSkus(storeId: string, productId: string | null, input: ProductInput): Promise<ProductInput["variants"]> {
  const rows = await typedRows(
    SKU_ROW,
    sql`
    select v.id, v.sku, v.options, v.product_id is not distinct from ${productId}::uuid as own
    from commerce.product_variants v
    where v.store_id = ${storeId}::uuid
      and (v.product_id = ${productId}::uuid or starts_with(lower(v.sku), ${madeSkuBase(input.handle)}))
    order by v.active desc, v.created_at
  `,
  );
  return withSkus(input, rows.filter((row) => row.own), rows.map((row) => row.sku));
}
