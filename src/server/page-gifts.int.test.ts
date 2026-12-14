import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { gateRow } from "@/lib/content-lock-edits";
import { newPageContent, pageInput, type PageRow } from "@/lib/page-content";
import { giftCookieName, giftTokensOf, GIFTS_PER_PAGE } from "@/lib/page-gifts";

import type { Account } from "./auth";

/**
 * Gift links (D992, `docs/locked-content.md`): a gift opens one locked page of a store, or of Kaizena Flow's own site, to whoever follows its
 * link until it ends or is stopped. Following it keeps its token in the site's gift cookie and sends the reader on to the page, counted once
 * a follow while good; the page then opens, says when the gift ended, and the site declares the cookie while a gift works.
 */

vi.mock("server-only", () => ({}));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), connection: async () => {} }));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));
const jar = vi.hoisted(() => new Map<string, string>());
const jarApi = {
  get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
  getAll: () => [...jar].map(([name, value]) => ({ name, value })),
  set: (name: string, value: string) => void jar.set(name, value),
  delete: (name: string) => void jar.delete(name),
};
vi.mock("next/headers", () => ({ cookies: async () => jarApi, headers: async () => new Headers() }));

const gifts = await import("./page-gifts");
const { siteFacts } = await import("./site-facts");
const { GET } = await import("@/app/api/unlock/route");

type Row = Record<string, unknown>;

const run = Date.now().toString(36);
let storeId: string;
let storeSlug: string;
let account: Account;
let page: string;
let own: string;
let ids = 0;
const id = () => `${run}-${(ids += 1)}`;

const text = (words: string): PageRow => ({
  id: id(),
  type: "row",
  layout: "1",
  columns: [{ id: id(), blocks: [{ id: id(), type: "heading", text: words, level: 2 }] }],
});

/** A published article locked by email, a store's or (`owner` null) Kaizena Flow's own. */
async function article(owner: string | null, slug: string): Promise<string> {
  const parsed = pageInput.safeParse({ ...newPageContent(), title: slug, slug, rows: [text("The free start"), gateRow(id, "en"), text("The locked rest")] });
  if (!parsed.success) throw new Error(JSON.stringify(parsed.error.issues.slice(0, 3)));
  const json = JSON.stringify(parsed.data);
  const [row] = await db().execute<Row>(sql`
    insert into commerce.pages (store_id, type, slug, draft, published, published_at, first_published_at)
    values (${owner}::uuid, 'article', ${slug}, ${json}::jsonb, ${json}::jsonb, now(), now())
    returning id
  `);
  return String(row.id);
}

/** Follows a gift link as a browser would: the route's answer, with the cookie it left in the jar. */
const follow = (url: string) => GET(new Request(new URL(url, "http://localhost:3000")));

beforeAll(async () => {
  const slug = `gift-${run}`;
  const [access] = await db().execute<Row>(sql`
    insert into commerce.access_requests (email, name, store_name) values (${`${slug}@example.com`}, 'Test', 'Test') returning id
  `);
  const [store] = await db().execute<Row>(sql`select commerce.approve_access_request(${String(access.id)}::uuid, ${slug}, 'Test', null) as id`);
  storeId = String(store.id);
  storeSlug = slug;
  const [person] = await db().execute<Row>(sql`insert into commerce.accounts (email, name) values (${`giver-${run}@example.com`}, 'Kari') returning id`);
  account = { id: String(person.id) } as Account;
  page = await article(storeId, `gifted-${run}`);
  own = await article(null, `own-gifted-${run}`);
});

beforeEach(() => jar.clear());

afterAll(async () => {
  await db().execute(sql`delete from commerce.pages where id = ${own}::uuid`);
  await closeDb();
});

describe("gift links (D992)", () => {
  it("are declared by the site only while one works", async () => {
    expect((await siteFacts(storeId)).gifts).toBe(false);
    expect(await gifts.giftNow(storeId, page)).toBeNull();
  });

  it("open the page for whoever follows one, kept in the gift cookie, counted while good", async () => {
    const made = await gifts.makeGift(account, storeId, { id: page, type: "article" }, 30);
    if (!made.ok) throw new Error(made.problem);
    expect((await siteFacts(storeId)).gifts).toBe(true);
    const url = await gifts.giftLinkUrl(storeSlug, made.token);
    expect(url).toMatch(new RegExp(`/api/unlock\\?gift=${made.token}$`));
    const answer = await follow(url);
    expect(answer.status).toBe(303);
    expect(answer.headers.get("location")).toMatch(new RegExp(`/blog/gifted-${run}$`));
    expect(answer.headers.get("referrer-policy")).toBe("no-referrer");
    expect(giftTokensOf(jar.get(giftCookieName(storeId)))).toEqual([made.token]);
    expect(await gifts.giftNow(storeId, page)).toBe("open");
    // Another page of the store, and another store's cookie, are not this gift's.
    expect(await gifts.giftNow(storeId, own)).toBeNull();
    expect(await gifts.giftNow(null, page)).toBeNull();
    await follow(url);
    const [listed] = await gifts.listGifts(storeId, page);
    expect(listed).toMatchObject({ id: made.id, live: true, revokedAt: null, opens: 2, by: "Kari" });
  });

  it("say when they ended, open nothing once stopped and count no more", async () => {
    const made = await gifts.makeGift(account, storeId, { id: page, type: "article" }, 7);
    if (!made.ok) throw new Error(made.problem);
    await follow(await gifts.giftLinkUrl(storeSlug, made.token));
    expect(await gifts.stopGift(account, storeId, page, made.id)).toBe(true);
    expect(await gifts.stopGift(account, storeId, page, made.id)).toBe(false);
    expect(await gifts.giftNow(storeId, page)).toBe("ended");
    // Followed again it still sends the reader to the page, which says so, but is not counted.
    expect((await follow(await gifts.giftLinkUrl(storeSlug, made.token))).status).toBe(303);
    expect((await gifts.listGifts(storeId, page)).find((gift) => gift.id === made.id)).toMatchObject({ live: false, opens: 1 });
  });

  it("answer a wrong token with nothing, and keep nothing", async () => {
    expect((await follow(`/api/unlock?gift=gf_${"x".repeat(43)}`)).status).toBe(404);
    expect((await follow("/api/unlock?gift=nothing")).status).toBe(404);
    expect(jar.size).toBe(0);
  });

  it("are made only for the site's own pages, and only so many at once", async () => {
    expect(await gifts.makeGift(account, null, { id: page, type: "article" }, 30)).toEqual({ ok: false, problem: "missing" });
    expect(await gifts.makeGift(account, storeId, { id: page, type: "page" }, 30)).toEqual({ ok: false, problem: "missing" });
    expect(await gifts.makeGift(account, storeId, { id: page, type: "article" }, 400)).toEqual({ ok: false, problem: "missing" });
    const live = (await gifts.listGifts(storeId, page)).filter((gift) => gift.live).length;
    for (let n = live; n < GIFTS_PER_PAGE; n++) expect((await gifts.makeGift(account, storeId, { id: page, type: "article" }, 7)).ok).toBe(true);
    expect(await gifts.makeGift(account, storeId, { id: page, type: "article" }, 7)).toEqual({ ok: false, problem: "too_many" });
  });

  it("work for Kaizena Flow's own pages too", async () => {
    const made = await gifts.makeGift(account, null, { id: own, type: "article" }, 365);
    if (!made.ok) throw new Error(made.problem);
    expect((await siteFacts(null)).gifts).toBe(true);
    const answer = await follow(await gifts.giftLinkUrl(null, made.token));
    expect(answer.headers.get("location")).toMatch(new RegExp(`/blog/own-gifted-${run}$`));
    expect(await gifts.giftNow(null, own)).toBe("open");
    expect(await gifts.stopGift(account, storeId, own, made.id)).toBe(false);
    expect(await gifts.stopGift(account, null, own, made.id)).toBe(true);
  });
});
