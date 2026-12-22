import "server-only";

import { sql } from "drizzle-orm";
import webpush from "web-push";

import { db } from "@/db/client";
import { adminLangOf, ADMIN_LANG_FACTS, type AdminLang } from "@/lib/admin-lang";
import { STAFF_EMAILS_WORDS } from "@/lib/admin-words/staff-emails";
import { vapidEnv } from "@/lib/env";
import { formatMoney } from "@/lib/money";
import { newOrderPush, PUSH_DEVICES_MAX } from "@/lib/push";
import { nativeDeviceInput, pushSubscriptionInput } from "@/lib/push-schema";
import { siteUrl } from "@/lib/site";

import { passMembership, type Membership } from "./auth";
import { log } from "./log";
import type { NativeSender } from "./native-push";
import { memberCan } from "./permissions";
import { col, typedRow, typedRows } from "./typed-rows";
import { z } from "zod";

type Row = Record<string, unknown>;

/**
 * Web Push to staff devices (wave 9 unit H, D361, `docs/wave-9-platform.md` section 3, H): the only writer of
 * `commerce.push_subscriptions`, and of `commerce.push_devices`, the phone app's devices (D919), which get every notification a browser
 * gets through the phones' own push services (`src/server/native-push.ts`), as Web Push never reaches the app's web view. A person turns notifications on per device and store on Your account (only for a store whose orders their
 * role may read); a paid order (the staff alert event `order.paid`, after its emails) is sent to each device of the store by
 * `sendOrderPush()`, its number and total only, through the browsers' own push services with the VAPID keys of `vapidEnv()`. A device the
 * push service says is gone (404, 410) is removed, as is one whose person no longer reads the store's orders. Never throws to its callers.
 */

/** Sends at most this many seconds after an order is paid are still worth a ring. */
const TTL_SECONDS = 6 * 3600;
/** A device that failed this many sends in a row (other than gone) is removed. */
const FAILURES_MAX = 5;

/**
 * The phone app's senders (D919), loaded with `import()` when a notice goes out, so the routes that reach this file for its other parts do
 * not carry them (`route-load.graph.scan.test.ts`).
 */
const appPush = () => import("./native-push");

/** The public key the browser subscribes with, or null when notifications are not set up. */
export function pushPublicKey(): string | null {
  try {
    return vapidEnv()?.publicKey ?? null;
  } catch (error) {
    log("error", "push.keys_invalid", {}, error);
    return null;
  }
}

/** Keeps this device's subscription for the store (a person with `orders:read` only), replacing what the endpoint had for it. */
export async function savePushSubscription(member: Membership, input: unknown): Promise<{ ok: true } | { ok: false; problem: "invalid" | "access" | "full" | "off" }> {
  if (!pushPublicKey()) return { ok: false, problem: "off" };
  if (!memberCan(member, "orders:read")) return { ok: false, problem: "access" };
  const parsed = pushSubscriptionInput.safeParse(input);
  if (!parsed.success) return { ok: false, problem: "invalid" };
  const [count] = await db().execute<Row>(sql`
    select count(*)::int as n from commerce.push_subscriptions
    where account_id = ${member.account.id}::uuid and store_id = ${member.store.id}::uuid and endpoint <> ${parsed.data.endpoint}
  `);
  if (Number(count?.n ?? 0) >= PUSH_DEVICES_MAX) return { ok: false, problem: "full" };
  await db().execute(sql`
    insert into commerce.push_subscriptions (account_id, store_id, endpoint, p256dh, auth, device)
    values (${member.account.id}::uuid, ${member.store.id}::uuid, ${parsed.data.endpoint}, ${parsed.data.keys.p256dh}, ${parsed.data.keys.auth}, ${parsed.data.device})
    on conflict (endpoint, store_id) do update
      set account_id = excluded.account_id, p256dh = excluded.p256dh, auth = excluded.auth, device = excluded.device, failures = 0
  `);
  log("info", "push.subscribed", { storeId: member.store.id });
  return { ok: true };
}

/** Removes a device of the person's: by its endpoint for one store, or for every store. */
export async function removePushSubscription(accountId: string, endpoint: string, storeId: string | null = null): Promise<number> {
  const gone = await db().execute<Row>(sql`
    delete from commerce.push_subscriptions
    where account_id = ${accountId}::uuid and endpoint = ${endpoint} and (${storeId}::uuid is null or store_id = ${storeId}::uuid)
    returning id
  `);
  return gone.length;
}

/**
 * Keeps the phone app's device for the store (D919; a person with `orders:read` only, on a platform set up here), replacing what the token
 * had for it.
 */
export async function saveAppDevice(member: Membership, input: unknown): Promise<{ ok: true } | { ok: false; problem: "invalid" | "access" | "full" | "off" }> {
  const parsed = nativeDeviceInput.safeParse(input);
  if (!parsed.success) return { ok: false, problem: "invalid" };
  if (!(await appPush()).nativePushPlatforms().includes(parsed.data.platform)) return { ok: false, problem: "off" };
  if (!memberCan(member, "orders:read")) return { ok: false, problem: "access" };
  const count = await typedRow(
    z.object({ n: col.int }),
    sql`
      select count(*)::int as n from commerce.push_devices
      where account_id = ${member.account.id}::uuid and store_id = ${member.store.id}::uuid and token <> ${parsed.data.token}
    `,
  );
  if ((count?.n ?? 0) >= PUSH_DEVICES_MAX) return { ok: false, problem: "full" };
  await db().execute(sql`
    insert into commerce.push_devices (account_id, store_id, platform, token, device)
    values (${member.account.id}::uuid, ${member.store.id}::uuid, ${parsed.data.platform}, ${parsed.data.token}, ${parsed.data.device})
    on conflict (token, store_id) do update
      set account_id = excluded.account_id, platform = excluded.platform, device = excluded.device, failures = 0
  `);
  log("info", "push.app_subscribed", { storeId: member.store.id, platform: parsed.data.platform });
  return { ok: true };
}

/** Removes the phone app's device of the person's: by its token for one store, or for every store. */
export async function removeAppDevice(accountId: string, token: string, storeId: string | null = null): Promise<number> {
  const gone = await typedRows(
    z.object({ id: col.uuid }),
    sql`
      delete from commerce.push_devices
      where account_id = ${accountId}::uuid and token = ${token} and (${storeId}::uuid is null or store_id = ${storeId}::uuid)
      returning id
    `,
  );
  return gone.length;
}

/** Removes one of the person's devices by its id (the list on Your account), a browser's or the app's. */
export async function removePushDevice(accountId: string, id: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
  const web = await db().execute<Row>(sql`delete from commerce.push_subscriptions where id = ${id}::uuid and account_id = ${accountId}::uuid returning id`);
  const app = await typedRows(z.object({ id: col.uuid }), sql`delete from commerce.push_devices where id = ${id}::uuid and account_id = ${accountId}::uuid returning id`);
  return web.length + app.length > 0;
}

/** `endpoint` is a browser's push address or the app's token: only to tell which is this device, in the person's own browser or app. */
export type PushDevice = { id: string; storeId: string; storeName: string; device: string; endpoint: string; createdAt: string };

/** The person's devices, browsers and the app's, per store, for Your account. */
export async function pushDevicesOf(accountId: string): Promise<PushDevice[]> {
  const rows = await db().execute<Row>(sql`
    select p.id, p.store_id, s.name as store_name, p.device, p.endpoint, p.created_at
    from commerce.push_subscriptions p join commerce.stores s on s.id = p.store_id
    where p.account_id = ${accountId}::uuid
    union all
    select d.id, d.store_id, s.name, d.device, d.token, d.created_at
    from commerce.push_devices d join commerce.stores s on s.id = d.store_id
    where d.account_id = ${accountId}::uuid
    order by store_name, created_at
  `);
  return rows.map((r) => ({
    id: String(r.id),
    storeId: String(r.store_id),
    storeName: String(r.store_name),
    device: String(r.device),
    endpoint: String(r.endpoint),
    createdAt: new Date(String(r.created_at)).toISOString(),
  }));
}

type Sender = (subscription: webpush.PushSubscription, payload: string, options: webpush.RequestOptions) => Promise<{ statusCode: number }>;
const realSender: Sender = (subscription, payload, options) => webpush.sendNotification(subscription, payload, options);

/**
 * A paid order's notification to every device of the store whose person still reads its orders, in each person's language. Returns how
 * many were sent; a device gone is removed, one whose person no longer may is removed. Never throws.
 */
export async function sendOrderPush(storeId: string, orderId: string, send: Sender = realSender, sendNative?: NativeSender): Promise<number> {
  return pushToStore(
    storeId,
    async () => {
      const [order] = await db().execute<Row>(sql`
        select number, total_minor, currency from commerce.orders
        where store_id = ${storeId}::uuid and id = ${orderId}::uuid and copied_from is null and status in ('paid', 'fulfilled')
      `);
      if (!order) return null;
      return (sub: Row, lang: AdminLang) => {
        const words = STAFF_EMAILS_WORDS[lang].push;
        return newOrderPush(
          {
            number: String(order.number),
            total: formatMoney(Number(order.total_minor), String(order.currency), ADMIN_LANG_FACTS[lang].locale),
            store: String(sub.name),
            url: `${siteUrl()}/admin/${String(sub.slug)}/orders/${orderId}`,
          },
          { title: words.newOrderTitle, body: words.newOrderBody },
        );
      };
    },
    `o${orderId.replaceAll("-", "").slice(0, 30)}`,
    send,
    sendNative,
  );
}

/**
 * A shopper's request for a quote (D431) to every device of the store whose person reads its orders: the request's number and the store, and
 * the draft's page. As `sendOrderPush()`: never throws, removes devices gone.
 */
export async function sendQuotePush(storeId: string, draftId: string, send: Sender = realSender, sendNative?: NativeSender): Promise<number> {
  return pushToStore(
    storeId,
    async () => {
      const [draft] = await db().execute<Row>(sql`
        select number from commerce.draft_orders where store_id = ${storeId}::uuid and id = ${draftId}::uuid and source = 'quote'
      `);
      if (!draft) return null;
      return (sub: Row, lang: AdminLang) => {
        const words = STAFF_EMAILS_WORDS[lang].push;
        const payload = newOrderPush(
          { number: String(draft.number), total: "", store: String(sub.name), url: `${siteUrl()}/admin/${String(sub.slug)}/orders/drafts/${draftId}` },
          { title: words.quoteTitle, body: words.quoteBody },
        );
        return { ...payload, tag: `quote-${String(draft.number)}` };
      };
    },
    `q${draftId.replaceAll("-", "").slice(0, 30)}`,
    send,
    sendNative,
  );
}

/**
 * An activity that is due (D468), to the devices of the person it is for: what it is and the store, and the page of the deal, the person or
 * the company it is about. As `sendOrderPush()`: never throws, removes devices gone.
 */
export async function sendActivityPush(
  storeId: string,
  activityId: string,
  accountId: string,
  send: Sender = realSender,
  sendNative?: NativeSender,
): Promise<number> {
  return pushToStore(
    storeId,
    async () => {
      const [activity] = await db().execute<Row>(sql`
        select title, deal_id, customer_id, company_id from commerce.activities
        where store_id = ${storeId}::uuid and id = ${activityId}::uuid and done_at is null
      `);
      if (!activity) return null;
      const path = activity.deal_id
        ? `deals/${String(activity.deal_id)}`
        : activity.customer_id
          ? `customers/${String(activity.customer_id)}`
          : activity.company_id
            ? `companies/${String(activity.company_id)}`
            : "";
      return (sub: Row, lang: AdminLang) => {
        const words = STAFF_EMAILS_WORDS[lang].push;
        const fill = (text: string) => text.replaceAll("{title}", String(activity.title)).replaceAll("{store}", String(sub.name));
        return { title: fill(words.activityTitle), body: fill(words.activityBody), url: `${siteUrl()}/admin/${String(sub.slug)}/${path}`, tag: `activity-${activityId}` };
      };
    },
    `a${activityId.replaceAll("-", "").slice(0, 30)}`,
    send,
    sendNative,
    accountId,
  );
}

/** A notice of Projects (a reminder, D903 P4.3), built in the person's language by its caller, so its words stay in Projects' own area. */
export type ProjectsPushBuild = (store: { slug: string; name: string }, lang: AdminLang) => { title: string; body: string; url: string; tag: string };

/** A Projects notice to one person's devices for the store, while they may read projects. As `sendOrderPush()`: never throws, removes devices gone. */
export async function sendProjectsPush(
  storeId: string,
  accountId: string,
  build: ProjectsPushBuild,
  topic: string,
  send: Sender = realSender,
  sendNative?: NativeSender,
): Promise<number> {
  return pushToStore(
    storeId,
    async () => (sub: Row, lang: AdminLang) => build({ slug: String(sub.slug), name: String(sub.name) }, lang),
    topic,
    send,
    sendNative,
    accountId,
    "projects:read",
  );
}

/**
 * A call the autopilot kept for a yes (a refund in the 100-day challenge above all, `docs/100-day-challenge.md` A3), to the devices of the
 * store's owners, who decide it on the Autopilot page: what waits and the store. As `sendOrderPush()`: never throws, removes devices gone.
 */
export async function sendDecisionPush(storeId: string, approvalId: string, send: Sender = realSender, sendNative?: NativeSender): Promise<number> {
  return pushToStore(
    storeId,
    async () => {
      const call = await typedRow(
        z.object({ summary: col.text }),
        sql`select summary from commerce.assistant_approvals where store_id = ${storeId}::uuid and id = ${approvalId}::uuid and status = 'pending'`,
      );
      if (!call) return null;
      return (sub: Row, lang: AdminLang) => {
        const words = STAFF_EMAILS_WORDS[lang].push;
        const fill = (text: string) => text.replaceAll("{summary}", String(call.summary).slice(0, 120)).replaceAll("{store}", String(sub.name));
        return { title: fill(words.decisionTitle), body: fill(words.decisionBody), url: `${siteUrl()}/admin/${String(sub.slug)}/assistant/autopilot`, tag: `decision-${approvalId}` };
      };
    },
    `d${approvalId.replaceAll("-", "").slice(0, 30)}`,
    send,
    sendNative,
    null,
    "owner",
  );
}

/** The VAPID keys, or null when Web Push is not set up (or its keys are malformed). */
function webKeys(): ReturnType<typeof vapidEnv> {
  try {
    return vapidEnv();
  } catch {
    return null;
  }
}

/** What becomes of a device after a send, the same for a browser's and the app's: kept, counted as a failure, or removed. */
type After = "sent" | "gone" | "failed" | "off";

/** The two tables of devices, as fixed SQL: a browser's subscriptions and the phone app's devices. */
const TABLES = { push_subscriptions: sql`commerce.push_subscriptions`, push_devices: sql`commerce.push_devices` } as const;

/** Records a send's outcome on the device's row of `table`: sent resets its failures, gone (or failing too often) removes it. */
async function settle(table: keyof typeof TABLES, where: ReturnType<typeof sql>, failures: number, after: After, fields: Record<string, unknown>) {
  const name = TABLES[table];
  if (after === "off") return;
  if (after === "sent") {
    await db().execute(sql`update ${name} set failures = 0, last_sent_at = now() where ${where}`);
  } else if (after === "gone" || failures + 1 >= FAILURES_MAX) {
    await db().execute(sql`delete from ${name} where ${where}`);
    log("info", "push.removed", { ...fields, app: table === "push_devices" });
  } else {
    await db().execute(sql`update ${name} set failures = failures + 1 where ${where}`);
    log("warn", "push.failed", { ...fields, app: table === "push_devices" });
  }
}

/** A Web Push send's outcome from the push service's status: 404 and 410 say the subscription is gone. */
async function webSend(send: Sender, sub: { endpoint: string; p256dh: string; auth: string }, payload: object, options: webpush.RequestOptions): Promise<{ after: After; status: number }> {
  try {
    await send({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(payload), options);
    return { after: "sent", status: 201 };
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode ?? 0;
    return { after: status === 404 || status === 410 ? "gone" : "failed", status };
  }
}

/**
 * One notification to each device of the store whose person still may (reads its orders, unless said), browsers and the app's (D919), in
 * each person's language; `subject` is read once (null: nothing to say).
 */
async function pushToStore(
  storeId: string,
  subject: () => Promise<((sub: Row, lang: AdminLang) => { title: string; body: string; url: string; tag: string }) | null>,
  topic: string,
  send: Sender,
  sendNative: NativeSender | undefined,
  /** One person's devices only (an activity's, D468); every member's of the store when absent. */
  only: string | null = null,
  /** What a person must be allowed to receive it: reading orders, being an owner (a decision), or reading projects (a reminder). */
  permission: "orders:read" | "owner" | "projects:read" = "orders:read",
): Promise<number> {
  const keys = webKeys();
  const native = await appPush();
  const app = native.nativePushPlatforms().length > 0;
  if (!keys && !app) return 0;
  const sendApp = sendNative ?? native.realNativeSender;
  let sent = 0;
  try {
    const subscriptions = keys
      ? await db().execute<Row>(sql`
          select p.id, p.account_id, p.endpoint, p.p256dh, p.auth, p.failures, s.slug, s.name, a.admin_locale
          from commerce.push_subscriptions p
          join commerce.stores s on s.id = p.store_id
          join commerce.accounts a on a.id = p.account_id
          where p.store_id = ${storeId}::uuid and (${only}::uuid is null or p.account_id = ${only}::uuid)
        `)
      : [];
    const devices = app
      ? await typedRows(
          z.object({
            id: col.uuid,
            account_id: col.uuid,
            platform: z.enum(["android", "ios"]),
            token: col.text,
            failures: col.int,
            slug: col.text,
            name: col.text,
            admin_locale: col.textOrNull,
          }),
          sql`
            select d.id, d.account_id, d.platform, d.token, d.failures, s.slug, s.name, a.admin_locale
            from commerce.push_devices d
            join commerce.stores s on s.id = d.store_id
            join commerce.accounts a on a.id = d.account_id
            where d.store_id = ${storeId}::uuid and (${only}::uuid is null or d.account_id = ${only}::uuid)
          `,
        )
      : [];
    if (subscriptions.length === 0 && devices.length === 0) return 0;
    const payloadFor = await subject();
    if (!payloadFor) return 0;
    const allowed = new Map<string, boolean>();
    /** Whether the device's person still may; someone who no longer reads orders loses the device for every notice. */
    const may = async (sub: Row, table: keyof typeof TABLES) => {
      const accountId = String(sub.account_id);
      if (!allowed.has(accountId)) {
        const member = await passMembership(String(sub.slug), accountId);
        allowed.set(accountId, Boolean(member && memberCan(member, permission)));
      }
      if (allowed.get(accountId)) return true;
      // Someone who is just not an owner keeps their device for the rest.
      if (permission === "orders:read") await db().execute(sql`delete from ${TABLES[table]} where id = ${sub.id}::uuid`);
      return false;
    };
    for (const sub of subscriptions) {
      if (!keys || !(await may(sub, "push_subscriptions"))) continue;
      const payload = payloadFor(sub, adminLangOf(sub.admin_locale as string | null));
      const { after, status } = await webSend(
        send,
        { endpoint: String(sub.endpoint), p256dh: String(sub.p256dh), auth: String(sub.auth) },
        payload,
        { vapidDetails: keys, TTL: TTL_SECONDS, timeout: 5000, urgency: "normal", topic },
      );
      if (after === "sent") sent++;
      await settle("push_subscriptions", sql`id = ${sub.id}::uuid`, Number(sub.failures), after, { storeId, status });
    }
    for (const device of devices) {
      if (!(await may(device, "push_devices"))) continue;
      const payload = payloadFor(device, adminLangOf(device.admin_locale));
      const after = await sendApp({ platform: device.platform, token: device.token }, payload, TTL_SECONDS);
      if (after === "sent") sent++;
      await settle("push_devices", sql`id = ${device.id}::uuid`, device.failures, after, { storeId, os: device.platform });
    }
  } catch (error) {
    log("error", "push.send_failed", { storeId }, error);
  }
  return sent;
}

/**
 * Pages the platform's admins (`docs/100-day-challenge.md` F3, D672): one notification to each device any of them turned on, whichever store
 * it was turned on for (a device is one phone however many stores it follows: each endpoint once), in each admin's language. For what must
 * reach a person at once, beside its email: a challenge store's stall. As the store's pushes: never throws, removes a device gone.
 */
export async function sendPlatformPush(
  payloadFor: (lang: AdminLang) => { title: string; body: string; url: string; tag: string },
  topic: string,
  send: Sender = realSender,
  sendNative?: NativeSender,
): Promise<number> {
  const keys = webKeys();
  const native = await appPush();
  const app = native.nativePushPlatforms().length > 0;
  if (!keys && !app) return 0;
  const sendApp = sendNative ?? native.realNativeSender;
  let sent = 0;
  try {
    const subscriptions = keys
      ? await typedRows(
          z.object({ endpoint: col.text, p256dh: col.text, auth: col.text, failures: col.int, admin_locale: col.textOrNull }),
          sql`
            select distinct on (p.endpoint) p.endpoint, p.p256dh, p.auth, p.failures, a.admin_locale
            from commerce.push_subscriptions p join commerce.accounts a on a.id = p.account_id
            where a.platform_admin and a.disabled_at is null
            order by p.endpoint, p.last_sent_at desc nulls last
          `,
        )
      : [];
    for (const sub of subscriptions) {
      if (!keys) break;
      const { after, status } = await webSend(send, sub, payloadFor(adminLangOf(sub.admin_locale)), {
        vapidDetails: keys,
        TTL: TTL_SECONDS,
        timeout: 5000,
        urgency: "high",
        topic,
      });
      if (after === "sent") sent++;
      await settle("push_subscriptions", sql`endpoint = ${sub.endpoint}`, sub.failures, after, { platform: true, status });
    }
    // The app's phones (D919), each token once however many stores it follows, as the browsers' endpoints above.
    const devices = app
      ? await typedRows(
          z.object({ platform: z.enum(["android", "ios"]), token: col.text, failures: col.int, admin_locale: col.textOrNull }),
          sql`
            select distinct on (d.token) d.platform, d.token, d.failures, a.admin_locale
            from commerce.push_devices d join commerce.accounts a on a.id = d.account_id
            where a.platform_admin and a.disabled_at is null
            order by d.token, d.last_sent_at desc nulls last
          `,
        )
      : [];
    for (const device of devices) {
      const after = await sendApp({ platform: device.platform, token: device.token }, payloadFor(adminLangOf(device.admin_locale)), TTL_SECONDS);
      if (after === "sent") sent++;
      await settle("push_devices", sql`token = ${device.token}`, device.failures, after, { platform: true, os: device.platform });
    }
  } catch (error) {
    log("error", "push.platform_failed", {}, error);
  }
  return sent;
}
