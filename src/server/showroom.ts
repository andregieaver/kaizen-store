import "server-only";

import { sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";

import { readDb } from "@/db/client";
import { extensionLife, storeExtensionOn } from "@/lib/extensions";
import { madeOf, type Made } from "@/lib/showroom/made";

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
  /** Each product's own size in millimetres, by product id, where every variant on sale has the same width and height (D1050). */
  sizes: Record<string, { widthMm: number; heightMm: number }>;
  /** Whether a product comes framed, by product id, where every variant on sale says the same. */
  framed: Record<string, boolean>;
  /** What a product says of how its work is made, by product id (D1080): the frame that suits it goes by that. */
  made: Record<string, Made>;
  /** The bundles its works are sold in (D1078), oldest first. */
  sets: ShowroomSetFacts[];
};

/** A bundle that sells works of the room together: the works of the room in it, how many goods it holds in all, and whether they are sold only so. */
export type ShowroomSetFacts = { id: string; works: string[]; units: number; only: boolean; tagId: string };

const CLOSED: ShowroomFacts = { open: false, shapes: {}, tagIds: {}, sizes: {}, framed: {}, made: {}, sets: [] };
/** The most bundles a room asks about: with its works, no more than one ask of `/api/shop/tiles` may name (`TILE_FACTS_MAX`). */
const SETS_MAX = 24;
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
 * - `tagIds`, for `productIds` (the products hung): the one variant's SKU, else its id, as the product's own page and the store's feeds
 *   name it (D303 I1), so a work stepped up to in the room and one added from its label are the same item to an ad platform as on its
 *   page. A product with several variants is left out: which one is meant is chosen on its page. Only a store with a tag uses them.
 * - `sizes` and `framed` (D1050), from the same read of the products' variants on sale: the size the room hangs a work at and names on
 *   its label, and whether it comes framed. A product whose variants differ (a print in three sizes) states neither: the room hangs it by
 *   its picture's shape, and its own page says which size is which.
 * - `made` (D1080): what a work is made of, how old it is and what it comes framed in, as far as its standard category (D327), its title and the beginning of its description say, in the store's
 *   first language: the same for every shopper, whatever language they read in.
 * - `sets` (D1078): the active bundles (D322) with at least two of the works in them, or whose goods are sold only together, which a work's
 *   label offers beside the work or in its place. Whether one can be bought now is asked with the works' stock, never kept.
 *
 * The shapes, the ids and the sizes are kept with the catalogue, for the hour its cards are kept: saving a product refreshes them.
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
  const [media, variants, told, sets] = await Promise.all([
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
          z.object({
            product_id: col.uuid,
            variants: col.int,
            sku: col.text,
            variant_id: col.text,
            width_mm: col.int.nullable(),
            height_mm: col.int.nullable(),
            framed: col.bool.nullable(),
          }),
          // One row a product: its variants on sale counted, the first's SKU and id (the one variant's, where there is one), the size
          // they all share and whether they all come framed, or all without a frame.
          sql`
            select v.product_id, count(*)::int as variants, min(v.sku) as sku, min(v.id::text) as variant_id,
                   case when count(v.width_mm) = count(*) and min(v.width_mm) = max(v.width_mm) and min(v.height_mm) = max(v.height_mm)
                        then min(v.width_mm) end as width_mm,
                   case when count(v.width_mm) = count(*) and min(v.width_mm) = max(v.width_mm) and min(v.height_mm) = max(v.height_mm)
                        then min(v.height_mm) end as height_mm,
                   case when count(*) filter (where v.framed) = count(*) then true
                        when count(*) filter (where not v.framed) = count(*) then false end as framed
              from commerce.product_variants v
             where v.store_id = ${storeId}::uuid and v.product_id = any(${uuidList(ids)}) and v.active
             group by v.product_id
          `,
          readDb(),
        ),
    ids.length === 0
      ? []
      : typedRows(
          z.object({ id: col.uuid, category: col.textOrNull, attributes: z.record(z.string(), z.array(z.number())).catch({}), title: col.text, words: col.text }),
          sql`
            select p.id, p.standard_category as category, p.standard_attributes as attributes, t.title, left(t.description, 600) as words
              from commerce.products p
              join lateral (
                select t.title, t.description from commerce.product_translations t
                 where t.store_id = p.store_id and t.product_id = p.id
                 order by t.locale = (select s.locales[1] from commerce.stores s where s.id = p.store_id) desc, t.locale
                 limit 1
              ) t on true
             where p.store_id = ${storeId}::uuid and p.id = any(${uuidList(ids)})
             order by p.id
          `,
          readDb(),
        ),
    ids.length === 0
      ? []
      : typedRows(
          z.object({ id: col.uuid, only: col.bool, tag_id: col.text, units: col.int, works: z.array(z.string()) }),
          sql`
            select b.id, b.bundle_together as only, coalesce(nullif(min(bv.sku), ''), min(bv.id::text)) as tag_id, sum(bc.quantity)::int as units,
                   array_agg(distinct cv.product_id::text) filter (where cv.product_id = any(${uuidList(ids)})) as works
              from commerce.products b
              join commerce.product_variants bv on bv.store_id = b.store_id and bv.product_id = b.id and bv.active
              join commerce.bundle_components bc on bc.store_id = bv.store_id and bc.bundle_variant_id = bv.id
              join commerce.product_variants cv on cv.store_id = bc.store_id and cv.id = bc.component_variant_id
             where b.store_id = ${storeId}::uuid and b.kind = 'bundle' and b.status = 'active'
             group by b.id, b.bundle_together, b.created_at
            having count(distinct cv.product_id) filter (where cv.product_id = any(${uuidList(ids)})) >= case when b.bundle_together then 1 else 2 end
             order by b.created_at, b.id
             limit ${SETS_MAX}
          `,
          readDb(),
        ),
  ]);
  const made = madeOf(told.map((row) => ({ ...row, words: row.words.replace(/<[^>]*>?/g, " ") })));
  return {
    open: true,
    shapes: Object.fromEntries(media.map((row) => [row.url, row.width / row.height])),
    tagIds: Object.fromEntries(variants.filter((row) => row.variants === 1).map((row) => [row.product_id, row.sku || row.variant_id])),
    sizes: Object.fromEntries(
      variants.flatMap((row) => (row.width_mm !== null && row.height_mm !== null ? [[row.product_id, { widthMm: row.width_mm, heightMm: row.height_mm }]] : [])),
    ),
    framed: Object.fromEntries(variants.flatMap((row) => (row.framed === null ? [] : [[row.product_id, row.framed]]))),
    made: Object.fromEntries(told.flatMap((row, i) => (made[i] ? [[row.id, made[i]]] : []))),
    sets: sets.map((row) => ({ id: row.id, works: row.works, units: row.units, only: row.only, tagId: row.tag_id })),
  };
}
