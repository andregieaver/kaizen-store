import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createTestDatabase } from "./testing";

/**
 * The Dream Factory drill's stores delete themselves (D936): `commerce.purge_drill_store()` deletes every row of a drill store past its
 * `purge_after`, the store, and its test account and organisation, past the guards that keep rows for ever elsewhere, and only for it.
 */
let db: PGlite;
let counter = 0;

async function one<T>(sql: string, params: unknown[] = []): Promise<T> {
  const { rows } = await db.query<T>(sql, params);
  return rows[0];
}

async function refused(sql: string, params: unknown[], reason: RegExp): Promise<void> {
  await expect(db.query(sql, params)).rejects.toThrow(reason);
}

/** A store as the drill's sign-up leaves it: the test account its owner, an admin for a while, rows in the tables whose guards keep them. */
async function makeDrillStore(due = true): Promise<{ store: string; account: string; admin: string; slug: string; email: string }> {
  counter += 1;
  const stamp = `20261205${String(counter).padStart(4, "0")}`;
  const { id: account } = await one<{ id: string }>("insert into commerce.accounts (email) values ($1) returning id", [`delivered+dream${stamp}@resend.dev`]);
  const { id: admin } = await one<{ id: string }>("insert into commerce.accounts (email, platform_admin) values ($1, true) returning id", [`admin${stamp}@example.com`]);
  const { id: store } = await one<{ id: string }>("insert into commerce.stores (slug, name) values ($1, $2) returning id", [`dream-drill-${stamp}`, `Dream drill ${stamp}`]);
  await db.query("insert into commerce.store_members (store_id, account_id, role) values ($1, $2, 'owner')", [store, account]);
  await db.query("insert into commerce.store_members (store_id, account_id, role, kind, expires_at) values ($1, $2, 'owner', 'staff', now() + interval '1 day')", [store, admin]);
  await db.query(
    `insert into commerce.markets (store_id, code, currency, default_locale, locales, active)
     select $1, code, currency, default_locale, locales, true from commerce.countries where code = 'NO'`,
    [store],
  );
  const { id: product } = await one<{ id: string }>("insert into commerce.products (store_id, handle, tax_code) values ($1, 'mug', 'txcd_99999999') returning id", [store]);
  const { id: variant } = await one<{ id: string }>("insert into commerce.product_variants (store_id, product_id, sku) values ($1, $2, 'MUG') returning id", [store, product]);
  await db.query("select commerce.set_price($1, 'NO', 1000, now() - interval '7 days')", [variant]);
  await db.query("select commerce.set_price($1, 'NO', 900)", [variant]);
  const { id: location } = await one<{ id: string }>("insert into commerce.inventory_locations (store_id, name, country) values ($1, 'Oslo', 'NO') returning id", [store]);
  await db.query("insert into commerce.inventory_levels (store_id, variant_id, location_id, on_hand) values ($1, $2, $3, 4)", [store, variant, location]);
  await db.query("insert into commerce.pages (store_id, type, slug, draft) values ($1, 'page', 'mitt', '{}'::jsonb)", [store]);
  await db.query("insert into commerce.audit_log (store_id, account_id, action, details) values ($1, $2, 'store.self_signup', '{}')", [store, account]);
  await db.query("insert into commerce.ai_usage (store_id, source, provider, model, kind, feature) values ($1, 'platform', 'openai', 'gpt', 'image', 'picture_make')", [store]);
  await db.query("insert into commerce.drill_stores (store_id, account_id, slug, purge_after) values ($1, $2, $3, now() + $4::interval)", [
    store,
    account,
    `dream-drill-${stamp}`,
    due ? "-1 minute" : "14 days",
  ]);
  return { store, account, admin, slug: `dream-drill-${stamp}`, email: `delivered+dream${stamp}@resend.dev` };
}

/** The rows of a store in every table of `commerce` with a `store_id`, read from the catalogue, so a table added later is counted too. */
async function rowsLeft(store: string): Promise<Record<string, number>> {
  const { rows: tables } = await db.query<{ name: string }>(
    `select c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'commerce'
       join pg_attribute a on a.attrelid = c.oid and a.attname = 'store_id' and not a.attisdropped
      where c.relkind in ('r', 'p') and not c.relispartition order by 1`,
  );
  const left: Record<string, number> = {};
  for (const { name } of tables) {
    const { n } = await one<{ n: number }>(`select count(*)::int as n from commerce.${name} where store_id = $1`, [store]);
    if (n > 0) left[name] = n;
  }
  return left;
}

beforeAll(async () => {
  db = await createTestDatabase();
});

afterAll(async () => {
  await db.close();
});

describe("purging a drill store (D936)", () => {
  it("leaves nothing of the store, its test account or its organisation but the drill's record", async () => {
    const { store, account, admin, slug, email } = await makeDrillStore();
    // Its traces outside its own rows: the sign-up's mail, the cache's counts, the drill's result (alone, and beside another drill's).
    await db.query("insert into commerce.email_messages (kind, to_address, subject, html, text) values ('platform.access_confirm', $1, 'Confirm', '', '')", [email]);
    await db.query("insert into commerce.email_messages (kind, to_address, subject, html, text) values ('platform.access_confirm', 'someone@example.com', 'Confirm', '', '')");
    await db.query(
      "insert into commerce.cache_events_daily (day, kind, family, subject, source) values (current_date, 'draw', 'store', $1, 'render'), (current_date, 'draw', 'products', $2, 'render'), (current_date, 'draw', 'store', 'demo', 'render')",
      [slug, store],
    );
    const { id: home } = await one<{ id: string }>("insert into commerce.stores (slug, name) values ($1, 'Home') returning id", [`home-${slug}`]);
    const result = (kind: string, detail: string) => JSON.stringify({ kind, outcome: "passed", detail });
    const { id: alone } = await one<{ id: string }>(
      "insert into commerce.live_drills (store_id, kinds, status, results) values ($1, '{dream_factory}', 'done', jsonb_build_array($2::jsonb)) returning id",
      [home, result("dream_factory", `Store ${slug} made through sign-up.`)],
    );
    const { id: mixed } = await one<{ id: string }>(
      "insert into commerce.live_drills (store_id, kinds, status, results) values ($1, '{agent_eval,dream_factory}', 'done', jsonb_build_array($2::jsonb, $3::jsonb)) returning id",
      [home, result("agent_eval", "14 of 14 cases passed."), result("dream_factory", `Store ${slug} made through sign-up.`)],
    );
    const { id: otherDrill } = await one<{ id: string }>(
      "insert into commerce.live_drills (store_id, kinds, status, results) values ($1, '{dream_factory}', 'done', jsonb_build_array($2::jsonb)) returning id",
      [home, result("dream_factory", "Store dream-drill-other made through sign-up.")],
    );
    const { org } = await one<{ org: string }>("select organisation_id as org from commerce.organisation_members where account_id = $1", [account]);
    expect(org).toBeTruthy();
    const before = await rowsLeft(store);
    for (const table of ["prices", "inventory_movements", "store_members", "audit_log", "pages", "ai_usage"]) expect(before[table], table).toBeGreaterThan(0);
    const { deleted } = await one<{ deleted: number }>("select commerce.purge_drill_store($1) as deleted", [store]);
    expect(deleted).toBeGreaterThan(10);
    expect(await rowsLeft(store)).toEqual({ drill_stores: 1 });
    const after = await one<Record<string, unknown>>(
      `select (select count(*)::int from commerce.stores where id = $1) as stores,
              (select count(*)::int from commerce.accounts where id = $2) as account,
              (select count(*)::int from commerce.organisations where id = $3) as org,
              (select count(*)::int from commerce.accounts where id = $4) as admin,
              (select purged_at is not null from commerce.drill_stores where store_id = $1) as purged`,
      [store, account, org, admin],
    );
    // The admin who asked keeps their account; only the test address goes.
    expect(after).toEqual({ stores: 0, account: 0, org: 0, admin: 1, purged: true });
    const traces = await one<Record<string, unknown>>(
      `select (select array_agg(to_address order by to_address) from commerce.email_messages where to_address in ($1, 'someone@example.com')) as mail,
              (select array_agg(subject order by subject) from commerce.cache_events_daily where subject in ($2, $3, 'demo')) as cache,
              (select count(*)::int from commerce.live_drills where id = $4) as alone,
              (select kinds from commerce.live_drills where id = $5) as mixed_kinds,
              (select results->0->>'kind' from commerce.live_drills where id = $5) as mixed_left,
              (select count(*)::int from commerce.live_drills where id = $6) as other`,
      [email, slug, store, alone, mixed, otherDrill],
    );
    expect(traces).toEqual({ mail: ["someone@example.com"], cache: ["demo"], alone: 0, mixed_kinds: ["agent_eval"], mixed_left: "agent_eval", other: 1 });
    await refused("select commerce.purge_drill_store($1)", [store], /drill_stores\.not_due/);
  });

  it("refuses a store before its time, one that is not a drill's, one with orders and one someone kept", async () => {
    const { store: early } = await makeDrillStore(false);
    await refused("select commerce.purge_drill_store($1)", [early], /drill_stores\.not_due/);
    const { id: plain } = await one<{ id: string }>("insert into commerce.stores (slug, name) values ('not-a-drill', 'Plain') returning id");
    await refused("select commerce.purge_drill_store($1)", [plain], /drill_stores\.not_due/);

    const { store: sold } = await makeDrillStore();
    await db.query(
      `insert into commerce.orders (store_id, number, market_code, currency, locale, email, subtotal_minor, shipping_minor, discount_minor, tax_minor, total_minor, billing_address, shipping_address)
       values ($1, 1001, 'NO', 'NOK', 'nb-NO', 'a@example.com', 1000, 0, 0, 200, 1000, '{}', '{}')`,
      [sold],
    );
    await refused("select commerce.purge_drill_store($1)", [sold], /drill_stores\.has_orders/);

    const { store: kept, admin } = await makeDrillStore();
    await db.query("update commerce.store_members set expires_at = null where store_id = $1 and account_id = $2", [kept, admin]);
    await refused("select commerce.purge_drill_store($1)", [kept], /drill_stores\.kept/);
    expect(await one<{ n: number }>("select count(*)::int as n from commerce.stores where id = any($1::uuid[])", [[early, sold, kept]])).toEqual({ n: 3 });
  });

  it("bends the guards only for a due drill store, and only while its purge runs", async () => {
    const { store: early } = await makeDrillStore(false);
    const { store: due } = await makeDrillStore();
    await db.query("begin");
    await db.query("select set_config('commerce.sandbox_purge', $1, true)", [early]);
    await refused("delete from commerce.prices where store_id = $1", [early], /append-only/);
    await db.query("rollback");
    await refused("delete from commerce.audit_log where store_id = $1", [due], /append-only/);
    await refused("delete from commerce.store_members where store_id = $1", [due], /keep at least one active owner/);
  });
});
