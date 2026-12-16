import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { addDays, todayIn } from "@/lib/analytics-period";
import { aimsAtLeads } from "@/lib/autopilot-goals";
import type { TrafficFacts } from "@/lib/experiment-traffic";

import { funnelCounts } from "./analytics-traffic-data";
import type { TestableTarget } from "./experiment-admin";
import type { Store } from "./stores";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * What a test of each target would have to work with (D148 phase 13, D660): the visits of the last 30 days (D152) that began on the
 * target's page (a page, the front page, the All products page), or every visit (the header and footer are on every page), or the visits that
 * viewed a product (a product layout), or reached the cart or checkout (a working page's part); the share of cookie choices that accepted
 * statistics, since only they take part; and the store's own funnel rates, the goals' rates today. A page's visits are those that began on it,
 * so the figure is at least what the page sees: the estimate errs long, never short. Nothing is counted while the store does not count visits.
 * Kaizena Flow's own store sells nothing: its rate is its sign-ups per visit (`houseSignups()`, ecosystem plan E5.3, D757); a website's its
 * enquiries and sign-ups per visit (`siteLeads()`, D1032).
 */
export async function experimentTraffic(store: Store, targets: readonly TestableTarget[], now = new Date()): Promise<TrafficFacts> {
  const consent = await typedRow(
    z.object({ total: col.int, yes: col.int }),
    sql`
      select count(*)::int as total, count(*) filter (where choices ->> 'statistics' = 'true')::int as yes
      from commerce.consents where store_id = ${store.id}::uuid and created_at > now() - interval '90 days'
    `,
  );
  const consentShare = consent && consent.total >= 20 ? consent.yes / consent.total : null;
  const none: TrafficFacts = {
    counting: false,
    days: 0,
    consentShare,
    baselines: { orders: null, cart: null, checkout: null, signup: null, lead: null },
    targets: Object.fromEntries(targets.map((t) => [t.id, { visitsPerDay: null, basis: null }])),
  };
  if (!store.visitCounting) return none;

  const today = todayIn(now, store.timeZone);
  const range = { from: addDays(today, -30), to: today };
  // A website (the online shop off) is tested on its enquiries and sign-ups per visit (D1032), as Kaizena Flow's own store on its sign-ups.
  const website = aimsAtLeads(store);
  const [totals, slugs, funnel, signups, leads] = await Promise.all([
    typedRow(
      z.object({ days: col.int, visits: col.int, front: col.int, products: col.int, product_viewers: col.int, checkout: col.int }),
      sql`
        select count(distinct v.day)::int as days, count(*)::int as visits,
          count(*) filter (where v.landing_path = '/' or v.landing_path ~ '^/[a-z]{2}$')::int as front,
          count(*) filter (where v.landing_path ~ '^/[a-z]{2}/products$')::int as products,
          count(*) filter (where v.product_views > 0)::int as product_viewers,
          count(*) filter (where v.checkout_at is not null)::int as checkout
        from commerce.visits v
        where v.store_id = ${store.id}::uuid and v.day >= ${range.from}::date and v.day < ${range.to}::date
      `,
    ),
    typedRows(
      z.object({ slug: col.text, n: col.int }),
      sql`
        select substring(v.landing_path from '^/[a-z]{2}/([a-z0-9-]+)$') as slug, count(*)::int as n
        from commerce.visits v
        where v.store_id = ${store.id}::uuid and v.day >= ${range.from}::date and v.day < ${range.to}::date
          and v.landing_path ~ '^/[a-z]{2}/[a-z0-9-]+$'
        group by 1
      `,
    ),
    funnelCounts(store, range),
    // Loaded only for Kaizena Flow's own store, so the five-minute dispatcher, which reaches this file, does not carry it (bloat review 1.8).
    store.house ? import("./house-signups").then((m) => m.houseSignups(store, range)) : Promise.resolve(0),
    website ? siteLeads(store, range) : Promise.resolve(0),
  ]);
  if (!totals || totals.visits === 0) return { ...none, counting: true };

  const days = Math.max(1, totals.days);
  const perDay = (n: number) => n / days;
  const bySlug = new Map(slugs.map((s) => [s.slug, s.n]));
  const n = (v: number | null | undefined) => v ?? 0;
  const sessions = n(funnel.sessions) > 0 ? n(funnel.sessions) : totals.visits;
  const rate = (count: number) => (sessions > 0 && count > 0 ? count / sessions : null);
  const of = (t: TestableTarget): TrafficFacts["targets"][string] => {
    if (t.kind === "header" || t.kind === "footer") return { visitsPerDay: perDay(totals.visits), basis: "site" };
    if (t.kind === "layout") return { visitsPerDay: perDay(totals.product_viewers), basis: "product_viewers" };
    if (t.kind === "role") {
      if (t.role === "front") return { visitsPerDay: perDay(totals.front), basis: "landing" };
      if (t.role === "products") return { visitsPerDay: perDay(totals.products), basis: "products" };
      if (t.role === "cart") return { visitsPerDay: perDay(n(funnel.carts)), basis: "cart" };
      if (t.role === "checkout") return { visitsPerDay: perDay(n(funnel.checkouts)), basis: "checkout" };
      return { visitsPerDay: null, basis: null };
    }
    return { visitsPerDay: perDay(bySlug.get(t.slug) ?? 0), basis: "landing" };
  };
  return {
    counting: true,
    days: totals.days,
    consentShare,
    // Kaizena Flow's own store is a website, its shop off: what it can be tested on is its sign-ups alone, whatever a stray cart says; another
    // website's is its enquiries and sign-ups (D1032).
    baselines: store.house
      ? { orders: null, cart: null, checkout: null, signup: rate(signups), lead: null }
      : website
        ? { orders: null, cart: null, checkout: null, signup: null, lead: rate(leads) }
        : { orders: rate(n(funnel.purchases)), cart: rate(n(funnel.carts)), checkout: rate(n(funnel.checkouts)), signup: null, lead: null },
    targets: Object.fromEntries(targets.map((t) => [t.id, of(t)])),
  };
}

/**
 * A website's enquiries and sign-ups over the days (D1032): the visitors who sent a form or asked for an email sign-up the site accepted
 * (`form_submissions`, kept 30 days, so the 30 days are all there), each once a day however many they sent (`visitor` is a day's hash), as
 * a visit is counted once a day and an A/B test's `lead` goal counts a visitor once.
 */
export async function siteLeads(store: Pick<Store, "id" | "timeZone">, range: { from: string; to: string }): Promise<number> {
  const row = await typedRow(
    z.object({ n: col.int }),
    sql`
      select count(distinct f.visitor)::int as n from commerce.form_submissions f
      where f.store_id = ${store.id}::uuid
        and (f.created_at at time zone ${store.timeZone})::date >= ${range.from}::date and (f.created_at at time zone ${store.timeZone})::date < ${range.to}::date
    `,
  );
  return row?.n ?? 0;
}

/** A website's enquiries and sign-ups per 100 visits over the 30 whole days before today, or why it is not known (as `houseSignupRate()`). */
export type LeadRate = { percent: number; visits: number; leads: number } | { percent: null; reason: "not_counting" | "no_visits"; missing: string };

/** The rate the Autopilot page offers a website to aim at (D1032), counted as its goal's progress counts it. */
export async function siteLeadRate(store: Store, now = new Date()): Promise<LeadRate> {
  if (!store.visitCounting) return { percent: null, reason: "not_counting", missing: "The store does not count visits (Settings → Analytics), so enquiries per visit cannot be worked out." };
  const today = todayIn(now, store.timeZone);
  const range = { from: addDays(today, -30), to: today };
  const [visits, leads] = await Promise.all([
    typedRow(
      z.object({ n: col.int }),
      sql`select count(*)::int as n from commerce.visits v where v.store_id = ${store.id}::uuid and v.day >= ${range.from}::date and v.day < ${range.to}::date`,
    ),
    siteLeads(store, range),
  ]);
  const n = visits?.n ?? 0;
  if (n === 0) return { percent: null, reason: "no_visits", missing: "No visits to the site were counted in the last 30 days." };
  return { percent: (leads / n) * 100, visits: n, leads };
}
