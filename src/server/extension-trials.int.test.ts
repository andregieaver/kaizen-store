import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";

import type { Account } from "./auth";

/**
 * An extension's own trial (D748 step E5): 14 days, once per account per extension, its grace period set with it; only the account's owner,
 * never before extensions are sold, never for Kaizena Flow's own account; and the Extensions page's read of it.
 */

type Row = Record<string, unknown>;

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, refresh: () => {} }));

const extensions = await import("./extensions");

const run = Date.now().toString(36);
let owner: Account;
let stranger: Account;
let organisation: string;

beforeAll(async () => {
  const [request] = await db().execute<Row>(sql`
    insert into commerce.access_requests (email, name, store_name) values (${`trial-${run}@example.com`}, 'Trial', 'Trial shop') returning id`);
  const [store] = await db().execute<Row>(sql`select commerce.approve_access_request(${String(request.id)}::uuid, ${`trial-${run}`}, 'Trial shop', null) as id`);
  const [o] = await db().execute<Row>(sql`
    select a.id, a.email, s.organisation_id from commerce.accounts a, commerce.stores s
     where lower(a.email) = ${`trial-${run}@example.com`} and s.id = ${String(store.id)}::uuid`);
  owner = { id: String(o.id), email: String(o.email), name: "Trial", platformAdmin: false };
  organisation = String(o.organisation_id);
  const [s] = await db().execute<Row>(sql`insert into commerce.accounts (email, name) values (${`stranger-${run}@example.com`}, 'Stranger') returning id, email`);
  stranger = { id: String(s.id), email: String(s.email), name: "Stranger", platformAdmin: false };
});

afterAll(async () => {
  await db().execute(sql`update commerce.platform_settings set extensions_launched_at = null`);
  await db().execute(sql`delete from commerce.organisation_extensions where organisation_id = ${organisation}::uuid`);
  await closeDb();
});

describe("an extension's trial (D748 E5)", () => {
  it("waits for extensions to be sold, and is the account owner's to start", async () => {
    expect(await extensions.startExtensionTrial(owner, organisation, "deals")).toEqual({ ok: false, refusal: "not_launched" });
    await db().execute(sql`update commerce.platform_settings set extensions_launched_at = now() - interval '1 day'`);
    expect(await extensions.startExtensionTrial(stranger, organisation, "deals")).toEqual({ ok: false, refusal: "not_owner" });
  });

  it("runs 14 days with its grace period after, once per account per extension", async () => {
    expect(await extensions.startExtensionTrial(owner, organisation, "deals")).toEqual({ ok: true });
    const [row] = await db().execute<Row>(sql`
      select source, round(extract(epoch from trial_ends_at - now()) / 86400) as trial_days,
             round(extract(epoch from grace_ends_at - trial_ends_at) / 86400) as grace_days, size_id is not null as sized
        from commerce.organisation_extensions where organisation_id = ${organisation}::uuid and extension_id = 'deals'`);
    expect(row).toEqual({ source: "trial", trial_days: "14", grace_days: "14", sized: true });
    expect(await extensions.startExtensionTrial(owner, organisation, "deals")).toEqual({ ok: false, refusal: "had_trial" });
    // Over: read-only, and still no second trial.
    await db().execute(sql`
      update commerce.organisation_extensions set trial_ends_at = now() - interval '30 days', grace_ends_at = now() - interval '16 days'
       where organisation_id = ${organisation}::uuid and extension_id = 'deals'`);
    expect(await extensions.startExtensionTrial(owner, organisation, "deals")).toEqual({ ok: false, refusal: "had_trial" });
  });

  it("never starts for an extension the catalogue does not offer (D1047), and starts the showroom's once it is offered (D1063)", async () => {
    const [row] = await db().execute<Row>(sql`select active from commerce.extensions where id = 'showroom'`);
    expect(row).toEqual({ active: true });
    await db().execute(sql`update commerce.extensions set active = false where id = 'showroom'`);
    try {
      expect(await extensions.startExtensionTrial(owner, organisation, "showroom")).toEqual({ ok: false, refusal: "not_offered" });
      const listed = await extensions.accountExtensions(organisation, "NOK");
      expect(listed.map((e) => e.id)).not.toContain("showroom");
    } finally {
      await db().execute(sql`update commerce.extensions set active = true where id = 'showroom'`);
    }
    expect(await extensions.startExtensionTrial(owner, organisation, "showroom")).toEqual({ ok: true });
    expect((await extensions.accountExtensions(organisation, "NOK")).map((e) => e.id)).toContain("showroom");
    await db().execute(sql`delete from commerce.organisation_extensions where organisation_id = ${organisation}::uuid and extension_id = 'showroom'`);
  });

  it("opens a showroom's room only while the store's account has the extension, and reads a picture's shape and the tags' ids (D1047)", async () => {
    const { showroomFacts } = await import("./showroom");
    const [store] = await db().execute<Row>(sql`select id from commerce.stores where slug = ${`trial-${run}`}`);
    const storeId = String(store.id);
    // Extensions are sold and this account has not got it: the page shows the works as a product grid, and nothing more is read.
    expect(await showroomFacts(storeId, true, [], [])).toEqual({ open: false, shapes: {}, tagIds: {}, sizes: {}, framed: {}, made: {}, sets: [] });
    // A page of Kaizena Flow's own hangs a store's works and asks for no extension.
    expect((await showroomFacts(storeId, false, [], [])).open).toBe(true);

    const picture = `https://example.com/showroom-${run}.jpg`;
    await db().execute(sql`
      insert into commerce.organisation_extensions (organisation_id, extension_id, source, size_id)
      values (${organisation}::uuid, 'showroom', 'bought', (select id from commerce.extension_sizes where extension_id = 'showroom' order by position limit 1))`);
    await db().execute(sql`
      insert into commerce.media (store_id, kind, url, bucket, path, file_name, content_type, width, height)
      values (${storeId}::uuid, 'image', ${picture}, 'media', ${`showroom-${run}.jpg`}, 'work.jpg', 'image/jpeg', 1600, 1200)`);
    try {
      // The account has it: the room opens. A picture in the library has its shape; one that is not is left for the browser to measure.
      expect(await showroomFacts(storeId, true, [picture, "https://example.com/elsewhere.jpg"], [])).toEqual({
        open: true,
        shapes: { [picture]: 1600 / 1200 },
        tagIds: {},
        sizes: {},
        framed: {},
        made: {},
        sets: [],
      });
    } finally {
      await db().execute(sql`delete from commerce.organisation_extensions where organisation_id = ${organisation}::uuid and extension_id = 'showroom'`);
      await db().execute(sql`delete from commerce.media where url = ${picture}`);
    }

    // The tags' ids, in the demo catalogue: a product with one variant is named as its own page names it, one with several is left out.
    const products = await db().execute<Row>(sql`
      select p.id, p.store_id, count(*)::int as variants, min(v.id::text) as variant_id, min(v.sku) as sku
        from commerce.products p
        join commerce.product_variants v on v.store_id = p.store_id and v.product_id = p.id and v.active
       where p.store_id = (select id from commerce.stores where slug = 'demo')
       group by p.id, p.store_id`);
    const single = products.filter((row) => Number(row.variants) === 1);
    expect(single.length).toBeGreaterThan(0);
    expect(products.length).toBeGreaterThan(single.length);
    const demo = String(products[0].store_id);
    const ids = products.map((row) => String(row.id));
    const facts = await showroomFacts(demo, false, [], ids);
    expect(facts.tagIds).toEqual(Object.fromEntries(single.map((row) => [String(row.id), String(row.sku || row.variant_id)])));
    // The demo catalogue's goods have no size of their own: a work hangs by its picture's shape.
    expect(facts.sizes).toEqual({});
    expect(facts.framed).toEqual({});

    // A product's own size and frame (D1050), from the same read: what every variant on sale shares, and nothing where they differ.
    const one = String(single[0].id);
    const several = String(products.find((row) => Number(row.variants) > 1)!.id);
    const size = (product: string, set: ReturnType<typeof sql>, only = sql`true`) =>
      db().execute(sql`update commerce.product_variants v set ${set} where v.store_id = ${demo}::uuid and v.product_id = ${product}::uuid and ${only}`);
    const [{ id: firstId }] = await db().execute<Row>(sql`
      select v.id from commerce.product_variants v where v.store_id = ${demo}::uuid and v.product_id = ${several}::uuid and v.active order by v.sku limit 1`);
    const first = sql`v.id = ${String(firstId)}::uuid`;
    try {
      await size(one, sql`width_mm = 297, height_mm = 420, framed = true`);
      await size(several, sql`width_mm = 500, height_mm = 700, framed = false`);
      let read = await showroomFacts(demo, false, [], ids);
      expect(read.sizes).toEqual({ [one]: { widthMm: 297, heightMm: 420 }, [several]: { widthMm: 500, heightMm: 700 } });
      expect(read.framed).toEqual({ [one]: true, [several]: false });

      // One variant in another size (a print in two sizes): the product states no size, and still that it comes without a frame.
      await size(several, sql`width_mm = 700, height_mm = 1000`, first);
      read = await showroomFacts(demo, false, [], ids);
      expect(read.sizes).toEqual({ [one]: { widthMm: 297, heightMm: 420 } });
      expect(read.framed).toEqual({ [one]: true, [several]: false });

      // One variant that does not say: the product does not say either. A variant that is switched off is not asked.
      await size(several, sql`framed = null`, first);
      expect((await showroomFacts(demo, false, [], ids)).framed).toEqual({ [one]: true });
      await size(several, sql`active = false`, first);
      read = await showroomFacts(demo, false, [], ids);
      expect(read.sizes[several]).toEqual({ widthMm: 500, heightMm: 700 });
      expect(read.framed[several]).toBe(false);
    } finally {
      await size(several, sql`active = true`, first);
      await size(one, sql`width_mm = null, height_mm = null, framed = null`);
      await size(several, sql`width_mm = null, height_mm = null, framed = null`);
    }
  });

  it("is listed on the Extensions page with the account's standing and a price from", async () => {
    const listed = await extensions.accountExtensions(organisation, "NOK");
    expect(listed.find((e) => e.id === "deals")).toMatchObject({ state: "read_only", source: "trial" });
    expect(listed.find((e) => e.id === "work")).toMatchObject({ state: "absent", source: null, priceFrom: { currency: "NOK" } });
  });

  it("is never Kaizena Flow's own account's", async () => {
    const [platform] = await db().execute<Row>(sql`select id from commerce.organisations where platform`);
    const [admin] = await db().execute<Row>(sql`
      select m.account_id from commerce.organisation_members m where m.organisation_id = ${String(platform.id)}::uuid and m.role = 'owner' limit 1`);
    if (!admin) return; // A database whose platform account has no owner member yet.
    const result = await extensions.startExtensionTrial({ ...owner, id: String(admin.account_id) }, String(platform.id), "work");
    expect(result).toEqual({ ok: false, refusal: "platform" });
  });
});
