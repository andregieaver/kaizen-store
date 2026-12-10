import { expect, test, type Locator, type Page } from "@playwright/test";

import { testDb } from "../db";

import { E2E_STORE, OWNER } from "./accounts";

/**
 * Window rows (D184, D951): the Rows tab's *Window* is a row that fills the screen with its background fixed, opening on Design to wait
 * for its picture; with the motion preview on, the canvas shows the window as the site does (its picture stays where it is on the
 * screen as the canvas scrolls); on the site the picture is fixed to the screen, and steady on phones when asked.
 */
test.use({ storageState: OWNER.state, viewport: { width: 1600, height: 1000 } });

const RUN = Date.now().toString(36);
const SLUG = `window-${RUN}`;
let pageId = "";

/** A row of words tall enough to scroll past. */
const words = (id: string, text: string) => ({
  id,
  type: "row",
  layout: "1",
  height: 70,
  columns: [{ id: `${id}-c`, blocks: [{ id: `${id}-h`, type: "heading", text, level: 2 }] }],
});

test.beforeAll(async ({ baseURL }) => {
  const sql = testDb();
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${E2E_STORE}`;
    const window = {
      id: "row-window",
      type: "row",
      layout: "1",
      width: "full",
      fullHeight: true,
      backgroundFixed: true,
      backgroundSteady: true,
      background: { type: "image", image: { url: `${baseURL}/demo/themes/kinetic/hero.webp`, width: 2560, height: 1440 }, overlay: null },
      columns: [{ id: "col-window", blocks: [{ id: "head-window", type: "heading", text: "The spring running collection", level: 2 }] }],
    };
    const content = {
      title: "Window",
      slug: SLUG,
      thumbnail: null,
      seo: { title: "", description: "" },
      searchEngines: true,
      aiAssistants: true,
      categories: [],
      tags: [],
      rows: [words("row-before", "Before the window"), window, words("row-after", "After the window"), words("row-end", "The end")],
    };
    const [row] = await sql`
      insert into commerce.pages (store_id, slug, draft, published, published_at)
      values (${store.id}, ${SLUG}, ${sql.json(content)}, ${sql.json(content)}, now()) returning id`;
    pageId = String(row.id);
  } finally {
    await sql.end();
  }
});

test("the Rows tab's Window is a fixed row that fills the screen, opening on Design to wait for its picture", async ({ page }) => {
  await page.goto(`/admin/${E2E_STORE}/pages/new`);
  await page.getByRole("tab", { name: "Rows" }).click();
  await page.getByRole("button", { name: "Add window", exact: true }).press("Enter");

  await expect(page.getByRole("tab", { name: "Design" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("radio", { name: "Picture", exact: true })).toBeChecked();
  await page.getByRole("tab", { name: "Layout" }).click();
  await expect(page.getByRole("radio", { name: "Fills the screen" })).toBeChecked();
});

/** Scrolls the box the canvas scrolls in (the builder's canvas column) to `top`. */
const scrollCanvas = (layer: Locator, top: number) =>
  layer.evaluate((element, to) => {
    for (let at = element.parentElement; at; at = at.parentElement) {
      const { overflowY } = getComputedStyle(at);
      if ((overflowY === "auto" || overflowY === "scroll") && at.scrollHeight > at.clientHeight) {
        at.scrollTop = to;
        return;
      }
    }
    window.scrollTo(0, to);
  }, top);

/** How far the layer's top lies below the top of what of the canvas is in view. */
const belowView = (layer: Locator) =>
  layer.evaluate((element) => {
    for (let at = element.parentElement; at; at = at.parentElement) {
      const { overflowY } = getComputedStyle(at);
      if ((overflowY === "auto" || overflowY === "scroll") && at.scrollHeight > at.clientHeight) {
        return Math.round(element.getBoundingClientRect().top - Math.max(0, at.getBoundingClientRect().top + at.clientTop));
      }
    }
    return Math.round(element.getBoundingClientRect().top);
  });

const settle = (page: Page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));

test("with the motion preview on, the canvas shows the window: its picture stays where it is as the canvas scrolls", async ({ page }) => {
  await page.goto(`/admin/${E2E_STORE}/pages/${pageId}`);
  const row = page.locator('[data-builder-item="row"]').filter({ has: page.getByRole("heading", { name: "The spring running collection" }) });
  await expect(row).toBeVisible();
  // With the preview off, the picture fills its row, as before.
  await expect(row.locator("[data-canvas-window]")).toHaveCount(0);

  await page.getByRole("switch", { name: "Preview motion" }).click();
  const layer = row.locator("[data-canvas-window]");
  await expect(layer).toHaveCount(1);
  for (const top of [300, 700, 1100]) {
    await scrollCanvas(layer, top);
    await settle(page);
    await expect.poll(() => belowView(layer)).toBe(0);
  }

  // Lisa's setting, shown while the picture is fixed: steady on phones.
  await row.getByRole("button", { name: /^Settings \(row \d+\)/ }).press("Enter");
  await page.getByRole("tab", { name: "Design" }).click();
  await expect(page.getByRole("checkbox", { name: "Steady on phones" })).toBeChecked();
  await page.getByRole("checkbox", { name: "Fixed background" }).uncheck();
  await expect(page.getByRole("checkbox", { name: "Steady on phones" })).toHaveCount(0);
  await expect(row.locator("[data-canvas-window]")).toHaveCount(0);
});

test("on the site the picture is fixed to the screen, as tall as the screen at its tallest when steady", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 860 });
  await page.goto(`/s/${E2E_STORE}/${SLUG}`);
  const picture = page.locator('[data-row] img[class*="fixed"]');
  await expect(picture).toHaveCount(1);
  await expect(picture).toHaveClass(/supports-\[height:100lvh\]:h-lvh/);
  for (const y of [400, 900, 1300]) {
    await page.evaluate((to) => window.scrollTo(0, to), y);
    await settle(page);
    const box = await picture.boundingBox();
    expect(box?.y).toBe(0);
    expect(box?.height).toBe(860);
  }
});
