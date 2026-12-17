import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { PLATFORM_TIME_ZONE } from "@/lib/admin-date";
import { ADMIN_LANG_FACTS, adminLangOf } from "@/lib/admin-lang";
import { BOOKS_WORDS } from "@/lib/admin-words/books";
import { todayIn } from "@/lib/analytics-period";
import { featureOn } from "@/lib/store-features";
import { watchText } from "@/lib/turnover-watch";
import { type AttentionItem, DRAFT_EXPIRING_DAYS, EDIT_EXPIRING_DAYS, LOW_STOCK_AT, type SalesFigure, type StoreFigures } from "@/lib/control-center";
import { totalOf } from "@/lib/ai-usage";
import { can, type PermissionKey } from "@/lib/permissions";

import { limitsReachedCount } from "./usage";
import { usageRows } from "./ai-usage";
import { queueCounts, queueFiguresOf } from "./attention";
import type { Account } from "./auth";
import { isUntouchedDemo } from "./demo-content";
import { pgUuidArray } from "./pg-arrays";
import { col, typedRows } from "./typed-rows";
import { OWED_LINE, OWED_UNITS } from "./analytics-sql";
import { invoiceAttention } from "./invoices";
import { privacyAttention } from "./privacy-attention";
import { returnAttention } from "./return-attention";
import { taxAttention } from "./tax-attention";
import { taxReturnsAttention } from "./tax-returns-attention";
import { turnoverWatch } from "./turnover-watch";
import { workAttention } from "./work-attention";
import { WORK_WORDS } from "@/lib/admin-words/work";
import { EDIT_REFUND_OWED_SQL } from "./edit-refund-owed";
import { FLAG_NEWS_DAYS } from "@/lib/register-facts";
import { orgNumberSql } from "./register-sql";

type Row = Record<string, unknown>;

/** An order paid for: a captured payment, online or at the venue. */
/** Paid: a captured payment. History copied from another store (D129) has none, and is left out by name as well. */
const paid = sql`(o.copied_from is null and exists (select 1 from commerce.payments p where p.order_id = o.id and p.status = 'captured'))`;

/** One of the latest orders across the member's stores; `timeZone` is its own store's, so its day is that store's (D786). */
export type LatestOrder = { id: string; number: string; storeSlug: string; storeName: string; timeZone: string; name: string | null; status: string; totalMinor: number; currency: string; placedAt: string };

export type ControlCenter = {
  stores: StoreFigures[];
  latest: LatestOrder[];
  ai: { requests: number; failed: number };
};

/** The ids of the stores in which the member holds `key`. */
const idsWith = (rows: Row[], key: PermissionKey) =>
  rows.filter((r) => can({ role: r.role as "owner" | "admin", kind: r.kind === "collaborator" ? "collaborator" : "staff", permissions: r.role_id ? ((r.role_permissions ?? []) as string[]).map(String) : null }, key)).map((r) => String(r.id));

const idList = (ids: string[]) => sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `);

/** The folded counts of orders' work, one row per store where the member may read orders (bloat review step 2.32). */
const ORDER_COUNTS = z.object({
  store_id: col.uuid,
  draft_n: col.int,
  draft_oldest: col.timestampOrNull,
  draft_expiring: col.int,
  partly_n: col.int,
  partly_oldest: col.timestampOrNull,
  change_n: col.int,
  change_expiring: col.int,
  hand_pickup: col.int,
  hand_oldest_pickup: col.timestampOrNull,
  hand_local: col.int,
  terms_overdue: col.int,
  owed_n: col.int,
  companies_flagged: col.int,
  companies_flagged_first: col.textOrNull,
});

/**
 * The bird's-eye view of every store an account works in (D107): status,
 * plan, payments, the last 7 days' sales against the 7 before, orders waiting
 * to be sent, stock running out, Work's attention items for the stores that use it, and the latest orders (`onlyStore`: one
 * store's, for its own overview). One statement for the stores, then one wave for everything else, for all stores together and counted
 * here in code (D94): the counts that share a key set are one statement (the orders' six, bloat review step 2.32), and the queues of
 * `queueCounts()` are one statement too. Per store are read only
 * the threshold watch of stores with an open book and the plan's limits (kept a minute), both started in the same wave.
 *
 * What a member sees follows what they may open (wave 1, 1f review): a collaborator whose time has run out is not a member of the store
 * at all (`expires_at`, whether or not the daily job has marked it), and a figure is counted only for a store where the member holds
 * the key of the area it comes from: sales, orders waiting and the latest orders (with customers' names) need `orders:read`, stock
 * `products:read`, the plan `billing:read`. A store's figure the member may not see is left out and named in `hides`, never shown as zero.
 */
export async function controlCenter(account: Account, onlyStore?: string): Promise<ControlCenter> {
  const storeRows = await db().execute<Row>(sql`
    select s.id, s.slug, s.name, s.status, s.setup_completed_at, s.modules, s.features, s.time_zone, s.house, s.demo, m.role, m.kind, m.role_id, sr.permissions as role_permissions,
           p.name as plan_name, b.status as billing_status, b.current_period_end, coalesce(b.cancel_at_period_end, false) as cancelling,
           pr.enabled as payments_on, pr.active_mode,
           exists (select 1 from commerce.stripe_accounts a where a.store_id = s.id and a.mode = 'live' and a.card_payments = 'active') as live_ready,
           -- The paid extensions the store's account has now (D748): their items are asked only of those stores.
           commerce.extension_on(s.id, 'work') as work_ext, commerce.extension_on(s.id, 'deals') as deals_ext,
           commerce.extension_on(s.id, 'support_desk') as support_ext, commerce.extension_on(s.id, 'email_automation') as email_ext,
           commerce.extension_on(s.id, 'projects') as projects_ext,
           -- An open book (at most one per store, ledger_books_open_key): only such a store is asked for its threshold watch (D514).
           exists (select 1 from commerce.ledger_books lb where lb.store_id = s.id and lb.closed_on is null) as has_books,
           -- Expenses kept (D954): a budget this year or a regular expense running; only such a store's owner is asked for its heads-ups.
           (exists (select 1 from commerce.expense_budgets eb where eb.store_id = s.id and eb.year = extract(year from (now() at time zone s.time_zone))::int)
            or exists (select 1 from commerce.recurring_costs rc where rc.store_id = s.id and rc.started_on <= (now() at time zone s.time_zone)::date
                         and (rc.ended_on is null or rc.ended_on >= (now() at time zone s.time_zone)::date))) as keeps_expenses
    from commerce.store_members m
    -- Store templates (D175) are the platform's work, not the account's stores.
    join commerce.stores s on s.id = m.store_id and s.status <> 'closed' and not s.starter and not s.sandbox and not s.workspace
    left join commerce.store_roles sr on sr.store_id = m.store_id and sr.id = m.role_id
    left join commerce.store_plans b on b.store_id = s.id
    left join commerce.plans p on p.id = b.plan_id
    left join commerce.payment_providers pr on pr.store_id = s.id and pr.provider = 'stripe'
    where m.account_id = ${account.id}::uuid and m.disabled_at is null and (m.expires_at is null or m.expires_at > now())${onlyStore ? sql` and s.slug = ${onlyStore}` : sql``}
    order by (m.role = 'owner') desc, lower(s.name), s.slug
  `);
  if (storeRows.length === 0) return { stores: [], latest: [], ai: { requests: 0, failed: 0 } };
  const ids = storeRows.map((r) => String(r.id));
  const onlyId = onlyStore ? ids[0] : null;
  // Where the member may see each kind of figure.
  const orderIds = idsWith(storeRows, "orders:read");
  const productIds = idsWith(storeRows, "products:read");
  // Kaizena Flow's own store has no plan (D466): its plan is hidden as from a role that does not read it, so nobody is asked to choose one.
  const billingIds = new Set(idsWith(storeRows.filter((r) => !r.house), "billing:read"));
  const orderSet = new Set(orderIds);
  // The latest orders across the stores leave demo stores out (D1045): their orders are not real; a demo store's own Home shows its own.
  const demoIds = new Set(storeRows.filter((r) => r.demo === true).map((r) => String(r.id)));
  const latestIds = onlyId ? orderIds : orderIds.filter((id) => !demoIds.has(id));
  const productSet = new Set(productIds);

  // Work's own attention items, for the stores that have it switched on (D122): one set of queries for them all.
  const workStores = storeRows
    .filter((r) => ((r.modules ?? []) as string[]).includes("work") && r.work_ext === true)
    .map((r) => ({ id: String(r.id), slug: String(r.slug), name: String(r.name), timeZone: String(r.time_zone ?? PLATFORM_TIME_ZONE) }));

  // Invoices that wait are the owner's to fix (they change the seller's details or tax profile): other roles are not asked.
  const ownerIds = idsWith(storeRows, "owner");
  // The books (D478) are part of Work (D748): their items are asked only where the account has it.
  const bookOwnerIds = idsWith(storeRows.filter((r) => r.work_ext === true), "owner");
  // Expenses (D954) is the owner's: its heads-ups are asked only of the stores the account owns that keep a budget or a regular expense.
  const expenseStores = storeRows.filter((r) => r.keeps_expenses === true && ownerIds.includes(String(r.id))).map((r) => ({ id: String(r.id), slug: String(r.slug) }));
  // Privacy requests (D162) are shown to those who may open the log: `customers:read`, like the page.
  const customerIds = idsWith(storeRows, "customers:read");
  // Support (D216, step 14): conversations waiting for a person, for the stores where the member may read the desk. Counts only.
  const supportIds = idsWith(storeRows.filter((r) => r.support_ext === true), "support:read");
  // The queues of ecosystem plan E2.1 (`src/server/attention.ts`): disputes need `orders:read` (their page's key), the AI manager's
  // decisions are the owner's (the Autopilot page's), leads and the day's activities need `customers:read` while Deals is on (the
  // leads view's and the *Today* card's), and blog comments `website:read` (the Comments page's).
  const dealIds = new Set(storeRows.filter((r) => r.deals_ext === true && featureOn(((r.features ?? []) as unknown[]).map(String), "sales")).map((r) => String(r.id)));
  const salesCustomerIds = customerIds.filter((id) => dealIds.has(id));
  // Business customers flagged by the register (D891) are read only where the store sells to businesses (`business` on): a shop-only store's
  // home never reads its companies (shop-journey.int.test.ts).
  const businessIds = storeRows.filter((r) => featureOn(((r.features ?? []) as unknown[]).map(String), "business")).map((r) => String(r.id));
  // Flows losing readers (M3.8) are Email automation's (D748): asked only where the account has it, for those who may read marketing.

  const none = <T>() => Promise.resolve<T[]>([]);
  // Reviews (D301 G3) are asked only when a store the member may read products of has the feature on.
  const reviewIds = storeRows.filter((r) => productSet.has(String(r.id)) && featureOn(((r.features ?? []) as unknown[]).map(String), "reviews")).map((r) => String(r.id));
  // The threshold watch (D514), where the member may read the books and the store has an open book: each threshold near or just passed, in
  // their language. Started in the same wave as the counts.
  const booksReaders = new Set(idsWith(storeRows.filter((r) => r.work_ext === true), "books:read"));
  const lang = adminLangOf(account.adminLocale);
  const watchWords = BOOKS_WORDS[lang].watch;
  const turnoverWatches = Promise.all(
    storeRows
      .filter((r) => booksReaders.has(String(r.id)) && r.has_books === true)
      .map(async (r) => {
        const watch = await turnoverWatch(String(r.id), todayIn(new Date(), String(r.time_zone ?? PLATFORM_TIME_ZONE))).catch(() => null);
        return [String(r.id), (watch?.watches ?? []).map((w) => watchText(w, watchWords, ADMIN_LANG_FACTS[lang].locale))] as const;
      }),
  );
  // Limits of the plan used up (D314), where the member may read the plan; nothing is read for a store whose plan sets none, and the count
  // is kept a minute (`limitsReachedCount()`).
  const limitsReached = Promise.all([...billingIds].map(async (id) => [id, await limitsReachedCount(id).catch(() => 0)] as const));
  const [salesRows, sendRows, stockRows, owedRows, latestRows, usage, workItems, expenseItems, returnItems, taxItems, invoiceItems, taxReturnItems, privacyItems, orderCounts, supportRows, reviewRows, booksRows, requestRows, queues, turnoverRows, limitsRows] = await Promise.all([
    orderIds.length === 0 ? none<Row>() : db().execute<Row>(sql`
      select o.store_id, o.currency,
        coalesce(sum(o.total_minor) filter (where o.placed_at >= now() - interval '7 days'), 0)::bigint as week,
        count(*) filter (where o.placed_at >= now() - interval '7 days')::int as orders,
        coalesce(sum(o.total_minor) filter (where o.placed_at < now() - interval '7 days'), 0)::bigint as prior,
        count(*) filter (where o.placed_at < now() - interval '7 days')::int as prior_orders
      from commerce.orders o
      where o.store_id in (${idList(orderIds)}) and o.placed_at >= now() - interval '14 days'
        and o.status <> 'cancelled' and ${paid}
      group by o.store_id, o.currency
    `),
    orderIds.length === 0 ? none<Row>() : db().execute<Row>(sql`
      select o.store_id, count(*)::int as n, min(o.placed_at) as oldest
      from commerce.orders o
      where o.store_id in (${idList(orderIds)}) and (o.status = 'paid' or (o.status = 'authorized' and o.capture_mode = 'when_sent')) and o.copied_from is null and o.delivery_method = 'ship'
        and exists (select 1 from commerce.order_lines l where l.order_id = o.id and l.delivery = 'physical')
      group by o.store_id
    `),
    // Stock (D172, docs/analytics.md "On hand", "Warning level"): the sum over ACTIVE locations only (a deactivated one is not for sale), a
    // variant out is one that cannot be sold (`deny` at zero or below), a variant at or below its own warning level is a `low` row of
    // `stock_alerts`, the fixed "3 or fewer" is for variants with no level of their own that still have some (a variant that is gone is out, not low). Draft products count for the warning level, as on the
    // Inventory page's own count (`inventoryCounts().low`); the other two read active products, as before. A demo product (D941) counts in none:
    // it shows the store and is not to be restocked, here as on the Inventory and Products pages.
    productIds.length === 0 ? none<Row>() : db().execute<Row>(sql`
      select x.store_id,
        count(*) filter (where x.product_status = 'active' and x.threshold is null and x.stock > 0 and x.stock <= ${LOW_STOCK_AT})::int as low,
        count(*) filter (where x.product_status = 'active' and x.policy = 'deny' and x.stock <= 0)::int as out,
        count(*) filter (where x.alert = 'low')::int as below_level
      from (
        select v.store_id, v.id, v.stock_policy as policy, v.low_stock_threshold as threshold, p.status as product_status, a.state as alert,
               coalesce(sum(l.on_hand) filter (where loc.active), 0) as stock
        from commerce.product_variants v
        -- A bundle keeps no stock of its own (D322): its components are counted.
        join commerce.products p on p.store_id = v.store_id and p.id = v.product_id and p.status in ('active', 'draft') and p.kind <> 'bundle'
          and not ${isUntouchedDemo(sql`p`)}
        left join commerce.inventory_levels l on l.store_id = v.store_id and l.variant_id = v.id
        left join commerce.inventory_locations loc on loc.store_id = l.store_id and loc.id = l.location_id
        left join commerce.stock_alerts a on a.store_id = v.store_id and a.variant_id = v.id
        where v.store_id in (${idList(productIds)}) and v.active and v.delivery = 'physical'
        group by v.store_id, v.id, v.stock_policy, v.low_stock_threshold, p.status, a.state
      ) x
      group by x.store_id
    `),
    // Units owed on backorder: what paid orders wait for (`OWED_LINE`, the Inventory page's own figure), for the variants it lists.
    productIds.length === 0 ? none<Row>() : db().execute<Row>(sql`
      select o.store_id, coalesce(sum(${OWED_UNITS}), 0)::int as owed
      from commerce.orders o
      join commerce.order_lines ol on ol.store_id = o.store_id and ol.order_id = o.id
      join commerce.product_variants v on v.store_id = ol.store_id and v.id = ol.variant_id and v.active and v.delivery = 'physical'
      join commerce.products p on p.store_id = v.store_id and p.id = v.product_id and p.status in ('active', 'draft')
      where o.store_id in (${idList(productIds)}) and ${OWED_LINE}
      group by o.store_id
    `),
    latestIds.length === 0 ? none<Row>() : db().execute<Row>(sql`
      select o.id, o.number, o.status, o.total_minor, o.currency, o.placed_at, s.slug, s.name as store_name, s.time_zone,
             nullif(o.shipping_address ->> 'name', '') as name
      from commerce.orders o
      join commerce.stores s on s.id = o.store_id
      where o.store_id in (${idList(latestIds)}) and o.status not in ('pending_payment', 'cancelled') and o.copied_from is null
      order by o.placed_at desc
      limit 8
    `),
    // One store's Home reads only its figures and latest orders: the AI figures are the owner's control center's (bloat review step 2.32).
    onlyStore ? Promise.resolve<Awaited<ReturnType<typeof usageRows>>>([]) : usageRows({ days: 7, ownedBy: account.id, storeId: onlyId }),
    workAttention(workStores, WORK_WORDS.en.attention),
    // Expenses' heads-ups (D954): the owner's alone, as Expenses is, in the account's language, asked only of a store that keeps Expenses.
    // Loaded with import(), so the admin's layouts carry none of Expenses (bloat review 1.8).
    expenseStores.length === 0
      ? Promise.resolve(new Map<string, AttentionItem[]>())
      : import("./expense-attention").then(({ expenseAttention }) => expenseAttention(expenseStores, adminLangOf(account.adminLocale))),
    // Withdrawals waiting for a refund, an acknowledgement or an answer (D153).
    returnAttention(orderIds),
    // A VAT number not checked, or an IOSS or OSS registration left half done (D157).
    taxAttention(ids),
    // Paid orders still waiting for an invoice (D159): asked only for the stores where the member is an owner.
    invoiceAttention(ownerIds),
    // OSS and IOSS data not yet exported (D161): the owner's too, asked only for the stores that have such a registration.
    taxReturnsAttention(ownerIds),
    // Privacy requests past their one-month clock or due this week (D162, wave 1g): counts only.
    privacyAttention(customerIds),
    // The counts of orders' work (bloat review step 2.32): one statement for the stores where the member may read orders, a lateral per
    // figure, each with its read's own FROM, joins and WHERE (the store filter is `s.id`, the key set itself). Counts only, never a customer:
    // draft orders sent and not yet paid (D173); orders partly sent (D174, docs/analytics.md "Order changes and parcels": paid, not copied,
    // with a parcel and units still to send, `commerce.order_fulfilment()`, and when the oldest one's first parcel left); order changes
    // waiting for the customer's payment (D174) and those whose pay link ends within EDIT_EXPIRING_DAYS; orders the store hands over itself
    // (D237: the Orders page's *To hand over*, paid pickup orders, and *Local deliveries*, paid or taken out and not delivered, archived and
    // copied orders left out); invoices on payment terms past their due day (D293), not yet paid; and order changes whose refund failed and
    // still owe the customer (D392, `EDIT_REFUND_OWED_SQL`, the order page's figure).
    orderIds.length === 0
      ? none<z.output<typeof ORDER_COUNTS>>()
      : typedRows(
          ORDER_COUNTS,
          sql`
            select s.id as store_id, d.draft_n, d.draft_oldest, d.draft_expiring, p.partly_n, p.partly_oldest, c.change_n, c.change_expiring,
              h.hand_pickup, h.hand_oldest_pickup, h.hand_local, t.terms_overdue, r.owed_n, k.companies_flagged, k.companies_flagged_first
            from unnest(${pgUuidArray(orderIds)}::uuid[]) as s(id)
            left join lateral (
              select count(*)::int as draft_n, min(d.sent_at) as draft_oldest,
                count(*) filter (where d.expires_at is not null and d.expires_at <= now() + make_interval(days => ${DRAFT_EXPIRING_DAYS}))::int as draft_expiring
              from commerce.draft_orders d
              where d.store_id = s.id and d.status = 'sent'
            ) d on true
            left join lateral (
              select count(*)::int as partly_n, min(fs.first_at) as partly_oldest
              from commerce.orders o
              cross join lateral (select min(s2.created_at) as first_at from commerce.shipments s2 where s2.store_id = o.store_id and s2.order_id = o.id and s2.undone_at is null) fs
              where o.store_id = s.id and o.status = 'paid' and o.copied_from is null and fs.first_at is not null
                and commerce.order_fulfilment(o.id) = 'partly_sent'
            ) p on true
            left join lateral (
              select count(*)::int as change_n,
                count(*) filter (where e.expires_at is not null and e.expires_at <= now() + make_interval(days => ${EDIT_EXPIRING_DAYS}))::int as change_expiring
              from commerce.order_edits e
              join commerce.orders o on o.store_id = e.store_id and o.id = e.order_id and o.copied_from is null
              where e.store_id = s.id and e.status = 'awaiting_payment'
            ) c on true
            left join lateral (
              select
                count(*) filter (where o.delivery_method = 'pickup' and (o.status = 'paid' or (o.status = 'authorized' and o.capture_mode = 'when_sent')))::int as hand_pickup,
                min(o.placed_at) filter (where o.delivery_method = 'pickup' and (o.status = 'paid' or (o.status = 'authorized' and o.capture_mode = 'when_sent'))) as hand_oldest_pickup,
                count(*) filter (where o.delivery_method = 'local' and o.status in ('paid', 'fulfilled') and o.delivered_at is null)::int as hand_local
              from commerce.orders o
              where o.store_id = s.id and o.copied_from is null and o.archived_at is null and o.delivery_method in ('pickup', 'local')
                and o.status in ('paid', 'fulfilled')
            ) h on true
            left join lateral (
              select count(*)::int as terms_overdue
              from commerce.order_payment_terms t
              join commerce.orders o on o.store_id = t.store_id and o.id = t.order_id and o.copied_from is null
              where t.store_id = s.id and t.paid_at is null and o.status in ('paid', 'fulfilled') and o.balance_minor > 0
                and t.due_on < commerce.store_day(t.store_id, now())
            ) t on true
            left join lateral (
              select count(*)::int as owed_n
              from commerce.order_edits e
              join commerce.orders o on o.store_id = e.store_id and o.id = e.order_id and o.copied_from is null
              where e.store_id = s.id and e.status = 'applied' and e.difference_minor < 0
                and exists (select 1 from commerce.order_events ev where ev.store_id = e.store_id and ev.order_id = e.order_id and ev.type = 'order.edit_refund_failed')
                and ${EDIT_REFUND_OWED_SQL} > 0
            ) r on true
            left join lateral (${
              businessIds.length === 0
                ? sql`select 0 as companies_flagged, null::text as companies_flagged_first`
                : sql`
              select count(*)::int as companies_flagged, min(cc.id::text) as companies_flagged_first
              from commerce.customer_companies cc
              join commerce.register_companies rc on rc.organisation_number = ${orgNumberSql(sql`cc.organisation_number`)}
              where cc.store_id = s.id and s.id = any(${pgUuidArray(businessIds)}::uuid[]) and cc.organisation_number <> '' and rc.red_flag is not null
                and (cc.payment_terms is not null or rc.flagged_at > now() - make_interval(days => ${FLAG_NEWS_DAYS}))`
            }) k on true
          `,
        ),
    supportIds.length === 0 ? none<Row>() : db().execute<Row>(sql`
      select c.store_id, count(*)::int as waiting
      from commerce.support_conversations c
      where c.store_id in (${idList(supportIds)}) and c.status = 'open' and c.handler = 'queue'
      group by c.store_id
    `),
    // Reviews waiting to be checked (D301 G3), where the feature is on and the member may read products: a count only, never an author.
    reviewIds.length === 0 ? none<Row>() : db().execute<Row>(sql`
      select r.store_id, count(*)::int as waiting
      from commerce.product_reviews r
      where r.store_id in (${idList(reviewIds)}) and r.status = 'pending' and commerce.feature_on(r.store_id, 'reviews')
      group by r.store_id
    `),
    // The store's own books (D478): documents that differ from Tripletex while their entry stands, documents waiting more than a week, and
    // bills overdue or falling due within the week (D492).
    bookOwnerIds.length === 0 ? none<Row>() : db().execute<Row>(sql`
      select b.store_id,
        (select count(*) from commerce.ledger_comparisons c
          join commerce.ledger_entries e on e.book_id = c.book_id and e.source_kind = c.source_kind and e.source_id = c.source_id and e.reverses is null
          where c.book_id = b.id and c.state <> 'agrees' and not exists (select 1 from commerce.ledger_entries r where r.reverses = e.id))::int as differ,
        (select count(*) from commerce.ledger_waiting w where w.book_id = b.id and w.since < now() - interval '7 days')::int as waiting,
        (select count(*) from commerce.supplier_invoices i where i.store_id = b.store_id and i.book_id = b.id and i.paid_entry_id is null
            and i.due_on < commerce.store_day(b.store_id, now()))::int as bills_overdue,
        (select count(*) from commerce.supplier_invoices i where i.store_id = b.store_id and i.book_id = b.id and i.paid_entry_id is null
            and i.due_on between commerce.store_day(b.store_id, now()) and commerce.store_day(b.store_id, now()) + 7)::int as bills_due
      from commerce.ledger_books b
      where b.store_id in (${idList(bookOwnerIds)}) and b.closed_on is null
    `),
    // What the chat assistant passed to the team and waits for a decision (ecosystem plan E1.7): the Support → Requests page.
    supportIds.length === 0
      ? Promise.resolve([] as { store_id: string; requests: number }[])
      : typedRows(
          z.object({ store_id: col.uuid, requests: col.int }),
          sql`
            select a.store_id, count(*)::int as requests
            from commerce.support_actions a
            where a.store_id in (${idList(supportIds)}) and a.confirmer = 'staff' and a.status = 'proposed'
            group by a.store_id
          `,
        ),
    queueCounts(
      {
        disputes: orderIds,
        decisions: ownerIds,
        leads: salesCustomerIds,
        activities: salesCustomerIds,
        comments: idsWith(storeRows, "website:read"),
        questions: supportIds,
        flows: idsWith(storeRows.filter((r) => r.email_ext === true), "marketing:read"),
        tasks: idsWith(storeRows.filter((r) => r.projects_ext === true && featureOn(((r.features ?? []) as unknown[]).map(String), "projects")), "projects:read"),
      },
      account.id,
    ),
    turnoverWatches,
    limitsReached,
  ]);

  // The six Maps of the folded counts, as their own statements gave them: a store's row only where it had something to count.
  const draftRows = orderCounts.filter((r) => r.draft_n > 0).map((r) => ({ store_id: r.store_id, waiting: r.draft_n, oldest: r.draft_oldest, expiring: r.draft_expiring }));
  const partlyRows = orderCounts.filter((r) => r.partly_n > 0).map((r) => ({ store_id: r.store_id, n: r.partly_n, oldest: r.partly_oldest }));
  const changeRows = orderCounts.filter((r) => r.change_n > 0).map((r) => ({ store_id: r.store_id, waiting: r.change_n, expiring: r.change_expiring }));
  const handRows = orderCounts.map((r) => ({ store_id: r.store_id, pickup: r.hand_pickup, oldest_pickup: r.hand_oldest_pickup, local: r.hand_local }));
  const termsRows = orderCounts.map((r) => ({ store_id: r.store_id, overdue: r.terms_overdue }));
  const flaggedBy = new Map(orderCounts.filter((r) => r.companies_flagged > 0).map((r) => [r.store_id, { n: r.companies_flagged, first: r.companies_flagged_first }]));
  const owedEditRows = orderCounts.filter((r) => r.owed_n > 0).map((r) => ({ store_id: r.store_id, n: r.owed_n }));

  const salesBy = new Map<string, SalesFigure[]>();
  for (const r of salesRows) {
    const list = salesBy.get(String(r.store_id)) ?? [];
    list.push({ currency: String(r.currency), week: Number(r.week), prior: Number(r.prior), orders: Number(r.orders), priorOrders: Number(r.prior_orders) });
    salesBy.set(String(r.store_id), list);
  }
  const sendBy = new Map(sendRows.map((r) => [String(r.store_id), r]));
  const stockBy = new Map(stockRows.map((r) => [String(r.store_id), r]));
  const owedBy = new Map(owedRows.map((r) => [String(r.store_id), Number(r.owed)]));
  const draftsBy = new Map(draftRows.map((r) => [String(r.store_id), r]));
  const partlyBy = new Map(partlyRows.map((r) => [String(r.store_id), r]));
  const changesBy = new Map(changeRows.map((r) => [String(r.store_id), r]));
  const owedEditsBy = new Map(owedEditRows.map((r) => [String(r.store_id), Number(r.n)]));
  const supportBy = new Map(supportRows.map((r) => [String(r.store_id), Number(r.waiting)]));
  const requestsBy = new Map(requestRows.filter((r) => r.requests > 0).map((r) => [r.store_id, r.requests]));
  const handBy = new Map(handRows.filter((r) => Number(r.pickup) > 0 || Number(r.local) > 0).map((r) => [String(r.store_id), r]));
  const reviewsBy = new Map(reviewRows.filter((r) => Number(r.waiting) > 0).map((r) => [String(r.store_id), Number(r.waiting)]));
  const termsBy = new Map(termsRows.filter((r) => Number(r.overdue) > 0).map((r) => [String(r.store_id), Number(r.overdue)]));
  const booksBy = new Map(
    booksRows
      .filter((r) => Number(r.differ) > 0 || Number(r.waiting) > 0 || Number(r.bills_overdue) > 0 || Number(r.bills_due) > 0)
      .map((r) => [
        String(r.store_id),
        { differ: Number(r.differ), waiting: Number(r.waiting), billsOverdue: Number(r.bills_overdue), billsDue: Number(r.bills_due) },
      ]),
  );
  const turnoverBy = new Map(turnoverRows.filter(([, texts]) => texts.length > 0));
  const limitsBy = new Map(limitsRows);

  const stores: StoreFigures[] = storeRows.map((r) => {
    const id = String(r.id);
    const on = Boolean(r.payments_on);
    const live = r.active_mode === "live";
    const send = sendBy.get(id);
    const stock = stockBy.get(id);
    const website = !featureOn(((r.features ?? []) as unknown[]).map(String), "shop");
    return {
      slug: String(r.slug),
      name: String(r.name),
      role: r.role as StoreFigures["role"],
      suspended: r.status === "suspended",
      open: Boolean(r.setup_completed_at),
      plan: r.billing_status && billingIds.has(id)
        ? {
            name: r.plan_name ? String(r.plan_name) : "Plan",
            status: String(r.billing_status),
            endsAt: r.current_period_end ? new Date(String(r.current_period_end)).toISOString() : null,
            cancelling: Boolean(r.cancelling),
          }
        : null,
      payments: !on ? "off" : live ? (r.live_ready ? "live" : "setup") : "test",
      sales: (salesBy.get(id) ?? []).sort((a, b) => b.week - a.week),
      toSend: Number(send?.n ?? 0),
      oldestToSend: send?.oldest ? new Date(String(send.oldest)).toISOString() : null,
      lowStock: Number(stock?.low ?? 0),
      outOfStock: Number(stock?.out ?? 0),
      belowLevel: Number(stock?.below_level ?? 0),
      owedUnits: owedBy.get(id) ?? 0,
      // A website (D178 step 5: the online shop off) has no sales or stock to show: left out, as a figure a role does not open.
      ...(website ? { website: true } : {}),
      ...(r.house ? { house: true } : {}),
      ...(r.demo === true ? { demo: true } : {}),
      ...(orderSet.has(id) && productSet.has(id) && billingIds.has(id) && !website
        ? {}
        : { hides: [...(orderSet.has(id) && !website ? [] : (["sales"] as const)), ...(productSet.has(id) && !website ? [] : (["stock"] as const)), ...(billingIds.has(id) ? [] : (["plan"] as const))] }),
      ...(workItems.has(id) ? { work: workItems.get(id) } : {}),
      ...(expenseItems.has(id) ? { expenses: expenseItems.get(id) } : {}),
      ...(returnItems.has(id) ? { returns: returnItems.get(id) } : {}),
      ...(taxItems.has(id) ? { tax: taxItems.get(id) } : {}),
      ...(invoiceItems.has(id) ? { invoices: invoiceItems.get(id) } : {}),
      ...(taxReturnItems.has(id) ? { taxReturns: taxReturnItems.get(id)!.map((r) => ({ text: r.text, path: r.path })) } : {}),
      ...(privacyItems.has(id) ? { privacy: privacyItems.get(id) } : {}),
      ...(draftsBy.has(id)
        ? { drafts: { waiting: Number(draftsBy.get(id)!.waiting), oldestSentAt: draftsBy.get(id)!.oldest ? new Date(String(draftsBy.get(id)!.oldest)).toISOString() : null, expiringSoon: Number(draftsBy.get(id)!.expiring) } }
        : {}),
      ...(partlyBy.has(id) ? { partlySent: { orders: Number(partlyBy.get(id)!.n), oldestFirstParcelAt: partlyBy.get(id)!.oldest ? new Date(String(partlyBy.get(id)!.oldest)).toISOString() : null } } : {}),
      ...(supportBy.has(id) ? { supportWaiting: supportBy.get(id) } : {}),
      ...(requestsBy.has(id) ? { supportRequests: requestsBy.get(id) } : {}),
      ...(handBy.has(id) && !website
        ? { handOver: { pickup: Number(handBy.get(id)!.pickup), oldestPickupAt: handBy.get(id)!.oldest_pickup ? new Date(String(handBy.get(id)!.oldest_pickup)).toISOString() : null, local: Number(handBy.get(id)!.local) } }
        : {}),
      ...(changesBy.has(id) ? { orderChanges: { waiting: Number(changesBy.get(id)!.waiting), expiringSoon: Number(changesBy.get(id)!.expiring) } } : {}),
      ...(owedEditsBy.has(id) ? { editRefundsOwed: owedEditsBy.get(id)! } : {}),
      ...(termsBy.has(id) ? { termsOverdue: termsBy.get(id) } : {}),
      ...(flaggedBy.has(id) ? { companiesFlagged: flaggedBy.get(id) } : {}),
      ...(reviewsBy.has(id) ? { reviewsWaiting: reviewsBy.get(id) } : {}),
      ...(booksBy.has(id) ? { books: booksBy.get(id) } : {}),
      ...(turnoverBy.has(id) ? { turnover: turnoverBy.get(id) } : {}),
      ...((limitsBy.get(id) ?? 0) > 0 ? { limitsReached: limitsBy.get(id) } : {}),
      ...queueFiguresOf(id, queues),
    };
  });

  const ai = totalOf(usage);
  return {
    stores,
    latest: latestRows.map((r) => ({
      id: String(r.id),
      number: String(r.number),
      storeSlug: String(r.slug),
      storeName: String(r.store_name),
      timeZone: String(r.time_zone ?? PLATFORM_TIME_ZONE),
      name: r.name ? String(r.name) : null,
      status: String(r.status),
      totalMinor: Number(r.total_minor),
      currency: String(r.currency),
      placedAt: new Date(String(r.placed_at)).toISOString(),
    })),
    ai: { requests: ai.requests, failed: ai.failed },
  };
}
