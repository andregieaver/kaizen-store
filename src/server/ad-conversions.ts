import "server-only";

import { createHash } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { adRequest, AD_EVENTS, AD_HOSTS, FORM_AD_EVENTS, normaliseEmail, normalisePhone, type AdEvent, type AdPlatform, type Conversion, type FormAdEvent } from "@/lib/ad-payloads";
import { cleanAdSignals, type AdSignals } from "@/lib/ad-signals";
import { consentCookieName } from "@/lib/cookie-consent";
import { storeSiteUrl } from "@/lib/paths";
import { signupAdSignals } from "@/lib/platform-ad-conversions";
import { siteUrl } from "@/lib/site";
import { majorAmount } from "@/lib/shop-events";

import { liveConnections } from "./ad-connections";
import { houseStoreId } from "./house-customers";
import { testPayment } from "./payment-mode-sql";
import { cookieValue } from "./signal-tags";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * Server-side conversion events (wave 5 unit I2, D303, `docs/wave-5-marketing.md` 12.3). A cart keeps the shopper's marketing consent and the
 * ad platforms' ids (`recordAdSignals()`, from `/api/ads/signals`); an order takes them from its cart by trigger. The every-minute marketing job
 * queues a checkout started and a purchase for each order that may send (`queueAdConversions()`: consent on its cart, a shopper's checkout, not
 * copied, a host's, restricted, test mode or gift cards only) and sends them (`sendAdConversions()`), each once per platform with the order's id
 * as the event id. Nothing personal leaves Kaizena Flow unless the owner chose *Enhanced*, and then only hashes.
 *
 * A form's enquiry and an email-list sign-up are sent the same way (D1027): the submission keeps the visitor's consent and ids from the moment
 * it was sent (`formAdFacts()`, `src/server/forms.ts`), an enquiry is queued once it is sent and a sign-up once it is on the list, with the
 * submission's id as the event id, and no value. Kaizena Flow's own pages send on its own store's connections.
 */

type Row = Record<string, unknown>;

/** Writes (or with consent withdrawn, clears) the ids on the store's open carts named by the shopper's own cart cookies. */
export async function recordAdSignals(storeId: string, cartIds: string[], consent: boolean, input: unknown): Promise<number> {
  if (cartIds.length === 0) return 0;
  const signals = cleanAdSignals(input);
  const rows = consent
    ? await db().execute<Row>(sql`
        update commerce.carts set ad_consent_at = coalesce(ad_consent_at, now()), ad_signals = coalesce(ad_signals, '{}'::jsonb) || ${JSON.stringify(signals)}::jsonb
        where store_id = ${storeId}::uuid and id = any(${`{${cartIds.join(",")}}`}::uuid[]) and status = 'open'
        returning id
      `)
    : await db().execute<Row>(sql`
        update commerce.carts set ad_consent_at = null, ad_signals = null
        where store_id = ${storeId}::uuid and id = any(${`{${cartIds.join(",")}}`}::uuid[]) and status = 'open'
        returning id
      `);
  return rows.length;
}

/** Orders that may send a conversion: a shopper's own checkout with consent on its cart, no copy, host, restricted or gift-card-only order. */
const ELIGIBLE = sql`(o.ad_consent_at is not null and o.source = 'checkout' and o.copied_from is null and o.host_id is null
  and o.restricted_at is null
  and exists (select 1 from commerce.order_lines l left join commerce.product_variants v on v.id = l.variant_id
    left join commerce.products p on p.id = v.product_id where l.order_id = o.id and coalesce(p.kind, 'goods') <> 'gift_card'))`;

/** A purchase: a captured payment that is not Stripe's test mode. */
const PURCHASED = sql`(exists (select 1 from commerce.payments p where p.store_id = o.store_id and p.order_id = o.id and p.status = 'captured')
  and not exists (select 1 from commerce.payments p where p.store_id = o.store_id and p.order_id = o.id and ${testPayment("p")}))`;

/** What a form submission keeps for the ad platforms (D1027): the consent's moment, the ids, and the email's hash for *Enhanced*. */
export type FormAdFacts = { at: string; signals: AdSignals; emailHash: string | null };

/**
 * The visitor's marketing consent and the ad platforms' ids at the moment a form is sent (D1027), read from the request's cookies as
 * Kaizena Flow's sign-up reads them (`signupAdSignals()`): null without consent, or while the store has no ad platform on, so nothing is
 * kept that could never be sent. The email's hash only while a connection is at the *Enhanced* level.
 */
export async function formAdFacts(storeId: string | null, email: string | null, cookieHeader: string | null, now = new Date()): Promise<FormAdFacts | null> {
  const store = storeId ?? (await houseStoreId());
  if (!store || !cookieHeader) return null;
  const signals = signupAdSignals((name) => cookieValue(cookieHeader, name), cookieValue(cookieHeader, consentCookieName(store)));
  if (!signals) return null;
  const levels = await typedRows(z.object({ level: col.text }), sql`select data_level as level from commerce.ad_connections where store_id = ${store}::uuid and "on"`);
  if (levels.length === 0) return null;
  const address = email ? normaliseEmail(email) : "";
  const emailHash = address.includes("@") && levels.some((l) => l.level === "enhanced") ? sha256(address) : null;
  return { at: now.toISOString(), signals, emailHash };
}

/** The store a submission's conversions go out on: its own, or Kaizena Flow's store for Kaizena Flow's own pages. */
const FORM_STORE = sql`coalesce(f.store_id, commerce.house_store())`;

/** Submissions that may send (D1027): consent at the time, an enquiry once sent, a sign-up once the person is on the list. */
const FORM_ELIGIBLE = sql`(f.ad_consent_at is not null and (
  (f.kind in ('message', 'quote') and f.status in ('sent', 'logged', 'failed'))
  or (f.kind = 'subscription' and f.token_hash is null and f.status in ('sent', 'logged', 'failed'))))`;

/**
 * Queues each eligible order's events for every connection that is on, and each eligible form's enquiry or sign-up (D1027); a row once
 * made is never made again. One statement for both, as the five-minute route counts them (`query-budget.int.test.ts`).
 */
export async function queueAdConversions(): Promise<number> {
  const row = await typedRow(z.object({ queued: col.int }), sql`
    with orders as (
      insert into commerce.ad_conversions (store_id, order_id, platform, event)
      select o.store_id, o.id, c.platform, e.event
      from commerce.orders o
      join commerce.ad_connections c on c.store_id = o.store_id and c."on"
      cross join (values ('begin_checkout'), ('purchase')) as e(event)
      where o.created_at > now() - interval '7 days' and ${ELIGIBLE}
        and (e.event = 'begin_checkout' or ${PURCHASED})
        and commerce.store_is_active(o.store_id)
      on conflict (store_id, order_id, platform, event) do nothing
      returning 1
    ), forms as (
      insert into commerce.ad_conversions (store_id, submission_id, platform, event)
      select ${FORM_STORE}, f.id, c.platform, case f.kind when 'subscription' then 'sign_up' else 'lead' end
      from commerce.form_submissions f
      join commerce.ad_connections c on c.store_id = ${FORM_STORE} and c."on"
      where f.created_at > now() - interval '7 days' and ${FORM_ELIGIBLE} and commerce.store_is_active(${FORM_STORE})
      on conflict (submission_id, platform, event) do nothing
      returning 1
    )
    select ((select count(*) from orders) + (select count(*) from forms))::int as queued
  `);
  return row?.queued ?? 0;
}

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/** The order's facts as a conversion; the hashes only at the *Enhanced* level. */
async function conversionOf(storeId: string, orderId: string, event: AdEvent, enhanced: boolean): Promise<Conversion | null> {
  const [order] = await db().execute<Row>(sql`
    select o.id, o.currency, o.total_minor, o.created_at, o.email, o.billing_address->>'phone' as phone, o.ad_signals, s.slug,
      (select max(p.created_at) from commerce.payments p where p.store_id = o.store_id and p.order_id = o.id and p.status = 'captured') as paid_at
    from commerce.orders o join commerce.stores s on s.id = o.store_id
    where o.store_id = ${storeId}::uuid and o.id = ${orderId}::uuid and ${ELIGIBLE}
  `);
  if (!order) return null;
  const lines = await db().execute<Row>(sql`
    select coalesce(nullif(l.sku, ''), l.variant_id::text, l.id::text) as id, l.quantity, l.unit_price_minor
    from commerce.order_lines l where l.store_id = ${storeId}::uuid and l.order_id = ${orderId}::uuid
  `);
  const currency = String(order.currency);
  const when = new Date(String(event === "purchase" && order.paid_at ? order.paid_at : order.created_at));
  const email = order.email ? normaliseEmail(String(order.email)) : "";
  const phone = order.phone ? normalisePhone(String(order.phone)) : null;
  return {
    event,
    eventId: String(order.id),
    time: Math.floor(when.getTime() / 1000),
    currency,
    value: majorAmount(Number(order.total_minor), currency),
    lines: lines.map((l) => ({ id: String(l.id), quantity: Number(l.quantity), price: majorAmount(Number(l.unit_price_minor), currency) })),
    signals: cleanAdSignals(order.ad_signals) as AdSignals,
    pageUrl: storeSiteUrl(String(order.slug)),
    ...(enhanced ? { hashes: { ...(email.includes("@") ? { email: sha256(email) } : {}), ...(phone ? { phone: sha256(phone) } : {}) } } : {}),
  };
}

/** A submission's facts as a conversion (D1027): no value and no lines; the email's hash only at the *Enhanced* level. */
async function formConversionOf(submissionId: string, event: FormAdEvent, enhanced: boolean): Promise<Conversion | null> {
  const form = await typedRow(
    z.object({ id: col.uuid, created_at: col.timestamp, confirmed_at: col.timestamp.nullable(), path: col.text, ad_signals: z.unknown(), ad_email_hash: col.text.nullable(), slug: col.text.nullable() }),
    sql`
      select f.id, f.created_at, f.confirmed_at, f.path, f.ad_signals, f.ad_email_hash, s.slug
      from commerce.form_submissions f left join commerce.stores s on s.id = f.store_id
      where f.id = ${submissionId}::uuid and ${FORM_ELIGIBLE}
    `,
  );
  if (!form) return null;
  const when = new Date(event === "sign_up" && form.confirmed_at ? form.confirmed_at : form.created_at);
  return {
    event,
    eventId: form.id,
    time: Math.floor(when.getTime() / 1000),
    // Not sent: an enquiry and a sign-up carry no value.
    currency: "EUR",
    value: 0,
    lines: [],
    signals: cleanAdSignals(form.ad_signals) as AdSignals,
    pageUrl: new URL(form.path, form.slug ? storeSiteUrl(form.slug) : siteUrl()).toString(),
    ...(enhanced && form.ad_email_hash ? { hashes: { email: form.ad_email_hash } } : {}),
  };
}

export const SEND_TRIES = 3;

/** An event as a run takes it: an order's, or a form submission's. */
const DUE_ROW = z.object({
  id: col.uuid,
  store_id: col.uuid,
  order_id: col.uuid.nullable(),
  submission_id: col.uuid.nullable(),
  platform: col.text,
  event: z.enum([...AD_EVENTS, ...FORM_AD_EVENTS]),
  tries: col.int,
});

type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal }) => Promise<{ ok: boolean; status: number }>;

/** Sends the due events, a batch at a time; a failure is tried again later, three times in all, then kept as failed with its answer. */
export async function sendAdConversions({ deadline = Date.now() + 40_000, fetcher = fetch as unknown as Fetch } = {}): Promise<{ sent: number; skipped: number; failed: number }> {
  const done = { sent: 0, skipped: 0, failed: 0 };
  while (Date.now() < deadline) {
    const due = await typedRows(DUE_ROW, sql`
      with due as materialized (select id from commerce.ad_conversions where status = 'pending' and next_at <= now() order by next_at limit 20 for update skip locked)
      update commerce.ad_conversions c set next_at = now() + interval '5 minutes'
      from due where c.id = due.id
      returning c.id, c.store_id, c.order_id, c.submission_id, c.platform, c.event, c.tries
    `);
    if (due.length === 0) break;
    const connections = new Map<string, Awaited<ReturnType<typeof liveConnections>>>();
    for (const row of due) {
      const storeId = String(row.store_id);
      if (!connections.has(storeId)) connections.set(storeId, await liveConnections(storeId));
      const connection = connections.get(storeId)!.find((c) => c.platform === row.platform);
      const finish = async (status: "sent" | "skipped" | "failed" | "pending", answer: string | null, tries = Number(row.tries)) => {
        await db().execute(sql`
          update commerce.ad_conversions set status = ${status}, answer = ${answer}, tries = ${tries},
            sent_at = ${status === "sent" ? sql`now()` : sql`sent_at`},
            next_at = now() + make_interval(mins => ${5 * 2 ** tries})
          where id = ${String(row.id)}::uuid
        `);
        if (status === "sent") done.sent++;
        else if (status === "skipped") done.skipped++;
        else if (status === "failed") done.failed++;
      };
      if (!connection) {
        await finish("skipped", "not_connected");
        continue;
      }
      const enhanced = connection.dataLevel === "enhanced";
      const conversion = row.submission_id
        ? await formConversionOf(String(row.submission_id), row.event as FormAdEvent, enhanced)
        : await conversionOf(storeId, String(row.order_id), row.event as AdEvent, enhanced);
      if (!conversion) {
        await finish("skipped", "not_eligible");
        continue;
      }
      const request = adRequest(connection, conversion);
      if (!request) {
        await finish("skipped", "nothing_to_match");
        continue;
      }
      // Only the platform's own host, ever.
      if (new URL(request.url).host !== AD_HOSTS[connection.platform as AdPlatform]) {
        await finish("failed", "bad_host");
        continue;
      }
      const tries = Number(row.tries) + 1;
      try {
        const answer = await fetcher(request.url, { method: "POST", headers: request.headers, body: request.body, signal: AbortSignal.timeout(5000) });
        if (answer.ok) await finish("sent", String(answer.status), tries);
        else await finish(tries >= SEND_TRIES || (answer.status >= 400 && answer.status < 500 && answer.status !== 429) ? "failed" : "pending", `http_${answer.status}`, tries);
      } catch (error) {
        await finish(tries >= SEND_TRIES ? "failed" : "pending", error instanceof Error && error.name === "TimeoutError" ? "timeout" : "network", tries);
      }
    }
  }
  return done;
}

/** Clears the ids from orders 90 days after they were made (the daily job): what was sent is sent, and nothing more is needed. */
export async function pruneAdSignals(): Promise<number> {
  const rows = await db().execute<Row>(sql`
    update commerce.orders set ad_signals = null where ad_signals is not null and created_at < now() - interval '90 days' returning 1
  `);
  return rows.length;
}

/** The last seven days per platform, by outcome and reason, for the settings page: counts only, never an order or a person. */
export async function adConversionCounts(storeId: string): Promise<{ platform: AdPlatform; status: string; answer: string | null; n: number }[]> {
  const rows = await db().execute<Row>(sql`
    select platform, status, case when status = 'sent' then null else answer end as answer, count(*)::int as n
    from commerce.ad_conversions where store_id = ${storeId}::uuid and created_at > now() - interval '7 days'
    group by 1, 2, 3 order by 1, 2
  `);
  return rows.map((r) => ({ platform: String(r.platform) as AdPlatform, status: String(r.status), answer: r.answer ? String(r.answer) : null, n: Number(r.n) }));
}
