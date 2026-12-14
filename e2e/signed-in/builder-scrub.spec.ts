import { expect, test, type Page } from "@playwright/test";

import { testDb } from "../db";

import { E2E_STORE, OWNER } from "./accounts";

/**
 * The scroll scrubber (D985): under the Motion tab's scroll sample, a slider that scrolls the sample to any moment of its pass, with a
 * scroll path's waypoints marked on it; with the canvas playing motion, the canvas scrolls too, so the part on the page is seen at the
 * same moment.
 */
test.use({ storageState: OWNER.state, viewport: { width: 1600, height: 1000 } });

const SLUG = `spol-${Date.now().toString(36)}`;
let pageId = "";

/** A row of words tall enough to scroll past. */
const words = (id: string, text: string) => ({
  id,
  type: "row",
  layout: "1",
  height: 70,
  columns: [{ id: `${id}-c`, blocks: [{ id: `${id}-h`, type: "heading", text, level: 2 }] }],
});

test.beforeAll(async () => {
  const sql = testDb();
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${E2E_STORE}`;
    const moving = {
      id: "row-moving",
      type: "row",
      layout: "1",
      columns: [
        {
          id: "col-moving",
          blocks: [
            {
              id: "head-moving",
              type: "heading",
              text: "In from the right",
              level: 2,
              motion: { scroll: { effect: "path", path: { in: { x: 160, scale: 90, opacity: 0 }, out: { opacity: 0 } } } },
            },
          ],
        },
      ],
    };
    const content = {
      title: "Spol",
      slug: SLUG,
      thumbnail: null,
      seo: { title: "", description: "" },
      searchEngines: true,
      aiAssistants: true,
      categories: [],
      tags: [],
      rows: [words("row-before", "Before it"), moving, words("row-after", "After it"), words("row-end", "The end")],
    };
    const [row] = await sql`
      insert into commerce.pages (store_id, slug, draft, published, published_at)
      values (${store.id}, ${SLUG}, ${sql.json(content)}, ${sql.json(content)}, now()) returning id`;
    pageId = String(row.id);
  } finally {
    await sql.end();
  }
});

const part = (page: Page) => page.locator('[data-builder-item="block"][data-builder-id="head-moving"]');

/** Where the part's middle is in the box that scrolls it, as a share of that box's height (0.5: in its middle). */
const middleOnCanvas = (page: Page) =>
  part(page).evaluate((element) => {
    let scroller: HTMLElement | null = element.parentElement;
    while (scroller && !(["auto", "scroll"].includes(getComputedStyle(scroller).overflowY) && scroller.scrollHeight > scroller.clientHeight + 1)) {
      scroller = scroller.parentElement;
    }
    const box = element.getBoundingClientRect();
    const frame = scroller ? scroller.getBoundingClientRect() : { top: 0, height: window.innerHeight };
    return (box.top + box.height / 2 - frame.top) / frame.height;
  });

/** How far the Motion tab's scroll box is scrolled, as a share of how far it can go. */
const sampleScrolled = (page: Page) =>
  page.getByRole("region", { name: "Scroll this box to see the scroll effect" }).evaluate((box) => box.scrollTop / (box.scrollHeight - box.clientHeight));

test("the slider scrolls the sample and, with the preview on, the part on the canvas to the same moment", async ({ page }) => {
  await page.goto(`/admin/${E2E_STORE}/pages/${pageId}`);
  await expect(part(page)).toBeVisible();
  await page.getByRole("switch", { name: "Preview motion" }).click();
  await expect(part(page).locator("[data-builder-box]").first()).toHaveAttribute("data-fx-scroll", "path");

  await part(page).focus();
  await page.keyboard.press("Enter");
  const panel = page.getByRole("dialog");
  await panel.getByRole("tab", { name: "Motion" }).click();
  const slider = panel.getByRole("slider", { name: "Scrub through the scroll" });
  await expect(slider).toBeVisible();
  // A path that goes out: where it starts, arrives, starts to go and is gone.
  await expect(panel.locator("[data-scrub-mark]")).toHaveCount(4);

  await slider.fill("50");
  await expect(slider).toHaveAttribute("aria-valuetext", "50 % of the way through");
  await expect(panel.getByText("The part on the page moves with it.")).toBeVisible();
  // Halfway through its pass, the part's middle is in the middle of what shows it.
  await expect.poll(() => middleOnCanvas(page)).toBeCloseTo(0.5, 1);

  await slider.fill("0");
  await expect.poll(() => sampleScrolled(page)).toBe(0);
  await slider.fill("100");
  await expect.poll(() => sampleScrolled(page)).toBeGreaterThan(0.6);

  // Scrolling the box by hand moves the slider.
  await page.getByRole("region", { name: "Scroll this box to see the scroll effect" }).evaluate((box) => box.scrollTo({ top: 0 }));
  await expect(slider).toHaveValue("0");

  // Play through runs there and back, and the button stops it.
  await panel.getByRole("button", { name: "Play through" }).click();
  await expect(panel.getByRole("button", { name: "Stop" })).toBeVisible();
  await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThan(20);
  await panel.getByRole("button", { name: "Stop" }).click();
  await expect(panel.getByRole("button", { name: "Play through" })).toBeVisible();
});
