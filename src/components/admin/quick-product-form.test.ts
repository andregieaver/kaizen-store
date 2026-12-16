import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { productsEn } from "@/lib/admin-messages/products.en";

import { QuickProductForm } from "./quick-product-form";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }), usePathname: () => "/admin/s/products/new" }));

const form = (countsStock: boolean) =>
  renderToString(
    createElement(QuickProductForm, {
      action: async () => ({ status: "idle" }) as never,
      upload: null,
      markets: [{ code: "NO", name: "Norway", currency: "NOK" }],
      withVat: true,
      demoProducts: 0,
      maker: null,
      countsStock,
      submitLabel: "Save product",
      full: null,
      w: productsEn.quick,
    }),
  );

describe("the quick product form (D941)", () => {
  it("asks how many there are only of a store that sends goods (Ship goods, D1025)", () => {
    expect(form(true)).toContain('name="stock"');
    expect(form(true)).toContain(productsEn.quick.stock);
    expect(form(false)).not.toContain('name="stock"');
    expect(form(false)).not.toContain(productsEn.quick.stock);
  });
});
