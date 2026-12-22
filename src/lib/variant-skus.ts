/**
 * SKUs the owner did not type (D1073). A variant always has one: stock, imports, feeds and orders find it by its SKU, and it is unique in
 * the store. Typing one is optional, so a blank SKU is filled when the product is saved (`saveProduct()`), here in pure code.
 */

import type { ProductInput } from "./product-input";
import { slugify } from "./slug";

/** The longest a made SKU's start is: what is left of the 64 characters holds the option values and a number. */
const BASE_MAX = 32;

/** A variant's code from the product's address and its option values: `LINEN-SHIRT-M-BLUE`, at most 64 characters. */
export function skuFor(handle: string, options: Record<string, string>): string {
  const parts = [handle, ...Object.values(options).map((v) => slugify(v, 20))].filter(Boolean);
  return parts.join("-").toUpperCase().slice(0, 64).replace(/-+$/, "");
}

/** What every made SKU of a product starts with, in lower case: the server reads the store's SKUs that start with it. */
export const madeSkuBase = (handle: string): string => slugify(handle, BASE_MAX) || "product";

/** What the browser names a variant's own data by: its SKU, or its place while it has none (a SKU never starts with a space). */
export const variantFieldsKey = (sku: string, index: number): string => sku.trim() || ` ${index}`;

type StoredVariant = { id: string; sku: string; options: Record<string, string> };

const sameOptions = (a: Record<string, string>, b: Record<string, string>) => {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
};

/**
 * The variants with every blank SKU filled: the one the variant is stored with (cleared in the editor, or the same options switched off
 * before, which are then that variant again), else one made from the web address and its options, numbered when it is taken. `taken` is the
 * SKUs of the store that start with `madeSkuBase()`; case is ignored, so two SKUs never differ by it alone.
 */
export function withSkus(input: Pick<ProductInput, "handle" | "variants">, stored: readonly StoredVariant[], taken: readonly string[]): ProductInput["variants"] {
  if (input.variants.every((v) => v.sku !== "")) return input.variants;
  const used = new Set(input.variants.map((v) => v.sku.toLowerCase()).filter(Boolean));
  const inStore = new Set(taken.map((sku) => sku.toLowerCase()));
  const named = new Set(input.variants.map((v) => v.id));
  const base = madeSkuBase(input.handle);
  return input.variants.map((variant) => {
    if (variant.sku !== "") return variant;
    const own = variant.id
      ? stored.find((s) => s.id === variant.id)
      : stored.find((s) => !named.has(s.id) && !used.has(s.sku.toLowerCase()) && sameOptions(s.options, variant.options));
    let sku = own?.sku ?? "";
    if (sku === "" || used.has(sku.toLowerCase())) {
      const made = skuFor(base, variant.options).slice(0, 58).replace(/-+$/, "");
      sku = made;
      for (let n = 2; used.has(sku.toLowerCase()) || inStore.has(sku.toLowerCase()); n += 1) sku = `${made}-${n}`;
    }
    used.add(sku.toLowerCase());
    return { ...variant, sku };
  });
}
