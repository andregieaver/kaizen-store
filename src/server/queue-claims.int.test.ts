import { randomUUID } from "node:crypto";

import { sql, type SQL, type SQLWrapper } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { Db } from "@/db/client";

/**
 * A job's claim takes no more than its limit, and takes the oldest. Written `where id in (select … limit n for update skip locked)`, the
 * limit is not one when Postgres plans a nested loop with that subquery on its inner side: it runs again for every row of the queue, passes
 * over the rows this same statement has claimed and finds the next ones, so one run claims the whole backlog. Postgres picks that plan when
 * its statistics say the queue is nearly empty, which is how a queue looks just before a backlog. So each queue here is analysed while it
 * holds one row, then gets more than its limit, oldest first, and its job runs. `queue-claims.scan.test.ts` keeps the shape out of `src`.
 *
 * All of it happens in a transaction that is rolled back. The job's own claim runs for real, but is told it found nothing, so nothing is
 * sent, fetched or settled.
 */

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, getAll: () => [], set: () => {}, delete: () => {} }), headers: async () => new Headers() }));

const inside = vi.hoisted(() => ({ tx: null as Db | null }));
vi.mock("@/db/client", async (original) => {
  const real = await original<typeof import("@/db/client")>();
  return { ...real, db: () => inside.tx ?? real.db() };
});

const { closeDb, db } = await import("@/db/client");
const { makeStore } = await import("./trust-fixtures");
const { uuidList } = await import("./sql-arrays");
const { runActivityPushes } = await import("./activities");
const { sendAdConversions } = await import("./ad-conversions");
const { syncDueFeeds } = await import("./calendar-sync");
const { runFlows } = await import("./flows");
const { runFollowUps } = await import("./follow-up-runner");
const { deliverDue } = await import("./integrations");
const { runLegalUpkeep } = await import("./legal-writer");
const { watchPlatformRivalPrices, watchRivals, watchRivalSites, watchServicePrices } = await import("./market-rivals");
const { watchSearchTerms } = await import("./market-search");
const { sendPlatformAdConversions } = await import("./platform-ad-conversions");
const { deliverPlatformDue } = await import("./platform-integrations");
const { runTaskAssignedEmails } = await import("./projects-notices");
const { sendDueBookingReminders } = await import("./shopper-emails");
const { processStoreEvents } = await import("./staff-alerts");
const { processInboundEmails } = await import("./support-inbound");

let store: string;
let account: string;

beforeAll(async () => {
  const made = await makeStore("queues");
  store = made.id;
  account = made.account.id;
  await db().execute(sql`update commerce.stores set features = features || array['appointments', 'bookings'] where id = ${store}::uuid`);
});

type Queue = {
  table: string;
  /** What the claim names a row by, where that is not `id`. */
  key?: string;
  /** The most the job claims in one statement: its own limit. */
  limit: number;
  job: () => Promise<unknown>;
  /** Adds the rows of `r`, each due, with what they refer to first (under the row's own id). `r.n` is a row's place, `r.at` a time within the last hour. */
  rows: (r: SQL) => SQL[];
};

const rivals = (r: SQL) => sql`
  insert into commerce.market_rivals (id, store_id, market_code, name, host, added_by, site_read_at)
  select r.id, ${store}::uuid, 'NO', 'Rival', r.id || '.example.com', ${account}::uuid, r.at - interval '90 days' from ${r}`;

const QUEUES: Queue[] = [
  {
    table: "activities",
    limit: 200,
    job: () => runActivityPushes(),
    rows: (r) => [sql`insert into commerce.activities (id, store_id, kind, title, due_at) select r.id, ${store}::uuid, 'task', 'Ring back', r.at from ${r}`],
  },
  {
    table: "ad_conversions",
    limit: 20,
    job: () => sendAdConversions(),
    rows: (r) => [
      sql`insert into commerce.form_submissions (id, store_id, block_id, kind, visitor, status, path, locale)
          select r.id, ${store}::uuid, 'form', 'message', 'visitor', 'sent', '/', 'nb-NO' from ${r}`,
      sql`insert into commerce.ad_conversions (id, store_id, submission_id, platform, event, next_at)
          select r.id, ${store}::uuid, r.id, 'meta', 'lead', r.at from ${r}`,
    ],
  },
  {
    table: "assistant_follow_ups",
    limit: 2,
    job: () => runFollowUps(),
    rows: (r) => [
      sql`insert into commerce.assistant_conversations (id, account_id) select r.id, ${account}::uuid from ${r}`,
      sql`insert into commerce.assistant_follow_ups (id, store_id, account_id, conversation_id, task, due_at, time_zone)
          select r.id, ${store}::uuid, ${account}::uuid, r.id, 'Look at the orders', r.at, 'Europe/Oslo' from ${r}`,
    ],
  },
  {
    table: "bookings",
    limit: 100,
    job: () => sendDueBookingReminders(),
    rows: (r) => [
      sql`insert into commerce.booking_resources (id, store_id, name, hours, kind) select r.id, ${store}::uuid, 'Room', '{}'::jsonb, 'unit' from ${r}`,
      sql`insert into commerce.orders (id, store_id, number, market_code, currency, locale, email, status, subtotal_minor, tax_minor, total_minor, billing_address, shipping_address)
          select r.id, ${store}::uuid, r.id::text, 'NO', 'NOK', 'nb-NO', 'kari@example.com', 'paid', 10000, 2000, 10000, '{}'::jsonb, '{}'::jsonb from ${r}`,
      sql`insert into commerce.bookings (id, store_id, product_id, resource_id, order_id, status, starts_at, ends_at, blocked_from, blocked_to, created_at)
          select r.id, ${store}::uuid, (select id from commerce.products where store_id = ${store}::uuid order by id limit 1), r.id, r.id, 'confirmed',
            r.at + interval '3 hours', r.at + interval '4 hours', r.at + interval '3 hours', r.at + interval '4 hours', r.at - interval '30 days' from ${r}`,
    ],
  },
  {
    table: "calendar_feeds",
    limit: 20,
    job: () => syncDueFeeds(),
    rows: (r) => [
      sql`insert into commerce.booking_resources (id, store_id, name, hours) select r.id, ${store}::uuid, 'Kari', '{}'::jsonb from ${r}`,
      sql`insert into commerce.calendar_feeds (id, store_id, resource_id, name, url, synced_at)
          select r.id, ${store}::uuid, r.id, 'Home', 'https://calendar.example.com/', r.at from ${r}`,
    ],
  },
  {
    table: "checklist_items",
    limit: 200,
    job: () => runTaskAssignedEmails(),
    rows: (r) => [
      sql`insert into commerce.checklists (id, store_id, title) select r.id, ${store}::uuid, 'List' from ${r}`,
      sql`insert into commerce.checklist_items (id, store_id, checklist_id, title, assigned_at) select r.id, ${store}::uuid, r.id, 'Task', r.at from ${r}`,
    ],
  },
  {
    table: "flow_runs",
    limit: 200,
    job: () => runFlows(),
    rows: (r) => [
      sql`insert into commerce.flows (id, store_id, name, trigger) select r.id, ${store}::uuid, 'Welcome', 'subscriber.subscribed' from ${r}`,
      sql`insert into commerce.marketing_subscribers (id, store_id, email, locale, status, source, consent_text, consented_at, token)
          select r.id, ${store}::uuid, r.id || '@example.com', 'nb-NO', 'subscribed', 'account', 'Yes please', r.at, rpad(r.id::text, 43, 'x') from ${r}`,
      sql`insert into commerce.flow_runs (id, store_id, flow_id, version, subscriber_id, entry_key, wake_at)
          select r.id, ${store}::uuid, r.id, 1, r.id, 'entry', r.at from ${r}`,
    ],
  },
  {
    table: "integration_deliveries",
    limit: 50,
    job: () => deliverDue(),
    rows: (r) => [
      sql`insert into commerce.integration_deliveries (id, store_id, provider, event, next_attempt_at) select r.id, ${store}::uuid, 'zapier', 'order.paid', r.at from ${r}`,
    ],
  },
  {
    table: "legal_ai_settings",
    key: "store_id",
    limit: 5,
    job: () => runLegalUpkeep(),
    rows: (r) => [
      sql`insert into commerce.stores (id, slug, name) select r.id, 'queue-' || replace(r.id::text, '-', ''), 'Queue' from ${r}`,
      sql`insert into commerce.legal_ai_settings (store_id, enabled, checked_at) select r.id, true, r.at - interval '7 days' from ${r}`,
    ],
  },
  {
    table: "market_rivals",
    limit: 2,
    job: () => watchRivalSites(),
    rows: (r) => [rivals(r)],
  },
  {
    table: "platform_ad_conversions",
    limit: 20,
    job: () => sendPlatformAdConversions(),
    rows: (r) => [
      sql`insert into commerce.access_requests (id, email, name, store_name) select r.id, r.id || '@example.com', 'Kari', 'Kari' from ${r}`,
      sql`insert into commerce.platform_ad_conversions (id, request_id, platform, event, next_at) select r.id, r.id, 'meta', 'sign_up', r.at from ${r}`,
    ],
  },
  {
    table: "platform_integration_deliveries",
    limit: 25,
    job: () => deliverPlatformDue(),
    rows: (r) => [sql`insert into commerce.platform_integration_deliveries (id, provider, event, next_attempt_at) select r.id, 'zapier', 'store.created', r.at from ${r}`],
  },
  {
    table: "platform_rival_prices",
    limit: 2,
    job: () => watchPlatformRivalPrices(),
    rows: (r) => [
      sql`insert into commerce.platform_rival_prices (id, platform, plan, price_minor, currency, interval, source, checked_on, added_by)
          select r.id, 'Another', r.id::text, 2900, 'EUR', 'month', 'https://another.example.com/', current_date - 1000 + r.n, ${account}::uuid from ${r}`,
    ],
  },
  {
    table: "rival_offers",
    limit: 3,
    job: () => watchRivals(),
    rows: (r) => [
      rivals(r),
      sql`insert into commerce.rival_offers (id, store_id, rival_id, address, name, price_minor, currency, availability, read_at)
          select r.id, ${store}::uuid, r.id, 'https://rival.example.com/apron', 'Apron', 19900, 'NOK', 'in_stock', r.at - interval '90 days' from ${r}`,
    ],
  },
  {
    table: "rival_service_prices",
    limit: 2,
    job: () => watchServicePrices(),
    rows: (r) => [
      rivals(r),
      sql`insert into commerce.rival_service_prices (id, store_id, rival_id, service, price_minor, currency, per, source, checked_on, added_by)
          select r.id, ${store}::uuid, r.id, 'Haircut', 49900, 'NOK', 'once', 'https://rival.example.com/prices', current_date - 1000 + r.n, ${account}::uuid from ${r}`,
    ],
  },
  {
    table: "search_terms",
    limit: 2,
    job: () => watchSearchTerms(),
    rows: (r) => [
      sql`insert into commerce.search_terms (id, store_id, market_code, term, added_by, checked_at)
          select r.id, ${store}::uuid, 'NO', r.id::text, ${account}::uuid, r.at - interval '90 days' from ${r}`,
    ],
  },
  {
    table: "store_events",
    limit: 100,
    job: () => processStoreEvents(),
    rows: (r) => [sql`insert into commerce.store_events (id, store_id, event, subject_id, next_attempt_at) select r.id, ${store}::uuid, 'order.paid', r.id, r.at from ${r}`],
  },
  {
    table: "support_inbound_emails",
    limit: 20,
    job: () => processInboundEmails(),
    rows: (r) => [
      sql`insert into commerce.support_inbound_emails (id, provider_id, store_id, routed, from_address, received_at, created_at)
          select r.id, r.id::text, ${store}::uuid, true, 'kari@example.com', r.at, r.at from ${r}`,
    ],
  },
];

const dialect = new PgDialect();
const textOf = (query: SQLWrapper | string) => (typeof query === "string" ? query : dialect.sqlToQuery(query.getSQL()).sql);

/** The transaction as the job sees it: a claim is made, and the job is told there was nothing to take. */
const claimsOnly = (tx: Db): Db =>
  new Proxy(tx, {
    get(target, property, receiver) {
      if (property !== "execute") return Reflect.get(target, property, receiver);
      return async (query: SQLWrapper | string) => {
        const rows = await target.execute(query);
        return /\bskip locked\b/i.test(textOf(query)) ? [] : rows;
      };
    },
  });

class Rollback extends Error {}

/** Rows the queue has worked off before. Their pages stay, so Postgres goes on expecting the one row it counted, however many are added. */
const PAST = 600;
/** How many more than its limit the queue then holds. */
const MORE = 10;

/** Which rows one run of `job` claims, by age (1 is the oldest), from a queue that was analysed with one row and then filled past its limit. */
async function claimed({ table, key = "id", limit, rows, job }: Queue): Promise<number[]> {
  const ids = Array.from({ length: limit + MORE + 1 }, () => randomUUID());
  const queue = sql.raw(`commerce.${table}`);
  const from = (first: number, some: string[]) => sql`(
    select id, place, ${first}::int + place::int as n, now() - interval '1 hour' + make_interval(secs => ${first}::int + place) as at
    from unnest(${uuidList(some)}) with ordinality as listed (id, place) order by place
  ) r`;
  let places: number[] = [];
  await db()
    .transaction(async (tx) => {
      const add = async (first: number, some: string[]) => {
        for (const statement of rows(from(first, some))) await tx.execute(statement);
      };
      /** Each row as it stands: a claim is what changes one. */
      const standing = async () =>
        new Map((await tx.execute<{ key: string; row: string }>(sql`select ${sql.identifier(key)}::text as key, q::text as row from ${queue} q`)).map((q) => [q.key, q.row]));
      await add(0, Array.from({ length: PAST }, () => randomUUID()));
      await tx.execute(sql`delete from ${queue}`);
      await add(limit + MORE, ids.slice(-1));
      await tx.execute(sql`analyze ${queue}`);
      await add(0, ids.slice(0, -1));
      const before = await standing();
      expect(before.size).toBe(ids.length);
      // Of the plans Postgres may pick, the one that broke the limit: the queue read row by row as it was filled, the subquery run for each.
      for (const off of ["indexscan", "bitmapscan", "sort", "hashagg"]) await tx.execute(sql.raw(`set local enable_${off} = off`));
      inside.tx = claimsOnly(tx);
      try {
        await job();
      } finally {
        inside.tx = null;
      }
      const after = await standing();
      places = ids.flatMap((id, i) => (before.get(id) === after.get(id) ? [] : [i + 1]));
      throw new Rollback();
    })
    .catch((error) => {
      if (!(error instanceof Rollback)) throw error;
    });
  return places;
}

afterAll(async () => {
  // What `analyze` counted stays when the transaction does not: the tables are counted again as they are.
  await db().execute(sql.raw(`analyze ${QUEUES.map((q) => `commerce.${q.table}`).join(", ")}`));
  await closeDb();
});

describe("a job claims no more of its queue than its limit", () => {
  it.each(QUEUES)("commerce.$table: the $limit oldest", async (queue) => {
    expect(await claimed(queue)).toEqual(Array.from({ length: queue.limit }, (_, i) => i + 1));
  });

  it("would notice: the shape this replaced claims more than its limit here", async () => {
    const queue = QUEUES.find((q) => q.table === "integration_deliveries")!;
    const unsafe = sql`
      update commerce.integration_deliveries set next_attempt_at = now() + interval '5 minutes'
      where id in (
        select id from commerce.integration_deliveries where status = 'pending' and next_attempt_at <= now()
        order by next_attempt_at limit ${queue.limit} for update skip locked
      )`;
    expect((await claimed({ ...queue, job: () => db().execute(unsafe) })).length).toBeGreaterThan(queue.limit);
  });
});
