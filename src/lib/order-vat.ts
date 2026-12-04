import { withoutVat } from "./b2b";
import type { ShippingVatPart } from "./checkout";

export { readShippingParts, type ShippingVatPart } from "./checkout";

/**
 * An order's VAT per rate, for the order page when there is more than one (D157, docs/wave-1a-tax.md section 2.1): the VAT
 * of each line as it was charged (`order_lines.tax_minor`) grouped by the rate the line was sold at, and what is left of
 * the order's VAT is the shipping's, at the rate it was charged at. Nothing is recomputed, so the rows add up to the
 * order's VAT to the minor unit. A reverse-charge order has no VAT to list, and a rate of nothing is left out.
 */
export type VatRateRow = { rate: number; taxMinor: number };

export function orderVatByRate(order: {
  taxMinor: number;
  vatKind: "standard" | "reverse_charge" | "ioss";
  shippingVatRate: number;
  shippingVatParts?: readonly ShippingVatPart[] | null;
  lines: readonly { taxRate: number; taxMinor: number }[];
}): VatRateRow[] {
  if (order.vatKind === "reverse_charge" || order.taxMinor <= 0) return [];
  const byRate = new Map<number, number>();
  const add = (rate: number, minor: number) => byRate.set(rate, (byRate.get(rate) ?? 0) + minor);
  for (const line of order.lines) add(line.taxRate, line.taxMinor);
  const shipping = order.taxMinor - order.lines.reduce((sum, line) => sum + line.taxMinor, 0);
  const parts = order.shippingVatParts ?? null;
  // A split shipping (D935) is each part at its rate, when the parts carry exactly the shipping's VAT; otherwise the one rate.
  if (parts && parts.reduce((sum, part) => sum + part.taxMinor, 0) === shipping) for (const part of parts) add(part.rate, part.taxMinor);
  else if (shipping > 0) add(order.shippingVatRate, shipping);
  return [...byRate.entries()]
    .filter(([, taxMinor]) => taxMinor > 0)
    .map(([rate, taxMinor]) => ({ rate, taxMinor }))
    .sort((a, b) => b.rate - a.rate);
}

/**
 * An amount of the order's shipping without its VAT, for a business buyer (D935): at the one shipping rate, or, when the shipping
 * was split, divided among the parts in their proportions (largest remainder) and each share taken without VAT at its rate.
 */
export function shippingWithoutVat(
  minor: number,
  order: { shippingVatRate: number; shippingVatParts?: readonly ShippingVatPart[] | null },
): number {
  const parts = order.shippingVatParts ?? null;
  const total = parts ? parts.reduce((sum, part) => sum + part.grossMinor, 0) : 0;
  if (!parts || total <= 0 || minor === 0) return withoutVat(minor, order.shippingVatRate);
  const shares = parts.map((part) => {
    const exact = minor * part.grossMinor;
    return { rate: part.rate, minor: Math.floor(exact / total), rest: exact % total };
  });
  let left = minor - shares.reduce((sum, share) => sum + share.minor, 0);
  for (const share of [...shares].sort((a, b) => b.rest - a.rest || b.rate - a.rate)) {
    if (left <= 0) break;
    share.minor += 1;
    left -= 1;
  }
  return shares.reduce((sum, share) => sum + withoutVat(share.minor, share.rate), 0);
}

/** The rows only when the order has more than one rate: one rate is the order's single VAT row, as it always was. */
export function vatRowsWhenMixed(order: Parameters<typeof orderVatByRate>[0]): VatRateRow[] {
  const rows = orderVatByRate(order);
  return rows.length > 1 ? rows : [];
}

/** Why an order was not an IOSS sale though the store has an IOSS number: the shopper may be asked for import VAT at the border. */
export const IMPORT_NOTICE_REASONS: readonly string[] = ["ioss_over_limit", "ioss_no_rate"];
