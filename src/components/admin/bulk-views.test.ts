import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, refresh: () => {} }) }));

import type { BatchSummary } from "@/server/bulk-edit";
import { buildBulkRequest, emptyPanel, fieldWords } from "@/lib/bulk-admin";
import { productsNb } from "@/lib/admin-messages/products.nb";
import { areaTexts } from "@/lib/admin-area";
import { PRODUCTS_WORDS } from "@/lib/admin-words/products";

import { AdminTextScope } from "./admin-text";

import { BulkFailures, BulkResult, RecentBatches } from "./bulk-result";
import { ProductsGrid, type GridRowView } from "./products-grid";
import { ProductsTable, type BulkTools, type ProductRowView } from "./products-bulk";

const html = (element: Parameters<typeof renderToString>[0]) =>
  renderToString(element)
    .replace(/<!-- -->/g, "")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/ /g, " ");

const rows: ProductRowView[] = [
  { id: "p1", title: "Red shirt", status: "active", image: null, variants: 3, digitalVariants: 0, kind: "goods", keepsStock: true, stock: 12, price: { min: 19900, max: 24900, currency: "NOK" } },
  { id: "p2", title: "<b>Gift card</b>", status: "draft", image: null, variants: 1, digitalVariants: 1, kind: "gift_card", keepsStock: false, stock: 0, price: null },
];

const tools: BulkTools = {
  preview: async () => ({ ok: false, problem: "x" }),
  start: async () => ({ ok: false, problem: "x" }),
  next: async () => ({ ok: false, problem: "x" }),
  matching: async () => ({ ids: [], total: 0 }),
  undo: async () => ({ ok: false as const, problem: "x" }),
  terms: [{ id: "c1", name: "Shirts", kind: "category" }],
  markets: [{ code: "NO", name: "Norway", currency: "NOK" }],
};

const summary = (over: Partial<BatchSummary> = {}): BatchSummary => ({
  id: "b1",
  action: "price",
  createdAt: "2026-10-05T10:00:00Z",
  undoneAt: null,
  undoOf: null,
  total: 4,
  processed: 4,
  done: true,
  counts: { products: 4, changed: 2, unchanged: 1, failed: 1 },
  failures: [{ productId: "p9", handle: "old-hat", title: "Old hat", sku: "HAT-1", field: "price:NO", reason: "The price cannot be below 0." }],
  undoable: true,
  ...over,
});

describe("the products list", () => {
  it("says beside a published product that a feature switched off keeps it from shoppers (D178)", () => {
    const hidden: ProductRowView[] = [{ ...rows[0], id: "p3", title: "Massage", hiddenBy: "Appointments" }, { ...rows[1], id: "p4", title: "Draft stay", hiddenBy: "Stays and rentals" }];
    const out = html(createElement(ProductsTable, { slug: "shop", rows: [...rows, ...hidden], archived: false, priceHeader: "Price (Norway)", locale: "en-GB", bulk: null }));
    expect(out).toContain("Not shown: Appointments is off");
    // A draft is not shown anyway: nothing more to say.
    expect(out).not.toContain("Not shown: Stays and rentals is off");
    expect(out.match(/Not shown:/g)).toHaveLength(1);
  });

  it("is the plain list, with no tick boxes, for a member who cannot change products", () => {
    const out = html(createElement(ProductsTable, { slug: "shop", rows, archived: false, priceHeader: "Price (Norway)", locale: "en-GB", bulk: null }));
    expect(out).toContain("<caption");
    expect(out).toContain("Red shirt");
    expect(out).toContain("3 variants");
    expect(out).not.toContain('type="checkbox"');
    expect(out).not.toContain("Choose all");
  });

  it("has a tick box for each product, one to choose the whole page and, when more match than the page shows, one to choose all of them (D834)", () => {
    const out = html(createElement(ProductsTable, { slug: "shop", rows, total: 150, filter: { show: "draft", q: "shirt" }, archived: false, priceHeader: "Price", locale: "en-GB", bulk: tools }));
    expect(out).toContain('aria-label="Choose Red shirt"');
    expect(out).toContain('aria-label="Choose all 2 on this page"');
    expect(out).toContain("Choose all 150 products that match, on every page");
    expect(out).not.toContain("at most 500");
    // Nothing is chosen yet, so no bar.
    expect(out).not.toContain("Bulk actions");
    // Everything on one page: the head's box is all there is to choose.
    const one = html(createElement(ProductsTable, { slug: "shop", rows, archived: false, priceHeader: "Price", locale: "en-GB", bulk: tools }));
    expect(one).not.toContain("on every page");
    expect(html(createElement(ProductsTable, { slug: "shop", rows, total: 900, archived: true, priceHeader: "Price", locale: "en-GB", bulk: tools }))).toMatch(/A bulk action takes at most 500 products at a time. <button[^>]*>Choose all 900 archived products, on every page/);
  });

  it("escapes a title that is markup", () => {
    const out = renderToString(createElement(ProductsTable, { slug: "shop", rows, archived: false, priceHeader: "Price", locale: "en-GB", bulk: tools }));
    expect(out).not.toContain("<b>Gift card</b>");
    expect(out).toContain("&lt;b&gt;Gift card&lt;/b&gt;");
  });

  it("shows prices as money in the product's currency, a range for several, and digital and no-price cases", () => {
    const out = html(createElement(ProductsTable, { slug: "shop", rows, archived: false, priceHeader: "Price", locale: "en-GB", bulk: null }));
    expect(out).toMatch(/199[.,]00/);
    expect(out).toMatch(/249[.,]00/);
    expect(out).toContain("Digital");
    expect(out).toContain("No price");
  });

  it("says a plan or a service keeps no stock, never that it is out of stock, and a shipped product at nought that it is", () => {
    const more: ProductRowView[] = [
      { id: "p5", title: "Pro", status: "active", image: null, variants: 2, digitalVariants: 0, kind: "plan", keepsStock: false, stock: 0, price: null },
      { id: "p6", title: "Consultation", status: "active", image: null, variants: 1, digitalVariants: 0, kind: "goods", keepsStock: false, stock: 0, price: null },
      { id: "p7", title: "Blue shirt", status: "active", image: null, variants: 1, digitalVariants: 0, kind: "goods", keepsStock: true, stock: 0, price: null },
    ];
    const cells = (title: string) => {
      const out = html(createElement(ProductsTable, { slug: "shop", rows: more.filter((row) => row.title === title), archived: false, priceHeader: "Price", locale: "en-GB", bulk: null }));
      return { plan: out.includes(">Plan<"), notKept: out.includes(">Not kept<"), out: out.includes("Out of stock") };
    };
    expect(cells("Pro")).toEqual({ plan: true, notKept: false, out: false });
    expect(cells("Consultation")).toEqual({ plan: false, notKept: true, out: false });
    expect(cells("Blue shirt")).toEqual({ plan: false, notKept: false, out: true });
  });
});

describe("a bulk result", () => {
  it("says how many products were changed, left as they were and failed, with every failure's reason", () => {
    const out = html(createElement(BulkResult, { summary: summary(), undo: async () => ({ ok: false as const, problem: "x" }) }));
    expect(out).toContain("Change price: done");
    expect(out).toContain("4 products: 2 changed, 1 left as they were, 1 failed.");
    expect(out).toContain("Old hat");
    expect(out).toContain("(HAT-1)");
    expect(out).toContain("The price cannot be below 0.");
    expect(out).toContain("Undo this change");
    expect(out).toContain("7 days");
  });

  it("offers no undo once undone or past the seven days", () => {
    expect(html(createElement(BulkResult, { summary: summary({ undoable: false }), undo: async () => ({ ok: false as const, problem: "x" }) }))).not.toContain("Undo this change");
  });

  it("lists failures only when there are some", () => {
    expect(html(createElement(BulkFailures, { failures: [] }))).toBe("");
  });

  it("lists the recent changes, Undo only for one inside the seven days", () => {
    const out = html(
      createElement(RecentBatches, {
        batches: [
          { summary: summary(), when: "5 Oct 2026, 12:00" },
          { summary: summary({ id: "b2", action: "undo", undoable: false, undoneAt: "2026-10-05T11:00:00Z" }), when: "5 Oct 2026, 11:00" },
        ],
        undo: async () => ({ ok: false as const, problem: "x" }),
      }),
    );
    expect(out).toContain("<caption");
    expect(out).toContain("Change price");
    expect(out).toContain("Undo</button>");
    // One Undo in the table and one in the phone's lines (round 45, D743), for the one change still inside the seven days.
    expect(out.match(/Undo<\/button>/g)).toHaveLength(2);
    expect(out).toContain("Change price · ");
    expect(html(createElement(RecentBatches, { batches: [], undo: async () => ({ ok: false as const, problem: "x" }) }))).toContain("No bulk changes yet.");
  });
});

describe("the grid", () => {
  const grid: GridRowView[] = [
    { productId: "p1", variantId: "v1", title: "Red shirt", handle: "red-shirt", options: "M", active: true, cells: { sku: "RS-M", stock: "4", cost: "50,00", prices: { NO: "199,00", SE: "" } } },
    { productId: "p1", variantId: "v2", title: "Red shirt", handle: "red-shirt", options: "L", active: false, cells: { sku: "RS-L", stock: "0", cost: "", prices: { NO: "199,00", SE: "" } } },
  ];
  const gridTools = { preview: async () => ({ ok: false as const, problem: "x" }), apply: async () => ({ ok: false as const, problem: "x" }), undo: async () => ({ ok: false as const, problem: "x" }) };
  const markets = [
    { code: "NO", currency: "NOK" },
    { code: "SE", currency: "SEK" },
  ];

  it("has a row for each variant and a column for SKU, each chosen market's price, stock and cost, every cell labelled", () => {
    const out = html(createElement(ProductsGrid, { rows: grid, markets, mainCurrency: "NOK", tools: gridTools, locale: "en-GB" }));
    expect(out).toContain("<caption");
    expect(out).toContain("Price NO (NOK)");
    expect(out).toContain("Price SE (SEK)");
    expect(out).toContain("Cost (NOK, excl. VAT)");
    expect(out).toContain('aria-label="SKU, Red shirt M"');
    expect(out).toContain('aria-label="Price SE, Red shirt L"');
    expect(out).toContain('value="199,00"');
    expect(out).toContain("Switched off");
  });

  it("holds Review changes until something is edited, and writes nothing from the page", () => {
    const out = html(createElement(ProductsGrid, { rows: grid, markets, mainCurrency: "NOK", tools: gridTools, locale: "en-GB" }));
    expect(out).toMatch(/<button type="button" disabled=""[^>]*>Review changes<\/button>/);
    expect(out).not.toContain("Apply");
    expect(out).toContain("a price changes only through the price history");
  });
});

describe("in Norwegian (D312 A5)", () => {
  it("draws the list and a bulk result in the catalogue's words", () => {
    const nb = (child: ReturnType<typeof createElement>) => html(createElement(AdminTextScope, { texts: areaTexts("nb", { products: PRODUCTS_WORDS }) } as Parameters<typeof AdminTextScope>[0], child));
    const list = nb(createElement(ProductsTable, { slug: "shop", rows, archived: false, priceHeader: "Pris (Norge)", locale: "nb-NO", bulk: tools }));
    expect(list).toContain("Publisert");
    expect(list).toContain("Utkast");
    expect(list).toContain("3 varianter");
    expect(list).not.toContain("Published");
    const result = nb(createElement(BulkResult, { summary: summary(), undo: tools.undo }));
    expect(result).toContain("Endre pris: ferdig");
    expect(result).toContain("4 produkter: 2 endret, 1 latt være, 1 mislyktes.");
    expect(result).toContain("Old hat");
    expect(result).toContain("pris (no)");
  });

  it("gives the lib's problems in the words it is handed, English by default", () => {
    const form = { ...emptyPanel("NO"), mode: "amount" as const, markets: ["NO", "SE"] };
    expect(buildBulkRequest("price", form, ["p1"], [])).toEqual({ ok: false, problem: "Write an amount for NO, SE: an amount is never applied across currencies." });
    expect(buildBulkRequest("price", form, ["p1"], [], productsNb.bulkLib)).toEqual({ ok: false, problem: "Skriv et beløp for NO, SE: et beløp brukes aldri på tvers av valutaer." });
    expect(fieldWords("sku", productsNb.bulkLib)).toBe("Varenummer");
  });
});
