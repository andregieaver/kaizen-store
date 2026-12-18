import "server-only";

import { sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";

import { readDb } from "@/db/client";
import { extensionLife, storeExtensionOn } from "@/lib/extensions";

import { catalogTag } from "./catalog";
import { owned } from "./owned";
import { textList, uuidList } from "./sql-arrays";
import { getOpenStore, storeSlugOf, storeTag } from "./stores";
import { col, typedRows } from "./typed-rows";

/** What a showroom is told beside its works' cards (`showroomFacts()`). */
export type ShowroomFacts = {
  /** The room opens: on a store's page, its account has the Showroom extension. */
  open: boolean;
  /** Each picture's width over its height, by its address, where the store's media library knows it. */
  shapes: Record<string, number>;
  /** What the store's tags call each product that has one variant, by product id. */
  tagIds: Record<string, string>;
};

const CLOSED: ShowroomFacts = { open: false, shapes: {}, tagIds: {} };
/** The `hours` cache profile's revalidate, in seconds. */
const HOUR_SECONDS = 3600;

/**
 * What a showroom needs beside its works' cards (D1047), in one cached read, so a showroom is one server function of the platform's and
 * not three. It is asked where a showroom is drawn, in a page that is prerendered, so it never reads the clock at each request.
 *
 * - `open`, asked with `gated` on a store's own page: its account has the Showroom extension (`docs/extensions.md`). Kept with the store,
 *   whose tag every write of an account's extensions refreshes (`refreshExtensionFacts()`), and no longer than the extension can last by
 *   date (its trial, its end or its grace period: D1024). While it is off the page shows the works as an ordinary product grid, and
 *   nothing more is read here.
 * - `shapes`: the room hangs a work by its picture's shape, and a product's card says only how wide its picture is. A picture that is
 *   not in the library (one given by address, a demo's) is left out, and the room measures it in the browser as it loads.
 * - `tagIds`, for `productIds` (a store with a tag names them, any other none): the one variant's SKU, else its id, as the product's own
 *   page and the store's feeds name it (D303 I1), so a work stepped up to in the room and one added from its label are the same item to
 *   an ad platform as on its page. A product with several variants is left out: which one is meant is chosen on its page.
 *
 * The shapes and the ids are kept with the catalogue, for the hour its cards are kept.
 */
export async function showroomFacts(storeId: string, gated: boolean, urls: readonly string[], productIds: readonly string[]): Promise<ShowroomFacts> {
  "use cache";
  cacheTag(catalogTag(storeId));
  let until: { revalidate: number; expire: number } | null = null;
  if (gated) {
    const slug = await storeSlugOf(storeId);
    const store = slug ? await getOpenStore(slug) : null;
    if (slug) cacheTag(storeTag(slug));
    if (!store || !storeExtensionOn(store, "showroom")) {
      // By date an extension only stops: it starts by a write, which refreshes the store's tag.
      cacheLife("tagged");
      return CLOSED;
    }
    until = extensionLife(store.extensionFacts, "showroom");
  }
  // An hour, as the catalogue's cards are kept; less when the extension stops by date before that.
  if (until && until.revalidate < HOUR_SECONDS) cacheLife(until);
  else cacheLife("hours");
  const asked = [...new Set(urls)].filter(Boolean);
  const ids = [...new Set(productIds)];
  const [media, variants] = await Promise.all([
    asked.length === 0
      ? []
      : typedRows(
          z.object({ url: col.text, width: col.int, height: col.int }),
          sql`
            select url, width, height from commerce.media
             where ${owned(storeId)} and url = any(${textList(asked)}) and width > 0 and height > 0
          `,
          readDb(),
        ),
    ids.length === 0
      ? []
      : typedRows(
          z.object({ product_id: col.uuid, variant_id: col.uuid, sku: col.text, variants: col.int }),
          sql`
            select v.product_id, v.id as variant_id, v.sku, (count(*) over (partition by v.product_id))::int as variants
              from commerce.product_variants v
             where v.store_id = ${storeId}::uuid and v.product_id = any(${uuidList(ids)}) and v.active
          `,
          readDb(),
        ),
  ]);
  return {
    open: true,
    shapes: Object.fromEntries(media.map((row) => [row.url, row.width / row.height])),
    tagIds: Object.fromEntries(variants.filter((row) => row.variants === 1).map((row) => [row.product_id, row.sku || row.variant_id])),
  };
}
