import { expect, test, type Page } from "@playwright/test";

import { testDb } from "../db";
import { realtimeRelay } from "../fixtures/realtime-relay";

import { ADMIN, ADMIN_NB } from "./accounts";

/**
 * Editing a page together, live (D989), on one of Kaizena Flow's own pages, which store pages share the editor and the beat with: two
 * people on the page see each other's faces, the part each has open is outlined in their colour and shielded for the other, a change
 * one makes comes into the other's page as it is made, and a save tells the other, whose next save is no conflict. Realtime is the
 * relay in `e2e/fixtures/realtime-relay.ts`; the shared draft's rules are `src/lib/page-live.test.ts`.
 */
const VIEW = { width: 1600, height: 1000 };
const SLUG = `live-${Date.now().toString(36)}`;
let pageId = "";

test.beforeAll(async () => {
  const sql = testDb();
  try {
    const heading = (id: string, text: string) => ({ id, type: "heading", text, level: 2 });
    const content = {
      title: "Live",
      slug: SLUG,
      thumbnail: null,
      seo: { title: "", description: "" },
      searchEngines: true,
      aiAssistants: true,
      categories: [],
      tags: [],
      rows: [{ id: "row-l", type: "row", layout: "1", columns: [{ id: "col-l", blocks: [heading("head-l", "Spring is here"), heading("head-m", "Summer comes")] }] }],
    };
    const [row] = await sql`
      insert into commerce.pages (store_id, type, slug, draft)
      values (null, 'page', ${SLUG}, ${sql.json(content)})
      returning id
    `;
    pageId = String(row.id);
  } finally {
    await sql.end();
  }
});

test.afterAll(async () => {
  const sql = testDb();
  try {
    await sql`delete from commerce.pages where id = ${pageId}`;
  } finally {
    await sql.end();
  }
});

const editor = () => `/admin/platform/pages/${pageId}`;
const block = (page: Page, id: string) => page.locator(`[data-builder-item="block"][data-builder-id="${id}"]`);

test("two people edit a page together, live", async ({ browser }) => {
  // The first to open the page hears of the second at its next beat (twenty seconds), and joins then.
  test.setTimeout(150_000);
  const relay = realtimeRelay();
  const pia = await browser.newContext({ storageState: ADMIN.state, viewport: VIEW });
  const per = await browser.newContext({ storageState: ADMIN_NB.state, viewport: VIEW });
  try {
    await relay.attach(pia);
    await relay.attach(per);
    const a = await pia.newPage();
    await a.goto(editor());
    await expect(block(a, "head-l")).toBeVisible();
    const b = await per.newPage();
    await b.goto(editor());
    await expect(block(b, "head-l")).toBeVisible();

    // Each sees the other's face.
    await expect(a.locator('[data-co-edit="live"]')).toContainText("Editing with you: Per Plattform", { timeout: 45_000 });
    await expect(b.locator('[data-co-edit="live"]')).toContainText("Redigerer med deg: Pia Platform", { timeout: 15_000 });

    // Per opens the first heading: Pia sees it outlined and named, and shielded.
    await block(b, "head-l").focus();
    await b.keyboard.press("Enter");
    const panel = b.getByRole("dialog");
    await expect(panel).toBeVisible();
    const held = a.locator('[data-live-part="head-l"]');
    await expect(held).toContainText("Per Plattform is editing this");
    const shield = held.locator("[data-live-shield]");
    await expect(shield).toBeVisible();
    // Pia's press on it opens nothing.
    await shield.click();
    await expect(a.getByRole("dialog")).toHaveCount(0);

    // What Per writes comes into Pia's page as it is written.
    const words = panel.getByRole("textbox").first();
    await words.fill("Spring is here, live");
    await expect(block(a, "head-l")).toContainText("Spring is here, live");

    // Pia changes the title meanwhile: it comes into Per's page.
    await a.getByLabel("Title", { exact: true }).fill("Live together");
    await expect(b.getByLabel("Tittel", { exact: true })).toHaveValue("Live together");

    // Per closes the heading: it is no longer held.
    await panel.getByRole("button", { name: "Ferdig" }).click();
    await expect(held).toHaveCount(0);
    await expect(a.locator("[data-live-shield]")).toHaveCount(0);

    // Pia saves the page as both have it; Per is told, and Per's own save after it is no conflict.
    await a.getByRole("button", { name: "Save draft" }).click();
    await expect(a.getByRole("status").filter({ hasText: "Draft saved." })).toBeVisible();
    await expect(b.getByText("Pia Platform lagret siden.")).toBeVisible();
    await block(b, "head-m").focus();
    await b.keyboard.press("Enter");
    await b.getByRole("dialog").getByRole("textbox").first().fill("Summer comes, saved by Per");
    await b.getByRole("dialog").getByRole("button", { name: "Ferdig" }).click();
    await expect(block(a, "head-m")).toContainText("Summer comes, saved by Per");
    await b.getByRole("button", { name: "Lagre utkast" }).click();
    await expect(b.locator('[data-co-edit="newer"]')).toHaveCount(0);
    await expect(b.getByRole("status").filter({ hasText: "Utkastet er lagret." })).toBeVisible();

    // The saved draft is the page both had.
    const sql = testDb();
    try {
      const [row] = await sql`select draft from commerce.pages where id = ${pageId}`;
      const draft = row.draft as { title: string; rows: { columns: { blocks: { text: string }[] }[] }[] };
      expect(draft.title).toBe("Live together");
      expect(draft.rows[0].columns[0].blocks.map((x) => x.text)).toEqual(["Spring is here, live", "Summer comes, saved by Per"]);
    } finally {
      await sql.end();
    }
  } finally {
    await pia.close();
    await per.close();
  }
});
