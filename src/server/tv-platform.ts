import "server-only";

import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";

import { PLATFORM_TIME_ZONE } from "@/lib/admin-date";
import { addDays, addYears, daysBetween, startOfMonth, startOfWeek, todayIn } from "@/lib/analytics-period";
import { storeZoneOf } from "@/lib/dates";
import {
  dayGoal,
  FEED_SIZE,
  LIST_MONTHS,
  listCurve,
  rankChannels,
  TV_REFRESH_MS,
  type PeriodCard,
  type PlatformFeedEvent,
  type PlatformFigures,
} from "@/lib/tv-board";

import { ACTIVE_MINUTES } from "./analytics-live";
import { platformTargets } from "./platform-briefing";
import { mainCurrency } from "./platform-channels";
import { planAnalytics } from "./plan-analytics";
import { remembered } from "./short-memory";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * Kaizena Flow's own TV board (D1017, `docs/analytics.md` "TV board"): the platform's day as the store's board shows a store's (D1014), from
 * the figures the platform home defines (D513). Sales are every paid invoice of the live mode (plans, themes, domains) before VAT, by Oslo's
 * day, in the currency Kaizena Flow was paid most in (`mainCurrency()`); a payment in another is left out and counted. The plans are Plan
 * analytics' (`planAnalytics()`): paying, trying, late and leaving, and the recurring revenue in that currency. Visitors and the list are
 * Kaizena Flow's site's, the house store's (D484). One read for every TV and team member that asks, kept `TV_REFRESH_MS`; the days before
 * today `HISTORY_MS`, the plans `PLANS_MS`. Never a person or a store's name on the board.
 */

const OSLO = PLATFORM_TIME_ZONE;
const HISTORY_MS = 5 * 60_000;
const PLANS_MS = 30_000;
/** The stores of owners, as the platform home counts them (templates, starters, sandboxes, the house and workspaces are not). */
const OWNERS = sql`not (s.is_template or s.starter or s.sandbox or s.house or s.workspace)`;
/** The start of an Oslo day, as a moment. */
const startOf = (day: string): SQL => sql`(${day}::date)::timestamp at time zone ${OSLO}`;
const osloDay = (at: SQL): SQL => sql`((${at}) at time zone ${OSLO})::date`;

export async function platformBoardFigures(now: Date = new Date()): Promise<PlatformFigures> {
  return remembered("tv:platform", () => readPlatformBoard(now), TV_REFRESH_MS);
}

type House = { id: string; counting: boolean; timeZone: string } | null;

async function readPlatformBoard(now: Date): Promise<PlatformFigures> {
  const today = todayIn(now, OSLO);
  const [currency, house] = await Promise.all([remembered("tv:platform:currency", mainCurrency, HISTORY_MS), readHouse()]);
  const [history, sales, steps, plans, feed, list, race] = await Promise.all([
    remembered(`tv:platform:history:${today}:${currency}`, () => readHistory(today, currency, house), HISTORY_MS),
    readToday(today, now, currency),
    readSteps(today, now, house),
    remembered(`tv:platform:plans:${currency}`, () => readPlans(today, currency), PLANS_MS),
    readFeed(today, house),
    readList(today, house),
    readRace(today),
  ]);
  const minorOn = (day: string) => (day === today ? sales.minor : (history.days.get(day) ?? 0));
  const monthStart = startOfMonth(today);
  const daysOfMonth = daysBetween(monthStart, startOfMonth(addDays(monthStart, 32)));
  const monthBeforeToday = Array.from({ length: daysBetween(monthStart, today) }, (_, i) => history.days.get(addDays(monthStart, i)) ?? 0).reduce((a, b) => a + b, 0);
  return {
    kind: "platform",
    at: now.toISOString(),
    today,
    timeZone: OSLO,
    currency,
    counting: house?.counting ?? false,
    visitorsNow: steps.visitorsNow,
    steps: steps.steps,
    day: { minor: sales.minor, payments: sales.payments, lastWeekMinor: sales.lastWeekMinor, hours: sales.hours },
    week: card(today, startOfWeek(today), 7, (d) => addDays(d, -364), minorOn, history.days),
    month: card(today, monthStart, daysOfMonth, (d) => addYears(d, -1), minorOn, history.days),
    year: yearCard(today, minorOn, history.days),
    unconverted: history.unconverted + sales.unconverted,
    dayGoalMinor: dayGoal({ targetMinor: history.target, monthBeforeTodayMinor: monthBeforeToday, daysLeft: daysOfMonth - daysBetween(monthStart, today) }),
    plans,
    feed,
    list: { subscribers: list.subscribers, today: list.today, months: listCurve(list.subscribers, history.listNet) },
    race,
  };
}

/** A week's or a month's card: a bar per day from `first`, each against the day `back()` gives; the sums are of the days so far. */
function card(today: string, first: string, length: number, back: (day: string) => string, minorOn: (day: string) => number, history: Map<string, number>): PeriodCard {
  const days = Array.from({ length }, (_, i) => addDays(first, i));
  const bars = days.map((d) => (d <= today ? minorOn(d) : 0));
  const lastYearBars = days.map((d) => history.get(back(d)) ?? 0);
  const elapsed = days.filter((d) => d <= today).length;
  return { minor: sum(bars), lastYearMinor: sum(lastYearBars.slice(0, elapsed)), bars, lastYearBars, elapsed };
}

/** The year's card: a bar per month, this year so far against last year to the same date. */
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

/** Kaizena Flow's site: the house store, whose visits and list are the platform's (D484); null before its migration made it. */
async function readHouse(): Promise<House> {
  const row = await typedRow(
    z.object({ id: col.uuid, counting: col.bool, time_zone: col.textOrNull }),
    sql`select s.id, s.visit_counting as counting, s.time_zone from commerce.stores s where s.id = commerce.house_store()`,
  );
  return row ? { id: row.id, counting: row.counting, timeZone: storeZoneOf(row.time_zone) } : null;
}

type History = { days: Map<string, number>; unconverted: number; target: number | null; listNet: number[] };

const DAY_SUM = z.object({ day: col.text, currency: col.currency, payments: col.minor, net: col.minor });

/** Every day's sales from the first of January last year (or the same week last year, when earlier) to yesterday, the month's target and the list's months. */
async function readHistory(today: string, currency: string, house: House): Promise<History> {
  const lastYear = `${Number(today.slice(0, 4)) - 1}-01-01`;
  const sameWeek = addDays(startOfWeek(today), -364);
  const from = sameWeek < lastYear ? sameWeek : lastYear;
  const months = lastMonths(today);
  const [rows, targets, net] = await Promise.all([
    typedRows(
      DAY_SUM,
      sql`
        select ${osloDay(sql`p.paid_at`)}::text as day, p.currency::text as currency, count(*) as payments, coalesce(sum(p.net_minor), 0) as net
        from commerce.platform_sales p
        where p.mode = 'live' and p.paid_at >= ${startOf(from)} and p.paid_at < ${startOf(today)}
        group by 1, 2
      `,
    ),
    platformTargets(startOfMonth(today)),
    house
      ? typedRows(
          z.object({ month: col.text, net: col.minor }),
          sql`
            select to_char(e.created_at at time zone ${house.timeZone}, 'YYYY-MM') as month,
              count(*) filter (where e.kind = 'subscribed') - count(*) filter (where e.kind = 'unsubscribed') as net
            from commerce.marketing_consent_events e
            where e.store_id = ${house.id}::uuid and e.created_at >= (${`${months[0]}-01`}::date)::timestamp at time zone ${house.timeZone}
            group by 1
          `,
        )
      : Promise.resolve([]),
  ]);
  const days = new Map<string, number>();
  let unconverted = 0;
  for (const row of rows) {
    if (row.currency !== currency) unconverted += row.payments;
    else days.set(row.day.slice(0, 10), (days.get(row.day.slice(0, 10)) ?? 0) + row.net);
  }
  const target = targets.find((t) => t.metric === "sales" && t.currency === currency)?.targetValue ?? null;
  const byMonth = new Map(net.map((r) => [r.month, r.net]));
  return { days, unconverted, target, listNet: months.map((m) => byMonth.get(m) ?? 0) };
}

/** The last `LIST_MONTHS` months as `YYYY-MM`, oldest first, this month last. */
function lastMonths(today: string): string[] {
  const months: string[] = [];
  for (let month = startOfMonth(today); months.length < LIST_MONTHS; month = startOfMonth(addDays(month, -1))) months.unshift(month.slice(0, 7));
  return months;
}

const HOUR_SUM = z.object({ span: col.text, hour: col.int, currency: col.currency, payments: col.minor, net: col.minor });

type TodaySales = { minor: number; payments: number; lastWeekMinor: number; hours: number[]; unconverted: number };

/** Today's sales by Oslo's hour, and the same weekday a week ago up to this time. */
async function readToday(today: string, now: Date, currency: string): Promise<TodaySales> {
  const at = sql`${now.toISOString()}::timestamptz`;
  const weekAgo = addDays(today, -7);
  const rows = await typedRows(
    HOUR_SUM,
    sql`
      select case when p.paid_at >= ${startOf(today)} then 'today' else 'week' end as span,
        extract(hour from p.paid_at at time zone ${OSLO})::int as hour, p.currency::text as currency, count(*) as payments, coalesce(sum(p.net_minor), 0) as net
      from commerce.platform_sales p
      where p.mode = 'live'
        and ((p.paid_at >= ${startOf(today)} and p.paid_at < ${startOf(addDays(today, 1))})
          or (p.paid_at >= ${startOf(weekAgo)} and p.paid_at < ${startOf(addDays(weekAgo, 1))} and p.paid_at <= ${at} - interval '7 days'))
      group by 1, 2, 3
    `,
  );
  const out: TodaySales = { minor: 0, payments: 0, lastWeekMinor: 0, hours: new Array<number>(24).fill(0), unconverted: 0 };
  for (const row of rows) {
    if (row.currency !== currency) {
      if (row.span === "today") out.unconverted += row.payments;
      continue;
    }
    if (row.span === "week") {
      out.lastWeekMinor += row.net;
      continue;
    }
    out.minor += row.net;
    out.payments += row.payments;
    out.hours[Math.min(23, Math.max(0, row.hour))] += row.net;
  }
  return out;
}

const STEPS = z.object({
  visitors: col.minorOrNull,
  visitors_now: col.minorOrNull,
  signed_up: col.minor,
  store_made: col.minor,
  opened: col.minor,
  started_paying: col.minor,
});

/** Today's way from a visit to a paying store, each step on its own (`docs/analytics.md`), and who is on Kaizena Flow's site now. */
async function readSteps(today: string, now: Date, house: House): Promise<{ visitorsNow: number | null; steps: PlatformFigures["steps"] }> {
  const counting = house?.counting ?? false;
  const houseToday = house ? todayIn(now, house.timeZone) : today;
  const visits = counting && house
    ? sql`(select count(*) from commerce.visits v where v.store_id = ${house.id}::uuid and v.day = ${houseToday}::date)`
    : sql`null::bigint`;
  const visitsNow = counting && house
    ? sql`(select count(*) from commerce.visits v where v.store_id = ${house.id}::uuid and v.day between ${addDays(houseToday, -1)}::date and ${houseToday}::date
        and v.last_seen > ${now.toISOString()}::timestamptz - make_interval(mins => ${ACTIVE_MINUTES}))`
    : sql`null::bigint`;
  const from = startOf(today);
  const row = await typedRow(
    STEPS,
    sql`
      select ${visits} as visitors, ${visitsNow} as visitors_now,
        (select count(*) from commerce.access_requests r where r.created_at >= ${from}) as signed_up,
        (select count(*) from commerce.stores s where s.created_at >= ${from} and ${OWNERS}) as store_made,
        (select count(*) from commerce.stores s where s.setup_completed_at >= ${from} and ${OWNERS}) as opened,
        (select count(distinct m.store_id) from commerce.plan_moves m join commerce.stores s on s.id = m.store_id
          where m.mode = 'live' and m.kind = 'started' and m.at >= ${from} and ${OWNERS}) as started_paying
    `,
  );
  return {
    visitorsNow: row?.visitors_now ?? null,
    steps: {
      visitors: row?.visitors ?? null,
      signedUp: row?.signed_up ?? 0,
      storeMade: row?.store_made ?? 0,
      opened: row?.opened ?? 0,
      startedPaying: row?.started_paying ?? 0,
    },
  };
}

/** The plans as Plan analytics counts them, the recurring revenue in the board's currency and how it moved this month, and trials ending soon. */
async function readPlans(today: string, currency: string): Promise<PlatformFigures["plans"]> {
  const [analytics, row] = await Promise.all([
    planAnalytics(30),
    typedRow(
      z.object({ moved: col.minor, trials_ending: col.minor }),
      sql`
        select
          (select coalesce(sum(m.mrr_after_minor - m.mrr_before_minor), 0) from commerce.plan_moves m join commerce.stores s on s.id = m.store_id
            where m.mode = 'live' and m.currency = ${currency} and m.at >= ${startOf(startOfMonth(today))}
              and not (s.is_template or s.starter or s.sandbox or s.house)) as moved,
          (select count(distinct b.subscription_id) from commerce.store_plans b
            where b.mode::text = 'live' and b.status = 'trialing' and b.trial_ends_at between now() and now() + interval '3 days') as trials_ending
      `,
    ),
  ]);
  const live = analytics.live;
  return {
    mrrMinor: live.mrr.find((m) => m.currency === currency)?.mrrMinor ?? 0,
    movedMinor: row?.moved ?? 0,
    trialing: live.trialing,
    paying: live.paying,
    late: live.late,
    cancelling: live.cancelling,
    trialsEnding: row?.trials_ending ?? 0,
  };
}

const FEED_ROW = z.object({
  id: col.text,
  kind: z.enum(["signup", "opened", "paid", "plan", "subscribed"]),
  at: col.timestamp,
  country: col.textOrNull,
  minor: col.minorOrNull,
  currency: col.textOrNull,
  detail: col.textOrNull,
  plan: col.textOrNull,
});

const SALE_KINDS = ["plan", "theme", "domain", "other"] as const;
const MOVES = ["started", "upgraded", "downgraded", "cancelled"] as const;

/** What happened last today: sign-ups, stores opened, payments, changes of plan and people joining the list. No name, email or store. */
async function readFeed(today: string, house: House): Promise<PlatformFeedEvent[]> {
  const from = startOf(today);
  const subscribed = house
    ? sql`union all
      (select 'm' || e.id::text, 'subscribed', e.created_at, null, null, null, null, null
        from commerce.marketing_consent_events e
        where e.store_id = ${house.id}::uuid and e.kind = 'subscribed' and e.created_at >= ${from}
        order by e.created_at desc limit ${FEED_SIZE})`
    : sql``;
  const rows = await typedRows(
    FEED_ROW,
    sql`
      (select 'r' || r.id::text as id, 'signup' as kind, r.created_at as at, r.country::text as country, null::bigint as minor, null::text as currency,
          null::text as detail, null::text as plan
        from commerce.access_requests r where r.created_at >= ${from} order by r.created_at desc limit ${FEED_SIZE})
      union all
      (select 'o' || s.id::text, 'opened', s.setup_completed_at, s.country::text, null, null, null, null
        from commerce.stores s where s.setup_completed_at >= ${from} and ${OWNERS} order by s.setup_completed_at desc limit ${FEED_SIZE})
      union all
      (select 'p' || p.id::text, 'paid', p.paid_at, p.country::text, p.net_minor, p.currency::text, p.kind::text, null
        from commerce.platform_sales p where p.mode = 'live' and p.paid_at >= ${from} order by p.paid_at desc limit ${FEED_SIZE})
      union all
      (select 'k' || m.id::text, 'plan', m.at, null, null, null, m.kind::text, pl.name
        from commerce.plan_moves m join commerce.stores s on s.id = m.store_id left join commerce.plans pl on pl.id = m.plan_id
        where m.mode = 'live' and m.at >= ${from} and m.kind in ('started', 'upgraded', 'downgraded', 'cancelled') and ${OWNERS}
        order by m.at desc limit ${FEED_SIZE})
      ${subscribed}
    `,
  );
  return rows
    .sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id))
    .slice(0, FEED_SIZE)
    .map((r): PlatformFeedEvent => {
      const event: PlatformFeedEvent = { id: r.id, kind: r.kind, at: r.at };
      if (r.kind === "signup" || r.kind === "opened") event.country = r.country;
      if (r.kind === "paid") {
        event.country = r.country;
        event.minor = r.minor ?? 0;
        event.currency = r.currency ?? undefined;
        event.sale = (SALE_KINDS as readonly string[]).includes(r.detail ?? "") ? (r.detail as PlatformFeedEvent["sale"]) : "other";
      }
      if (r.kind === "plan") {
        event.move = (MOVES as readonly string[]).includes(r.detail ?? "") ? (r.detail as PlatformFeedEvent["move"]) : undefined;
        event.plan = r.plan ?? undefined;
      }
      return event;
    });
}

/** Kaizena Flow's list: the house store's subscribers, and who joined today. */
async function readList(today: string, house: House): Promise<{ subscribers: number; today: number }> {
  if (!house) return { subscribers: 0, today: 0 };
  const row = await typedRow(
    z.object({ subscribers: col.minor, today: col.minor }),
    sql`
      select
        (select count(*) from commerce.marketing_subscribers m where m.store_id = ${house.id}::uuid and m.status = 'subscribed') as subscribers,
        (select count(*) from commerce.marketing_consent_events e
          where e.store_id = ${house.id}::uuid and e.kind = 'subscribed' and e.created_at >= ${startOf(today)}) as today
    `,
  );
  return { subscribers: row?.subscribers ?? 0, today: row?.today ?? 0 };
}

/** Today's sign-ups by the channel (and campaign) of their first touch (D522); a sign-up without one is `unknown`. */
async function readRace(today: string): Promise<PlatformFigures["race"]> {
  const rows = await typedRows(
    z.object({ channel: col.text, campaign: col.text, sign_ups: col.minor }),
    sql`
      select coalesce(r.first_channel, 'unknown') as channel, coalesce(r.first_campaign, '') as campaign, count(*) as sign_ups
      from commerce.access_requests r where r.created_at >= ${startOf(today)}
      group by 1, 2
    `,
  );
  return rankChannels(rows.map((r) => ({ key: `${r.channel}:${r.campaign.toLowerCase()}`, channel: r.channel, campaign: r.campaign, signUps: r.sign_ups })));
}
