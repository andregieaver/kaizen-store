import { expect, test } from "@playwright/test";

import { testDb } from "../db";

import { E2E_STORE, OWNER } from "./accounts";

/**
 * What a lock brought in (D988): a published page locked for email, opened by readers on two days of the last 30 and once before, says
 * "Free with email · 5 opened in 30 days" in the Pages list and in its *Who may read it* card in the builder. The counting itself (the 30
 * days, a paid page's sales and refunds, a lock only in a draft) is `src/server/lock-results.int.test.ts`'s.
 */
test.use({ storageState: OWNER.state, viewport: { width: 1600, height: 1000 } });

const SLUG = `laest-${Date.now().toString(36)}`;
const LINE = "Free with email · 5 opened in 30 days";
let pageId = "";

const heading = (id: string, text: string) => ({ id: `row-${id}`, type: "row", layout: "1", columns: [{ id: `col-${id}`, blocks: [{ id: `head-${id}`, type: "heading", text, level: 2 }] }] });

test.beforeAll(async () => {
  const sql = testDb();
  try {
    const [store] = await sql`select id, time_zone from commerce.stores where slug = ${E2E_STORE}`;
    const content = {
      title: "Laest",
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
        heading("locked", "The bake"),
      ],
    };
    const [row] = await sql`
      insert into commerce.pages (store_id, type, slug, draft, published, published_at, first_published_at)
      values (${store.id}, 'page', ${SLUG}, ${sql.json(content)}, ${sql.json(content)}, now(), now())
      returning id
    `;
    pageId = String(row.id);
    const today = sql`(now() at time zone ${String(store.time_zone)})::date`;
    await sql`
      insert into commerce.page_unlocks (page_id, store_id, day, unlocks)
      values (${pageId}, ${store.id}, ${today}, 3), (${pageId}, ${store.id}, ${today} - 12, 2), (${pageId}, ${store.id}, ${today} - 40, 9)
    `;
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

test("a locked page's last 30 days are in the Pages list and in its Who may read it card", async ({ page }) => {
  await page.goto(`/admin/${E2E_STORE}/pages`);
  const card = page.locator("li").filter({ hasText: "Laest" }).first();
  await expect(card.locator("[data-lock-result]")).toHaveText(LINE);

  await page.goto(`/admin/${E2E_STORE}/pages/${pageId}`);
  await expect(page.locator("[data-page-lock] [data-lock-result]")).toHaveText(LINE, { timeout: 30_000 });
});
