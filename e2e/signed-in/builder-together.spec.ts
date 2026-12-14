import { expect, test, type Page } from "@playwright/test";

import { testDb } from "../db";
import { E2E_STORE, OWNER } from "./accounts";

/**
 * Edit together (D982): parts of one kind chosen with Shift + click open the first's settings with "Edit together", and each change
 * made there is made to them all, while their words stay their own. Parts of different kinds cannot be edited together, and "Edit only
 * this one" goes back to the first alone.
 */
test.use({ storageState: OWNER.state, viewport: { width: 1600, height: 1000 } });

const SLUG = `samlet-${Date.now().toString(36)}`;
let pageId = "";

test.beforeAll(async () => {
  const sql = testDb();
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${E2E_STORE}`;
    const content = {
      title: "Samlet",
      slug: SLUG,
      thumbnail: null,
      seo: { title: "", description: "" },
      searchEngines: true,
      aiAssistants: true,
      categories: [],
      tags: [],
      rows: [
        {
          id: "row-one",
          type: "row",
          layout: "1",
          columns: [
            {
              id: "col-one",
              blocks: [
                { id: "head-a", type: "heading", text: "Spring", level: 2 },
                { id: "head-b", type: "heading", text: "Summer", level: 3 },
                { id: "head-c", type: "heading", text: "Autumn", level: 2 },
                { id: "words", type: "richText", doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "A line of words." }] }] } },
              ],
            },
          ],
        },
      ],
    };
    const [row] = await sql`
      insert into commerce.pages (store_id, slug, draft, published, published_at)
      values (${store.id}, ${SLUG}, ${sql.json(content)}, ${sql.json(content)}, now()) returning id`;
    pageId = String(row.id);
  } finally {
    await sql.end();
  }
});

const block = (page: Page, id: string) => page.locator(`[data-builder-item="block"][data-builder-id="${id}"]`);
const tag = (page: Page, id: string) => block(page, id).locator("h1, h2, h3, h4, h5, h6").first().evaluate((element) => element.tagName);

/** Opens the builder once the canvas's tools (Shift + click among them) are drawn. */
async function openBuilder(page: Page) {
  await page.goto(`/admin/${E2E_STORE}/pages/${pageId}`);
  await expect(block(page, "head-a")).toBeVisible();
  await expect(async () => {
    await block(page, "head-a").focus();
    await expect(page.locator("[data-builder-measure]")).toBeAttached({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
}

test("three headings chosen are edited together, and their words stay their own", async ({ page }) => {
  await openBuilder(page);
  for (const id of ["head-a", "head-b", "head-c", "words"]) await block(page, id).click({ modifiers: ["Shift"] });
  const bar = page.getByRole("toolbar", { name: "4 parts chosen" });
  // A heading and a text are not one kind.
  await expect(bar.getByRole("button", { name: "Edit together" })).toBeDisabled();
  await block(page, "words").click({ modifiers: ["Shift"] });
  const three = page.getByRole("toolbar", { name: "3 parts chosen" });
  await three.getByRole("button", { name: "Edit together" }).click();

  const panel = page.getByRole("dialog");
  await expect(panel.getByRole("status").filter({ hasText: "Editing 3 parts together" })).toBeVisible();
  await panel.getByText("H4", { exact: true }).click();
  await expect.poll(() => tag(page, "head-a")).toBe("H4");
  await expect.poll(() => tag(page, "head-b")).toBe("H4");
  await expect.poll(() => tag(page, "head-c")).toBe("H4");
  await expect(block(page, "head-b")).toContainText("Summer");
  await expect(block(page, "head-c")).toContainText("Autumn");

  // One step back takes it from all three.
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect.poll(() => tag(page, "head-b")).toBe("H3");
  await expect.poll(() => tag(page, "head-a")).toBe("H2");

  // Edit only this one: the next change is the first's alone.
  await panel.getByRole("button", { name: "Edit only this one" }).click();
  await expect(panel.getByRole("status").filter({ hasText: "Editing 3 parts together" })).toHaveCount(0);
  await panel.getByText("H5", { exact: true }).click();
  await expect.poll(() => tag(page, "head-a")).toBe("H5");
  expect(await tag(page, "head-b")).toBe("H3");
  expect(await tag(page, "head-c")).toBe("H2");
});
