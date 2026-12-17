import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";

import { makeStore, ownerOf, type Fixture } from "./invoice-test-fixture";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));
vi.mock("next/server", () => ({ connection: async () => {}, after: () => {} }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));
vi.mock("@/lib/supabase/mailer", () => ({ emailSignInLink: async () => true }));

const { grantTrial, pausedAfter, settleTrials, trialPausedAt, TRIAL_DAYS } = await import("./store-trial");
const { setPrivateMode, privateState } = await import("./private-mode");
const { completeSetup } = await import("./setup");
const { addDrillOwner, DRILL_OWNER_DAYS } = await import("./live-drills");
const { passMembership } = await import("./auth");
const { approveAccessRequest, createAccessRequest } = await import("./platform");

type Row = Record<string, unknown>;

/**
 * A store's free trial and its end (D420): a trial is started once, an open store whose trial ended with no plan is made private (and its
 * owner cannot make it public, or open it, until a plan starts), and the job makes it public again once a plan has started. And the admin
 * who asks for a Dream Factory drill works in its store for a while.
 */

let fx: Fixture;

beforeAll(async () => {
  fx = await makeStore("store-trial");
}, 120_000);

afterAll(async () => {
  await closeDb();
});

const billing = async () => {
  const [row] = await db().execute<Row>(sql`select trial_ends_at, trial_paused_at, status from commerce.store_billing where store_id = ${fx.storeId}::uuid`);
  return row;
};

describe("the free trial (D420)", () => {
  it("starts once, for a store with no trial and no plan", async () => {
    expect(await grantTrial(fx.storeId, fx.ownerId, "dream_factory")).toBe(true);
    const first = await billing();
    const days = (new Date(String(first.trial_ends_at)).getTime() - Date.now()) / 86_400_000;
    expect(Math.round(days)).toBe(TRIAL_DAYS);
    // Starting the Dream Factory again never gives a second trial.
    expect(await grantTrial(fx.storeId, fx.ownerId, "dream_factory")).toBe(false);
    expect(String((await billing()).trial_ends_at)).toBe(String(first.trial_ends_at));
  });

  it("leaves an open store public while the trial runs", async () => {
    await db().execute(sql`update commerce.stores set setup_completed_at = now(), private_mode = false where id = ${fx.storeId}::uuid`);
    await settleTrials();
    expect((await privateState(fx.storeId))?.private).toBe(false);
    expect(await trialPausedAt(fx.storeId)).toBeNull();
  });

  it("makes an open store private when its trial ends with no plan, and keeps it so until a plan starts", async () => {
    await db().execute(sql`update commerce.store_billing set trial_ends_at = now() - interval '1 minute' where store_id = ${fx.storeId}::uuid`);
    const settled = await settleTrials();
    expect(settled.paused).toBeGreaterThanOrEqual(1);
    expect((await privateState(fx.storeId))?.private).toBe(true);
    expect(await trialPausedAt(fx.storeId)).toBeInstanceOf(Date);
    expect(await pausedAfter(fx.storeId)).toBe("trial");

    const owner = await ownerOf(fx);
    expect(await setPrivateMode(owner, false)).toEqual({ ok: false, problem: "trial_ended" });
    // Opening again (the wizard, or the AI manager's open_store) is refused too.
    await db().execute(sql`update commerce.stores set setup_completed_at = null where id = ${fx.storeId}::uuid`);
    const opened = await completeSetup(await ownerOf(fx));
    expect(opened).toMatchObject({ ok: false });
    await db().execute(sql`update commerce.stores set setup_completed_at = now() where id = ${fx.storeId}::uuid`);
    // A second run changes nothing.
    await settleTrials();
    expect((await privateState(fx.storeId))?.private).toBe(true);
  });

  it("makes it public again once a plan has started, and only a store it made private", async () => {
    await db().execute(sql`update commerce.store_billing set status = 'active' where store_id = ${fx.storeId}::uuid`);
    const settled = await settleTrials();
    expect(settled.reopened).toBeGreaterThanOrEqual(1);
    expect((await privateState(fx.storeId))?.private).toBe(false);
    expect(await trialPausedAt(fx.storeId)).toBeNull();

    // A store its owner made private on a plan is not touched.
    const owner = await ownerOf(fx);
    expect(await setPrivateMode(owner, true)).toEqual({ ok: true });
    await settleTrials();
    expect((await privateState(fx.storeId))?.private).toBe(true);

    const actions = await db().execute<Row>(sql`
      select details->>'via' as via from commerce.audit_log where store_id = ${fx.storeId}::uuid and action = 'store.private_mode' and details ? 'via'
      order by created_at
    `);
    expect(actions.map((a) => a.via)).toEqual(["trial_ended", "plan_started"]);
  });

  it("makes it private again when a cancelled plan ends, and says the plan ended (decided 5 November 2026)", async () => {
    expect(await pausedAfter(fx.storeId)).toBeNull();
    await db().execute(sql`update commerce.stores set private_mode = false where id = ${fx.storeId}::uuid`);
    // The owner cancelled; Stripe ends the subscription when the period does.
    await db().execute(sql`update commerce.store_billing set subscription_id = 'sub_trial_then_cancelled', status = 'canceled' where store_id = ${fx.storeId}::uuid`);
    const settled = await settleTrials();
    expect(settled.paused).toBeGreaterThanOrEqual(1);
    expect((await privateState(fx.storeId))?.private).toBe(true);
    expect(await pausedAfter(fx.storeId)).toBe("plan");
    // A plan again makes it public, as after the trial.
    await db().execute(sql`update commerce.store_billing set status = 'active' where store_id = ${fx.storeId}::uuid`);
    await settleTrials();
    expect((await privateState(fx.storeId))?.private).toBe(false);
    expect(await pausedAfter(fx.storeId)).toBeNull();
  });
});

describe("a complimentary account's store (D1046)", () => {
  it("is given no trial, and no trial's end makes it private", async () => {
    const comp = await makeStore("store-trial-comp");
    await db().execute(sql`update commerce.accounts set platform_admin = true where id = ${comp.ownerId}::uuid`);
    try {
      expect(await grantTrial(comp.storeId, comp.ownerId, "self_signup")).toBe(false);
      // A trial from before its owner was an owner of the platform, ended with no plan, leaves the open store public.
      await db().execute(sql`
        insert into commerce.store_billing (store_id, trial_ends_at) values (${comp.storeId}::uuid, now() - interval '1 minute')
        on conflict (store_id) do update set trial_ends_at = excluded.trial_ends_at, status = null
      `);
      await db().execute(sql`update commerce.stores set setup_completed_at = now(), private_mode = false where id = ${comp.storeId}::uuid`);
      await settleTrials();
      expect((await privateState(comp.storeId))?.private).toBe(false);
      expect(await trialPausedAt(comp.storeId)).toBeNull();
      const [plan] = await db().execute<Row>(sql`select status, trial_ends_at, complimentary from commerce.store_plans where store_id = ${comp.storeId}::uuid`);
      expect(plan).toMatchObject({ status: "active", trial_ends_at: null, complimentary: true });
    } finally {
      await db().execute(sql`update commerce.accounts set platform_admin = false where id = ${comp.ownerId}::uuid`);
    }
  });
});

describe("the Dream Factory drill's store (D420)", () => {
  it("lets the platform admin who asked work in it for a while as an owner, and nobody else", async () => {
    const [admin] = await db().execute<Row>(sql`
      insert into commerce.accounts (email, name, platform_admin) values (${`drill-admin-${fx.slug}@example.com`}, 'Admin', true) returning id
    `);
    const [plain] = await db().execute<Row>(sql`
      insert into commerce.accounts (email, name) values (${`drill-plain-${fx.slug}@example.com`}, 'Plain') returning id
    `);
    expect(await addDrillOwner(fx.slug, String(plain.id))).toBe(false);
    expect(await addDrillOwner(fx.slug, null)).toBe(false);
    expect(await addDrillOwner(fx.slug, String(admin.id))).toBe(true);
    expect(await addDrillOwner(fx.slug, String(admin.id))).toBe(false);

    const member = await passMembership(fx.slug, String(admin.id));
    expect(member?.role).toBe("owner");
    const [row] = await db().execute<Row>(sql`
      select expires_at from commerce.store_members where store_id = ${fx.storeId}::uuid and account_id = ${String(admin.id)}::uuid
    `);
    expect(Math.round((new Date(String(row.expires_at)).getTime() - Date.now()) / 86_400_000)).toBe(DRILL_OWNER_DAYS);
    // The test account stays the store's first owner.
    const [first] = await db().execute<Row>(sql`
      select account_id from commerce.store_members where store_id = ${fx.storeId}::uuid and role = 'owner' order by created_at limit 1
    `);
    expect(String(first.account_id)).toBe(fx.ownerId);
    // Once the time is up, they no longer work there.
    await db().execute(sql`update commerce.store_members set expires_at = now() - interval '1 minute' where store_id = ${fx.storeId}::uuid and account_id = ${String(admin.id)}::uuid`);
    expect(await passMembership(fx.slug, String(admin.id))).toBeNull();
  });
});

describe("a request a person approved (30 November 2026)", () => {
  const run = Date.now().toString(36);
  const approve = async (admin: { id: string; email: string; name: string; platformAdmin: boolean } | null, who: string) => {
    const email = `${who}-${run}@example.com`;
    await createAccessRequest({ name: who, email, storeName: `${who} shop`, message: "" });
    const [request] = await db().execute<Row>(sql`select id from commerce.access_requests where email = ${email} and status = 'pending'`);
    const made = await approveAccessRequest(admin, String(request.id), `${who}-${run}`, `${who} shop`, "https://example.com");
    if (!made.ok) throw new Error(made.problems.join(" "));
    const [plan] = await db().execute<Row>(sql`select trial_ends_at from commerce.store_plans where store_id = ${made.storeId}::uuid`);
    const [audited] = await db().execute<Row>(sql`
      select count(*)::int as n from commerce.audit_log where store_id = ${made.storeId}::uuid and action = 'store.trial_started' and details->>'via' = 'approval'
    `);
    return { trialEndsAt: plan?.trial_ends_at ? new Date(String(plan.trial_ends_at)) : null, audited: Number(audited.n) };
  };

  it("starts the same free trial a self-serve sign-up gets, so its owner is asked to choose a plan when it ends", async () => {
    const [a] = await db().execute<Row>(sql`
      insert into commerce.accounts (email, name, platform_admin) values (${`trial-admin-${run}@example.com`}, 'Platform', true) returning id, email
    `);
    const admin = { id: String(a.id), email: String(a.email), name: "Platform", platformAdmin: true };
    const approved = await approve(admin, "tove");
    expect(approved.trialEndsAt).not.toBeNull();
    const days = (approved.trialEndsAt!.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(TRIAL_DAYS - 0.01);
    expect(days).toBeLessThanOrEqual(TRIAL_DAYS);
    expect(approved.audited).toBe(1);
  });

  it("leaves a self-serve sign-up's trial to its confirmation (`confirmSelfSignup()` starts it)", async () => {
    expect(await approve(null, "selma")).toEqual({ trialEndsAt: null, audited: 0 });
  });
});
