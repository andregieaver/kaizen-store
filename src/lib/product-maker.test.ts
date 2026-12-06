import { describe, expect, it } from "vitest";

import { newProductMaker, ownBusiness } from "./product-input";

const details = { legalName: "Fjordlys AS", postalAddress: "Storgata 1, 0155 Oslo", contactEmail: "hei@fjordlys.example", country: "NO" };

describe("the store's own business as a maker (D941)", () => {
  it("lists the store's own business as the maker: the operator it has by that name, else a new one from its details", () => {
    expect(ownBusiness(details, [{ id: "a", name: "Kaizena Flow Demo AB" }, { id: "b", name: "fjordlys as " }])).toEqual({ id: "b" });
    expect(ownBusiness(details, [{ id: "a", name: "Kaizena Flow Demo AB" }])).toEqual({
      new: { name: "Fjordlys AS", postalAddress: "Storgata 1, 0155 Oslo", electronicAddress: "hei@fjordlys.example", country: "NO" },
    });
    // No details yet: no maker, so the product waits as a draft and says why.
    expect(ownBusiness({ ...details, legalName: null }, [{ id: "a", name: "Kaizena Flow Demo AB" }])).toBeNull();
    expect(ownBusiness({ ...details, postalAddress: null }, [])).toBeNull();
  });
});

describe("a new product's maker (D942)", () => {
  // `own` never holds a company that came with the store: the caller leaves those out (`cameWithStore()`).
  it("is one of the store's own companies: the one named as its business, else the first", () => {
    expect(newProductMaker(details, [{ id: "a", name: "Annen AS" }, { id: "b", name: "Fjordlys AS" }])).toEqual({ id: "b" });
    // A company the owner added under another name than the business's is still theirs, and is chosen before a new one is made.
    expect(newProductMaker(details, [{ id: "a", name: "KaizenaLabs" }, { id: "c", name: "Verksted AS" }])).toEqual({ id: "a" });
    expect(newProductMaker({ ...details, legalName: null }, [{ id: "a", name: "KaizenaLabs" }])).toEqual({ id: "a" });
  });

  it("is the store's business as a new company when it has none of its own, and none at all without its details", () => {
    expect(newProductMaker(details, [])).toEqual({
      new: { name: "Fjordlys AS", postalAddress: "Storgata 1, 0155 Oslo", electronicAddress: "hei@fjordlys.example", country: "NO" },
    });
    expect(newProductMaker({ ...details, legalName: null }, [])).toBeNull();
    expect(newProductMaker({ ...details, contactEmail: null }, [])).toBeNull();
  });
});
