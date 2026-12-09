import { describe, expect, it } from "vitest";

import { houseMarketIn } from "./house-alternates";
import { showMarket } from "./markets";

/** Kaizena Flow's own store (D484): Norway, in English by its own and Norwegian by choice. */
const norway = showMarket({ code: "no", currency: "nok", defaultLocale: "en-GB" }, {});

describe("the house store in a language of the site (houseMarketIn)", () => {
  it("is its country in that language, for the platform's routes to draw its header and footer in", () => {
    const store = { markets: [norway], localization: { locales: ["en-GB", "nb-NO"], languageChoice: true } };
    expect(houseMarketIn(store, "en")?.locale).toBe("en-GB");
    expect(houseMarketIn(store, "nb")?.locale).toBe("nb-NO");
  });

  it("is the country's own view for a language the store does not offer, and nothing without a market", () => {
    expect(houseMarketIn({ markets: [norway], localization: { locales: ["en-GB"], languageChoice: false } }, "nb")?.locale).toBe("en-GB");
    expect(houseMarketIn({ markets: [], localization: { locales: ["en-GB"], languageChoice: false } }, "en")).toBeNull();
  });
});
