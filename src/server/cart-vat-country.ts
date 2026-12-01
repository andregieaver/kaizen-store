import "server-only";

import { sql } from "drizzle-orm";

import { z } from "zod";

import { INTERNATIONAL, isInternational } from "@/lib/markets";

import { readCartId, type Shop } from "./cart";
import { col, typedRow, typedRows } from "./typed-rows";

const VAT_COUNTRY_ROW = z.object({ vat_country: col.textOrNull });
const ID_ROW = z.object({ id: col.uuid });
const CHOICE_ROW = z.object({ code: col.text, name: col.text });

/**
 * The buyer's country in a store's international market (D926 step 3): one euro price for every buyer, VAT included, and the VAT inside it is
 * the buyer's country's, so checkout waits until the cart names it (`carts.vat_country`, read through `coalesce(vat_country, market_code)` by the
 * cart, the tax decision and the order). A country the store sells in on its own is not offered here: its buyers order in its own store, at its
 * own price. The choices are the countries the platform sells to (the EU and Norway): a VAT rate it keeps for each.
 */

/** The countries a buyer in the international market can say they are in: every country the platform sells to but the store's own markets. */
export async function vatCountryChoices(ownMarkets: readonly string[]): Promise<{ code: string; name: string }[]> {
  const own = `{${ownMarkets.map((code) => code.trim().toUpperCase()).join(",")}}`;
  return typedRows(CHOICE_ROW, sql`
    select trim(code) as code, name from commerce.countries
    where code <> ${INTERNATIONAL} and not (code::text = any(${own}::text[]))
    order by name
  `);
}

/** The country the buyer chose for the cart of the international market, or null. */
export async function getCartVatCountry(shop: Shop): Promise<string | null> {
  const cartId = await readCartId(shop);
  if (!cartId) return null;
  const row = await typedRow(VAT_COUNTRY_ROW, sql`
    select trim(vat_country) as vat_country from commerce.carts
    where store_id = ${shop.storeId}::uuid and id = ${cartId}::uuid and market_code = ${shop.market.code} and status = 'open'
  `);
  return row?.vat_country ?? null;
}

export type SetVatCountryResult = { ok: true } | { ok: false; problem: "no_cart" | "not_international" | "country" };

/** Keeps the buyer's country on the cart of the international market: one of `vatCountryChoices()`, or null to take it away. */
export async function setCartVatCountry(shop: Shop & { ownMarkets: readonly string[] }, country: string | null): Promise<SetVatCountryResult> {
  if (!isInternational(shop.market.code)) return { ok: false, problem: "not_international" };
  const code = country?.trim().toUpperCase() || null;
  if (code && !(await vatCountryChoices(shop.ownMarkets)).some((choice) => choice.code === code)) return { ok: false, problem: "country" };
  const cartId = await readCartId(shop);
  if (!cartId) return { ok: false, problem: "no_cart" };
  const row = await typedRow(ID_ROW, sql`
    update commerce.carts set vat_country = ${code}, updated_at = now()
    where store_id = ${shop.storeId}::uuid and id = ${cartId}::uuid and market_code = ${shop.market.code} and status = 'open'
    returning id
  `);
  return row ? { ok: true } : { ok: false, problem: "no_cart" };
}
