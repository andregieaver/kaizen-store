import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { decodeConsent } from "@/lib/cookie-consent";
import { parseCustomCode } from "@/lib/custom-code-schema";

import type { Account } from "./auth";

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {} }));

const { claimScan, latestFindings, listScans, requestScan, scanTarget } = await import("./cookie-scans");
const { runScan } = await import("./cookie-scan-runner");
const { listCookieNotes, saveCookieNote, saveCustomCode, siteCookies } = await import("./site-cookies");

type Row = Record<string, unknown>;

const run = Date.now().toString(36);
let owner: Account;
let storeId: string;
let demoId: string;

beforeAll(async () => {
  // Scans are claimed across every site, so start from none.
  await db().execute(sql`delete from commerce.cookie_scans`);
  const [account] = await db().execute<Row>(sql`
    insert into commerce.accounts (email, name) values (${`scan-${run}@example.com`}, 'Owner') returning id, email
  `);
  owner = { id: String(account.id), email: String(account.email), name: "Owner", platformAdmin: false };
  const [store] = await db().execute<Row>(sql`
    insert into commerce.stores (slug, name, tracking) values (${`scan-${run}`}, 'Scan store', '{"ga4":"G-SCAN123"}') returning id
  `);
  storeId = String(store.id);
  const [demo] = await db().execute<Row>(sql`select id from commerce.stores where is_template`);
  demoId = String(demo.id);
});

afterAll(async () => {
  await db().execute(sql`delete from commerce.cookie_scans`);
  await closeDb();
});

describe("cookie scans (D58)", () => {
  it("queues one scan per site at a time, and runs asked-for scans before the schedule's", async () => {
    expect(await requestScan(owner, storeId)).toBe(true);
    expect(await requestScan(owner, storeId)).toBe(false);
    const first = await claimScan();
    expect(first?.storeId).toBe(storeId);
    // Running is still active: asking again does nothing.
    expect(await requestScan(owner, storeId)).toBe(false);

    // Then every open site never scanned, Kaizen's included; this store's
    // setup is not finished, so the schedule leaves it out.
    const scheduled: (string | null)[] = [];
    for (let i = 0; i < 200; i++) {
      const next = await claimScan();
      if (!next) break;
      scheduled.push(next.storeId);
    }
    expect(scheduled).toContain(null);
    expect(scheduled).toContain(demoId);
    expect(scheduled).not.toContain(storeId);
    expect(await claimScan()).toBeNull();
  });

  it("fails a scan left running, so the site can be scanned again", async () => {
    await db().execute(sql`
      update commerce.cookie_scans set started_at = now() - interval '11 minutes'
      where store_id = ${storeId}::uuid and status = 'running'
    `);
    await claimScan();
    const [scan] = await listScans(storeId, 1);
    expect(scan).toMatchObject({ status: "failed", error: "The scan stopped before it finished.", requestedBy: "Owner" });
    expect(await requestScan(owner, storeId)).toBe(true);

    // A site whose scan failed is tried again after an hour, not at once.
    await db().execute(sql`update commerce.cookie_scans set status = 'failed', finished_at = now() where store_id is null`);
    expect((await claimScan())?.storeId).toBe(storeId);
    expect(await claimScan()).toBeNull();
    await db().execute(sql`update commerce.cookie_scans set created_at = now() - interval '2 hours' where store_id is null`);
    const retried = await claimScan();
    expect(retried?.storeId).toBeNull();
    await db().execute(sql`update commerce.cookie_scans set status = 'failed' where id = ${retried!.id}::uuid`);
    await db().execute(sql`
      update commerce.cookie_scans set status = 'running', started_at = now()
      where store_id = ${storeId}::uuid and status = 'queued'
    `);
  });

  it("opens a store's markets, with a consent cookie allowing what the store asks about", async () => {
    expect(await scanTarget(crypto.randomUUID())).toBeNull();
    const demo = await scanTarget(demoId);
    expect(demo?.starts[0]).toMatch(/^\/s\/[a-z0-9-]+\/[a-z]{2}$/);
    expect(demo?.consent).toBeNull();
    expect(demo?.within(`${demo.starts[0]}/p/mug`)).toBe(true);
    expect(demo?.within("/blog")).toBe(false);

    await db().execute(sql`update commerce.platform_settings set tracking = '{"metaPixel":"123456789"}'::jsonb`);
    try {
      const kaizen = await scanTarget(null);
      expect(kaizen?.starts).toEqual(["/"]);
      expect(kaizen?.within("/blog")).toBe(true);
      expect(kaizen?.within("/s/demo/no")).toBe(false);
      expect(kaizen?.consent?.name).toBe("consent_kaizen");
      expect(decodeConsent(kaizen?.consent?.value)).toMatchObject({
        // Preferences too: in more than one language (D312), the language bar remembers its closing as one.
        version: "preferences+marketing",
        choices: { preferences: true, statistics: true, marketing: true },
      });
    } finally {
      await db().execute(sql`update commerce.platform_settings set tracking = '{}'::jsonb`);
    }
  });

  it("records why a scan failed, and keeps the latest finished findings", async () => {
    const [queued] = await db().execute<Row>(sql`
      update commerce.cookie_scans set status = 'running', started_at = now()
      where store_id = ${demoId}::uuid and status in ('queued', 'running') returning id
    `);
    // The outcome is what the cron route counts as a failed run (incident 74c699bf).
    expect(
      await runScan({ id: String(queued.id), storeId: demoId }, async () => {
        throw new Error("No browser here.");
      }),
    ).toEqual({ status: "failed", error: "No browser here." });
    const [failed] = await listScans(demoId, 1);
    expect(failed).toMatchObject({ status: "failed", error: "No browser here." });
    expect(await latestFindings(demoId)).toBeNull();

    const item = { kind: "cookie", name: "_ga", domain: "example.com", thirdParty: false, days: 730, beforeConsent: false, page: "/" };
    await db().execute(sql`
      insert into commerce.cookie_scans (store_id, status, started_at, finished_at, pages, items)
      values (${demoId}::uuid, 'done', now(), now(), '["/"]', ${JSON.stringify([item, { kind: "broken" }])}::jsonb)
    `);
    const latest = await latestFindings(demoId);
    expect(latest?.pages).toEqual(["/"]);
    expect(latest?.items).toEqual([item]);
  });

  /**
   * Incident 1ba470d6, reopened 19 December 2026: Chromium died under one site's weekly scan on 12 and 19 December, and the schedule's
   * scan an hour later finished both times. A first such failure on a due site is left to that retry; a second in a row counts.
   */
  it("leaves a first dead browser on a due site to the schedule's retry, and counts a second", async () => {
    await db().execute(sql`delete from commerce.cookie_scans where store_id = ${demoId}::uuid`);
    await db().execute(sql`
      insert into commerce.cookie_scans (store_id, status, created_at, started_at, finished_at)
      values (${demoId}::uuid, 'done', now() - interval '8 days', now() - interval '8 days', now() - interval '8 days')
    `);
    const died = async () => {
      // The demo store is open, so the scan reaches its browser.
      throw new Error("browserContext.cookies: Target page, context or browser has been closed (a fresh browser died too)");
    };
    const start = async () => {
      const [row] = await db().execute<Row>(sql`
        insert into commerce.cookie_scans (store_id, status, started_at) values (${demoId}::uuid, 'running', now()) returning id
      `);
      return { id: String(row.id), storeId: demoId };
    };
    const first = await start();
    expect(await runScan(first, died)).toMatchObject({ status: "failed", later: true });
    const second = await start();
    expect(await runScan(second, died)).not.toHaveProperty("later");
    // A site the browser cannot open is not the browser's fault, so it counts at once.
    await db().execute(sql`delete from commerce.cookie_scans where store_id = ${demoId}::uuid and status = 'failed'`);
    const third = await start();
    expect(await runScan(third, async () => Promise.reject(new Error("No browser here.")))).not.toHaveProperty("later");
    await db().execute(sql`delete from commerce.cookie_scans where store_id = ${demoId}::uuid`);
  });

  it("lists what the scan found that Kaizena Flow knows or the owner described, and asks about its categories", async () => {
    const found = (name: string, kind = "cookie", domain = "localhost") =>
      ({ kind, name, domain, thirdParty: domain !== "localhost", days: 90, beforeConsent: false, page: "/" });
    await db().execute(sql`
      insert into commerce.cookie_scans (store_id, status, started_at, finished_at, pages, items)
      values (${storeId}::uuid, 'done', now(), now(), '["/"]',
        ${JSON.stringify([found("_fbp"), found("_hjSession_1", "cookie", "hotjar.com"), found("widget", "localStorage")])}::jsonb)
    `);
    const before = await siteCookies(storeId, { ga4: "G-SCAN123" });
    // Analytics from the tool; marketing because the scan found Meta's cookie.
    expect(before.categories).toEqual(["statistics", "marketing"]);
    expect(before.cookies.map((c) => c.name)).toContain("_fbp");
    expect(before.cookies.map((c) => c.name)).not.toContain("_hjSession_1");

    const note = { kind: "cookie", name: "_hjSession_1", domain: "hotjar.com", category: "preferences", provider: "Hotjar", purpose: "Remembers a visit." };
    expect(await saveCookieNote(owner, storeId, { ...note, category: "tasty" })).toMatchObject({ ok: false });
    expect(await saveCookieNote(owner, storeId, note)).toEqual({ ok: true });
    expect(await saveCookieNote(owner, storeId, { ...note, category: "statistics" })).toEqual({ ok: true });
    expect(await listCookieNotes(storeId)).toEqual([{ ...note, category: "statistics" }]);

    const after = await siteCookies(storeId, {});
    expect(after.categories).toEqual(["statistics", "marketing"]);
    expect(after.cookies.find((c) => c.name === "_hjSession_1")).toMatchObject({
      provider: "Hotjar",
      category: "statistics",
      days: 90,
      purpose: { en: "Remembers a visit." },
    });
    // Kaizen's own site has its own notes.
    expect(await listCookieNotes(null)).toEqual([]);
  });

  it("saves a store's own code, asked about and scanned where it is added (D61)", async () => {
    expect(await saveCustomCode(owner, storeId, { head: { code: "<meta name=a>", category: "sometimes" } })).toMatchObject({ ok: false });
    const saved = await saveCustomCode(owner, storeId, {
      head: { code: " <meta name=a> ", category: "necessary" },
      bodyStart: { code: "", category: "marketing" },
      bodyEnd: { code: "<script>1</script>", category: "preferences" },
    });
    expect(saved).toEqual({
      ok: true,
      code: { head: { code: "<meta name=a>", category: "necessary" }, bodyEnd: { code: "<script>1</script>", category: "preferences" } },
    });
    const [row] = await db().execute<Row>(sql`select custom_code from commerce.stores where id = ${storeId}::uuid`);
    expect(parseCustomCode(row.custom_code)).toEqual(saved.ok && saved.code);
    expect((await siteCookies(storeId, {}, saved.ok ? saved.code : {})).categories).toContain("preferences");

    // The demo with marketing code: scanned with consent for it only where the code is added, on its own host (P7).
    await db().execute(sql`
      update commerce.stores set custom_code = '{"bodyEnd":{"code":"<script>1</script>","category":"marketing"}}'::jsonb
      where id = ${demoId}::uuid
    `);
    try {
      // Earlier tests leave the demo findings of their own: the code adds marketing to what is asked.
      const version = async () => decodeConsent((await scanTarget(demoId))?.consent?.value)?.version ?? "";
      expect(await version()).not.toContain("marketing");
      vi.stubEnv("NEXT_PUBLIC_STORE_DOMAIN", "kaizenstores.com");
      const target = await scanTarget(demoId);
      expect(target?.origin).toMatch(/^https:\/\/[a-z0-9-]+\.kaizenstores\.com$/);
      expect(target?.starts[0]).toMatch(/^\/[a-z]{2}$/);
      expect(target?.within("/no/p/mug")).toBe(true);
      expect(await version()).toContain("marketing");
    } finally {
      vi.unstubAllEnvs();
      await db().execute(sql`update commerce.stores set custom_code = '{}'::jsonb where id = ${demoId}::uuid`);
    }
  });

  // The schedule's pick (step 0.23): other sites are marked scanned just now, so only the sites a case names are due.
  const otherSitesScanned = async (due: (string | null)[]) => {
    await db().execute(sql`delete from commerce.cookie_scans`);
    await db().execute(sql`
      insert into commerce.cookie_scans (store_id, status, started_at, finished_at)
      select s.id, 'done', now(), now() from commerce.stores s
      where s.status = 'active' and not s.starter and (s.is_template or s.setup_completed_at is not null)
        and exists (select 1 from commerce.markets m where m.store_id = s.id and m.active)
        and s.id <> all(${`{${due.filter(Boolean).join(",")}}`}::uuid[])
    `);
    if (!due.includes(null)) await db().execute(sql`insert into commerce.cookie_scans (store_id, status, started_at, finished_at) values (null, 'done', now(), now())`);
  };
  const failedAgo = (store: string | null, hours: number[]) =>
    db().execute(sql`
      insert into commerce.cookie_scans (store_id, status, created_at, started_at, finished_at, error)
      select ${store}::uuid, 'failed', now() - make_interval(hours => h), now() - make_interval(hours => h), now() - make_interval(hours => h), 'No browser here.'
      from unnest(${`{${hours.join(",")}}`}::int[]) as h
    `);
  const failedMinutesAgo = (store: string | null, minutes: number) =>
    db().execute(sql`
      insert into commerce.cookie_scans (store_id, status, created_at, finished_at)
      values (${store}::uuid, 'failed', now() - make_interval(mins => ${minutes}), now() - make_interval(mins => ${minutes}))
    `);
  const release = () => db().execute(sql`update commerce.cookie_scans set status = 'failed', finished_at = now() where status = 'running'`);

  it("backs a failing site off: an hour after one failure, a day from the third in a row", async () => {
    await otherSitesScanned([null]);
    await failedAgo(null, [4, 3, 2]);
    expect(await claimScan()).toBeNull();
    await db().execute(sql`update commerce.cookie_scans set created_at = created_at - interval '21 hours' where store_id is null`);
    expect(await claimScan()).toBeNull();
    await db().execute(sql`update commerce.cookie_scans set created_at = created_at - interval '3 hours' where store_id is null`);
    expect((await claimScan())?.storeId).toBeNull();
    await release();

    // One failure is tried again after an hour.
    await otherSitesScanned([null]);
    await failedMinutesAgo(null, 59);
    expect(await claimScan()).toBeNull();
    await db().execute(sql`update commerce.cookie_scans set created_at = now() - interval '61 minutes' where store_id is null`);
    expect((await claimScan())?.storeId).toBeNull();
    await release();

    // A scan that finished ends the run of failures: the next failure is an hour's wait again.
    await otherSitesScanned([null]);
    await failedAgo(null, [200, 199, 198]);
    await db().execute(sql`
      insert into commerce.cookie_scans (store_id, status, created_at, finished_at) values (null, 'done', now() - interval '190 hours', now() - interval '190 hours')
    `);
    await failedMinutesAgo(null, 61);
    expect((await claimScan())?.storeId).toBeNull();
    await release();
  });

  it("does not let a failing site go before a healthy one that is due", async () => {
    await otherSitesScanned([null, demoId]);
    // Kaizena Flow failed 2 hours ago (never scanned); the demo store was last scanned, and last tried, 8 days ago.
    await failedAgo(null, [2]);
    await db().execute(sql`
      insert into commerce.cookie_scans (store_id, status, created_at, finished_at)
      values (${demoId}::uuid, 'done', now() - interval '8 days', now() - interval '8 days')
    `);
    expect((await claimScan())?.storeId).toBe(demoId);
    expect((await claimScan())?.storeId).toBeNull();
    await db().execute(sql`delete from commerce.cookie_scans`);
  });
});
