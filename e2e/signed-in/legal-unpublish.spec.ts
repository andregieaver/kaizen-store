import { expect, test } from "@playwright/test";

import { testDb } from "../db";
import { E2E_STORE, OWNER } from "./accounts";

/**
 * A legal page stays on the site (D950): the owner presses Unpublish on the page that is the store's accessibility statement, and the
 * editor's bar says the page is still on the site, why, and offers the one way out (Legal pages); the page stays published. The role is
 * the accessibility statement's because it changes only the footer of the shared test store, never its checkout.
 */
test.use({ storageState: OWNER.state });

const RUN = Date.now().toString(36);
const SLUG = `accessibility-${RUN}`;
let storeId = "";
let pageId = "";

test.beforeAll(async () => {
  const sql = testDb();
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${E2E_STORE}`;
    storeId = String(store.id);
    const content = {
      title: "Tilgjengelighetserklæring",
      slug: SLUG,
      thumbnail: null,
      seo: { title: "", description: "" },
      searchEngines: true,
      aiAssistants: true,
      categories: [],
      tags: [],
      rows: [{ id: "row-a", type: "row", layout: "1", columns: [{ id: "col-a", blocks: [{ id: "head-a", type: "heading", text: "Slik er nettstedet tilgjengelig", level: 1 }] }] }],
    };
    const [row] = await sql`
      insert into commerce.pages (store_id, slug, draft, published, published_at)
      values (${storeId}, ${SLUG}, ${sql.json(content)}, ${sql.json(content)}, now()) returning id`;
    pageId = String(row.id);
    await sql`
      insert into commerce.page_roles (store_id, role, page_id) values (${storeId}, 'accessibility', ${pageId})
      on conflict (store_id, role) do update set page_id = excluded.page_id`;
  } finally {
    await sql.end();
  }
});

test.afterAll(async () => {
  const sql = testDb();
  try {
    // The page goes with its role (`page_roles_page_fk` cascades).
    await sql`delete from commerce.pages where id = ${pageId} and store_id = ${storeId}`;
  } finally {
    await sql.end();
  }
});

test("Unpublish on a legal page says it stays on the site, why, and where to change it", async ({ page }) => {
  await page.goto(`/admin/${E2E_STORE}/pages/${pageId}`);
  await expect(page.locator("[data-editor-bar]")).toBeVisible();
  await page.getByRole("button", { name: "Unpublish", exact: true }).click();

  const held = page.locator("[data-unpublish-held]");
  await expect(held).toBeVisible();
  await expect(held).toContainText("The page is still on the site.");
  await expect(held).toContainText("This page is your accessibility statement. Choose another page for it in Legal pages first, or publish a replacement.");
  await expect(held.getByRole("link", { name: "Open Legal pages" })).toHaveAttribute("href", `/admin/${E2E_STORE}/settings/legal`);
  // Nothing else changed: the page is published, so Unpublish is still offered, and nothing was saved over.
  await expect(page.getByRole("button", { name: "Unpublish", exact: true })).toBeVisible();
  const sql = testDb();
  try {
    const [row] = await sql`select published_at is not null as live from commerce.pages where id = ${pageId}`;
    expect(row.live).toBe(true);
  } finally {
    await sql.end();
  }

  await held.getByRole("button", { name: "OK", exact: true }).click();
  await expect(held).toBeHidden();
});
