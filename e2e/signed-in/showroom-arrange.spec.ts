import { expect, test } from "@playwright/test";

import { testDb } from "../db";
import { E2E_STORE, OWNER } from "./accounts";
import { openBlockSettings } from "./builder-tools";
import { enterRoom, middleOf, parts, ROOM_MS, ROOM_TEST_MS, shot, showroomPage, SOFTWARE_3D, steadyOutline, STEP_MS, watch, widthOf } from "./showroom-room";

/**
 * A showroom's works hung by hand (D1068). From *Customise* inside the room on the live site: a work is dragged along its wall and
 * pulled larger by a corner, directly in the room, or set by its fields; Save keeps where each hangs with the page, and *Hang them
 * all evenly again* gives them back to the room. The page builder opens the same room from a showroom's settings (*Arrange on the
 * walls*), with that tool alone: Done keeps the hanging in the page's draft, Cancel keeps nothing, and the page is published as it
 * was hung.
 *
 * What it shares with the room's other specs, and why they are three files, is `showroom-room.ts`.
 */

test.use(SOFTWARE_3D);
test.describe.configure({ timeout: ROOM_TEST_MS });

const RUN = Date.now().toString(36);
// A page of its own for each of the two, so neither finds the other's room.
const HANG_SLUG = `henging-${RUN}`;
const HANG_ADDRESS = `/s/${E2E_STORE}/${HANG_SLUG}`;
const WALLS_SLUG = `vegger-${RUN}`;
const WALLS_ADDRESS = `/s/${E2E_STORE}/${WALLS_SLUG}`;
let hangPageId = "";
let wallsPageId = "";

test.beforeAll(async () => {
  hangPageId = await showroomPage(HANG_SLUG, "Henging");
  wallsPageId = await showroomPage(WALLS_SLUG, "Vegger");
});

test.describe("the store's owner", () => {
  test.use({ storageState: OWNER.state });

  test("hangs the works by hand in the room: drags one, pulls it larger by a corner, sets its size and height, saves, and hangs them evenly again", async ({ page }) => {
    test.setTimeout(420_000);
    const failed: string[] = [];
    page.on("pageerror", (error) => failed.push(String(error)));
    const calls = watch(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(HANG_ADDRESS);
    await enterRoom(page);
    const { room, chip, panel } = parts(page);
    await expect(chip).toBeVisible({ timeout: STEP_MS });
    await chip.click();

    // The panel's second view: one sentence of how, the list of works, and nothing hung by hand yet.
    await panel.getByRole("radio", { name: "The works" }).check();
    await expect(panel.getByText("Drag a work to where it should hang.", { exact: false })).toBeVisible();
    const save = panel.getByRole("button", { name: "Save", exact: true });
    const byHand = panel.locator("[data-hung-by-hand]");
    await expect(save).toBeDisabled();
    await expect(byHand).toHaveCount(0);
    await expect(panel.locator('[data-setting="scale"]')).toHaveCount(0);
    await shot(page, "arrange-1-works");

    // A work chosen from the list: the room turns to it from its middle, never walking up to it, and it is outlined with a corner to
    // pull at each end.
    const list = panel.locator('[data-setting="work"] select');
    const hung = (await list.locator("option").count()) - 1;
    expect(hung).toBeGreaterThan(1);
    await list.selectOption({ index: 1 });
    const workId = await list.inputValue();
    const first = await steadyOutline(page);
    await expect(room.locator(".kfs-label").getByRole("heading", { level: 2 })).toHaveText("Se deg rundt");
    await expect(room.locator("[data-corner]:not([hidden])")).toHaveCount(4);
    const size = panel.locator('[data-setting="scale"] [data-value]');
    await expect(size).toHaveText("100 %");
    await panel.locator('details[data-part="exact"] > summary').click();
    const along = panel.locator('[data-setting="along"] input');
    const height = panel.locator('[data-setting="height"] input');
    const [alongBefore, heightBefore] = [Number(await along.inputValue()), Number(await height.inputValue())];
    expect(heightBefore).toBe(150);
    await shot(page, "arrange-2-chosen");

    // Dragged to the left and up: its picture follows the pointer on the wall, and it hangs where it is let go.
    const from = middleOf(first);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x - 40, from.y - 15, { steps: 4 });
    const ghost = room.locator(".kfsa-ghost");
    await expect(ghost).toBeVisible();
    await page.mouse.move(from.x - 100, from.y - 40, { steps: 6 });
    await shot(page, "arrange-3-dragging");
    await page.mouse.up();
    await expect(ghost).toBeHidden();
    await expect.poll(async () => Number(await along.inputValue()), { timeout: STEP_MS }).toBeLessThan(alongBefore - 3);
    await expect.poll(async () => Number(await height.inputValue())).toBeGreaterThan(heightBefore + 2);
    // Every work shown now hangs where it is, there is something to save, and the room never walked anywhere.
    await expect(byHand).toBeVisible();
    await expect(save).toBeEnabled();
    await expect(chip.locator("i")).toBeVisible();
    await expect(room.locator(".kfs-label").getByRole("heading", { level: 2 })).toHaveText("Se deg rundt");
    const moved = await steadyOutline(page);
    expect(middleOf(moved).x).toBeLessThan(from.x - 60);
    await shot(page, "arrange-4-dropped");

    // Pulled larger by its lower right corner.
    const corner = (await room.locator('[data-corner="2"]').boundingBox())!;
    const grip = { x: corner.x + corner.width / 2, y: corner.y + corner.height / 2 };
    await page.mouse.move(grip.x, grip.y);
    await page.mouse.down();
    await page.mouse.move(grip.x + 15, grip.y + 15, { steps: 4 });
    await expect(ghost).toBeVisible();
    await page.mouse.move(grip.x + 30, grip.y + 30, { steps: 4 });
    await shot(page, "arrange-5-resizing");
    await page.mouse.up();
    await expect.poll(async () => Number.parseInt((await size.textContent()) ?? "", 10), { timeout: STEP_MS }).toBeGreaterThan(108);
    const larger = await steadyOutline(page);
    expect(widthOf(larger)).toBeGreaterThan(widthOf(moved) * 1.05);

    // The same by its fields, as a keyboard does it: half as large again, and its middle 165 cm over the floor.
    await panel.locator('[data-setting="scale"]').getByRole("slider").fill("150");
    await expect(size).toHaveText("150 %");
    await expect(panel.getByRole("button", { name: "Its own size" })).toBeVisible({ timeout: STEP_MS });
    await height.fill("165");
    await height.press("Enter");
    await expect.poll(async () => panel.locator('[data-setting="height"] input').inputValue(), { timeout: STEP_MS }).toBe("165");
    await steadyOutline(page);
    await shot(page, "arrange-6-fields");

    // Save keeps where every work shown hangs with the live page and its draft, and writes down how many.
    await save.click();
    await expect(panel.locator(".kfsc-note")).toHaveText("Saved. Visitors see this room now.", { timeout: STEP_MS });
    await expect(save).toBeDisabled();
    expect(calls.filter((call) => call.startsWith("POST"))).toHaveLength(1);
    const sql = testDb();
    try {
      const [row] = await sql`
        select published #> '{rows,0,columns,0,blocks,0,hang}' as live, draft #> '{rows,0,columns,0,blocks,0,hang}' as draft from commerce.pages where id = ${hangPageId}`;
      expect(Object.keys(row.live.works)).toHaveLength(hung);
      expect(row.live.works[workId]).toMatchObject({ scale: 1.5, at: { room: 0, y: 165 } });
      expect(row.live.width).toBeGreaterThan(300);
      expect(row.draft).toEqual(row.live);
      const [entry] = await sql`select details from commerce.audit_log where target_id = ${hangPageId} and action = 'store.page_showroom_edited'`;
      expect(entry.details).toMatchObject({ block: "visning", hung });
    } finally {
      await sql.end();
    }
    await shot(page, "arrange-7-saved");

    // A fresh load is the same room: the page itself says where the works hang, and the tool starts from it.
    await page.reload();
    expect(await page.content()).toMatch(/scale\\?":1\.5/);
    await enterRoom(page);
    await chip.click();
    await panel.getByRole("radio", { name: "The works" }).check();
    await expect(byHand).toBeVisible();
    await list.selectOption(workId);
    await expect(size).toHaveText("150 %");
    await panel.locator('details[data-part="exact"] > summary').click();
    await expect(height).toHaveValue("165");

    // Hang them all evenly again: the room hangs them, and saved, the showroom keeps no hanging at all.
    await panel.getByRole("button", { name: "Hang them all evenly again" }).click();
    await expect(byHand).toHaveCount(0);
    await expect(size).toHaveText("100 %");
    await expect(height).toHaveValue("150");
    await save.click();
    await expect(panel.locator(".kfsc-note")).toHaveText("Saved. Visitors see this room now.", { timeout: STEP_MS });
    const after = testDb();
    try {
      const [row] = await after`select published #> '{rows,0,columns,0,blocks,0}' as block from commerce.pages where id = ${hangPageId}`;
      expect(row.block).not.toHaveProperty("hang");
    } finally {
      await after.end();
    }
    expect(failed).toEqual([]);
  });
});

test.describe("the store's owner, in the page builder", () => {
  test.use({ storageState: OWNER.state });

  test("opens the room from a showroom's settings, hangs a work by hand there, and the page keeps it; Cancel keeps nothing", async ({ page }) => {
    test.setTimeout(540_000);
    const failed: string[] = [];
    page.on("pageerror", (error) => failed.push(String(error)));
    await page.setViewportSize({ width: 1440, height: 900 });
    const builder = `/admin/${E2E_STORE}/pages/${wallsPageId}`;
    await page.goto(builder);
    const block = page.locator('[data-builder-item="block"]').filter({ has: page.locator(".kfs-still") });
    await openBlockSettings(page, block);
    const settings = page.locator("[data-settings-panel]");
    const open = settings.getByRole("button", { name: "Arrange on the walls" });
    const even = settings.getByRole("button", { name: "Hang them all evenly again" });
    await expect(open).toBeVisible({ timeout: STEP_MS });
    await expect(settings.getByText("Opens the room, where you drag each work into place and to its size.")).toBeVisible();
    await expect(even).toHaveCount(0);
    // Nothing of the room has been fetched: the builder shows its still picture until the room is asked for.
    expect(await page.evaluate(() => "__THREE__" in window)).toBe(false);
    await shot(page, "builder-arrange-1-settings");

    // One press opens the room the site opens, with one panel: the tool, Cancel and Done. It sells nothing and links nowhere.
    await open.click();
    const room = page.locator("dialog[data-showroom-room]");
    await expect(room.locator(".kfs-veil[data-gone]")).toBeAttached({ timeout: ROOM_MS });
    const panel = room.locator("[data-showroom-arrange-room]");
    await expect(panel.getByRole("heading", { level: 2, name: "Arrange on the walls" })).toBeVisible();
    await expect(room.locator("a[href]")).toHaveCount(0);
    // The admin's look leaves the room alone: its fields are the room's own dark glass, not the admin's white ones.
    expect(await panel.locator('[data-setting="work"] select').evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe("rgb(255, 255, 255)");
    const list = panel.locator('[data-setting="work"] select');
    const hung = (await list.locator("option").count()) - 1;
    expect(hung).toBeGreaterThan(1);
    await list.selectOption({ index: 1 });
    const workId = await list.inputValue();
    await steadyOutline(page);
    const size = panel.locator('[data-setting="scale"] [data-value]');
    await panel.locator('[data-setting="scale"]').getByRole("slider").fill("120");
    await expect(panel.getByRole("button", { name: "Its own size" })).toBeVisible({ timeout: STEP_MS });

    // Cancel: the room goes, and the showroom is as it was.
    await panel.getByRole("button", { name: "Cancel" }).click();
    await expect(room).toHaveCount(0);
    await expect(even).toHaveCount(0);
    await expect(open).toBeFocused();

    // Again: the work is dragged to the left and up, made half as large again, and Done keeps it.
    await open.click();
    await expect(room.locator(".kfs-veil[data-gone]")).toBeAttached({ timeout: ROOM_MS });
    await list.selectOption(workId);
    const first = await steadyOutline(page);
    await expect(size).toHaveText("100 %");
    const from = middleOf(first);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x - 40, from.y - 15, { steps: 4 });
    await expect(room.locator(".kfsa-ghost")).toBeVisible();
    await page.mouse.move(from.x - 100, from.y - 40, { steps: 6 });
    await shot(page, "builder-arrange-2-dragging");
    await page.mouse.up();
    await expect(panel.locator("[data-hung-by-hand]")).toBeVisible({ timeout: STEP_MS });
    expect(middleOf(await steadyOutline(page)).x).toBeLessThan(from.x - 60);
    await panel.locator('[data-setting="scale"]').getByRole("slider").fill("150");
    await expect(size).toHaveText("150 %");
    await expect(panel.getByRole("button", { name: "Its own size" })).toBeVisible({ timeout: STEP_MS });
    await steadyOutline(page);
    await shot(page, "builder-arrange-3-room");
    await panel.getByRole("button", { name: "Done" }).click();
    await expect(room).toHaveCount(0);
    await expect(even).toBeVisible();
    await expect(settings.getByText("These works hang where you put them.", { exact: false })).toBeVisible();
    await shot(page, "builder-arrange-4-kept");

    // Published, the page hangs its works as they were hung here.
    await page.getByRole("button", { name: "Publish changes", exact: true }).click();
    const sql = testDb();
    try {
      const live = () => sql`select published #> '{rows,0,columns,0,blocks,0,hang}' as hang from commerce.pages where id = ${wallsPageId}`.then(([row]) => row.hang);
      await expect.poll(live, { timeout: STEP_MS }).not.toBeNull();
      const kept = await live();
      expect(Object.keys(kept.works)).toHaveLength(hung);
      expect(kept.works[workId]).toMatchObject({ scale: 1.5, at: { room: 0 } });
    } finally {
      await sql.end();
    }
    await page.goto(WALLS_ADDRESS);
    expect(await page.content()).toMatch(/scale\\?":1\.5/);

    // Hang them all evenly again, from the settings: the showroom keeps no hanging.
    await page.goto(builder);
    await openBlockSettings(page, block);
    await expect(even).toBeVisible({ timeout: STEP_MS });
    await even.click();
    await expect(even).toHaveCount(0);
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect
      .poll(
        async () => {
          const after = testDb();
          try {
            const [row] = await after`select draft #> '{rows,0,columns,0,blocks,0}' as block from commerce.pages where id = ${wallsPageId}`;
            return "hang" in row.block;
          } finally {
            await after.end();
          }
        },
        { timeout: STEP_MS },
      )
      .toBe(false);
    expect(failed).toEqual([]);
  });
});
