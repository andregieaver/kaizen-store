import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { closeDb, db } from "@/db/client";
import { countStatements } from "@/db/statement-count";

import { forgetOwnHosts, storeOfOwnHost } from "./host-store";

type Row = Record<string, unknown>;

/**
 * A store's own domain looked up when the request arrives (bloat review step 2.35): only an active domain answers, with its own store,
 * once a minute per host and instance, and a forgotten host is read again.
 */
const run = Date.now().toString(36);
const primary = `butikk-${run}.kari.example`;
const english = `en-${run}.kari.example`;
const sweden = `se-${run}.lars.example`;
const pending = `venter-${run}.kari.example`;
let kari: { id: string; slug: string };
let ola: { id: string; slug: string };
let lars: { id: string; slug: string };

async function store(slug: string) {
  const [row] = await db().execute<Row>(sql`insert into commerce.stores (slug, name) values (${slug}, 'Store') returning id`);
  return { id: String(row.id), slug };
}

async function domain(storeId: string, hostname: string, fields: { status?: string; primary?: boolean; language?: string; market?: string } = {}) {
  await db().execute(sql`
    insert into commerce.store_domains (store_id, hostname, token, status, is_primary, language, market, activated_at)
    values (${storeId}::uuid, ${hostname}, 'test', ${fields.status ?? "active"}, ${fields.primary ?? false}, ${fields.language ?? null},
            ${fields.market ?? null}, case when ${fields.status ?? "active"} = 'active' then now() end)
  `);
}

beforeAll(async () => {
  kari = await store(`host-kari-${run}`);
  ola = await store(`host-ola-${run}`);
  // A store gives domains to its languages or to its countries, never both (`store_domains_one_kind`).
  lars = await store(`host-lars-${run}`);
  await domain(kari.id, primary, { primary: true });
  await domain(kari.id, english, { language: "en" });
  await domain(lars.id, sweden, { market: "SE" });
  await domain(ola.id, pending, { status: "pending" });
});

beforeEach(() => forgetOwnHosts());

afterAll(async () => {
  await closeDb();
});

describe("a store's own domain, looked up when the request arrives (step 2.35)", () => {
  it("answers an active primary domain with its store", async () => {
    expect(await storeOfOwnHost(primary)).toEqual({ slug: kari.slug, storeId: kari.id, primary: true, primaryHost: primary, language: null, market: null });
  });

  it("answers a language's domain with the store's primary beside it", async () => {
    expect(await storeOfOwnHost(english)).toEqual({ slug: kari.slug, storeId: kari.id, primary: false, primaryHost: primary, language: "en", market: null });
  });

  it("gives a country's domain its market in lower case", async () => {
    expect(await storeOfOwnHost(sweden)).toEqual({ slug: lars.slug, storeId: lars.id, primary: false, primaryHost: null, language: null, market: "se" });
  });

  it("answers nothing for a domain that is not active, or a host no store has", async () => {
    expect(await storeOfOwnHost(pending)).toBeNull();
    expect(await storeOfOwnHost(`ukjent-${run}.example`)).toBeNull();
  });

  it("reads the host as a browser sends it: any case, with a port or a trailing dot", async () => {
    expect((await storeOfOwnHost(`${primary.toUpperCase()}:443`))?.slug).toBe(kari.slug);
    expect((await storeOfOwnHost(`${primary}.`))?.slug).toBe(kari.slug);
  });

  it("asks the database once a minute per host, and again once the hosts are forgotten", async () => {
    expect((await countStatements(() => storeOfOwnHost(primary))).count).toBe(1);
    expect((await countStatements(() => storeOfOwnHost(primary))).count).toBe(0);
    // An unknown host's answer is remembered too: a flood of one unknown name is one read.
    const unknown = `flom-${run}.example`;
    expect((await countStatements(() => storeOfOwnHost(unknown))).count).toBe(1);
    expect((await countStatements(() => storeOfOwnHost(unknown))).count).toBe(0);
    forgetOwnHosts();
    expect((await countStatements(() => storeOfOwnHost(primary))).count).toBe(1);
  });

  it("answers from memory for a removed domain until the hosts are forgotten", async () => {
    const gone = `borte-${run}.kari.example`;
    await domain(kari.id, gone);
    expect((await storeOfOwnHost(gone))?.slug).toBe(kari.slug);
    await db().execute(sql`delete from commerce.store_domains where hostname = ${gone}`);
    expect((await storeOfOwnHost(gone))?.slug).toBe(kari.slug);
    forgetOwnHosts();
    expect(await storeOfOwnHost(gone)).toBeNull();
  });
});
