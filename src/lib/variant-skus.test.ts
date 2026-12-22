import { describe, expect, it } from "vitest";

import type { VariantInput } from "./product-input";
import { variantFieldsKey, withSkus } from "./variant-skus";

const variant = (over: Partial<VariantInput>) => ({ id: null, options: {}, sku: "", ...over }) as VariantInput;
const skus = (variants: VariantInput[], stored: Parameters<typeof withSkus>[1] = [], taken: string[] = [], handle = "linen-shirt") =>
  withSkus({ handle, variants }, stored, taken).map((v) => v.sku);

describe("withSkus (D1073)", () => {
  it("leaves typed SKUs alone and fills the empty ones from the address and the options", () => {
    expect(skus([variant({ sku: "MINE" }), variant({ options: { Size: "M", Colour: "Sky blue" } })])).toEqual(["MINE", "LINEN-SHIRT-M-SKY-BLUE"]);
  });

  it("numbers a SKU the store or the product has, whatever its case", () => {
    expect(skus([variant({})], [], ["linen-shirt", "LINEN-SHIRT-2"])).toEqual(["LINEN-SHIRT-3"]);
    expect(skus([variant({}), variant({ sku: "linen-shirt" })])).toEqual(["LINEN-SHIRT-2", "linen-shirt"]);
  });

  it("tells values apart that read the same as a SKU", () => {
    expect(skus([variant({ options: { Size: "½" } }), variant({ options: { Size: "日本" } }), variant({ options: { Size: "中国" } })]).length).toBe(3);
    expect(new Set(skus([variant({ options: { A: "日本" } }), variant({ options: { A: "中国" } })])).size).toBe(2);
  });

  it("keeps a cleared variant's own SKU, unless another variant took it", () => {
    const stored = [{ id: "a", sku: "OLD", options: {} }];
    expect(skus([variant({ id: "a" })], stored, ["OLD"])).toEqual(["OLD"]);
    expect(skus([variant({ id: "a" }), variant({ sku: "OLD" })], stored)).toEqual(["LINEN-SHIRT", "OLD"]);
  });

  it("finds the variant switched off before by its options", () => {
    const stored = [{ id: "a", sku: "SHIRT-M", options: { Size: "M" } }];
    expect(skus([variant({ options: { Size: "M" } })], stored, ["SHIRT-M"])).toEqual(["SHIRT-M"]);
  });

  it("keeps within 64 characters", () => {
    const made = skus([variant({ options: { A: "a".repeat(60), B: "b".repeat(60) } }), variant({ options: { A: "a".repeat(61), B: "b".repeat(61) } })], [], [], "x".repeat(80));
    expect(made.every((sku) => sku.length <= 64)).toBe(true);
    expect(new Set(made).size).toBe(2);
  });
});

it("names a variant without a SKU by its place, which no SKU can be", () => {
  expect([variantFieldsKey("A", 0), variantFieldsKey("", 3)]).toEqual(["A", " 3"]);
});
