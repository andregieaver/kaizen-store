import path from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { handoffHash } from "../src/lib/admin-return";
import { signGrant } from "../src/lib/edit-grant";
import { newBlock } from "../src/lib/page-rows";

import { testDb } from "./db";

/**
 * *Customise* inside a showroom's room on a store's own host (D1067), where the admin's sign-in cannot be seen (D193): staff who came
 * from the admin get the chip, its press asks the admin for a pass and says what it was for, and the pass comes back into the room
 * with the panel open, not into editing the page's words. Then the look is saved as the person the pass was given to. Needs a build
 * with the store domain set, as CI's `hosts` job makes (see `e2e/store-hosts.spec.ts`).
 *
 * The admin's own route (`/api/platform/editor/grant`) needs a signed-in session, which no end-to-end test has (it is held by
 * `src/app/api/platform/editor/pass-routes.test.ts`): here its answer is stood in for, with a link signed by the key the server under
 * test was started with, as `e2e/inline-edit-hosts.spec.ts` does.
 *
 * With `E2E_SHOTS` set to a folder, each step is also kept there as a picture, drawn at twice the pixels.
 */
const domain = process.env.NEXT_PUBLIC_STORE_DOMAIN;
test.skip(!domain, "needs a build with NEXT_PUBLIC_STORE_DOMAIN set");

// The room is drawn in 3D and the test browser has no graphics card: it is told to draw 3D in software, which a browser does not do unasked.
test.use({
  launchOptions: {
    ...(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {}),
    args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"],
  },
  ...(process.env.E2E_SHOTS ? { deviceScaleFactor: 2 } : {}),
});

// Software 3D is slow: a room that a phone opens in a second takes this browser many.
const ROOM_MS = 90_000;
const STEP_MS = 30_000;

const key = Buffer.from(process.env.SETTINGS_ENCRYPTION_KEY ?? Buffer.alloc(32, 7).toString("base64"), "base64");
const onHost = (slug: string, at = "") => `http://${slug}.${domain}${at}`;

async function shot(page: Page, name: string) {
  if (process.env.E2E_SHOTS) await page.screenshot({ path: path.join(process.env.E2E_SHOTS, `${name}.png`) });
}

type Arranged = { slug: string; storeId: string; accountId: string; pageId: string };

/** A new store with its owner and the demo catalogue, and one published page that is a showroom of it. */
async function arrange(): Promise<Arranged> {
  const slug = `rom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
  const sql = testDb();
  try {
    const email = `${slug}@example.com`;
    const [request] = await sql`insert into commerce.access_requests (email, name, store_name) values (${email}, 'Kari', 'Karis Rom') returning id`;
    const [{ id: storeId }] = await sql`select commerce.approve_access_request(${request.id}, ${slug}, 'Karis Rom', null) as id`;
    const [{ id: accountId }] = await sql`select id from commerce.accounts where email = ${email}`;
    const content = {
      title: "Rommet",
      slug: "rom",
      thumbnail: null,
      seo: { title: "", description: "" },
      searchEngines: true,
      aiAssistants: true,
      categories: [],
      tags: [],
      rows: [{ id: "row-r", type: "row", layout: "1", columns: [{ id: "col-r", blocks: [{ ...newBlock("showroom", () => "visning") }] }] }],
    };
    const [page] = await sql`
      insert into commerce.pages (store_id, slug, draft, published, published_at)
      values (${storeId}, 'rom', ${sql.json(content as never)}, ${sql.json(content as never)}, now()) returning id`;
    return { slug, storeId, accountId, pageId: page.id };
  } finally {
    await sql.end();
  }
}

/** The route behind Customise as the page's own scripts call it. */
const ask = (page: Page, who: Arranged) =>
  page.evaluate(async (url) => (await fetch(url)).status, onHost(who.slug, `/api/platform/editor/showroom?store=${who.slug}&page=${who.pageId}&block=visning`));

function parts(page: Page) {
  const room = page.locator("dialog[data-showroom-room]");
  return { door: page.locator("[data-showroom]"), room, chip: room.locator("[data-showroom-customise]"), panel: room.locator("[data-showroom-panel]") };
}

/** Waits until the room is shown: its veil lifted, the works hung. */
async function roomShown(page: Page) {
  const { room } = parts(page);
  await expect(room).toBeVisible({ timeout: STEP_MS });
  await expect(room.locator(".kfs-veil[data-gone]")).toBeAttached({ timeout: ROOM_MS });
}

test("staff from the admin ask for a pass from inside the room, and come back into it with Customise open", async ({ page }) => {
  test.setTimeout(300_000);
  const who = await arrange();
  const failed: string[] = [];
  page.on("pageerror", (error) => failed.push(String(error)));
  await page.setViewportSize({ width: 1440, height: 900 });

  // The admin's answer to the chip's press: the store's own host, with a link for the person (what `/api/platform/editor/grant` sends).
  const asked: URL[] = [];
  await page.route(/\/api\/platform\/editor\/grant\?/, async (route) => {
    const url = new URL(route.request().url());
    asked.push(url);
    const pass = signGrant(key, { kind: "enter", storeId: who.storeId, store: who.slug, account: who.accountId }, Date.now());
    const enter = onHost(who.slug, `/api/platform/editor/enter?pass=${encodeURIComponent(pass)}&to=${encodeURIComponent(url.searchParams.get("to") ?? "/")}`);
    await route.fulfill({ status: 200, contentType: "text/html", body: `<!doctype html><script>location.replace(${JSON.stringify(enter)})</script>` });
  });

  // Someone the admin sent here (the link it opens the store with says which admin page they came from): no pass yet.
  await page.goto(`${onHost(who.slug, "/rom")}${handoffHash(`/admin/${who.slug}/pages`)}`);
  const { door, room, chip, panel } = parts(page);
  await expect(page.locator("[data-showroom][data-ready]")).toBeAttached({ timeout: STEP_MS });
  expect(await ask(page, who)).toBe(403);
  await door.getByRole("button", { name: "Gå inn i visningsrommet" }).click();
  await roomShown(page);

  // The chip is there before anyone is asked anything, and nothing of the panel with it.
  await expect(chip).toBeVisible({ timeout: STEP_MS });
  await expect(chip).toHaveAttribute("data-showroom-customise", "pass");
  await expect(chip).toHaveText("Customise");
  await expect(panel).toHaveCount(0);
  await shot(page, "customise-host-1-chip");

  // Its press goes to the admin for a pass to this page, and the pass comes back into the room, with Customise open.
  await chip.click();
  await roomShown(page);
  expect(asked).toHaveLength(1);
  expect(asked[0].origin).not.toBe(onHost(who.slug));
  expect(Object.fromEntries(asked[0].searchParams)).toEqual({ store: who.slug, to: "/rom" });
  await expect(page).toHaveURL(onHost(who.slug, "/rom"));
  await expect(panel).toBeVisible({ timeout: STEP_MS });
  await expect(chip).toHaveAttribute("aria-expanded", "true");
  // It was asked for the room, so the page's words are not opened for editing.
  await expect(page.getByRole("button", { name: "Done editing" })).toHaveCount(0);
  expect(await ask(page, who)).toBe(200);
  await shot(page, "customise-host-2-back");

  // The room changes at once, and Save writes it as the person the pass was given to.
  await panel.getByRole("radio", { name: "Evening" }).first().check();
  await panel.getByRole("button", { name: "Save", exact: true }).click();
  await expect(panel.locator(".kfsc-note")).toHaveText("Saved. Visitors see this room now.", { timeout: STEP_MS });
  const sql = testDb();
  try {
    const [row] = await sql`select published #> '{rows,0,columns,0,blocks,0,look}' as look from commerce.pages where id = ${who.pageId}`;
    expect(row.look).toMatchObject({ mood: "evening" });
    const [entry] = await sql`select account_id from commerce.audit_log where target_id = ${who.pageId} and action = 'store.page_showroom_edited'`;
    expect(entry).toMatchObject({ account_id: who.accountId });
  } finally {
    await sql.end();
  }
  await shot(page, "customise-host-3-saved");

  // A second arrival with the same note opens nothing: it was for that one return.
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(room).toBeHidden();
  await page.reload();
  await expect(page.locator("[data-showroom][data-ready]")).toBeAttached({ timeout: STEP_MS });
  await page.waitForTimeout(1000);
  await expect(room).toBeHidden();
  expect(failed).toEqual([]);
});

test("a visitor on the store's own host gets no chip, and the route gives them nothing", async ({ page }) => {
  test.setTimeout(240_000);
  const who = await arrange();
  await page.goto(onHost(who.slug, "/rom"));
  const { door, room, chip } = parts(page);
  await expect(page.locator("[data-showroom][data-ready]")).toBeAttached({ timeout: STEP_MS });
  await door.getByRole("button", { name: "Gå inn i visningsrommet" }).click();
  await roomShown(page);
  await expect(room.locator(".kfs-top .kfs-chip").first()).toBeVisible();
  await page.waitForTimeout(2000);
  await expect(chip).toHaveCount(0);
  expect(await ask(page, who)).toBe(403);
});
