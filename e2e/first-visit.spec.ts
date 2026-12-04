import { expect, test } from "@playwright/test";

import { testDb, testStore } from "./db";

/**
 * A first visit (D933): a store's page shows one line to a visitor's first visit and another to a return, by Display's *First visit*
 * condition. The page asking is what brings the banner (preferences); before a choice nothing is known and neither line is drawn; once the
 * visitor allows preferences the keeper writes when the browser last opened a page, and a page opened after a visit's gap is a return.
 * Refusing preferences keeps nothing.
 */

type Json = Record<string, unknown>;
const doc = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
const line = (id: string, words: string, value: boolean): Json => ({
  id,
  type: "richText",
  doc: doc(words),
  visibility: { show: { rules: [[{ fact: "firstVisit", op: "is", value }]] } },
});

const FIRST = "Welcome: ten percent off your first order";
const BACK = "Good to see you again";

let slug = "";
let storeId = "";

test.beforeAll(async () => {
  ({ slug, id: storeId } = await testStore("first-visit"));
  const content = {
    title: "Velkommen",
    slug: "velkommen",
    thumbnail: null,
    seo: { title: "", description: "" },
    searchEngines: true,
    aiAssistants: true,
    categories: [],
    tags: [],
    rows: [{ id: "r", type: "row", layout: "1", columns: [{ id: "c", blocks: [line("b-first", FIRST, true), line("b-back", BACK, false)] }] }],
  };
  const sql = testDb();
  try {
    await sql`
      insert into commerce.pages (store_id, slug, draft, published, published_at)
      values (${storeId}, 'velkommen', ${sql.json(content as never)}, ${sql.json(content as never)}, now())`;
  } finally {
    await sql.end();
  }
});

const visitCookie = () => `kaizen_visit_${storeId}`;

test("unknown until preferences are allowed, then the first visit, and a return after half an hour without a page", async ({ page, context }) => {
  const address = `/s/${slug}/no/velkommen`;
  await page.goto(address);
  // The page asks about a first visit, so the site asks about preferences; before a choice neither line is in the page.
  const banner = page.getByRole("region", { name: "Vi bruker informasjonskapsler" });
  await expect(banner).toBeVisible();
  await expect(page.getByText(FIRST)).toHaveCount(0);
  await expect(page.getByText(BACK)).toHaveCount(0);

  await banner.getByRole("button", { name: "Godta alle" }).click();
  await expect(banner).toBeHidden();
  await expect.poll(async () => (await context.cookies()).find((c) => c.name === visitCookie())?.value ?? "").toMatch(/^\d+\.0$/);

  // The next page view is in the first visit.
  await page.reload();
  await expect(page.getByText(FIRST)).toBeVisible();
  await expect(page.getByText(BACK)).toHaveCount(0);

  // Its last page two hours ago: this one is a return, and the cookie says so from now on.
  const cookie = (await context.cookies()).find((c) => c.name === visitCookie())!;
  const twoHoursAgo = Math.floor(Date.now() / 60_000) - 120;
  await context.addCookies([{ ...cookie, value: `${twoHoursAgo}.0` }]);
  await page.reload();
  await expect(page.getByText(BACK)).toBeVisible();
  await expect(page.getByText(FIRST)).toHaveCount(0);
  await expect.poll(async () => (await context.cookies()).find((c) => c.name === visitCookie())?.value ?? "").toMatch(/^\d+\.1$/);
});

test("refusing keeps nothing, and neither line is shown", async ({ page, context }) => {
  await page.goto(`/s/${slug}/no/velkommen`);
  const banner = page.getByRole("region", { name: "Vi bruker informasjonskapsler" });
  await banner.getByRole("button", { name: "Avslå alle" }).click();
  await expect(banner).toBeHidden();
  await page.reload();
  await page.waitForTimeout(1500);
  expect((await context.cookies()).some((c) => c.name === visitCookie())).toBe(false);
  await expect(page.getByText(FIRST)).toHaveCount(0);
  await expect(page.getByText(BACK)).toHaveCount(0);
});
