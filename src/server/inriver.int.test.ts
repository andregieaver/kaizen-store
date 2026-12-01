import { randomBytes } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { db } from "@/db/client";

process.env.SETTINGS_ENCRYPTION_KEY ??= randomBytes(32).toString("base64");

import {
  chooseInriverChannel,
  connectInriver,
  disconnectInriver,
  getInriverConnection,
  inriverCredential,
  listInriverChannels,
  proposeInriverMapping,
  readInriverSample,
  saveInriverChoices,
  saveInriverMapping,
} from "./inriver";
import { context } from "@/lib/product-csv-test-support";

import { FAKE_HOST, fakeInriver, type FakeInriver } from "./inriver-test-support";

type Row = Record<string, unknown>;

/** A made-up key, put together here so secret scanners do not take it for a real one. */
const KEY = ["inriver", "test", "key", "0123456789abcdef"].join("-");

let accountId: string;
/** The product file's context of a store selling in Norwegian, Swedish and English (the page passes the store's own). */
const ctx = context();

beforeAll(async () => {
  const tag = randomBytes(4).toString("hex");
  const [account] = await db().execute<Row>(sql`insert into commerce.accounts (email, name) values (${`pim-${tag}@example.com`}, 'Owner') returning id`);
  accountId = String(account.id);
});

/** The stores made here: their connections go at the end, so no other test's scheduled run finds them due (the database is shared). */
const made: string[] = [];
afterAll(async () => {
  for (const id of made) await db().execute(sql`delete from commerce.pim_connections where store_id = ${id}::uuid`);
});

async function makeStore(): Promise<string> {
  const slug = `pim-${randomBytes(5).toString("hex")}`;
  const [store] = await db().execute<Row>(sql`insert into commerce.stores (slug, name, created_by) values (${slug}, ${slug}, ${accountId}::uuid) returning id`);
  made.push(String(store.id));
  return String(store.id);
}

function inriver(): FakeInriver {
  const fake = fakeInriver();
  fake.keys.add(KEY);
  return fake;
}

async function connected(): Promise<{ storeId: string; fake: FakeInriver }> {
  const storeId = await makeStore();
  const fake = inriver();
  const result = await connectInriver(accountId, storeId, { key: KEY }, { fetch: fake.fetch });
  expect(result.ok).toBe(true);
  return { storeId, fake };
}

const lastAudit = async (storeId: string) =>
  (await db().execute<Row>(sql`select action, details::text as details from commerce.audit_log where store_id = ${storeId}::uuid order by created_at desc limit 1`))[0];

describe("connecting a store to inRiver with one pasted key (D925 step 3)", () => {
  it("finds the host, keeps the key encrypted, and answers the channels to choose among", async () => {
    const storeId = await makeStore();
    const fake = inriver();
    const result = await connectInriver(accountId, storeId, { key: `  X-inRiver-APIKey: ${KEY}\n` }, { fetch: fake.fetch });
    expect(result).toEqual({ ok: true, channels: [{ id: "10", name: "Webshop EU" }, { id: "11", name: "Wholesale" }] });

    expect(await getInriverConnection(storeId)).toMatchObject({ host: FAKE_HOST, keyHint: "…cdef", state: "setup", channelId: null, mapping: null, problem: null });
    const [kept] = await db().execute<Row>(sql`select api_key_encrypted from commerce.pim_connections where store_id = ${storeId}::uuid`);
    expect(String(kept.api_key_encrypted)).toMatch(/^v2\./);
    expect(String(kept.api_key_encrypted)).not.toContain("inriver-test");
    expect(await inriverCredential(storeId)).toEqual({ host: FAKE_HOST, key: KEY });

    const entry = await lastAudit(storeId);
    expect(entry.action).toBe("integration.inriver_connected");
    expect(String(entry.details)).not.toContain(KEY);
    // Only reads, only inRiver's host, only the three routes, the key only in its header.
    expect(fake.calls.every((c) => c.host === FAKE_HOST && ["/api/v1.0.0/model/entitytypes", "/api/v1.0.0/query", "/api/v1.0.1/entities:fetchdata"].includes(c.path))).toBe(true);
    expect(JSON.stringify(fake.calls.map((c) => c.body))).not.toContain(KEY);
  });

  it("says what is wrong, and keeps nothing", async () => {
    const storeId = await makeStore();
    const fake = inriver();
    expect(await connectInriver(accountId, storeId, { key: "short" }, { fetch: fake.fetch })).toEqual({ ok: false, problem: "not_a_key" });
    expect(await connectInriver(accountId, storeId, { key: KEY, host: "evil.example.com" }, { fetch: fake.fetch })).toEqual({ ok: false, problem: "not_a_host" });
    expect(await connectInriver(accountId, storeId, { key: `${KEY}-wrong` }, { fetch: fake.fetch })).toEqual({ ok: false, problem: "refused", failureKey: "http_401" });
    fake.failNext("/api/v1.0.0/model/entitytypes", 503);
    expect(await connectInriver(accountId, storeId, { key: KEY }, { fetch: fake.fetch })).toEqual({ ok: false, problem: "unreachable", failureKey: "http_5xx" });
    fake.types = fake.types.filter((t) => t.id !== "Item");
    expect(await connectInriver(accountId, storeId, { key: KEY }, { fetch: fake.fetch })).toEqual({ ok: false, problem: "model_unexpected" });
    expect(await getInriverConnection(storeId)).toBeNull();
  });

  it("takes an inRiver host given under Customise, as a host or an address", async () => {
    const storeId = await makeStore();
    const fake = inriver();
    const result = await connectInriver(accountId, storeId, { key: KEY, host: `https://${FAKE_HOST}/swagger/ui/index` }, { fetch: fake.fetch });
    expect(result.ok).toBe(true);
  });
});

describe("the webshop channel", () => {
  it("is chosen from the store's inRiver, and an unknown one is refused", async () => {
    const { storeId, fake } = await connected();
    expect(await chooseInriverChannel(accountId, storeId, "99", { fetch: fake.fetch })).toEqual({ ok: false, problem: "unknown_channel" });
    expect(await chooseInriverChannel(accountId, storeId, "10", { fetch: fake.fetch })).toEqual({ ok: true });
    expect(await getInriverConnection(storeId)).toMatchObject({ channelId: "10", channelName: "Webshop EU" });
    expect((await lastAudit(storeId)).action).toBe("integration.inriver_channel_chosen");
  });

  it("bounds what the store reads: the channel's products with their paths, its tree walked once", async () => {
    const { storeId, fake } = await connected();
    await chooseInriverChannel(accountId, storeId, "10", { fetch: fake.fetch });
    const sample = await readInriverSample(storeId, { fetch: fake.fetch });
    expect(sample.ok).toBe(true);
    if (!sample.ok) return;
    expect(sample.value.productCount).toBe(1);
    const [boot] = sample.value.products;
    expect(boot.id).toBe("100");
    expect(boot.variants.map((v) => v.values.ItemSKU)).toEqual(["BOOT-BLK-42", "BOOT-BLK-43", "BOOT-BRN-42"]);
    expect(boot.pictures?.map((p) => p.url)).toEqual(["https://asset.productmarketingcloud.com/api/assetstorage/1", "https://asset.productmarketingcloud.com/api/assetstorage/2"]);
    expect(boot.categories).toEqual([["Shoes", "Boots"]]);
    expect(sample.value.sourceLocales).toEqual(["en", "sv"]);
    expect(sample.value.fields.find((f) => f.id === "ProductDescription")).toMatchObject({ level: "product", type: "html", localized: true });
    expect(sample.value.fields.find((f) => f.id === "ItemPrice")).toMatchObject({ level: "variant", type: "number" });
  });

  it("is every product when none is chosen", async () => {
    const { storeId, fake } = await connected();
    const sample = await readInriverSample(storeId, { fetch: fake.fetch });
    expect(sample.ok && sample.value.productCount).toBe(2);
  });
});

describe("the mapping", () => {
  it("is proposed by code from the sample, never a price, and saved once the owner has seen it", async () => {
    const { storeId, fake } = await connected();
    await chooseInriverChannel(accountId, storeId, "10", { fetch: fake.fetch });
    const proposed = await proposeInriverMapping(storeId, ctx, { fetch: fake.fetch });
    expect(proposed.ok).toBe(true);
    if (!proposed.ok) return;
    const { mapping, proposal, problems } = proposed.value;
    expect(problems).toEqual([]);
    expect(proposal?.prices).toEqual(["ItemPrice"]);
    const target = (source: string) => mapping.rows.find((r) => r.source === source)?.target;
    expect(target("ProductName")).toEqual({ kind: "text", column: "title" });
    expect(target("ItemSKU")).toEqual({ kind: "variant", column: "sku" });
    expect(mapping.rows.filter((r) => r.target.kind === "option").map((r) => r.source)).toEqual(["ItemColor", "ItemSize"]);

    expect(await saveInriverMapping(accountId, storeId, { nonsense: true }, ctx, { fetch: fake.fetch })).toEqual({ ok: false, problem: "not_a_mapping" });
    const noSku = { ...mapping, rows: mapping.rows.filter((r) => r.source !== "ItemSKU") };
    expect(await saveInriverMapping(accountId, storeId, noSku, ctx, { fetch: fake.fetch })).toMatchObject({ ok: false, problem: "mapping_problems", problems: [{ code: "mapping.sku_unmapped" }] });
    expect(await saveInriverMapping(accountId, storeId, mapping, ctx, { fetch: fake.fetch })).toEqual({ ok: true });
    expect(await getInriverConnection(storeId)).toMatchObject({ state: "mapped", mapping });
    expect((await lastAudit(storeId)).action).toBe("integration.inriver_mapping_saved");

    // Shown again, the kept mapping comes back checked, with what it leaves, not a new proposal.
    const again = await proposeInriverMapping(storeId, ctx, { fetch: fake.fetch });
    expect(again.ok && again.value.mapping).toEqual(mapping);
    expect(again.ok && again.value.proposal?.prices).toEqual(["ItemPrice"]);
  });
});

describe("a key that stops working, a new key, and disconnecting", () => {
  it("pauses the connection on a refusal, and a new key on the same host keeps the channel and the mapping", async () => {
    const { storeId, fake } = await connected();
    await chooseInriverChannel(accountId, storeId, "10", { fetch: fake.fetch });
    const proposed = await proposeInriverMapping(storeId, ctx, { fetch: fake.fetch });
    if (proposed.ok) await saveInriverMapping(accountId, storeId, proposed.value.mapping, ctx, { fetch: fake.fetch });

    fake.keys.clear();
    const listed = await listInriverChannels(storeId, { fetch: fake.fetch });
    expect(listed.ok).toBe(false);
    expect(await getInriverConnection(storeId)).toMatchObject({ state: "paused", problem: "http_401" });

    const NEW = `${KEY}-2`;
    fake.keys.add(NEW);
    expect((await connectInriver(accountId, storeId, { key: NEW }, { fetch: fake.fetch })).ok).toBe(true);
    expect(await getInriverConnection(storeId)).toMatchObject({ state: "mapped", problem: null, channelId: "10", keyHint: "…ef-2" });
    expect((await lastAudit(storeId)).action).toBe("integration.inriver_key_replaced");
  });

  it("forgets the key and the mapping", async () => {
    const { storeId } = await connected();
    expect(await disconnectInriver(accountId, storeId)).toBe(true);
    expect(await getInriverConnection(storeId)).toBeNull();
    expect(await inriverCredential(storeId)).toBeNull();
    expect((await lastAudit(storeId)).action).toBe("integration.inriver_disconnected");
    expect(await disconnectInriver(accountId, storeId)).toBe(false);
  });
});

describe("every field, as Lisa chooses it", () => {
  it("sends a field code left unplaced to one of the store's, changes who keeps one, turns pictures off, and refuses a mapping with no SKU", async () => {
    const { storeId, fake } = await connected();
    await chooseInriverChannel(accountId, storeId, "10", { fetch: fake.fetch });
    const choices = {
      ProductName: { target: "text:title", owner: "source" as const },
      ProductDescription: { target: "text:description", owner: "store" as const },
      ProductMaterial: { target: "field:product:material", owner: "source" as const },
      ItemSKU: { target: "variant:sku", owner: "source" as const },
      ItemColor: { target: "option", owner: "source" as const },
      ItemSize: { target: "option", owner: "source" as const },
      ItemPrice: { target: "none", owner: "source" as const },
    };
    expect(await saveInriverChoices(accountId, storeId, { choices, pictures: "off", categories: "source" }, ctx, { fetch: fake.fetch })).toEqual({ ok: true });
    const saved = (await getInriverConnection(storeId))?.mapping;
    expect(saved?.pictures).toBe("off");
    expect(saved?.rows.find((r) => r.source === "ProductMaterial")?.target).toEqual({ kind: "field", entity: "product", name: "material" });
    expect(saved?.rows.find((r) => r.source === "ProductDescription")).toMatchObject({ owner: "store", convert: [{ kind: "html_to_text" }] });
    expect(saved?.rows.some((r) => r.source === "ItemPrice")).toBe(false);
    expect((await lastAudit(storeId)).action).toBe("integration.inriver_mapping_saved");

    const noSku = { ...choices, ItemSKU: { target: "none", owner: "source" as const } };
    expect(await saveInriverChoices(accountId, storeId, { choices: noSku, pictures: "source", categories: "source" }, ctx, { fetch: fake.fetch })).toMatchObject({
      ok: false,
      problem: "mapping_problems",
      problems: [{ code: "mapping.sku_unmapped" }],
    });
    expect((await getInriverConnection(storeId))?.mapping?.pictures).toBe("off");
  });
});
