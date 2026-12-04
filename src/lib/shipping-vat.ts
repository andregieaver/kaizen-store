/**
 * The VAT rate shipping is charged at (D157, docs/wave-1a-tax.md section 4.2). By default shipping takes the
 * destination country's standard rate, everywhere, as it always has. A country may have a rule that a person verified
 * (`commerce.shipping_vat_rules`, answered by `commerce.shipping_vat_rule()`: an unverified rule is `standard`):
 *
 * - `standard`: the country's standard rate.
 * - `follows_goods`: the rate the taxable goods share when every taxable goods line has the same one; goods that are all
 *   exempt give 0; goods with different rates, or no goods lines at all, give the standard rate.
 * - `highest`: the highest rate among the goods lines (never below zero); no goods lines give the standard rate.
 * - `split` (D935): the shipping is divided among the rates of the goods it carries, by the goods' VAT-inclusive value at each
 *   rate, and each part is taxed at its rate (`shippingParts()`); exempt goods take an exempt part. Goods at one rate give one part.
 *
 * Source: each country's law, read on 4 December 2026 (`docs/shipping-vat-by-country.md`, D935): a seller's delivery charge is part
 * of the goods' taxable amount (Directive 2006/112/EC art. 78(b)) and takes their rate; a mixed parcel is split by the goods' value
 * where a rule is published (SE, FI, NL, BE, ES), Portugal takes the highest rate. *Needs review by an accountant*, which is why
 * `standard` stays the applied rule until a person verifies a country.
 */
export const SHIPPING_VAT_RULES = ["standard", "follows_goods", "highest", "split"] as const;
export type ShippingVatRule = (typeof SHIPPING_VAT_RULES)[number];

/**
 * The rules a platform admin can choose. `split` joins once the invoice, its credit notes and the e-invoice carry a split shipping
 * (D935 step 2); until then the database refuses it too (`shipping_vat_rules_rule`).
 */
export const CHOOSABLE_SHIPPING_VAT_RULES = ["standard", "follows_goods", "highest"] as const satisfies readonly ShippingVatRule[];

export const SHIPPING_VAT_RULE_LABELS: Record<ShippingVatRule, { label: string; hint: string }> = {
  standard: { label: "Standard rate", hint: "Shipping takes the country's standard rate, whatever the goods." },
  follows_goods: {
    label: "Follows the goods",
    hint: "Shipping takes the goods' rate when all taxable goods share one; otherwise the standard rate.",
  },
  highest: { label: "Highest rate in the basket", hint: "Shipping takes the highest rate among the goods." },
  split: {
    label: "Split by the goods",
    hint: "Shipping is divided among the goods' rates by their value, each part taxed at its rate.",
  },
};

export const parseShippingVatRule = (value: unknown): ShippingVatRule =>
  SHIPPING_VAT_RULES.includes(value as ShippingVatRule) ? (value as ShippingVatRule) : "standard";

/**
 * The rate for shipping. `goodsRates` are the rates the goods lines of the basket were charged at (0 for an exempt
 * line), as fractions such as `0.25`; `standard` is the destination country's standard rate.
 */
export function shippingRate(rule: ShippingVatRule, goodsRates: readonly number[], standard: number): number {
  if (rule === "standard" || goodsRates.length === 0) return standard;
  // A split's single rate (when the goods share one, or for a reader that wants one): the goods' common rate, else the standard.
  if (rule === "split") {
    const distinct = [...new Set(goodsRates.map((rate) => Math.max(0, rate)))];
    return distinct.length === 1 ? distinct[0] : standard;
  }
  if (rule === "highest") return Math.max(0, ...goodsRates);
  // follows_goods
  const taxable = goodsRates.filter((rate) => rate > 0);
  if (taxable.length === 0) return 0;
  return taxable.every((rate) => rate === taxable[0]) ? taxable[0] : standard;
}

/** A good the shipping carries: its VAT-inclusive total and its rate (0 when exempt). */
export type ShippingGoods = { grossMinor: number; rate: number };

/** A part of the shipping and the rate it is taxed at. */
export type ShippingPart = { rate: number; grossMinor: number };

/**
 * The shipping in parts, each with its rate (D935). Every rule but `split` gives one part at `shippingRate()`. `split` divides the
 * VAT-inclusive shipping by the goods' VAT-inclusive value at each rate: with net goods N at rates r and shipping G, the gross parts
 * G·N(1+r)/Σ N(1+r) leave the net parts in proportion to the goods' net values, which is the key the Netherlands, Spain and Sweden
 * publish. The parts add up to the shipping to the minor unit (largest remainder, ties to the higher rate). The largest part comes
 * first: it is the order's one shipping rate (`orders.shipping_tax_rate`) for a reader that wants one. Goods at one rate, no goods,
 * or goods of no value give one part (the split's single rate).
 */
const ZERO = BigInt(0);
const ONE = BigInt(1);

export function shippingParts(rule: ShippingVatRule, goods: readonly ShippingGoods[], standard: number, shippingMinor: number): ShippingPart[] {
  const single = (rate: number): ShippingPart[] => [{ rate, grossMinor: shippingMinor }];
  if (rule !== "split") return single(shippingRate(rule, goods.map((g) => g.rate), standard));
  const weights = new Map<number, bigint>();
  for (const good of goods) {
    if (good.grossMinor <= 0) continue;
    const rate = Math.max(0, good.rate);
    weights.set(rate, (weights.get(rate) ?? ZERO) + BigInt(Math.round(good.grossMinor)));
  }
  if (weights.size === 0) return single(standard);
  if (weights.size === 1 || shippingMinor <= 0) {
    const [rate] = [...weights.entries()].sort((a, b) => (a[1] === b[1] ? b[0] - a[0] : a[1] > b[1] ? -1 : 1))[0];
    return single(rate);
  }
  const total = [...weights.values()].reduce((sum, w) => sum + w, ZERO);
  const amount = BigInt(Math.round(shippingMinor));
  const shares = [...weights.entries()].map(([rate, weight]) => {
    const exact = amount * weight;
    return { rate, gross: exact / total, rest: exact % total };
  });
  let left = amount - shares.reduce((sum, share) => sum + share.gross, ZERO);
  for (const share of [...shares].sort((a, b) => (a.rest === b.rest ? b.rate - a.rate : a.rest > b.rest ? -1 : 1))) {
    if (left <= ZERO) break;
    share.gross += ONE;
    left -= ONE;
  }
  const parts = shares
    .filter((share) => share.gross > ZERO)
    .map((share) => ({ rate: share.rate, grossMinor: Number(share.gross) }))
    .sort((a, b) => (a.grossMinor === b.grossMinor ? b.rate - a.rate : b.grossMinor - a.grossMinor));
  return parts.length > 0 ? parts : single(standard);
}
