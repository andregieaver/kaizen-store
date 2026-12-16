import { MAX_VARIANTS, RESPONSIBLE_SENTENCES, type ProductInput } from "@/lib/product-input";

/** What the owner reads when the database refused a product's save for a reason no rule below names (the save is then logged). */
export const UNNAMED_SAVE_PROBLEM = "The product could not be saved. Nothing was changed; try again.";

/** What the owner is told when the database refused a product's save: its rule in words, else `UNNAMED_SAVE_PROBLEM`. */
export function saveProblem(error: unknown, input: ProductInput): string {
  const parts: string[] = [];
  let detail = "";
  for (let e: unknown = error; e && parts.length < 5; e = (e as { cause?: unknown }).cause) {
    const record = e as { message?: unknown; constraint_name?: unknown; detail?: unknown };
    if (typeof record.message === "string") parts.push(record.message);
    if (typeof record.constraint_name === "string") parts.push(record.constraint_name);
    if (typeof record.detail === "string" && !detail) detail = record.detail;
  }
  const text = parts.join(" ");
  // The unit price rules of the database (D160), if something went round the check above: the SKUs are in the detail.
  if (text.includes("unit_price.measure_required")) {
    return `Add the content of ${detail ? `the variants with SKU ${detail}` : "every active variant"}: this product needs a price per kg or litre. Nothing was changed.`;
  }
  if (text.includes("unit_price.not_applicable")) {
    return `Remove the content of ${detail ? `the variants with SKU ${detail}` : "the variants"}: content can only be given for physical goods. Nothing was changed.`;
  }
  if (text.includes("unit_price.invalid_amount")) return "The content of a variant is not a valid amount.";
  // The bundle rules of the database (D322), if something changed between the check above and the save.
  if (text.includes("bundle_components.vat_category")) return "A bundle and its components take one VAT category: change the bundle's, or take that component out. Nothing was changed.";
  if (text.includes("bundle_components.goods")) return "Only goods sent by post can go in a bundle. Nothing was changed.";
  if (text.includes("bundle_components.max")) return "A bundle has at most 20 components. Nothing was changed.";
  if (text.includes("bundle_components.bundle")) return "Only a bundle has components. Nothing was changed.";
  // A product priced on request and a bundle priced from its products' prices (D433); the bundles' handles are in the detail.
  if (text.includes("bundle_components.price_on_request")) {
    return "A product priced on request cannot go in a bundle priced from its products' prices: give the bundle a price of its own, or untick Price on request on that product. Nothing was changed.";
  }
  if (text.includes("products.price_on_request_bundle")) {
    return `This product is in a bundle priced from its products' prices${detail ? ` (${detail})` : ""}, so it cannot be priced on request: give that bundle a price of its own first. Nothing was changed.`;
  }
  if (text.includes("variants.too_many")) return `A product can have at most ${MAX_VARIANTS} variants for sale. Use fewer option values, or switch some off. Nothing was changed.`;
  if (text.includes("products_store_handle_key")) {
    return `Another product already uses the web address "${input.handle}". Choose another.`;
  }
  if (text.includes("product_variants_store_sku_key")) {
    return "Another product already uses one of these SKUs. SKUs must be unique in the store.";
  }
  if (text.includes("without a picture")) return "Add at least one picture before publishing the product.";
  if (text.includes("EEA responsible person")) return RESPONSIBLE_SENTENCES.eea;
  if (text.includes("responsible person")) return RESPONSIBLE_SENTENCES.eu;
  if (text.includes("without a manufacturer")) return "Add the manufacturer before publishing the product.";
  if (text.includes("without an active variant")) return "Switch on at least one variant before publishing the product.";
  if (text.includes("without a title")) return "Give the product a title.";
  if (text.includes("unknown product")) return "This product no longer exists.";
  if (text.includes("foreign file")) return "A file could not be found. Upload it again.";
  return UNNAMED_SAVE_PROBLEM;
}
