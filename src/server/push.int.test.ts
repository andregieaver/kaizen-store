import { generateKeyPairSync } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import webpush from "web-push";

import { closeDb, db } from "@/db/client";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));
vi.mock("./stripe", () => ({ platformStripe: () => null, platformPublishableKey: () => "pk_test_x", platformModes: () => ["test"], WEBHOOK_EVENTS: [] }));
vi.mock("./stripe-keys", () => ({ platformModes: () => ["test"], platformPublishableKey: () => "pk_test_x", platformSecretKey: () => "sk_test_x" }));

const keys = webpush.generateVAPIDKeys();
process.env.VAPID_PUBLIC_KEY = keys.publicKey;
process.env.VAPID_PRIVATE_KEY = keys.privateKey;
// The phone app's push services (D919), set up for both platforms; the tests hand in their own sender, so nothing leaves.
process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
  project_id: "kaizena-flow-test",
  client_email: "push@kaizena-flow-test.iam.gserviceaccount.com",
  private_key: generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
});
process.env.APNS_KEY = generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey.export({ type: "pkcs8", format: "pem" }).toString();
process.env.APNS_KEY_ID = "ABC123DEFG";
process.env.APPLE_TEAM_ID = "TEAM123456";

const push = await import("./push");
const { passMembership } = await import("./auth");
const { fxStore, paidOrder } = await import("./fulfilment-test-fixture");

/**
 * Push to staff devices (D361) against a real database: a device is kept only for a member who reads the store's orders and only on a push
 * service's address; a paid order rings each device once, its number and total only, in the person's language; a device the push service
 * says is gone is removed, as is one whose person no longer reads the orders.
 */

type Row = Record<string, unknown>;
type Sent = { endpoint: string; payload: Record<string, unknown>; options: Record<string, unknown> };

const device = (n: number) => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/device-${n}-${Date.now().toString(36)}`,
  keys: { p256dh: "B".repeat(87), auth: "A".repeat(22) },
  device: `Phone ${n}`,
});

let store: Awaited<ReturnType<typeof fxStore>>;

beforeAll(async () => {
  store = await fxStore("push");
});

afterAll(async () => {
  await closeDb();
});

describe("push to staff devices (D361)", () => {
  it("keeps a device only for a member who reads the orders, on a push service's address", async () => {
    const owner = (await passMembership(store.slug, store.accountId))!;
    expect(await push.savePushSubscription(owner, { ...device(0), endpoint: "https://example.com/push" })).toEqual({ ok: false, problem: "invalid" });
    const noOrders = { ...owner, role: "admin", permissions: ["products:read"] } as typeof owner;
    expect(await push.savePushSubscription(noOrders, device(0))).toEqual({ ok: false, problem: "access" });
    expect(await push.savePushSubscription(owner, device(1))).toEqual({ ok: true });
    const devices = await push.pushDevicesOf(store.accountId);
    expect(devices.map((d) => d.device)).toContain("Phone 1");
  });

  it("rings each device once for a paid order with its number and total only, and removes a device that is gone", async () => {
    const owner = (await passMembership(store.slug, store.accountId))!;
    const gone = device(2);
    await push.savePushSubscription(owner, gone);
    await db().execute(sql`update commerce.accounts set admin_locale = 'nb-NO' where id = ${store.accountId}::uuid`);
    const order = await paidOrder(store, [["DEMO-TOTE", 1]]);
    const sent: Sent[] = [];
    const count = await push.sendOrderPush(store.storeId, order.orderId, async (subscription, payload, options) => {
      if (subscription.endpoint === gone.endpoint) throw Object.assign(new Error("gone"), { statusCode: 410 });
      sent.push({ endpoint: subscription.endpoint, payload: JSON.parse(payload), options: options as Record<string, unknown> });
      return { statusCode: 201 };
    });
    expect(count).toBe(1);
    expect(sent).toHaveLength(1);
    expect(sent[0].payload).toMatchObject({ title: `Ny ordre ${order.number}`, tag: `order-${order.number}` });
    expect(String(sent[0].payload.body)).toContain("Fx");
    expect(JSON.stringify(sent[0].payload)).not.toContain(order.email);
    expect(sent[0].options).toMatchObject({ TTL: 21600, vapidDetails: { publicKey: keys.publicKey } });
    const left = await db().execute<Row>(sql`select endpoint from commerce.push_subscriptions where store_id = ${store.storeId}::uuid`);
    expect(left.map((r) => r.endpoint)).not.toContain(gone.endpoint);
  });

  it("removes a device whose person no longer reads the store's orders", async () => {
    const order = await paidOrder(store, [["DEMO-TOTE", 1]]);
    await db().execute(sql`update commerce.accounts set disabled_at = now() where id = ${store.accountId}::uuid`);
    let calls = 0;
    expect(await push.sendOrderPush(store.storeId, order.orderId, async () => ((calls += 1), { statusCode: 201 }))).toBe(0);
    expect(calls).toBe(0);
    const [{ n }] = await db().execute<Row>(sql`select count(*)::int as n from commerce.push_subscriptions where store_id = ${store.storeId}::uuid`);
    expect(n).toBe(0);
  });
});

describe("paging the platform's admins (F3, D672)", () => {
  it("rings each device of a platform admin once, whatever stores it follows, and nobody else's", async () => {
    const phone = device(7);
    await db().execute(sql`
      insert into commerce.push_subscriptions (account_id, store_id, endpoint, p256dh, auth, device)
      values (${store.accountId}::uuid, ${store.storeId}::uuid, ${phone.endpoint}, ${phone.keys.p256dh}, ${phone.keys.auth}, ${phone.device})
    `);
    // Not an admin yet: nothing rings.
    const none: string[] = [];
    await push.sendPlatformPush(() => ({ title: "t", body: "b", url: "https://kaizenaflow.com/admin", tag: "x" }), "stall", async (sub) => {
      none.push(sub.endpoint);
      return { statusCode: 201 };
    });
    expect(none).not.toContain(phone.endpoint);
    const [was] = await db().execute<Row>(sql`select disabled_at from commerce.accounts where id = ${store.accountId}::uuid`);
    await db().execute(sql`update commerce.accounts set platform_admin = true, disabled_at = null where id = ${store.accountId}::uuid`);
    // The same phone also followed a second store: still one ring.
    await db().execute(sql`
      insert into commerce.push_subscriptions (account_id, store_id, endpoint, p256dh, auth, device)
      select account_id, (select id from commerce.stores where id <> ${store.storeId}::uuid limit 1), endpoint, p256dh, auth, device
      from commerce.push_subscriptions where endpoint = ${phone.endpoint}
      on conflict do nothing
    `);
    const sent: { endpoint: string; payload: Record<string, unknown>; urgency: unknown }[] = [];
    const count = await push.sendPlatformPush(
      (lang) => ({ title: lang === "nb" ? "Utfordringsbutikken trenger et blikk" : "needs a look", body: "b", url: "https://kaizenaflow.com/admin", tag: "stall-x" }),
      "stall",
      async (sub, payload, options) => {
        sent.push({ endpoint: sub.endpoint, payload: JSON.parse(payload), urgency: (options as { urgency?: unknown }).urgency });
        return { statusCode: 201 };
      },
    );
    const mine = sent.filter((s) => s.endpoint === phone.endpoint);
    expect(mine).toHaveLength(1);
    expect(count).toBeGreaterThanOrEqual(1);
    expect(mine[0]).toMatchObject({ payload: { title: "Utfordringsbutikken trenger et blikk", tag: "stall-x" }, urgency: "high" });
    await db().execute(sql`update commerce.accounts set platform_admin = false, disabled_at = ${was.disabled_at ? new Date(String(was.disabled_at)).toISOString() : null}::timestamptz where id = ${store.accountId}::uuid`);
  });
});


describe("push to the phone app (D919)", () => {
  type AppSent = { platform: string; token: string; payload: Record<string, unknown> };
  const run = Date.now().toString(36);
  const android = (n: number) => ({ platform: "android", token: `app${n}-${run}:APA91b${"x".repeat(120)}`, device: `App · Android ${n}` });
  const iphone = (n: number) => ({ platform: "ios", token: `${n}${run}`.replace(/[^0-9a-f]/g, "0").padEnd(64, "a"), device: `App · iOS ${n}` });
  const noWeb = async () => ({ statusCode: 201 });
  let app: Awaited<ReturnType<typeof fxStore>>;

  beforeAll(async () => {
    app = await fxStore("push-app");
  });

  it("keeps the app's device only for a member who reads the orders, with its platform's own token, and lists it", async () => {
    const owner = (await passMembership(app.slug, app.accountId))!;
    expect(await push.saveAppDevice(owner, { platform: "ios", token: android(0).token })).toEqual({ ok: false, problem: "invalid" });
    const noOrders = { ...owner, role: "admin", permissions: ["products:read"] } as typeof owner;
    expect(await push.saveAppDevice(noOrders, android(0))).toEqual({ ok: false, problem: "access" });
    expect(await push.saveAppDevice(owner, android(1))).toEqual({ ok: true });
    // The same token again is the same device: kept once, its name updated.
    expect(await push.saveAppDevice(owner, { ...android(1), device: "Pixel" })).toEqual({ ok: true });
    const listed = (await push.pushDevicesOf(app.accountId)).filter((d) => d.storeId === app.storeId);
    expect(listed.map((d) => [d.device, d.endpoint])).toEqual([["Pixel", android(1).token]]);
  });

  it("rings the app's devices with the browsers' for a paid order, in the person's language, and forgets a token that is gone", async () => {
    const owner = (await passMembership(app.slug, app.accountId))!;
    const gone = iphone(2);
    expect(await push.saveAppDevice(owner, gone)).toEqual({ ok: true });
    await db().execute(sql`update commerce.accounts set admin_locale = 'nb-NO' where id = ${app.accountId}::uuid`);
    const order = await paidOrder(app, [["DEMO-TOTE", 1]]);
    const sent: AppSent[] = [];
    const count = await push.sendOrderPush(app.storeId, order.orderId, noWeb, async (device, payload, ttl) => {
      expect(ttl).toBe(21600);
      if (device.token === gone.token) return "gone";
      sent.push({ platform: device.platform, token: device.token, payload });
      return "sent";
    });
    expect(count).toBe(1);
    expect(sent).toEqual([
      { platform: "android", token: android(1).token, payload: expect.objectContaining({ title: `Ny ordre ${order.number}`, tag: `order-${order.number}` }) },
    ]);
    expect(String(sent[0].payload.url)).toContain(`/admin/${app.slug}/orders/${order.orderId}`);
    expect(JSON.stringify(sent[0].payload)).not.toContain(order.email);
    const left = await db().execute<Row>(sql`select token, failures, last_sent_at from commerce.push_devices where store_id = ${app.storeId}::uuid`);
    expect(left.map((r) => r.token)).toEqual([android(1).token]);
    expect(left[0].last_sent_at).not.toBeNull();
  });

  it("counts a failure, forgets a device after five in a row, and leaves it alone on a platform not set up", async () => {
    const order = await paidOrder(app, [["DEMO-TOTE", 1]]);
    const failures = async () =>
      Number((await db().execute<Row>(sql`select failures from commerce.push_devices where token = ${android(1).token}`))[0]?.failures ?? -1);
    expect(await push.sendOrderPush(app.storeId, order.orderId, noWeb, async () => "off")).toBe(0);
    expect(await failures()).toBe(0);
    for (let i = 1; i <= 4; i++) {
      await push.sendOrderPush(app.storeId, order.orderId, noWeb, async () => "failed");
      expect(await failures()).toBe(i);
    }
    await push.sendOrderPush(app.storeId, order.orderId, noWeb, async () => "failed");
    expect(await failures()).toBe(-1);
  });

  it("is removed by the person, by its token for a store or from the list, and gone with a person who no longer reads the orders", async () => {
    const owner = (await passMembership(app.slug, app.accountId))!;
    await push.saveAppDevice(owner, android(3));
    await push.saveAppDevice(owner, android(4));
    await push.saveAppDevice(owner, android(5));
    expect(await push.removeAppDevice(app.accountId, android(3).token, app.storeId)).toBe(1);
    const four = (await push.pushDevicesOf(app.accountId)).find((d) => d.endpoint === android(4).token)!;
    expect(await push.removePushDevice(app.accountId, four.id)).toBe(true);
    // Someone else's id removes nothing.
    const five = (await push.pushDevicesOf(app.accountId)).find((d) => d.endpoint === android(5).token)!;
    expect(await push.removePushDevice(store.accountId, five.id)).toBe(false);
    const order = await paidOrder(app, [["DEMO-TOTE", 1]]);
    await db().execute(sql`update commerce.accounts set disabled_at = now() where id = ${app.accountId}::uuid`);
    let calls = 0;
    expect(await push.sendOrderPush(app.storeId, order.orderId, noWeb, async () => ((calls += 1), "sent"))).toBe(0);
    expect(calls).toBe(0);
    const [{ n }] = await db().execute<Row>(sql`select count(*)::int as n from commerce.push_devices where store_id = ${app.storeId}::uuid`);
    expect(n).toBe(0);
    await db().execute(sql`update commerce.accounts set disabled_at = null where id = ${app.accountId}::uuid`);
  });

  it("pages a platform admin's phone once, whatever stores it follows", async () => {
    const owner = (await passMembership(app.slug, app.accountId))!;
    const phone = iphone(6);
    expect(await push.saveAppDevice(owner, phone)).toEqual({ ok: true });
    await db().execute(sql`
      insert into commerce.push_devices (account_id, store_id, platform, token, device)
      select account_id, (select id from commerce.stores where id <> ${app.storeId}::uuid limit 1), platform, token, device
      from commerce.push_devices where token = ${phone.token}
      on conflict do nothing
    `);
    const page = (lang: string) => ({ title: lang === "nb" ? "Trenger et blikk" : "Needs a look", body: "b", url: "https://kaizenaflow.com/admin", tag: "stall-y" });
    const before: string[] = [];
    await push.sendPlatformPush(page, "stall", noWeb, async (device) => (before.push(device.token), "sent"));
    expect(before).not.toContain(phone.token);
    await db().execute(sql`update commerce.accounts set platform_admin = true where id = ${app.accountId}::uuid`);
    const sent: AppSent[] = [];
    await push.sendPlatformPush(page, "stall", noWeb, async (device, payload) => (sent.push({ ...device, payload }), "sent"));
    await db().execute(sql`update commerce.accounts set platform_admin = false where id = ${app.accountId}::uuid`);
    const mine = sent.filter((s) => s.token === phone.token);
    expect(mine).toEqual([{ platform: "ios", token: phone.token, payload: expect.objectContaining({ title: "Trenger et blikk", tag: "stall-y" }) }]);
  });
});
