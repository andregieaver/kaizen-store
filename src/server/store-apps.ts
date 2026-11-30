import "server-only";

import { randomBytes } from "node:crypto";

import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { accessOf, appOrigin, appPathsOf } from "@/lib/access";
import { handoffParts, handoffValid, type HandoffInput } from "@/lib/access-handoff";
import { ACCESS_EVENTS, PURCHASE_EVENTS } from "@/lib/integrations";
import { minorUnitDigits } from "@/lib/money";
import { decryptSecret, encryptSecret } from "@/lib/secret-box";
import { checkEndpointUrl } from "@/lib/webhook-signature";
import type { WebhookSubject } from "@/lib/webhook-topics";

import { makeApiToken, revokeApiToken } from "./api-tokens";
import { audit, type Membership } from "./auth";
import { encryptionKey } from "./encryption-key";
import { memberCan } from "./permissions";
import { hostProblem } from "./replicate-fetch";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * The store's own apps (D922, D912 step 2): an app of the owner's own that its plans give access in, as Kaizena Life is for the Kaizena
 * Life store. *Connect your own app* under a plan makes three things at once and shows two of them once: the app (`store_apps`), its
 * events endpoint (`webhook_endpoints.store_app_id`, sent `access.*` for the plans linked to it and nothing else, signed with its secret),
 * and a token that reads `/api/admin/v1/access` and nothing else (`access:read`, shown in the store's API tokens as any token is). The same
 * secret signs the hand-off: the app sends its user to the store with its own reference for them (`?app=&ref=&ts=&sig=`), and the purchase,
 * the subscription and every event and answer carry it, so the app never matches by email. Owners only; the only writer of these rows.
 */

/** Most own apps a store keeps. */
export const STORE_APPS_MAX = 5;

/** What an app's endpoint is sent: access to its plans (D922) and purchases of its products (D923). */
const APP_TOPICS = [...ACCESS_EVENTS, ...PURCHASE_EVENTS].map((e) => e.id);

export type StoreApp = {
  id: string;
  name: string;
  appUrl: string;
  appPaths: string[];
  products: { id: string; title: string }[];
  events: { hint: string; enabled: boolean; failingSince: string | null; lastStatus: string | null; lastAt: string | null } | null;
  tokenPrefix: string | null;
  createdAt: string;
};

const APP_ROW = z.object({
  id: col.uuid,
  name: col.text,
  app_url: col.text,
  app_paths: z.array(z.string()),
  products: z.array(z.object({ id: z.string(), title: z.string() })),
  hint: col.textOrNull,
  enabled: col.bool.nullable(),
  failing_since: col.timestamp.nullable(),
  last_status: col.textOrNull,
  last_at: col.timestamp.nullable(),
  prefix: col.textOrNull,
  created_at: col.timestamp,
});

const iso = (value: Date | string | null) => (value === null ? null : new Date(value).toISOString());

/** The store's own apps, oldest first, each with the plans it is linked to and how its events are doing. */
export async function storeAppsOf(storeId: string): Promise<StoreApp[]> {
  const rows = await typedRows(
    APP_ROW,
    sql`
      select a.id, a.name, a.app_url, a.app_paths, a.created_at,
        coalesce((select json_agg(json_build_object('id', p.id, 'title', coalesce(
              (select t.title from commerce.product_translations t where t.store_id = p.store_id and t.product_id = p.id order by t.locale limit 1), p.handle))
            order by p.handle)
          from commerce.plan_apps pa join commerce.products p on p.store_id = pa.store_id and p.id = pa.product_id
          where pa.store_id = a.store_id and pa.app_id = a.id), '[]') as products,
        e.hint, e.enabled, e.failing_since, last.status as last_status, last.created_at as last_at,
        (select t.prefix from commerce.api_tokens t where t.store_id = a.store_id and t.id = a.token_id and t.revoked_at is null) as prefix
      from commerce.store_apps a
      left join commerce.webhook_endpoints e on e.store_id = a.store_id and e.store_app_id = a.id
      left join lateral (
        select d.status, d.created_at from commerce.integration_deliveries d where d.endpoint_id = e.id order by d.created_at desc limit 1
      ) last on true
      where a.store_id = ${storeId}::uuid
      order by a.created_at, a.id
    `,
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    appUrl: r.app_url,
    appPaths: r.app_paths,
    products: r.products,
    events: r.hint === null ? null : { hint: r.hint, enabled: r.enabled === true, failingSince: iso(r.failing_since), lastStatus: r.last_status, lastAt: iso(r.last_at) },
    tokenPrefix: r.prefix,
    createdAt: iso(r.created_at)!,
  }));
}

export type ConnectProblem = "owner" | "name" | "app_url" | "events_url" | "address" | "paths" | "plan" | "key" | "limit" | "token";
export type ConnectOutcome = { ok: true; id: string; secret: string; token: string } | { ok: false; problem: ConnectProblem; detail?: string };

/** Whether a product is one of the store's plans. */
async function isPlan(storeId: string, productId: string): Promise<boolean> {
  const row = await typedRow(
    z.object({ ok: col.bool }),
    sql`select exists (select 1 from commerce.products where store_id = ${storeId}::uuid and id = ${productId}::uuid and kind = 'plan') as ok`,
  );
  return row?.ok === true;
}

async function isProduct(storeId: string, productId: string): Promise<boolean> {
  const row = await typedRow(
    z.object({ ok: col.bool }),
    sql`select exists (select 1 from commerce.products where store_id = ${storeId}::uuid and id = ${productId}::uuid) as ok`,
  );
  return row?.ok === true;
}

/**
 * *Connect your own app* under a plan: the app's name, its address (an https origin, where *Open {app}* goes and where the store's own
 * domains send its paths), and its events address. Answers the signing secret and the token, each shown once and never again.
 */
export async function connectOwnApp(
  member: Membership,
  input: { name: string; appUrl: string; eventsUrl: string; productId: string; appPaths?: string },
): Promise<ConnectOutcome> {
  if (!memberCan(member, "owner")) return { ok: false, problem: "owner" };
  const storeId = member.store.id;
  const name = input.name.replace(/\s+/g, " ").trim();
  if (name.length < 1 || name.length > 80) return { ok: false, problem: "name" };
  const origin = appOrigin(input.appUrl);
  if (!origin) return { ok: false, problem: "app_url" };
  const events = checkEndpointUrl(input.eventsUrl);
  if (!events.ok) return { ok: false, problem: "events_url", detail: events.problem };
  const blocked = await hostProblem(new URL(events.url).hostname);
  if (blocked) return { ok: false, problem: "address", detail: blocked };
  const paths = appPathsOf(input.appPaths ?? "");
  if (paths === null) return { ok: false, problem: "paths" };
  if (!(await isPlan(storeId, input.productId))) return { ok: false, problem: "plan" };
  const key = encryptionKey();
  if (!key) return { ok: false, problem: "key" };
  const count = await typedRow(z.object({ n: col.int }), sql`select count(*)::int as n from commerce.store_apps where store_id = ${storeId}::uuid`);
  if ((count?.n ?? 0) >= STORE_APPS_MAX) return { ok: false, problem: "limit" };

  const token = await makeApiToken(member, { name: `${name} (app)`.slice(0, 80), scopes: ["access:read"] });
  if (!token.ok) return { ok: false, problem: token.problem === "limit" ? "limit" : "token" };
  const secret = `whsec_${randomBytes(32).toString("base64url")}`;
  const id = await db().transaction(async (tx) => {
    const app = await typedRow(
      z.object({ id: col.uuid }),
      sql`
        insert into commerce.store_apps (store_id, name, app_url, app_paths, token_id, created_by)
        values (${storeId}::uuid, ${name}, ${origin}, ${`{${paths.join(",")}}`}::text[], ${token.id}::uuid, ${member.account.id}::uuid)
        returning id
      `,
      tx,
    );
    if (!app) throw new Error("The app was not written.");
    await tx.execute(sql`
      insert into commerce.webhook_endpoints (store_id, name, url_encrypted, hint, secret_encrypted, topics, store_app_id, created_by)
      values (${storeId}::uuid, ${name}, ${encryptSecret(events.url, key)}, ${events.hint}, ${encryptSecret(secret, key)},
        ${`{${APP_TOPICS.join(",")}}`}::text[], ${app.id}::uuid, ${member.account.id}::uuid)
    `);
    await tx.execute(sql`insert into commerce.plan_apps (store_id, product_id, app_id) values (${storeId}::uuid, ${input.productId}::uuid, ${app.id}::uuid)`);
    return app.id;
  });
  await audit(member.account.id, storeId, "integration.own_app_connected", { products: 1, paths: paths.length }, { target: { type: "store_app", id } });
  return { ok: true, id, secret, token: token.token };
}

/**
 * Links a product to one of the store's own apps, or takes the link away: a plan's subscribers' access is the app's from the next change on
 * (D922), and an order of the product bought once is told to the app from its payment on (D923).
 */
export async function linkProduct(member: Membership, appId: string, productId: string, on: boolean): Promise<boolean> {
  if (!memberCan(member, "owner")) return false;
  const storeId = member.store.id;
  if (on) {
    if (!(await isProduct(storeId, productId))) return false;
    const rows = await db().execute(sql`
      insert into commerce.plan_apps (store_id, product_id, app_id)
      select ${storeId}::uuid, ${productId}::uuid, a.id from commerce.store_apps a where a.store_id = ${storeId}::uuid and a.id = ${appId}::uuid
      on conflict on constraint plan_apps_product_app_key do nothing
      returning app_id
    `);
    if (rows.length === 0) return false;
  } else {
    await db().execute(sql`delete from commerce.plan_apps where store_id = ${storeId}::uuid and app_id = ${appId}::uuid and product_id = ${productId}::uuid`);
  }
  await audit(member.account.id, storeId, on ? "integration.own_app_linked" : "integration.own_app_unlinked", {}, { target: { type: "store_app", id: appId } });
  return true;
}

/** Changes the paths of the store's own domains that belong to the app (`/app`, `/sign-in`); they reach the store's addresses within seconds. */
export async function setAppPaths(member: Membership, appId: string, text: string): Promise<"ok" | "paths" | "gone"> {
  if (!memberCan(member, "owner")) return "gone";
  const paths = appPathsOf(text);
  if (paths === null) return "paths";
  const rows = await db().execute(sql`
    update commerce.store_apps set app_paths = ${`{${paths.join(",")}}`}::text[]
    where store_id = ${member.store.id}::uuid and id = ${appId}::uuid returning id
  `);
  if (rows.length === 0) return "gone";
  await audit(member.account.id, member.store.id, "integration.own_app_paths", { paths: paths.length }, { target: { type: "store_app", id: appId } });
  return "ok";
}

/** Removes an app: its token stops working, its endpoint and its links go; the subscriptions keep the reference it gave them. */
export async function removeOwnApp(member: Membership, appId: string): Promise<boolean> {
  if (!memberCan(member, "owner")) return false;
  const row = await typedRow(
    z.object({ token_id: col.uuid.nullable() }),
    sql`delete from commerce.store_apps where store_id = ${member.store.id}::uuid and id = ${appId}::uuid returning token_id`,
  );
  if (!row) return false;
  if (row.token_id) await revokeApiToken(member, row.token_id);
  await audit(member.account.id, member.store.id, "integration.own_app_removed", {}, { target: { type: "store_app", id: appId } });
  return true;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The hand-off
// ---------------------------------------------------------------------------------------------------------------------------------

/** A hand-off checked against its app's secret: the app and the reference, or null when it is not the app's or has run out. */
export async function checkedHandoff(storeId: string, input: HandoffInput): Promise<{ appId: string; ref: string; appName: string; appUrl: string } | null> {
  const parts = handoffParts(input);
  const key = encryptionKey();
  if (!parts || !key) return null;
  const row = await typedRow(
    z.object({ id: col.uuid, name: col.text, app_url: col.text, secret: col.text }),
    sql`
      select a.id, a.name, a.app_url, e.secret_encrypted as secret
      from commerce.store_apps a join commerce.webhook_endpoints e on e.store_id = a.store_id and e.store_app_id = a.id
      where a.store_id = ${storeId}::uuid and a.id = ${parts.app}::uuid
    `,
  );
  if (!row) return null;
  let secret: string;
  try {
    secret = decryptSecret(row.secret, key);
  } catch {
    return null;
  }
  return handoffValid(parts, secret) ? { appId: row.id, ref: parts.ref, appName: row.name, appUrl: row.app_url } : null;
}

/** The subscriber's own page of the app's user's running paid plan, by the app's reference: where *Change plan* is. Null without one. */
export async function runningPlanPageOf(storeId: string, appId: string, ref: string): Promise<string | null> {
  const row = await typedRow(
    z.object({ manage_token: col.text }),
    sql`
      select s.manage_token from commerce.subscriptions s
      where s.store_id = ${storeId}::uuid and s.app_id = ${appId}::uuid and s.app_ref = ${ref}
        and s.status in ('active', 'past_due', 'paused') and s.total_minor > 0
      order by s.created_at desc limit 1
    `,
  );
  return row?.manage_token ?? null;
}

/** Puts the app's reference on the cart a plan was just chosen in, from a checked hand-off: the order and the subscription take it from there. */
export async function markCartForApp(storeId: string, cartId: string, handoff: { appId: string; ref: string }): Promise<void> {
  await db().execute(sql`
    update commerce.carts set app_id = ${handoff.appId}::uuid, app_ref = ${handoff.ref}
    where store_id = ${storeId}::uuid and id = ${cartId}::uuid and status = 'open'
  `);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Access, as the app reads it
// ---------------------------------------------------------------------------------------------------------------------------------

const ACCESS_ROW = z.object({
  id: col.uuid,
  app_id: col.uuid.nullable(),
  app_ref: col.textOrNull,
  email: col.text,
  status: col.text,
  cancel_at_period_end: col.bool,
  cancel_at: col.timestamp.nullable(),
  current_period_end: col.timestamp.nullable(),
  interval: col.text,
  interval_count: col.int,
  created_at: col.timestamp,
  updated_at: col.timestamp,
  product_id: col.uuid.nullable(),
  handle: col.textOrNull,
  title: col.textOrNull,
  variant_id: col.uuid.nullable(),
  sku: col.textOrNull,
});

/** The subscription's columns and its plan's line linked to the app (none when its plan is not linked to it). */
const accessSelect = (appId: string) => sql`
  select s.id, s.app_id, s.app_ref, s.email, s.status::text as status, s.cancel_at_period_end, s.cancel_at, s.current_period_end,
    s.interval::text as interval, s.interval_count, s.created_at, s.updated_at,
    linked.product_id, linked.handle, linked.title, linked.variant_id, linked.sku
  from commerce.subscriptions s
  left join lateral (
    select p.id as product_id, p.handle, v.id as variant_id, l.sku,
      -- The plan's name in the subscription's language, else its first.
      coalesce((select t.title from commerce.product_translations t where t.store_id = p.store_id and t.product_id = p.id
        order by (t.locale = s.locale) desc, t.locale limit 1), p.handle) as title
    from commerce.subscription_lines l
    join commerce.product_variants v on v.store_id = l.store_id and v.id = l.variant_id
    join commerce.products p on p.store_id = v.store_id and p.id = v.product_id
    join commerce.plan_apps pa on pa.store_id = p.store_id and pa.product_id = p.id and pa.app_id = ${appId}::uuid
    where l.store_id = s.store_id and l.subscription_id = s.id
    limit 1
  ) linked on true
`;

function accessOut(row: z.output<typeof ACCESS_ROW>, appId: string): WebhookSubject<"access"> {
  const linked = row.product_id !== null;
  const access = accessOf({ status: row.status, cancelAtPeriodEnd: row.cancel_at_period_end, cancelAt: row.cancel_at, currentPeriodEnd: row.current_period_end });
  // A subscription whose plan is no longer linked to the app gives no access in it, and says nothing of the plan it is on now.
  const now = linked ? access : { active: false, state: "ended" as const, until: null, renews: false };
  return {
    id: row.id,
    // The reference is the app's that gave it: another app linked to the same plan never sees it.
    ref: row.app_id === appId ? row.app_ref : null,
    email: row.email,
    ...now,
    plan: linked
      ? { product_id: row.product_id!, handle: row.handle ?? "", title: row.title ?? "", variant_id: row.variant_id!, sku: row.sku, interval: row.interval, interval_count: row.interval_count }
      : null,
    started_at: iso(row.created_at)!,
    updated_at: iso(row.updated_at)!,
  };
}

/** One subscriber's access as an app sees it (its event's `data.access`, or `GET /access/{id}`); null when the app was never linked to it. */
export async function accessFor(storeId: string, appId: string, subscriptionId: string, opts: { linkedOnly?: boolean } = {}): Promise<WebhookSubject<"access"> | null> {
  const row = await typedRow(ACCESS_ROW, sql`${accessSelect(appId)} where s.store_id = ${storeId}::uuid and s.id = ${subscriptionId}::uuid`);
  if (!row) return null;
  if (opts.linkedOnly && row.product_id === null) return null;
  return accessOut(row, appId);
}

/** The access an event to an endpoint of the store's own app carries: the endpoint's app decides which plans and reference it may see. */
export async function accessForEndpoint(storeId: string, endpointId: string | null, subscriptionId: string): Promise<{ access: WebhookSubject<"access"> } | null> {
  if (!endpointId) return null;
  const app = await typedRow(
    z.object({ app: col.uuid }),
    sql`select store_app_id as app from commerce.webhook_endpoints where store_id = ${storeId}::uuid and id = ${endpointId}::uuid and store_app_id is not null`,
  );
  if (!app) return null;
  const access = await accessFor(storeId, app.app, subscriptionId);
  return access && { access };
}

const PURCHASE_ROW = z.object({
  id: col.uuid,
  number: col.text,
  app_id: col.uuid.nullable(),
  app_ref: col.textOrNull,
  email: col.text,
  currency: col.currency,
  paid_at: col.timestamp.nullable(),
  total_minor: col.minor,
  refunded_minor: col.minor,
  lines: z.array(
    z.object({
      id: z.guid(),
      product_id: z.guid(),
      handle: z.string(),
      title: z.string(),
      variant_id: z.guid(),
      sku: z.string().nullable(),
      quantity: z.number().int(),
      total_minor: z.coerce.number(),
    }),
  ),
});

/**
 * One order as an app sees it (D923): its one-off lines of products linked to the app, what has been refunded of it, and the app's reference
 * only when the order carries this app's. Null when the order holds none of the app's products.
 */
export async function purchaseFor(storeId: string, appId: string, orderId: string): Promise<WebhookSubject<"purchase"> | null> {
  const row = await typedRow(
    PURCHASE_ROW,
    sql`
      select o.id, o.number, o.app_id, o.app_ref, o.email, trim(o.currency) as currency, o.total_minor,
        -- When it was paid: the order's own record of it, else its first captured payment.
        coalesce(
          (select min(e.created_at) from commerce.order_events e where e.store_id = o.store_id and e.order_id = o.id and e.type = 'order.paid'),
          (select min(p.created_at) from commerce.payments p where p.store_id = o.store_id and p.order_id = o.id and p.status = 'captured')
        ) as paid_at,
        coalesce((
          select sum(r.amount_minor) from commerce.refunds r join commerce.payments p on p.store_id = r.store_id and p.id = r.payment_id
          where p.store_id = o.store_id and p.order_id = o.id and r.status = 'succeeded' and r.kind in ('money', 'store_credit')
        ), 0) as refunded_minor,
        coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', l.id, 'product_id', p.id, 'handle', p.handle, 'variant_id', v.id, 'sku', l.sku, 'quantity', l.quantity, 'total_minor', l.total_minor,
            -- The product's name in the order's language, else its first; the line's own title when it has none.
            'title', coalesce((select t.title from commerce.product_translations t where t.store_id = p.store_id and t.product_id = p.id
              order by (t.locale = o.locale) desc, t.locale limit 1), l.title)
          ) order by l.id)
          from commerce.order_lines l
          join commerce.product_variants v on v.store_id = l.store_id and v.id = l.variant_id
          join commerce.products p on p.store_id = v.store_id and p.id = v.product_id
          join commerce.plan_apps pa on pa.store_id = p.store_id and pa.product_id = p.id and pa.app_id = ${appId}::uuid
          where l.store_id = o.store_id and l.order_id = o.id and l.selling_plan_id is null
        ), '[]'::jsonb) as lines
      from commerce.orders o
      where o.store_id = ${storeId}::uuid and o.id = ${orderId}::uuid
    `,
  );
  if (!row || row.lines.length === 0) return null;
  const units = (minor: number) => minor / 10 ** minorUnitDigits(row.currency);
  return {
    id: row.id,
    number: row.number,
    // The reference is the app's that gave it: another app linked to a product of the same order never sees it.
    ref: row.app_id === appId ? row.app_ref : null,
    email: row.email,
    currency: row.currency,
    paid_at: iso(row.paid_at),
    total: units(row.total_minor),
    refunded: units(row.refunded_minor),
    lines: row.lines.map((l) => ({
      id: l.id,
      product_id: l.product_id,
      handle: l.handle,
      title: l.title,
      variant_id: l.variant_id,
      sku: l.sku,
      quantity: l.quantity,
      total: units(l.total_minor),
    })),
  };
}

/** The purchase an event to an endpoint of the store's own app carries: the endpoint's app decides which lines and reference it may see. */
export async function purchaseForEndpoint(storeId: string, endpointId: string | null, orderId: string): Promise<{ purchase: WebhookSubject<"purchase"> } | null> {
  if (!endpointId) return null;
  const app = await typedRow(
    z.object({ app: col.uuid }),
    sql`select store_app_id as app from commerce.webhook_endpoints where store_id = ${storeId}::uuid and id = ${endpointId}::uuid and store_app_id is not null`,
  );
  if (!app) return null;
  const purchase = await purchaseFor(storeId, app.app, orderId);
  return purchase && { purchase };
}

/** The store's own app a token reads access for (its `token_id`); null for any other token. */
export async function appOfToken(storeId: string, tokenId: string): Promise<string | null> {
  const row = await typedRow(
    z.object({ id: col.uuid }),
    sql`select id from commerce.store_apps where store_id = ${storeId}::uuid and token_id = ${tokenId}::uuid`,
  );
  return row?.id ?? null;
}

/**
 * Access to the app's plans, newest first, by email or the app's reference, and only who has (or has not) access with `active`: the rows of a
 * page (`page.where` and `page.limit` from the Admin API's `paging()`, on `s.created_at` and `s.id`), one more than the page to tell a next.
 */
export async function accessList(
  storeId: string,
  appId: string,
  filter: { email?: string | null; ref?: string | null; active?: boolean | null },
  page: { where: SQL; limit: number },
): Promise<{ id: string; created_at: string; cursor_at: string; access: WebhookSubject<"access"> }[]> {
  const rows = await typedRows(
    ACCESS_ROW.extend({ cursor_at: col.text }),
    sql`
      select q.*, to_char(q.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as cursor_at from (
        ${accessSelect(appId)}
        where s.store_id = ${storeId}::uuid and s.status <> 'pending' and ${page.where}
          ${filter.email ? sql`and lower(s.email) = lower(${filter.email})` : sql``}
          ${filter.ref ? sql`and s.app_id = ${appId}::uuid and s.app_ref = ${filter.ref}` : sql``}
          ${filter.active === true ? sql`and s.status = 'active'` : filter.active === false ? sql`and s.status <> 'active'` : sql``}
      ) q
      where q.product_id is not null
      order by q.created_at desc, q.id desc
      limit ${page.limit + 1}
    `,
  );
  return rows.map((r) => ({ id: r.id, created_at: r.created_at, cursor_at: r.cursor_at, access: accessOut(r, appId) }));
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Open the app
// ---------------------------------------------------------------------------------------------------------------------------------

/** Where a subscription's plan is used: the first of the store's own apps it is linked to, by name and address. */
export async function appOfSubscription(storeId: string, subscriptionId: string): Promise<{ name: string; url: string } | null> {
  const row = await typedRow(
    z.object({ name: col.text, app_url: col.text }),
    sql`
      select a.name, a.app_url
      from commerce.subscription_lines l
      join commerce.product_variants v on v.store_id = l.store_id and v.id = l.variant_id
      join commerce.plan_apps pa on pa.store_id = v.store_id and pa.product_id = v.product_id
      join commerce.store_apps a on a.store_id = pa.store_id and a.id = pa.app_id
      where l.store_id = ${storeId}::uuid and l.subscription_id = ${subscriptionId}::uuid
      order by a.created_at limit 1
    `,
  );
  return row ? { name: row.name, url: row.app_url } : null;
}

/** Where an order's plan is used: the app of the subscription the order started. */
export async function appOfOrder(storeId: string, orderId: string): Promise<{ name: string; url: string } | null> {
  const row = await typedRow(
    z.object({ id: col.uuid }),
    sql`select id from commerce.subscriptions where store_id = ${storeId}::uuid and first_order_id = ${orderId}::uuid limit 1`,
  );
  return row ? appOfSubscription(storeId, row.id) : null;
}
