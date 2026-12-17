import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { EXTENSION_IDS, extensionOn, readExtensionFacts } from "@/lib/extensions";

import { createTestDatabase } from "./testing";

/**
 * Complimentary accounts (D1046), against real Postgres (PGlite): an account an owner of the platform owns (`accounts.platform_admin`)
 * has its stores on the largest plan offered through `commerce.store_plans`, with nothing billed (no price, mode, subscription or trial),
 * whatever its own billing row says; every extension works (`commerce.extension_on()` and the facts the store read carries agree); and the
 * rule follows the role both ways. Kaizena Flow's own account is not one, and anyone else's account is as before.
 */

let db: PGlite;
let counter = 0;

beforeAll(async () => {
  db = await createTestDatabase();
});

afterAll(async () => {
  await db.query("update commerce.platform_settings set extensions_launched_at = null");
  await db.close();
});

async function one<T>(sql: string, params: unknown[] = []): Promise<T> {
  const { rows } = await db.query<T>(sql, params);
  return rows[0];
}

/** A person and a store they made and own, placed in their account. */
async function owner(platformAdmin: boolean): Promise<{ person: string; store: string; organisation: string }> {
  counter += 1;
  const person = (
    await one<{ id: string }>("insert into commerce.accounts (email, name, platform_admin) values ($1, 'Comp', $2) returning id", [`comp-${counter}@example.com`, platformAdmin])
  ).id;
  const store = (await one<{ id: string }>("insert into commerce.stores (slug, name, created_by) values ($1, 'Comp', $2) returning id", [`comp-${counter}`, person])).id;
  await db.query("insert into commerce.store_members (store_id, account_id, role) values ($1, $2, 'owner')", [store, person]);
  const organisation = (await one<{ organisation_id: string }>("select organisation_id from commerce.stores where id = $1", [store])).organisation_id;
  return { person, store, organisation };
}

async function plan(name: string, position: number, active = true): Promise<{ plan: string; price: string }> {
  const id = (await one<{ id: string }>("insert into commerce.plans (name, position, active) values ($1, $2, $3) returning id", [name, position, active])).id;
  const price = (await one<{ id: string }>("insert into commerce.plan_prices (plan_id, currency, interval, amount_minor) values ($1, 'EUR', 'month', 4900) returning id", [id])).id;
  return { plan: id, price };
}

type Plan = {
  plan_id: string | null;
  price_id: string | null;
  mode: string | null;
  subscription_id: string | null;
  status: string | null;
  trial_ends_at: string | null;
  current_period_end: string | null;
  complimentary: boolean;
};
const planOf = (store: string) =>
  one<Plan>(
    "select plan_id, price_id, mode::text, subscription_id, status, trial_ends_at, current_period_end, complimentary from commerce.store_plans where store_id = $1",
    [store],
  );
const complimentary = async (organisation: string) =>
  (await one<{ yes: boolean }>("select commerce.organisation_complimentary($1) as yes", [organisation])).yes;

/** What SQL and TypeScript say for every extension of `store` now. */
async function both(store: string): Promise<{ sql: string[]; ts: string[] }> {
  const sqlOn: string[] = [];
  for (const id of EXTENSION_IDS) {
    if ((await one<{ on: boolean }>("select commerce.extension_on($1, $2) as on", [store, id])).on) sqlOn.push(id);
  }
  const { facts, now } = await one<{ facts: unknown; now: string }>("select commerce.store_extension_facts($1) as facts, now() as now", [store]);
  return { sql: sqlOn, ts: EXTENSION_IDS.filter((id) => extensionOn(readExtensionFacts(facts), id, new Date(now))) };
}

describe("complimentary accounts (D1046)", () => {
  it("puts a platform owner's stores on the largest active plan, billed for nothing, whatever the account's own row says", async () => {
    const small = await plan("Comp small", 700);
    const largest = await plan("Comp largest", 800);
    await plan("Comp retired", 900, false);
    const { store, organisation } = await owner(true);
    expect(await complimentary(organisation)).toBe(true);
    expect(await planOf(store)).toEqual({
      plan_id: largest.plan,
      price_id: null,
      mode: null,
      subscription_id: null,
      status: "active",
      trial_ends_at: null,
      current_period_end: null,
      complimentary: true,
    });
    // A subscription on a smaller plan, or a trial that ended with no plan, changes nothing.
    await db.query(
      "insert into commerce.organisation_billing (organisation_id, plan_id, price_id, mode, subscription_id, status, current_period_end) values ($1, $2, $3, 'test', 'sub_comp', 'active', now() + interval '3 days')",
      [organisation, small.plan, small.price],
    );
    expect(await planOf(store)).toMatchObject({ plan_id: largest.plan, price_id: null, mode: null, subscription_id: null, status: "active" });
    await db.query("update commerce.organisation_billing set plan_id = null, price_id = null, subscription_id = null, status = 'canceled', trial_ends_at = now() - interval '1 day' where organisation_id = $1", [
      organisation,
    ]);
    expect(await planOf(store)).toMatchObject({ plan_id: largest.plan, status: "active", trial_ends_at: null, complimentary: true });
  });

  it("gives every extension after the launch, SQL and TypeScript alike, where someone else's account has none", async () => {
    const comp = await owner(true);
    const other = await owner(false);
    await db.query("update commerce.platform_settings set extensions_launched_at = now() - interval '1 day'");
    try {
      expect(await both(comp.store)).toEqual({ sql: [...EXTENSION_IDS], ts: [...EXTENSION_IDS] });
      expect(await both(other.store)).toEqual({ sql: [], ts: [] });
      expect(await planOf(other.store)).toMatchObject({ status: null, complimentary: false });
    } finally {
      await db.query("update commerce.platform_settings set extensions_launched_at = null");
    }
  });

  it("follows the role: an owner added to the platform's owners gains it, one removed loses it; a member's role counts for nothing", async () => {
    const { person, store, organisation } = await owner(false);
    expect(await complimentary(organisation)).toBe(false);
    await db.query("update commerce.accounts set platform_admin = true where id = $1", [person]);
    expect(await complimentary(organisation)).toBe(true);
    expect((await planOf(store)).complimentary).toBe(true);
    await db.query("update commerce.accounts set platform_admin = false where id = $1", [person]);
    expect(await complimentary(organisation)).toBe(false);
    expect(await planOf(store)).toMatchObject({ status: null, complimentary: false });
    // A platform owner who is only a member of someone else's account does not make it complimentary.
    const admin = await owner(true);
    await db.query("insert into commerce.organisation_members (organisation_id, account_id, role) values ($1, $2, 'member')", [organisation, admin.person]);
    expect(await complimentary(organisation)).toBe(false);
  });

  it("never counts Kaizena Flow's own account as one: it has every extension and is never billed already", async () => {
    const platform = (await one<{ id: string }>("select commerce.platform_organisation() as id")).id;
    const admin = await owner(true);
    await db.query("insert into commerce.organisation_members (organisation_id, account_id, role) values ($1, $2, 'owner') on conflict do nothing", [platform, admin.person]);
    expect(await complimentary(platform)).toBe(false);
    const facts = (await one<{ facts: { platform: boolean; complimentary: boolean } }>("select commerce.organisation_extension_facts($1) as facts", [platform])).facts;
    expect(facts).toMatchObject({ platform: true, complimentary: false });
  });
});
