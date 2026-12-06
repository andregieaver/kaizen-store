/**
 * A first product in four fields (D941), pure: a name, a picture, a price and how many there are. The full editor is six cards before the
 * first save; this fills its blank product (`emptyProduct()`) with those four and with what the editor would have made the owner type
 * (a web address and a SKU from the name), so the one save path, with all its rules, saves it (`addQuickProduct()`).
 */

import { pictureItem } from "./product-media";
import type { OperatorChoice, ProductInput } from "./product-input";
import { slugify } from "./slug";

export type QuickProduct = {
  title: string;
  picture: { url: string; thumbnailUrl: string | null } | null;
  /** The price as typed, by the market's code; a market left empty has no price. */
  prices: Record<string, string>;
  stock: number;
};

/** The most a quick product's stock can be typed as: the form's limit and the server's. */
export const QUICK_STOCK_MAX = 100_000;

/** A web address or SKU from the product's name that nothing in the store has yet: the name's own, or with `-2`, `-3`… after it. */
export function freeName(title: string, taken: readonly string[]): string {
  const base = slugify(title, 60) || "product";
  const used = new Set(taken.map((name) => name.toLowerCase()));
  if (!used.has(base)) return base;
  for (let n = 2; ; n += 1) if (!used.has(`${base}-${n}`)) return `${base}-${n}`;
}

/** The store's own business as a product's manufacturer: the operator it already has by that name, a new one from its details, or none. */
export function ownBusiness(
  details: { legalName: string | null; postalAddress: string | null; contactEmail: string | null; country: string | null },
  operators: readonly { id: string; name: string }[],
): OperatorChoice {
  const name = details.legalName?.trim();
  if (!name) return null;
  const known = operators.find((operator) => operator.name.trim().toLowerCase() === name.toLowerCase());
  if (known) return { id: known.id };
  if (!details.postalAddress || !details.contactEmail || !details.country) return null;
  return { new: { name, postalAddress: details.postalAddress, electronicAddress: details.contactEmail, country: details.country } };
}

/**
 * The blank product with the four fields in it. `name` is the web address, and in capitals the SKU, as `freeName()` found it; the product's
 * one variant takes the prices and the stock.
 */
export function quickProductInput(
  blank: ProductInput,
  quick: QuickProduct,
  at: { primaryLocale: string; name: string; manufacturer: OperatorChoice; status: "draft" | "active" },
): ProductInput {
  const title = quick.title.trim();
  return {
    ...blank,
    handle: at.name,
    status: at.status,
    translations: blank.translations.map((text) => (text.locale === at.primaryLocale ? { ...text, title } : text)),
    media: quick.picture ? [{ ...pictureItem(quick.picture.url, quick.picture.thumbnailUrl), alt: title }] : [],
    variants: blank.variants.map((variant, index) =>
      index === 0 ? { ...variant, sku: at.name.toUpperCase(), prices: quick.prices, stock: Math.min(Math.max(Math.floor(quick.stock) || 0, 0), QUICK_STOCK_MAX) } : variant,
    ),
    manufacturer: at.manufacturer,
  };
}
