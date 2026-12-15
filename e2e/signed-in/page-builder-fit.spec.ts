import { expect, test } from "@playwright/test";

import { testDb } from "../db";

import { E2E_STORE, OWNER } from "./accounts";

/**
 * The page builder fills the window and nothing more on a computer: its three columns scroll on their own, so the page itself never
 * scrolls. A field's label for screen readers lies absolutely in a sidebar; while the sidebars were not positioned it was not held by
 * their scroll and made the page taller than the window, by as much as the sidebar held below it.
 */
test.use({ storageState: OWNER.state });

for (const viewport of [
  { width: 1526, height: 643 },
  { width: 1280, height: 900 },
]) {
  test(`the page builder fits a ${viewport.width} × ${viewport.height} window without the page scrolling`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto(`/admin/${E2E_STORE}/pages`);
    const editors = await page
      .locator(`a[href^="/admin/${E2E_STORE}/pages/"]`)
      .evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? "").filter((href) => /\/pages\/[0-9a-f-]{36}$/.test(href)));
    expect(editors.length).toBeGreaterThan(0);
    await page.goto(editors[0]);
    await expect(page.locator("[data-editor-bar]")).toBeVisible();
    // The columns are fitted to the window once the builder has drawn (`--builder-h`).
    await expect.poll(() => page.locator("[style*='--builder-h']").evaluate((grid) => (grid as HTMLElement).style.getPropertyValue("--builder-h"))).not.toBe("");
    const room = await page.evaluate(() => ({ scroll: document.documentElement.scrollHeight, window: window.innerHeight }));
    expect(room.scroll).toBeLessThanOrEqual(room.window);
  });
}

/** A saved page of four tall rows of words, so the canvas's column scrolls. */
let tallPage = "";
test.beforeAll(async () => {
  const sql = testDb();
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${E2E_STORE}`;
    const slug = `fit-${Date.now().toString(36)}`;
    const words = (n: number) => ({
      id: `fit-row-${n}`,
      type: "row",
      layout: "1",
      height: 80,
      columns: [{ id: `fit-col-${n}`, blocks: [{ id: `fit-head-${n}`, type: "heading", text: `Row ${n} of four`, level: 2 }] }],
    });
    const content = { title: "Fit", slug, thumbnail: null, seo: { title: "", description: "" }, searchEngines: true, aiAssistants: true, categories: [], tags: [], rows: [1, 2, 3, 4].map(words) };
    const [row] = await sql`
      insert into commerce.pages (store_id, slug, draft, published, published_at)
      values (${store.id}, ${slug}, ${sql.json(content)}, ${sql.json(content)}, now()) returning id`;
    tallPage = String(row.id);
  } finally {
    await sql.end();
  }
});

test("a place scrolled to while the builder's scripts come is kept once they have fitted its columns", async ({ page }) => {
  // The builder is drawn before its scripts come, and the columns' height (`--builder-h`) is measured by them. Drawn at full height until
  // then, the page scrolled as a whole and jumped back to the top of the canvas's column when the measure came: the row in the middle of the
  // screen went below it, and a press aimed at it landed on the row above (CI run 2342, scroll-path.spec.ts).
  await page.setViewportSize({ width: 1400, height: 900 });
  let release!: () => void;
  const scripts = new Promise<void>((done) => (release = done));
  await page.route("**/_next/static/chunks/**/*.js", async (route) => {
    await scripts;
    await route.continue();
  });
  await page.goto(`/admin/${E2E_STORE}/pages/${tallPage}`, { waitUntil: "commit" });
  const row = page.locator('[data-builder-item="row"]').nth(2);
  await expect(row).toBeVisible();
  await row.evaluate((element) => element.scrollIntoView({ block: "center" }));
  const top = () => row.evaluate((element) => Math.round(element.getBoundingClientRect().top));
  const before = await top();
  expect(before, "the row is in the middle of the screen").toBeLessThan(700);
  release();
  await expect.poll(() => page.locator("[style*='--builder-h']").evaluate((grid) => (grid as HTMLElement).style.getPropertyValue("--builder-h"))).not.toBe("");
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  expect(Math.abs((await top()) - before), `the row was ${before} px down and is ${await top()} px down once the columns are fitted`).toBeLessThan(40);
});
