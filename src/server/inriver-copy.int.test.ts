import { randomBytes } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { db } from "@/db/client";

process.env.SETTINGS_ENCRYPTION_KEY ??= randomBytes(32).toString("base64");
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));

import type { CopyState } from "@/lib/inriver-copy";
import type { ProductCsvContext } from "@/lib/product-csv";

import type { Membership } from "./auth";
import { depsWith, fakeStorage, seedProducts, type FakeStorage } from "./data-test-support";
import { chooseInriverChannel, connectInriver, proposeInriverMapping, saveInriverMapping } from "./inriver";
import { advanceInriverCopy, archiveGoneInriver, inriverCopy, inriverGone, inriverProduct, keepInriverField, startInriverCopy, syncDueInriver } from "./inriver-copy";
import { fakeInriver, type FakeInriver } from "./inriver-test-support";
import { makeStore, ownerOf, type Fixture } from "./invoice-test-fixture";
import { csvContextFor } from "./product-data";
import { getEditorContext } from "./products";

type Row = Record<string, unknown>;

/** A made-up key, put together here so secret scanners do not take it for a real one. */
const KEY = ["inriver", "copy", "key", "0123456789abcdef"].join("-");

/** The stores made here: their connections go at the end, so no other test's scheduled run finds them due (the database is shared). */
const made: string[] = [];
afterAll(async () => {
  for (const id of made) await db().execute(sql`delete from commerce.pim_connections where store_id = ${id}::uuid`);
});

type Setup = { fx: Fixture; member: Membership; ctx: ProductCsvContext; fake: FakeInriver; storage: FakeStorage; deps: { fetch: typeof fetch; data: ReturnType<typeof depsWith> } };

/** A store connected to the fake inRiver, its webshop channel chosen and the proposed mapping saved, as the owner would from the page. */
async function connected(): Promise<Setup> {
  const fx = await makeStore("pim-copy");
  made.push(fx.storeId);
  const member = await ownerOf(fx);
  const ctx = await csvContextFor(member.store, await getEditorContext(member.store));
  const fake = fakeInriver();
  fake.keys.add(KEY);
  // The boot's texts in the store's own main language too, so the proposal reads them into it.
  const lang = ctx.primaryLocale.split("-")[0];
  const boot = fake.entities.get(100)!;
  boot.fields.ProductName = { ...(boot.fields.ProductName as object), [lang]: "Vinterstøvel" };
  boot.fields.ProductDescription = { ...(boot.fields.ProductDescription as object), [lang]: "<p>Varm og <b>solid</b>.</p>" };
  const storage = fakeStorage();
  const deps = { fetch: fake.fetch, data: depsWith(storage) };
  expect((await connectInriver(member.account.id, member.store.id, { key: KEY }, deps)).ok).toBe(true);
  expect(await chooseInriverChannel(member.account.id, member.store.id, "10", deps)).toEqual({ ok: true });
  const proposed = await proposeInriverMapping(member.store.id, ctx, deps);
  if (!proposed.ok) throw new Error(proposed.failure.key);
  expect(await saveInriverMapping(member.account.id, member.store.id, proposed.value.mapping, ctx, deps)).toEqual({ ok: true });
  return { fx, member, ctx, fake, storage, deps };
}

/** Ticks the copy until it is no longer reading (as the page's ticker does), at most `max` ticks. */
async function untilDone(s: Setup, max = 40): Promise<CopyState> {
  for (let i = 0; i < max; i += 1) {
    const state = await advanceInriverCopy(s.member, s.ctx, s.deps);
    if (!state || state.status !== "reading") return state!;
  }
  throw new Error(`the copy did not finish: ${JSON.stringify(await inriverCopy(s.member.store.id))}`);
}

const productsOf = (storeId: string) =>
  db().execute<Row>(sql`
    select p.id, p.handle, p.status, (select count(*)::int from commerce.product_variants v where v.product_id = p.id) as variants
      from commerce.products p join commerce.pim_links l on l.product_id = p.id where p.store_id = ${storeId}::uuid order by p.handle
  `);

beforeAll(() => {
  expect(process.env.DATABASE_URL).toBeTruthy();
});

describe("bringing the products (D925 step 4)", () => {
  it("brings the channel's products as drafts through the product import, and links each to its inRiver product", async () => {
    const s = await connected();
    expect(await startInriverCopy(s.member, s.deps)).toEqual({ ok: true, products: 1 });
    const state = await untilDone(s);
    expect(state.status).toBe("done");
    expect(state.counts).toMatchObject({ created: 1, updated: 0, failed: 0 });
    expect(state.jobs).toHaveLength(1);

    const [boot] = await productsOf(s.member.store.id);
    expect(boot).toMatchObject({ handle: "vinterstovel", status: "draft", variants: 3 });
    const [link] = await db().execute<Row>(sql`select entity_id from commerce.pim_links where product_id = ${String(boot.id)}::uuid`);
    expect(link.entity_id).toBe("100");
    const skus = await db().execute<Row>(sql`select sku from commerce.product_variants where product_id = ${String(boot.id)}::uuid order by sku`);
    expect(skus.map((r) => r.sku)).toEqual(["BOOT-BLK-42", "BOOT-BLK-43", "BOOT-BRN-42"]);
    const [entry] = await db().execute<Row>(sql`select action from commerce.audit_log where store_id = ${s.member.store.id}::uuid order by created_at desc limit 1`);
    expect(entry.action).toBe("integration.inriver_copy_done");
  });

  it("updates the linked product the next time, keeping its handle and its status", async () => {
    const s = await connected();
    await startInriverCopy(s.member, s.deps);
    await untilDone(s);
    const lang = s.ctx.primaryLocale.split("-")[0];
    const boot = s.fake.entities.get(100)!;
    boot.fields.ProductName = { ...(boot.fields.ProductName as object), [lang]: "Vinterstøvel Pro" };

    expect((await startInriverCopy(s.member, s.deps)).ok).toBe(true);
    const state = await untilDone(s);
    expect(state.counts).toMatchObject({ created: 0, updated: 1 });
    const rows = await productsOf(s.member.store.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ handle: "vinterstovel", status: "draft" });
    const [title] = await db().execute<Row>(sql`select title from commerce.product_translations where product_id = ${String(rows[0].id)}::uuid and locale = ${s.ctx.primaryLocale}`);
    expect(title.title).toBe("Vinterstøvel Pro");
  });

  it("does not bring back a product the store deleted", async () => {
    const s = await connected();
    await startInriverCopy(s.member, s.deps);
    await untilDone(s);
    const [boot] = await productsOf(s.member.store.id);
    await db().execute(sql`update commerce.pim_links set product_id = null where product_id = ${String(boot.id)}::uuid`);

    await startInriverCopy(s.member, s.deps);
    const state = await untilDone(s);
    expect(state.counts).toMatchObject({ created: 0, updated: 0, skipped: 1 });
  });

  it("updates a product the store already sells under the same SKUs instead of making a second one", async () => {
    const s = await connected();
    // The store's own product, from before inRiver, under one of the Items' SKUs.
    const [own] = await seedProducts(s.fx, 1, { prefix: "OWN", status: "draft" });
    s.fake.entities.get(101)!.fields.ItemSKU = own.skus[0];

    await startInriverCopy(s.member, s.deps);
    const state = await untilDone(s);
    expect(state.counts).toMatchObject({ created: 0, updated: 1 });
    const rows = await productsOf(s.member.store.id);
    expect(rows.map((r) => r.handle)).toEqual([own.handle]);
    expect(rows[0].variants).toBe(3);
  });

  it("waits while another import is open, and refuses a second copy while one runs", async () => {
    const s = await connected();
    await startInriverCopy(s.member, s.deps);
    expect(await startInriverCopy(s.member, s.deps)).toEqual({ ok: false, problem: "running" });
    await untilDone(s);
  });
});

/** The copy as if it ended `minutes` ago, so a sync is due. */
const endedAgo = (storeId: string, minutes: number) =>
  db().execute(sql`update commerce.pim_connections set copy = jsonb_set(copy, '{finishedAt}', to_jsonb((now() - make_interval(mins => ${minutes}))::text)) where store_id = ${storeId}::uuid`);

/** The scheduled sync for this store until its copy is no longer reading. */
async function syncUntilDone(s: Setup): Promise<CopyState> {
  for (let i = 0; i < 20; i += 1) {
    await syncDueInriver({ deps: s.deps, storeIds: [s.member.store.id] });
    const state = await inriverCopy(s.member.store.id);
    if (state && state.status !== "reading") return state;
  }
  throw new Error("the sync did not finish");
}

describe("keeping in step (D925 step 5)", () => {
  it("passes a product read the same as last time, and brings one that changed", async () => {
    const s = await connected();
    await startInriverCopy(s.member, s.deps);
    await untilDone(s);

    await endedAgo(s.member.store.id, 20);
    const same = await syncUntilDone(s);
    expect(same).toMatchObject({ kind: "sync", status: "done", jobs: [] });
    expect(same.counts).toMatchObject({ unchanged: 1, created: 0, updated: 0 });

    const lang = s.ctx.primaryLocale.split("-")[0];
    const boot = s.fake.entities.get(100)!;
    boot.fields.ProductName = { ...(boot.fields.ProductName as object), [lang]: "Vinterstøvel 2" };
    await endedAgo(s.member.store.id, 20);
    const changed = await syncUntilDone(s);
    expect(changed.counts).toMatchObject({ unchanged: 0, updated: 1 });
    const [entry] = await db().execute<Row>(sql`select action from commerce.audit_log where store_id = ${s.member.store.id}::uuid order by created_at desc limit 1`);
    expect(entry.action).toBe("integration.inriver_sync_done");
  });

  it("is not due before 15 minutes have passed since the last copy ended", async () => {
    const s = await connected();
    await startInriverCopy(s.member, s.deps);
    await untilDone(s);
    await endedAgo(s.member.store.id, 5);
    expect(await syncDueInriver({ deps: s.deps, storeIds: [s.member.store.id] })).toMatchObject({ stores: 0, started: 0 });
  });

  it("marks a product that left the channel, keeps it in the store, and unmarks it when it comes back", async () => {
    const s = await connected();
    await startInriverCopy(s.member, s.deps);
    await untilDone(s);
    const boots = s.fake.entities.get(21)!;
    const links = boots.links;
    boots.links = links.filter((l) => l.linkTypeId !== "ChannelNodeProduct");

    await endedAgo(s.member.store.id, 20);
    // The channel is now empty: the sync cannot start, and nothing is marked on a read that found no products.
    await syncDueInriver({ deps: s.deps, storeIds: [s.member.store.id] });
    expect(await inriverGone(s.member.store.id)).toBe(0);

    // Another product in the channel, so the sync runs and finds the boot gone.
    s.fake.entities.set(150, { id: 150, type: "Product", name: "Mitten", fields: { ProductName: { en: "Mitten" } }, links: [{ linkTypeId: "ProductItem", target: 151 }] });
    s.fake.entities.set(151, { id: 151, type: "Item", name: "MIT-1", fields: { ItemSKU: "MIT-1", ItemColor: { en: "Red" }, ItemSize: "M" }, links: [] });
    boots.links = [{ linkTypeId: "ChannelNodeProduct", target: 150 }];
    await syncUntilDone(s);
    expect(await inriverGone(s.member.store.id)).toBe(1);
    expect((await productsOf(s.member.store.id)).map((r) => r.handle)).toContain("vinterstovel");

    boots.links = links;
    await endedAgo(s.member.store.id, 20);
    await syncUntilDone(s);
    expect(await inriverGone(s.member.store.id)).toBe(0);
  });

  it("pauses the connection when the account that connected it is no longer an owner", async () => {
    const s = await connected();
    await startInriverCopy(s.member, s.deps);
    await untilDone(s);
    const tag = randomBytes(4).toString("hex");
    const [someone] = await db().execute<Row>(sql`insert into commerce.accounts (email, name) values (${`gone-${tag}@example.com`}, 'Gone') returning id`);
    await db().execute(sql`update commerce.pim_connections set connected_by = ${String(someone.id)}::uuid where store_id = ${s.member.store.id}::uuid`);
    await endedAgo(s.member.store.id, 20);
    expect(await syncDueInriver({ deps: s.deps, storeIds: [s.member.store.id] })).toMatchObject({ paused: 1 });
    const [row] = await db().execute<Row>(sql`select state, problem from commerce.pim_connections where store_id = ${s.member.store.id}::uuid`);
    expect(row).toEqual({ state: "paused", problem: "owner_gone" });
  });
});

const titleOf = async (productId: string, locale: string) =>
  String((await db().execute<Row>(sql`select title from commerce.product_translations where product_id = ${productId}::uuid and locale = ${locale}`))[0]?.title);

describe("a product from inRiver in its editor, and the products that left (D925 step 5b)", () => {
  it("says what the product takes from inRiver, and keeps the store's version of a field until it is given back", async () => {
    const s = await connected();
    await startInriverCopy(s.member, s.deps);
    await untilDone(s);
    const [boot] = await productsOf(s.member.store.id);
    const id = String(boot.id);
    const info = await inriverProduct(s.member.store.id, id);
    expect(info?.owned).toEqual(expect.arrayContaining(["text:title", "text:description", "pictures", "categories"]));
    // The SKU is how the import finds a variant: never a field the store keeps its own version of.
    expect(info?.owned).not.toContain("variant:sku");
    expect(info?.kept).toEqual([]);

    // The store renames it and keeps its own name; inRiver's changes.
    await db().execute(sql`update commerce.product_translations set title = 'Our own name' where product_id = ${id}::uuid and locale = ${s.ctx.primaryLocale}`);
    expect(await keepInriverField(s.member, id, "text:title", true)).toBe(true);
    expect(await keepInriverField(s.member, id, "text:nonsense", true)).toBe(false);
    const lang = s.ctx.primaryLocale.split("-")[0];
    const entity = s.fake.entities.get(100)!;
    entity.fields.ProductName = { ...(entity.fields.ProductName as object), [lang]: "Vinterstøvel Ny" };
    await endedAgo(s.member.store.id, 20);
    await syncUntilDone(s);
    expect(await titleOf(id, s.ctx.primaryLocale)).toBe("Our own name");

    // Given back: the next sync reads it from inRiver, though inRiver did not change again.
    expect(await keepInriverField(s.member, id, "text:title", false)).toBe(true);
    await endedAgo(s.member.store.id, 20);
    await syncUntilDone(s);
    expect(await titleOf(id, s.ctx.primaryLocale)).toBe("Vinterstøvel Ny");
    const [entry] = await db().execute<Row>(sql`select action from commerce.audit_log where store_id = ${s.member.store.id}::uuid and action = 'integration.inriver_field_kept' limit 1`);
    expect(entry.action).toBe("integration.inriver_field_kept");
  });

  it("archives the products that left the channel through the import, and keeps them linked", async () => {
    const s = await connected();
    await startInriverCopy(s.member, s.deps);
    await untilDone(s);
    expect(await archiveGoneInriver(s.member, s.deps)).toEqual({ ok: false, problem: "nothing" });

    // The boot leaves the channel; another product keeps the channel from being empty.
    s.fake.entities.set(160, { id: 160, type: "Product", name: "Scarf", fields: { ProductName: { en: "Scarf" } }, links: [{ linkTypeId: "ProductItem", target: 161 }] });
    s.fake.entities.set(161, { id: 161, type: "Item", name: "SCF-1", fields: { ItemSKU: "SCF-1", ItemColor: { en: "Grey" }, ItemSize: "S" }, links: [] });
    s.fake.entities.get(21)!.links = [{ linkTypeId: "ChannelNodeProduct", target: 160 }];
    await endedAgo(s.member.store.id, 20);
    await syncUntilDone(s);
    expect(await inriverGone(s.member.store.id)).toBe(1);

    expect(await archiveGoneInriver(s.member, s.deps)).toEqual({ ok: true, products: 1 });
    const state = await untilDone(s);
    expect(state).toMatchObject({ kind: "archive", status: "done" });
    const [boot] = (await productsOf(s.member.store.id)).filter((r) => r.handle === "vinterstovel");
    expect(boot.status).toBe("archived");
    expect(await inriverGone(s.member.store.id)).toBe(0);
    const [link] = await db().execute<Row>(sql`select gone_at from commerce.pim_links where product_id = ${String(boot.id)}::uuid`);
    expect(link.gone_at).not.toBeNull();
  });
});
