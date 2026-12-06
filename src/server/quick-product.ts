import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { MANUFACTURER_NEEDED, productProblems } from "@/lib/product-input";
import { productInput } from "@/lib/product-input-schema";
import { freeName, quickProductInput, type QuickProduct } from "@/lib/quick-product";
import { slugify } from "@/lib/slug";

import type { Membership } from "./auth";
import { productSafety } from "./product-safety";
import { emptyProduct, getEditorContext, getProductForEdit, saveProduct } from "./products";
import type { Store } from "./stores";
import { col, typedRow, typedRows } from "./typed-rows";

const NAME_ROW = z.object({ name: col.text });
const ADDED_ROW = z.object({ status: z.enum(["draft", "active", "archived"]), handle: col.text, title: col.text });

export type QuickProductResult =
  /** Saved: on sale, or a draft with what it still needs before it can be (`waiting`, the editor's own sentences). */
  | { ok: true; productId: string; published: boolean; waiting: string[] }
  | { ok: false; problems: string[] };

/**
 * Adds a product from the quick form's four fields (D941). It is the editor's blank product with those in it, saved by the editor's own
 * save (`saveProduct()`): every rule holds. It goes on sale when it can; when something a published product needs is missing (a picture,
 * a price, the store's business details for the maker's name) it is saved as a draft instead, and the answer says what is left, so nothing
 * typed is lost. The maker listed is the store's own company or business (`newProductMaker()`, D942), never a demo company that came
 * with the store; the full editor changes it.
 */
export async function addQuickProduct({ store, account }: Membership, quick: QuickProduct): Promise<QuickProductResult> {
  const context = await getEditorContext(store);
  const base = slugify(quick.title, 60) || "product";
  // The web addresses and SKUs that start as this one would: the name is free in both, so the product's two names read alike.
  const like = `${base.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const taken = await typedRows(NAME_ROW, sql`
    select p.handle as name from commerce.products p where p.store_id = ${store.id}::uuid and p.handle like ${like}
    union all
    select lower(v.sku) as name from commerce.product_variants v where v.store_id = ${store.id}::uuid and lower(v.sku) like ${like}
  `);
  const at = {
    primaryLocale: context.primaryLocale,
    name: freeName(quick.title, taken.map((row) => row.name)),
    // The one rule for a new product's maker (D942), as the editor's blank product has it.
    manufacturer: context.newMaker,
  };
  const blank = emptyProduct(context);
  // Through the editor's own check of the shape (`productInput`), as its action does before it saves: a price typed as a word is refused here.
  const shaped = productInput.safeParse(quickProductInput(blank, quick, { ...at, status: "active" }));
  if (!shaped.success) return { ok: false, problems: [...new Set(shaped.error.issues.map((issue) => issue.message))] };
  const live = await saveProduct(store, context, null, shaped.data, undefined, undefined, account);
  if (live.ok) return { ok: true, productId: live.productId, published: true, waiting: [] };
  const draft = await saveProduct(store, context, null, { ...shaped.data, status: "draft" }, undefined, undefined, account);
  if (!draft.ok) return { ok: false, problems: draft.problems };
  return { ok: true, productId: draft.productId, published: false, waiting: live.problems };
}

export type AddedProduct = {
  id: string;
  title: string;
  handle: string;
  /** On sale; else a draft. */
  live: boolean;
  /** What a draft still needs before it can go on sale, in the editor's own sentences. */
  waiting: string[];
  /** The one thing missing is the store's own business details, which the product's maker is read from. */
  needsDetails: boolean;
};

/**
 * The product the quick form just saved (D941), for the note that says what happened to it: on sale, or a draft and what it waits for.
 * Read from what is stored, never from the address, so the note is true of the product as it is now. Null for a product that is not the
 * store's or is archived.
 */
export async function addedProduct(store: Store, productId: string): Promise<AddedProduct | null> {
  if (!z.uuid().safeParse(productId).success) return null;
  const row = await typedRow(ADDED_ROW, sql`
    select p.status, p.handle, coalesce(tl.title, tf.title, p.handle) as title
    from commerce.products p
    left join commerce.product_translations tl on tl.product_id = p.id and tl.locale = ${store.localization.locales[0] ?? "en"}
    left join lateral (select title from commerce.product_translations where product_id = p.id order by locale limit 1) tf on true
    where p.store_id = ${store.id}::uuid and p.id = ${productId}::uuid
  `);
  if (!row || row.status === "archived") return null;
  const added = { id: productId, title: row.title, handle: row.handle };
  if (row.status === "active") return { ...added, live: true, waiting: [], needsDetails: false };
  const context = await getEditorContext(store);
  const product = await getProductForEdit(store, context, productId);
  if (!product) return null;
  const waiting = productProblems(
    { ...product, status: "active" },
    {
      markets: context.markets,
      mainCurrency: context.mainCurrency,
      primaryLocale: context.primaryLocale,
      operatorCountries: Object.fromEntries(context.operators.map((operator) => [operator.id, operator.country])),
      safety: await productSafety(),
    },
  );
  const needsDetails = waiting.includes(MANUFACTURER_NEEDED) && context.newMaker === null;
  return { ...added, live: false, waiting: needsDetails ? waiting.filter((problem) => problem !== MANUFACTURER_NEEDED) : waiting, needsDetails };
}
