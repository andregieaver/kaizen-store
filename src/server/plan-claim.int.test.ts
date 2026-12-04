import { sql } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));
vi.mock("next/server", () => ({ connection: async () => {}, after: () => {} }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));
vi.mock("@/lib/supabase/mailer", () => ({ emailSignInLink: async () => true }));

const { approveAccessRequest, createAccessRequest } = await import("./platform");
const { keepRequestPlanCode, planCodeChoices } = await import("./plan-claim");

type Row = Record<string, unknown>;

/**
 * A plan's code claimed at sign-up (D934): the sign-up keeps a code Kaizena Flow offers (typed, on, not expired) and drops any other without
 * a word; the store made from it has the code saved for its first plan, as an owner's saved code, audited, and never over one already saved.
 */

const run = Date.now().toString(36);
const code = (name: string) => `${name}${run}`.toUpperCase();

async function makeCode(name: string, extra: { active?: boolean; expired?: boolean; campaign?: boolean } = {}) {
  const [row] = await db().execute<Row>(sql`
    insert into commerce.platform_discount_codes (code, kind, percent, duration, active, expires_at, campaign_name, starts_at)
    values (${code(name)}, 'percent', 20, 'once', ${extra.active ?? true},
      ${extra.expired ? sql`now() - interval '1 day'` : extra.campaign ? sql`now() + interval '7 days'` : sql`null`},
      ${extra.campaign ? `Campaign ${run}` : null}, ${extra.campaign ? sql`now() - interval '1 day'` : sql`null`})
    returning id`);
  return String(row.id);
}

async function signUp(who: string, planCode: string | null) {
  const email = `${who}-${run}@example.com`;
  await createAccessRequest({ name: who, email, storeName: `${who} shop`, message: "", planCode }, { quiet: true });
  const [request] = await db().execute<Row>(sql`select id, plan_discount_id from commerce.access_requests where email = ${email} and status = 'pending'`);
  return { id: String(request.id), kept: request.plan_discount_id === null ? null : String(request.plan_discount_id) };
}

const savedCode = async (storeId: string) => {
  const [row] = await db().execute<Row>(sql`select platform_discount_id from commerce.store_billing where store_id = ${storeId}::uuid`);
  return row?.platform_discount_id === undefined || row.platform_discount_id === null ? null : String(row.platform_discount_id);
};

afterAll(async () => {
  await db().execute(sql`delete from commerce.platform_discount_codes where code like ${`%${run.toUpperCase()}`} and campaign_name is null`);
  await closeDb();
});

describe("a plan's code at sign-up (D934)", () => {
  it("keeps a code that is offered, as codes are kept, and drops any other without a word", async () => {
    const offered = await makeCode("START");
    await makeCode("OFF", { active: false });
    await makeCode("OLD", { expired: true });
    await makeCode("CAMP", { campaign: true });
    expect((await signUp("ada", ` ${code("start").toLowerCase()} `)).kept).toBe(offered);
    for (const [who, text] of [["off", code("OFF")], ["old", code("OLD")], ["camp", code("CAMP")], ["none", "NOSUCHCODE1"], ["junk", "<b>"]] as const) {
      expect((await signUp(who, text)).kept, who).toBeNull();
    }
    expect((await signUp("plain", null)).kept).toBeNull();
    // The builder lists typed codes not expired, switched on first; never a campaign's or an expired one.
    const listed = (await planCodeChoices()).map((c) => c.code);
    expect(listed).toContain(code("START"));
    expect(listed).toContain(code("OFF"));
    expect(listed).not.toContain(code("OLD"));
    expect(listed).not.toContain(code("CAMP"));
  });

  it("saves it for the new store's first plan when the store is made, audited, and never over a code already saved", async () => {
    const offered = await makeCode("FIRST");
    const request = await signUp("bea", code("FIRST"));
    const made = await approveAccessRequest(null, request.id, `bea-${run}`, "bea shop", "https://example.com");
    if (!made.ok) throw new Error(made.problems.join(" "));
    expect(await savedCode(made.storeId)).toBe(offered);
    const [audited] = await db().execute<Row>(sql`
      select details from commerce.audit_log where store_id = ${made.storeId}::uuid and action = 'billing.discount_applied'`);
    expect(audited.details).toMatchObject({ code: code("FIRST"), from: "sign-up" });

    // A second code (another request's) never replaces the one saved.
    const other = await makeCode("SECOND");
    const second = await signUp("cy", code("SECOND"));
    expect(second.kept).toBe(other);
    expect(await keepRequestPlanCode(second.id, made.storeId, null)).toBeNull();
    expect(await savedCode(made.storeId)).toBe(offered);
  });

  it("saves nothing once the code is no longer offered when the store is made", async () => {
    await makeCode("LATE");
    const request = await signUp("dag", code("LATE"));
    expect(request.kept).not.toBeNull();
    await db().execute(sql`update commerce.platform_discount_codes set active = false where code = ${code("LATE")}`);
    const made = await approveAccessRequest(null, request.id, `dag-${run}`, "dag shop", "https://example.com");
    if (!made.ok) throw new Error(made.problems.join(" "));
    expect(await savedCode(made.storeId)).toBeNull();
  });

  it("lets a code go without losing the request: the request forgets it", async () => {
    await makeCode("GONE");
    const request = await signUp("eli", code("GONE"));
    await db().execute(sql`delete from commerce.platform_discount_codes where code = ${code("GONE")}`);
    const [row] = await db().execute<Row>(sql`select plan_discount_id from commerce.access_requests where id = ${request.id}::uuid`);
    expect(row.plan_discount_id).toBeNull();
  });
});
