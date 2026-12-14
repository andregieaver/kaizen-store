import { expect, test } from "@playwright/test";

import { testDb } from "../db";

import { E2E_STORE, OWNER, READER } from "./accounts";

/**
 * Editing a page together (D987): the builder names who else has the page open, and a save made on an older version is refused with the
 * way to load the newer one or save over it. The server's side (who saved, the minute a person counts, leaving) is in
 * `page-presence.int.test.ts`.
 */
test.use({ storageState: OWNER.state, viewport: { width: 1600, height: 1000 } });

const SLUG = `together-${Date.now().toString(36)}`;
let pageId = "";

test.beforeAll(async () => {
  const sql = testDb();
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${E2E_STORE}`;
    const content = {
      title: "Together",
      slug: SLUG,
      thumbnail: null,
      seo: { title: "", description: "" },
      searchEngines: true,
      aiAssistants: true,
      categories: [],
      tags: [],
      rows: [{ id: "row-t", type: "row", layout: "1", columns: [{ id: "col-t", blocks: [{ id: "head-t", type: "heading", text: "Spring is here", level: 2 }] }] }],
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

const editor = () => `/admin/${E2E_STORE}/pages/${pageId}`;

test("a save over a version saved in another window is refused, with the ways on", async ({ context }) => {
  const first = await context.newPage();
  const second = await context.newPage();
  await first.goto(editor());
  await second.goto(editor());
  const title = (page: typeof first) => page.getByLabel("Title", { exact: true });
  await expect(title(second)).toHaveValue("Together");

  // The first window saves; the second, on the version it read, is told and keeps its changes.
  await title(first).fill("Together, first");
  await first.getByRole("button", { name: "Save draft" }).click();
  await expect(first.getByRole("status").filter({ hasText: "Draft saved." })).toBeVisible();
  await title(second).fill("Together, second");
  await second.getByRole("button", { name: "Save draft" }).click();
  const bar = second.locator('[data-co-edit="newer"]');
  await expect(bar).toContainText("You saved this page in another window after this one opened it.");
  await expect(bar.getByRole("button", { name: "Load the newer version" })).toBeVisible();
  await expect(title(second)).toHaveValue("Together, second");

  // Save mine over it: saved, and the bar goes.
  await bar.getByRole("button", { name: "Save mine over it" }).click();
  await expect(second.getByRole("status").filter({ hasText: "Draft saved." })).toBeVisible();
  await expect(bar).toHaveCount(0);
  await first.reload();
  await expect(title(first)).toHaveValue("Together, second");

  // The other window, now behind, loads the newer version in one press.
  await title(first).fill("Together, third");
  await first.getByRole("button", { name: "Save draft" }).click();
  await expect(first.getByRole("status").filter({ hasText: "Draft saved." })).toBeVisible();
  await second.getByLabel("Title", { exact: true }).fill("Together, fourth");
  await second.getByRole("button", { name: "Save draft" }).click();
  second.once("dialog", (dialog) => void dialog.accept());
  await second.locator('[data-co-edit="newer"]').getByRole("button", { name: "Load the newer version" }).click();
  await expect(title(second)).toHaveValue("Together, third");
});

test("the builder names a teammate who has the page open", async ({ page, browser }) => {
  const reader = await browser.newContext({ storageState: READER.state, viewport: { width: 1600, height: 1000 } });
  try {
    const theirs = await reader.newPage();
    await theirs.goto(editor());
    await expect(theirs.getByLabel("Title", { exact: true })).toHaveValue(/Together/);
    await page.goto(editor());
    await expect(page.locator('[data-co-edit="here"]')).toHaveText("Also on this page: Rune Reader");
  } finally {
    await reader.close();
  }
});
