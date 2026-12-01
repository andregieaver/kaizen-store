import { describe, expect, it } from "vitest";

import { entityTypesAnswer, fetchBody, fetchDataAnswer, fieldsOf, keyHint, linkLeadsTo, localesOf, modelFits, productOf, queryOfType, readHost, readPastedKey, valueOf, type InriverEntity } from "./inriver";

describe("a pasted key", () => {
  it("is what is left after spaces, a header name and quotes", () => {
    expect(readPastedKey("  abcdefgh12345678\n")).toEqual({ ok: true, key: "abcdefgh12345678" });
    expect(readPastedKey("X-inRiver-APIKey: abcdefgh12345678")).toEqual({ ok: true, key: "abcdefgh12345678" });
    expect(readPastedKey('"abcdefgh12345678"')).toEqual({ ok: true, key: "abcdefgh12345678" });
  });

  it("is refused when it is too short or holds what a key doesn't", () => {
    for (const bad of ["", "short", "abcdefgh 12345678", "<script>alert(1)</script>abc"]) expect(readPastedKey(bad)).toEqual({ ok: false, problem: "not_a_key" });
  });

  it("shows only its last characters", () => expect(keyHint("abcdefgh12345678")).toBe("…5678"));
});

describe("an inRiver host", () => {
  it("is read from a host or an address, and only inRiver's", () => {
    expect(readHost("apieuw.productmarketingcloud.com")).toBe("apieuw.productmarketingcloud.com");
    expect(readHost("https://apieuw.productmarketingcloud.com/swagger/ui/index#/Query")).toBe("apieuw.productmarketingcloud.com");
    expect(readHost("APIUSE.productmarketingcloud.com")).toBe("apiuse.productmarketingcloud.com");
    for (const bad of ["", "example.com", "apieuw.productmarketingcloud.com.evil.example", "https://user@evil.example/apieuw.productmarketingcloud.com", "portal.productmarketingcloud.com"]) expect(readHost(bad)).toBeNull();
  });
});

describe("inRiver's answers", () => {
  it("reads the model, a query and a fetch as Umbraco's client does", () => {
    const types = entityTypesAnswer.parse([{ id: "Product", name: { en: "Product" }, fieldTypes: [{ fieldTypeId: "ProductName", fieldTypeDisplayName: "Name" }], outboundLinkTypes: ["ProductItem"] }, { id: "Item" }]);
    expect(types[1]).toEqual({ id: "Item", fieldTypes: [], outboundLinkTypes: [] });
    expect(modelFits(types)).toBe(true);
    expect(modelFits(types.slice(0, 1))).toBe(false);
    expect(fetchDataAnswer.parse([{ entityId: 1, summary: { displayName: "A" }, fieldValues: [{ fieldTypeId: "X", value: { en: "a" } }], outbound: [{ entityId: 2, linkTypeId: "ProductItem" }] }])[0].outbound?.[0].entityId).toBe(2);
    expect(fetchDataAnswer.safeParse([{ entityId: "1" }]).success).toBe(false);
  });

  it("asks as Umbraco's client asks", () => {
    expect(queryOfType("Channel")).toEqual({ systemCriteria: [{ type: "EntityTypeId", value: "Channel", operator: "Equal" }] });
    expect(fetchBody([1, 2])).toEqual({ entityIds: [1, 2], objects: "EntitySummary,FieldValues", fieldTypeIds: "" });
    expect(fetchBody([1], ["ProductItem", "ProductResource"]).outbound).toEqual({ linkTypeIds: "ProductItem,ProductResource", objects: "EntitySummary,FieldValues", linkEntityObjects: "FieldValues" });
  });
});

describe("links and values", () => {
  it("tells where a link leads by its name", () => {
    expect(["ProductItem", "ProductResource", "ChannelChannelNode", "ChannelNodeProduct", "ProductAccessory"].map(linkLeadsTo)).toEqual(["item", "resource", "node", "product", null]);
  });

  it("keeps texts per language, lists, numbers and yes or no, and drops the rest", () => {
    expect(valueOf({ en: "Boot", sv: null })).toEqual({ en: "Boot", sv: null });
    expect(valueOf(["a", "b"])).toEqual(["a", "b"]);
    expect(valueOf(12.5)).toBe(12.5);
    expect(valueOf(false)).toBe(false);
    expect([valueOf({ nested: { x: 1 } }), valueOf([1, 2]), valueOf(Number.NaN), valueOf(undefined)]).toEqual([null, null, null, null]);
  });
});

const PRODUCT: InriverEntity = {
  entityId: 100,
  fieldValues: [
    { fieldTypeId: "ProductName", value: { en: "Boot", nb: "Støvel" } },
    { fieldTypeId: "ProductDescription", value: { en: "<p>Warm.</p>" } },
    { fieldTypeId: "ProductWeight", value: 1.4 },
  ],
  outbound: [
    { entityId: 101, linkTypeId: "ProductItem", fieldValues: [{ fieldTypeId: "ItemSKU", value: "B-1" }, { fieldTypeId: "ItemActive", value: true }] },
    { entityId: 201, linkTypeId: "ProductResource", summary: { resourceUrl: "https://asset.example/1.jpg" } },
    { entityId: 202, linkTypeId: "ProductResource", summary: { resourceUrl: "http://asset.example/2.jpg" } },
  ],
};

describe("entities to the engine's source", () => {
  const types = entityTypesAnswer.parse([
    { id: "Product", fieldTypes: [{ fieldTypeId: "ProductName", fieldTypeDisplayName: { en: "Name" } }, { fieldTypeId: "ProductDescription" }, { fieldTypeId: "ProductWeight", fieldTypeDisplayName: "Weight" }] },
    { id: "Item", fieldTypes: [{ fieldTypeId: "ItemSKU", fieldTypeDisplayName: "SKU" }, { fieldTypeId: "ItemActive", fieldTypeDisplayName: "Active" }] },
  ]);

  it("types each field from the sample", () => {
    expect(fieldsOf(types, [PRODUCT])).toEqual([
      { id: "ProductName", level: "product", label: { en: "Name" }, type: "text", localized: true },
      { id: "ProductDescription", level: "product", label: "ProductDescription", type: "html", localized: true },
      { id: "ProductWeight", level: "product", label: "Weight", type: "number", localized: false },
      { id: "ItemSKU", level: "variant", label: "SKU", type: "text", localized: false },
      { id: "ItemActive", level: "variant", label: "Active", type: "boolean", localized: false },
    ]);
  });

  it("makes a product of a Product with its Items, its https pictures and its paths", () => {
    expect(productOf(PRODUCT, [["Shoes"]])).toEqual({
      id: "100",
      values: { ProductName: { en: "Boot", nb: "Støvel" }, ProductDescription: { en: "<p>Warm.</p>" }, ProductWeight: 1.4 },
      variants: [{ id: "101", values: { ItemSKU: "B-1", ItemActive: true } }],
      pictures: [{ url: "https://asset.example/1.jpg" }],
      categories: [["Shoes"]],
    });
    expect(localesOf([PRODUCT])).toEqual(["en", "nb"]);
  });
});
