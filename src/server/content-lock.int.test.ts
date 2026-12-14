import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { gateRow } from "@/lib/content-lock";
import { t } from "@/lib/i18n";
import { newPageContent, pageInput, type PageRow } from "@/lib/page-content";

/**
 * Locked content (D974, `docs/locked-content.md`): who holds the email key (a signed-in customer whose email is proven, never a guest or
 * an unproven account), opening a lock by the store's sign-in code, the newsletter consent kept only when ticked and offered, the counts,
 * the derived `lock_keys` and the published locked pages that keep customer accounts on.
 */

vi.mock("server-only", () => ({}));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), connection: async () => {} }));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
  headers: async () => new Headers(),
}));
// The code email is not sent: the code is read from what would have been.
const sent = vi.hoisted(() => [] as string[]);
vi.mock("./shopper-emails", () => ({
  sendSignInCode: async (_store: string, _market: string, _locale: string, _to: string, code: string) => {
    sent.push(code);
    return null;
  },
}));

const { holdsKey } = await import("./content-lock");
const { unlockStep } = await import("./content-unlock");
const { startSession } = await import("./customers");

type Row = Record<string, unknown>;

const run = Date.now().toString(36);
let storeId: string;
let lockedId: string;
let openId: string;
let ids = 0;
const id = () => `${run}-${(ids += 1)}`;

const text = (words: string): PageRow => ({
  id: id(),
  type: "row",
  layout: "1",
  columns: [{ id: id(), blocks: [{ id: id(), type: "heading", text: words, level: 2 }] }],
});

async function page(slug: string, rows: PageRow[]): Promise<string> {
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

/** The unlocks counted for a page, all days together. */
async function unlocks(pageId: string): Promise<number> {
  const [row] = await db().execute<Row>(sql`select coalesce(sum(unlocks), 0)::int as n from commerce.page_unlocks where page_id = ${pageId}::uuid`);
  return Number(row.n);
}

const request = (step: "email" | "code", more: Record<string, unknown> = {}) => ({
  store: storeId,
  market: null,
  page: lockedId,
  step,
  email: `reader-${run}@example.com`,
  ...more,
});

beforeAll(async () => {
  const slug = `lock-${run}`;
  const [access] = await db().execute<Row>(sql`
    insert into commerce.access_requests (email, name, store_name) values (${`${slug}@example.com`}, 'Test', 'Test') returning id
  `);
  const [store] = await db().execute<Row>(sql`select commerce.approve_access_request(${String(access.id)}::uuid, ${slug}, 'Test', null) as id`);
  storeId = String(store.id);
  lockedId = await page(`locked-${run}`, [text("The free start"), gateRow(id, "nb-NO"), text("The locked rest")]);
  openId = await page(`open-${run}`, [text("All free")]);
});

beforeEach(() => {
  jar.clear();
  sent.length = 0;
});

afterAll(async () => {
  await closeDb();
});

describe("a locked page (D974)", () => {
  it("is known to the database by its derived keys", async () => {
    const rows = await db().execute<Row>(sql`select id, lock_keys from commerce.pages where id in (${lockedId}::uuid, ${openId}::uuid)`);
    const keys = Object.fromEntries(rows.map((row) => [String(row.id), row.lock_keys]));
    expect(keys[lockedId]).toEqual(["email"]);
    expect(keys[openId]).toBeNull();
    const [count] = await db().execute<Row>(sql`select count(*)::int as n from commerce.pages where store_id = ${storeId}::uuid and lock_keys is not null`);
    expect(count.n).toBe(1);
  });

  it("is closed to a guest and to a customer whose email is not proven", async () => {
    expect(await holdsKey({ owner: storeId }, ["email"])).toBe(false);
    const [unproven] = await db().execute<Row>(sql`
      insert into commerce.customers (store_id, email) values (${storeId}::uuid, ${`unproven-${run}@example.com`}) returning id
    `);
    await startSession(storeId, String(unproven.id), { verified: false });
    expect(await holdsKey({ owner: storeId }, ["email"])).toBe(false);
  });

  it("opens with the code sent to the reader's email, and keeps the newsletter only when ticked", async () => {
    const asked = await unlockStep(request("email"));
    expect(asked.status).toBe(200);
    expect(asked.answer).toMatchObject({ step: "code" });
    expect(sent).toHaveLength(1);

    const wrong = await unlockStep(request("code", { code: sent[0] === "000000" ? "111111" : "000000" }));
    expect(wrong.status).toBe(400);
    expect(await holdsKey({ owner: storeId }, ["email"])).toBe(false);

    const opened = await unlockStep(request("code", { code: sent[0], news: true }));
    expect(opened).toEqual({ status: 200, answer: { step: "open" } });
    expect(await holdsKey({ owner: storeId }, ["email"])).toBe(true);

    const [subscriber] = await db().execute<Row>(sql`
      select status, source, consent_text from commerce.marketing_subscribers
      where store_id = ${storeId}::uuid and lower(email) = ${`reader-${run}@example.com`}
    `);
    expect(subscriber).toMatchObject({ status: "subscribed", source: "form" });
    expect(subscriber.consent_text).toBe(t("nb").news.consent("Test"));
    expect(await unlocks(lockedId)).toBe(1);
  });

  it("subscribes nobody who left the newsletter box unticked", async () => {
    const email = `quiet-${run}@example.com`;
    await unlockStep(request("email", { email }));
    const opened = await unlockStep(request("code", { email, code: sent[0] }));
    expect(opened.answer).toEqual({ step: "open" });
    const subscribers = await db().execute<Row>(sql`
      select 1 from commerce.marketing_subscribers where store_id = ${storeId}::uuid and lower(email) = ${email}
    `);
    expect(subscribers).toHaveLength(0);
    expect(await unlocks(lockedId)).toBe(2);
  });

  it("opens nothing on a page that is not locked, another store's or no page at all", async () => {
    expect((await unlockStep(request("email", { page: openId }))).status).toBe(404);
    expect((await unlockStep(request("email", { page: randomUUID() }))).status).toBe(404);
    expect((await unlockStep(request("email", { store: null }))).status).toBe(404);
    expect(sent).toHaveLength(0);
  });
});
