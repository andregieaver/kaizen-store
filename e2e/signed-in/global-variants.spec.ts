import { expect, test } from "@playwright/test";

import { testDb } from "../db";
import { E2E_STORE, OWNER } from "./accounts";

/**
 * A global's settings and variants (D967): inside a use, Homer makes a heading's words each page's own with one choice; New variant
 * makes a copy of the global that this use switches to, and the Variant choice switches it back.
 */
test.use({ storageState: OWNER.state, viewport: { width: 2000, height: 1000 } });

const RUN = Date.now().toString(36);
const NAME = `Call to action ${RUN}`;
const SLUG = `variant-${RUN}`;
const ROW = crypto.randomUUID();
const HEAD = crypto.randomUUID();
let globalId = "";
let pageId = "";

test.beforeAll(async () => {
  const sql = testDb();
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${E2E_STORE}`;
    const cta = {
      id: ROW,
      type: "row",
      layout: "1",
      columns: [
        {
          id: crypto.randomUUID(),
          blocks: [
            { id: HEAD, type: "heading", text: "Ready to start?", level: 2 },
            { id: crypto.randomUUID(), type: "button", label: "Start", href: "/start" },
          ],
        },
      ],
    };
    const [part] = await sql`
      insert into commerce.saved_parts (store_id, kind, name, content, global) values (${store.id}, 'row', ${NAME}, ${sql.json(cta)}, true)
      returning id`;
    globalId = String(part.id);
    // The page's use has the global's own ids (the mask between them is nothing), marked with the global's id.
    const content = {
      title: "Variant",
      slug: SLUG,
      thumbnail: null,
      seo: { title: "", description: "" },
      searchEngines: true,
      aiAssistants: true,
      categories: [],
      tags: [],
      rows: [{ ...cta, global: globalId }],
    };
    const [row] = await sql`
      insert into commerce.pages (store_id, slug, draft) values (${store.id}, ${SLUG}, ${sql.json(content)}) returning id`;
    pageId = String(row.id);
  } finally {
    await sql.end();
  }
});

test.afterAll(async () => {
  const sql = testDb();
  try {
    await sql`delete from commerce.pages where id = ${pageId}::uuid`;
    await sql`delete from commerce.saved_parts where id = ${globalId}::uuid or family = ${globalId}::uuid`;
  } finally {
    await sql.end();
  }
});

test("a heading's words become each page's own, and a new variant is made and switched back", async ({ page }) => {
  await page.goto(`/admin/${E2E_STORE}/pages/${pageId}`);
  const heading = page.locator('[data-builder-item="block"]').filter({ hasText: "Ready to start?" }).first();
  // A press before the builder has hydrated opens nothing: press until the panel is open. The panel shows at once and its fields when
  // their script has come (lazy/builder-fields.tsx), which on a busy CI machine took more than a second; the next try's hover then waited
  // behind the open panel until the test's time ran out (CI run 49144696928). So the retry waits for the panel only.
  // The click has its own short limit (CI run 49189129389): when the page moved after the hover, the pointer was no longer over the part, its
  // tools took no clicks and the row under them did, and a click without a limit waited there for the test's whole time instead of
  // letting the next try hover again.
  await expect(async () => {
    await heading.hover();
    await heading.locator(":scope > [data-builder-tools]").getByRole("button", { name: /^Edit \(/ }).click({ timeout: 2_000 });
    await expect(page.locator("[data-settings-panel]")).toBeVisible({ timeout: 1000 });
  }).toPass();
  const own = page.getByLabel("Each page's own");
  await expect(own).toHaveValue("none");
  await own.selectOption({ label: "Its words" });
  await expect(own).toHaveValue("words");
  await page.getByRole("button", { name: "Done" }).click();

  // The row: a use of the global, with New variant beside Unlink.
  const row = page.locator('[data-builder-item="row"]').first();
  await row.getByRole("button", { name: /^Settings \(row \d+\)/ }).press("Enter");
  // The panel says whose use it is (the canvas's row label says it too).
  const panel = page.locator("[data-settings-panel]");
  await expect(panel.getByText(`Global: ${NAME}`, { exact: true })).toBeVisible();
  await expect(page.locator("[data-variant-choice]")).toHaveCount(0);
  await page.getByRole("button", { name: "New variant" }).click();
  const dialog = page.getByRole("dialog", { name: `New variant of ${NAME}` });
  await expect(dialog.getByRole("textbox", { name: "Name" })).toHaveValue(`${NAME} 2`);
  await expect(dialog.getByRole("checkbox")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);

  // This use is the variant's now; the Variant choice offers both, and switches back.
  await row.getByRole("button", { name: /^Settings \(row \d+\)/ }).press("Enter");
  const choice = page.locator("[data-variant-choice]");
  await expect(choice).toBeVisible();
  await expect(choice.locator("option")).toHaveText([NAME, `${NAME} 2`]);
  await expect(panel.getByText(`Global: ${NAME} 2`, { exact: true })).toBeVisible();
  const sql = testDb();
  try {
    const [variant] = await sql`select id, global, family from commerce.saved_parts where name = ${`${NAME} 2`}`;
    expect(variant).toMatchObject({ global: true, family: globalId });
    await expect(choice).toHaveValue(String(variant.id));
  } finally {
    await sql.end();
  }
  await choice.selectOption({ label: NAME });
  await expect(choice).toHaveValue(globalId);
  await expect(panel.getByText(`Global: ${NAME}`, { exact: true })).toBeVisible();
  // The heading's words stay this page's own through the switches.
  await expect(page.getByRole("heading", { name: "Ready to start?" })).toBeVisible();
});
