import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { addDays, startOfMonth, todayIn } from "@/lib/analytics-period";
import { requirementMet } from "@/lib/store-features";
import {
  FEED_SIZE,
  listCurve,
  PAGES_SIZE,
  rankVisits,
  siteLastStep,
  TV_REFRESH_MS,
  type SiteFeedEvent,
  type SiteFigures,
  type SiteWork,
} from "@/lib/tv-board";
import { boardPeriods, historyStart } from "@/lib/tv-periods";

import { ACTIVE_MINUTES } from "./analytics-live";
import { dayStart } from "./analytics-sql";
import { remembered } from "./short-memory";
import type { Store } from "./stores";
import { readList, readListMonths } from "./tv-board";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * A website's TV board (D1023, `docs/analytics.md` "TV board"): the board of a store whose shop is off, in counts, never money. Visitors are
 * the visits Analytics counts (D152), by the store's day; an enquiry is a message or a quote sent through one of the site's forms (D905),
 * counted by the form's sends, so a store that does not count visits still sees them; the list is the store's email list. The middle panel
 * follows what the store does: its deals (Deals), else its courses (Courses), else where today's visitors landed. One read for every TV and
 * team member that asks, kept `TV_REFRESH_MS`; the days before today `HISTORY_MS`. Never a person: no name, email, deal title or customer.
 */

const HISTORY_MS = 5 * 60_000;

export async function siteBoardFigures(store: Store, now: Date = new Date()): Promise<SiteFigures> {
  return remembered(`tv:site:${store.id}`, () => readSiteBoard(store, now), TV_REFRESH_MS);
}

async function readSiteBoard(store: Store, now: Date): Promise<SiteFigures> {
  const today = todayIn(now, store.timeZone);
  const deals = requirementMet(store, "sales");
  const courses = requirementMet(store, "courses");
  const last = siteLastStep({ deals, courses });
  const [history, day, counts, work, feed, list, race] = await Promise.all([
    remembered(`tv:site:history:${store.id}:${today}`, () => readHistory(store, today), HISTORY_MS),
    store.visitCounting ? readDay(store, today, now) : Promise.resolve(null),
    readCounts(store, today, last),
    deals ? readDeals(store, today) : courses ? readCourses(store, today) : readPages(store, today),
    readFeed(store, today, { deals, courses }),
    readList(store, today),
    store.visitCounting ? readRace(store, today) : Promise.resolve([]),
  ]);
  const periods = boardPeriods({ today, todayMinor: day?.visitors ?? 0, days: history.days, targetMinor: null });
  return {
    kind: "site",
    at: now.toISOString(),
    today,
    storeName: store.name,
    timeZone: store.timeZone,
    counting: store.visitCounting,
    visitorsNow: day?.now ?? null,
    day: { visitors: day?.visitors ?? null, lastWeek: day?.lastWeek ?? 0, hours: day?.hours ?? new Array<number>(24).fill(0) },
    week: periods.week,
    month: periods.month,
    year: periods.year,
    steps: { visitors: day?.visitors ?? null, readOn: day?.readOn ?? null, joined: list.today, asked: counts.asked, last: counts.last },
    last,
    work,
    feed,
    list: { subscribers: list.subscribers, today: list.today, months: listCurve(list.subscribers, history.listNet) },
    race,
  };
}

// ---------------------------------------------------------------------------
// The reads
// ---------------------------------------------------------------------------

type History = { days: Map<string, number>; listNet: number[] };

/** Visitors on every day from the first of January last year (or the same week last year, when earlier) to yesterday, and the list's months. */
async function readHistory(store: Store, today: string): Promise<History> {
  const [rows, listNet] = await Promise.all([
    typedRows(
      z.object({ day: col.text, visitors: col.minor }),
      sql`
        select v.day::text as day, count(*) as visitors from commerce.visits v
        where v.store_id = ${store.id}::uuid and v.day >= ${historyStart(today)}::date and v.day < ${today}::date
        group by 1
      `,
    ),
    readListMonths(store, today),
  ]);
  return { days: new Map(rows.map((r) => [r.day.slice(0, 10), r.visitors])), listNet };
}

const DAY_ROW = z.object({ span: col.text, hour: col.int, visitors: col.minor, read_on: col.minor });

type Day = { visitors: number; readOn: number; lastWeek: number; hours: number[]; now: number };

/** Today's visitors by the hour they came, those who read on, the same weekday a week ago up to this time, and who is on the site now. */
async function readDay(store: Store, today: string, now: Date): Promise<Day> {
  const at = sql`${now.toISOString()}::timestamptz`;
  const [rows, active] = await Promise.all([
    typedRows(
      DAY_ROW,
      sql`
        select case when v.day = ${today}::date then 'today' else 'week' end as span,
          extract(hour from v.first_seen at time zone ${store.timeZone})::int as hour,
          count(*) as visitors, count(*) filter (where v.page_views >= 2) as read_on
        from commerce.visits v
        where v.store_id = ${store.id}::uuid
          and (v.day = ${today}::date or (v.day = ${addDays(today, -7)}::date and v.first_seen <= ${at} - interval '7 days'))
        group by 1, 2
      `,
    ),
    typedRow(
      z.object({ n: col.minor }),
      sql`
        select count(*) as n from commerce.visits v
        where v.store_id = ${store.id}::uuid and v.day between ${addDays(today, -1)}::date and ${today}::date
          and v.last_seen > ${at} - make_interval(mins => ${ACTIVE_MINUTES})
      `,
    ),
  ]);
  const out: Day = { visitors: 0, readOn: 0, lastWeek: 0, hours: new Array<number>(24).fill(0), now: active?.n ?? 0 };
  for (const row of rows) {
    if (row.span === "week") {
      out.lastWeek += row.visitors;
      continue;
    }
    out.visitors += row.visitors;
    out.readOn += row.read_on;
    out.hours[Math.min(23, Math.max(0, row.hour))] += row.visitors;
  }
  return out;
}

/** Today's enquiries (messages and quotes sent through the site's forms) and the flow's last step: deals won, courses started or new contacts. */
async function readCounts(store: Store, today: string, last: SiteFigures["last"]): Promise<{ asked: number; last: number }> {
  const from = dayStart(store, today);
  const lastCount =
    last === "won"
      ? sql`(select count(*) from commerce.deals d where d.store_id = ${store.id}::uuid and d.status = 'won' and d.closed_at >= ${from})`
      : last === "started"
        ? sql`(select count(*) from commerce.course_starts c where c.store_id = ${store.id}::uuid and c.started_at >= ${from})`
        : sql`(select count(*) from commerce.customers c where c.store_id = ${store.id}::uuid and c.created_at >= ${from})`;
  const row = await typedRow(
    z.object({ asked: col.minor, last: col.minor }),
    sql`
      select
        (select count(*) from commerce.form_submissions f
          where f.store_id = ${store.id}::uuid and f.kind in ('message', 'quote') and f.created_at >= ${from}) as asked,
        ${lastCount} as last
    `,
  );
  return { asked: row?.asked ?? 0, last: row?.last ?? 0 };
}

/** The store's deals: open now, won today, won and lost this month. Counts only: a deal's title or person never reaches the board. */
async function readDeals(store: Store, today: string): Promise<SiteWork> {
  const row = await typedRow(
    z.object({ open: col.minor, won_today: col.minor, won_month: col.minor, lost_month: col.minor }),
    sql`
      select count(*) filter (where d.status = 'open') as open,
        count(*) filter (where d.status = 'won' and d.closed_at >= ${dayStart(store, today)}) as won_today,
        count(*) filter (where d.status = 'won' and d.closed_at >= ${dayStart(store, startOfMonth(today))}) as won_month,
        count(*) filter (where d.status = 'lost' and d.closed_at >= ${dayStart(store, startOfMonth(today))}) as lost_month
      from commerce.deals d where d.store_id = ${store.id}::uuid
    `,
  );
  return { kind: "deals", open: row?.open ?? 0, wonToday: row?.won_today ?? 0, wonMonth: row?.won_month ?? 0, lostMonth: row?.lost_month ?? 0 };
}

/** The store's courses: learners who started today and this month, certificates given today and this month (withdrawn ones not). */
async function readCourses(store: Store, today: string): Promise<SiteWork> {
  const day = dayStart(store, today);
  const month = dayStart(store, startOfMonth(today));
  const row = await typedRow(
    z.object({ started_today: col.minor, started_month: col.minor, certificates_today: col.minor, certificates_month: col.minor }),
    sql`
      select
        (select count(*) from commerce.course_starts c where c.store_id = ${store.id}::uuid and c.started_at >= ${day}) as started_today,
        (select count(*) from commerce.course_starts c where c.store_id = ${store.id}::uuid and c.started_at >= ${month}) as started_month,
        (select count(*) from commerce.course_certificates c where c.store_id = ${store.id}::uuid and c.withdrawn_at is null and c.issued_at >= ${day}) as certificates_today,
        (select count(*) from commerce.course_certificates c where c.store_id = ${store.id}::uuid and c.withdrawn_at is null and c.issued_at >= ${month}) as certificates_month
    `,
  );
  return {
    kind: "courses",
    startedToday: row?.started_today ?? 0,
    startedMonth: row?.started_month ?? 0,
    certificatesToday: row?.certificates_today ?? 0,
    certificatesMonth: row?.certificates_month ?? 0,
  };
}

/** Where today's visitors landed: the pages most of them came in on, most first. */
async function readPages(store: Store, today: string): Promise<SiteWork> {
  if (!store.visitCounting) return { kind: "pages", pages: [] };
  const rows = await typedRows(
    z.object({ path: col.text, visitors: col.minor }),
    sql`
      select v.landing_path as path, count(*) as visitors from commerce.visits v
      where v.store_id = ${store.id}::uuid and v.day = ${today}::date
      group by 1 order by 2 desc, 1 limit ${PAGES_SIZE}
    `,
  );
  return { kind: "pages", pages: rows };
}

const FEED_ROW = z.object({
  id: col.text,
  kind: z.enum(["asked", "subscribed", "won", "course", "certificate"]),
  at: col.timestamp,
  detail: col.textOrNull,
  title: col.textOrNull,
});

/** What happened last today: enquiries, people joining the list, deals won, courses started and completed. Never a person or a deal's title. */
async function readFeed(store: Store, today: string, does: { deals: boolean; courses: boolean }): Promise<SiteFeedEvent[]> {
  const from = dayStart(store, today);
  const won = does.deals
    ? sql`union all
      (select 'w' || d.id::text, 'won', d.closed_at, null, null
        from commerce.deals d where d.store_id = ${store.id}::uuid and d.status = 'won' and d.closed_at >= ${from}
        order by d.closed_at desc limit ${FEED_SIZE})`
    : sql``;
  // A certificate has no id of its own: its line is keyed by a hash of its course and learner, so no customer's id reaches the TV.
  const learning = does.courses
    ? sql`union all
      (select 'c' || s.id::text, 'course', s.started_at, null, c.title
        from commerce.course_starts s join commerce.courses c on c.store_id = s.store_id and c.id = s.course_id
        where s.store_id = ${store.id}::uuid and s.started_at >= ${from}
        order by s.started_at desc limit ${FEED_SIZE})
      union all
      (select 'x' || md5(x.course_id::text || x.customer_id::text), 'certificate', x.issued_at, null, x.course_title
        from commerce.course_certificates x
        where x.store_id = ${store.id}::uuid and x.withdrawn_at is null and x.issued_at >= ${from}
        order by x.issued_at desc limit ${FEED_SIZE})`
    : sql``;
  const rows = await typedRows(
    FEED_ROW,
    sql`
      (select 'f' || f.id::text as id, 'asked' as kind, f.created_at as at, f.kind as detail, f.path as title
        from commerce.form_submissions f
        where f.store_id = ${store.id}::uuid and f.kind in ('message', 'quote') and f.created_at >= ${from}
        order by f.created_at desc limit ${FEED_SIZE})
      union all
      (select 'm' || e.id::text, 'subscribed', e.created_at, null, null
        from commerce.marketing_consent_events e
        where e.store_id = ${store.id}::uuid and e.kind = 'subscribed' and e.created_at >= ${from}
        order by e.created_at desc limit ${FEED_SIZE})
      ${won}
      ${learning}
    `,
  );
  return rows
    .sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id))
    .slice(0, FEED_SIZE)
    .map((r): SiteFeedEvent => {
      if (r.kind === "asked") return { id: r.id, kind: "asked", at: r.at, form: r.detail === "quote" ? "quote" : "message", path: r.title ?? undefined };
      if (r.kind === "course" || r.kind === "certificate") return { id: r.id, kind: r.kind, at: r.at, title: r.title ?? undefined };
      return { id: r.id, kind: r.kind, at: r.at };
    });
}

/** Today's visitors by channel and campaign, and how many of them got in touch. */
async function readRace(store: Store, today: string): Promise<SiteFigures["race"]> {
  const rows = await typedRows(
    z.object({ channel: col.text, campaign: col.text, visitors: col.minor, enquiries: col.minor }),
    sql`
      select v.channel, v.campaign, count(*) as visitors, count(*) filter (where v.enquiry_at is not null) as enquiries
      from commerce.visits v where v.store_id = ${store.id}::uuid and v.day = ${today}::date
      group by 1, 2
    `,
  );
  return rankVisits(rows.map((r) => ({ key: `${r.channel}:${r.campaign.toLowerCase()}`, channel: r.channel, campaign: r.campaign, visitors: r.visitors, enquiries: r.enquiries })));
}
