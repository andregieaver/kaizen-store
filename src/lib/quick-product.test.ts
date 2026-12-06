import { describe, expect, it } from "vitest";

import type { ProductInput } from "./product-input";
import { QUICK_STOCK_MAX, freeName, ownBusiness, quickProductInput } from "./quick-product";

const blank = {
  handle: "",
  status: "draft",
  translations: [
    { locale: "nb-NO", title: "", description: "" },
    { locale: "en-GB", title: "", description: "" },
  ],
  media: [],
  variants: [{ id: null, sku: "", prices: {}, stock: 0, stockPolicy: "deny" }],
  manufacturer: { id: "demo-operator" },
} as unknown as ProductInput;

const details = { legalName: "Fjordlys AS", postalAddress: "Storgata 1, 0155 Oslo", contactEmail: "hei@fjordlys.example", country: "NO" };

describe("a first product in four fields (D941)", () => {
  it("names the product from its title, and after another of that name", () => {
    expect(freeName("Blå Kopp, stor", [])).toBe("bla-kopp-stor");
    expect(freeName("Blå kopp", ["bla-kopp", "BLA-KOPP-2"])).toBe("bla-kopp-3");
    expect(freeName("!!!", [])).toBe("product");
  });

  it("fills the editor's blank product: the name in the main language, the picture, the prices and the stock on its one variant", () => {
    const input = quickProductInput(
      blank,
      { title: " Blå kopp ", picture: { url: "/media/kopp.avif", thumbnailUrl: "/media/kopp-480.webp" }, prices: { NO: "249" }, stock: 12 },
      { primaryLocale: "nb-NO", name: "bla-kopp", manufacturer: { id: "own" }, status: "active" },
    );
    expect(input.handle).toBe("bla-kopp");
    expect(input.status).toBe("active");
    expect(input.translations.map((text) => text.title)).toEqual(["Blå kopp", ""]);
    expect(input.media).toEqual([{ kind: "image", source: null, mediaUrl: null, url: "/media/kopp.avif", thumbnailUrl: "/media/kopp-480.webp", alt: "Blå kopp", alts: {} }]);
    expect(input.variants[0]).toMatchObject({ sku: "BLA-KOPP", prices: { NO: "249" }, stock: 12, stockPolicy: "deny" });
    // Never the demo operator the blank product starts with.
    expect(input.manufacturer).toEqual({ id: "own" });
  });

  it("saves without a picture as it is, and keeps the stock a whole number the database takes", () => {
    const at = { primaryLocale: "nb-NO", name: "kopp", manufacturer: null, status: "draft" as const };
    expect(quickProductInput(blank, { title: "Kopp", picture: null, prices: {}, stock: 3.7 }, at).media).toEqual([]);
    expect(quickProductInput(blank, { title: "Kopp", picture: null, prices: {}, stock: -4 }, at).variants[0]?.stock).toBe(0);
    expect(quickProductInput(blank, { title: "Kopp", picture: null, prices: {}, stock: 9e9 }, at).variants[0]?.stock).toBe(QUICK_STOCK_MAX);
    expect(quickProductInput(blank, { title: "Kopp", picture: null, prices: {}, stock: Number.NaN }, at).variants[0]?.stock).toBe(0);
  });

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
