import { expect, test, type Page } from "@playwright/test";

import { testDb } from "../db";
import { ADMIN, E2E_STORE, OWNER } from "./accounts";

/**
 * The builder's clipboard (D980): Ctrl or ⌘ + C, X and V copy, cut and paste the part with the focus after another, on this page or any
 * other the same person opens; Ctrl or ⌘ + D duplicates it, Delete deletes it (Ctrl or ⌘ + Z brings it back) and Esc goes to the part
 * around it. The part's ⋯ menu copies and pastes too. A cut part put back on its own page keeps its ids: it moves. The store's builder
 * and Kaizena Flow's own (the same builder).
 */
test.use({ storageState: OWNER.state, viewport: { width: 1600, height: 1000 } });

const SLUG = `klipp-${Date.now().toString(36)}`;
let pageId = "";

test.beforeAll(async () => {
  const sql = testDb();
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${E2E_STORE}`;
    const paragraph = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
    const content = {
      title: "Klipp",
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
const order = (page: Page) => page.locator('[data-builder-item="block"]').evaluateAll((parts) => parts.map((part) => (part as HTMLElement).dataset.builderId));
const said = (page: Page, text: string | RegExp) => page.getByRole("status").filter({ hasText: text });
const focusedId = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.builderId ?? null);

/** Opens the builder with the focus on a part, once the canvas's tools (and the clipboard's keys) are drawn. */
async function openWithFocus(page: Page, id: string) {
  await page.goto(`/admin/${E2E_STORE}/pages/${pageId}`);
  await expect(block(page, id)).toBeVisible();
  await expect(async () => {
    await block(page, id).focus();
    await expect(page.locator("[data-builder-measure]")).toBeAttached({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  await block(page, id).focus();
}

async function savedDraft(): Promise<{ rows: { id: string; columns: { blocks: { id: string }[] }[] }[] }> {
  const sql = testDb();
  try {
    const [row] = await sql`select draft from commerce.pages where id = ${pageId}`;
    return row.draft;
  } finally {
    await sql.end();
  }
}

test("Ctrl + C and Ctrl + V put a copy after the part with the focus, and the copy takes the focus", async ({ page }) => {
  await openWithFocus(page, "head-first");
  await page.keyboard.press("Control+c");
  await expect(said(page, /^Copied/)).toBeVisible();

  await block(page, "head-last").focus();
  await page.keyboard.press("Control+v");
  await expect(said(page, "Pasted")).toBeVisible();
  await expect.poll(() => order(page)).toHaveLength(4);
  const now = await order(page);
  expect(now.slice(0, 3)).toEqual(["head-first", "text-second", "head-last"]);
  // A copy: new ids, the same words, and the focus.
  expect(now[3]).not.toBe("head-first");
  await expect(block(page, now[3]!)).toContainText("The first words");
  await expect.poll(() => focusedId(page)).toBe(now[3]);
});

test("Ctrl + X cuts a part and Ctrl + V puts it back with its ids, so it moves; the save keeps it", async ({ page }) => {
  await openWithFocus(page, "text-second");
  await page.keyboard.press("Control+x");
  await expect(said(page, /^Cut/)).toBeVisible();
  await expect.poll(() => order(page)).toEqual(["head-first", "head-last"]);

  await block(page, "head-last").focus();
  await page.keyboard.press("Control+v");
  await expect.poll(() => order(page)).toEqual(["head-first", "head-last", "text-second"]);

  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Draft saved." })).toBeVisible();
  const draft = await savedDraft();
  expect(draft.rows.find((row) => row.id === "row-bottom")!.columns[0].blocks.map((each) => each.id)).toEqual(["head-last", "text-second"]);
});

test("Ctrl + D duplicates, Delete deletes and Ctrl + Z brings it back, and Esc goes to the part around", async ({ page }) => {
  await openWithFocus(page, "head-first");
  const start = await order(page);
  await page.keyboard.press("Control+d");
  await expect(said(page, "Duplicated")).toBeVisible();
  await expect.poll(async () => (await order(page)).length).toBe(start.length + 1);

  await block(page, "head-first").focus();
  await page.keyboard.press("Delete");
  await expect(said(page, /^Deleted/)).toBeVisible();
  await expect(block(page, "head-first")).toHaveCount(0);
  await page.keyboard.press("Control+z");
  await expect(block(page, "head-first")).toHaveCount(1);

  await block(page, "head-last").focus();
  await page.keyboard.press("Escape");
  await expect.poll(() => focusedId(page)).toBe("col-bottom");
  await page.keyboard.press("Escape");
  await expect.poll(() => focusedId(page)).toBe("row-bottom");
});

test("the part's menu copies it and pastes after another, and a paste with nothing copied says so", async ({ page }) => {
  await openWithFocus(page, "head-last");
  // Nothing copied in this browser yet.
  await page.keyboard.press("Control+v");
  await expect(said(page, /^Nothing copied yet/)).toBeVisible();

  await page.keyboard.press("Enter");
  const panel = page.getByRole("dialog");
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: /^Copy heading$/i }).click();
  await expect(panel.getByText(/^Copied/)).toBeVisible();

  await panel.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Paste after it" }).click();
  await expect(panel.getByText("Pasted")).toBeVisible();
  await expect.poll(async () => (await order(page)).length).toBe(4);
  // The copy goes after the part whose menu pasted it (the page's order is what the save before left).
  const now = await order(page);
  const copy = now[now.indexOf("head-last") + 1]!;
  expect(copy).not.toBe("head-last");
  await expect(block(page, copy)).toContainText("The last words");
});

test.describe("Kaizena Flow's page builder", () => {
  test.use({ storageState: ADMIN.state });

  test("copies and pastes with the same keys", async ({ page }) => {
    await page.goto("/admin/platform/pages/new");
    // The page's own rows: the site's header and footer drawn around the canvas have rows of their own.
    const rows = page.locator('[data-builder-page] [data-builder-item="row"]');
    const first = rows.first();
    await expect(first).toBeVisible();
    const count = await rows.count();
    await expect(async () => {
      await first.focus();
      await expect(page.locator("[data-builder-measure]")).toBeAttached({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    await first.focus();
    await expect(first).toBeFocused();
    await page.keyboard.press("Control+c");
    await expect(said(page, /^Copied/)).toBeVisible();
    await page.keyboard.press("Control+v");
    await expect(rows).toHaveCount(count + 1);
  });
});
