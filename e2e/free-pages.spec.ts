import { randomUUID } from "node:crypto";

import { expect, test, type BrowserContext } from "@playwright/test";
import type postgres from "postgres";

import { storePageRows, testDb } from "./db";

/**
 * Free pages a month (D990, `docs/locked-content.md`): a lock that lets readers open one page free a month. A visitor who has not allowed
 * preference cookies meets the lock. One who has reads the first locked page whole, under a line saying it was their last free one, and the
 * page is kept and counted once; the next locked page is the lock with a line saying the month's free pages are read; the first stays open.
 */

type Json = postgres.JSONValue;
const doc = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
const text = (id: string, words: string): Json => ({ id: `r-${id}`, type: "row", layout: "1", columns: [{ id: `c-${id}`, blocks: [{ id: `b-${id}`, type: "richText", doc: doc(words) }] }] });

const FREE = "Everyone reads the start of this column";
const GATE = "Keep reading, free";
const LOCKED = "The locked half of the column, opened free";
const rows = (tag: string): Json[] => [
  text(`free-${tag}`, FREE),
  {
    id: `r-gate-${tag}`,
    type: "row",
    layout: "1",
    gate: { keys: ["email"], free: 1 },
    columns: [{ id: `c-gate-${tag}`, blocks: [{ id: `b-heading-${tag}`, type: "heading", text: GATE, level: 2 }, { id: `b-unlock-${tag}`, type: "unlock" }] }],
  },
  text(`locked-${tag}`, `${LOCKED} (${tag})`),
];

let first = "";
let second = "";
let storeId = "";
let firstId = "";

test.beforeAll(async () => {
  first = await storePageRows("free", rows("one"));
  const slug = first.split("/")[2];
  second = `/s/${slug}/andre`;
  const sql = testDb();
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${slug}`;
    storeId = String(store.id);
    const [page] = await sql`select id, published from commerce.pages where store_id = ${storeId} and slug = 'side'`;
    firstId = String(page.id);
    const content = { ...(page.published as Record<string, Json>), slug: "andre", rows: rows("two") } as Json;
    await sql`
      insert into commerce.pages (store_id, slug, draft, published, published_at)
      values (${storeId}, 'andre', ${sql.json(content)}, ${sql.json(content)}, now())`;
  } finally {
    await sql.end();
  }
});

const site = `http://localhost:${process.env.PORT ?? 3000}`;
/** The site's consent cookie with preferences allowed, or not, as the banner writes it (D58). */
const consent = (preferences: boolean) => ({ name: `consent_${storeId}`, value: `1.${randomUUID()}.none.${preferences ? 1 : 0}00`, url: site, sameSite: "Lax" as const });

async function freeReads(): Promise<number> {
  const sql = testDb();
  try {
    const [row] = await sql`select coalesce(sum(free_reads), 0)::int as n from commerce.page_unlocks where page_id = ${firstId}`;
    return Number(row.n);
  } finally {
    await sql.end();
  }
}

async function page(context: BrowserContext, path: string) {
  const tab = await context.newPage();
  await tab.goto(path);
  await tab.waitForLoadState("load");
  await expect(tab.locator('div[hidden][id^="S:"]')).toHaveCount(0);
  return tab;
}

test("a visitor who has not allowed preference cookies meets the lock", async ({ context }) => {
  await context.addCookies([consent(false)]);
  const tab = await page(context, first);
  await expect(tab.getByText(GATE)).toBeVisible();
  await expect(tab.getByText(LOCKED, { exact: false })).toHaveCount(0);
  await expect(tab.locator("[data-free-read]")).toHaveCount(0);
});

test("a reader who allowed them opens one page free a month, kept once, and then meets the lock", async ({ context }) => {
  await context.addCookies([consent(true)]);
  const kept = context.waitForEvent("response", (response) => response.url().endsWith("/api/unlock") && response.request().method() === "POST");
  const one = await page(context, first);
  await expect(one.getByText(`${LOCKED} (one)`)).toBeVisible();
  await expect(one.locator("[data-free-read]")).toHaveText(/Your last free page this month|Din siste gratis side denne måneden/);
  expect((await kept).status()).toBe(204);
  await expect.poll(async () => (await context.cookies()).some((c) => c.name === `kaizen_free_${storeId}`)).toBe(true);
  expect(await freeReads()).toBe(1);

  const two = await page(context, second);
  await expect(two.getByText(GATE)).toBeVisible();
  await expect(two.getByText(`${LOCKED} (two)`)).toHaveCount(0);
  await expect(two.locator("[data-free-read]")).toHaveText(/You have read your free pages this month|Du har lest dine gratis sider denne måneden/);

  const again = await page(context, first);
  await expect(again.getByText(`${LOCKED} (one)`)).toBeVisible();
  await expect(again.locator("[data-free-read]")).toHaveText(/You opened this page free this month|Du åpnet denne siden gratis denne måneden/);
  expect(await freeReads()).toBe(1);
});
