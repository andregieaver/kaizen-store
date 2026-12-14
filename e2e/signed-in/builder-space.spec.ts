import { expect, test, type Locator, type Page } from "@playwright/test";

import { testDb } from "../db";
import { E2E_STORE, OWNER } from "./accounts";

/**
 * The spacing scale (D984): XS to XXL in a part's Spacing, for the space inside it (every side) and above and below it. One press
 * sets the space; the step it is now is pressed; the numbers stay below for a side of its own.
 */
test.use({ storageState: OWNER.state, viewport: { width: 1600, height: 1000 } });

const SLUG = `luft-${Date.now().toString(36)}`;
let pageId = "";

test.beforeAll(async () => {
  const sql = testDb();
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${E2E_STORE}`;
    const content = {
      title: "Luft",
      slug: SLUG,
      thumbnail: null,
      seo: { title: "", description: "" },
      searchEngines: true,
      aiAssistants: true,
      categories: [],
      tags: [],
      rows: [{ id: "row-space", type: "row", layout: "1", columns: [{ id: "col-space", blocks: [{ id: "head-space", type: "heading", text: "Room to breathe", level: 2 }] }] }],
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
const boxOf = async (part: Locator) => (await part.locator(":scope > [data-builder-box]").boundingBox())!;

test("a step of the scale sets the space inside a part and above and below it, and shows which step it is", async ({ page }) => {
  await page.goto(`/admin/${E2E_STORE}/pages/${pageId}`);
  const heading = block(page, "head-space");
  await expect(heading).toBeVisible();
  const before = await boxOf(heading);

  await heading.focus();
  await page.keyboard.press("Enter");
  const panel = page.getByRole("dialog");
  await panel.getByRole("tab", { name: "Design" }).click();
  await panel.getByRole("button", { name: /^Spacing/ }).click();

  const inside = panel.getByRole("group", { name: "Space inside" });
  await expect(inside.getByRole("button", { name: "None" })).toHaveAttribute("aria-pressed", "true");
  await inside.getByRole("button", { name: "M", exact: true }).click();
  await expect(inside.getByRole("button", { name: "M", exact: true })).toHaveAttribute("aria-pressed", "true");
  // 24 pixels on every side: taller by 48.
  await expect.poll(async () => Math.round((await boxOf(heading)).height - before.height)).toBe(48);

  const outside = panel.getByRole("group", { name: "Above and below" });
  await outside.getByRole("button", { name: "L", exact: true }).click();
  await expect.poll(async () => Math.round((await boxOf(heading)).y - before.y)).toBe(40);

  // A side typed by hand is no step: none is pressed.
  const top = panel.getByRole("spinbutton").first();
  await top.fill("30");
  await top.press("Tab");
  await expect(outside.getByRole("button", { pressed: true })).toHaveCount(0);
});
