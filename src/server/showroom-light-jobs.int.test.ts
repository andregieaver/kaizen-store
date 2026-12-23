import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { newPageContent, type PageBlock } from "@/lib/page-content";
import type { ShowroomLook } from "@/lib/showroom-choices";

import { makeStore, run, type Fixture } from "./invoice-test-fixture";

/**
 * How a photoreal showroom's light is asked for, handed to the tracer, followed and let go (D1080), through the app's own readers of pages,
 * works and stores and a real database. The bucket is kept in memory, the tracer takes what it is told, and each picture says its size.
 */
const world = vi.hoisted(() => ({ files: new Map<string, string>(), handed: [] as { url: string; body: Record<string, unknown> }[], answer: 202, bucket: true, unread: "" }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {} }));
vi.mock("next/server", () => ({ connection: async () => {}, after: () => {} }));
vi.mock("./replicate-fetch", async (original) => ({
  ...(await original<typeof import("./replicate-fetch")>()),
  safeFetch: async () => ({ ok: true, bytes: new TextEncoder().encode('<svg viewBox="0 0 400 500"></svg>') }),
}));
vi.mock("./page-text-edit", async (original) => {
  const own = await original<typeof import("./page-text-edit")>();
  return {
    ...own,
    livePage: async (page: string) => {
      if (page === world.unread) throw new Error("This page cannot be read.");
      return own.livePage(page);
    },
  };
});
vi.mock("./supabase-admin", () => ({
  secretBucket: (name: string) =>
    world.bucket
      ? {
          createSignedUploadUrl: async (path: string) => ({ data: { signedUrl: `https://project.supabase.example/upload/sign/${name}/${path}?token=t` }, error: null }),
          list: async (key: string) => ({ data: [...world.files.keys()].filter((path) => path.startsWith(`${key}/`)).map((path) => ({ name: path.slice(key.length + 1) })), error: null }),
          download: async (path: string) => ({ data: world.files.has(path) ? new Blob([world.files.get(path)!]) : null, error: null }),
          remove: async (paths: string[]) => {
            for (const path of paths) world.files.delete(path);
            return { data: [], error: null };
          },
        }
      : null,
}));

const { lightPage, lightPageNow, runShowroomLights, startLights } = await import("./showroom-light-jobs");

type Row = Record<string, unknown>;
let shop: Fixture;
let other: Fixture;

const content = (looks: (ShowroomLook | undefined)[]) =>
  JSON.stringify({
    ...newPageContent(),
    title: "Show",
    slug: "show",
    rows: [
      {
        id: "row-1",
        type: "row",
        layout: "1",
        columns: [
          {
            id: "column-1",
            blocks: looks.map((look, i) => ({ id: `showroom-${i}`, type: "showroom", categories: [], tags: [], sort: "newest", limit: 24, title: "", text: "", ...(look ? { look } : {}) }) as PageBlock),
          },
        ],
      },
    ],
  });
async function page(store: Fixture, ...looks: (ShowroomLook | undefined)[]): Promise<string> {
  const [row] = await db().execute<Row>(sql`
    insert into commerce.pages (store_id, type, slug, draft, published, published_at)
    values (${store.storeId}::uuid, 'page', ${`show-${randomUUID().slice(0, 8)}`}, ${content(looks)}::jsonb, ${content(looks)}::jsonb, now()) returning id
  `);
  return String(row.id);
}
const publish = (id: string, ...looks: (ShowroomLook | undefined)[]) => db().execute(sql`update commerce.pages set published = ${content(looks)}::jsonb, updated_at = now() where id = ${id}::uuid`);
/** The page was last published long ago: the job no longer looks at it for that. */
const settled = (id: string) => db().execute(sql`update commerce.pages set updated_at = now() - interval '1 day' where id = ${id}::uuid`);
const lightOf = async (key: string) => (await db().execute<Row>(sql`select * from commerce.showroom_lights where key = ${key}`))[0];
const set = (key: string, values: ReturnType<typeof sql>) => db().execute(sql`update commerce.showroom_lights set ${values} where key = ${key}`);
const done = (key: string) => world.files.set(`${key}/done.json`, JSON.stringify({ seconds: { build: 2.5, sky: 60.2, write: 20 }, errors: {} }));
const some = (n: number) => n.toString(16).padStart(32, "a");
/** Rooms of a store that were begun a while ago, or that wait. */
const begun = (count: number, from: number, store: string | null, hours: number) =>
  db().execute(sql`
    insert into commerce.showroom_lights (key, store_id, status, started_at, done_at)
    select lpad(to_hex(${from}::int + n), 32, 'b'), ${store}::uuid, 'done', now() - make_interval(hours => ${hours}), now() from generate_series(1, ${count}::int) n
  `);

const clear = () => db().execute(sql`delete from commerce.pages where slug like 'show-%' and store_id in (${shop.storeId}::uuid, ${other.storeId}::uuid)`);

/** The store's account has the Showroom extension. */
const extended = ({ storeId }: Fixture) =>
  db().execute(sql`
    insert into commerce.organisation_extensions (organisation_id, extension_id, source, size_id)
    select organisation_id, 'showroom', 'bought', (select id from commerce.extension_sizes where extension_id = 'showroom' order by position limit 1)
      from commerce.stores where id = ${storeId}::uuid
  `);

beforeAll(async () => {
  [shop, other] = [await makeStore("light"), await makeStore("light-other")];
  await extended(shop);
  await extended(other);
});
beforeEach(async () => {
  vi.stubEnv("SHOWROOM_LIGHT_URL", "https://someone--room-light.eu-west.modal.run");
  vi.stubGlobal("fetch", async (url: string, init: { body: string }) => {
    world.handed.push({ url, body: JSON.parse(init.body) as Record<string, unknown> });
    return new Response("{}", { status: world.answer });
  });
  Object.assign(world, { files: new Map(), handed: [], answer: 202, bucket: true, unread: "" });
  await db().execute(sql`delete from commerce.showroom_lights`);
  await clear();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
afterAll(async () => {
  await db().execute(sql`delete from commerce.showroom_lights`);
  await clear();
  await closeDb();
});

describe("asking for a room's light", () => {
  it("is done once for each photoreal room on the page visitors see, and says nothing of the store or its works", async () => {
    const id = await page(shop, { photo: true }, { photo: true, wallColour: "#224466" }, { mood: "evening" }, undefined);
    const keys = await lightPage(id);
    expect(new Set(keys).size).toBe(2);
    const row = await lightOf(keys[0]);
    expect(row).toMatchObject({ store_id: shop.storeId, page_id: id, status: "wanted", tries: 0 });
    expect(Object.keys(row.job as object).sort()).toEqual(["colours", "room"]);
    for (const word of [shop.slug, shop.storeId, "demo", "tote", "Tote", run]) expect(JSON.stringify(row.job)).not.toContain(word);

    // Asked again it is the same room, still in use, and nothing is begun over.
    await set(keys[0], sql`status = 'done', used_at = now() - interval '3 days'`);
    expect(await lightPage(id)).toEqual(keys);
    expect(await lightOf(keys[0])).toMatchObject({ status: "done" });
    const [fresh] = await db().execute<Row>(sql`select count(*)::int as n from commerce.showroom_lights where used_at > now() - interval '1 minute'`);
    expect(fresh.n).toBe(2);
  });

  it("lets go of a light its page no longer has, which stays for the owner who goes back to it", async () => {
    const id = await page(shop, { photo: true });
    const [first] = await lightPage(id);
    await set(first, sql`status = 'done'`);
    await publish(id, { photo: true, walls: "clay" });
    const [second] = await lightPage(id);
    expect(second).not.toBe(first);
    expect((await lightOf(first)).page_id).toBeNull();
    await publish(id, { photo: true });
    expect(await lightPage(id)).toEqual([first]);
    expect(await lightOf(first)).toMatchObject({ status: "done", page_id: id });
    // The ordinary look asks for none, and so does a page that is gone.
    await publish(id, { walls: "clay" });
    expect(await lightPage(id)).toEqual([]);
    expect((await lightOf(first)).page_id).toBeNull();
    expect(await lightPage(randomUUID())).toEqual([]);
  });

  it("asks for a room whatever its owner chose for it", async () => {
    const every: ShowroomLook[] = [{ floor: "oak" }, { floor: "mirror", ceiling: "mirror" }, { garden: true, cornerWest: true, blinds: "vertical" }];
    for (const look of every) expect(await lightPage(await page(shop, { photo: true, ...look })), JSON.stringify(look)).toHaveLength(1);
  });

  it("asks for none where the store's room does not open", async () => {
    const id = await page(other, { photo: true });
    expect(await lightPage(id)).toHaveLength(1);
    // Extensions are sold, and this account has let its showroom go.
    const [{ was }] = await db().execute<Row>(sql`select extensions_launched_at as was from commerce.platform_settings`);
    await db().execute(sql`update commerce.platform_settings set extensions_launched_at = now() - interval '1 day'`);
    try {
      expect(await lightPage(id)).toHaveLength(1);
      await db().execute(sql`delete from commerce.organisation_extensions where extension_id = 'showroom' and organisation_id = (select organisation_id from commerce.stores where id = ${other.storeId}::uuid)`);
      expect(await lightPage(id)).toEqual([]);
    } finally {
      await db().execute(sql`update commerce.platform_settings set extensions_launched_at = ${was as string | null}::timestamptz`);
      await extended(other);
    }
  });
});

describe("having it worked out", () => {
  it("hands the tracer the room with an address for each of its files, and is done when the last of them is there", async () => {
    const id = await page(shop, { photo: true });
    await lightPageNow(id);
    const [{ key }] = await db().execute<Row>(sql`select key from commerce.showroom_lights`);
    expect(world.handed).toHaveLength(1);
    const { url, body } = world.handed[0];
    expect(url).toBe("https://someone--room-light.eu-west.modal.run");
    expect(Object.keys(body).sort()).toEqual(["colours", "room", "to"]);
    const to = body.to as Record<string, string>;
    expect(Object.keys(to)).toHaveLength(14);
    expect(to["sky.webp"]).toBe(`https://project.supabase.example/upload/sign/showroom-light/${key}/sky.webp?token=t`);
    expect(await lightOf(String(key))).toMatchObject({ status: "tracing", tries: 1 });

    // Nothing there yet: it is waited for, and not begun again.
    await runShowroomLights();
    expect(await lightOf(String(key))).toMatchObject({ status: "tracing", tries: 1 });
    expect(world.handed).toHaveLength(1);
    done(String(key));
    expect(await runShowroomLights()).toMatchObject({ done: 1 });
    expect(await lightOf(String(key))).toMatchObject({ status: "done", seconds: 83, job: null, problem: null });
  });

  it("is tried three times, then left, and tried afresh when its room is still there much later", async () => {
    const id = await page(shop, { photo: true });
    await settled(id);
    const [key] = await lightPage(id);
    world.answer = 500;
    for (const status of ["wanted", "wanted", "failed"]) {
      await startLights();
      expect((await lightOf(key)).status).toBe(status);
    }
    expect(world.handed).toHaveLength(3);
    await startLights();
    await lightPage(id);
    expect(world.handed).toHaveLength(3);
    expect(await lightOf(key)).toMatchObject({ status: "failed", tries: 3 });
    await set(key, sql`asked_at = now() - interval '7 hours'`);
    await lightPage(id);
    expect(await lightOf(key)).toMatchObject({ status: "wanted", tries: 0 });
  });

  it("is asked for again when the tracer says it failed, or says nothing for twenty minutes, what was written cleared away first", async () => {
    const id = await page(shop, { photo: true });
    const [key] = await lightPage(id);
    await startLights();
    world.files.set(`${key}/started.json`, "{}").set(`${key}/failed.json`, "{}");
    await runShowroomLights();
    // Begun again in the same round, with the way clear.
    expect(await lightOf(key)).toMatchObject({ status: "tracing", tries: 2 });
    expect([...world.files.keys()]).toEqual([]);
    await set(key, sql`started_at = now() - interval '21 minutes'`);
    await runShowroomLights();
    expect(await lightOf(key)).toMatchObject({ status: "tracing", tries: 3 });
    await set(key, sql`started_at = now() - interval '21 minutes'`);
    await runShowroomLights();
    expect(await lightOf(key)).toMatchObject({ status: "failed", problem: "The tracer did not answer in time." });
  });

  it("keeps the tracer's own word for why it gave a room up, and nothing that is not one", async () => {
    const [key] = await lightPage(await page(shop, { photo: true }));
    await startLights();
    for (const [told, problem] of [
      ['{"problem":"IndexError"}', "The tracer could not work the room out (IndexError)."],
      ['{"problem":"<b>two words</b>"}', "The tracer could not work the room out."],
      ["not json", "The tracer could not work the room out."],
    ]) {
      await set(key, sql`status = 'tracing', tries = 3`);
      world.files.set(`${key}/failed.json`, told);
      await runShowroomLights();
      expect(await lightOf(key)).toMatchObject({ status: "failed", problem });
    }
  });

  it("has an end each day, for one store and for all together", async () => {
    await begun(24, 1000, shop.storeId, 3);
    const rooms = (n: number): ShowroomLook[] => Array.from({ length: n }, (_, i) => ({ photo: true, wallColour: `#22446${i}` }));
    await lightPage(await page(shop, ...rooms(3)));
    await lightPage(await page(other, { photo: true, wallColour: "#884466" }));
    // The store has one left of its twenty-five, and the other store all of its own.
    expect(await startLights()).toBe(2);
    expect(await startLights()).toBe(0);
    const [count] = await db().execute<Row>(sql`select count(*)::int as n from commerce.showroom_lights where store_id = ${shop.storeId}::uuid and status = 'tracing'`);
    expect(count.n).toBe(1);
    // Yesterday's no longer count.
    await db().execute(sql`update commerce.showroom_lights set started_at = now() - interval '25 hours' where status = 'done'`);
    expect(await startLights()).toBe(2);
    await begun(100, 5000, null, 3);
    await lightPage(await page(shop, { photo: true, wallColour: "#118811" }));
    expect(await startLights()).toBe(0);
  });
});

describe("the job of every minute", () => {
  it("finds pages published in the builder, and hangs a page again when it has not looked for a while", async () => {
    const id = await page(shop, { photo: true });
    const plain = await page(shop, { mood: "evening" });
    expect(await runShowroomLights()).toMatchObject({ pages: 1, started: 1 });
    const [{ key }] = await db().execute<Row>(sql`select key from commerce.showroom_lights`);
    await settled(id);
    await settled(plain);
    done(String(key));
    // Nothing new: the page was looked at a moment ago. (At seven minutes past, every photoreal page is.)
    const again = await runShowroomLights();
    if (new Date().getUTCMinutes() !== 7) expect(again).toMatchObject({ done: 1, pages: 0, started: 0 });
    // One of its works is taken off sale; no page is published, and it is seen all the same.
    await set(String(key), sql`used_at = now() - interval '11 minutes'`);
    const taken = await db().execute<Row>(sql`
      update commerce.products set status = 'archived'
       where store_id = ${shop.storeId}::uuid and status = 'active' and id in (select product_id from commerce.product_media where store_id = ${shop.storeId}::uuid and url = '/demo/lamp.svg') returning id
    `);
    expect(taken).toHaveLength(1);
    expect(await runShowroomLights()).toMatchObject({ pages: 1, started: 1 });
    expect((await lightOf(String(key))).page_id).toBeNull();
  });

  it("sees to the other pages when one of them cannot be read", async () => {
    const pages = [await page(shop, { photo: true }), await page(other, { photo: true, walls: "clay" }), await page(shop, { photo: true, wallColour: "#224466" })];
    world.unread = pages[1];
    expect(await runShowroomLights()).toMatchObject({ pages: 2, started: 2 });
    const rows = await db().execute<Row>(sql`select page_id from commerce.showroom_lights`);
    expect(rows.map((row) => row.page_id).sort()).toEqual([pages[0], pages[2]].sort());
  });

  it("drops a light nobody has used for a month, with its files, and no other", async () => {
    const keys = [some(1), some(2), some(3)];
    for (const key of keys) {
      await db().execute(sql`insert into commerce.showroom_lights (key, status, started_at) values (${key}, ${key === keys[2] ? "tracing" : "done"}, now())`);
      world.files.set(`${key}/started.json`, "{}").set(`${key}/sky.webp`, "w");
    }
    await db().execute(sql`update commerce.showroom_lights set used_at = now() - interval '31 days' where key in (${keys[0]}, ${keys[2]})`);
    expect(await runShowroomLights()).toMatchObject({ dropped: 1 });
    expect(await lightOf(keys[0])).toBeUndefined();
    expect([...world.files.keys()].sort()).toEqual([`${keys[1]}/sky.webp`, `${keys[1]}/started.json`, `${keys[2]}/sky.webp`, `${keys[2]}/started.json`]);
  });

  it("does nothing where there is no tracer, or no storage to put a light in", async () => {
    await page(shop, { photo: true });
    vi.stubEnv("SHOWROOM_LIGHT_URL", "");
    expect(await runShowroomLights()).toEqual({ done: 0, pages: 0, started: 0, dropped: 0 });
    await lightPageNow(await page(shop, { photo: true }));
    const [none] = await db().execute<Row>(sql`select count(*)::int as n from commerce.showroom_lights`);
    expect(none.n).toBe(0);
    vi.stubEnv("SHOWROOM_LIGHT_URL", "https://someone--room-light.eu-west.modal.run");
    world.bucket = false;
    expect(await runShowroomLights()).toMatchObject({ started: 0 });
    expect(world.handed).toEqual([]);
  });
});
