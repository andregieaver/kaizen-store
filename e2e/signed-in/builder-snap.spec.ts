import { expect, test, type Locator, type Page } from "@playwright/test";

import { testDb } from "../db";
import { E2E_STORE, OWNER } from "./accounts";

/**
 * Snapping and smart guides (D983): with Measure on, the part with the focus has a move handle. Dragged, the part follows the pointer
 * and snaps to the edges and middles of the parts around it, with a guide drawn along each line it lies on; Alt places it freely, Esc
 * puts it back, and where it lands is what the arrow keys would have made it (its margins).
 */
test.use({ storageState: OWNER.state, viewport: { width: 1600, height: 1000 } });

const SLUG = `feste-${Date.now().toString(36)}`;
let pageId = "";

test.beforeAll(async () => {
  const sql = testDb();
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${E2E_STORE}`;
    const paragraph = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
    const content = {
      title: "Feste",
      slug: SLUG,
      thumbnail: null,
      seo: { title: "", description: "" },
      searchEngines: true,
      aiAssistants: true,
      categories: [],
      tags: [],
      rows: [
        {
          id: "row-snap",
          type: "row",
          layout: "1",
          columns: [
            {
              id: "col-snap",
              blocks: [
                { id: "head-top", type: "heading", text: "Lined up", level: 2 },
                { id: "text-moved", type: "richText", doc: paragraph("Dragged by its handle.") },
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
const leftOf = async (part: Locator) => (await part.locator(":scope > [data-builder-box]").boundingBox())!.x;
const said = (page: Page, text: string | RegExp) => page.getByRole("status").filter({ hasText: text });

/** Opens the builder with Measure on (pressed again only while it is still off) and the focus on the part to move. */
async function openWithHandle(page: Page) {
  await page.goto(`/admin/${E2E_STORE}/pages/${pageId}`);
  await expect(block(page, "text-moved")).toBeVisible();
  const measure = page.getByRole("button", { name: "Measure" });
  await expect(async () => {
    if ((await measure.getAttribute("aria-pressed")) !== "true") await measure.click({ timeout: 2_000 });
    await expect(page.locator('[data-builder-ruler="top"]')).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  await block(page, "text-moved").focus();
  const handle = page.locator("[data-builder-move]");
  await expect(handle).toBeVisible();
  return handle;
}

/** Presses the handle and moves the pointer by `dx` across, in small steps as a hand does. */
async function dragBy(page: Page, handle: Locator, dx: number) {
  const box = (await handle.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps: 6 });
}

test("a part dragged near its neighbour's edge snaps to it and shows the guide; Alt places it freely", async ({ page }) => {
  const handle = await openWithHandle(page);
  const moved = block(page, "text-moved");
  const before = await leftOf(moved);

  // Three pixels off the heading's left edge: it snaps back onto it, and the guide is drawn.
  await dragBy(page, handle, 3);
  await expect(page.locator('[data-builder-guide="x"]').first()).toBeVisible();
  await expect(page.locator("[data-builder-moving]")).toHaveText("+0, +0");
  await page.mouse.up();
  await expect.poll(async () => Math.round((await leftOf(moved)) - before)).toBe(0);

  // With Alt it goes where it is dragged, and lands as three presses of the right arrow would.
  await page.keyboard.down("Alt");
  await dragBy(page, page.locator("[data-builder-move]"), 3);
  await page.mouse.up();
  await page.keyboard.up("Alt");
  await expect(said(page, "Moved right 3 px")).toBeVisible();
  await expect.poll(async () => Math.round((await leftOf(moved)) - before)).toBe(3);
});

test("Esc puts a dragged part back where it was", async ({ page }) => {
  const handle = await openWithHandle(page);
  const moved = block(page, "text-moved");
  const before = await leftOf(moved);
  await dragBy(page, handle, 80);
  await expect.poll(async () => Math.round((await leftOf(moved)) - before)).toBeGreaterThan(40);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect.poll(async () => Math.round((await leftOf(moved)) - before)).toBe(0);
  await expect(page.locator("[data-builder-moving]")).toHaveCount(0);
});
