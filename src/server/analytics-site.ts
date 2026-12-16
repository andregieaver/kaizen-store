import "server-only";

import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";

import { bucketFor, enumerateBuckets, type AnalyticsParams, type AnalyticsPeriod } from "@/lib/analytics-period";

import { inPeriod } from "./analytics-sql";
import type { Store } from "./stores";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * A website's Overview (D1026): Analytics' first page for a store without the online shop, where what a visit leads to is an enquiry
 * (a message or a quote request sent through one of its forms, as the TV board and Live count them, D1023) or a sign-up to the email list,
 * not an order. The period's figures against the comparison's, the visitors and enquiries per day (or week, or month), and which channels
 * and landing pages brought the visitors who asked. A visit's `enquiry_at` says the visitor asked that day; the forms' own rows count every
 * enquiry, also one sent while visits were not counted. Figures only: never a person, a message or an address.
 */

/** One period's figures; a visitor figure is null while visits are not counted, never 0. */
export type SitePeriodFigures = {
  visitors: number | null;
  /** Visitors who opened a second page. */
  readOn: number | null;
  /** Visitors who sent an enquiry the day they came: the share of visitors who asked is `asked / visitors`. */
  asked: number | null;
  enquiries: number;
  joined: number;
};

export type SiteOverview = {
  counting: boolean;
  current: SitePeriodFigures;
  /** The comparison period's (the previous period or last year, as the page asked); null without one. */
  comparison: SitePeriodFigures | null;
  /** Per day, week or month (`bucketFor()`), every step of the period, those with nothing included. */
  series: { label: string; visitors: number | null; enquiries: number }[];
  /** The channels that brought most visitors, with how many of them asked. */
  channels: SiteSource[];
  /** The landing pages whose visitors asked most, then most visited. */
  pages: SiteSource[];
};

export type SiteSource = { key: string; visitors: number; asked: number };

/** How many channels and landing pages the Overview lists. */
export const SITE_SOURCES = 8;

const visitDays = (store: Store, period: Pick<AnalyticsPeriod, "from" | "to">): SQL =>
  sql`v.store_id = ${store.id}::uuid and v.day >= ${period.from}::date and v.day < ${period.to}::date`;

export async function siteOverview(store: Store, params: AnalyticsParams): Promise<SiteOverview> {
  const { period, compare } = params;
  const counting = store.visitCounting;
  const other = compare.previous ?? compare.lastYear;
  const [current, comparison, series, channels, pages] = await Promise.all([
    periodFigures(store, period, counting),
    other ? periodFigures(store, other, counting) : null,
    seriesOf(store, period, counting),
    counting ? sources(store, period, sql`v.channel`, sql`count(*) desc, count(*) filter (where v.enquiry_at is not null) desc`) : [],
    counting ? sources(store, period, sql`v.landing_path`, sql`count(*) filter (where v.enquiry_at is not null) desc, count(*) desc`) : [],
  ]);
  return { counting, current, comparison, series, channels, pages };
}

async function periodFigures(store: Store, period: AnalyticsPeriod, counting: boolean): Promise<SitePeriodFigures> {
  const row = await typedRow(
    z.object({ visitors: col.minor, read_on: col.minor, asked: col.minor, enquiries: col.minor, joined: col.minor }),
    sql`
      with v as (
        select count(*) as visitors, count(*) filter (where v.page_views >= 2) as read_on, count(*) filter (where v.enquiry_at is not null) as asked
        from commerce.visits v where ${counting ? visitDays(store, period) : sql`false`}
      )
      select v.visitors, v.read_on, v.asked,
        (select count(*) from commerce.form_submissions f
          where f.store_id = ${store.id}::uuid and f.kind in ('message', 'quote') and ${inPeriod(store, sql`f.created_at`, period)}) as enquiries,
        (select count(*) from commerce.marketing_consent_events e
          where e.store_id = ${store.id}::uuid and e.kind = 'subscribed' and ${inPeriod(store, sql`e.created_at`, period)}) as joined
      from v
    `,
  );
  return {
    visitors: counting ? (row?.visitors ?? 0) : null,
    readOn: counting ? (row?.read_on ?? 0) : null,
    asked: counting ? (row?.asked ?? 0) : null,
    enquiries: row?.enquiries ?? 0,
    joined: row?.joined ?? 0,
  };
}

async function seriesOf(store: Store, period: AnalyticsPeriod, counting: boolean): Promise<SiteOverview["series"]> {
  const bucket = bucketFor(period);
  const unit = sql`${bucket}::text`;
  const [visits, enquiries] = await Promise.all([
    counting
      ? typedRows(
          z.object({ key: col.text, n: col.minor }),
          sql`select date_trunc(${unit}, v.day)::date::text as key, count(*) as n from commerce.visits v where ${visitDays(store, period)} group by 1`,
        )
      : Promise.resolve([]),
    typedRows(
      z.object({ key: col.text, n: col.minor }),
      sql`
        select date_trunc(${unit}, (f.created_at at time zone ${store.timeZone})::date)::date::text as key, count(*) as n
        from commerce.form_submissions f
        where f.store_id = ${store.id}::uuid and f.kind in ('message', 'quote') and ${inPeriod(store, sql`f.created_at`, period)}
        group by 1
      `,
    ),
  ]);
  const seen = new Map(visits.map((r) => [r.key, r.n]));
  const asked = new Map(enquiries.map((r) => [r.key, r.n]));
  return enumerateBuckets(period, bucket).map((b) => ({ label: b.label, visitors: counting ? (seen.get(b.key) ?? 0) : null, enquiries: asked.get(b.key) ?? 0 }));
}

async function sources(store: Store, period: AnalyticsPeriod, key: SQL, order: SQL): Promise<SiteSource[]> {
  return typedRows(
    z.object({ key: col.text, visitors: col.minor, asked: col.minor }),
    sql`
      select ${key} as key, count(*) as visitors, count(*) filter (where v.enquiry_at is not null) as asked
      from commerce.visits v where ${visitDays(store, period)}
      group by 1 order by ${order}, 1 limit ${SITE_SOURCES}
    `,
  );
}
