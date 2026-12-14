import { randomBytes } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import type { FlowStep } from "@/lib/flows";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));

const fl = await import("./flows");

type Row = Record<string, unknown>;

/**
 * Flows, slice 1 (D767, `docs/flows.md`), against a real database: a flow is refused with a problem in words, saved off, tested on the
 * newest subscriber and only then switched on; a trigger event in the log lets the person in once; each run moves on one step a turn,
 * through emails, waits and a branch the person's facts choose; an order ends it as a goal reached; someone who left the list is stopped.
 */

const run = Date.now().toString(36);
const HOUR = 3_600_000;
let storeId: string;
let owner: string;
let n = 0;

const email = (id: string, subject: string): Extract<FlowStep, { kind: "email" }> => ({
  id,
  kind: "email",
  content: { "nb-NO": { subject, preview: "", blocks: [{ type: "paragraph", text: subject }] } },
});

const steps: FlowStep[] = [
  email("welcome", "Velkommen"),
  { id: "w1", kind: "wait", hours: 72 },
  { id: "q", kind: "if", condition: { kind: "ordered_since_entry" }, then: [email("thanks", "Takk")], else: [email("best", "Bestselgere")] },
];

async function subscriber(address: string, consentedAt = new Date()): Promise<string> {
  const [row] = await db().execute<Row>(sql`
    insert into commerce.marketing_subscribers (store_id, email, locale, market_code, status, source, consent_text, consented_at, token)
    values (${storeId}::uuid, ${address}, 'nb-NO', 'NO', 'subscribed', 'account', 'Yes please', ${consentedAt.toISOString()}::timestamptz, ${randomBytes(32).toString("base64url")})
    returning id
  `);
  return String(row.id);
}

async function paidOrder(address: string, at: Date): Promise<void> {
  n += 1;
  await db().transaction(async (tx) => {
    const [row] = await tx.execute<Row>(sql`
      insert into commerce.orders (store_id, number, market_code, currency, locale, email, status, subtotal_minor, shipping_minor,
        discount_minor, tax_minor, total_minor, billing_address, shipping_address, placed_at)
      values (${storeId}::uuid, ${`fl${run}-${n}`}, 'NO', 'NOK', 'nb-NO', ${address}, 'paid', 10000, 0, 0, 2000, 10000, '{}'::jsonb, '{"name":"Ola"}'::jsonb,
        ${at.toISOString()}::timestamptz)
      returning id`);
    await tx.execute(sql`
      insert into commerce.payments (store_id, order_id, provider, provider_reference, amount_minor, currency, status)
      values (${storeId}::uuid, ${String(row.id)}::uuid, 'stripe', ${`cs_fl${run}_${n}`}, 10000, 'NOK', 'captured')`);
  });
}

/** The person joins: the event the flow listens for, in the log. */
const joined = (subscriberId: string) => db().execute(sql`select commerce.queue_integration_event(${storeId}::uuid, 'subscriber.subscribed', ${subscriberId}::uuid)`);

/**
 * Lets in whoever the store's events bring, once the log's horizon is past them all. The log is read only below the oldest transaction still
 * running, and this database is every test file's: while another file's transaction is open, an event just queued is held back, and one read
 * finds nobody to let in (CI, 14 December 2026: "expected undefined to match object { status: 'stopped' }"). As `settled()` in
 * event-log.int.test.ts: once past an event the horizon stays past it.
 */
async function enter(): Promise<void> {
  await vi.waitFor(
    async () => {
      const [row] = await db().execute<Row>(sql`
        select not exists (
          select 1 from commerce.events e where e.store_id = ${storeId}::uuid and e.tx >= pg_snapshot_xmin(pg_current_snapshot())::text::bigint
        ) as past`);
      expect(row.past).toBe(true);
    },
    { timeout: 15_000, interval: 25 },
  );
  await fl.enterFlows();
}

const runOf = async (subscriberId: string) =>
  (await db().execute<Row>(sql`select id, path, status, wake_at from commerce.flow_runs where store_id = ${storeId}::uuid and subscriber_id = ${subscriberId}::uuid`))[0];
const stepsOf = async (runId: string) =>
  (await db().execute<Row>(sql`select step_id, outcome from commerce.flow_run_steps where run_id = ${runId}::uuid order by created_at`)).map((r) => [r.step_id, r.outcome]);

beforeAll(async () => {
  const [request] = await db().execute<Row>(sql`
    insert into commerce.access_requests (email, name, store_name) values (${`flows-${run}@example.com`}, 'Test', 'Test') returning id`);
  const [created] = await db().execute<Row>(sql`select commerce.approve_access_request(${String(request.id)}::uuid, ${`flows-${run}`}, 'Test', null) as id`);
  storeId = String(created.id);
  await db().execute(sql`update commerce.stores set status = 'active', locales = array['nb-NO'] where id = ${storeId}::uuid`);
  // How often and when is the contact policy's (D764, contact-policy.int.test.ts); these tests are about the walk.
  await db().execute(sql`insert into commerce.contact_policies (store_id, per_week, spacing_hours, quiet_hours) values (${storeId}::uuid, 14, 0, false)`);
  const [m] = await db().execute<Row>(sql`select account_id from commerce.store_members where store_id = ${storeId}::uuid limit 1`);
  owner = String(m.account_id);
  delete process.env.RESEND_API_KEY;
  // The reader starts where the log is now: anything before this file's own events is not a flow's.
  await fl.enterFlows();
});

afterAll(async () => {
  await closeDb();
});

describe("flows (D767)", () => {
  let flowId: string;

  it("refuses a flow with a problem in words, saves one off, and switches it on only once tested", async () => {
    expect(await fl.saveFlow(storeId, owner, null, { name: "Tom", trigger: "subscriber.subscribed", steps: [{ id: "w", kind: "wait", hours: 1 }], goals: [] })).toEqual({
      ok: false,
      problem: "A flow sends at least one email.",
    });
    const saved = await fl.saveFlow(storeId, owner, null, { name: `Velkommen ${run}`, trigger: "subscriber.subscribed", steps, goals: [{ kind: "ordered" }] });
    if (!saved.ok) throw new Error(saved.problem);
    flowId = saved.id;
    expect(await fl.switchFlow(storeId, owner, flowId, true)).toBe("untested");
    await subscriber(`newest-${run}@example.com`);
    expect(await fl.testFlow(storeId, flowId)).toEqual({ ok: true, person: `newest-${run}@example.com`, emails: ["Velkommen", "Bestselgere"], ends: "done" });
    expect(await fl.switchFlow(storeId, owner, flowId, true)).toBe("ok");
    // A new save is a new version, off again until tested.
    const again = await fl.saveFlow(storeId, owner, flowId, { name: `Velkommen ${run}`, trigger: "subscriber.subscribed", steps, goals: [{ kind: "ordered" }] });
    expect(again).toMatchObject({ ok: true, version: 2 });
    expect((await fl.getFlow(storeId, flowId))?.enabled).toBe(false);
    await fl.testFlow(storeId, flowId);
    expect(await fl.switchFlow(storeId, owner, flowId, true)).toBe("ok");
  });

  it("lets a person in once from the event log, and walks them through emails, a wait and the branch their facts choose", async () => {
    const ola = await subscriber(`ola-${run}@example.com`);
    // Inserting the subscriber already logged the event; two more for the same person still make one run.
    await joined(ola);
    await joined(ola);
    await enter();
    const runs = await db().execute<Row>(sql`select id from commerce.flow_runs where store_id = ${storeId}::uuid and subscriber_id = ${ola}::uuid`);
    expect(runs).toHaveLength(1);
    const entered = await runOf(ola);
    expect(entered).toMatchObject({ status: "running" });

    const now = Date.now();
    await fl.runFlows({ only: storeId, now: new Date(now + 1000) });
    expect(await stepsOf(String(entered.id))).toEqual([["welcome", "logged"]]);
    await fl.runFlows({ only: storeId, now: new Date(now + 2000) });
    const waiting = await runOf(ola);
    expect(waiting.path).toBe("2");
    expect(new Date(String(waiting.wake_at)).getTime()).toBeGreaterThan(now + 71 * HOUR);
    // Not due yet: nothing happens.
    await fl.runFlows({ only: storeId, now: new Date(now + 3000) });
    expect(await stepsOf(String(entered.id))).toHaveLength(1);

    await fl.runFlows({ only: storeId, now: new Date(now + 73 * HOUR) });
    expect(await stepsOf(String(entered.id))).toEqual([
      ["welcome", "logged"],
      ["best", "logged"],
    ]);
    await fl.runFlows({ only: storeId, now: new Date(now + 73 * HOUR + 1000) });
    expect(await runOf(ola)).toMatchObject({ status: "done", path: null });
  });

  it("ends a run as a goal reached when the person orders", async () => {
    const kari = await subscriber(`kari-${run}@example.com`);
    await joined(kari);
    await enter();
    const now = Date.now();
    await fl.runFlows({ only: storeId, now: new Date(now + 1000) });
    await paidOrder(`kari-${run}@example.com`, new Date(now + 2000));
    await fl.runFlows({ only: storeId, now: new Date(now + 3000) });
    expect(await runOf(kari)).toMatchObject({ status: "goal" });
  });

  it("stops the run of someone who left the list", async () => {
    const nils = await subscriber(`nils-${run}@example.com`);
    await joined(nils);
    await enter();
    await db().execute(sql`update commerce.marketing_subscribers set status = 'unsubscribed', unsubscribed_at = now(), unsubscribe_source = 'link' where id = ${nils}::uuid`);
    await fl.runFlows({ only: storeId, now: new Date(Date.now() + 1000) });
    expect(await runOf(nils)).toMatchObject({ status: "stopped" });
  });

  it("switches off the automation a recipe does the work of, and keeps it off while the flow is on (slice 3)", async () => {
    const { welcomeSeries } = await import("@/lib/flow-recipes");
    const au = await import("./automations");
    await db().execute(sql`
      insert into commerce.automations (store_id, kind, enabled, enabled_at, delay_days, content)
      values (${storeId}::uuid, 'welcome', true, now(), 0, ${JSON.stringify({ "nb-NO": { subject: "Hei", preview: "", blocks: [{ type: "paragraph", text: "Hei" }] } })}::jsonb)
      on conflict (store_id, kind) do update set enabled = true, enabled_at = now()`);
    const saved = await fl.saveFlow(storeId, owner, null, welcomeSeries("nb-NO"));
    if (!saved.ok) throw new Error(saved.problem);
    expect((await fl.getFlow(storeId, saved.id))?.replaces).toBe("welcome");
    await fl.testFlow(storeId, saved.id);
    expect(await fl.switchFlow(storeId, owner, saved.id, true)).toBe("replaced");
    const [auto] = await db().execute<Row>(sql`select enabled from commerce.automations where store_id = ${storeId}::uuid and kind = 'welcome'`);
    expect(auto?.enabled).toBe(false);
    // A save keeps what it replaces; switching the automation back on is refused while the flow is on.
    await fl.saveFlow(storeId, owner, saved.id, { ...welcomeSeries("nb-NO"), replaces: undefined });
    expect((await fl.getFlow(storeId, saved.id))?.replaces).toBe("welcome");
    await fl.testFlow(storeId, saved.id);
    expect(await fl.switchFlow(storeId, owner, saved.id, true)).toBe("ok");
    const store = { id: storeId, localization: { locales: ["nb-NO"], keptLocales: ["nb-NO"] } } as Parameters<typeof au.switchAutomation>[0];
    expect(await au.switchAutomation(store, owner, "welcome", true)).toEqual({ ok: false, problem: "The flow \"Velkomstserie\" sends this now. Switch it off under Flows first." });
    expect(await fl.switchFlow(storeId, owner, saved.id, false)).toBe("ok");
  });

  it("enters a person once when their latest paid order is the lapse flow's days old, and not after a later order (slice 4)", async () => {
    const { winBack } = await import("@/lib/flow-recipes");
    const DAY = 24 * HOUR;
    const now = new Date();
    const kari = await subscriber(`lapsed-kari-${run}@example.com`);
    const per = await subscriber(`lapsed-per-${run}@example.com`);
    await paidOrder(`lapsed-kari-${run}@example.com`, new Date(now.getTime() - 91 * DAY));
    await paidOrder(`lapsed-per-${run}@example.com`, new Date(now.getTime() - 91 * DAY));
    await paidOrder(`lapsed-per-${run}@example.com`, new Date(now.getTime() - 10 * DAY));
    const saved = await fl.saveFlow(storeId, owner, null, winBack("nb-NO"));
    if (!saved.ok) throw new Error(saved.problem);
    expect(await fl.saveFlow(storeId, owner, null, { ...winBack("nb-NO"), triggerDays: null })).toMatchObject({ ok: false });
    await fl.testFlow(storeId, saved.id);
    await fl.switchFlow(storeId, owner, saved.id, true);
    // Switched on now: a lapse from yesterday is before it and enters nobody.
    expect(await fl.enterLapsed(now)).toBe(0);
    await db().execute(sql`update commerce.flows set enabled_at = ${new Date(now.getTime() - 2 * DAY).toISOString()}::timestamptz where id = ${saved.id}::uuid`);
    expect(await fl.enterLapsed(now)).toBe(1);
    expect(await fl.enterLapsed(now)).toBe(0);
    const entered = await db().execute<Row>(sql`select subscriber_id from commerce.flow_runs where flow_id = ${saved.id}::uuid`);
    expect(entered.map((r) => String(r.subscriber_id))).toEqual([kari]);
    expect(entered.map((r) => String(r.subscriber_id))).not.toContain(per);
    await fl.switchFlow(storeId, owner, saved.id, false);
  });

  it("enters the person an order.sent event's order is about, and a new trigger stops replacing an automation (slice 4)", async () => {
    const { ownFlow, welcomeSeries } = await import("@/lib/flow-recipes");
    const lise = await subscriber(`sent-lise-${run}@example.com`);
    await paidOrder(`sent-lise-${run}@example.com`, new Date());
    const [order] = await db().execute<Row>(sql`select id from commerce.orders where store_id = ${storeId}::uuid and email = ${`sent-lise-${run}@example.com`}`);
    const saved = await fl.saveFlow(storeId, owner, null, ownFlow("nb-NO"));
    if (!saved.ok) throw new Error(saved.problem);
    await fl.testFlow(storeId, saved.id);
    expect(await fl.switchFlow(storeId, owner, saved.id, true)).toBe("ok");
    await db().execute(sql`select commerce.queue_integration_event(${storeId}::uuid, 'order.sent', ${String(order.id)}::uuid)`);
    await enter();
    const runs = await db().execute<Row>(sql`select subscriber_id from commerce.flow_runs where flow_id = ${saved.id}::uuid`);
    expect(runs.map((r) => String(r.subscriber_id))).toEqual([lise]);
    await fl.switchFlow(storeId, owner, saved.id, false);
    // The welcome series moved to another trigger no longer does the welcome automation's work.
    const welcome = await fl.saveFlow(storeId, owner, null, welcomeSeries("nb-NO"));
    if (!welcome.ok) throw new Error(welcome.problem);
    await fl.saveFlow(storeId, owner, welcome.id, { ...welcomeSeries("nb-NO"), trigger: "order.sent", replaces: undefined });
    expect((await fl.getFlow(storeId, welcome.id))?.replaces).toBeNull();
  });

  it("skips a picked email for a reader with nothing to show, and goes on to the next step (slice 4)", async () => {
    const tove = await subscriber(`picks-tove-${run}@example.com`);
    await paidOrder(`picks-tove-${run}@example.com`, new Date(Date.now() - HOUR));
    const steps: FlowStep[] = [{ ...email("together", "Passer sammen"), picks: "cross_sell" }, email("plain", "Takk")];
    const saved = await fl.saveFlow(storeId, owner, null, { name: `Picks ${run}`, trigger: "order.sent", steps, goals: [] });
    if (!saved.ok) throw new Error(saved.problem);
    await fl.testFlow(storeId, saved.id);
    await fl.switchFlow(storeId, owner, saved.id, true);
    const [order] = await db().execute<Row>(sql`select id from commerce.orders where store_id = ${storeId}::uuid and email = ${`picks-tove-${run}@example.com`}`);
    await db().execute(sql`select commerce.queue_integration_event(${storeId}::uuid, 'order.sent', ${String(order.id)}::uuid)`);
    await enter();
    const [entered] = await db().execute<Row>(sql`select id from commerce.flow_runs where flow_id = ${saved.id}::uuid and subscriber_id = ${tove}::uuid`);
    const later = Date.now() + 5000;
    await fl.runFlows({ only: storeId, now: new Date(later) });
    await fl.runFlows({ only: storeId, now: new Date(later + 1000) });
    // Nothing was bought with the order by anyone else: no products to show, so no email; the plain one still goes.
    expect(await stepsOf(String(entered.id))).toEqual([
      ["together", "suppressed"],
      ["plain", "logged"],
    ]);
    await fl.switchFlow(storeId, owner, saved.id, false);
  });

  it("enters a signed-in subscriber the browse flow's days after their latest view, not after an order, and keeps views only while it is on (slice 4)", async () => {
    const { browseReminder } = await import("@/lib/flow-recipes");
    const DAY = 24 * HOUR;
    const now = new Date();
    const address = `browse-eva-${run}@example.com`;
    const eva = await subscriber(address);
    const [customer] = await db().execute<Row>(sql`insert into commerce.customers (store_id, email) values (${storeId}::uuid, ${address}) returning id`);
    const [product] = await db().execute<Row>(sql`select id from commerce.products where store_id = ${storeId}::uuid limit 1`);
    const saved = await fl.saveFlow(storeId, owner, null, browseReminder("nb-NO"));
    if (!saved.ok) throw new Error(saved.problem);
    await fl.testFlow(storeId, saved.id);
    await fl.switchFlow(storeId, owner, saved.id, true);
    await db().execute(sql`update commerce.flows set enabled_at = ${new Date(now.getTime() - 3 * DAY).toISOString()}::timestamptz where id = ${saved.id}::uuid`);
    if (product) {
      await db().execute(sql`insert into commerce.customer_product_views (store_id, customer_id, product_id, viewed_at)
        values (${storeId}::uuid, ${String(customer.id)}::uuid, ${String(product.id)}::uuid, ${new Date(now.getTime() - 1.5 * DAY).toISOString()}::timestamptz)`);
      expect(await fl.enterBrowsed(now)).toBe(1);
      expect(await fl.enterBrowsed(now)).toBe(0);
      const [entered] = await db().execute<Row>(sql`select subscriber_id from commerce.flow_runs where flow_id = ${saved.id}::uuid`);
      expect(String(entered.subscriber_id)).toBe(eva);
    }
    // Switched off with no browse automation on: the views go (D691).
    await fl.switchFlow(storeId, owner, saved.id, false);
    const [left] = await db().execute<Row>(sql`select count(*)::int as n from commerce.customer_product_views where store_id = ${storeId}::uuid`);
    expect(left.n).toBe(0);
  });

  it("keeps a press on a flow email's link as the reader's, and the branch on pressing a link takes it (D754, D767)", async () => {
    vi.stubEnv("SETTINGS_ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));
    const bc = await import("./broadcasts");
    const ida = await subscriber(`clicks-ida-${run}@example.com`);
    const withButton: FlowStep = {
      id: "look",
      kind: "email",
      content: { "nb-NO": { subject: "Se her", preview: "", blocks: [{ type: "paragraph", text: "Hei" }, { type: "button", text: "Se", url: "https://example.com/look" }] } },
    };
    const steps: FlowStep[] = [
      withButton,
      { id: "w", kind: "wait", hours: 1 },
      { id: "q", kind: "if", condition: { kind: "clicked_flow_email" }, then: [email("yes", "Takk for besøket")], else: [email("no", "Ikke sett")] },
    ];
    const saved = await fl.saveFlow(storeId, owner, null, { name: `Clicks ${run}`, trigger: "subscriber.subscribed", steps, goals: [] });
    if (!saved.ok) throw new Error(saved.problem);
    await fl.testFlow(storeId, saved.id);
    await fl.switchFlow(storeId, owner, saved.id, true);
    await joined(ida);
    await enter();
    const [entered] = await db().execute<Row>(sql`select id from commerce.flow_runs where flow_id = ${saved.id}::uuid and subscriber_id = ${ida}::uuid`);
    const start = Date.now() + 5000;
    await fl.runFlows({ only: storeId, now: new Date(start) });
    // The reader presses the button, through the broadcasts' click route.
    const url = new URL(fl.flowClickUrl(saved.id, "look", "nb-NO.1", "no", ida));
    const key = decodeURIComponent(url.pathname.split("/").pop() ?? "");
    expect(await bc.recordClick(saved.id, key, "no", url.searchParams.get("p"))).toContain("example.com/look");
    expect(await bc.recordClick(saved.id, "look~nb-NO.9", "no", null)).toBeNull();
    // The wait begins when the run reaches it: it is passed an hour after that.
    await fl.runFlows({ only: storeId, now: new Date(start + 1000) });
    await fl.runFlows({ only: storeId, now: new Date(start + 2 * HOUR) });
    expect(await stepsOf(String(entered.id))).toEqual([
      ["look", "logged"],
      ["yes", "logged"],
    ]);
    await fl.switchFlow(storeId, owner, saved.id, false);
    vi.unstubAllEnvs();
  });

  it("says about how many people would start a flow, from the last 30 days, sending nothing (M3.5)", async () => {
    const before = await fl.flowReach(storeId, "subscriber.subscribed", null);
    const lone = await subscriber(`reach-lone-${run}@example.com`);
    await joined(lone);
    expect(await fl.flowReach(storeId, "subscriber.subscribed", null)).toBe(before + 1);
    // A paid order's event names its buyer on the list.
    const buyer = `reach-buyer-${run}@example.com`;
    await subscriber(buyer);
    await paidOrder(buyer, new Date());
    const [order] = await db().execute<Row>(sql`select id from commerce.orders where store_id = ${storeId}::uuid and email = ${buyer}`);
    const sentBefore = await fl.flowReach(storeId, "order.sent", null);
    await db().execute(sql`select commerce.queue_integration_event(${storeId}::uuid, 'order.sent', ${String(order.id)}::uuid)`);
    expect(await fl.flowReach(storeId, "order.sent", null)).toBe(sentBefore + 1);
    expect(await fl.flowReach(storeId, "customer.lapsed", 90)).toBeGreaterThanOrEqual(0);
  });

  it("draws each email for the newest subscriber as it would be sent, sending nothing (M3.5)", async () => {
    const steps: FlowStep[] = [email("hello", "Hei der"), { id: "w", kind: "wait", hours: 24 }, email("more", "Mer fra oss")];
    const saved = await fl.saveFlow(storeId, owner, null, { name: `Drawn ${run}`, trigger: "subscriber.subscribed", steps, goals: [] });
    if (!saved.ok) throw new Error(saved.problem);
    const newest = `drawn-${run}@example.com`;
    await subscriber(newest);
    const drawn = await fl.drawFlowEmails(storeId, saved.id);
    expect(drawn.person).toBe(newest);
    expect(drawn.emails.map((e) => [e.stepId, e.subject])).toEqual([
      ["hello", "Hei der"],
      ["more", "Mer fra oss"],
    ]);
    expect(drawn.emails[0]?.html).toContain("Hei der");
    // Drawing marks nothing tested and starts nobody.
    expect((await fl.getFlow(storeId, saved.id))?.tested).toBe(false);
    const runs = await db().execute<Row>(sql`select id from commerce.flow_runs where flow_id = ${saved.id}::uuid`);
    expect(runs).toHaveLength(0);
  });

  it("reports the orders after its emails, credited to the step their buyer got last (M3.8, D761)", async () => {
    const address = `report-${run}@example.com`;
    const steps: FlowStep[] = [email("first", "Hei fra oss")];
    const saved = await fl.saveFlow(storeId, owner, null, { name: `Report ${run}`, trigger: "subscriber.subscribed", steps, goals: [] });
    if (!saved.ok) throw new Error(saved.problem);
    await fl.testFlow(storeId, saved.id);
    // Only this flow emails the new person: an earlier test's flow still on would send too, and an order goes to the latest message.
    await db().execute(sql`update commerce.flows set enabled = false where store_id = ${storeId}::uuid and id <> ${saved.id}::uuid`);
    await fl.switchFlow(storeId, owner, saved.id, true);
    const person = await subscriber(address);
    await joined(person);
    await enter();
    // Earlier tests' sign-ups enter too, so one pass may not reach this person: run until their email is recorded (the real condition).
    for (let pass = 0; pass < 10; pass += 1) {
      await fl.runFlows({ only: storeId, now: new Date() });
      const mine = await db().execute<Row>(sql`select 1 from commerce.flow_run_steps st join commerce.flow_runs r on r.id = st.run_id
        where r.flow_id = ${saved.id}::uuid and r.subscriber_id = ${person}::uuid`);
      if (mine.length > 0) break;
    }
    await new Promise((r) => setTimeout(r, 50));
    await paidOrder(address, new Date());
    const report = await fl.flowReport(storeId, saved.id);
    // Earlier tests' sign-ups still in the log enter it too: each who entered got the email; only this buyer ordered after it.
    expect(report).toMatchObject({ orders: 1, topStep: { id: "first", orders: 1 }, left: 0 });
    expect(report.entered).toBeGreaterThanOrEqual(1);
    expect(report.sent).toBe(report.entered);
    expect(report.minor).toEqual({ NOK: 10000 });
    await fl.switchFlow(storeId, owner, saved.id, false);
  });

  it("reads its own past for each step's reach: ended ways through and how many came to each step, leaving running ones out (M3.5)", async () => {
    const steps: FlowStep[] = [email("a", "A"), { id: "q", kind: "if", condition: { kind: "ordered_since_entry" }, then: [email("b", "B")], else: [] }];
    const saved = await fl.saveFlow(storeId, owner, null, { name: `Past ${run}`, trigger: "subscriber.subscribed", steps, goals: [] });
    if (!saved.ok) throw new Error(saved.problem);
    const way = async (address: string, status: string, reached: string[]) => {
      const person = await subscriber(address);
      const [r] = await db().execute<Row>(sql`
        insert into commerce.flow_runs (store_id, flow_id, version, subscriber_id, entry_key, status, ended_at)
        values (${storeId}::uuid, ${saved.id}::uuid, 1, ${person}::uuid, ${address}, ${status}, ${status === "running" ? null : new Date().toISOString()}::timestamptz)
        returning id`);
      for (const step of reached)
        await db().execute(sql`insert into commerce.flow_run_steps (store_id, run_id, step_id, outcome) values (${storeId}::uuid, ${String(r.id)}::uuid, ${step}, 'logged')`);
    };
    await way(`past1-${run}@example.com`, "done", ["a", "b"]);
    await way(`past2-${run}@example.com`, "done", ["a"]);
    await way(`past3-${run}@example.com`, "running", ["a"]);
    // Home and the briefing (M3.8): a flow switched on with 20 started in 30 days and more than 1 in 20 of them gone from the list is losing readers.
    const { losingFlowCounts } = await import("./attention");
    await db().execute(sql`update commerce.flows set enabled = true where id = ${saved.id}::uuid`);
    for (let i = 0; i < 18; i += 1) await way(`pastx${i}-${run}@example.com`, i < 2 ? "stopped" : "done", []);
    expect(await losingFlowCounts([storeId])).toEqual(new Map([[storeId, { flows: 1, only: saved.id }]]));
    await db().execute(sql`update commerce.flows set enabled = false where id = ${saved.id}::uuid`);
    expect(await losingFlowCounts([storeId])).toEqual(new Map());
    await db().execute(sql`delete from commerce.flow_runs where flow_id = ${saved.id}::uuid and entry_key like 'pastx%'`);
    const past = await fl.flowStepPast(storeId, saved.id);
    expect(past.ended).toBe(2);
    expect(Object.fromEntries(past.reached)).toEqual({ a: 2, b: 1 });
  });


  it("switches off a flow whose readers leave the list after its emails, keeps why, and clears it when switched on again (M3.9)", async () => {
    const steps: FlowStep[] = [email("g", "Hei")];
    const saved = await fl.saveFlow(storeId, owner, null, { name: `Guard ${run}`, trigger: "subscriber.subscribed", steps, goals: [] });
    if (!saved.ok) throw new Error(saved.problem);
    await fl.testFlow(storeId, saved.id);
    await fl.switchFlow(storeId, owner, saved.id, true);
    for (let i = 0; i < 30; i += 1) {
      const person = await subscriber(`guard${i}-${run}@example.com`);
      const [r] = await db().execute<Row>(sql`
        insert into commerce.flow_runs (store_id, flow_id, version, subscriber_id, entry_key, status, ended_at)
        values (${storeId}::uuid, ${saved.id}::uuid, 1, ${person}::uuid, ${`guard${i}`}, 'done', now()) returning id`);
      // Two leave the list now, three hours after their email; one leaves now too, but three days after its email, which does not count.
      const at = new Date(Date.now() - (i === 2 ? 72 : 3) * HOUR);
      await db().execute(sql`insert into commerce.flow_run_steps (store_id, run_id, step_id, outcome, created_at) values (${storeId}::uuid, ${String(r.id)}::uuid, 'g', 'logged', ${at.toISOString()}::timestamptz)`);
      if (i <= 2) await db().execute(sql`update commerce.marketing_subscribers set status = 'unsubscribed', unsubscribe_source = 'link' where id = ${person}::uuid`);
    }
    const result = await fl.guardFlows({ everyRun: true });
    expect(result.paused).toBeGreaterThanOrEqual(1);
    const flow = await fl.getFlow(storeId, saved.id);
    expect(flow?.enabled).toBe(false);
    expect(flow?.guard).toMatchObject({ sent: 30, left: 2 });
    // Home and the briefing name it (the same statement as the other held things).
    const { heldCounts } = await import("./attention");
    expect((await heldCounts([], [], [storeId])).paused.get(storeId)).toMatchObject({ flows: 1, only: saved.id });
    // Switched on again by the owner, it starts afresh.
    await fl.switchFlow(storeId, owner, saved.id, true);
    expect((await fl.getFlow(storeId, saved.id))?.guard).toBeNull();
    await fl.switchFlow(storeId, owner, saved.id, false);
  });

  it("says what each goal would reach in the store's own data, before a flow is started (M3.9)", async () => {
    const before = await fl.flowProposals(storeId);
    const address = `propose-${run}@example.com`;
    await subscriber(address);
    await paidOrder(address, new Date());
    const after = await fl.flowProposals(storeId);
    expect(after.welcome).toBe((before.welcome ?? 0) + 1);
    expect(after.after_purchase).toBe((before.after_purchase ?? 0) + 1);
    expect(after.cross_sell).toBe(after.after_purchase);
    expect(after.win_back).toBe(before.win_back);
  });

  it("asks the list's sleepers once, pauses who stays quiet, holds their marketing email, and a press wakes them (M2.8)", async () => {
    const { sunset } = await import("@/lib/flow-recipes");
    const { sendEmail } = await import("./email");
    const { clickRef, keepFlowClick } = await import("./email-clicks");
    vi.stubEnv("SETTINGS_ENCRYPTION_KEY", Buffer.alloc(32, 5).toString("base64"));
    const now = new Date();
    const quiet = await subscriber(`asleep-quiet-${run}@example.com`, new Date(now.getTime() - 200 * 24 * HOUR));
    const fresh = await subscriber(`asleep-fresh-${run}@example.com`);
    const before = (await fl.flowProposals(storeId)).sunset ?? 0;
    expect(before).toBeGreaterThanOrEqual(1);
    const reachBefore = await fl.flowReach(storeId, "subscriber.asleep", 180);
    expect(reachBefore).toBeGreaterThanOrEqual(1);
    const saved = await fl.saveFlow(storeId, owner, null, sunset("nb-NO"));
    if (!saved.ok) throw new Error(saved.problem);
    await fl.testFlow(storeId, saved.id);
    expect(await fl.switchFlow(storeId, owner, saved.id, true)).toBe("ok");
    // Asleep before the flow was on: entered all the same, a few a day; joined today: not asleep.
    expect(await fl.enterAsleep(now)).toBeGreaterThanOrEqual(1);
    expect(await fl.enterAsleep(now)).toBe(0);
    const entered = await db().execute<Row>(sql`select subscriber_id from commerce.flow_runs where flow_id = ${saved.id}::uuid`);
    expect(entered.map((r) => String(r.subscriber_id))).toContain(quiet);
    expect(entered.map((r) => String(r.subscriber_id))).not.toContain(fresh);
    // Through the email and the 14 days without a press: paused, still subscribed.
    await db().execute(sql`update commerce.flow_runs set status = 'done', ended_at = now(), entered_at = now() - interval '15 days'
      where flow_id = ${saved.id}::uuid and subscriber_id = ${quiet}::uuid`);
    expect(await fl.pauseSunsetRuns()).toBe(1);
    const [row] = await db().execute<Row>(sql`select status, paused_at from commerce.marketing_subscribers where id = ${quiet}::uuid`);
    expect(row).toMatchObject({ status: "subscribed" });
    expect(row.paused_at).not.toBeNull();
    const held = await sendEmail({
      storeId,
      kind: "marketing.broadcast",
      to: `asleep-quiet-${run}@example.com`,
      email: { subject: "Nytt", html: "<p>1</p>", text: "1" },
      fromName: "Butikk",
    });
    expect(held).toBe("suppressed");
    expect(((await fl.flowProposals(storeId)).sunset ?? 0)).toBe(before - 1);
    expect(await fl.flowReach(storeId, "subscriber.asleep", 180)).toBe(reachBefore - 1);
    // A press on a link in any of the store's emails wakes them.
    expect(await keepFlowClick(storeId, saved.id, "still", "nb.0", clickRef(saved.id, quiet))).toBe(true);
    const [woke] = await db().execute<Row>(sql`select paused_at from commerce.marketing_subscribers where id = ${quiet}::uuid`);
    expect(woke.paused_at).toBeNull();
    await fl.switchFlow(storeId, owner, saved.id, false);
    vi.unstubAllEnvs();
  });

  it("reads each step's people and orders for a split's ways, nothing for a flow nobody started (M2.5)", async () => {
    const saved = await fl.saveFlow(storeId, owner, null, {
      name: `Split ${run}`,
      trigger: "subscriber.subscribed",
      steps: [{ id: "s", kind: "if", condition: { kind: "split" }, then: [email("a", "A")], else: [email("b", "B")] }],
      goals: [],
    });
    if (!saved.ok) throw new Error(saved.problem);
    const figures = await fl.flowStepFigures(storeId, saved.id);
    expect(figures.people.size).toBe(0);
    expect(figures.orders.size).toBe(0);
  });
});


describe("wait until and tags (M2.1)", () => {
  it("holds a person at a wait-until until its days pass, then tags them and goes on", async () => {
    // Only this flow listens now.
    await db().execute(sql`update commerce.flows set enabled = false where store_id = ${storeId}::uuid`);
    const flowSteps: FlowStep[] = [email("hei", "Hei"), { id: "until-1", kind: "until", until: "clicked", hours: 1 }, { id: "tag-1", kind: "tag", tag: `Ventet ${run}` }, email("siste", "Siste")];
    const saved = await fl.saveFlow(storeId, owner, null, { name: `Vent ${run}`, trigger: "subscriber.subscribed", steps: flowSteps, goals: [] });
    if (!saved.ok) throw new Error(saved.problem);
    await fl.testFlow(storeId, saved.id);
    expect(await fl.switchFlow(storeId, owner, saved.id, true)).toBe("ok");
    const per = await subscriber(`per-${run}@example.com`);
    await enter();
    const entered = await runOf(per);
    const now = Date.now();
    await fl.runFlows({ only: storeId, now: new Date(now + 1000) });
    await fl.runFlows({ only: storeId, now: new Date(now + 2000) });
    const [held] = await db().execute<Row>(sql`select path, wait_ends_at from commerce.flow_runs where id = ${String(entered.id)}::uuid`);
    expect(held.path).toBe("1");
    expect(new Date(String(held.wait_ends_at)).getTime()).toBeGreaterThan(now + 59 * 60_000);
    // Before its hour, nothing moves.
    await fl.runFlows({ only: storeId, now: new Date(now + 30 * 60_000) });
    expect((await runOf(per)).path).toBe("1");
    // Its hour passed: on to the tag, which is put on the address, then the last email.
    await fl.runFlows({ only: storeId, now: new Date(now + HOUR + 5000) });
    await fl.runFlows({ only: storeId, now: new Date(now + HOUR + 6000) });
    const [tag] = await db().execute<Row>(sql`select label from commerce.customer_tags where store_id = ${storeId}::uuid and email = ${`per-${run}@example.com`}`);
    expect(tag?.label).toBe(`Ventet ${run}`);
    await fl.runFlows({ only: storeId, now: new Date(now + HOUR + 7000) });
    expect(await stepsOf(String(entered.id))).toEqual([
      ["hei", "logged"],
      ["siste", "logged"],
    ]);
  });

  it("enters the person a refund, a return asked for or a rated support conversation is about (M2.3)", async () => {
    await db().execute(sql`update commerce.flows set enabled = false where store_id = ${storeId}::uuid`);
    const people = { refund: `refund-${run}@example.com`, back: `back-${run}@example.com`, rated: `rated-${run}@example.com` };
    const ids = { refund: await subscriber(people.refund), back: await subscriber(people.back), rated: await subscriber(people.rated) };
    await paidOrder(people.refund, new Date());
    await paidOrder(people.back, new Date());
    const orderOf = async (address: string) =>
      String((await db().execute<Row>(sql`select id from commerce.orders where store_id = ${storeId}::uuid and email = ${address}`))[0].id);
    const [made] = await db().execute<Row>(sql`
      insert into commerce.returns (store_id, order_id, kind, status) values (${storeId}::uuid, ${await orderOf(people.back)}::uuid, 'return', 'requested') returning id`);
    const [customer] = await db().execute<Row>(sql`insert into commerce.customers (store_id, email) values (${storeId}::uuid, ${people.rated}) returning id`);
    const [talk] = await db().execute<Row>(sql`
      insert into commerce.support_conversations (store_id, source, handler, token_hash, locale, customer_id)
      values (${storeId}::uuid, 'site', 'ai', ${`fr-${run}`}, 'nb-NO', ${String(customer.id)}::uuid) returning id`);
    const flowIds: Record<string, string> = {};
    for (const trigger of ["order.refunded", "return.requested", "conversation.rated"] as const) {
      const saved = await fl.saveFlow(storeId, owner, null, { name: `${trigger} ${run}`, trigger, steps: [email("e", "Hei")], goals: [] });
      if (!saved.ok) throw new Error(saved.problem);
      await fl.testFlow(storeId, saved.id);
      expect(await fl.switchFlow(storeId, owner, saved.id, true)).toBe("ok");
      flowIds[trigger] = saved.id;
    }
    await db().execute(sql`select commerce.queue_integration_event(${storeId}::uuid, 'order.refunded', ${await orderOf(people.refund)}::uuid)`);
    await db().execute(sql`select commerce.queue_integration_event(${storeId}::uuid, 'return.requested', ${String(made.id)}::uuid)`);
    await db().execute(sql`select commerce.queue_integration_event(${storeId}::uuid, 'conversation.rated', ${String(talk.id)}::uuid)`);
    await enter();
    const who = async (flow: string) => (await db().execute<Row>(sql`select subscriber_id from commerce.flow_runs where flow_id = ${flow}::uuid`)).map((r) => String(r.subscriber_id));
    expect(await who(flowIds["order.refunded"])).toEqual([ids.refund]);
    expect(await who(flowIds["return.requested"])).toEqual([ids.back]);
    expect(await who(flowIds["conversation.rated"])).toEqual([ids.rated]);
    await db().execute(sql`update commerce.flows set enabled = false where store_id = ${storeId}::uuid`);
  });

  it("enters a subscriber on their birthday in the store's zone, once a year, and not for a birthday given days ago (M2.3)", async () => {
    await db().execute(sql`update commerce.flows set enabled = false where store_id = ${storeId}::uuid`);
    const now = new Date();
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Oslo", month: "2-digit", day: "2-digit" }).format(now);
    const people = { glad: `glad-${run}@example.com`, fresh: `fresh-${run}@example.com` };
    const glad = await subscriber(people.glad);
    await subscriber(people.fresh);
    await db().execute(sql`update commerce.stores set time_zone = 'Europe/Oslo' where id = ${storeId}::uuid`);
    await db().execute(sql`
      insert into commerce.customers (store_id, email, birthday, birthday_set_at)
      values (${storeId}::uuid, ${people.glad}, ${day}, now() - interval '40 days'), (${storeId}::uuid, ${people.fresh}, ${day}, now() - interval '5 days')`);
    const saved = await fl.saveFlow(storeId, owner, null, { name: `Bursdag ${run}`, trigger: "customer.birthday", steps: [email("e", "Gratulerer")], goals: [] });
    if (!saved.ok) throw new Error(saved.problem);
    await fl.testFlow(storeId, saved.id);
    expect(await fl.switchFlow(storeId, owner, saved.id, true)).toBe("ok");
    expect(await fl.flowReach(storeId, "customer.birthday", null)).toBeGreaterThanOrEqual(2);
    await fl.enterBirthdays(now);
    await fl.enterBirthdays(now);
    const runs = await db().execute<Row>(sql`select subscriber_id, entry_key from commerce.flow_runs where flow_id = ${saved.id}::uuid`);
    expect(runs.map((r) => String(r.subscriber_id))).toEqual([glad]);
    expect(String(runs[0].entry_key)).toMatch(/^birthday:[0-9a-f-]{36}:\d{4}$/);
    await db().execute(sql`update commerce.flows set enabled = false where store_id = ${storeId}::uuid`);
  });

  it("enters who comes into a segment, never those in it when switched on, and again after leaving and coming back (M2.3, D887)", async () => {
    await db().execute(sql`update commerce.flows set enabled = false where store_id = ${storeId}::uuid`);
    const { tagFromForm } = await import("./segments");
    const tag = `Gull ${run}`;
    const people = { early: `early-${run}@example.com`, later: `later-${run}@example.com` };
    const early = await subscriber(people.early);
    const later = await subscriber(people.later);
    await tagFromForm(storeId, people.early, [tag]);
    const [segment] = await db().execute<Row>(sql`
      insert into commerce.segments (store_id, title, rules)
      values (${storeId}::uuid, ${`Gull ${run}`}, ${JSON.stringify({ match: "all", conditions: [{ kind: "tag", tags: [tag] }] })}::jsonb) returning id`);
    const segmentId = String(segment.id);
    expect((await fl.saveFlow(storeId, owner, null, { name: `Gull ${run}`, trigger: "segment.entered", steps: [email("e", "Hei")], goals: [] })).ok).toBe(false);
    const saved = await fl.saveFlow(storeId, owner, null, { name: `Gull ${run}`, trigger: "segment.entered", triggerSegmentId: segmentId, steps: [email("e", "Hei")], goals: [] });
    if (!saved.ok) throw new Error(saved.problem);
    expect((await fl.getFlow(storeId, saved.id))?.segmentName).toBe(`Gull ${run}`);
    await fl.testFlow(storeId, saved.id);
    expect(await fl.switchFlow(storeId, owner, saved.id, true)).toBe("ok");
    const who = async () => (await db().execute<Row>(sql`select subscriber_id from commerce.flow_runs where flow_id = ${saved.id}::uuid order by entered_at`)).map((r) => String(r.subscriber_id));
    const t = Date.now();
    // The first read only notes who is in.
    expect(await fl.enterSegments(new Date(t))).toBe(0);
    // Within the hour nothing is read again; after it, the one who came in starts the flow.
    await tagFromForm(storeId, people.later, [tag]);
    expect(await fl.enterSegments(new Date(t + 10 * 60_000))).toBe(0);
    expect(await fl.enterSegments(new Date(t + HOUR + 60_000))).toBe(1);
    expect(await who()).toEqual([later]);
    // The early one leaves and comes back: they start it then.
    await db().execute(sql`delete from commerce.customer_tags where store_id = ${storeId}::uuid and email = ${people.early}`);
    expect(await fl.enterSegments(new Date(t + 2 * HOUR + 120_000))).toBe(0);
    await tagFromForm(storeId, people.early, [tag]);
    expect(await fl.enterSegments(new Date(t + 3 * HOUR + 180_000))).toBe(1);
    expect(await who()).toEqual([later, early]);
    await db().execute(sql`update commerce.flows set enabled = false where store_id = ${storeId}::uuid`);
  });

  it("starts a scheduled flow for everyone on the list at its time, once; a weekly one moves on, a missed one is skipped (M2.3)", async () => {
    await db().execute(sql`update commerce.flows set enabled = false where store_id = ${storeId}::uuid`);
    const t = Date.now();
    const at = new Date(t - 60_000).toISOString();
    const once = await fl.saveFlow(storeId, owner, null, { name: `Nyhet ${run}`, trigger: "schedule", scheduleAt: at, steps: [email("e", "Nytt")], goals: [] });
    if (!once.ok) throw new Error(once.problem);
    await fl.testFlow(storeId, once.id);
    expect(await fl.switchFlow(storeId, owner, once.id, true)).toBe("ok");
    const [list] = await db().execute<Row>(sql`select count(*)::int as n from commerce.marketing_subscribers where store_id = ${storeId}::uuid and status = 'subscribed' and paused_at is null`);
    expect(await fl.flowReach(storeId, "schedule", null)).toBe(Number(list.n));
    // People still in an earlier flow of theirs are entered all the same: only this flow's own running run holds anyone back.
    expect(await fl.enterScheduled(new Date(t))).toBe(Number(list.n));
    expect(await fl.enterScheduled(new Date(t + 60_000))).toBe(0);
    await fl.switchFlow(storeId, owner, once.id, false);

    // Weekly, to a segment: only its people, and the time moves on a week.
    const tag = `Ukentlig ${run}`;
    const { tagFromForm } = await import("./segments");
    const weekly = `ukentlig-${run}@example.com`;
    const reader = await subscriber(weekly);
    await tagFromForm(storeId, weekly, [tag]);
    const [segment] = await db().execute<Row>(sql`
      insert into commerce.segments (store_id, title, rules) values (${storeId}::uuid, ${tag}, ${JSON.stringify({ match: "all", conditions: [{ kind: "tag", tags: [tag] }] })}::jsonb) returning id`);
    const saved = await fl.saveFlow(storeId, owner, null, {
      name: tag, trigger: "schedule", scheduleAt: at, scheduleEveryDays: 7, triggerSegmentId: String(segment.id), steps: [email("e", "Ukens")], goals: [],
    });
    if (!saved.ok) throw new Error(saved.problem);
    await fl.testFlow(storeId, saved.id);
    expect(await fl.switchFlow(storeId, owner, saved.id, true)).toBe("ok");
    expect(await fl.enterScheduled(new Date(t))).toBe(1);
    const runs = await db().execute<Row>(sql`select subscriber_id from commerce.flow_runs where flow_id = ${saved.id}::uuid`);
    expect(runs.map((r) => String(r.subscriber_id))).toEqual([reader]);
    const next = await fl.getFlow(storeId, saved.id);
    expect(new Date(String(next?.scheduleAt)).getTime()).toBe(new Date(at).getTime() + 7 * 86_400_000);

    // Missed by days (the flow was off): skipped, and the next time waits.
    await db().execute(sql`
      update commerce.flows set schedule_at = ${new Date(t - 3 * 86_400_000).toISOString()}::timestamptz,
             schedule_fired_at = ${new Date(t - 10 * 86_400_000).toISOString()}::timestamptz where id = ${saved.id}::uuid`);
    await db().execute(sql`delete from commerce.flow_runs where flow_id = ${saved.id}::uuid`);
    expect(await fl.enterScheduled(new Date(t))).toBe(0);
    expect(new Date(String((await fl.getFlow(storeId, saved.id))?.scheduleAt)).getTime()).toBeGreaterThan(t);
    await db().execute(sql`update commerce.flows set enabled = false where store_id = ${storeId}::uuid`);
  });

  it("starts the reviews goal once, its email showing what each buyer bought (M3.1)", async () => {
    const { RECIPES, goalsMade } = await import("@/lib/flow-recipes");
    const { picksFor } = await import("./automations");
    const saved = await fl.saveFlow(storeId, owner, null, RECIPES.reviews("nb-NO"));
    if (!saved.ok) throw new Error(saved.problem);
    const flow = await fl.getFlow(storeId, saved.id);
    expect(flow?.replaces).toBe("reviews");
    expect(flow?.steps.find((step) => step.kind === "email")).toMatchObject({ picks: "bought" });
    expect(goalsMade(await fl.listFlows(storeId)).has("reviews")).toBe(true);
    // Nurture business leads: a form starts it, an order ends it.
    const leads = await fl.saveFlow(storeId, owner, null, RECIPES.leads("nb-NO"));
    if (!leads.ok) throw new Error(leads.problem);
    expect(await fl.getFlow(storeId, leads.id)).toMatchObject({ trigger: "form.response", replaces: "leads", goals: [{ kind: "ordered" }] });
    expect(goalsMade(await fl.listFlows(storeId)).has("leads")).toBe(true);
    // An order with no products to show picks nothing, so the email is not sent and the run goes on.
    const buyer = `anmelder-${run}@example.com`;
    await paidOrder(buyer, new Date());
    const [order] = await db().execute<Row>(sql`select id from commerce.orders where store_id = ${storeId}::uuid and email = ${buyer}`);
    expect(await picksFor(storeId, "bought", String(order.id), buyer)).toEqual([]);
  });

  it("enters who is given the flow's tag after it is switched on, once per time given, and again after it is given anew (M2.3)", async () => {
    await db().execute(sql`update commerce.flows set enabled = false where store_id = ${storeId}::uuid`);
    const { tagFromForm } = await import("./segments");
    const tag = `Stamkunde ${run}`;
    const before = `for-${run}@example.com`;
    const after = `etter-${run}@example.com`;
    await subscriber(before);
    const late = await subscriber(after);
    await tagFromForm(storeId, before, [tag]);
    await db().execute(sql`update commerce.customer_tags set created_at = now() - interval '1 hour' where store_id = ${storeId}::uuid and email = ${before}`);
    const saved = await fl.saveFlow(storeId, owner, null, { name: tag, trigger: "tag.added", triggerTag: tag, steps: [email("e", "Hei")], goals: [] });
    if (!saved.ok) throw new Error(saved.problem);
    expect((await fl.getFlow(storeId, saved.id))?.triggerTag).toBe(tag);
    await fl.testFlow(storeId, saved.id);
    expect(await fl.switchFlow(storeId, owner, saved.id, true)).toBe("ok");
    // Tagged before it was on: nobody; tagged after: they enter, once.
    expect(await fl.enterTagged()).toBe(0);
    await tagFromForm(storeId, after, [tag]);
    expect(await fl.enterTagged()).toBe(1);
    expect(await fl.enterTagged()).toBe(0);
    const runs = await db().execute<Row>(sql`select subscriber_id from commerce.flow_runs where flow_id = ${saved.id}::uuid`);
    expect(runs.map((r) => String(r.subscriber_id))).toEqual([late]);
    expect(await fl.flowReach(storeId, "tag.added", null, null, tag)).toBeGreaterThanOrEqual(2);
    await db().execute(sql`update commerce.flows set enabled = false where store_id = ${storeId}::uuid`);
  });

  it("enters the subscriber an app's event is about, only in a flow that names that event (M2.3)", async () => {
    await db().execute(sql`update commerce.flows set enabled = false where store_id = ${storeId}::uuid`);
    const ida = await subscriber(`app-${run}@example.com`);
    const saved = await fl.saveFlow(storeId, owner, null, { name: `Kurs ${run}`, trigger: "custom.event", triggerEvent: "course_finished", steps: [email("e", "Gratulerer")], goals: [] });
    if (!saved.ok) throw new Error(saved.problem);
    expect((await fl.getFlow(storeId, saved.id))?.triggerEvent).toBe("course_finished");
    expect((await fl.saveFlow(storeId, owner, null, { name: "Bad", trigger: "custom.event", triggerEvent: "Course Finished", steps: [email("e", "x")], goals: [] })).ok).toBe(false);
    await fl.testFlow(storeId, saved.id);
    expect(await fl.switchFlow(storeId, owner, saved.id, true)).toBe("ok");
    await db().execute(sql`select commerce.queue_integration_event(${storeId}::uuid, 'custom.trial_ended', ${ida}::uuid)`);
    await db().execute(sql`select commerce.queue_integration_event(${storeId}::uuid, 'custom.course_finished', ${ida}::uuid)`);
    await enter();
    const runs = await db().execute<Row>(sql`select subscriber_id from commerce.flow_runs where flow_id = ${saved.id}::uuid`);
    expect(runs.map((r) => String(r.subscriber_id))).toEqual([ida]);
    expect(await fl.flowReach(storeId, "custom.event", null, null, "course_finished")).toBe(1);
    await db().execute(sql`update commerce.flows set enabled = false where store_id = ${storeId}::uuid`);
  });
});
