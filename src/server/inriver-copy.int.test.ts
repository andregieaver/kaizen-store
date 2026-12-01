import { randomBytes } from "node:crypto";

import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { db } from "@/db/client";

process.env.SETTINGS_ENCRYPTION_KEY ??= randomBytes(32).toString("base64");
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));

import type { CopyState } from "@/lib/inriver-copy";
import type { ProductCsvContext } from "@/lib/product-csv";

import type { Membership } from "./auth";
import { depsWith, fakeStorage, seedProducts, type FakeStorage } from "./data-test-support";
import { chooseInriverChannel, connectInriver, proposeInriverMapping, saveInriverMapping } from "./inriver";
import { advanceInriverCopy, inriverCopy, startInriverCopy } from "./inriver-copy";
import { fakeInriver, type FakeInriver } from "./inriver-test-support";
import { makeStore, ownerOf, type Fixture } from "./invoice-test-fixture";
import { csvContextFor } from "./product-data";
import { getEditorContext } from "./products";

type Row = Record<string, unknown>;

/** A made-up key, put together here so secret scanners do not take it for a real one. */
const KEY = ["inriver", "copy", "key", "0123456789abcdef"].join("-");

type Setup = { fx: Fixture; member: Membership; ctx: ProductCsvContext; fake: FakeInriver; storage: FakeStorage; deps: { fetch: typeof fetch; data: ReturnType<typeof depsWith> } };

/** A store connected to the fake inRiver, its webshop channel chosen and the proposed mapping saved, as the owner would from the page. */
async function connected(): Promise<Setup> {
  const fx = await makeStore("pim-copy");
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
