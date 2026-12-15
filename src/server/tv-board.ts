import "server-only";

import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";

import { addDays, addYears, daysBetween, startOfMonth, startOfWeek, todayIn } from "@/lib/analytics-period";
import { mainCurrency } from "@/lib/markets";
import {
  attributeOrder,
  CARRIER_DAYS,
  COUNTDOWN_DAYS,
  dayGoal,
  FEED_SIZE,
  LIST_MONTHS,
  listCurve,
  rankRace,
  RECENT_MINUTES,
  TV_REFRESH_MS,
  type BoardFigures,
  type FeedEvent,
  type PeriodCard,
  type RaceRow,
} from "@/lib/tv-board";

import { ACTIVE_MINUTES } from "./analytics-live";
import { monthTargetMinor } from "./analytics-insights";
import { dayOf, dayStart, GIFT_CARD_LINE, PAID, SOLD_AT, soldIn, toMainOne, VOUCHER_NET } from "./analytics-sql";
import { setBased } from "./analytics-totals";
import { orderMessages } from "./order-credit";
import { TO_SEND_SQL } from "./order-list-sql";
import { remembered } from "./short-memory";
import type { Store } from "./stores";
import { checkedRows, col, typedRows } from "./typed-rows";

/**
 * The TV board's figures (D1014, `docs/analytics.md` "TV board"): one read per store, kept `TV_REFRESH_MS` for every TV and owner that asks
 * (`remembered()`, per instance), and the history behind the week, month and year cards for `HISTORY_MS`, as days before today do not change
 * but by a late payment or refund. Every figure is one the analytics pages define (D152): sales are paid orders' revenue without VAT and
 * without gift cards sold, by the day they count as sold, in the main currency (a currency with no rate left out and counted); orders to
 * pack are the Orders list's *To send*; the race credits each paid order once, to the message D761 credits it to, else the campaign its visit
 * came from, else the sale that reduced it.
 */

/** How long the history behind the period cards is kept. */
const HISTORY_MS = 5 * 60_000;
/** Orders older than this are not followed to their delivery (with the carrier, out for delivery, delivered, need a look). */
const PIPELINE_DAYS = 90;
/** Today's paid orders read one by one for the race, newest first; beyond this a day is summed but not raced. */
const RACE_ORDERS_MAX = 20_000;

/** An order of gift cards only is no sale (D300 F4), as in `periodTotals()`. `g.voucher` is the order's `VOUCHER_NET`. */
const NOT_VOUCHERS_ONLY = sql`not (g.voucher > 0 and not exists (select 1 from commerce.order_lines ol
  where ol.store_id = o.store_id and ol.order_id = o.id and not ${GIFT_CARD_LINE}))`;
/** A sale's revenue without VAT and gift cards sold: `periodTotals()`'s `revenue`. */
const REVENUE = sql`(o.total_minor - o.tax_minor - g.voucher)`;
const VOUCHER = sql`cross join lateral (select ${VOUCHER_NET} as voucher) g`;

export async function boardFigures(store: Store, now: Date = new Date()): Promise<BoardFigures> {
  return remembered(`tv:${store.id}`, () => readBoard(store, now), TV_REFRESH_MS);
}

async function readBoard(store: Store, now: Date): Promise<BoardFigures> {
  const today = todayIn(now, store.timeZone);
  const [history, sales, race, funnel, pipeline, feed, list, countdown] = await Promise.all([
    remembered(`tv:history:${store.id}:${today}`, () => readHistory(store, today), HISTORY_MS),
    readToday(store, today, now),
    readRace(store, today, now),
    readFunnel(store, today, now),
    readPipeline(store, today),
    readFeed(store, today),
    readList(store, today),
    readCountdown(store, now),
  ]);
  const minorOn = (day: string) => (day === today ? sales.minor : (history.days.get(day) ?? 0));
  const daysOfMonth = daysBetween(startOfMonth(today), startOfMonth(addDays(startOfMonth(today), 32)));
  const monthStart = startOfMonth(today);
  const monthBeforeToday = Array.from({ length: daysBetween(monthStart, today) }, (_, i) => history.days.get(addDays(monthStart, i)) ?? 0).reduce((a, b) => a + b, 0);
  return {
    at: now.toISOString(),
    today,
    storeName: store.name,
    timeZone: store.timeZone,
    currency: mainCurrency(store),
    counting: store.visitCounting,
    visitorsNow: funnel ? funnel.browsing + funnel.product + funnel.cart + funnel.checkout + funnel.order : null,
    funnel: funnel ? { browsing: funnel.browsing + funnel.order, product: funnel.product, cart: funnel.cart, checkout: funnel.checkout } : null,
    boughtRecently: sales.recent,
    day: { minor: sales.minor, orders: sales.orders, lastWeekMinor: sales.lastWeekMinor, hours: sales.hours },
    week: card(today, startOfWeek(today), 7, (d) => addDays(d, 1), (d) => addDays(d, -364), minorOn, history.days),
    month: card(today, monthStart, daysOfMonth, (d) => addDays(d, 1), (d) => addYears(d, -1), minorOn, history.days),
    year: yearCard(today, minorOn, history.days),
    unconverted: history.unconverted + sales.unconverted,
    dayGoalMinor: dayGoal({ targetMinor: history.target, monthBeforeTodayMinor: monthBeforeToday, daysLeft: daysOfMonth - daysBetween(monthStart, today) }),
    pipeline,
    feed,
    list: { subscribers: list.subscribers, today: list.today, months: listCurve(list.subscribers, history.listNet) },
    race,
    countdown,
  };
}

/** A week's or a month's card: a bar per day from `first`, each against the day `back()` gives; the sums are of the days so far. */
function card(
  today: string,
  first: string,
  length: number,
  next: (day: string) => string,
  back: (day: string) => string,
  minorOn: (day: string) => number,
  history: Map<string, number>,
): PeriodCard {
  const days: string[] = [];
  for (let day = first, i = 0; i < length; i++, day = next(day)) days.push(day);
  const bars = days.map((d) => (d <= today ? minorOn(d) : 0));
  const lastYearBars = days.map((d) => history.get(back(d)) ?? 0);
  const elapsed = days.filter((d) => d <= today).length;
  return { minor: sum(bars), lastYearMinor: sum(lastYearBars.slice(0, elapsed)), bars, lastYearBars, elapsed };
}

/** The year's card: a bar per month; this year so far against last year to the same date. */
function yearCard(today: string, minorOn: (day: string) => number, history: Map<string, number>): PeriodCard {
  const year = Number(today.slice(0, 4));
  const bars = new Array<number>(12).fill(0);
  const lastYearBars = new Array<number>(12).fill(0);
  let lastYearSoFar = 0;
  const lastYearToday = addYears(today, -1);
  for (const [day, minor] of history) {
    const y = Number(day.slice(0, 4));
    const m = Number(day.slice(5, 7)) - 1;
    if (y === year) bars[m] += minor;
    else if (y === year - 1) {
      lastYearBars[m] += minor;
      if (day <= lastYearToday) lastYearSoFar += minor;
    }
  }
  bars[Number(today.slice(5, 7)) - 1] += minorOn(today);
  return { minor: sum(bars), lastYearMinor: lastYearSoFar, bars, lastYearBars, elapsed: Number(today.slice(5, 7)) };
}

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

// ---------------------------------------------------------------------------
// The reads
// ---------------------------------------------------------------------------

type History = { days: Map<string, number>; unconverted: number; target: number | null; listNet: number[] };

const DAY_SUM = z.object({ day: col.text, currency: col.currency, orders: col.minor, revenue: col.minor });
const MONTH_NET = z.object({ month: col.text, net: col.minor });

/** Every day's sales from the first of January last year (or the same week last year, when earlier) to yesterday, the month's target and the list's months. */
async function readHistory(store: Store, today: string): Promise<History> {
  const lastYear = `${Number(today.slice(0, 4)) - 1}-01-01`;
  const sameWeek = addDays(startOfWeek(today), -364);
  const from = sameWeek < lastYear ? sameWeek : lastYear;
  const months = lastMonths(today);
  const [rows, target, net] = await Promise.all([
    setBased(sql`
      select ${dayOf(store, SOLD_AT)}::text as day, o.currency::text as currency, count(*) as orders, coalesce(sum(${REVENUE}), 0) as revenue
      from commerce.orders o ${VOUCHER}
      where o.store_id = ${store.id}::uuid and ${PAID} and ${soldIn(store, { from, to: today })} and ${NOT_VOUCHERS_ONLY}
      group by 1, 2
    `).then((r) => checkedRows(DAY_SUM, r)),
    monthTargetMinor(store, today),
    typedRows(
      MONTH_NET,
      sql`
        select to_char(${dayOf(store, sql`e.created_at`)}, 'YYYY-MM') as month,
          count(*) filter (where e.kind = 'subscribed') - count(*) filter (where e.kind = 'unsubscribed') as net
        from commerce.marketing_consent_events e
        where e.store_id = ${store.id}::uuid and e.created_at >= ${dayStart(store, `${months[0]}-01`)}
        group by 1
      `,
    ),
  ]);
  const days = new Map<string, number>();
  let unconverted = 0;
  for (const row of rows) {
    const day = row.day.slice(0, 10);
    const minor = toMainOne(store, row.currency, row.revenue);
    if (minor === null) unconverted += row.orders;
    else days.set(day, (days.get(day) ?? 0) + minor);
  }
  const byMonth = new Map(net.map((r) => [r.month, r.net]));
  return { days, unconverted, target, listNet: months.map((m) => byMonth.get(m) ?? 0) };
}

/** The last `LIST_MONTHS` months as `YYYY-MM`, oldest first, this month last. */
function lastMonths(today: string): string[] {
  const months: string[] = [];
  for (let month = startOfMonth(today); months.length < LIST_MONTHS; month = startOfMonth(addDays(month, -1))) months.unshift(month.slice(0, 7));
  return months;
}

const HOUR_SUM = z.object({ span: col.text, hour: col.int, currency: col.currency, orders: col.minor, revenue: col.minor, recent: col.minor });

type TodaySales = { minor: number; orders: number; lastWeekMinor: number; hours: number[]; recent: number; unconverted: number };

/** Today's sales by hour, the same weekday a week ago up to this time, and the paid orders of the last `RECENT_MINUTES`. */
async function readToday(store: Store, today: string, now: Date): Promise<TodaySales> {
  const at = sql`${now.toISOString()}::timestamptz`;
  const rows = await typedRows(
    HOUR_SUM,
    sql`
      select case when ${SOLD_AT} >= ${dayStart(store, today)} then 'today' else 'week' end as span,
        extract(hour from ${SOLD_AT} at time zone ${store.timeZone})::int as hour, o.currency::text as currency,
        count(*) as orders, coalesce(sum(${REVENUE}), 0) as revenue,
        count(*) filter (where ${SOLD_AT} > ${at} - make_interval(mins => ${RECENT_MINUTES})) as recent
      from commerce.orders o ${VOUCHER}
      where o.store_id = ${store.id}::uuid and ${PAID} and ${NOT_VOUCHERS_ONLY}
        and (${soldIn(store, { from: today, to: addDays(today, 1) })}
          or (${soldIn(store, { from: addDays(today, -7), to: addDays(today, -6) })} and ${SOLD_AT} <= ${at} - interval '7 days'))
      group by 1, 2, 3
    `,
  );
  const out: TodaySales = { minor: 0, orders: 0, lastWeekMinor: 0, hours: new Array<number>(24).fill(0), recent: 0, unconverted: 0 };
  for (const row of rows) {
    const minor = toMainOne(store, row.currency, row.revenue);
    if (row.span === "week") {
      out.lastWeekMinor += minor ?? 0;
      continue;
    }
    out.recent += row.recent;
    if (minor === null) {
      out.unconverted += row.orders;
      continue;
    }
    out.minor += minor;
    out.orders += row.orders;
    out.hours[Math.min(23, Math.max(0, row.hour))] += minor;
  }
  return out;
}

const RACE_ORDER = z.object({
  id: col.uuid,
  currency: col.currency,
  revenue: col.minor,
  campaign: col.text,
  sale_id: col.textOrNull,
  sale_name: col.textOrNull,
});

/** Today's race (D1014): each paid order of today once, to the message, the visit's campaign or the sale that led to it. */
async function readRace(store: Store, today: string, now: Date): Promise<RaceRow[]> {
  const from = dayStart(store, today);
  const [orders, messages] = await Promise.all([
    typedRows(
      RACE_ORDER,
      sql`
        select o.id, o.currency::text as currency, ${REVENUE} as revenue, coalesce(v.campaign, '') as campaign, s.id as sale_id, s.name as sale_name
        from commerce.orders o ${VOUCHER}
        left join commerce.carts c on c.store_id = o.store_id and c.id = o.cart_id and o.source = 'checkout'
        left join commerce.visits v on v.store_id = c.store_id and v.id = c.visit_id
        left join lateral (
          select e ->> 'id' as id, e ->> 'name' as name
          from commerce.order_lines ol
          cross join lateral jsonb_array_elements(case when jsonb_typeof(ol.campaign_parts) = 'array' then ol.campaign_parts else '[]'::jsonb end) e
          where ol.store_id = o.store_id and ol.order_id = o.id
          union all
          select o.campaign_shipping ->> 'id', o.campaign_shipping ->> 'name' where o.campaign_shipping is not null
          limit 1
        ) s on true
        where o.store_id = ${store.id}::uuid and ${PAID} and ${NOT_VOUCHERS_ONLY} and ${soldIn(store, { from: today, to: addDays(today, 1) })}
        order by ${SOLD_AT} desc
        limit ${RACE_ORDERS_MAX}
      `,
    ),
    orderMessages(store.id, from, now),
  ]);
  const rows = new Map<string, RaceRow>();
  for (const order of orders) {
    const lead = attributeOrder({
      message: messages.get(order.id) ?? null,
      campaign: order.campaign,
      sale: order.sale_id ? { id: order.sale_id, name: order.sale_name ?? "" } : null,
    });
    const minor = toMainOne(store, order.currency, order.revenue);
    if (!lead || minor === null) continue;
    const row = rows.get(lead.key) ?? { key: lead.key, kind: lead.kind, label: lead.kind === "ad" ? order.campaign : lead.kind === "sale" ? (order.sale_name ?? "") : "", minor: 0, orders: 0 };
    row.minor += minor;
    row.orders += 1;
    rows.set(lead.key, row);
  }
  const ranked = rankRace([...rows.values()]);
  const labels = await messageLabels(store.id, ranked.filter((r) => ["email", "flow", "text"].includes(r.kind)).map((r) => r.key));
  // An automation is named by its kind (`automation:{kind}`), which the board puts in its own words.
  return ranked.map((r) => (labels.has(r.key) ? { ...r, label: labels.get(r.key) as string } : r.kind === "automation" ? { ...r, label: r.key.slice("automation:".length) } : r));
}

const LABEL = z.object({ key: col.text, label: col.text });

/** The titles of the store's broadcasts, flows and text campaigns a race names (an automation is named by its kind, in the board's words). */
async function messageLabels(storeId: string, keys: readonly string[]): Promise<Map<string, string>> {
  const ids = (prefix: string) => keys.filter((k) => k.startsWith(prefix)).map((k) => k.split(":")[1]).filter((id) => z.uuid().safeParse(id).success);
  const broadcasts = ids("broadcast:");
  const flows = ids("flow:");
  const texts = ids("text:");
  if (broadcasts.length + flows.length + texts.length === 0) return new Map();
  const list = (values: string[]): SQL => sql`${`{${values.join(",")}}`}::uuid[]`;
  const rows = await typedRows(
    LABEL,
    sql`
      select 'broadcast:' || b.id::text as key, b.title as label from commerce.broadcasts b where b.store_id = ${storeId}::uuid and b.id = any(${list(broadcasts)})
      union all
      select 'flow:' || f.id::text, f.name from commerce.flows f where f.store_id = ${storeId}::uuid and f.id = any(${list(flows)})
      union all
      select 'text:' || t.id::text, t.title from commerce.sms_campaigns t where t.store_id = ${storeId}::uuid and t.id = any(${list(texts)})
    `,
  );
  const byPrefix = new Map(rows.map((r) => [r.key, r.label]));
  // A flow is credited per step (`flow:{flow}:{step}`); its name is the flow's.
  return new Map(keys.flatMap((k) => {
    const label = byPrefix.get(k.startsWith("flow:") ? k.split(":").slice(0, 2).join(":") : k);
    return label === undefined ? [] : [[k, label] as const];
  }));
}

const FUNNEL = z.object({ kind: col.text, visitors: col.minor });

/** Visitors seen in the last `ACTIVE_MINUTES` by the kind of page they saw last; null while the store does not count visits. */
async function readFunnel(store: Store, today: string, now: Date) {
  if (!store.visitCounting) return null;
  const rows = await typedRows(
    FUNNEL,
    sql`
      select coalesce(v.last_kind, 'other') as kind, count(*) as visitors
      from commerce.visits v
      where v.store_id = ${store.id}::uuid and v.day between ${addDays(today, -1)}::date and ${today}::date
        and v.last_seen > ${now.toISOString()}::timestamptz - make_interval(mins => ${ACTIVE_MINUTES})
      group by 1
    `,
  );
  const of = (kind: string) => rows.find((r) => r.kind === kind)?.visitors ?? 0;
  return { browsing: of("other"), product: of("product"), cart: of("cart"), checkout: of("checkout"), order: of("order") };
}

const PIPELINE = z.object({ to_pack: col.minor, with_carrier: col.minor, out_for_delivery: col.minor, delivered_today: col.minor, need_look: col.minor });

/** How many orders are at each step between paid and delivered (D1014), and how many need a look. */
async function readPipeline(store: Store, today: string): Promise<BoardFigures["pipeline"]> {
  const live = sql`sh.store_id = o.store_id and sh.order_id = o.id and sh.undone_at is null`;
  const out = sql`exists (select 1 from commerce.shipment_tracking t join commerce.shipments sh on sh.store_id = t.store_id and sh.id = t.shipment_id
    where t.store_id = o.store_id and t.order_id = o.id and ${live} and t.phase in ('out_for_delivery', 'ready_for_collection'))`;
  const trouble = sql`exists (select 1 from commerce.shipment_tracking t join commerce.shipments sh on sh.store_id = t.store_id and sh.id = t.shipment_id
    where t.store_id = o.store_id and t.order_id = o.id and ${live} and t.phase in ('problem', 'attempted', 'returned_to_sender'))`;
  const [row] = await typedRows(
    PIPELINE,
    sql`
      select
        (select count(*) from commerce.orders o
          where o.store_id = ${store.id}::uuid and o.copied_from is null and o.archived_at is null and ${TO_SEND_SQL}) as to_pack,
        count(*) filter (where o.status = 'fulfilled' and o.delivered_at is null and not ${out} and not ${trouble}
          and exists (select 1 from commerce.shipments sh where ${live} and sh.method = 'parcel'
            and sh.created_at > now() - make_interval(days => ${CARRIER_DAYS}))) as with_carrier,
        count(*) filter (where o.delivered_at is null and o.status in ('paid', 'fulfilled')
          and (${out} or (o.delivery_method = 'pickup' and o.ready_for_pickup_at is not null))) as out_for_delivery,
        count(*) filter (where o.delivered_at >= ${dayStart(store, today)} and o.delivered_at < ${dayStart(store, addDays(today, 1))}) as delivered_today,
        count(*) filter (where o.delivered_at is null and o.status in ('paid', 'fulfilled') and (${trouble} or o.held_at is not null)) as need_look
      from commerce.orders o
      where o.store_id = ${store.id}::uuid and o.copied_from is null and o.archived_at is null
        and o.placed_at > now() - make_interval(days => ${PIPELINE_DAYS})
    `,
  );
  return {
    toPack: row?.to_pack ?? 0,
    withCarrier: row?.with_carrier ?? 0,
    outForDelivery: row?.out_for_delivery ?? 0,
    deliveredToday: row?.delivered_today ?? 0,
    needLook: row?.need_look ?? 0,
  };
}

const FEED_ROW = z.object({
  id: col.text,
  kind: z.enum(["order", "sent", "delivered", "subscribed"]),
  at: col.timestamp,
  currency: col.currency.nullable(),
  revenue: col.minorOrNull,
  country: col.textOrNull,
  items: col.minorOrNull,
  title: col.textOrNull,
});

/** What happened last today: paid orders, parcels sent and delivered, people joining the list. Never a person's name, email or address. */
async function readFeed(store: Store, today: string): Promise<FeedEvent[]> {
  const from = dayStart(store, today);
  const recent = sql`o.placed_at > now() - make_interval(days => ${PIPELINE_DAYS})`;
  const rows = await typedRows(
    FEED_ROW,
    sql`
      (select 'o' || o.id::text as id, 'order' as kind, ${SOLD_AT} as at, o.currency::text as currency, ${REVENUE} as revenue,
          o.market_code::text as country,
          (select coalesce(sum(ol.quantity), 0) from commerce.order_lines ol where ol.store_id = o.store_id and ol.order_id = o.id) as items,
          (select ol.title from commerce.order_lines ol where ol.store_id = o.store_id and ol.order_id = o.id order by ol.total_minor desc, ol.id limit 1) as title
        from commerce.orders o ${VOUCHER}
        where o.store_id = ${store.id}::uuid and ${PAID} and ${NOT_VOUCHERS_ONLY} and ${soldIn(store, { from: today, to: addDays(today, 1) })}
        order by ${SOLD_AT} desc limit ${FEED_SIZE})
      union all
      (select 's' || sh.id::text, 'sent', sh.created_at, null, null, null, null, null
        from commerce.orders o join commerce.shipments sh on sh.store_id = o.store_id and sh.order_id = o.id
        where o.store_id = ${store.id}::uuid and ${recent} and sh.undone_at is null and sh.method = 'parcel' and sh.created_at >= ${from}
        order by sh.created_at desc limit ${FEED_SIZE})
      union all
      (select 'd' || o.id::text, 'delivered', o.delivered_at, null, null, null, null, null
        from commerce.orders o
        where o.store_id = ${store.id}::uuid and ${recent} and o.copied_from is null and o.delivered_at >= ${from}
        order by o.delivered_at desc limit ${FEED_SIZE})
      union all
      (select 'm' || e.id::text, 'subscribed', e.created_at, null, null, null, null, null
        from commerce.marketing_consent_events e
        where e.store_id = ${store.id}::uuid and e.kind = 'subscribed' and e.created_at >= ${from}
        order by e.created_at desc limit ${FEED_SIZE})
    `,
  );
  return rows
    .sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id))
    .slice(0, FEED_SIZE)
    .map((r): FeedEvent => {
      if (r.kind !== "order") return { id: r.id, kind: r.kind, at: r.at };
      const minor = r.currency && r.revenue !== null ? toMainOne(store, r.currency, r.revenue) : null;
      return { id: r.id, kind: "order", at: r.at, minor: minor ?? undefined, country: r.country, items: r.items ?? 0, title: r.title ?? undefined };
    });
}

const LIST = z.object({ subscribers: col.minor, today: col.minor });

async function readList(store: Store, today: string): Promise<{ subscribers: number; today: number }> {
  const [row] = await typedRows(
    LIST,
    sql`
      select
        (select count(*) from commerce.marketing_subscribers m where m.store_id = ${store.id}::uuid and m.status = 'subscribed') as subscribers,
        (select count(*) from commerce.marketing_consent_events e
          where e.store_id = ${store.id}::uuid and e.kind = 'subscribed' and e.created_at >= ${dayStart(store, today)}) as today
    `,
  );
  return { subscribers: row?.subscribers ?? 0, today: row?.today ?? 0 };
}

const COUNTDOWN = z.object({ name: col.text, ends_at: col.timestamp });

/** The running sales campaign that ends soonest, when that is within `COUNTDOWN_DAYS`. */
async function readCountdown(store: Store, now: Date): Promise<BoardFigures["countdown"]> {
  const at = sql`${now.toISOString()}::timestamptz`;
  const [row] = await typedRows(
    COUNTDOWN,
    sql`
      select c.name, c.ends_at from commerce.campaigns c
      where c.store_id = ${store.id}::uuid and c.active and (c.starts_at is null or c.starts_at <= ${at})
        and c.ends_at > ${at} and c.ends_at <= ${at} + make_interval(days => ${COUNTDOWN_DAYS})
      order by c.ends_at, c.name limit 1
    `,
  );
  return row ? { name: row.name, endsAt: row.ends_at } : null;
}

