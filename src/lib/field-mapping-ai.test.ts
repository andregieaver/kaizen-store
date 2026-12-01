import { describe, expect, it } from "vitest";

import type { Mapping, SourceField, SourceProduct } from "./field-mapping";
import { askedFields, mappingMessages, maskSample, placeAnswers, readMappingReply, SAMPLE_MAX } from "./field-mapping-ai";
import { context } from "./product-csv-test-support";
import { UNTRUSTED_TEXT } from "./prompt-safety";

const ctx = context(); // the store's fields: material (product text), season (product select), shade (variant text)
const FIELDS: SourceField[] = [
  { id: "ItemSKU", level: "variant", type: "text", label: "SKU", localized: false },
  { id: "ProductCare", level: "product", type: "text", label: { en: "Care instructions" }, localized: true },
  { id: "ProductStuff", level: "product", type: "text", label: "Material", localized: false },
  { id: "ItemTone", level: "variant", type: "text", label: "Tone", localized: false },
  { id: "ItemFlags", level: "variant", type: "choices", label: "Flags", localized: false },
];
const PRODUCTS: SourceProduct[] = [
  {
    id: "1",
    values: { ProductCare: { en: "Wash at 30. Questions? kari.nordmann@example.no or +47 912 34 567" }, ProductStuff: "Leather" },
    variants: [{ id: "a", values: { ItemSKU: "A-1", ItemTone: "Dark", ItemFlags: ["x", "y"] } }],
  },
];
const BASE: Mapping = { version: 1, rows: [{ source: "ItemSKU", target: { kind: "variant", column: "sku" }, owner: "source" }], locales: {}, pictures: "source", categories: "source" };
const PLACES = [
  { id: "text:title", words: "Product name" },
  { id: "field:product:material", words: "Your field material" },
  { id: "field:variant:shade", words: "Your field shade" },
  { id: "none", words: "Not used" },
];

describe("what the model is shown", () => {
  it("masks emails and phone numbers to their shape and cuts a sample short", () => {
    expect(maskSample("Write to kari.nordmann@example.no or call +47 912 34 567")).toBe("Write to k…@….no or call +99 999 99 999");
    expect(maskSample("x".repeat(500))).toHaveLength(SAMPLE_MAX);
  });

  it("asks about the fields left, by name, with a few masked samples", () => {
    const asked = askedFields(FIELDS, PRODUCTS, ["ProductCare", "ItemTone", "Unknown"]);
    expect(asked.map((f) => f.id)).toEqual(["ProductCare", "ItemTone"]);
    expect(asked[0]).toMatchObject({ name: "Care instructions", level: "product" });
    expect(asked[0].samples[0]).not.toContain("kari.nordmann");
    expect(asked[1].samples).toEqual(["Dark"]);
  });

  it("carries the rule on outside text, gives the fields as data, and offers no price", () => {
    const [system, user] = mappingMessages(askedFields(FIELDS, PRODUCTS, ["ItemTone"]), PLACES);
    expect(system).toMatchObject({ role: "system" });
    expect(system.content).toContain(UNTRUSTED_TEXT);
    expect(JSON.parse(user.content).fields[0].id).toBe("ItemTone");
    expect(user.content).not.toContain("price:");
  });
});

describe("what is taken from its answer", () => {
  const asked = askedFields(FIELDS, PRODUCTS, ["ProductStuff", "ItemTone", "ItemFlags"]);

  it("keeps one place from the list per field asked about, and nothing from an answer outside it", () => {
    expect(readMappingReply('Sure! {"answers":[{"field":"ProductStuff","target":"field:product:material"},{"field":"Other","target":"none"}]}', asked, PLACES)).toEqual({ ProductStuff: "field:product:material" });
    expect(readMappingReply('{"answers":[{"field":"ProductStuff","target":"price:NO"}]}', asked, PLACES)).toEqual({});
    expect(readMappingReply("I cannot help with that.", asked, PLACES)).toEqual({});
  });

  it("adds a place only while the mapping still passes, marked as the model's", () => {
    const { mapping, placed } = placeAnswers(BASE, { ProductStuff: "field:product:material", ItemTone: "field:variant:shade", ItemFlags: "text:title", ItemSKU: "text:title" }, FIELDS, ctx);
    expect(placed).toEqual(["ProductStuff", "ItemTone"]);
    expect(mapping.rows.find((r) => r.source === "ItemTone")).toEqual({ source: "ItemTone", target: { kind: "field", entity: "variant", name: "shade" }, owner: "source", placedBy: "model" });
    // A list of keys cannot be a product's name, and a field already placed is not placed again.
    expect(mapping.rows.some((r) => r.source === "ItemFlags")).toBe(false);
    expect(mapping.rows.filter((r) => r.source === "ItemSKU")).toHaveLength(1);
  });
});
