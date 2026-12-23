import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { LOW_STOCK_THRESHOLD } from "@/lib/pricing";
import { ruleForKind } from "@/lib/quantity-rules";
import { t } from "@/lib/i18n";
import type { Market } from "@/lib/markets";
import { tileStockFact, tileStockText, type TileFact, type TileFactsAnswer, type TileVariant } from "@/lib/shop-tiles";
import { UNLIMITED } from "@/lib/stock-availability";
import { canOffer } from "@/lib/stock-words";

import { datesSentence, getStockAndDates, maybeOnAuction, withinDates } from "./catalog";
import { getProductSettings } from "./product-settings";
import { col, typedRows } from "./typed-rows";

/**
 * The facts a grid's product tiles show (D557, `src/lib/shop-tiles.ts`): each product's stock in words and, when it can be bought from its
 * tile, the variant to add and its quantity rule, with the store's settings. Per request: stock is never cached. Only the store's active
 * products with a price in the market are answered; any other id is left out.
 */
export async function tileFacts(storeId: string, market: Pick<Market, "code" | "lang" | "locale">, productIds: readonly string[], buttons = true): Promise<TileFactsAnswer> {
  const marketCode = market.code;
  const m = t(market.lang);
  const ids = productIds.filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  const settings = await getProductSettings(storeId);
  if (ids.length === 0) return { settings, facts: {}, buttons };
  const rows = await typedRows(
    z.object({
      product_id: col.uuid,
      variant_id: col.uuid,
      kind: col.text,
      subscription_only: col.bool,
      price_on_request: col.bool,
      min_quantity: col.int,
      max_quantity: col.int.nullable(),
      quantity_step: col.int,
      variants: col.int,
      time_zone: col.text,
    }),
    sql`
      select p.id as product_id, v.id as variant_id, p.kind, p.subscription_only, p.price_on_request,
        v.min_quantity, v.max_quantity, v.quantity_step,
        (count(*) over (partition by p.id))::int as variants,
        -- The store's own time zone, in which a showroom's buying dates are said (D1053): read once, not once a row.
        (select s.time_zone from commerce.stores s where s.id = ${storeId}::uuid) as time_zone
      from commerce.products p
      join commerce.product_variants v on v.store_id = p.store_id and v.product_id = p.id and v.active
      where p.store_id = ${storeId}::uuid and p.status = 'active'
        and p.id = any(${`{${ids.join(",")}}`}::uuid[])
        and exists (select 1 from commerce.current_prices cp where cp.variant_id = v.id and cp.market_code = ${marketCode})
    `,
  );
  const variantIds = rows.map((r) => r.variant_id);
  // The stock and, read with it, the dates a showroom says a product can be bought between (D1053): the two ask the database once.
  const { stock, dates } = await getStockAndDates(storeId, variantIds);
  // A showroom's own words say them: loaded only where a product has dates.
  const say = dates.size > 0 && rows[0] ? await datesSentence(market.lang, market.locale, rows[0].time_zone) : null;
  const byProduct = new Map<string, typeof rows>();
  for (const row of rows) byProduct.set(row.product_id, [...(byProduct.get(row.product_id) ?? []), row]);
  // A work its dates hold with no date to say may be on auction (D1055): what it stands at is said in place of "No longer for sale". One more
  // statement, and bidding's words, only for a page with such a work.
  const held = [...byProduct].filter(([, variants]) => maybeOnAuction(dates.get(variants[0].variant_id))).map(([productId]) => productId);
  const bidding = held.length > 0 && rows[0] ? await (await import("./auction-said")).auctionSaid(storeId, held, market, rows[0].time_zone) : null;
  // Or it is sold only together with others (D1078): the bundle that sells it is named.
  const alone = held.filter((productId) => !bidding?.has(productId));
  const together = alone.length > 0 ? await (await import("./sold-together")).togetherSaid(storeId, market, alone) : null;
  const facts: Record<string, TileFact> = {};
  for (const [productId, variants] of byProduct) {
    const seen: TileVariant[] = variants.map((v) => {
      const s = stock.get(v.variant_id);
      const unlimited = s === UNLIMITED || (s !== undefined && s.inStock === Number.MAX_SAFE_INTEGER);
      return { inStock: s?.inStock ?? 0, canOffer: canOffer(s), backorderDays: s?.backorderDays ?? null, preorderUntil: s?.preorderUntil ?? null, unlimited };
    });
    const only = variants.length === 1 ? variants[0] : null;
    // Bought from its tile only when nothing must be chosen first: one variant of goods or a bundle, no subscription it must have, a price shown.
    const simple = only && (only.kind === "goods" || only.kind === "bundle") && !only.subscription_only && !only.price_on_request;
    const said = tileStockFact(seen, LOW_STOCK_THRESHOLD);
    const buying = dates.get(variants[0].variant_id);
    facts[productId] = {
      stock: said && { kind: said.kind, text: tileStockText(said, m, market.locale) },
      // A sold-out product says so and offers nothing to press: its tile still links to its page, where a back-in-stock request is.
      // Nor does a work outside the dates its showroom says it can be bought between: its sentence says when.
      buy: simple && seen[0].canOffer && withinDates(buying) ? { variantId: only.variant_id, rule: ruleForKind(only.kind, only), canBuy: true } : null,
      ...(buying && say
        ? {
            buying: {
              open: buying.open,
              text: bidding?.get(productId)?.text ?? together?.get(productId)?.text ?? say(buying),
              // Taking bids now, where they can be sent (a work sold out takes none): the showroom's label leads to its page for one.
              ...(bidding?.get(productId)?.bids && seen.some((one) => one.canOffer) ? { bids: true as const } : {}),
            },
          }
        : {}),
    };
  }
  return { settings, facts, buttons };
}
