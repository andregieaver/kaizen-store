import { expect, test } from "@playwright/test";

import { testDb } from "../db";
import { E2E_STORE, OWNER } from "./accounts";

/**
 * "When clicked" in a part's Motion tab (D966): Homer picks what a button does and which part it shows; that part is then hidden until
 * clicked, faded with its eye on the canvas, and taking the click away shows it again.
 */
test.use({ storageState: OWNER.state, viewport: { width: 2000, height: 1000 } });

const SLUG = `klikk-${Date.now().toString(36)}`;
let pageId = "";

test.beforeAll(async () => {
  const sql = testDb();
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${E2E_STORE}`;
    const content = {
      title: "Klikk",
      slug: SLUG,
      thumbnail: null,
      seo: { title: "", description: "" },
      searchEngines: true,
      aiAssistants: true,
      categories: [],
      tags: [],
      rows: [
        {
          id: "row-click",
          type: "row",
          layout: "1",
          columns: [
            {
              id: "col-click",
              blocks: [
                { id: "btn-click", type: "button", label: "Read more", href: "#" },
                { id: "head-more", type: "heading", text: "The hidden words", level: 2 },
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

test("a button shows a part chosen from the page, which is hidden until clicked", async ({ page }) => {
  await page.goto(`/admin/${E2E_STORE}/pages/${pageId}`);
  const button = page.locator('[data-builder-item="block"]').filter({ hasText: "Read more" }).first();
  // A press before the builder has hydrated opens nothing: press until the panel is open. The panel shows at once and its fields when
  // their script has come (lazy/builder-fields.tsx), which on a busy CI machine took more than a second; the next try's hover then waited
  // behind the open panel until the test's time ran out (CI run 49144696928). So the retry waits for the panel only.
  // The click has its own short limit (CI run 49189129389): when the page moved after the hover, the pointer was no longer over the part, its
  // tools took no clicks and the row under them did, and a click without a limit waited there for the test's whole time instead of
  // letting the next try hover again.
  await expect(async () => {
    await button.hover();
    await button.locator(":scope > [data-builder-tools]").getByRole("button", { name: /^Edit \(/ }).click({ timeout: 2_000 });
    await expect(page.locator("[data-settings-panel]")).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(page.getByRole("tab", { name: "Motion" })).toBeVisible();
  await page.getByRole("tab", { name: "Motion" }).click();

  const fields = page.locator("[data-interactions]");
  await fields.getByLabel("What it does").selectOption({ label: "Show or hide a part" });
  const which = fields.getByLabel("Which part");
  await expect(which).toHaveValue("");
  // The parts are named by what they say; the button itself and what it holds are not offered.
  const offered = await which.locator("option").allTextContents();
  expect(offered.some((text) => text.includes("The hidden words"))).toBe(true);
  expect(offered.some((text) => text.includes("Read more") && text.startsWith("Button"))).toBe(false);
  await which.selectOption({ label: offered.find((text) => text.startsWith("Heading"))! });

  await expect(fields.getByLabel("Hidden until clicked")).toBeChecked();
  await expect(fields.getByLabel("Each click")).toHaveValue("toggle");
  // On the canvas the part is faded, as a part some visitors do not see is.
  const hidden = page.locator('[data-builder-id="head-more"] > .kz-head-more');
  await expect.poll(() => hidden.evaluate((el) => getComputedStyle(el).opacity)).toBe("0.4");

  // Nothing on click any more: the part is shown again, as nothing else shows it.
  await fields.getByLabel("What it does").selectOption({ label: "Nothing" });
  await expect.poll(() => hidden.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
});
