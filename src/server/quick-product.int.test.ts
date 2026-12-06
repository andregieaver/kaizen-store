import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));
vi.mock("./stripe", () => ({ platformStripe: () => ({}), platformPublishableKey: () => "pk_test_x", platformModes: () => ["test"], WEBHOOK_EVENTS: [] }));
vi.mock("./stripe-keys", () => ({ platformModes: () => ["test"], platformPublishableKey: () => "pk_test_x", platformSecretKey: () => "sk_test_x" }));

const { addQuickProduct, addedProduct } = await import("./quick-product");
const { markDemoContent } = await import("./demo-content");
const { clearLevels, newStore } = await import("./inventory-test-support");
const { adminProductCounts, adminProductPage } = await import("./product-list");
const { inventoryCounts, inventoryPage } = await import("./inventory");
const { archiveDemoProducts, getSetupProgress } = await import("./setup");
const { storeOf } = await import("./product-data");
const { chooseOperator, emptyProduct, getEditorContext } = await import("./products");
const { checkupFindings } = await import("./store-checkup");
const { productsMissingResponsible } = await import("./product-safety");
const { MANUFACTURER_NEEDED } = await import("@/lib/product-input");

/**
 * A first product from the quick form, and the demo products beside it (D941), against the seeded template: the four fields go through
 * the editor's own save, on sale when the store's business is known and a draft when something is missing; a product still as the store
 * got it is labelled demo and counted neither sold out nor low, and one the owner changed warns again.
 */

type Row = Record<string, unknown>;
type TestStore = Awaited<ReturnType<typeof newStore>>;
let store: TestStore;
let bare: TestStore;

const picture = { url: "https://example.com/vase.webp", thumbnailUrl: "https://example.com/vase-480.webp" };
const one = async (query: ReturnType<typeof sql>) => (await db().execute<Row>(query))[0];
/** The store as its pages read it now, with the member who asks. */
const member = async (of: TestStore) => ({ ...of.member, store: (await storeOf(of.storeId))! });
const market = (of: TestStore) => of.member.store.markets[0].code;

beforeAll(async () => {
  store = await newStore("quick");
  bare = await newStore("quick-bare");
  // As a store made for an owner is (`approveAccessRequest()`): what the template brought is marked as its demo content.
  await markDemoContent(store.storeId);
  await markDemoContent(bare.storeId);
  await db().execute(sql`
    update commerce.stores set legal_name = 'Vasemakeriet AS', organisation_number = '999888777', contact_email = 'post@vasemakeriet.example',
      postal_address = 'Storgata 1, 0155 Oslo', country = 'NO'
    where id = ${store.storeId}::uuid
  `);
  await db().execute(sql`update commerce.stores set legal_name = null, postal_address = null where id = ${bare.storeId}::uuid`);
  // Both are as a new store is: Norway its own country, and the template's other countries left active behind Several countries, which
  // is off. Neither the product check nor the database's counts those (D943): a maker in Norway needs nobody else named.
});

afterAll(async () => {
  await closeDb();
});

describe("a first product from the quick form", () => {
  let first: string;

  it("goes on sale with a web address and a SKU from its name, its price, its stock and the store's own business as its maker", async () => {
    const at = await member(store);
    const result = await addQuickProduct(at, { title: "Blå vase", picture, prices: { [market(store)]: "349" }, stock: 7 });
    expect(result).toMatchObject({ ok: true, published: true, waiting: [] });
    if (!result.ok) return;
    first = result.productId;
    const saved = await one(sql`
      select p.handle, p.status, v.sku, o.name as maker,
        (select coalesce(sum(l.on_hand), 0)::int from commerce.inventory_levels l where l.variant_id = v.id) as stock,
        (select count(*)::int from commerce.product_media m where m.product_id = p.id) as pictures
      from commerce.products p
      join commerce.product_variants v on v.product_id = p.id
      left join commerce.economic_operators o on o.id = p.manufacturer_id
      where p.id = ${first}::uuid
    `);
    expect(saved).toMatchObject({ handle: "bla-vase", status: "active", sku: "BLA-VASE", maker: "Vasemakeriet AS", stock: 7, pictures: 1 });
    expect(await addedProduct(at.store, first)).toMatchObject({ title: "Blå vase", handle: "bla-vase", live: true, waiting: [], needsDetails: false });
    // The owner's own, never demo: the wizard counts it and nothing labels it.
    expect((await getSetupProgress(at.store)).counts.ownProducts).toBe(1);
  });

  it("gives a second product of the same name the next free address and SKU, and lists the same business as its maker", async () => {
    const at = await member(store);
    const result = await addQuickProduct(at, { title: "Blå vase", picture, prices: { [market(store)]: "349" }, stock: 1 });
    expect(result).toMatchObject({ ok: true, published: true });
    if (!result.ok) return;
    const saved = await one(sql`
      select p.handle, v.sku, p.manufacturer_id::text as maker from commerce.products p join commerce.product_variants v on v.product_id = p.id where p.id = ${result.productId}::uuid
    `);
    const before = await one(sql`select manufacturer_id::text as maker from commerce.products where id = ${first}::uuid`);
    expect(saved).toMatchObject({ handle: "bla-vase-2", sku: "BLA-VASE-2", maker: before.maker });
  });

  it("is saved as a draft without a picture, and says what it waits for", async () => {
    const at = await member(store);
    const result = await addQuickProduct(at, { title: "Uten bilde", picture: null, prices: { [market(store)]: "99" }, stock: 2 });
    expect(result).toMatchObject({ ok: true, published: false });
    if (!result.ok) return;
    expect(result.waiting.length).toBeGreaterThan(0);
    const added = await addedProduct(at.store, result.productId);
    expect(added).toMatchObject({ live: false, needsDetails: false });
    expect(added?.waiting.join(" ")).toMatch(/picture/i);
  });

  it("is saved as a draft while the store's business details are missing, and names those rather than a manufacturer", async () => {
    const at = await member(bare);
    const result = await addQuickProduct(at, { title: "Rød vase", picture, prices: { [market(bare)]: "349" }, stock: 3 });
    expect(result).toMatchObject({ ok: true, published: false });
    if (!result.ok) return;
    expect(result.waiting).toContain(MANUFACTURER_NEEDED);
    const added = await addedProduct(at.store, result.productId);
    expect(added).toMatchObject({ live: false, needsDetails: true });
    expect(added?.waiting).not.toContain(MANUFACTURER_NEEDED);
    // Never the demo operator a new store's blank product starts with.
    expect(await one(sql`select manufacturer_id from commerce.products where id = ${result.productId}::uuid`)).toMatchObject({ manufacturer_id: null });
  });

  it("is saved as a draft when the store also sells in the EU and its maker is outside it, and says a responsible person is needed", async () => {
    // Several countries on (D178): Sweden, which came with the store, is now one it sells in.
    await db().execute(sql`update commerce.stores set features = array_append(features, 'countries') where id = ${store.storeId}::uuid`);
    try {
      const at = await member(store);
      const result = await addQuickProduct(at, { title: "Grønn vase", picture, prices: { NO: "349", SE: "379" }, stock: 2 });
      expect(result).toMatchObject({ ok: true, published: false });
      if (!result.ok) return;
      expect(result.waiting.join(" ")).toMatch(/responsible person/);
      expect(await addedProduct(at.store, result.productId)).toMatchObject({ live: false, needsDetails: false, waiting: result.waiting });
    } finally {
      await db().execute(sql`update commerce.stores set features = array_remove(features, 'countries') where id = ${store.storeId}::uuid`);
    }
  });

  it("names the products on sale that lack a responsible person once a country that asks for one is sold in (D943)", async () => {
    const missing = async () => (await checkupFindings((await member(store)).store, store.accountId)).find((f) => f.key === "responsible_person");
    // Norway alone: the store's other active countries are not offered, so nothing is asked and nothing found.
    expect((await member(store)).store.markets.map((m) => m.code)).toEqual(["NO"]);
    expect(await one(sql`select commerce.responsible_person_areas(${store.storeId}::uuid, 'NO') as areas`)).toEqual({ areas: [] });
    expect(await missing()).toBeUndefined();
    expect(await productsMissingResponsible(store.storeId, "nb")).toEqual({ total: 0, first: [] });

    await db().execute(sql`update commerce.stores set features = array_append(features, 'countries') where id = ${store.storeId}::uuid`);
    try {
      // The two vases went on sale with a Norwegian maker and nobody else; the demo products name the EU company that came with them.
      expect(await missing()).toMatchObject({ count: 2, page: "/products" });
      // Settings, Countries names them: how many in all, and the first few by name.
      expect(await productsMissingResponsible(store.storeId, "nb")).toMatchObject({ total: 2, first: [{ title: "Blå vase" }, { title: "Blå vase" }] });
      expect((await productsMissingResponsible(store.storeId, "nb", 1)).first).toHaveLength(1);
      const [eu] = await db().execute<Row>(sql`
        select id from commerce.economic_operators where store_id = ${store.storeId}::uuid and commerce.is_established_in('eu', country) order by name limit 1
      `);
      await db().execute(sql`update commerce.products set responsible_person_id = ${String(eu.id)}::uuid where id = ${first}::uuid`);
      expect(await missing()).toMatchObject({ count: 1 });
      // While Sweden is sold in, the publish check refuses to take the responsible person away again.
      await expect(db().execute(sql`update commerce.products set responsible_person_id = null where id = ${first}::uuid`)).rejects.toThrow();
    } finally {
      await db().execute(sql`update commerce.stores set features = array_remove(features, 'countries') where id = ${store.storeId}::uuid`);
      await db().execute(sql`update commerce.products set responsible_person_id = null where id = ${first}::uuid`);
    }
    expect(await missing()).toBeUndefined();
  });

  it("refuses a price that is not a number, and saves nothing", async () => {
    const at = await member(store);
    const before = await one(sql`select count(*)::int as n from commerce.products where store_id = ${store.storeId}::uuid`);
    const result = await addQuickProduct(at, { title: "Feil pris", picture, prices: { [market(store)]: "mye" }, stock: 1 });
    expect(result.ok).toBe(false);
    expect(await one(sql`select count(*)::int as n from commerce.products where store_id = ${store.storeId}::uuid`)).toEqual(before);
  });

  it("answers nothing for another store's product", async () => {
    expect(await addedProduct((await member(bare)).store, first)).toBeNull();
  });
});

describe("a new product's maker (D942)", () => {
  const operator = async (of: TestStore, name: string) =>
    String((await one(sql`select id from commerce.economic_operators where store_id = ${of.storeId}::uuid and name = ${name}`)).id);

  it("is never a company that came with the store: none while the store has no company of its own and no business details", async () => {
    const at = await member(bare);
    const context = await getEditorContext(at.store);
    // The template's maker and responsible person are there, for the demo products that name them.
    expect(context.operators.length).toBeGreaterThanOrEqual(2);
    expect(context.newMaker).toBeNull();
    expect(emptyProduct(context).manufacturer).toBeNull();
  });

  it("is the store's own company: the one its first product made from its business details", async () => {
    const at = await member(store);
    const context = await getEditorContext(at.store);
    expect(context.newMaker).toEqual({ id: await operator(store, "Vasemakeriet AS") });
    expect(emptyProduct(context).manufacturer).toEqual(context.newMaker);
  });

  it("adds the same company once: the business filled in again, word for word, is the company the store has", async () => {
    const id = await operator(store, "Vasemakeriet AS");
    const again = await chooseOperator(store.storeId, {
      new: { name: " vasemakeriet as", postalAddress: "Storgata 1, 0155 Oslo", electronicAddress: "post@vasemakeriet.example", country: "NO" },
    });
    expect(again).toBe(id);
    const kept = await one(sql`select count(*)::int as n from commerce.economic_operators where store_id = ${store.storeId}::uuid and lower(btrim(name)) = 'vasemakeriet as'`);
    expect(kept.n).toBe(1);
  });

  it("is a company the owner added under another name, before any that came with the store", async () => {
    // "Aa" sorts before the template's companies: the order by name never chose it, that it is the store's own does.
    await db().execute(sql`
      insert into commerce.economic_operators (store_id, name, postal_address, electronic_address, country)
      values (${bare.storeId}::uuid, 'Verksted AS', 'Verkstedveien 2, 0155 Oslo', 'post@verksted.example', 'NO')
    `);
    const context = await getEditorContext((await member(bare)).store);
    expect(context.newMaker).toEqual({ id: await operator(bare, "Verksted AS") });
  });

  it("is the template's own company in the template itself, where nothing came with the store", async () => {
    const template = await one(sql`select s.id from commerce.stores s where s.is_template order by s.created_at limit 1`);
    const context = await getEditorContext((await storeOf(String(template.id)))!);
    expect(context.newMaker).toMatchObject({ id: expect.any(String) });
  });
});

describe("the demo products a store came with", () => {
  it("are labelled demo, and counted neither sold out nor low while they are as the store got them", async () => {
    const at = await member(store);
    await clearLevels(store.storeId, "DEMO-TOTE");
    const counts = await adminProductCounts(store.storeId);
    expect(counts.demo).toBe((await getSetupProgress(at.store)).counts.untouchedDemo);
    expect(counts.demo).toBeGreaterThan(0);
    const page = await adminProductPage(at.store, { show: "all", limit: 200 });
    const tote = page.rows.find((row) => row.handle === "demo-handlenett");
    expect(tote).toMatchObject({ demo: true });
    expect((await adminProductPage(at.store, { show: "stock", limit: 200 })).rows.map((row) => row.handle)).not.toContain("demo-handlenett");
    expect(page.rows.find((row) => row.handle === "bla-vase")).toMatchObject({ demo: false });
    const stock = await inventoryPage(at.store, { limit: 200 });
    expect(stock.rows.find((row) => row.sku === "DEMO-TOTE")).toMatchObject({ demo: true });
    expect((await inventoryPage(at.store, { status: "out", limit: 200 })).rows.map((row) => row.sku)).not.toContain("DEMO-TOTE");
    // Home's count and Inventory's are of the same variants: none of them a demo product's.
    const out = (await inventoryCounts(store.storeId)).out;
    expect(out).toBe((await inventoryPage(at.store, { status: "out", limit: 200 })).rows.length);
  });

  it("warn again once the owner has changed one: it is theirs", async () => {
    const at = await member(store);
    const outBefore = (await inventoryCounts(store.storeId)).out;
    const demoBefore = (await adminProductCounts(store.storeId)).demo;
    await db().execute(sql`update commerce.products set updated_at = clock_timestamp() where store_id = ${store.storeId}::uuid and handle = 'demo-handlenett'`);
    expect((await adminProductCounts(store.storeId)).demo).toBe(demoBefore - 1);
    expect((await inventoryCounts(store.storeId)).out).toBe(outBefore + 1);
    expect((await inventoryPage(at.store, { status: "out", limit: 200 })).rows.map((row) => row.sku)).toContain("DEMO-TOTE");
  });

  it("go in one step from Products: the ones labelled demo, never the one the owner changed or their own", async () => {
    const at = await member(store);
    const labelled = (await adminProductCounts(store.storeId)).demo;
    expect(await archiveDemoProducts(at, true)).toBe(labelled);
    expect((await adminProductCounts(store.storeId)).demo).toBe(0);
    const left = await db().execute<Row>(sql`select handle from commerce.products where store_id = ${store.storeId}::uuid and status <> 'archived' order by handle`);
    expect(left.map((row) => row.handle)).toEqual(expect.arrayContaining(["bla-vase", "bla-vase-2", "uten-bilde", "gronn-vase", "demo-handlenett"]));
    expect(left.some((row) => String(row.handle).startsWith("demo-") && row.handle !== "demo-handlenett")).toBe(false);
  });
});
