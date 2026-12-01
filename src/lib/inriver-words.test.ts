import { describe, expect, it } from "vitest";

import { inriverEn } from "./admin-messages/inriver.en";
import { inriverNb } from "./admin-messages/inriver.nb";
import { targetIdWords, targetWords } from "./inriver-words";

describe("inRiver's targets in the admin's words", () => {
  it("names the import's columns, the store's fields, a price, pictures and categories, in each language", () => {
    expect(targetWords(inriverEn, { kind: "text", column: "title" })).toBe("Product name");
    expect(targetWords(inriverEn, { kind: "field", entity: "product", name: "Care" })).toBe("Your field Care");
    expect(targetWords(inriverEn, { kind: "price", market: "SE", includesVat: true })).toBe("Price in SE");
    expect(targetIdWords(inriverEn, "pictures")).toBe("Pictures");
    expect(targetIdWords(inriverNb, "categories")).toBe("Kategorier");
    expect(targetIdWords(inriverNb, "variant:gtin")).toBe("Strekkode (GTIN)");
  });

  it("falls back to the id for one it does not know", () => {
    expect(targetIdWords(inriverEn, "nonsense:thing")).toBe("nonsense:thing");
  });

  it("has the same placeholders in Norwegian as in English", () => {
    const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    const walk = (en: unknown, nb: unknown, path: string) => {
      if (typeof en === "string") expect(placeholders(String(nb)), path).toEqual(placeholders(en));
      else if (Array.isArray(en)) en.forEach((x, i) => walk(x, (nb as unknown[])[i], `${path}.${i}`));
      else if (en && typeof en === "object") for (const k of Object.keys(en)) walk((en as Record<string, unknown>)[k], (nb as Record<string, unknown>)[k], `${path}.${k}`);
    };
    walk(inriverEn, inriverNb, "inriver");
  });
});
