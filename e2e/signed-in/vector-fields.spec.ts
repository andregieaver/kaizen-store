import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { testDb } from "../db";
import { E2E_STORE, OWNER } from "./accounts";

/**
 * A Lottie or Spline in the Animation component's settings (D972). Homer sees what is there and when it plays, four plain choices with a
 * line on each; a Spline scene is an address behind *Or show a Spline scene*, refused unless it is Spline's viewer, and then drawn on the
 * canvas in the shape he picks. Uploading a file needs Storage, which the signed-in run has not: the Lottie is in the page from the start.
 */
test.use({ storageState: OWNER.state, viewport: { width: 2000, height: 1000 } });

const SLUG = `vektor-${Date.now().toString(36)}`;
const base = `http://localhost:${process.env.PORT ?? 3000}`;
let pageId = "";

test.beforeAll(async () => {
  const sql = testDb();
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${E2E_STORE}`;
    const content = {
      title: "Vektor",
      slug: SLUG,
      thumbnail: null,
      seo: { title: "", description: "" },
      searchEngines: true,
      aiAssistants: true,
      categories: [],
      tags: [],
      rows: [
        {
          id: "row-vector",
          type: "row",
          layout: "2",
          columns: [
            {
              id: "col-lottie",
              blocks: [{ id: "spin", type: "animation", animation: null, vector: { kind: "lottie", url: `${base}/e2e-vector/spin.json`, width: 1600, height: 1600 }, alt: "A square turning", maxWidth: 240 }],
            },
            { id: "col-empty", blocks: [{ id: "scene", type: "animation", animation: null, alt: "" }] },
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

test.afterAll(async () => {
  const sql = testDb();
  try {
    await sql`delete from commerce.pages where id = ${pageId}::uuid`;
  } finally {
    await sql.end();
  }
});

/** Opens a block's settings: a press before the builder has hydrated opens nothing, so press until the panel is open. */
async function openBlock(page: Page, id: string) {
  const block = page.locator(`[data-builder-item="block"][data-builder-id="${id}"]`);
  // The click has its own short limit (CI run 49189129389): when the page moved after the hover, the pointer was no longer over the part, its
  // tools took no clicks and the row under them did, and a click without a limit waited there for the test's whole time instead of
  // letting the next try hover again.
  await expect(async () => {
    await block.hover();
    await block.locator(":scope > [data-builder-tools]").getByRole("button", { name: /^Edit \(/ }).click({ timeout: 2_000 });
    await expect(page.locator("[data-settings-panel]")).toBeVisible({ timeout: 1000 });
  }).toPass();
  return block;
}

test("a Lottie's panel says what it is and when it plays, and a Spline scene is added by its address", async ({ page }) => {
  await page.route("**/e2e-vector/spin.json", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: readFileSync(path.join(process.cwd(), "e2e/fixtures/animation/spin.json")) }),
  );
  await page.goto(`/admin/${E2E_STORE}/pages/${pageId}`);
  const spin = await openBlock(page, "spin");
  // On the canvas it plays as on the site.
  await expect(spin.locator("[data-kz-vector]")).toHaveAttribute("data-kz-vector", "ready", { timeout: 15_000 });

  const panel = page.locator("[data-settings-panel]");
  await expect(panel.locator('[data-vector-kind="lottie"]')).toHaveText("Lottie animation");
  const fields = panel.locator("[data-vector-fields]");
  await expect(fields.getByRole("radio", { name: "When it comes into view" })).toBeChecked();
  for (const name of ["While the pointer is over it", "When pressed", "With the scroll"]) await expect(fields.getByRole("radio", { name })).toBeVisible();
  await fields.getByText("With the scroll", { exact: true }).click();
  await expect(fields.getByRole("radio", { name: "With the scroll" })).toBeChecked();
  await expect(fields.getByText(/It follows the page/)).toBeVisible();
  await expect(panel.getByLabel("Description")).toHaveValue("A square turning");

  // The empty Animation: a Spline scene by its address.
  await panel.getByRole("button", { name: "Close" }).first().click();
  await expect(panel).toBeHidden();
  await openBlock(page, "scene");
  const spline = panel.locator("[data-vector-fields] details");
  await spline.locator("summary").click();
  const address = spline.getByLabel("The scene's public address");
  await address.fill("https://example.com/robot/");
  await expect(spline.getByText("A Spline scene's address starts https://my.spline.design/.")).toBeVisible();
  await expect(spline.getByRole("button", { name: "Show this scene" })).toBeDisabled();
  await address.fill("https://my.spline.design/e2e-robot");
  await spline.getByRole("button", { name: "Show this scene" }).click();

  const scene = page.locator('[data-builder-id="scene"] [data-kz-vector="spline"]');
  await expect(scene).toBeVisible();
  await expect(panel.locator('[data-vector-kind="spline"]')).toHaveText("Spline scene");
  // Wide at first; Square makes it square on the canvas.
  await expect(spline.getByRole("radio", { name: "Wide" })).toBeChecked();
  await spline.getByText("Square", { exact: true }).click();
  await expect.poll(async () => {
    const box = await scene.boundingBox();
    return box ? Math.round(box.width) === Math.round(box.height) : false;
  }).toBe(true);
  // Nothing from Spline until a visitor presses: the canvas shows the same press.
  await expect(scene.locator("iframe")).toHaveCount(0);

  await page.getByRole("button", { name: "Save draft" }).click();
  await expect.poll(async () => {
    const sql = testDb();
    try {
      const [row] = await sql`select draft from commerce.pages where id = ${pageId}::uuid`;
      const blocks = (row.draft as { rows: { columns: { blocks: { id: string; vector?: unknown; play?: string }[] }[] }[] }).rows[0].columns.flatMap((column) => column.blocks);
      return blocks.map((block) => [block.id, block.vector, block.play ?? null]);
    } finally {
      await sql.end();
    }
  }).toEqual([
    ["spin", { kind: "lottie", url: `${base}/e2e-vector/spin.json`, width: 1600, height: 1600 }, "scroll"],
    ["scene", { kind: "spline", url: "https://my.spline.design/e2e-robot/", width: 1600, height: 1600 }, null],
  ]);
});
