import { createHash } from "node:crypto";

import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createTestDatabase } from "./testing";

/**
 * The TV board's rules on a real schema (D1014): a TV keeps its secret and its code only as SHA-256 hashes, holds a code only while it waits
 * for one to be typed, is a store's from Connect on, and shows one of the five looks in English or Norwegian; it goes with its store, and the
 * person who connected it may leave. Kaizena Flow's own board (D1017) is a TV connected to the platform instead of a store. A link (D1020) is a
 * row made connected whose token is its secret, kept beside its hash. A visit keeps the kind of page it saw last, one of the kinds `landingKind()` gives.
 */

let db: PGlite;
let store: string;
let person: string;

const hex = (c: string) => c.repeat(64);
/** A hash of two hex digits repeated, once the sixteen single digits are taken. */
const pair = (cc: string) => cc.repeat(32);

beforeAll(async () => {
  db = await createTestDatabase();
  store = (await one<{ id: string }>("insert into commerce.stores (slug, name) values ('tv-shop', 'TV shop') returning id")).id;
  person = (await one<{ id: string }>("insert into commerce.accounts (email) values ('tv-person@example.com') returning id")).id;
});

afterAll(async () => {
  await db.close();
});

async function one<T>(sql: string, params: unknown[] = []): Promise<T> {
  const { rows } = await db.query<T>(sql, params);
  return rows[0];
}

const fails = async (sql: string, params: unknown[] = []) => {
  await expect(db.query(sql, params)).rejects.toThrow();
};

const waiting = (secret: string, code: string | null = hex("c"), expires: string | null = "now() + interval '10 minutes'") =>
  db.query(`insert into commerce.tv_screens (secret_hash, code_hash, code_expires_at) values ($1, $2, ${expires ?? "null"})`, [secret, code]);

describe("TV screens (D1014)", () => {
  it("keeps the secret and the code only as SHA-256 hashes, each once", async () => {
    await waiting(hex("a"), hex("b"));
    await fails(`insert into commerce.tv_screens (secret_hash) values ('not-a-hash')`);
    await expect(waiting(hex("d"), "K7F29Q")).rejects.toThrow();
    await expect(waiting(hex("a"), hex("e"))).rejects.toThrow();
    await expect(waiting(hex("f"), hex("b"))).rejects.toThrow();
  });

  it("holds a code only with its end and only while it waits", async () => {
    await expect(waiting(hex("1"), hex("2"), null)).rejects.toThrow();
    await fails(
      `insert into commerce.tv_screens (secret_hash, code_hash, code_expires_at, store_id, connected_at) values ($1, $2, now(), $3, now())`,
      [hex("3"), hex("4"), store],
    );
  });

  it("is a store's from Connect on, with a known look and language", async () => {
    const connect = (secret: string, extra = "", values: unknown[] = []) =>
      db.query(
        `insert into commerce.tv_screens (secret_hash, store_id, connected_at, connected_by${extra ? `, ${extra}` : ""}) values ($1, $2, now(), $3${values.map((_, i) => `, $${i + 4}`).join("")})`,
        [secret, store, person, ...values],
      );
    await connect(hex("5"), "theme, lang, name", ["friday", "nb", "Office"]);
    await expect(connect(hex("6"), "theme", ["neon"])).rejects.toThrow();
    await expect(connect(hex("7"), "lang", ["de"])).rejects.toThrow();
    await expect(connect(hex("8"), "name", ["x".repeat(61)])).rejects.toThrow();
    await fails(`insert into commerce.tv_screens (secret_hash, store_id) values ($1, $2)`, [hex("9"), store]);
  });

  it("goes with its store, and outlives the person who connected it", async () => {
    const leaver = (await one<{ id: string }>("insert into commerce.accounts (email) values ('tv-leaver@example.com') returning id")).id;
    await db.query(`insert into commerce.tv_screens (secret_hash, store_id, connected_at, connected_by) values ($1, $2, now(), $3)`, [hex("0"), store, leaver]);
    await db.query("delete from commerce.accounts where id = $1", [leaver]);
    expect((await one<{ by: string | null }>("select connected_by as by from commerce.tv_screens where secret_hash = $1", [hex("0")])).by).toBeNull();
    // A store is never deleted while it has its other rows, so the rule is read where Postgres keeps it: 'c' is on delete cascade.
    const rule = await one<{ del: string }>(
      `select confdeltype as del from pg_constraint where conname = 'tv_screens_store_id_stores_id_fk' and conrelid = 'commerce.tv_screens'::regclass`,
    );
    expect(rule.del).toBe("c");
  });
});

describe("Kaizena Flow's own board (D1017)", () => {
  it("is the platform's from Connect on, never a store's as well, and holds no code once connected", async () => {
    await db.query(`insert into commerce.tv_screens (secret_hash, platform, connected_at, connected_by) values ($1, true, now(), $2)`, [pair("a1"), person]);
    // The platform's without being connected, or connected to both boards, or still holding a code: refused.
    await fails(`insert into commerce.tv_screens (secret_hash, platform) values ($1, true)`, [pair("a2")]);
    await fails(`insert into commerce.tv_screens (secret_hash, platform, store_id, connected_at) values ($1, true, $2, now())`, [pair("a3"), store]);
    await fails(
      `insert into commerce.tv_screens (secret_hash, platform, connected_at, code_hash, code_expires_at) values ($1, true, now(), $2, now())`,
      [pair("a4"), pair("a5")],
    );
    // A TV waiting for its code is neither's.
    await waiting(pair("a6"), pair("a7"));
    expect((await one<{ platform: boolean }>("select platform from commerce.tv_screens where secret_hash = $1", [pair("a6")])).platform).toBe(false);
  });
});

describe("A link to the board (D1020)", () => {
  const token = (c: string) => `tvl_${c.repeat(43)}`;
  const sha = (value: string) => createHash("sha256").update(value).digest("hex");
  const link = (value: string) =>
    db.query(`insert into commerce.tv_screens (link_token, secret_hash, store_id, connected_at) values ($1, $2, $3, now())`, [value, sha(value), store]);

  it("is a store's or the platform's from the start, its token's SHA-256 its secret", async () => {
    await link(token("A"));
    await db.query(`insert into commerce.tv_screens (link_token, secret_hash, platform, connected_at) values ($1, $2, true, now())`, [token("B"), sha(token("B"))]);
    // Another hash than its token's, a token of another shape, or a link nobody connected: refused.
    await fails(`insert into commerce.tv_screens (link_token, secret_hash, store_id, connected_at) values ($1, $2, $3, now())`, [token("C"), sha(token("D")), store]);
    await fails(`insert into commerce.tv_screens (link_token, secret_hash, store_id, connected_at) values ($1, $2, $3, now())`, ["tvl_short", sha("tvl_short"), store]);
    await fails(`insert into commerce.tv_screens (link_token, secret_hash) values ($1, $2)`, [token("E"), sha(token("E"))]);
    // Each token once.
    await expect(link(token("A"))).rejects.toThrow();
    const kept = await one<{ hash: string }>("select secret_hash as hash from commerce.tv_screens where link_token = $1", [token("A")]);
    expect(kept.hash).toBe(sha(token("A")));
  });
});

describe("The kind of page a visit saw last (D1014)", () => {
  const visit = (kind: string | null, visitor: string) =>
    db.query(
      `insert into commerce.visits (store_id, day, visitor, device, channel, landing_path, last_kind) values ($1, current_date, $2, 'desktop', 'direct', '/', $3)`,
      [store, visitor, kind],
    );

  it("is one of landingKind()'s kinds, or unknown", async () => {
    for (const [i, kind] of ["product", "cart", "checkout", "order", "other", null].entries()) await visit(kind, `${i}`.repeat(24));
    await expect(visit("category", "f".repeat(24))).rejects.toThrow();
  });
});
