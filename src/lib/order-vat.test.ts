import { describe, expect, it } from "vitest";

import { withoutVat } from "./b2b";
import { orderVatByRate, readShippingParts, shippingWithoutVat, vatRowsWhenMixed } from "./order-vat";

const base = { vatKind: "standard" as const, shippingVatRate: 0.25 };

describe("an order's VAT per rate", () => {
  it("groups the lines' VAT by rate and gives the rest to the shipping's rate", () => {
    const order = {
      ...base,
      taxMinor: 2_000 + 130 + 500,
      lines: [
        { taxRate: 0.25, taxMinor: 1_000 },
        { taxRate: 0.25, taxMinor: 1_000 },
        { taxRate: 0.15, taxMinor: 130 },
        { taxRate: 0, taxMinor: 0 },
      ],
    };
    // Shipping's 500 at 25 %: the standard rate has all of the lines' 2000 and the shipping's 500.
    expect(orderVatByRate(order)).toEqual([
      { rate: 0.25, taxMinor: 2_500 },
      { rate: 0.15, taxMinor: 130 },
    ]);
    expect(orderVatByRate(order).reduce((sum, r) => sum + r.taxMinor, 0)).toBe(order.taxMinor);
  });

  it("is only listed for more than one rate", () => {
    expect(vatRowsWhenMixed({ ...base, taxMinor: 1_000, lines: [{ taxRate: 0.25, taxMinor: 1_000 }] })).toEqual([]);
    expect(vatRowsWhenMixed({ ...base, taxMinor: 1_100, lines: [{ taxRate: 0.25, taxMinor: 1_000 }, { taxRate: 0.15, taxMinor: 100 }] })).toHaveLength(2);
  });

  it("is a rate of nothing for exempt lines and nothing for a reverse-charge order", () => {
    expect(orderVatByRate({ ...base, taxMinor: 0, lines: [{ taxRate: 0, taxMinor: 0 }] })).toEqual([]);
    expect(orderVatByRate({ ...base, vatKind: "reverse_charge", taxMinor: 0, lines: [{ taxRate: 0.19, taxMinor: 0 }] })).toEqual([]);
  });

  it("puts shipping at its own rate when that is not a line's", () => {
    const rows = orderVatByRate({ ...base, shippingVatRate: 0.19, taxMinor: 1_000 + 190, lines: [{ taxRate: 0.07, taxMinor: 1_000 }] });
    expect(rows).toEqual([
      { rate: 0.19, taxMinor: 190 },
      { rate: 0.07, taxMinor: 1_000 },
    ]);
  });
});

describe("a split shipping on the order (D935)", () => {
  const parts = [{ rate: 0.25, grossMinor: 3_000, taxMinor: 600 }, { rate: 0.15, grossMinor: 1_900, taxMinor: 248 }];
  const order = {
    taxMinor: 2_500 + 600 + 600 + 248,
    vatKind: "standard" as const,
    shippingVatRate: 0.25,
    shippingVatParts: parts,
    lines: [{ taxRate: 0.25, taxMinor: 2_500 }, { taxRate: 0.15, taxMinor: 600 }],
  };

  it("puts each part's VAT at its rate, and the rows add up to the order's VAT", () => {
    const rows = orderVatByRate(order);
    expect(rows).toEqual([{ rate: 0.25, taxMinor: 3_100 }, { rate: 0.15, taxMinor: 848 }]);
    expect(rows.reduce((sum, row) => sum + row.taxMinor, 0)).toBe(order.taxMinor);
  });

  it("falls back to the one rate when the parts do not carry the shipping's VAT", () => {
    expect(orderVatByRate({ ...order, taxMinor: order.taxMinor + 1 })).toEqual([{ rate: 0.25, taxMinor: 2_500 + 849 }, { rate: 0.15, taxMinor: 600 }]);
  });

  it("reads only two or more well-formed parts", () => {
    expect(readShippingParts(parts)).toEqual(parts);
    expect(readShippingParts([parts[0]])).toBeNull();
    expect(readShippingParts(null)).toBeNull();
    expect(readShippingParts([{ rate: 1.5, grossMinor: 1, taxMinor: 0 }, parts[1]])).toBeNull();
    expect(readShippingParts([{ rate: 0.25, grossMinor: 1.5, taxMinor: 0 }, parts[1]])).toBeNull();
    expect(readShippingParts("x")).toBeNull();
  });

  it("takes an amount of the shipping without VAT part by part", () => {
    expect(shippingWithoutVat(4_900, order)).toBe(withoutVat(3_000, 0.25) + withoutVat(1_900, 0.15));
    expect(shippingWithoutVat(4_900, { shippingVatRate: 0.25 })).toBe(withoutVat(4_900, 0.25));
    expect(shippingWithoutVat(0, order)).toBe(0);
    // A list price before a discount is divided in the parts' proportions.
    expect(shippingWithoutVat(9_800, order)).toBe(withoutVat(6_000, 0.25) + withoutVat(3_800, 0.15));
  });
});
