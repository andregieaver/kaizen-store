import { describe, expect, it, vi } from "vitest";

import type { Market } from "@/lib/markets";
import type { AdventBlock } from "@/lib/page-content";

vi.mock("server-only", () => ({}));

/** The products the catalogue would give, by id; the calendar asks only for the open doors'. */
const asked: string[][] = [];
const card = (id: string, amountMinor: number) => ({
  id,
  title: `Product ${id.slice(0, 2)}`,
  handle: `product-${id.slice(0, 2)}`,
  image: { url: `/${id}.webp`, medium: `/${id}-800.webp`, alt: "" },
  price: { amountMinor, currency: "NOK" },
  priceVaries: false,
  priceOnRequest: false,
});
vi.mock("./catalog", () => ({
  listGridProducts: vi.fn(async (_store: string, _market: Market, filter: { ids: string[] }) => {
    asked.push(filter.ids);
    return filter.ids.map((id) => card(id, 24_900));
  }),
}));
vi.mock("./shop-tiles", () => ({
  tileFacts: vi.fn(async (_store: string, _market: Market, ids: string[]) => ({
    facts: Object.fromEntries(ids.map((id) => [id, { stock: { kind: "in", text: "In stock" }, buy: { variantId: `${id}-v`, rule: { min: 1, max: null, step: 1 }, canBuy: true } }])),
  })),
}));
/** The campaign read, then the 30-day lowest price: what `typedRows()` answers in turn. */
const rows = vi.hoisted(() => ({ answers: [] as unknown[][] }));
vi.mock("./typed-rows", () => ({
  col: new Proxy({}, { get: () => ({}) }),
  typedRows: vi.fn(async () => rows.answers.shift() ?? []),
}));
vi.mock("zod", async (original) => original());
vi.mock("./page-reads", () => ({ publishedPageById: vi.fn() }));
vi.mock("./owned", () => ({ owned: () => "true" }));

const { adventAnswer } = await import("./advent");

const store = { id: "store-1", slug: "shop", timeZone: "Europe/Oslo", quantityPicker: "buttons" } as const;
const market = { code: "NO", slug: "no", locale: "nb-NO", currency: "NOK", priceStyle: {}, lang: "nb", conversion: { factor: 1, step: 1 } } as unknown as Market;
const id = (n: number) => `${String(n).padStart(2, "0")}000000-0000-4000-8000-000000000000`;
const calendar = (campaignOnDoor?: number): AdventBlock => ({
  id: "cal",
  type: "advent",
  title: "",
  text: "",
  doors: Array.from({ length: 24 }, (_, i) => ({ productId: i === 6 ? null : id(i + 1), ...(campaignOnDoor === i + 1 && { campaignId: "c0000000-0000-4000-8000-000000000000" }) })),
});

describe("what a calendar's open doors hold (D928)", () => {
  it("answers the doors up to today's in the store's time zone, and never asks for a door still to come", async () => {
    asked.length = 0;
    // 3 December at 00:30 in Oslo is still 2 December in UTC: door 3 is open where the store is.
    const answer = await adventAnswer(store, market, calendar(), new Date("2026-12-02T23:30:00Z"));
    expect(answer.day).toBe(3);
    expect(Object.keys(answer.doors).sort()).toEqual(["1", "2", "3"]);
    expect(asked).toEqual([[id(1), id(2), id(3)]]);
    expect(answer.next).toBe("2026-12-03T23:00:00.000Z");
    expect(answer.start).toBe("2026-12-01");
  });

  it("opens nothing before the first day, and every door after the last with no next", async () => {
    asked.length = 0;
    const before = await adventAnswer(store, market, calendar(), new Date("2026-11-20T12:00:00Z"));
    expect(before.doors).toEqual({});
    expect(asked).toEqual([]);
    expect(before.next).toBe("2026-11-30T23:00:00.000Z");
    const after = await adventAnswer(store, market, calendar(), new Date("2026-12-27T12:00:00Z"));
    expect(Object.keys(after.doors)).toHaveLength(24);
    expect(after.next).toBeNull();
  });

  it("opens an empty door on a greeting", async () => {
    const answer = await adventAnswer(store, market, calendar(), new Date("2026-12-08T12:00:00Z"));
    expect(answer.doors["7"]).toEqual({ kind: "greeting" });
    expect(answer.doors["8"]).toMatchObject({ kind: "product", href: "/s/shop/no/p/product-08", buy: { canBuy: true } });
  });

  it("tells today's day price only while its campaign runs, against the 30-day lowest price when that is higher", async () => {
    rows.answers = [
      [{ id: "c0000000-0000-4000-8000-000000000000", percent: 25, product_ids: [id(3)], markets: [], starts_at: "2026-12-02T23:00:00Z", ends_at: "2026-12-03T23:00:00Z" }],
      [{ amount_minor: 24_900, lowest: 24_900 }],
    ];
    const answer = await adventAnswer(store, market, calendar(3), new Date("2026-12-03T10:00:00Z"));
    const today = answer.doors["3"];
    expect(today.kind === "product" && today.dayPrice).toMatchObject({ percent: 25, now: "186,75\u00a0kr", ends: "2026-12-03T23:00:00.000Z" });
    expect(today.kind === "product" && today.priced).toBe(true);
    // No campaign running (deleted, switched off or another day): no day price is shown, so none the cart would not charge.
    rows.answers = [[]];
    const none = await adventAnswer(store, market, calendar(3), new Date("2026-12-03T10:00:00Z"));
    expect(none.doors["3"].kind === "product" && none.doors["3"].dayPrice).toBeNull();
    // A past door's day price is never read again.
    rows.answers = [];
    const later = await adventAnswer(store, market, calendar(3), new Date("2026-12-05T10:00:00Z"));
    expect(later.doors["3"].kind === "product" && later.doors["3"].dayPrice).toBeNull();
  });
});
