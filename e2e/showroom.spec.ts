import path from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { newBlock } from "../src/lib/page-rows";

import { storePageWith, testDb } from "./db";

/**
 * A showroom (D1047): a store's products hung as works in a 3D gallery room, entered from a still picture on the page. The page loads no
 * 3D: Three.js and the room come on the press of Enter. The same works stand under the door as an ordinary product grid, which is all a
 * browser without 3D gets. The test store hangs the demo catalogue, whose pictures are drawings (SVG files that say no size of their
 * own): the room reads each file and gives it one, so they hang as photographs do.
 *
 * A showroom may name the dates its works can be bought between (D1053): the room stays open to look at, and outside the dates the door,
 * each label, each tile and each work's own page say when in place of a button.
 *
 * With `E2E_SHOTS` set to a folder, each step is also kept there as a picture.
 */

// The room is drawn in 3D and the test browser has no graphics card: it is told to draw 3D in software, which a browser does not do unasked.
test.use({
  launchOptions: {
    ...(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {}),
    args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"],
  },
});

// Software 3D is slow: a room that a phone opens in a second takes this browser many.
const ROOM_MS = 90_000;
const STEP_MS = 30_000;

async function shot(page: Page, name: string) {
  if (process.env.E2E_SHOTS) await page.screenshot({ path: path.join(process.env.E2E_SHOTS, `${name}.png`) });
}

const showroom = (id: string) => ({ ...newBlock("showroom", () => id) });

/** A moment so many days from now, as the builder keeps it. */
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

/**
 * A store's page whose showroom hangs the works tagged Nyhet (the tote bag, sold from its label, and the notebook) and names the dates they
 * can be bought between (D1053). The tag is the new store's own, so the showroom is written once the store is made: nothing of the store
 * is cached before the first request. Returns the page's address and the tote bag's own page.
 */
async function datedShowroom(name: string, dates: { buyFrom?: string; buyUntil?: string }) {
  const url = await storePageWith(name, [showroom("visning")]);
  const slug = url.split("/")[2];
  const sql = testDb();
  try {
    const [tag] = await sql`
      select t.id from commerce.terms t join commerce.stores s on s.id = t.store_id
       where s.slug = ${slug} and t.content_type = 'product' and t.kind = 'tag' and t.slug = 'nyhet'`;
    const block = sql.json({ ...showroom("visning"), tags: [tag.id], ...dates });
    const changed = await sql`
      update commerce.pages p
         set draft = jsonb_set(p.draft, '{rows,0,columns,0,blocks,0}', ${block}::jsonb), published = jsonb_set(p.published, '{rows,0,columns,0,blocks,0}', ${block}::jsonb)
        from commerce.stores s where s.slug = ${slug} and p.store_id = s.id and p.slug = 'side'
      returning p.id`;
    expect(changed).toHaveLength(1);
    // Settings, Products: the store's tiles say the stock left and sell what needs no choosing, so the list under the door could sell too.
    await sql`insert into commerce.product_settings (store_id, tile_stock, tile_quantity) select id, true, true from commerce.stores where slug = ${slug}`;
  } finally {
    await sql.end();
  }
  return { url, product: `/s/${slug}/p/demo-handlenett` };
}

/** The tote bag's tile in the list under the door. */
const toteTile = (page: Page) => page.locator("li[data-item-id]").filter({ hasText: "Demo: Handlenett i lerret" });

/** The door once it answers presses (it says so on itself), and the room it opens. */
function parts(page: Page) {
  const door = page.locator("[data-showroom]");
  const room = page.locator("dialog[data-showroom-room]");
  return { door, room, enter: door.getByRole("button", { name: "Gå inn i visningsrommet" }), label: room.locator(".kfs-label") };
}

/** Presses Enter once the door answers, and waits until the room is shown: its veil lifted, the works hung. */
async function enterRoom(page: Page) {
  const { door, room, enter } = parts(page);
  await expect(page.locator("[data-showroom][data-ready]")).toBeAttached({ timeout: STEP_MS });
  await enter.click();
  await expect(room).toBeVisible({ timeout: STEP_MS });
  await expect(room.locator(".kfs-veil[data-gone]")).toBeAttached({ timeout: ROOM_MS });
  return { door, room };
}

test("a showroom's page loads no 3D until Enter is pressed; the room opens, the arrow keys walk the works and Escape steps back and out", async ({ page }) => {
  test.setTimeout(240_000);
  const url = await storePageWith("visningsrom", [showroom("visning")]);
  const failed: string[] = [];
  page.on("pageerror", (error) => failed.push(String(error)));
  const scripts: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "script") scripts.push(request.url());
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(url);
  const { door, room, enter, label } = parts(page);

  // The door is the server's HTML: a still picture with the first works on its wall, how many hang, the heading and Enter.
  await expect(door.getByRole("heading", { level: 2, name: "Gå inn i visningsrommet" })).toBeVisible();
  await expect(door.locator(".kfs-count")).toHaveText(/^\d+ verk/);
  await expect(enter).toBeVisible();
  // A drawing on the still picture is given room, so it never shrinks to its frame alone.
  const first = await door.locator(".kfs-spot img").first().boundingBox();
  expect(first!.width).toBeGreaterThan(60);
  expect(Math.abs(first!.width - first!.height)).toBeLessThan(2);

  // Under it, the same works as an ordinary product grid: three across on a computer.
  await expect(page.getByRole("heading", { level: 3, name: "Alle verkene" })).toBeVisible();
  const tiles = page.locator(".kfs-list + * li, .kfs-list ~ * article").filter({ has: page.locator("a[href*='/p/']") });
  const hung = await tiles.count();
  expect(hung).toBeGreaterThanOrEqual(3);
  const boxes = await Promise.all([0, 1, 2].map((index) => tiles.nth(index).boundingBox()));
  expect(Math.abs(boxes[0]!.y - boxes[1]!.y)).toBeLessThan(2);
  expect(Math.abs(boxes[1]!.y - boxes[2]!.y)).toBeLessThan(2);
  expect(boxes[1]!.x).toBeGreaterThan(boxes[0]!.x + boxes[0]!.width - 1);
  await shot(page, "showroom-1-door");

  // No 3D has been fetched or run: the room's code and Three.js come on the press.
  await expect(page.locator("[data-showroom][data-ready]")).toBeAttached({ timeout: STEP_MS });
  expect(await page.evaluate(() => "__THREE__" in window)).toBe(false);
  const before = scripts.length;

  await enterRoom(page);
  expect(await page.evaluate(() => typeof (window as unknown as { __THREE__?: string }).__THREE__)).toBe("string");
  expect(scripts.length).toBeGreaterThan(before);
  await shot(page, "showroom-2-room");

  // The room starts by the door, looking around; the label says how many works hang and offers the first.
  await expect(label.getByRole("heading", { level: 2 })).toHaveText("Se deg rundt");
  await label.getByRole("button", { name: "Start med det første" }).click();
  await expect(label.locator(".kfs-of")).toHaveText(`1 av ${hung}`, { timeout: STEP_MS });
  const firstTitle = await label.getByRole("heading", { level: 2 }).innerText();
  expect(firstTitle).toMatch(/^Demo: /);
  await expect(label.getByRole("link", { name: "Se produktet" })).toBeVisible();
  await shot(page, "showroom-3-work");

  // The arrow keys walk the works, wherever the focus is in the room.
  await page.keyboard.press("ArrowRight");
  await expect(label.locator(".kfs-of")).toHaveText(`2 av ${hung}`, { timeout: STEP_MS });
  await expect(label.getByRole("heading", { level: 2 })).not.toHaveText(firstTitle);
  await page.keyboard.press("ArrowLeft");
  await expect(label.locator(".kfs-of")).toHaveText(`1 av ${hung}`, { timeout: STEP_MS });

  // Look around steps back from the work; Escape does too, and leaves the room the next time.
  await label.getByRole("button", { name: "Se deg rundt" }).click();
  await expect(label.getByRole("heading", { level: 2 })).toHaveText("Se deg rundt", { timeout: STEP_MS });
  await page.keyboard.press("ArrowRight");
  await expect(label.locator(".kfs-of")).toHaveText(/^\d+ av \d+$/, { timeout: STEP_MS });
  await page.keyboard.press("Escape");
  await expect(label.getByRole("heading", { level: 2 })).toHaveText("Se deg rundt", { timeout: STEP_MS });
  await expect(room).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(room).toBeHidden();
  await expect(enter).toBeVisible();
  expect(failed).toEqual([]);
});

test("a link to one work opens the room in front of it, and its label says its size, adds it to the cart and copies its link", async ({ page }) => {
  test.setTimeout(240_000);
  const url = await storePageWith("visningsrom-lenke", [showroom("visning")]);
  // Every product gets a size of its own (D1050), and the tote bag another, said to come without a frame: nothing of the new store is
  // cached before the first request, so the page reads them.
  const sql = testDb();
  try {
    const slug = url.split("/")[2];
    await sql`update commerce.product_variants v set width_mm = 500, height_mm = 700 from commerce.stores s where s.slug = ${slug} and v.store_id = s.id`;
    await sql`
      update commerce.product_variants v set width_mm = 380, height_mm = 425, framed = false
        from commerce.stores s, commerce.products p
       where s.slug = ${slug} and p.store_id = s.id and p.handle = 'demo-handlenett' and v.store_id = s.id and v.product_id = p.id`;
  } finally {
    await sql.end();
  }
  // What the label's link copies, kept where the test can read it (a headless browser's clipboard cannot be read).
  await page.addInitScript(() => {
    const kept: string[] = [];
    (window as unknown as { copied: string[] }).copied = kept;
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text: string) => void kept.push(text) } });
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${url}#showroom=demo-handlenett`);
  const { door, room, label } = parts(page);
  await expect(room).toBeVisible({ timeout: STEP_MS });
  await expect(room.locator(".kfs-veil[data-gone]")).toBeAttached({ timeout: ROOM_MS });

  // The work the link names is in front, with its price as the store shows it.
  await expect(label.getByRole("heading", { level: 2 })).toHaveText("Demo: Handlenett i lerret");
  await expect(label.locator(".kfs-body > .kfs-price")).toContainText("kr");
  // Its own size and frame as its product says them, the decimal as Norwegian writes it; with a size on every work the door promises one.
  await expect(label.locator(".kfs-meta")).toHaveText("38 × 42,5 cm · Uten ramme");
  await expect(door).toContainText("med tittel, mål og pris på veggen");
  // The one work said to come without a frame hangs bare, on the still picture as in the room; the others keep the room's frame.
  await expect(door.locator(".kfs-spot[data-bare] img")).toHaveAttribute("src", /tote\.svg$/);
  await expect(door.locator(".kfs-spot[data-bare]")).toHaveCount(1);
  await shot(page, "showroom-4-sized");

  // A product that needs no choosing is sold from the wall; with stock left it has no sticker (D1052).
  const buy = label.getByRole("button", { name: "Legg i handlekurven", disabled: false });
  await expect(buy).toBeVisible({ timeout: STEP_MS });
  await expect(label.locator(".kfs-sold")).toHaveCount(0);
  await buy.click();
  await expect(label.getByRole("link", { name: "Gå til handlekurven" })).toBeVisible({ timeout: STEP_MS });
  await expect(room.locator(".kfs-top a")).toContainText("1");
  await shot(page, "showroom-5-added");

  await label.getByRole("button", { name: "Kopier lenke" }).click();
  await expect(room.locator(".kfs-toast")).toHaveText("Lenken er kopiert.");
  const copied = await page.evaluate(() => (window as unknown as { copied: string[] }).copied);
  expect(copied).toEqual([`${new URL(url, page.url()).href}#showroom=demo-handlenett`]);
});

test("a work that is sold keeps hanging with a sticker in the owner's words: on the still picture, and on its label in the room", async ({ page }) => {
  test.setTimeout(240_000);
  const url = await storePageWith("visningsrom-solgt", [{ ...showroom("visning"), stickerText: "Ervervet" }]);
  // The mug has none left: its stock is asked as the page is seen, never kept with the page.
  const sql = testDb();
  try {
    const slug = url.split("/")[2];
    const emptied = await sql`
      update commerce.inventory_levels l set on_hand = 0
        from commerce.stores s, commerce.products p, commerce.product_variants v
       where s.slug = ${slug} and p.store_id = s.id and p.handle = 'demo-keramikkopp' and v.store_id = s.id and v.product_id = p.id
         and l.store_id = s.id and l.variant_id = v.id
      returning l.variant_id`;
    expect(emptied.length).toBeGreaterThan(0);
  } finally {
    await sql.end();
  }
  const asked: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/shop/tiles")) asked.push(request.url());
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(url);
  const { door, room, label } = parts(page);
  // On the still picture the sold work has the sticker under it, in the owner's words; a work with stock left has none.
  const spot = (file: string) => door.locator(".kfs-spot", { has: page.locator(`img[src$="${file}"]`) });
  await expect(spot("mug.svg").locator(".kfs-sticker")).toHaveText("Ervervet", { timeout: STEP_MS });
  await expect(spot("mug.svg").locator(".kfs-sticker")).toBeVisible();
  await expect(spot("tote.svg")).toHaveCount(1);
  await expect(spot("tote.svg").locator(".kfs-sticker")).toHaveCount(0);
  // Asked once, for every work of the room together.
  expect(asked).toHaveLength(1);
  // It still hangs: as many works as before, and it is in the list under the door.
  await expect(door.locator(".kfs-count")).toHaveText(/^\d+ verk/);
  await shot(page, "showroom-6-sold-door");

  // In the room its label says so in the same words, in place of the stock's own sentence, and offers its page, not the cart.
  await page.evaluate(() => {
    window.location.hash = "showroom=demo-keramikkopp";
  });
  await expect(room).toBeVisible({ timeout: STEP_MS });
  await expect(room.locator(".kfs-veil[data-gone]")).toBeAttached({ timeout: ROOM_MS });
  await expect(label.getByRole("heading", { level: 2 })).toHaveText("Demo: Keramikkopp");
  await expect(label.locator(".kfs-sold")).toHaveText("Ervervet", { timeout: STEP_MS });
  await expect(label.locator(".kfs-stock")).toHaveCount(0);
  await expect(label.getByRole("button", { name: "Legg i handlekurven" })).toHaveCount(0);
  await expect(label.getByRole("link", { name: "Se produktet" })).toBeVisible();
  // The stock was asked again as the room opened: what was true when the page arrived may be sold by now.
  expect(asked.length).toBeGreaterThanOrEqual(2);
  await shot(page, "showroom-7-sold-label");

});

test("before the date its works can be bought from, a showroom is open to look at and says the date on its door, labels, tiles and product pages in place of a button", async ({ page }) => {
  test.setTimeout(240_000);
  const { url, product } = await datedShowroom("visningsrom-for", { buyFrom: inDays(3) });
  // A moment in the store's own time zone, with the zone's name: "21. desember 2026 kl. 18:00 CET".
  const moment = String.raw`\d{1,2}\. \p{L}+ \d{4} kl\. \d{2}:\d{2} \S+`;

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${url}#showroom=demo-handlenett`);
  const { door, room, label } = parts(page);
  await expect(room).toBeVisible({ timeout: STEP_MS });
  await expect(room.locator(".kfs-veil[data-gone]")).toBeAttached({ timeout: ROOM_MS });

  // The room opens as ever. The work's label says when it can be bought, and offers its page, not the cart.
  await expect(label.getByRole("heading", { level: 2 })).toHaveText("Demo: Handlenett i lerret");
  await expect(label.locator('.kfs-stock[data-dates="closed"]')).toHaveText(new RegExp(`^Kan kjøpes fra ${moment}$`, "u"), { timeout: STEP_MS });
  await expect(label.locator(".kfs-sold")).toHaveCount(0);
  await expect(label.getByRole("button", { name: "Legg i handlekurven" })).toHaveCount(0);
  await expect(label.getByRole("link", { name: "Se produktet" })).toBeVisible();
  await shot(page, "showroom-8-dates-label");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(room).toBeHidden();

  // The door says it of all its works, and the tile under it of its own: no sticker (it is not sold), and no button.
  await expect(door.locator('.kfs-dates[data-dates="before"]')).toHaveText(new RegExp(`^Verkene kan kjøpes fra ${moment}$`, "u"));
  await expect(door.locator(".kfs-sticker")).toHaveCount(0);
  const tile = toteTile(page);
  await expect(tile.locator('[data-tile-stock="dates"]')).toHaveText(new RegExp(`^Kan kjøpes fra ${moment}$`, "u"), { timeout: STEP_MS });
  await expect(tile.getByRole("button")).toHaveCount(0);
  await shot(page, "showroom-9-dates-door");

  // The work's own page says the same in place of its button: the dates hold wherever the work is sold.
  await page.goto(product);
  await expect(page.locator('[data-buying-dates="closed"]')).toHaveText(new RegExp(`^Kan kjøpes fra ${moment}$`, "u"), { timeout: STEP_MS });
  // Shown, not only sent: the sentence has taken the place of the line that says the stock is being checked.
  await expect(page.locator('[data-buying-dates="closed"]')).toBeVisible();
  await expect(page.getByRole("button", { name: "Legg i handlekurven" })).toHaveCount(0);
  await shot(page, "showroom-10-dates-product");
});

test("while its dates hold a work is sold with the last moment to buy said, and after them it is no longer for sale", async ({ page }) => {
  test.setTimeout(120_000);
  const open = await datedShowroom("visningsrom-apent", { buyFrom: inDays(-1), buyUntil: inDays(3) });
  const ended = await datedShowroom("visningsrom-slutt", { buyFrom: inDays(-3), buyUntil: inDays(-1) });
  const { door } = parts(page);
  await page.setViewportSize({ width: 1280, height: 800 });

  // After the last moment: the door and the work's own page say so, and nothing sells it.
  await page.goto(ended.url);
  await expect(door.locator('.kfs-dates[data-dates="ended"]')).toHaveText("Verkene er ikke lenger til salgs");
  await expect(toteTile(page).locator('[data-tile-stock="dates"]')).toHaveText("Ikke lenger til salgs", { timeout: STEP_MS });
  await page.goto(ended.product);
  await expect(page.locator('[data-buying-dates="closed"]')).toHaveText("Ikke lenger til salgs", { timeout: STEP_MS });
  await expect(page.locator('[data-buying-dates="closed"]')).toBeVisible();
  await expect(page.getByRole("button", { name: "Legg i handlekurven" })).toHaveCount(0);

  // While they hold: the work's page sells it and says the last moment to buy.
  await page.goto(open.product);
  await expect(page.locator('[data-buying-dates="open"]')).toHaveText(/^Kan kjøpes til \d/, { timeout: STEP_MS });
  await expect(page.locator('[data-buying-dates="open"]')).toBeVisible();
  await expect(page.getByRole("button", { name: "Legg i handlekurven", disabled: false }).first()).toBeVisible();
  await shot(page, "showroom-11-dates-open-product");

  // The door says the last moment, and its tile sells the work. It follows the visitor's clock while the page stays open: days on, the
  // same page says the works are no longer for sale without being loaded again.
  await page.clock.install();
  await page.goto(open.url);
  await expect(door.locator('.kfs-dates[data-dates="open"]')).toHaveText(/^Verkene kan kjøpes til \d/);
  const tile = toteTile(page);
  await expect(tile.getByRole("button", { name: "Legg i handlekurven" })).toBeVisible({ timeout: STEP_MS });
  await expect(tile.locator('[data-tile-stock="dates"]')).toHaveCount(0);
  await shot(page, "showroom-12-dates-open-door");
  await page.clock.fastForward(4 * 86_400_000);
  await expect(door.locator('.kfs-dates[data-dates="ended"]')).toHaveText("Verkene er ikke lenger til salgs");
});

test("a showroom saved with a corner window opens on its garden: nothing of it is fetched before the room is entered, and it is there as the veil lifts", async ({ page }) => {
  test.setTimeout(240_000);
  const failed: string[] = [];
  page.on("pageerror", (error) => failed.push(String(error)));
  // The garden's own pictures, which only a room with glass asks for (D1069).
  const fetched: string[] = [];
  page.on("request", (request) => {
    const at = new URL(request.url()).pathname;
    if (at.startsWith("/showroom/garden/")) fetched.push(at);
  });
  // A small page: this browser draws the garden in software, which costs by the dot (ci-red #184).
  await page.setViewportSize({ width: 960, height: 600 });
  await page.goto(await storePageWith("visningsrom-hage", [{ ...showroom("hage"), look: { cornerWest: true } }]));
  const { door, room } = parts(page);
  await expect(door).toBeVisible();
  expect(fetched).toEqual([]);

  // The room is ready when its garden has come: a visitor never looks out on nothing.
  await enterRoom(page);
  await expect(room).toHaveAttribute("data-garden", "here");
  expect(fetched.length).toBeGreaterThan(10);
  await shot(page, "garden-1-opened");
  expect(failed).toEqual([]);
});

test("in a browser without 3D the door says so and the works stay in the list under it", async ({ page }) => {
  const url = await storePageWith("visningsrom-uten-3d", [showroom("visning")]);
  // A browser that gives no 3D drawing surface, as an old phone or a locked-down computer.
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return /webgl/i.test(kind) ? null : (real as (...given: unknown[]) => unknown).call(this, kind, ...rest);
    } as typeof real;
  });

  await page.goto(url);
  const { door, room, enter } = parts(page);
  await expect(page.locator("[data-showroom][data-ready]")).toBeAttached({ timeout: STEP_MS });
  await enter.click();
  // The door's own line (the room, while it tries, has lines of its own).
  await expect(door.locator(".kfs-note")).toHaveText("Denne nettleseren kan ikke vise rommet i 3D. Alle verkene står i listen under.", { timeout: ROOM_MS });
  await expect(door.locator(".kfs-note")).toHaveRole("status");
  await expect(room).toBeHidden();
  await expect(enter).toBeEnabled();
  await expect(page.getByRole("heading", { level: 3, name: "Alle verkene" })).toBeVisible();
  await expect(page.locator(".kfs-list ~ * a[href*='/p/']").first()).toBeVisible();
});

test("a showroom whose list is switched off shows the door alone: a link opens the list, and a browser without 3D gets it unasked (D1077)", async ({ page }) => {
  const url = await storePageWith("visningsrom-uten-liste", [{ ...showroom("visning"), list: false }]);
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return /webgl/i.test(kind) ? null : (real as (...given: unknown[]) => unknown).call(this, kind, ...rest);
    } as typeof real;
  });

  await page.goto(url);
  const { door, enter } = parts(page);
  await expect(page.locator("[data-showroom][data-ready]")).toBeAttached({ timeout: STEP_MS });
  // The works are in the page, for a reader without scripts and for search, and not shown.
  const heading = page.getByRole("heading", { level: 3, name: "Alle verkene" });
  const tile = page.locator("[data-showroom-list] a[href*='/p/']").first();
  await expect(tile).toBeAttached();
  await expect(heading).toBeHidden();
  await expect(tile).toBeHidden();

  // Whoever would rather read a list asks for it, and puts it away again.
  const asList = door.getByRole("button", { name: "Se verkene som liste" });
  await asList.scrollIntoViewIfNeeded();
  await shot(page, "list-off-1-door");
  await expect(asList).toHaveAttribute("aria-expanded", "false");
  await asList.click();
  await expect(asList).toHaveAttribute("aria-expanded", "true");
  await expect(heading).toBeVisible();
  await expect(tile).toBeVisible();
  await shot(page, "list-off-2-asked");
  await asList.click();
  await expect(heading).toBeHidden();

  // The room cannot be shown here: the door's line points to the list, so the list is shown.
  await enter.click();
  await expect(door.locator(".kfs-note")).toHaveText("Denne nettleseren kan ikke vise rommet i 3D. Alle verkene står i listen under.", { timeout: ROOM_MS });
  await expect(heading).toBeVisible();
  await expect(tile).toBeVisible();
});

/**
 * A store's page whose showroom hangs the two works its demo bundle is made of (Demo: Kaffepakke: the mug and the tote bag), put in a
 * category of their own, sold one by one and together, or only together (D1078); `sale` is what the showroom says of selling them.
 */
async function setShowroom(name: string, together: boolean, sale: Record<string, unknown> = {}) {
  const url = await storePageWith(name, [showroom("visning")]);
  const slug = url.split("/")[2];
  const sql = testDb();
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${slug}`;
    const [term] = await sql`
      insert into commerce.terms (store_id, content_type, kind, name, slug) values (${store.id}, 'product', 'category', 'Par', 'par') returning id`;
    await sql`
      insert into commerce.product_terms (store_id, product_id, term_id)
      select store_id, id, ${term.id} from commerce.products where store_id = ${store.id} and handle in ('demo-keramikkopp', 'demo-handlenett')`;
    const block = sql.json({ ...showroom("visning"), categories: [term.id], ...sale });
    await sql`
      update commerce.pages
         set draft = jsonb_set(draft, '{rows,0,columns,0,blocks,0}', ${block}::jsonb), published = jsonb_set(published, '{rows,0,columns,0,blocks,0}', ${block}::jsonb)
       where store_id = ${store.id} and slug = 'side'`;
    if (together) await sql`update commerce.products set bundle_together = true where store_id = ${store.id} and handle = 'demo-kaffepakke'`;
  } finally {
    await sql.end();
  }
  return { url: `${url}#showroom=demo-handlenett`, product: `/s/${slug}/p/demo-handlenett` };
}

test("a work sold alone and in a set offers both on its label, and the set goes in the cart as one (D1078)", async ({ page }) => {
  test.setTimeout(240_000);
  const { url } = await setShowroom("visningsrom-sett", false);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(url);
  const { room, label } = parts(page);
  await expect(room.locator(".kfs-veil[data-gone]")).toBeAttached({ timeout: ROOM_MS });
  await expect(label.getByRole("heading", { level: 2 })).toHaveText("Demo: Handlenett i lerret", { timeout: STEP_MS });
  // The work's own button, and under it the set: its name linked to its page, its price and its own button.
  await expect(label.getByRole("button", { name: "Legg i handlekurven" })).toBeEnabled({ timeout: STEP_MS });
  const set = label.locator(".kfs-set");
  await expect(set).toHaveCount(1);
  await expect(set.getByText("Selges også samlet")).toBeVisible();
  await expect(set.getByRole("link", { name: "Demo: Kaffepakke" })).toHaveAttribute("href", /\/p\/demo-kaffepakke$/);
  await expect(set.locator(".kfs-price")).toContainText("kr");
  await shot(page, "showroom-set-too");
  await set.getByRole("button", { name: "Legg settet i handlekurven" }).click();
  await expect(room.locator(".kfs-top b")).toHaveText("1", { timeout: STEP_MS });
});

test("a work sold only in a set shows the set in place of its own price and button, and its own page says which set sells it (D1078)", async ({ page }) => {
  test.setTimeout(240_000);
  const { url, product } = await setShowroom("visningsrom-samlet", true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url);
  const { room, label } = parts(page);
  await expect(room.locator(".kfs-veil[data-gone]")).toBeAttached({ timeout: ROOM_MS });
  await expect(label.getByRole("heading", { level: 2 })).toHaveText("Demo: Handlenett i lerret", { timeout: STEP_MS });
  const set = label.locator(".kfs-set");
  await expect(set.getByText("Selges bare samlet")).toBeVisible();
  await expect(set.getByRole("button", { name: "Legg settet i handlekurven" })).toBeEnabled({ timeout: STEP_MS });
  await expect(label.getByRole("button", { name: "Legg i handlekurven" })).toHaveCount(0);
  // The only price on the label is the set's.
  await expect(label.locator(".kfs-price")).toHaveCount(1);
  await expect(set.locator(".kfs-price")).toHaveCount(1);
  await shot(page, "showroom-set-only");

  await page.goto(product);
  const closed = page.locator("[data-buying-dates=closed]");
  await expect(closed).toHaveText("Selges bare som del av «Demo: Kaffepakke»");
  await expect(closed.getByRole("link")).toHaveAttribute("href", /\/p\/demo-kaffepakke$/);
  await expect(page.getByRole("button", { name: "Legg i handlekurven" })).toHaveCount(0);
});

test("works sold only in a set are auctioned as one lot: the label says what the set stands at and leads to its page, where bids are placed (D1079)", async ({ page }) => {
  test.setTimeout(240_000);
  const { url, product } = await setShowroom("visningsrom-auksjon", true, { auction: true, buyUntil: inDays(3) });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(url);
  const { room, label } = parts(page);
  await expect(room.locator(".kfs-veil[data-gone]")).toBeAttached({ timeout: ROOM_MS });
  await expect(label.getByRole("heading", { level: 2 })).toHaveText("Demo: Handlenett i lerret", { timeout: STEP_MS });
  const set = label.locator(".kfs-set");
  await expect(set.getByText("Selges bare samlet")).toBeVisible();
  await expect(set.getByText(/^Budgivningen er åpen til /)).toBeVisible({ timeout: STEP_MS });
  await expect(label.getByRole("button", { name: /handlekurven/ })).toHaveCount(0);
  const bid = set.getByRole("link", { name: "Legg inn bud" });
  await expect(bid).toHaveAttribute("href", /\/p\/demo-kaffepakke$/);
  await shot(page, "showroom-set-auction");

  // The set's own page takes the bids: a visitor who is not signed in is asked to be.
  await page.goto((await bid.getAttribute("href"))!);
  await expect(page.locator('[data-auction-next="sign-in"]')).toBeVisible({ timeout: STEP_MS });
  await expect(page.getByRole("button", { name: "Legg i handlekurven" })).toHaveCount(0);
  await shot(page, "showroom-set-auction-page");
  // A work of it takes none: its page names the set.
  await page.goto(product);
  await expect(page.locator("[data-buying-dates=closed]")).toHaveText("Selges bare som del av «Demo: Kaffepakke»", { timeout: STEP_MS });
  await expect(page.locator("[data-auction-next]")).toHaveCount(0);
});
