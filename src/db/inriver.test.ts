import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { NOT_PERSONAL } from "@/lib/personal-data";
import { COPY_RULES, SECRET_TABLES } from "@/lib/store-copy-rules";
import { STORE_EXPORT_LEFT_OUT } from "@/lib/store-export-scope";

import { createTestDatabase } from "./testing";

/**
 * A store's PIM connection (D925, `docs/pim-inriver.md` 10): the rules the database holds, run against real Postgres (PGlite) with every
 * migration applied. One connection per store; only inRiver's API hosts; a channel is an entity id; a mapping is an object of bounded
 * size; a problem is a stable key, never the PIM's words; the table is private, never copied, and holds no person's data.
 */

let db: PGlite;
let shop: string;

beforeAll(async () => {
  db = await createTestDatabase();
  shop = (await one<{ id: string }>("insert into commerce.stores (slug, name, country) values ('pim-shop', 'PIM', 'SE') returning id")).id;
});

afterAll(async () => {
  await db.close();
});

async function one<T>(sql: string, params: unknown[] = []): Promise<T> {
  const { rows } = await db.query<T>(sql, params);
  return rows[0];
}
const rejects = (sql: string, params: unknown[], pattern: RegExp) => expect(db.query(sql, params)).rejects.toThrow(pattern);
const connect = (host = "apieuw.productmarketingcloud.com") =>
  db.query("insert into commerce.pim_connections (store_id, host, api_key_encrypted, key_hint) values ($1, $2, 'v2.00000000.x.y.z', '…a1b2')", [shop, host]);
const update = (set: string, params: unknown[] = []) => db.query(`update commerce.pim_connections set ${set} where store_id = $1`, [shop, ...params]);

describe("a PIM connection", () => {
  it("reaches only inRiver's API hosts", async () => {
    await rejects("insert into commerce.pim_connections (store_id, host, api_key_encrypted) values ($1, 'evil.example.com', 'x')", [shop], /pim_connections_host/);
    await rejects("insert into commerce.pim_connections (store_id, host, api_key_encrypted) values ($1, 'apieuw.productmarketingcloud.com.evil.example', 'x')", [shop], /pim_connections_host/);
    await connect();
    const row = await one<{ source: string; state: string }>("select source, state from commerce.pim_connections where store_id = $1", [shop]);
    expect(row).toEqual({ source: "inriver", state: "setup" });
  });

  it("is one per store", async () => {
    await expect(connect()).rejects.toThrow(/pim_connections_store_key/);
  });

  it("takes only its PIMs, its states, a channel's id, a mapping object and a problem's key", async () => {
    await rejects("update commerce.pim_connections set source = 'akeneo' where store_id = $1", [shop], /pim_connections_source/);
    await rejects("update commerce.pim_connections set state = 'syncing' where store_id = $1", [shop], /pim_connections_state/);
    await rejects("update commerce.pim_connections set channel_id = 'web shop' where store_id = $1", [shop], /pim_connections_channel/);
    await rejects("update commerce.pim_connections set mapping = '[]'::jsonb where store_id = $1", [shop], /pim_connections_mapping/);
    await rejects("update commerce.pim_connections set problem = 'Unauthorized: key revoked' where store_id = $1", [shop], /pim_connections_problem/);
    await update("channel_id = $2, channel_name = $3, mapping = $4::jsonb, state = 'mapped', problem = 'http_401'", ["123", "Webshop EU", JSON.stringify({ version: 1, rows: [] })]);
    expect((await one<{ state: string }>("select state from commerce.pim_connections where store_id = $1", [shop])).state).toBe("mapped");
  });
});

describe("the PIM connections table", () => {
  it("is private to the server", async () => {
    const row = await one<{ relrowsecurity: boolean }>(
      "select relrowsecurity from pg_class c join pg_namespace s on s.oid = c.relnamespace where s.nspname = 'commerce' and c.relname = 'pim_connections'",
    );
    expect(row.relrowsecurity).toBe(true);
  });

  it("is never copied with a store, holds no person's data, and stays out of the store's file", () => {
    expect(COPY_RULES.pim_connections.group).toBe("never");
    expect(SECRET_TABLES).toContain("pim_connections");
    expect(NOT_PERSONAL.pim_connections).toBeTruthy();
    expect(STORE_EXPORT_LEFT_OUT.pim_connections).toBe("secret");
  });
});
