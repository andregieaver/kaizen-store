import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";

import { makeStore, membershipOf } from "./trust-fixtures";

vi.mock("server-only", () => ({}));
// 'use cache' needs Next's cache outside a request: run the functions as they are.
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));

const features = await import("./store-features");
const { getStore } = await import("./stores");
const { getEditorContext, emptyProduct, getProductForEdit, saveProduct } = await import("./products");
const { answerFeatureQuestion } = await import("./setup");
const { boardFigures } = await import("./tv-board");

/**
 * Ship goods (D1025): a new store sends goods; the switch is refused while a product is sent by post, and once off a product is a download
 * and `saveProduct()` refuses one sent by post. The setup question keeps it on while a store's demo goods are there.
 */
let store: Awaited<ReturnType<typeof makeStore>>;
const owner = () => membershipOf(store.slug, store.account, "owner");
const fresh = async () => (await getStore(store.slug))!;

beforeAll(async () => {
  store = await makeStore("ship-goods");
});
afterAll(async () => {
  await closeDb();
});

describe("Ship goods (D1025)", () => {
  it("keeps sending when the setup question says downloads while the store's demo goods are there", async () => {
    expect((await fresh()).features).toEqual(["shop", "shipping"]);
    expect((await features.featureFacts(store.id)).physicalProducts).toBeGreaterThan(0);
    expect(await answerFeatureQuestion(await owner(), { sells: ["downloads"], extras: [] }, { confirmed: true })).toMatchObject({ ok: true });
    expect((await fresh()).features).toEqual(["shop", "shipping"]);
  });

  it("is refused off while a product is sent by post, and goes off once none is", async () => {
    const refused = await features.setFeature(await owner(), "shipping", false, { confirmed: true });
    expect(refused).toMatchObject({ ok: false, blockers: [{ path: "/products", text: expect.stringContaining("sent by post") }] });
    await db().execute(sql`update commerce.products set status = 'archived' where store_id = ${store.id}::uuid and kind in ('goods', 'bundle')`);
    expect(await features.setFeature(await owner(), "shipping", false, { confirmed: true })).toMatchObject({ ok: true, features: ["shop"] });
  });

  it("starts a product as a download while it is off, and refuses one sent by post", async () => {
    const s = await fresh();
    const context = await getEditorContext(s);
    expect(context.shippingOn).toBe(false);
    const blank = emptyProduct(context);
    expect(blank.delivery).toBe("digital");
    expect(blank.variants.every((v) => v.delivery === "digital")).toBe(true);
    const title = (input: typeof blank) => ({ ...input, handle: "pattern", translations: input.translations.map((t) => ({ ...t, title: "Pattern" })) });
    const sent = title({ ...blank, delivery: "physical", variants: blank.variants.map((v) => ({ ...v, sku: "PAT-1", delivery: "physical" as const })) });
    expect(await saveProduct(s, context, null, sent)).toMatchObject({ ok: false, problems: [expect.stringContaining("Ship goods is switched off")] });
    const saved = await saveProduct(s, context, null, title({ ...blank, variants: blank.variants.map((v) => ({ ...v, sku: "PAT-2" })) }));
    expect(saved).toMatchObject({ ok: true });
    if (!saved.ok) return;
    expect((await getProductForEdit(s, context, saved.productId))?.variants.map((v) => v.delivery)).toEqual(["digital"]);
  });

  it("leaves the parcels off the TV board while it is off", async () => {
    expect((await boardFigures(await fresh())).pipeline).toBeNull();
  });
});
