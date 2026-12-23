import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import type { Db } from "@/db/client";
import { variantLabel, type BundleInput, type ProductInput } from "@/lib/product-input";

import { OFFERED } from "./product-conditions";
import { col, typedRow } from "./typed-rows";

type Row = Record<string, unknown>;
type Runner = Pick<Db, "execute">;

/**
 * Bundles (wave 6 unit D, D322, `docs/wave-6-catalogue.md` D.1): a bundle's components as the editor and the product page read them, the
 * writer `saveProduct()` calls for them, and the expansion `planRestock()` uses. The database holds the rules again (`bundle_problem()`), works
 * out a bundle's stock (`variant_availability`) and a computed price (`refresh_bundle_prices()`).
 */

/** A component as the editor shows it: what it is, how many are in stock and its prices per market (minor units, with VAT as kept). */
export type ComponentFacts = {
  variantId: string;
  productId: string;
  title: string;
  sku: string;
  kind: string;
  delivery: string;
  vatCategory: string;
  status: string;
  active: boolean;
  /** Its product is priced on request (D431): a part of a bundle with a price of its own only (D433). */
  priceOnRequest: boolean;
  inStock: number;
  prices: Record<string, number>;
};

/** The facts of the given variants of the store, by id (a variant of another store is not found). */
export async function componentFacts(reader: Runner, storeId: string, variantIds: readonly string[], locale: string): Promise<Map<string, ComponentFacts>> {
  const out = new Map<string, ComponentFacts>();
  if (variantIds.length === 0) return out;
  const ids = sql.join([...new Set(variantIds)].map((id) => sql`${id}::uuid`), sql`, `);
  const rows = await reader.execute<Row>(sql`
    select v.id, v.product_id, v.sku, v.options, v.delivery::text as delivery, v.active, p.kind, p.vat_category, p.status::text as status, p.price_on_request,
           coalesce(tl.title, tf.title, p.handle) as title, coalesce(va.in_stock, 0)::int as in_stock,
           coalesce((select jsonb_object_agg(pr.market_code, pr.amount_minor) from commerce.prices pr where pr.variant_id = v.id and pr.valid_to is null), '{}'::jsonb) as prices
    from commerce.product_variants v
    join commerce.products p on p.store_id = v.store_id and p.id = v.product_id
    left join commerce.product_translations tl on tl.product_id = p.id and tl.locale = ${locale}
    left join lateral (select title from commerce.product_translations where product_id = p.id order by locale limit 1) tf on true
    left join commerce.variant_availability va on va.store_id = v.store_id and va.variant_id = v.id
    where v.store_id = ${storeId}::uuid and v.id in (${ids})
  `);
  for (const row of rows) {
    const options = (row.options ?? {}) as Record<string, string>;
    const named = Object.keys(options).length > 0 ? `${row.title} (${variantLabel(options)})` : String(row.title);
    out.set(String(row.id), {
      variantId: String(row.id),
      productId: String(row.product_id),
      title: named,
      sku: String(row.sku),
      kind: String(row.kind),
      delivery: String(row.delivery),
      vatCategory: String(row.vat_category),
      status: String(row.status),
      active: Boolean(row.active),
      priceOnRequest: Boolean(row.price_on_request),
      inStock: Number(row.in_stock),
      prices: Object.fromEntries(Object.entries((row.prices ?? {}) as Record<string, number | string>).map(([code, amount]) => [code, Number(amount)])),
    });
  }
  return out;
}

/** Goods variants of the store a bundle can take, found by title or SKU (the editor's search): never a bundle's, never archived, at most 20. */
export async function searchComponents(reader: Runner, storeId: string, query: string, locale: string): Promise<ComponentFacts[]> {
  const words = query.trim().slice(0, 80);
  if (words.length < 1) return [];
  const like = `%${words.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const rows = await reader.execute<Row>(sql`
    select v.id
    from commerce.product_variants v
    join commerce.products p on p.store_id = v.store_id and p.id = v.product_id
    left join commerce.product_translations tl on tl.product_id = p.id and tl.locale = ${locale}
    where v.store_id = ${storeId}::uuid and p.kind = 'goods' and v.delivery = 'physical' and v.active and p.status <> 'archived'
      and (v.sku ilike ${like} or coalesce(tl.title, p.handle) ilike ${like})
    order by coalesce(tl.title, p.handle), v.sku
    limit 20
  `);
  const facts = await componentFacts(reader, storeId, rows.map((r) => String(r.id)), locale);
  return rows.map((r) => facts.get(String(r.id))).filter((f): f is ComponentFacts => f !== undefined);
}

/** A bundle's pricing and components as kept (D322), for the editor; null for a product that is not a bundle. */
export async function bundleForEdit(reader: Runner, storeId: string, productId: string): Promise<BundleInput | null> {
  const [product] = await reader.execute<Row>(sql`
    select bundle_pricing, bundle_percent_off, bundle_together from commerce.products where store_id = ${storeId}::uuid and id = ${productId}::uuid and kind = 'bundle'
  `);
  if (!product) return null;
  const rows = await reader.execute<Row>(sql`
    select bc.component_variant_id, bc.quantity
    from commerce.bundle_components bc
    join commerce.product_variants v on v.store_id = bc.store_id and v.id = bc.bundle_variant_id
    where bc.store_id = ${storeId}::uuid and v.product_id = ${productId}::uuid
    order by bc.position, bc.created_at
  `);
  return {
    pricing: product.bundle_pricing === "computed" ? "computed" : "fixed",
    percentOff: Number(product.bundle_percent_off ?? 0),
    components: rows.map((r) => ({ variantId: String(r.component_variant_id), quantity: Number(r.quantity) })),
    together: Boolean(product.bundle_together),
  };
}

/**
 * Why a bundle being auctioned as one lot (D1079) keeps what is in it: bidders bid on those works. Null while no lot holds it, or for the
 * same components as it has.
 */
async function auctionedBundleProblem(reader: Runner, storeId: string, productId: string, input: ProductInput): Promise<string | null> {
  const lot = await typedRow(
    z.object({ held: col.bool }),
    sql`
      select exists (select 1 from commerce.auction_lots where store_id = ${storeId}::uuid and product_id = ${productId}::uuid
                       and status in ('open', 'settling', 'unpaid')) as held
    `,
    reader,
  );
  if (!lot?.held) return null;
  const made = (parts: readonly { variantId: string; quantity: number }[] = []) => parts.map((c) => `${c.variantId}:${c.quantity}`).sort().join();
  const stored = await bundleForEdit(reader, storeId, productId);
  return made(stored?.components) === made(input.bundle?.components) ? null : "This bundle is being auctioned: what is in it can be changed when its auction is settled.";
}

/**
 * Sentences for the components a save would keep that the database would refuse (D322): not the store's, not goods sent by post, archived,
 * or of another VAT category than the bundle; and, in a bundle priced from its products' prices, a product priced on request (D433), whose
 * list price that bundle would sell it at; and, for a saved bundle (`productId`), a change of what is being auctioned (D1079). Empty when all can go in.
 */
export async function componentProblems(reader: Runner, storeId: string, input: ProductInput, locale: string, productId: string | null = null): Promise<string[]> {
  const components = input.bundle?.components ?? [];
  if (input.kind !== "bundle") return [];
  const bidOn = productId ? await auctionedBundleProblem(reader, storeId, productId, input) : null;
  const problems: string[] = bidOn ? [bidOn] : [];
  if (components.length === 0) return problems;
  const facts = await componentFacts(reader, storeId, components.map((c) => c.variantId), locale);
  for (const component of components) {
    const fact = facts.get(component.variantId);
    if (!fact) {
      problems.push("A component is no longer in the store: take it out of the bundle.");
    } else if (fact.kind !== "goods" || fact.delivery !== "physical") {
      problems.push(`${fact.title} cannot go in a bundle: only goods sent by post can.`);
    } else if (fact.status === "archived") {
      problems.push(`${fact.title} is archived: take it out of the bundle, or bring it back first.`);
    } else if (fact.vatCategory !== input.vatCategory) {
      problems.push(`${fact.title} takes another VAT category than the bundle: a bundle and its components take one.`);
    } else if (fact.priceOnRequest && input.bundle?.pricing === "computed") {
      problems.push(
        `${fact.title} is priced on request, so the bundle cannot take its price from it: give the bundle a price of its own, or untick Price on request on ${fact.title} to show its price.`,
      );
    }
  }
  return problems;
}

/**
 * The bundles priced from their products' prices that hold a variant of the product (D433), by their titles in the store's main language (the
 * handle where there is none), in order: a product in one of them cannot be priced on request.
 */
export async function computedBundlesHolding(reader: Runner, storeId: string, productId: string, locale: string): Promise<string[]> {
  const rows = await reader.execute<Row>(sql`
    select distinct coalesce(tl.title, tf.title, bp.handle) as title
    from commerce.product_variants cv
    join commerce.bundle_components bc on bc.store_id = cv.store_id and bc.component_variant_id = cv.id
    join commerce.product_variants bv on bv.store_id = bc.store_id and bv.id = bc.bundle_variant_id
    join commerce.products bp on bp.store_id = bv.store_id and bp.id = bv.product_id
    left join commerce.product_translations tl on tl.product_id = bp.id and tl.locale = ${locale}
    left join lateral (select title from commerce.product_translations where product_id = bp.id order by locale limit 1) tf on true
    where cv.store_id = ${storeId}::uuid and cv.product_id = ${productId}::uuid and bp.bundle_pricing = 'computed'
    order by 1
  `);
  return rows.map((row) => String(row.title));
}

/** Names as a list in a sentence: "A", "A" and "B", "A", "B" and "C". */
const listed = (names: readonly string[]): string =>
  names.length <= 1 ? names.map((n) => `"${n}"`).join("") : `${names.slice(0, -1).map((n) => `"${n}"`).join(", ")} and "${names[names.length - 1]}"`;

/** Why a product in bundles priced from their products' prices cannot be priced on request (D433), naming them and saying what to do. */
export function onRequestInBundlesProblem(bundles: readonly string[]): string {
  const one = bundles.length === 1;
  return `This product is in the ${one ? "bundle" : "bundles"} ${listed(bundles)}, priced from ${one ? "its" : "their"} products' prices, so it cannot be priced on request: give ${one ? "that bundle a price of its own" : "those bundles a price of their own"} first, or leave Price on request unticked.`;
}

/** Writes a bundle's components for its one variant (D322): the list as given, in its order; the database checks them and sets a computed price at commit. */
export async function saveBundleComponents(tx: Runner, storeId: string, productId: string, input: ProductInput): Promise<void> {
  const [variant] = await tx.execute<Row>(sql`
    select id from commerce.product_variants where store_id = ${storeId}::uuid and product_id = ${productId}::uuid and active
    order by created_at limit 1
  `);
  await tx.execute(sql`
    delete from commerce.bundle_components bc
    using commerce.product_variants v
    where bc.store_id = ${storeId}::uuid and v.store_id = bc.store_id and v.id = bc.bundle_variant_id and v.product_id = ${productId}::uuid
  `);
  if (input.kind !== "bundle" || !input.bundle || !variant) return;
  const rows = input.bundle.components.map((c, position) => ({ variant_id: c.variantId, quantity: c.quantity, position }));
  if (rows.length === 0) return;
  await tx.execute(sql`
    insert into commerce.bundle_components (store_id, bundle_variant_id, component_variant_id, quantity, position)
    select ${storeId}::uuid, ${String(variant.id)}::uuid, r.variant_id, r.quantity, r.position
    from jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) as r(variant_id uuid, quantity integer, position integer)
  `);
}

/**
 * A bundle's components as a line that sells it reads them (D322), one JSON column beside `commerce.product_variants v` and
 * `commerce.products p`: null for any other product. `bundleComponentsOf()` reads the row back.
 */
export const bundlePartsColumn = (locale: string) => sql`
  case when p.kind = 'bundle' then (
    select coalesce(jsonb_agg(jsonb_build_object('variant_id', bc.component_variant_id, 'quantity', bc.quantity, 'sku', cv.sku, 'options', cv.options,
             'title', coalesce((select t.title from commerce.product_translations t where t.product_id = cv.product_id and t.locale = ${locale}),
                               (select t.title from commerce.product_translations t where t.product_id = cv.product_id order by t.locale limit 1), cp2.handle))
             order by bc.position, cv.sku), '[]'::jsonb)
    from commerce.bundle_components bc
    join commerce.product_variants cv on cv.store_id = bc.store_id and cv.id = bc.component_variant_id
    join commerce.products cp2 on cp2.store_id = cv.store_id and cp2.id = cv.product_id
    where bc.store_id = v.store_id and bc.bundle_variant_id = v.id
  ) end as bundle_components`;

/** A bundle line's components as its row carries them (D322), each with its title as shoppers read it; null for any other line. */
export function bundleComponentsOf(line: Row): SoldComponent[] | null {
  const raw = line.bundle_components;
  if (!Array.isArray(raw) || raw.length === 0) return null;
  return raw.map((c: Record<string, unknown>) => {
    const options = (c.options ?? {}) as Record<string, string>;
    const title = String(c.title ?? c.sku);
    return {
      variantId: String(c.variant_id),
      sku: String(c.sku),
      title: Object.keys(options).length > 0 ? `${title} (${variantLabel(options)})` : title,
      quantity: Number(c.quantity),
    };
  });
}

/** What one bundle of a line was made of when it was sold (D322): its frozen components. */
export type SoldComponent = { variantId: string; sku: string; title: string; quantity: number };

/** The frozen components of an order's bundle lines, by the line's variant (a bundle is one line of an order). */
export async function soldComponentsByVariant(reader: Runner, storeId: string, orderId: string): Promise<Map<string, SoldComponent[]>> {
  const rows = await reader.execute<Row>(sql`
    select ol.variant_id as bundle_variant_id, ol.id as line_id, c.variant_id, c.sku, c.title, c.quantity
    from commerce.order_line_components c
    join commerce.order_lines ol on ol.store_id = c.store_id and ol.id = c.order_line_id
    where c.store_id = ${storeId}::uuid and ol.order_id = ${orderId}::uuid
    order by ol.variant_id, ol.id, c.position, c.sku
  `);
  const out = new Map<string, SoldComponent[]>();
  // One line per bundle; were there two of one variant, the first one's components stand for both.
  const lineOf = new Map<string, string>();
  for (const row of rows) {
    const key = String(row.bundle_variant_id);
    if ((lineOf.get(key) ?? String(row.line_id)) !== String(row.line_id)) continue;
    lineOf.set(key, String(row.line_id));
    const list = out.get(key) ?? [];
    list.push({ variantId: String(row.variant_id), sku: String(row.sku), title: String(row.title), quantity: Number(row.quantity) });
    out.set(key, list);
  }
  return out;
}

/**
 * Restock items with every bundle replaced by its components (D322): a bundle's units going back are its frozen components times them, at the
 * same chosen location. Items of plain variants are kept as they are.
 */
export async function expandBundleItems<T extends { variantId: string; sku: string; quantity: number; chosen?: string | null }>(
  reader: Runner,
  storeId: string,
  orderId: string,
  items: readonly T[],
): Promise<(T & { bundleSku?: string })[]> {
  if (items.length === 0) return [];
  const sold = await soldComponentsByVariant(reader, storeId, orderId);
  if (sold.size === 0) return [...items];
  return items.flatMap((item) => {
    const components = sold.get(item.variantId);
    if (!components) return [item];
    // Each component remembers the bundle it went back for, so the bundle's line counts the units and the components' own lines do not.
    return components.map((c) => ({ ...item, variantId: c.variantId, sku: c.sku, quantity: c.quantity * item.quantity, bundleSku: item.sku }));
  });
}

/**
 * What a bundle holds as its page shows it (D322): each component's title in the page's language (with its options), how many, and its own
 * product's address where that is offered to shoppers. Read inside the catalogue's cached `getProduct()`, so nothing here is per visitor.
 */
export async function bundleItemsOf(reader: Runner, storeId: string, productId: string, locale: string): Promise<{ title: string; quantity: number; handle: string | null }[]> {
  const rows = await reader.execute<Row>(sql`
    select bc.quantity, cv.options, p.handle, (p.status = 'active' and ${OFFERED}) as linked,
      coalesce((select t.title from commerce.product_translations t where t.product_id = p.id and t.locale = ${locale}),
               (select t.title from commerce.product_translations t where t.product_id = p.id order by t.locale limit 1), p.handle) as title
    from commerce.bundle_components bc
    join commerce.product_variants bv on bv.store_id = bc.store_id and bv.id = bc.bundle_variant_id and bv.product_id = ${productId}::uuid
    join commerce.product_variants cv on cv.store_id = bc.store_id and cv.id = bc.component_variant_id
    join commerce.products p on p.store_id = cv.store_id and p.id = cv.product_id
    where bc.store_id = ${storeId}::uuid
    order by bc.position, cv.sku
  `);
  return rows.map((row) => {
    const options = Object.values((row.options ?? {}) as Record<string, string>);
    const title = String(row.title);
    return { title: options.length > 0 ? `${title} (${options.join(" / ")})` : title, quantity: Number(row.quantity), handle: row.linked ? String(row.handle) : null };
  });
}
