import { sql } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";

import { db } from "@/db/client";

type Row = Record<string, unknown>;

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));

const { purgeDrillStores } = await import("./live-drills");

/**
 * The drill stores' own clean-up (D936), against the database: a due drill store is purged, its test-mode Stripe accounts kept on its
 * record, and on the next run its Storage folders emptied and those accounts closed, each retried until it is done; a store with a live
 * Stripe account is kept for a person. Storage, Stripe and Auth are stand-ins that record what they were asked. Other files' rows share the
 * database, so every assertion names this run's stores.
 */
const run = Date.now().toString(36);
const one = async (query: ReturnType<typeof sql>): Promise<Row | undefined> => (await db().execute<Row>(query))[0];

async function drillStore(name: string, stripe: { mode: "test" | "live"; id: string }[]): Promise<string> {
  const email = `delivered+dream${Date.now()}${Math.floor(Math.random() * 1000)}@resend.dev`;
  const account = await one(sql`insert into commerce.accounts (email) values (${email}) returning id`);
  const store = await one(sql`insert into commerce.stores (slug, name) values (${`dream-drill-${name}-${run}`}, ${name}) returning id`);
  const storeId = String(store!.id);
  await db().execute(sql`insert into commerce.store_members (store_id, account_id, role) values (${storeId}::uuid, ${account!.id}::uuid, 'owner')`);
  for (const s of stripe) {
    await db().execute(sql`insert into commerce.stripe_accounts (store_id, mode, account_id) values (${storeId}::uuid, ${s.mode}::commerce.payment_mode, ${s.id})`);
  }
  await db().execute(sql`
    insert into commerce.drill_stores (store_id, account_id, slug, purge_after)
    values (${storeId}::uuid, ${account!.id}::uuid, ${`dream-drill-${name}-${run}`}, now() - interval '1 minute')
  `);
  return storeId;
}

const record = (storeId: string) =>
  one(sql`
    select purged_at is not null as purged, files_removed_at is not null as files, stripe_account_ids as stripe, stripe_closed_at is not null as closed,
           (select count(*)::int from commerce.stores where id = ${storeId}::uuid) as store
      from commerce.drill_stores where store_id = ${storeId}::uuid
  `);

const kept: string[] = [];

// The store kept for a person goes when the file is done, through the purge itself, so other files' budgets never meet it.
afterAll(async () => {
  for (const storeId of kept) {
    await db().execute(sql`delete from commerce.stripe_accounts where store_id = ${storeId}::uuid`);
    await db().execute(sql`update commerce.drill_stores set purge_after = now() - interval '1 minute' where store_id = ${storeId}::uuid`);
    await db().execute(sql`select commerce.purge_drill_store(${storeId}::uuid)`);
  }
});

describe("drill stores delete themselves (D936)", () => {
  it("purges a due store, then empties its folders and closes its test Stripe account, retrying what failed", async () => {
    const acct = `acct_1Test${run}`;
    const storeId = await drillStore("stripe", [{ mode: "test", id: acct }]);
    const folders: string[] = [];
    const closed: string[] = [];
    let stripeUp = false;
    const deps = {
      removeFolder: async (bucket: string, id: string) => (folders.push(`${bucket}/${id}`), true),
      deleteAuthUser: async () => {},
      closeStripeAccount: async (id: string) => {
        if (!stripeUp) throw new Error("Stripe is down");
        closed.push(id);
        return true;
      },
    };

    await purgeDrillStores(50, deps);
    expect(await record(storeId)).toEqual({ purged: true, files: false, stripe: [acct], closed: false, store: 0 });

    // The next run empties its folders; Stripe refuses, so the account waits for the run after.
    await purgeDrillStores(50, deps);
    expect(folders).toEqual(expect.arrayContaining([`product-media/${storeId}`, `page-videos/${storeId}`]));
    expect(await record(storeId)).toMatchObject({ files: true, closed: false });

    stripeUp = true;
    await purgeDrillStores(50, deps);
    expect(closed).toContain(acct);
    expect(await record(storeId)).toMatchObject({ files: true, closed: true });

    // Done is done: Stripe is not asked again.
    await purgeDrillStores(50, deps);
    expect(closed.filter((id) => id === acct)).toHaveLength(1);
  });

  it("keeps a store with a live Stripe account for a person and asks Stripe nothing", async () => {
    const storeId = await drillStore("live", [{ mode: "live", id: `acct_1Live${run}` }]);
    kept.push(storeId);
    const closeStripeAccount = vi.fn(async () => true);
    await purgeDrillStores(50, { removeFolder: async () => true, deleteAuthUser: async () => {}, closeStripeAccount });
    expect(await record(storeId)).toEqual({ purged: false, files: false, stripe: [], closed: false, store: 1 });
    // Asked again in a month, not every five minutes.
    expect(await one(sql`select purge_after > now() + interval '29 days' as later from commerce.drill_stores where store_id = ${storeId}::uuid`)).toEqual({ later: true });
    expect(closeStripeAccount).not.toHaveBeenCalledWith(`acct_1Live${run}`);
  });
});
