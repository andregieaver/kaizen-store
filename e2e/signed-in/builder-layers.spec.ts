import { expect, test, type Page } from "@playwright/test";

import { testDb } from "../db";
import { ADMIN, E2E_STORE, OWNER } from "./accounts";

/**
 * The builder's Layers (D978): the page as a tree beside Building blocks and Theme. Choosing a layer finds its part on the canvas and a
 * part chosen on the canvas marks its layer; a layer is dragged to move its part, renamed with F2 or a double-click (the toolbars take
 * the name), hidden from visitors with its eye and opened with Enter. The tab is fetched when it is first opened. The store's builder
 * and Kaizena Flow's own (the same builder).
 */
test.use({ storageState: OWNER.state, viewport: { width: 1600, height: 1000 } });

const SLUG = `lag-${Date.now().toString(36)}`;
let pageId = "";

test.beforeAll(async () => {
  const sql = testDb();
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${E2E_STORE}`;
    const paragraph = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
    const content = {
      title: "Lag",
      slug: SLUG,
      thumbnail: null,
      seo: { title: "", description: "" },
      searchEngines: true,
      aiAssistants: true,
      categories: [],
      tags: [],
      rows: [
        {
          id: "row-top",
          type: "row",
          layout: "1",
          columns: [
            {
              id: "col-top",
              blocks: [
                { id: "head-first", type: "heading", text: "The first words", level: 2 },
                { id: "text-second", type: "richText", doc: paragraph("The second words, a line of text.") },
              ],
            },
          ],
        },
        {
          id: "row-bottom",
          type: "row",
          layout: "1",
          columns: [{ id: "col-bottom", blocks: [{ id: "head-last", type: "heading", text: "The last words", level: 2 }] }],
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
const layer = (page: Page, id: string) => page.locator(`[data-builder-layers] [data-layer-id="${id}"]`);
const order = (page: Page) => page.locator('[data-builder-item="block"]').evaluateAll((parts) => parts.map((part) => (part as HTMLElement).dataset.builderId));

/** Opens the Layers tab, pressing again only while it is not open (a press before the builder has hydrated does nothing). */
async function openLayers(page: Page) {
  const tab = page.getByRole("tab", { name: "Layers" });
  await expect(async () => {
    if ((await tab.getAttribute("aria-selected")) !== "true") await tab.click({ timeout: 2_000 });
    await expect(page.getByRole("tree", { name: "The page's parts" })).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
}

async function savedDraft(): Promise<{ rows: { id: string; columns: { blocks: Record<string, unknown>[] }[] }[] }> {
  const sql = testDb();
  try {
    const [row] = await sql`select draft from commerce.pages where id = ${pageId}`;
    return row.draft;
  } finally {
    await sql.end();
  }
}

test("the tab is fetched when it is first opened, and shows every part as a tree", async ({ page }) => {
  await page.goto(`/admin/${E2E_STORE}/pages/${pageId}`);
  await expect(block(page, "head-first")).toBeVisible();
  // Not with the page: a builder that never opens Layers never fetches it.
  await expect(page.locator("[data-builder-layers]")).toHaveCount(0);
  await openLayers(page);

  const tree = page.getByRole("tree", { name: "The page's parts" });
  await expect(tree.getByRole("treeitem")).toHaveCount(7);
  await expect(layer(page, "row-top")).toHaveAttribute("aria-level", "1");
  await expect(layer(page, "col-top")).toHaveAttribute("aria-level", "2");
  await expect(layer(page, "head-first")).toHaveAttribute("aria-level", "3");
  // A component's own words name it beside its kind.
  await expect(layer(page, "head-first")).toHaveAccessibleName("Heading, The first words");
  await expect(layer(page, "row-bottom")).toContainText("Row 2");
});

test("choosing a layer marks its part, and a part chosen on the canvas marks its layer", async ({ page }) => {
  await page.goto(`/admin/${E2E_STORE}/pages/${pageId}`);
  await expect(block(page, "head-first")).toBeVisible();
  await openLayers(page);

  await layer(page, "head-last").click();
  await expect(layer(page, "head-last")).toHaveAttribute("aria-selected", "true");
  const mark = page.locator('[data-builder-page] [data-layer-mark="chosen"]');
  await expect(mark).toBeVisible();
  const part = (await block(page, "head-last").locator(":scope > [data-builder-box]").boundingBox())!;
  const marked = (await mark.boundingBox())!;
  expect(Math.abs(marked.y + 2 - part.y)).toBeLessThan(3);

  await block(page, "text-second").focus();
  await expect(layer(page, "text-second")).toHaveAttribute("aria-selected", "true");
  await expect(layer(page, "head-last")).toHaveAttribute("aria-selected", "false");
});

test("the keys go through the tree, Ctrl + arrow moves a part, and Enter opens its settings", async ({ page }) => {
  await page.goto(`/admin/${E2E_STORE}/pages/${pageId}`);
  await expect(block(page, "head-first")).toBeVisible();
  await openLayers(page);

  await layer(page, "head-first").click();
  await page.keyboard.press("ArrowDown");
  await expect(layer(page, "text-second")).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(layer(page, "col-top")).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(layer(page, "col-top")).toHaveAttribute("aria-expanded", "false");
  await expect(layer(page, "head-first")).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await expect(layer(page, "head-first")).toBeVisible();

  await layer(page, "text-second").click();
  await page.keyboard.press("Control+ArrowUp");
  await expect.poll(() => order(page)).toEqual(["text-second", "head-first", "head-last"]);
  await expect(page.locator("[data-builder-layers] [role=status]")).toHaveText("Now place 1");

  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("a layer is dragged to move its part, renamed with F2, and hidden with its eye", async ({ page }) => {
  await page.goto(`/admin/${E2E_STORE}/pages/${pageId}`);
  await expect(block(page, "head-first")).toBeVisible();
  await openLayers(page);

  // Dragged onto the lower half of the last heading: after it, in the other row.
  const from = (await layer(page, "head-first").boundingBox())!;
  const to = (await layer(page, "head-last").boundingBox())!;
  await page.mouse.move(from.x + 40, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + 40, to.y + to.height / 2, { steps: 4 });
  await page.mouse.move(to.x + 40, to.y + to.height * 0.8, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => order(page)).toEqual(["text-second", "head-last", "head-first"]);

  // Renamed: the tree and the part's toolbar take the name.
  await layer(page, "row-bottom").click();
  await page.keyboard.press("F2");
  const name = page.getByRole("textbox", { name: "Name for Row 2" });
  await name.fill("Closing words");
  await name.press("Enter");
  await expect(layer(page, "row-bottom")).toContainText("Closing words");
  await expect(page.locator('[data-builder-item="row"][data-builder-id="row-bottom"] [data-builder-tools]').first()).toContainText("Closing words");

  // Hidden from visitors, and shown again.
  await layer(page, "head-last").hover();
  await layer(page, "head-last").getByRole("button", { name: "Hide Heading from visitors" }).click();
  await expect(layer(page, "head-last")).toHaveAccessibleName(/Hidden from visitors/);

  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Draft saved." })).toBeVisible();
  const draft = await savedDraft();
  const bottom = draft.rows.find((row) => row.id === "row-bottom") as unknown as { layerName?: string; columns: { blocks: Record<string, unknown>[] }[] };
  expect(bottom.layerName).toBe("Closing words");
  expect(bottom.columns[0].blocks.map((each) => each.id)).toEqual(["head-last", "head-first"]);
  expect(bottom.columns[0].blocks[0].visibility).toEqual({ show: "never" });
});

test.describe("Kaizena Flow's page builder", () => {
  test.use({ storageState: ADMIN.state });

  test("has Layers too", async ({ page }) => {
    await page.goto("/admin/platform/pages/new");
    await openLayers(page);
    await expect(page.getByRole("tree", { name: "The page's parts" }).getByRole("treeitem").first()).toBeVisible();
  });
});
