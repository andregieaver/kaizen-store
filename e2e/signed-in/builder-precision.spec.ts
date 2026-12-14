import { expect, test, type Locator, type Page } from "@playwright/test";

import { testDb } from "../db";
import { ADMIN, E2E_STORE, OWNER } from "./accounts";

/**
 * The builder's precision tools (D977): Measure draws rulers and a part's size, Alt shows the distances from the part with the focus,
 * the arrow keys nudge a part (Shift by ten) and Ctrl or Cmd moves it one place, Shift + click chooses several to align, and the Checks
 * tab says what the page weighs. The tools load when the canvas is first pointed at, and the canvas does not move when they come. The store's
 * builder and Kaizena Flow's own (the same builder).
 */
test.use({ storageState: OWNER.state, viewport: { width: 1600, height: 1000 } });

const SLUG = `presisjon-${Date.now().toString(36)}`;
/** A picture the server itself serves, at the address the browser opens the admin on, so it can be weighed (a page's pictures are web addresses). */
const PICTURE = `http://localhost:${process.env.PORT ?? 3000}/demo/bike.svg`;
let pageId = "";

test.beforeAll(async () => {
  const sql = testDb();
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${E2E_STORE}`;
    const paragraph = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
    const content = {
      title: "Presisjon",
      slug: SLUG,
      thumbnail: null,
      seo: { title: "", description: "" },
      searchEngines: true,
      aiAssistants: true,
      categories: [],
      tags: [],
      rows: [
        {
          id: "row-measure",
          type: "row",
          layout: "1",
          columns: [
            {
              id: "col-measure",
              blocks: [
                { id: "head-first", type: "heading", text: "The first words", level: 2 },
                { id: "text-second", type: "richText", doc: paragraph("The second words, a line of text.") },
                { id: "text-third", type: "richText", doc: paragraph("The third words, another line.") },
              ],
            },
          ],
        },
        {
          id: "row-picture",
          type: "row",
          layout: "1",
          columns: [{ id: "col-picture", blocks: [{ id: "pic-weight", type: "image", image: { url: PICTURE, width: 640, height: 480, alt: "A bike" }, caption: "" }] }],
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
/** Where a part's drawn box is on the page, in pixels. */
const topOf = async (part: Locator) => (await part.locator(":scope > [data-builder-box]").boundingBox())!.y;
const order = (page: Page) => page.locator('[data-builder-item="block"]').evaluateAll((parts) => parts.map((part) => (part as HTMLElement).dataset.builderId));

/**
 * Switches Measure on and waits for its rulers: the tools load on the press, and a press before the builder has hydrated does
 * nothing, so it presses again only while the switch is still off (a second press would switch it off).
 */
async function measureOn(page: Page) {
  const measure = page.getByRole("button", { name: "Measure" });
  await expect(async () => {
    if ((await measure.getAttribute("aria-pressed")) !== "true") await measure.click({ timeout: 2_000 });
    await expect(page.locator('[data-builder-ruler="top"]')).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
}

async function openBuilder(page: Page) {
  await page.goto(`/admin/${E2E_STORE}/pages/${pageId}`);
  await expect(block(page, "head-first")).toBeVisible();
  await measureOn(page);
}

test("the tools load when the canvas is first pointed at, and it stays where it is when they come", async ({ page }) => {
  await page.goto(`/admin/${E2E_STORE}/pages/${pageId}`);
  const canvasPage = page.locator("[data-builder-page]");
  await expect(block(page, "head-first")).toBeVisible();
  // Not with the page: a screen that is only looked at never fetches them.
  await page.waitForTimeout(1_500);
  await expect(page.locator("[data-builder-measure]")).toHaveCount(0);
  const before = (await canvasPage.boundingBox())!;
  // Pointed at (again until the page's scripts listen), and in once their layer is drawn over the page.
  await expect(async () => {
    await page.mouse.move(0, 0);
    await block(page, "head-first").hover();
    await expect(page.locator("[data-builder-measure]")).toBeAttached({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  await page.waitForTimeout(500);
  const after = (await canvasPage.boundingBox())!;
  expect({ x: after.x, y: after.y }).toEqual({ x: before.x, y: before.y });
});

test("Measure draws rulers and the size of the part pointed at, and Shift + R takes them away", async ({ page }) => {
  await openBuilder(page);
  await expect(page.locator('[data-builder-ruler="left"]')).toBeVisible();
  // The top ruler has a lane of its own, inside the canvas and clear of the first row's tools (its own, its column's, its parts').
  const ruler = (await page.locator('[data-builder-ruler="top"]').boundingBox())!;
  const canvas = (await page.locator("[data-builder-page]").locator("..").boundingBox())!;
  expect(ruler.y - 12).toBeGreaterThanOrEqual(canvas.y);
  for (const tools of await page.locator('[data-builder-item="row"]').first().locator("[data-builder-tools]").all()) {
    const box = (await tools.boundingBox())!;
    expect(box.y >= ruler.y + ruler.height || box.y + box.height <= ruler.y, `${await tools.textContent()} clear of the ruler`).toBe(true);
  }
  await block(page, "head-first").hover();
  await expect(page.locator("[data-builder-sized]")).toHaveText(/^\d+ × \d+$/);
  // Off with its key, as long as nothing takes typing.
  await block(page, "head-first").focus();
  await page.keyboard.press("Shift+R");
  await expect(page.locator('[data-builder-ruler="top"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Measure" })).toHaveAttribute("aria-pressed", "false");
});

test("the arrow keys nudge the part with the focus, Shift by ten, and Ctrl + arrow moves it one place", async ({ page }) => {
  await openBuilder(page);
  const second = block(page, "text-second");
  await second.focus();
  const before = await topOf(second);
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("status").filter({ hasText: "Moved down 1 px" })).toBeVisible();
  await expect.poll(async () => Math.round((await topOf(second)) - before)).toBe(1);
  await page.keyboard.press("Shift+ArrowDown");
  await expect.poll(async () => Math.round((await topOf(second)) - before)).toBe(11);
  // Only that part moved: the one under it stays where it was.
  await page.keyboard.press("Shift+ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect.poll(async () => Math.round((await topOf(second)) - before)).toBe(0);

  // One place up: it is first now, and keeps the focus.
  await page.keyboard.press("ControlOrMeta+ArrowUp");
  await expect.poll(() => order(page)).toEqual(["text-second", "head-first", "text-third", "pic-weight"]);
  await expect(page.getByRole("status").filter({ hasText: "Now place 1" })).toBeVisible();
  await expect(second).toBeFocused();
  await page.keyboard.press("ControlOrMeta+ArrowUp");
  await expect(page.getByRole("status").filter({ hasText: "It is already at the end" })).toBeVisible();
});

test("Alt shows the distances from the part with the focus to the one pointed at", async ({ page }) => {
  await openBuilder(page);
  await block(page, "head-first").focus();
  await page.keyboard.down("Alt");
  await block(page, "text-third").hover();
  const gaps = page.locator("[data-builder-gap]");
  await expect(gaps.first()).toBeVisible();
  const values = await gaps.evaluateAll((lines) => lines.map((line) => Number(line.getAttribute("data-builder-gap"))));
  expect(values.every((value) => Number.isFinite(value) && value > 0)).toBe(true);
  await page.keyboard.up("Alt");
  await expect(gaps).toHaveCount(0);
});

test("Shift + click chooses several parts, and Centre aligns them at once", async ({ page }) => {
  await openBuilder(page);
  await block(page, "head-first").click({ modifiers: ["Shift"] });
  await block(page, "text-second").click({ modifiers: ["Shift"] });
  const bar = page.getByRole("toolbar", { name: "2 parts chosen" });
  await expect(bar).toBeVisible();
  await expect(page.locator("[data-builder-picked]")).toHaveCount(2);
  // Three or more one under another can be spaced evenly; two cannot.
  await expect(bar.getByRole("button", { name: "Space evenly" })).toBeDisabled();
  await bar.getByRole("button", { name: "Centre" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Aligned 2 parts" })).toBeVisible();
  await expect.poll(() => block(page, "head-first").locator("h2").evaluate((el) => getComputedStyle(el).textAlign)).toBe("center");
  await bar.getByRole("button", { name: "Clear" }).click();
  await expect(page.locator("[data-builder-picked]")).toHaveCount(0);
});

/** Opens the Checks tab and waits for the page's weight in it. */
async function weightIn(page: Page) {
  await page.getByRole("tab", { name: /^Checks/ }).click();
  const weight = page.getByRole("region", { name: "Page weight" });
  await expect(weight.getByRole("status")).toHaveText(/\d.*(Light|Fair|Heavy)$/, { timeout: 30_000 });
  return weight;
}

test("the Checks tab says what the page weighs, and what it is made of", async ({ page }) => {
  await openBuilder(page);
  const weight = await weightIn(page);
  await expect(weight).toHaveAttribute("data-builder-weight", /^\d+$/);
  await expect(weight.getByText("Light is up to 1 MB, fair up to 3 MB.")).toBeVisible();
  // The page's one picture, among the heaviest files, and Show takes the canvas to it.
  await expect(weight.getByText("Pictures (1)")).toBeVisible();
  const file = weight.getByRole("listitem").filter({ hasText: "bike.svg" });
  await file.getByRole("button", { name: "Show" }).click();
  await expect(block(page, "pic-weight")).toBeFocused();
});

test.describe("Kaizena Flow's page builder", () => {
  test.use({ storageState: ADMIN.state });

  test("has Measure and the page's weight too", async ({ page }) => {
    await page.goto("/admin/platform/pages/new");
    await measureOn(page);
    await weightIn(page);
  });
});
