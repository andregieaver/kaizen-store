import { sql } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {} }));

const { platformOverview } = await import("./platform-overview");

afterAll(async () => {
  await closeDb();
});

describe("the platform overview (D107)", () => {
  it("counts waiting requests and stores from Kaizena Flow's own data", async () => {
    const before = await platformOverview();
    const run = Date.now().toString(36);
    await db().execute(sql`insert into commerce.access_requests (email, name, store_name) values (${`overview-${run}@example.com`}, 'Kari', 'Kaffe')`);
    const after = await platformOverview();
    expect(after.requests.waiting).toBe(before.requests.waiting + 1);
    expect(after.requests.oldest).not.toBeNull();
    expect(after.stores.total).toBeGreaterThanOrEqual(0);
    expect(after.stores.paying + after.stores.overdue + after.stores.withoutPlan).toBeLessThanOrEqual(after.stores.total);
    expect(after.plans.total).toBeGreaterThanOrEqual(0);
    await db().execute(sql`delete from commerce.access_requests where email = ${`overview-${run}@example.com`}`);
  });

  it("leaves a demo store out of the stores it counts (D1045)", async () => {
    const run = Date.now().toString(36);
    const [store] = await db().execute<Record<string, unknown>>(sql`insert into commerce.stores (slug, name, country) values (${`demo-${run}`}, 'A demo', 'NO') returning id`);
    const counted = (await platformOverview()).stores.total;
    await db().execute(sql`update commerce.stores set demo = true where id = ${String(store.id)}::uuid`);
    expect((await platformOverview()).stores.total).toBe(counted - 1);
    await db().execute(sql`update commerce.stores set demo = false where id = ${String(store.id)}::uuid`);
    expect((await platformOverview()).stores.total).toBe(counted);
  });
});
