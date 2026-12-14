import { expect, test, type Page } from "@playwright/test";

import { testDb } from "../db";

import { E2E_STORE, OWNER } from "./accounts";

/**
 * A locked layout (D986): a page whose layout is locked opens in words and pictures only, a note in place of the parts, nothing to drag,
 * a component's settings showing what it says only. The owner, who may change the layout, opens every tool for the visit and goes back,
 * and unlocks it in the page settings. What someone who may not lock it saves is held by the server (`page-layout-lock.int.test.ts`).
 */
test.use({ storageState: OWNER.state, viewport: { width: 1600, height: 1000 } });

const SLUG = `laas-${Date.now().toString(36)}`;
let pageId = "";

test.beforeAll(async () => {
  const sql = testDb();
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${E2E_STORE}`;
    const content = {
      title: "Laas",
      slug: SLUG,
      thumbnail: null,
      seo: { title: "", description: "" },
      searchEngines: true,
      aiAssistants: true,
      categories: [],
      tags: [],
      layoutLocked: true,
      rows: [
        {
          id: "row-lock",
          type: "row",
          layout: "2",
          columns: [
            { id: "col-lock-1", blocks: [{ id: "head-lock", type: "heading", text: "Spring is here", level: 2 }] },
            { id: "col-lock-2", blocks: [{ id: "button-lock", type: "button", label: "Shop now", href: "/products" }] },
          ],
        },
      ],
    };
    const [row] = await sql`
      insert into commerce.pages (store_id, type, slug, draft)
      values (${store.id}, 'page', ${SLUG}, ${sql.json(content)})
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

const block = (page: Page, id: string) => page.locator(`[data-builder-item="block"][data-builder-id="${id}"]`);

test("a locked page opens in words and pictures only, and the owner opens every tool for the visit", async ({ page }) => {
  await page.goto(`/admin/${E2E_STORE}/pages/${pageId}`);
  const heading = block(page, "head-lock");
  await expect(heading).toBeVisible();

  // The note in place of the parts, and nothing to drag.
  const note = page.locator("[data-layout-lock]");
  await expect(note).toBeVisible();
  await expect(note.getByRole("heading", { name: "Words and pictures only" })).toBeVisible();
  await expect(page.getByRole("tab", { name: /Building blocks/i })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Drag/ })).toHaveCount(0);

  // A component's settings: what it says, without the tabs of its look.
  await heading.focus();
  await page.keyboard.press("Enter");
  const panel = page.getByRole("dialog");
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("tab")).toHaveCount(0);
  await panel.getByRole("button", { name: "Done" }).click();

  // The owner may change the layout: every tool, for this visit, and back.
  await note.getByRole("button", { name: "Change the layout" }).click();
  await expect(page.locator("[data-layout-open]")).toBeVisible();
  await expect(page.getByRole("tab", { name: /Building blocks/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Drag/ }).first()).toBeAttached();
  await page.locator("[data-layout-open]").getByRole("button", { name: "Back to words and pictures" }).click();
  await expect(page.locator("[data-layout-lock]")).toBeVisible();
});

test("the owner unlocks the layout in the page settings", async ({ page }) => {
  await page.goto(`/admin/${E2E_STORE}/pages/${pageId}`);
  await expect(page.locator("[data-layout-lock]")).toBeVisible();
  const lock = page.getByRole("switch", { name: "Lock the layout" });
  await expect(lock).toBeChecked();
  await lock.click();
  await expect(page.locator("[data-layout-lock]")).toHaveCount(0);
  await expect(page.getByRole("tab", { name: /Building blocks/i })).toBeVisible();
  // Locked again, the owner sees what the others will see.
  await lock.click();
  await expect(page.locator("[data-layout-lock]")).toBeVisible();
});
