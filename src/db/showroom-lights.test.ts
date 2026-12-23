import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createTestDatabase } from "./testing";

/**
 * The lights of photoreal showrooms (D1080), against every migration applied to a real Postgres (PGlite): what a row may say, and that a
 * light outlives its page and its store, for its files are dropped by the job, which must still find them.
 */

let db: PGlite;
const KEY = "0123456789abcdef0123456789abcdef";

beforeAll(async () => {
  db = await createTestDatabase();
});
afterAll(async () => {
  await db.close();
});

const one = async <T>(query: string, values: unknown[] = []) => (await db.query<T>(query, values)).rows[0];
const light = (key: string, store: string | null = null, page: string | null = null) =>
  db.query("insert into commerce.showroom_lights (key, store_id, page_id, job) values ($1, $2, $3, '{}'::jsonb)", [key, store, page]);

describe("a showroom's light", () => {
  it("is asked for once by its key, and says one of four things of itself", async () => {
    await light(KEY);
    expect(await one("select status, tries, used_at is not null as used from commerce.showroom_lights where key = $1", [KEY])).toEqual({ status: "wanted", tries: 0, used: true });
    await expect(light(KEY)).rejects.toThrow(/showroom_lights_pkey/);
    for (const key of ["", "../elsewhere", KEY.toUpperCase(), `${KEY}0`]) await expect(light(key)).rejects.toThrow(/showroom_lights_key/);
    for (const status of ["tracing", "done", "failed"]) await db.query("update commerce.showroom_lights set status = $2 where key = $1", [KEY, status]);
    await expect(db.query("update commerce.showroom_lights set status = 'lost' where key = $1", [KEY])).rejects.toThrow(/showroom_lights_status/);
    await expect(db.query("update commerce.showroom_lights set problem = repeat('a', 201) where key = $1", [KEY])).rejects.toThrow(/showroom_lights_problem/);
  });

  it("stays when its page or its store goes, belonging to none, so its files can still be found and dropped", async () => {
    const { id: store } = await one<{ id: string }>("insert into commerce.stores (slug, name, country) values ('lights', 'Lights', 'NO') returning id");
    const page = await one<{ id: string }>("insert into commerce.pages (store_id, type, slug, draft) values ($1, 'page', 'show', '{}'::jsonb) returning id", [store]);
    const key = KEY.replaceAll("0", "f");
    await light(key, store, page.id);
    await db.query("delete from commerce.pages where id = $1", [page.id]);
    expect(await one("select store_id, page_id from commerce.showroom_lights where key = $1", [key])).toEqual({ store_id: store, page_id: null });
    // "n": set to none when the store's row goes.
    expect(await one("select confdeltype as action from pg_constraint where conname = 'showroom_lights_store_id_stores_id_fk'")).toEqual({ action: "n" });
  });

  it("is read by the server alone", async () => {
    expect(await one("select relrowsecurity as on from pg_class where oid = 'commerce.showroom_lights'::regclass")).toEqual({ on: true });
    expect(await one("select count(*)::int as n from pg_policies where tablename = 'showroom_lights'")).toEqual({ n: 0 });
  });
});
