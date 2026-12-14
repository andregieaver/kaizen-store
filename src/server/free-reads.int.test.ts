import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { gateRow, withFreeReads } from "@/lib/content-lock-edits";
import { consentCookieName, encodeConsent, NO_CONSENT } from "@/lib/cookie-consent";
import { decodeFreeReads, freeReadMonth, freeReadsCookieName, pageMark } from "@/lib/free-reads";
import { newPageContent, pageInput, type PageRow } from "@/lib/page-content";

/**
 * Free pages a month (D990, `docs/locked-content.md`): a lock with free pages opens to a reader without its key who allowed preference
 * cookies, while the month has room; the page is kept in the site's free pages cookie and counted once, the results say so, and the site
 * declares the cookie while such a lock is published.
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

const { recordFreeRead } = await import("./content-unlock");
const { freeReadNow } = await import("./free-reads");
const { lockResults } = await import("./lock-results");
const { siteFacts } = await import("./site-facts");
const { getOpenStore } = await import("./stores");

type Row = Record<string, unknown>;

const run = Date.now().toString(36);
let storeId: string;
let storeSlug: string;
const pages: Record<"one" | "two" | "three" | "plain", string> = { one: "", two: "", three: "", plain: "" };
let ids = 0;
const id = () => `${run}-${(ids += 1)}`;

const text = (words: string): PageRow => ({
  id: id(),
  type: "row",
  layout: "1",
  columns: [{ id: id(), blocks: [{ id: id(), type: "heading", text: words, level: 2 }] }],
});

/** A published article locked by email, with `free` pages a month or none. */
async function article(slug: string, free: number | null): Promise<string> {
  const rows = withFreeReads([text("The free start"), gateRow(id, "en"), text("The locked rest")], free);
  const parsed = pageInput.safeParse({ ...newPageContent(), title: slug, slug, rows });
  if (!parsed.success) throw new Error(JSON.stringify(parsed.error.issues.slice(0, 3)));
  const json = JSON.stringify(parsed.data);
  const [row] = await db().execute<Row>(sql`
    insert into commerce.pages (store_id, type, slug, draft, published, published_at, first_published_at)
    values (${storeId}::uuid, 'article', ${slug}, ${json}::jsonb, ${json}::jsonb, now(), now())
    returning id
  `);
  return String(row.id);
}

async function counted(pageId: string): Promise<{ unlocks: number; free: number }> {
  const [row] = await db().execute<Row>(sql`
    select coalesce(sum(unlocks), 0)::int as unlocks, coalesce(sum(free_reads), 0)::int as free from commerce.page_unlocks where page_id = ${pageId}::uuid
  `);
  return { unlocks: Number(row.unlocks), free: Number(row.free) };
}

const allow = (preferences: boolean) =>
  jar.set(consentCookieName(storeId), encodeConsent({ visitor: randomUUID(), version: "", choices: { ...NO_CONSENT, preferences } }));
const keep = (page: string) => recordFreeRead({ free: true, store: storeId, page }, jarApi, false);

beforeAll(async () => {
  const slug = `free-${run}`;
  const [access] = await db().execute<Row>(sql`
    insert into commerce.access_requests (email, name, store_name) values (${`${slug}@example.com`}, 'Test', 'Test') returning id
  `);
  const [store] = await db().execute<Row>(sql`select commerce.approve_access_request(${String(access.id)}::uuid, ${slug}, 'Test', null) as id`);
  storeId = String(store.id);
  storeSlug = slug;
  pages.plain = await article(`plain-${run}`, null);
});

beforeEach(() => jar.clear());

afterAll(async () => {
  await closeDb();
});

describe("free pages a month (D990)", () => {
  it("is declared by the site only while a published lock has free pages", async () => {
    expect((await siteFacts(storeId)).freeReads).toBe(false);
    pages.one = await article(`one-${run}`, 2);
    pages.two = await article(`two-${run}`, 2);
    pages.three = await article(`three-${run}`, 2);
    expect((await siteFacts(storeId)).freeReads).toBe(true);
  });

  it("opens nothing and keeps nothing for a reader who has not allowed preference cookies", async () => {
    expect(await freeReadNow({ owner: storeId, pageId: pages.one }, { keys: ["email"], free: 2 })).toEqual({ open: false, used: 0 });
    allow(false);
    expect(await keep(pages.one)).toBe(403);
    expect(jar.has(freeReadsCookieName(storeId))).toBe(false);
    expect(await counted(pages.one)).toEqual({ unlocks: 0, free: 0 });
  });

  it("keeps and counts each page once while the month has room, then refuses", async () => {
    allow(true);
    expect(await freeReadNow({ owner: storeId, pageId: pages.one }, { keys: ["email"], free: 2 })).toEqual({ open: true, counts: true, left: 1 });
    expect(await keep(pages.one)).toBe(204);
    expect(await keep(pages.one)).toBe(204);
    expect(await keep(pages.two)).toBe(204);
    expect(decodeFreeReads(jar.get(freeReadsCookieName(storeId)), freeReadMonth(new Date()))).toEqual([pageMark(pages.one), pageMark(pages.two)]);
    expect(await counted(pages.one)).toEqual({ unlocks: 0, free: 1 });
    expect(await counted(pages.two)).toEqual({ unlocks: 0, free: 1 });
    expect(await keep(pages.three)).toBe(409);
    expect(await counted(pages.three)).toEqual({ unlocks: 0, free: 0 });
    expect(await freeReadNow({ owner: storeId, pageId: pages.three }, { keys: ["email"], free: 2 })).toEqual({ open: false, used: 2 });
    // A page opened free this month stays open.
    expect(await freeReadNow({ owner: storeId, pageId: pages.one }, { keys: ["email"], free: 2 })).toEqual({ open: true, counts: false, left: 0 });
  });

  it("keeps nothing for a page whose lock has no free pages, or a page of another store", async () => {
    allow(true);
    expect(await keep(pages.plain)).toBe(404);
    expect(await recordFreeRead({ free: true, store: randomUUID(), page: pages.one }, jarApi, false)).toBe(404);
    expect(jar.has(freeReadsCookieName(storeId))).toBe(false);
  });

  it("is in the page's results", async () => {
    const results = await lockResults(null, "article", [pages.one]).catch(() => ({}));
    expect(results).toEqual({});
    const mine = await lockResults((await getOpenStore(storeSlug))!, "article", [pages.one, pages.plain]);
    expect(mine[pages.one]).toMatchObject({ kind: "email", opened: 0, free: 1 });
    expect(mine[pages.plain]).toMatchObject({ kind: "email", opened: 0, free: 0 });
  });
});
