import { createHmac } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { closeDb, db } from "@/db/client";

import { makeCapacityStore } from "./capacity-test-support";
import { addTraffic, addTrafficHours, forgetTrafficFacts } from "./usage-traffic";

type Row = Record<string, unknown>;
const run = Date.now().toString(36);
const SECRET = "drain-test-secret";
let store: Awaited<ReturnType<typeof makeCapacityStore>>;
const day = "2026-10-23";

const line = (requestId: string, host: string, path: string, statusCode = 200) => ({
  requestId,
  environment: "production",
  proxy: { host, path, statusCode, timestamp: Date.UTC(2026, 9, 23, 10), clientIp: "203.0.113.9" },
});

const post = async (body: string, signature?: string) => {
  const { POST } = await import("@/app/api/usage/drain/route");
  return POST(new Request("https://kaizenaflow.com/api/usage/drain", { method: "POST", body, headers: { "x-vercel-signature": signature ?? createHmac("sha1", SECRET).update(body).digest("hex") } }));
};

const count = async (metric: string, storeId: string) => {
  const [row] = await db().execute<Row>(sql`select value from commerce.store_usage_daily where store_id = ${storeId}::uuid and day = ${day}::date and metric = ${metric}`);
  return row ? Number(row.value) : undefined;
};

beforeAll(async () => {
  process.env.USAGE_DRAIN_SECRET = SECRET;
  process.env.SITE_URL = "https://kaizenaflow.com";
  store = await makeCapacityStore("drain", run);
  forgetTrafficFacts();
});

afterAll(async () => {
  delete process.env.USAGE_DRAIN_SECRET;
  await db().execute(sql`delete from commerce.store_usage_daily where store_id = ${store.id}::uuid`);
  await db().execute(sql`delete from commerce.store_usage_daily where store_id is null and day = ${day}::date`);
  await closeDb();
});

describe("the drain route", () => {
  it("refuses a body without the right signature", async () => {
    const response = await post("[]", "nope");
    expect(response.status).toBe(403);
  });

  it("adds requests and server errors to the store's day, and keeps adding", async () => {
    const body = JSON.stringify([
      line("a", "kaizenaflow.com", `/s/${store.slug}/no`),
      line("a", "kaizenaflow.com", `/s/${store.slug}/no`),
      line("b", "kaizenaflow.com", `/s/${store.slug}/no/cart`, 502),
      line("c", "unknown.example", "/"),
    ]);
    const response = await post(body);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ unknownHosts: 1 });
    expect(await count("requests", store.id)).toBe(2);
    expect(await count("server_errors", store.id)).toBe(1);
    await post(JSON.stringify([line("d", "kaizenaflow.com", `/s/${store.slug}/no`)]));
    expect(await count("requests", store.id)).toBe(3);
    // The store's hour too (F4, D669), for the autopilot's watch.
    const [hour] = await db().execute<Row>(sql`select hour, requests, server_errors from commerce.store_traffic_hourly where store_id = ${store.id}::uuid`);
    expect(new Date(String(hour.hour)).toISOString()).toBe("2026-10-23T10:00:00.000Z");
    expect([Number(hour.requests), Number(hour.server_errors)]).toEqual([3, 1]);
  });

  // Incident 63fe090f: two batches that hold the same stores in opposite orders each held a row the other waited for.
  it.each(["day", "hour"] as const)("takes the rows of a %s in one order, whatever order a batch has them in", async (kind) => {
    const other = await makeCapacityStore(`drain-${kind}`, run);
    const [first, second] = [store.id, other.id].sort();
    const hour = "2026-10-23T12:00:00.000Z";
    const add = (ids: string[]) =>
      kind === "day"
        ? addTraffic(ids.map((storeId) => ({ storeId, day: "2026-10-22", requests: 1, serverErrors: 0, estimated: false })))
        : addTrafficHours(ids.map((storeId) => ({ storeId, hour, requests: 1, serverErrors: 0, estimated: false })));
    const row = (id: string, end = sql``) =>
      kind === "day"
        ? sql`select value as n from commerce.store_usage_daily where store_id = ${id}::uuid and day = '2026-10-22' and metric = 'requests' ${end}`
        : sql`select requests as n from commerce.store_traffic_hourly where store_id = ${id}::uuid and hour = ${hour}::timestamptz ${end}`;
    await add([first, second]);
    let batch: Promise<number> | undefined;
    await db().transaction(async (tx) => {
      const [me] = await tx.execute<Row>(sql`select pg_backend_pid() as pid`);
      await tx.execute(row(first, sql`for update`));
      batch = add([second, first]);
      batch.catch(() => undefined);
      await expect
        .poll(async () => Number((await db().execute<Row>(sql`select count(*) as n from pg_stat_activity where ${Number(me.pid)}::int = any(pg_blocking_pids(pid))`))[0].n), { timeout: 5000 })
        .toBeGreaterThan(0);
      // The batch waits for the first row and must not hold the second yet: `nowait` throws if it does.
      expect(await tx.execute(row(second, sql`for update nowait`))).toHaveLength(1);
    });
    await batch;
    for (const id of [first, second]) expect(Number((await db().execute<Row>(row(id)))[0].n)).toBe(2);
    await db().execute(sql`delete from commerce.store_usage_daily where store_id = ${other.id}::uuid`);
  });

  it("is off without a secret", async () => {
    delete process.env.USAGE_DRAIN_SECRET;
    expect((await post("[]")).status).toBe(404);
    process.env.USAGE_DRAIN_SECRET = SECRET;
  });
});
