import { randomBytes } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { customPeriod, previousPeriodOf } from "@/lib/analytics-period";

import type { Store } from "./stores";

type Row = Record<string, unknown>;

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {} }));

const { siteMarketing, siteOverview } = await import("./analytics-site");
const { ensurePipeline } = await import("./deals");

/**
 * A website's Overview (D1026) on a store of its own, over 1–7 October 2026 (Oslo) against 24–30 September:
 *
 *   visits this week:  /about by search (asked, read on), /about by search, / direct (asked), /contact direct; last week: one / direct
 *   forms this week:  a message, a quote and a newsletter sign-up (no enquiry); last week: one message
 *   the list:  one confirmed sign-up, written at the real now (after both periods: counted in neither)
 *   ad spend (D1027):  organic search 100 + 20 (a campaign), paid social 200 with no visit, and paid social 999 the day after the week
 */

const run = Date.now().toString(36);
const period = customPeriod("2026-10-01", "2026-10-07");
const params = { period, compare: { mode: "previous" as const, previous: previousPeriodOf(period), lastYear: null }, notice: null };
let site: Store;

async function makeStore(slug: string) {
  const [request] = await db().execute<Row>(sql`insert into commerce.access_requests (email, name, store_name) values (${`${slug}@example.com`}, 'Test', 'Test') returning id`);
  const [created] = await db().execute<Row>(sql`select commerce.approve_access_request(${String(request.id)}::uuid, ${slug}, 'Test', null) as id`);
  return String(created.id);
}

async function visit(day: string, visitor: string, o: { channel: string; landing: string; pages?: number; asked?: boolean }) {
  const at = `${day}T10:00:00Z`;
  await db().execute(sql`
    insert into commerce.visits (store_id, day, visitor, market_code, device, channel, landing_path, page_views, first_seen, last_seen, enquiry_at)
    values (${site.id}::uuid, ${day}::date, ${visitor}, 'NO', 'desktop', ${o.channel}, ${o.landing}, ${o.pages ?? 1}, ${at}::timestamptz, ${at}::timestamptz,
      ${o.asked ? at : null}::timestamptz)`);
}

async function form(kind: string, at: string, visitor: string) {
  await db().execute(sql`
    insert into commerce.form_submissions (store_id, block_id, kind, visitor, status, email, path, locale, created_at)
    values (${site.id}::uuid, ${kind}, ${kind}, ${visitor}, ${kind === "subscription" ? "pending" : "sent"}, ${kind === "subscription" ? "later@example.com" : null},
      '/contact', 'nb', ${at}::timestamptz)`);
}

beforeAll(async () => {
  const id = await makeStore(`site-overview-${run}`);
  site = { id, slug: `site-overview-${run}`, timeZone: "Europe/Oslo", visitCounting: true, features: ["languages"] } as unknown as Store;
  await visit("2026-10-02", "1".repeat(24), { channel: "organic_search", landing: "/about", pages: 3, asked: true });
  await visit("2026-10-02", "2".repeat(24), { channel: "organic_search", landing: "/about" });
  await visit("2026-10-03", "3".repeat(24), { channel: "direct", landing: "/", asked: true });
  await visit("2026-10-05", "4".repeat(24), { channel: "direct", landing: "/contact" });
  await visit("2026-09-28", "5".repeat(24), { channel: "direct", landing: "/" });
  await form("message", "2026-10-02T10:05:00Z", "1".repeat(24));
  await form("quote", "2026-10-03T10:05:00Z", "3".repeat(24));
  await form("subscription", "2026-10-04T10:05:00Z", "6".repeat(24));
  // Sent at 23:30 Oslo time on 30 September: last week's, by the store's day.
  await form("message", "2026-09-30T21:30:00Z", "5".repeat(24));
  for (const [day, channel, campaign, amount] of [
    ["2026-10-03", "organic_search", "", 10_000],
    ["2026-10-05", "organic_search", "autumn", 2_000],
    ["2026-10-04", "paid_social", "", 20_000],
    ["2026-10-08", "paid_social", "", 99_900],
  ] as const) {
    await db().execute(sql`insert into commerce.marketing_spend (store_id, day, channel, campaign, amount_minor) values (${site.id}::uuid, ${day}::date, ${channel}, ${campaign}, ${amount})`);
  }
  await db().execute(sql`
    insert into commerce.marketing_subscribers (store_id, email, locale, status, source, consent_text, consented_at, token)
    values (${site.id}::uuid, 'joined@example.com', 'nb-NO', 'subscribed', 'form', 'Yes please', now(), ${randomBytes(32).toString("base64url")})`);
}, 60_000);

afterAll(async () => {
  await closeDb();
});

describe("siteOverview (D1026)", () => {
  it("counts the period's visitors, who read on and asked, the enquiries and the list against the previous period", async () => {
    const o = await siteOverview(site, params);
    expect(o.counting).toBe(true);
    expect(o.current).toEqual({ visitors: 4, readOn: 1, asked: 2, enquiries: 2, joined: 0 });
    expect(o.comparison).toEqual({ visitors: 1, readOn: 0, asked: 0, enquiries: 1, joined: 0 });
  });

  it("gives every day of the period, those with nothing too", async () => {
    const o = await siteOverview(site, params);
    expect(o.series).toHaveLength(7);
    expect(o.series.map((p) => p.visitors)).toEqual([0, 2, 1, 0, 1, 0, 0]);
    expect(o.series.map((p) => p.enquiries)).toEqual([0, 1, 1, 0, 0, 0, 0]);
  });

  it("ranks channels by visitors and landing pages by who asked, and names no one", async () => {
    const o = await siteOverview(site, params);
    expect(o.channels).toEqual([
      { key: "direct", visitors: 2, asked: 1 },
      { key: "organic_search", visitors: 2, asked: 1 },
    ]);
    expect(o.pages).toEqual([
      { key: "/about", visitors: 2, asked: 1 },
      { key: "/", visitors: 1, asked: 1 },
      { key: "/contact", visitors: 1, asked: 0 },
    ]);
    const shown = JSON.stringify(o);
    for (const secret of ["joined@example.com", "later@example.com", "1".repeat(24)]) expect(shown).not.toContain(secret);
  });

  it("gives no visitor figure, rather than zero, while visits are not counted; the forms still count", async () => {
    const o = await siteOverview({ ...site, visitCounting: false } as Store, params);
    expect(o.current).toEqual({ visitors: null, readOn: null, asked: null, enquiries: 2, joined: 0 });
    expect(o.series.every((p) => p.visitors === null)).toBe(true);
    expect(o.channels).toEqual([]);
    expect(o.pages).toEqual([]);
  });
});

describe("siteMarketing (D1027)", () => {
  it("sets each channel's spend in the period against the visitors it brought and who asked, the most spent first", async () => {
    const m = await siteMarketing(site, period);
    expect(m.counting).toBe(true);
    expect(m.rows).toEqual([
      { channel: "paid_social", spendMinor: 20_000, visitors: 0, asked: 0 },
      { channel: "organic_search", spendMinor: 12_000, visitors: 2, asked: 1 },
      { channel: "direct", spendMinor: 0, visitors: 2, asked: 1 },
    ]);
    expect(m.total).toEqual({ channel: "", spendMinor: 32_000, visitors: 4, asked: 2 });
    // Deals is off: the way stops at asking.
    expect(m.deals).toBeNull();
  });

  it("follows the leads made into deals in the period on to those won, while Deals is on (D1033)", async () => {
    const [pipeline] = await ensurePipeline(site.id, { name: "Sales", stages: [{ name: "New" }] });
    const decided: [string, string, "open" | "won" | "lost"][] = [
      ["a@example.com", "2026-10-02T12:00:00Z", "won"],
      ["b@example.com", "2026-10-06T12:00:00Z", "open"],
      ["c@example.com", "2026-10-07T21:30:00Z", "lost"],
      // After the week (23:30 on 7 October UTC is the 8th in Oslo), and a lead dismissed: neither counts.
      ["d@example.com", "2026-10-07T22:30:00Z", "won"],
    ];
    for (const [email, at, status] of decided) {
      const [d] = await db().execute<Row>(sql`
        insert into commerce.deals (store_id, title, pipeline_id, stage_id, currency, status, closed_at, closed_via)
        values (${site.id}::uuid, 'Lead deal', ${pipeline.id}::uuid, ${pipeline.stages[0].id}::uuid, 'NOK', ${status},
          ${status === "open" ? null : at}::timestamptz, ${status === "open" ? null : "person"})
        returning id`);
      await db().execute(sql`insert into commerce.lead_decisions (store_id, email, decision, deal_id, decided_at) values (${site.id}::uuid, ${email}, 'deal', ${String(d.id)}::uuid, ${at}::timestamptz)`);
    }
    await db().execute(sql`insert into commerce.lead_decisions (store_id, email, decision, decided_at) values (${site.id}::uuid, 'e@example.com', 'dismissed', '2026-10-03T12:00:00Z')`);
    const m = await siteMarketing({ ...site, features: ["languages", "sales"] } as Store, period);
    expect(m.deals).toEqual({ made: 3, won: 1 });
    expect(JSON.stringify(m)).not.toContain("example.com");
  });

  it("still gives the spend while visits are not counted, with no visitor figure rather than zero", async () => {
    const m = await siteMarketing({ ...site, visitCounting: false } as Store, period);
    expect(m.rows).toEqual([
      { channel: "paid_social", spendMinor: 20_000, visitors: null, asked: null },
      { channel: "organic_search", spendMinor: 12_000, visitors: null, asked: null },
    ]);
    expect(m.total).toEqual({ channel: "", spendMinor: 32_000, visitors: null, asked: null });
  });
});
