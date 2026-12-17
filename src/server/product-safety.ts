import "server-only";

import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";

import { RESPONSIBLE_AREAS, type ProductSafety } from "@/lib/product-safety";

import { col, typedRows } from "./typed-rows";

const MEMBERSHIP = z.object({ code: col.text, eu: col.bool, eea: col.bool });
const RULE = z.object({ destination: col.text, responsible_person: z.enum(RESPONSIBLE_AREAS) });

/**
 * The EU and EEA classifications and each destination's configured rule (D452, `docs/product-safety-eea.md`), read from
 * `commerce.country_memberships` and `commerce.product_safety_rules`: what the product check (`productProblems()`) and *Who makes your
 * products?* hold a manufacturer to. The database's publish check reads the same rows.
 */
export async function productSafety(): Promise<ProductSafety> {
  const [members, rules] = await Promise.all([
    typedRows(MEMBERSHIP, sql`select code, eu, eea from commerce.country_memberships`),
    typedRows(RULE, sql`select destination, responsible_person from commerce.product_safety_rules`),
  ]);
  return {
    eu: new Set(members.filter((m) => m.eu).map((m) => m.code)),
    eea: new Set(members.filter((m) => m.eea).map((m) => m.code)),
    rules: new Map(rules.map((r) => [r.destination, r.responsible_person])),
  };
}

/** What each of the store's makers' countries is asked for, by the publish check's own function (asked once for each country). */
const need = (storeId: string): SQL => sql`need as materialized (
  select c.country, commerce.responsible_person_areas(${storeId}::uuid, c.country) as areas
  from (select distinct eo.country from commerce.economic_operators eo where eo.store_id = ${storeId}::uuid) c)`;

/** Goods on sale (`p`) whose maker needs a responsible person the product does not name. */
const lacking = (storeId: string): SQL => sql`
  from commerce.products p
  join commerce.economic_operators mo on mo.store_id = p.store_id and mo.id = p.manufacturer_id
  join need on need.country = mo.country
  left join commerce.economic_operators rp on rp.store_id = p.store_id and rp.id = p.responsible_person_id
  where p.store_id = ${storeId}::uuid and p.status = 'active'
    and exists (select 1 from commerce.product_variants v where v.store_id = p.store_id and v.product_id = p.id and v.active and v.delivery = 'physical')
    and exists (select 1 from unnest(need.areas) a(area) where not commerce.is_established_in(a.area, rp.country))`;

/**
 * How many products on sale lack the responsible person the countries the store offers ask for (D943), as a value inside another
 * statement (the store checkup's). The publish check runs when a product is saved, so a country offered later (Several countries turned
 * on, a market activated, a rule changed) is found here.
 */
export const missingResponsibleCount = (storeId: string): SQL => sql`(with ${need(storeId)} select count(*)::int ${lacking(storeId)})`;

const LACKING_ROW = z.object({ id: col.uuid, title: col.text, total: col.int });

/** Those products for a page that names them (Settings, Countries): how many in all, and the first few by name, in `locale` where they have it. */
export async function productsMissingResponsible(storeId: string, locale: string, limit = 5): Promise<{ total: number; first: { id: string; title: string }[] }> {
  const rows = await typedRows(LACKING_ROW, sql`
    with ${need(storeId)}
    select p.id, count(*) over ()::int as total,
      coalesce((select t.title from commerce.product_translations t where t.product_id = p.id order by (t.locale = ${locale}) desc, t.locale limit 1), p.handle) as title
    ${lacking(storeId)}
    order by title, p.id
    limit ${limit}
  `);
  return { total: rows[0]?.total ?? 0, first: rows.map((r) => ({ id: r.id, title: r.title })) };
}
