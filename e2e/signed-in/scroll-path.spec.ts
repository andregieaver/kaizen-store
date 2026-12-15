import { expect, test, type Locator, type Page } from "@playwright/test";

import { testDb } from "../db";

import { E2E_STORE, OWNER } from "./accounts";

/**
 * Scroll paths (D961, `docs/scroll-paths.md`): the Motion tab gives a column a path in one press, coming in from the right (the owner's
 * example) by default, and the page then moves it with the scroll: to the right, smaller and unseen as it comes into view, in its place
 * in the middle of the screen, and back the same way when the page is scrolled up.
 */
test.use({ storageState: OWNER.state, viewport: { width: 1400, height: 900 } });

const RUN = Date.now().toString(36);
const SLUG = `scroll-path-${RUN}`;
const FROM_RIGHT = { x: 160, scale: 90, opacity: 0 };
let pageId = "";

/** A row of words tall enough to scroll past. */
const words = (id: string, text: string) => ({
  id,
  type: "row",
  layout: "1",
  height: 80,
  columns: [{ id: `${id}-c`, blocks: [{ id: `${id}-h`, type: "heading", text, level: 2 }] }],
});

/** The row whose column moves: given a path on the published page, none in the draft the builder opens. */
const moving = (motion?: { scroll: { effect: string; path: { in: typeof FROM_RIGHT } } }) => ({
  id: "row-path",
  type: "row",
  layout: "1",
  columns: [
    { id: "col-path", ...(motion ? { motion } : {}), blocks: [{ id: "head-path", type: "heading", text: "Comes in from the right", level: 2 }] },
  ],
});

test.beforeAll(async () => {
  const sql = testDb();
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${E2E_STORE}`;
    const content = (row: ReturnType<typeof moving>) => ({
      title: "Scroll path",
      slug: SLUG,
      thumbnail: null,
      seo: { title: "", description: "" },
      searchEngines: true,
      aiAssistants: true,
      categories: [],
      tags: [],
      rows: [words("row-before", "Before the path"), row, words("row-after", "After the path"), words("row-end", "The end")],
    });
    const draft = content(moving());
    const published = content(moving({ scroll: { effect: "path", path: { in: FROM_RIGHT } } }));
    const [row] = await sql`
      insert into commerce.pages (store_id, slug, draft, published, published_at)
      values (${store.id}, ${SLUG}, ${sql.json(draft)}, ${sql.json(published)}, now()) returning id`;
    pageId = String(row.id);
  } finally {
    await sql.end();
  }
});

test("the Motion tab gives a column a scroll path in one press, coming in from the right", async ({ page }) => {
  await page.goto(`/admin/${E2E_STORE}/pages/${pageId}`);
  const row = page.locator('[data-builder-item="row"]').nth(1);
  // A press before the builder has hydrated opens nothing: press until the panel is open. The panel shows at once and its fields when
  // their script has come (lazy/builder-fields.tsx), which on a busy CI machine took more than a second; the next try's hover then waited
  // behind the open panel until the test's time ran out (CI run 49144696928). So the retry waits for the panel only. The row is put in the
  // middle of the screen first: a scroll between the hover and the press left the row above under the pointer, whose band meets this
  // row's tools, and it took every press (CI run 49181909412, the bar a button taller). The builder's own jump back to the top of its
  // canvas when its scripts came was such a scroll (CI run 2342; page-builder-fit.spec.ts holds that it is gone). Each try puts the row in
  // the middle again, and its hover and press give up after 5 s, so a press that cannot land is tried again rather than waiting out the test.
  await expect(async () => {
    await row.evaluate((element) => element.scrollIntoView({ block: "center" }));
    await row.locator('[data-builder-item="block"]').first().hover({ timeout: 5_000 });
    await row.getByRole("button", { name: "Settings (column 1)" }).click({ timeout: 5_000 });
    await expect(page.locator("[data-settings-panel]")).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(page.getByRole("tab", { name: "Motion" })).toBeVisible();
  await page.getByRole("tab", { name: "Motion" }).click();
  await page.getByRole("radio", { name: /^Scroll path/ }).click();

  // Homer's view: the way it comes in, where it starts and where it is in place, and that it runs back on the way up.
  const fields = page.locator("[data-scroll-path]");
  await expect(fields.getByRole("radio", { name: "From the right", exact: true })).toBeChecked();
  await expect(fields.getByLabel("Starts when it")).toHaveValue("enters");
  await expect(fields.getByLabel("Is in place when it")).toHaveValue("centre");
  await expect(fields).toContainText("back again when it is scrolled up");
  // Lisa's numbers are one step away.
  await expect(fields.getByRole("spinbutton")).toHaveCount(0);
  await fields.getByRole("button", { name: /Customise the path/ }).click();
  await expect(fields.getByRole("spinbutton").first()).toBeVisible();

  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Draft saved." })).toBeVisible();
  const sql = testDb();
  try {
    const [saved] = await sql`select draft from commerce.pages where id = ${pageId}`;
    const column = saved.draft.rows[1].columns[0];
    expect(column.motion).toEqual({ scroll: { effect: "path", path: { in: FROM_RIGHT } } });
  } finally {
    await sql.end();
  }
});

/** Where the moving column is drawn, against where it sits, and how much of it is shown. */
const pose = (part: Locator) =>
  part.evaluate((element) => {
    const drawn = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return { left: Math.round(drawn.left), width: Math.round(drawn.width), opacity: Number(style.opacity) };
  });

/** Scrolls the page so the part's middle (or its top, with `edge`) is `share` of the way down the screen, and waits two frames. */
async function scrollTo(page: Page, part: Locator, share: number, edge = false) {
  await part.evaluate(
    (element, [at, top]) => {
      const box = element.getBoundingClientRect();
      window.scrollTo(0, window.scrollY + box.top + (top ? 0 : box.height / 2) - window.innerHeight * at);
    },
    [share, edge] as const,
  );
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}

test("on the page the column comes in from the right as it is scrolled to, and goes back as it is scrolled up", async ({ page }) => {
  await page.goto(`/s/${E2E_STORE}/${SLUG}`);
  const part = page.locator('[data-fx-scroll="path"]');
  await expect(part).toHaveCount(1);
  await expect(part).toContainText("Comes in from the right");

  // In the middle of the screen it is in its place, whole and shown.
  await scrollTo(page, part, 0.5);
  await expect.poll(() => pose(part)).toMatchObject({ opacity: 1 });
  const placed = await pose(part);

  // Its top just come into view: to the right, smaller and hardly shown.
  await scrollTo(page, part, 0.99, true);
  await expect.poll(async () => (await pose(part)).left - placed.left).toBeGreaterThan(100);
  const entering = await pose(part);
  expect(entering.width).toBeLessThan(placed.width);
  expect(entering.opacity).toBeLessThan(0.2);

  // Back in the middle: in its place again; and scrolled up, it goes back the way it came.
  await scrollTo(page, part, 0.5);
  await expect.poll(async () => (await pose(part)).left).toBe(placed.left);
  await scrollTo(page, part, 0.9);
  await expect.poll(async () => (await pose(part)).left - placed.left).toBeGreaterThan(20);
});
