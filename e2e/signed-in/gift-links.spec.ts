import { expect, test } from "@playwright/test";

import { testDb } from "../db";

import { E2E_STORE, OWNER } from "./accounts";

/**
 * Gift links (D992): the owner makes a gift link in a locked page's *Who may read it* card and copies it; a reader who is not signed in
 * follows it and reads the page whole under a line saying it is a gift, the list says it was followed once, and once the owner stops it the
 * reader meets the lock with a line saying the gift has ended. The rules (the token, the cookie, the counts, Kaizena Flow's own pages) are
 * `src/server/page-gifts.int.test.ts`'s.
 */
test.use({ storageState: OWNER.state, viewport: { width: 1600, height: 1000 } });

const SLUG = `gave-${Date.now().toString(36)}`;
let pageId = "";

const heading = (id: string, text: string) => ({ id: `row-${id}`, type: "row", layout: "1", columns: [{ id: `col-${id}`, blocks: [{ id: `head-${id}`, type: "heading", text, level: 2 }] }] });

test.beforeAll(async () => {
  const sql = testDb();
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${E2E_STORE}`;
    const content = {
      title: "Gave",
      slug: SLUG,
      thumbnail: null,
      seo: { title: "", description: "" },
      searchEngines: true,
      aiAssistants: true,
      categories: [],
      tags: [],
      rows: [
        heading("open-1", "Why bread rises"),
        heading("open-2", "The starter"),
        {
          id: "row-gate",
          type: "row",
          layout: "1",
          gate: { keys: ["email"] },
          columns: [{ id: "col-gate", blocks: [{ id: "head-gate", type: "heading", text: "Keep reading, free", level: 2 }, { id: "unlock-gate", type: "unlock" }] }],
        },
        heading("locked", "The bake itself"),
      ],
    };
    const [row] = await sql`
      insert into commerce.pages (store_id, type, slug, draft, published, published_at, first_published_at)
      values (${store.id}, 'page', ${SLUG}, ${sql.json(content)}, ${sql.json(content)}, now(), now())
      returning id
    `;
    pageId = String(row.id);
  } finally {
    await sql.end();
  }
});

test.afterAll(async () => {
  const sql = testDb();
  try {
    await sql`delete from commerce.pages where id = ${pageId}`;
  } finally {
    await sql.end();
  }
});

test("a gift link made in the builder opens the locked page to a reader, until it is stopped", async ({ page, browser }) => {
  await page.goto(`/admin/${E2E_STORE}/pages/${pageId}`);
  const gifts = page.locator("[data-page-lock] [data-gift-links]");
  await expect(gifts).toBeVisible({ timeout: 30_000 });
  await expect(gifts).toContainText("No gift links yet.");
  await gifts.getByRole("button", { name: "Make a gift link" }).click();
  await expect(gifts.getByRole("status")).toHaveText("The gift link is made. Copy it now: it is shown only this once.");
  const link = await gifts.locator("[data-made-gift]").inputValue();
  expect(link).toMatch(/\/api\/unlock\?gift=gf_[A-Za-z0-9_-]{43}$/);
  await expect(gifts.locator("[data-gift-row]")).toHaveCount(1);
  await expect(gifts.locator("[data-gift-row]")).toContainText("Not followed yet");

  // A reader who is not signed in follows it and lands on the page, open.
  const reader = await browser.newContext();
  try {
    const tab = await reader.newPage();
    await tab.goto(link);
    await expect(tab).toHaveURL(new RegExp(`/${SLUG}$`));
    // The test store's pages are in Norwegian (`nb-lock.ts`).
    await expect(tab.locator("[data-gift]")).toHaveText("En gave: denne siden er åpen for deg.");
    await expect(tab.getByRole("heading", { name: "The bake itself" })).toBeVisible();

    // The owner sees it followed once, and stops it.
    await page.reload();
    const row = page.locator("[data-page-lock] [data-gift-row]");
    await expect(row).toContainText("Followed once", { timeout: 30_000 });
    await row.getByRole("button", { name: "Stop" }).click();
    await expect(page.locator("[data-page-lock] [data-gift-links]").getByRole("status")).toHaveText("The gift link is stopped: it opens nothing now.");
    await expect(row).toContainText("Stopped");

    // The reader meets the lock, told the gift has ended.
    await tab.reload();
    await expect(tab.locator("[data-gift]")).toHaveText("Gavelenken til denne siden er utløpt.");
    await expect(tab.getByRole("heading", { name: "Keep reading, free" })).toBeVisible();
    await expect(tab.getByRole("heading", { name: "The bake itself" })).toHaveCount(0);
  } finally {
    await reader.close();
  }
});
