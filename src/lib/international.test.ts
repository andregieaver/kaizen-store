import { describe, expect, it } from "vitest";

import { INTERNATIONAL, hreflangOf, internationalName, isInternational, regionName } from "./international";
import { toMarket } from "./markets";

describe("the international market (D926)", () => {
  it("is the code XI, whatever its case or padding", () => {
    expect(INTERNATIONAL).toBe("XI");
    expect(isInternational("xi")).toBe(true);
    expect(isInternational("XI ")).toBe(true);
    expect(isInternational("NO")).toBe(false);
    expect(isInternational(null)).toBe(false);
  });

  it("has a name of its own in each language, English where it has none, never the bare code Intl gives", () => {
    expect(internationalName("nb-NO")).toBe("Internasjonalt");
    expect(internationalName("sv")).toBe("Internationellt");
    expect(internationalName("en-GB")).toBe("International");
    expect(internationalName("ja-JP")).toBe("International");
    expect(regionName("XI", "nb-NO")).toBe("Internasjonalt");
    expect(regionName("NO", "nb-NO")).toBe("Norge");
    expect(regionName("se", "en-GB")).toBe("Sweden");
    expect(toMarket({ code: "XI", currency: "EUR", defaultLocale: "en-GB" }).name).toBe("International");
    expect(toMarket({ code: "XI", currency: "EUR", defaultLocale: "en-GB" }).slug).toBe("xi");
  });

  it("is for no country in hreflang: the language alone, where a country's page names its country", () => {
    expect(hreflangOf("en-GB", "XI")).toBe("en");
    expect(hreflangOf("nb-NO", "NO")).toBe("nb-NO");
    expect(hreflangOf("en-GB", "se")).toBe("en-SE");
  });
});
