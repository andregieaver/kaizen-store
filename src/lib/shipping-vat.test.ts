import { describe, expect, it } from "vitest";

import { CHOOSABLE_SHIPPING_VAT_RULES, SHIPPING_VAT_RULES, parseShippingVatRule, shippingParts, shippingRate } from "./shipping-vat";
import { platformToolsEn } from "./admin-messages/platform-tools.en";
import { platformToolsNb } from "./admin-messages/platform-tools.nb";
import { vatIncluded } from "./checkout";

const STANDARD = 0.25;

describe("shippingRate", () => {
  it("is the standard rate under the standard rule, whatever the goods", () => {
    for (const goods of [[], [0.25], [0.15], [0.15, 0.25], [0], [0, 0.12]]) {
      expect(shippingRate("standard", goods, STANDARD)).toBe(STANDARD);
    }
  });

  describe("follows_goods", () => {
    it("takes the rate all taxable goods share", () => {
      expect(shippingRate("follows_goods", [0.15], STANDARD)).toBe(0.15);
      expect(shippingRate("follows_goods", [0.15, 0.15, 0.15], STANDARD)).toBe(0.15);
      expect(shippingRate("follows_goods", [0.25, 0.25], STANDARD)).toBe(0.25);
    });

    it("ignores exempt lines when the taxable ones agree", () => {
      expect(shippingRate("follows_goods", [0, 0.15], STANDARD)).toBe(0.15);
      expect(shippingRate("follows_goods", [0.12, 0, 0.12], STANDARD)).toBe(0.12);
    });

    it("takes the standard rate when taxable goods differ", () => {
      expect(shippingRate("follows_goods", [0.15, 0.25], STANDARD)).toBe(STANDARD);
      expect(shippingRate("follows_goods", [0.12, 0.15, 0], 0.2)).toBe(0.2);
    });

    it("is 0 when all the goods are exempt, and the standard rate with no goods lines", () => {
      expect(shippingRate("follows_goods", [0], STANDARD)).toBe(0);
      expect(shippingRate("follows_goods", [0, 0], STANDARD)).toBe(0);
      expect(shippingRate("follows_goods", [], STANDARD)).toBe(STANDARD);
    });
  });

  describe("highest", () => {
    it("takes the highest rate among the goods, never below zero", () => {
      expect(shippingRate("highest", [0.15, 0.25, 0.12], 0.2)).toBe(0.25);
      expect(shippingRate("highest", [0.15], STANDARD)).toBe(0.15);
      expect(shippingRate("highest", [0, 0.12], STANDARD)).toBe(0.12);
      expect(shippingRate("highest", [0], STANDARD)).toBe(0);
      expect(shippingRate("highest", [-0.1], STANDARD)).toBe(0);
    });

    it("can be above the standard rate and takes the standard rate with no goods", () => {
      expect(shippingRate("highest", [0.27], 0.25)).toBe(0.27);
      expect(shippingRate("highest", [], STANDARD)).toBe(STANDARD);
    });
  });
});

describe("the rules", () => {
  it("are four, each with a label, and anything else is standard", () => {
    expect(SHIPPING_VAT_RULES).toEqual(["standard", "follows_goods", "highest", "split"]);
    for (const rule of SHIPPING_VAT_RULES) for (const words of [platformToolsEn, platformToolsNb]) expect(words.vat.shipping.rules[rule].length).toBeGreaterThan(3);
    expect(parseShippingVatRule("highest")).toBe("highest");
    expect(parseShippingVatRule("bogus")).toBe("standard");
    expect(parseShippingVatRule(undefined)).toBe("standard");
  });
});

describe("shippingParts (D935)", () => {
  const sum = (parts: { grossMinor: number }[]) => parts.reduce((total, part) => total + part.grossMinor, 0);

  it("gives one part at shippingRate() under every rule but split", () => {
    const goods = [{ grossMinor: 6000, rate: 0.15 }, { grossMinor: 2000, rate: 0.25 }];
    expect(shippingParts("standard", goods, 0.25, 4900)).toEqual([{ rate: 0.25, grossMinor: 4900 }]);
    expect(shippingParts("follows_goods", goods, 0.25, 4900)).toEqual([{ rate: 0.25, grossMinor: 4900 }]);
    expect(shippingParts("follows_goods", [goods[0]], 0.25, 4900)).toEqual([{ rate: 0.15, grossMinor: 4900 }]);
    expect(shippingParts("highest", goods, 0.2, 4900)).toEqual([{ rate: 0.25, grossMinor: 4900 }]);
  });

  it("splits by the goods' VAT-inclusive value, which keeps the net parts in proportion to the goods' net values", () => {
    // Finland's worked example (vero.fi): food 60 and detergent 20, delivery 12: 9 at the food rate and 3 at the standard rate.
    expect(shippingParts("split", [{ grossMinor: 6000, rate: 0.135 }, { grossMinor: 2000, rate: 0.255 }], 0.255, 1200)).toEqual([
      { rate: 0.135, grossMinor: 900 },
      { rate: 0.255, grossMinor: 300 },
    ]);
    // Net goods 100 at 15 % and 100 at 25 %: gross 115 and 125, shipping 240 gross; the net parts come out equal.
    const parts = shippingParts("split", [{ grossMinor: 11500, rate: 0.15 }, { grossMinor: 12500, rate: 0.25 }], 0.25, 24000);
    expect(parts).toEqual([{ rate: 0.25, grossMinor: 12500 }, { rate: 0.15, grossMinor: 11500 }]);
    const nets = parts.map((part) => part.grossMinor - vatIncluded(part.grossMinor, part.rate));
    expect(nets[0]).toBe(nets[1]);
  });

  it("adds up to the shipping to the minor unit, largest part first, and groups lines of the same rate", () => {
    for (const shipping of [1, 2, 3, 99, 100, 101, 4900, 12345]) {
      const parts = shippingParts("split", [{ grossMinor: 333, rate: 0.12 }, { grossMinor: 333, rate: 0.25 }, { grossMinor: 334, rate: 0.12 }, { grossMinor: 1, rate: 0.06 }], 0.25, shipping);
      expect(sum(parts)).toBe(shipping);
      for (let i = 1; i < parts.length; i++) expect(parts[i - 1].grossMinor).toBeGreaterThanOrEqual(parts[i].grossMinor);
      expect(new Set(parts.map((p) => p.rate)).size).toBe(parts.length);
    }
    // A tie in the remainder goes to the higher rate.
    expect(shippingParts("split", [{ grossMinor: 100, rate: 0.12 }, { grossMinor: 100, rate: 0.25 }], 0.25, 1)).toEqual([{ rate: 0.25, grossMinor: 1 }]);
  });

  it("gives exempt goods an exempt part, and one part when the goods share a rate or there are none", () => {
    expect(shippingParts("split", [{ grossMinor: 5000, rate: 0 }, { grossMinor: 5000, rate: 0.25 }], 0.25, 1000)).toEqual([
      { rate: 0.25, grossMinor: 500 },
      { rate: 0, grossMinor: 500 },
    ]);
    expect(shippingParts("split", [{ grossMinor: 5000, rate: 0 }], 0.25, 1000)).toEqual([{ rate: 0, grossMinor: 1000 }]);
    expect(shippingParts("split", [{ grossMinor: 5000, rate: 0.15 }, { grossMinor: 10, rate: 0.15 }], 0.25, 1000)).toEqual([{ rate: 0.15, grossMinor: 1000 }]);
    expect(shippingParts("split", [], 0.25, 1000)).toEqual([{ rate: 0.25, grossMinor: 1000 }]);
    expect(shippingParts("split", [{ grossMinor: 0, rate: 0.15 }, { grossMinor: -5, rate: 0.06 }], 0.25, 1000)).toEqual([{ rate: 0.25, grossMinor: 1000 }]);
  });

  it("gives free shipping one part at the rate of the most valuable goods", () => {
    expect(shippingParts("split", [{ grossMinor: 100, rate: 0.25 }, { grossMinor: 900, rate: 0.15 }], 0.25, 0)).toEqual([{ rate: 0.15, grossMinor: 0 }]);
  });

  it("is exact for large amounts", () => {
    const parts = shippingParts("split", [{ grossMinor: 9_000_000_000_000, rate: 0.15 }, { grossMinor: 1_000_000_000_000, rate: 0.25 }], 0.25, 999_999_999);
    expect(sum(parts)).toBe(999_999_999);
    expect(parts[0]).toEqual({ rate: 0.15, grossMinor: 899_999_999 });
  });
});

describe("shippingRate under split", () => {
  it("is the goods' common rate, else the standard rate", () => {
    expect(shippingRate("split", [0.15, 0.15], STANDARD)).toBe(0.15);
    expect(shippingRate("split", [0, 0], STANDARD)).toBe(0);
    expect(shippingRate("split", [0.15, 0.25], STANDARD)).toBe(STANDARD);
    expect(shippingRate("split", [], STANDARD)).toBe(STANDARD);
  });
});

describe("the rules a person can choose", () => {
  it("are all four, split included now the invoice carries it (D935)", () => {
    expect(CHOOSABLE_SHIPPING_VAT_RULES).toEqual(["standard", "follows_goods", "highest", "split"]);
  });
});
