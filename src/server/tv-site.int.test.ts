import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { addDays, todayIn } from "@/lib/analytics-period";
import { isSiteFigures } from "@/lib/tv-board";

import { makeStore } from "./trust-fixtures";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {} }));

const { siteBoardFigures } = await import("./tv-site");
const { tvAnswer } = await import("./tv-answer");
const { getStore } = await import("./stores");
const { ensurePipeline } = await import("./deals");
const tv = await import("./tv-screens");

/**
 * A website's TV board (D1023) on Postgres: a store without a shop gets a board of its own, in counts: today's visitors and those who read
 * on, the enquiries its forms took, a new contact or a deal won as the flow's last step, the pages visitors landed on or the deals, today's
 * visitors by channel, and a feed that never names a person. A link to the board answers it, where it answered nothing before.
 */

type Made = Awaited<ReturnType<typeof makeStore>>;
let site: Made;
const zone = "Europe/Oslo";

async function storeOf(made: Made) {
  return (await getStore(made.slug))!;
}

async function visit(storeId: string, day: string, visitor: string, extra: { channel?: string; campaign?: string; landing?: string; pages?: number; enquiry?: boolean; at?: string } = {}) {
  const at = extra.at ?? new Date().toISOString();
  await db().execute(sql`
    insert into commerce.visits (store_id, day, visitor, market_code, device, channel, campaign, landing_path, page_views, enquiry_at, first_seen, last_seen)
    values (${storeId}::uuid, ${day}::date, ${visitor}, 'NO', 'desktop', ${extra.channel ?? "direct"}, ${extra.campaign ?? ""}, ${extra.landing ?? "/"},
      ${extra.pages ?? 1}, ${extra.enquiry ? at : null}::timestamptz, ${at}::timestamptz, ${at}::timestamptz)
  `);
}

beforeAll(async () => {
  site = await makeStore("tv-site");
  await db().execute(sql`update commerce.stores set features = '{languages}', visit_counting = true, time_zone = ${zone} where id = ${site.id}::uuid`);
});

afterAll(async () => {
  await closeDb();
});

describe("a website's board (D1023)", () => {
  it("counts today's visitors, who read on and got in touch, and never names anyone", async () => {
    const today = todayIn(new Date(), zone);
    await visit(site.id, today, "a".repeat(24), { channel: "organic_search", landing: "/about", pages: 3 });
    await visit(site.id, today, "b".repeat(24), { channel: "organic_search", landing: "/about", enquiry: true });
    await visit(site.id, today, "c".repeat(24), { channel: "paid_social", campaign: "Winter", landing: "/" });
    await visit(site.id, addDays(today, -1), "d".repeat(24), { at: new Date(Date.now() - 86_400_000).toISOString() });
    await db().execute(sql`
      insert into commerce.form_submissions (store_id, block_id, kind, visitor, status, email, path, locale)
      values (${site.id}::uuid, 'contact', 'message', ${"e".repeat(24)}, 'sent', null, '/contact', 'en'),
        (${site.id}::uuid, 'news', 'subscription', ${"f".repeat(24)}, 'pending', 'someone@example.com', '/', 'en')
    `);
    await db().execute(sql`insert into commerce.customers (store_id, email, name) values (${site.id}::uuid, 'kari.site@example.com', 'Kari Site')`);

    const figures = await siteBoardFigures(await storeOf(site));
    expect(figures).toMatchObject({ kind: "site", counting: true, today, last: "contacts", visitorsNow: 3 });
    expect(figures.day.visitors).toBe(3);
    expect(figures.steps).toEqual({ visitors: 3, readOn: 1, joined: 0, asked: 1, last: 1 });
    // Yesterday's visitor is in the week (when it began this week), the month (when this month) and the year.
    expect(figures.year.minor).toBe(today.slice(0, 4) === addDays(today, -1).slice(0, 4) ? 4 : 3);
    expect(figures.work).toEqual({ kind: "pages", pages: [{ path: "/about", visitors: 2 }, { path: "/", visitors: 1 }] });
    expect(figures.race.map((r) => [r.channel, r.campaign, r.visitors, r.enquiries])).toEqual([
      ["organic_search", "", 2, 1],
      ["paid_social", "Winter", 1, 0],
    ]);
    // A newsletter sign-up is no enquiry; a message is, by its page.
    expect(figures.feed).toEqual([expect.objectContaining({ kind: "asked", form: "message", path: "/contact" })]);
    const shown = JSON.stringify(figures);
    for (const secret of ["Kari", "kari.site@example.com", "someone@example.com"]) expect(shown).not.toContain(secret);
  });

  it("ends the flow with a deal won when Deals is on, and shows the deals in counts, never their titles", async () => {
    const deals = await makeStore("tv-site-deals");
    await db().execute(sql`update commerce.stores set features = '{sales}', visit_counting = false, time_zone = ${zone} where id = ${deals.id}::uuid`);
    const [pipeline] = await ensurePipeline(deals.id, { name: "Sales", stages: [{ name: "New" }] });
    for (const title of ["Secret deal one", "Secret deal two", "Secret deal three"]) {
      await db().execute(sql`
        insert into commerce.deals (store_id, title, pipeline_id, stage_id, currency)
        values (${deals.id}::uuid, ${title}, ${pipeline.id}::uuid, ${pipeline.stages[0].id}::uuid, 'NOK')
      `);
    }
    await db().execute(sql`update commerce.deals set status = 'won', closed_at = now(), closed_via = 'person' where store_id = ${deals.id}::uuid and title = 'Secret deal one'`);
    await db().execute(sql`update commerce.deals set status = 'lost', closed_at = now(), closed_via = 'person' where store_id = ${deals.id}::uuid and title = 'Secret deal two'`);

    const figures = await siteBoardFigures(await storeOf(deals));
    expect(figures).toMatchObject({ counting: false, visitorsNow: null, last: "won", race: [] });
    expect(figures.day.visitors).toBeNull();
    expect(figures.steps).toMatchObject({ visitors: null, readOn: null, last: 1 });
    expect(figures.work).toEqual({ kind: "deals", open: 1, wonToday: 1, wonMonth: 1, lostMonth: 1 });
    expect(figures.feed.map((e) => e.kind)).toEqual(["won"]);
    expect(JSON.stringify(figures)).not.toContain("Secret deal");
  });

  it("answers a link to a store without a shop with its board, where it answered nothing before", async () => {
    const made = await tv.makeLink({ kind: "store", storeId: site.id, accountId: site.account.id }, { theme: "ink", lang: "en", name: "" }, "Link");
    if (!made.ok) throw new Error("no link");
    const token = (await tv.listScreens(site.id)).find((s) => s.id === made.id)!.link!;
    const reply = await tvAnswer({ secret: undefined, link: token, store: null, theme: undefined });
    expect(reply.status).toBe(200);
    expect(reply.answer.state).toBe("board");
    if (reply.answer.state !== "board") return;
    expect(isSiteFigures(reply.answer.figures)).toBe(true);

    // A closed store's board shows nothing.
    await db().execute(sql`update commerce.stores set status = 'closed', closed_at = now() where id = ${site.id}::uuid`);
    expect((await tvAnswer({ secret: undefined, link: token, store: null, theme: undefined })).answer).toEqual({ state: "off" });
  });
});
