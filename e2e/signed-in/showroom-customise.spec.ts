import { expect, test } from "@playwright/test";

import { testDb } from "../db";
import { E2E_STORE, OWNER, READER } from "./accounts";
import { enterRoom, parts, ROOM_MS, ROOM_TEST_MS, shot, showroomPage, SOFTWARE_3D, STEP_MS, wall, watch } from "./showroom-room";

/**
 * *Customise* inside a showroom's room on the live site (D1067), as the store's owner uses it: a chip beside Leave that visitors and
 * people who may not change the website never get, a panel with the room's look whose choices are seen in the room at once, Undo
 * changes, and Save, which writes the look to that showroom of the published page (and its draft, which had the same look), keeps a
 * version and is written down. Homer picks one of three rooms and saves; Lisa's settings are one press away in the same panel.
 *
 * Hanging the works by hand is `showroom-arrange.spec.ts`, glass on a garden `showroom-glass.spec.ts`; what the three share, and why
 * they are three, is `showroom-room.ts`.
 */

test.use(SOFTWARE_3D);
test.describe.configure({ timeout: ROOM_TEST_MS });

const SLUG = `rom-${Date.now().toString(36)}`;
const ADDRESS = `/s/${E2E_STORE}/${SLUG}`;
let pageId = "";

test.beforeAll(async () => {
  pageId = await showroomPage(SLUG, "Rommet");
});

test.describe("the store's owner", () => {
  test.use({ storageState: OWNER.state });

  test("opens Customise inside the room, sees each choice at once, undoes, and saves the look to the live page", async ({ page }) => {
    test.setTimeout(300_000);
    const failed: string[] = [];
    page.on("pageerror", (error) => failed.push(String(error)));
    const calls = watch(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(ADDRESS);
    const { room, chip, panel } = parts(page);
    const gallery = await wall(page);

    // Nothing is asked of the server before the room is entered: the page is the same for everyone.
    await expect(page.locator("[data-showroom][data-ready]")).toBeAttached({ timeout: STEP_MS });
    expect(calls).toEqual([]);
    await enterRoom(page);

    // The chip stands beside Leave, in the owner's admin language; the panel opens on a press.
    await expect(chip).toBeVisible({ timeout: STEP_MS });
    await expect(chip).toHaveText("Customise");
    await expect(chip).toHaveAttribute("aria-expanded", "false");
    expect(calls).toEqual(["GET /api/platform/editor/showroom"]);
    await shot(page, "customise-1-chip");
    await chip.click();
    await expect(panel).toBeVisible();
    await expect(panel).toBeFocused();
    await expect(chip).toHaveAttribute("aria-expanded", "true");
    await expect(panel.getByRole("heading", { level: 2, name: "Customise" })).toBeVisible();

    // Homer's view: three rooms and the light. The room is the gallery as it comes, and there is nothing to save yet.
    await expect(panel.getByRole("radio", { name: "Gallery" })).toBeChecked();
    await expect(panel.getByRole("radio", { name: "Daylight" })).toBeChecked();
    const save = panel.getByRole("button", { name: "Save", exact: true });
    const undo = panel.getByRole("button", { name: "Undo changes" });
    await expect(save).toBeDisabled();
    await expect(undo).toBeDisabled();
    await expect(panel.locator('[data-setting="wallShine"]')).toBeHidden();
    await shot(page, "customise-2-panel");

    // Another room: every setting of it at once, and now there is something to save.
    await panel.getByRole("radio", { name: "Evening" }).first().check();
    await expect(panel.getByRole("radio", { name: "Evening" }).nth(1)).toBeChecked();
    await expect(save).toBeEnabled();
    await expect(chip.locator("i")).toBeVisible();
    await shot(page, "customise-3-evening");

    // Lisa: the walls, with a colour of her own and a sheen. The room then is nobody's of the three.
    await panel.locator('details[data-part="walls"] > summary').click();
    await expect(panel.getByRole("radio", { name: "Clay", exact: true }).first()).toBeChecked();
    await panel.locator('[data-setting="wallColour"] input').fill("#335577");
    const shine = panel.locator('[data-setting="wallShine"]');
    await shine.getByRole("slider").focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(shine.locator("[data-value]")).toHaveText("10 %");
    await expect(panel.getByRole("radio", { name: "Your own" })).toBeChecked();
    // The arrow keys set the slider, and walk no works meanwhile.
    await expect(room.locator(".kfs-label").getByRole("heading", { level: 2 })).toHaveText("Se deg rundt");
    await shot(page, "customise-4-walls");

    // A colour of one's own is taken away again by its own button; a paint chosen again does the same.
    await panel.locator('[data-setting="wallColour"]').getByRole("button", { name: "Reset" }).click();
    await expect(panel.locator('[data-setting="wallColour"] input')).toHaveValue("#b47d64");

    // Undo changes: the room as the page has it, and nothing to save.
    await undo.click();
    await expect(panel.getByRole("radio", { name: "Gallery" })).toBeChecked();
    await expect(save).toBeDisabled();
    await expect(chip.locator("i")).toHaveCount(0);

    // The dark room, without the camera's darker corners and grain: the page's own layer over the picture goes at once.
    await panel.getByRole("radio", { name: "Dark", exact: true }).check();
    await expect(room.locator(".kfs-lens")).toHaveCount(1);
    await panel.locator('details[data-part="lamps"] > summary').click();
    await panel.getByRole("checkbox", { name: "The camera's darker corners and fine grain" }).uncheck();
    await expect(room.locator(".kfs-lens")).toHaveCount(0);
    await panel.locator('[data-setting="spots"]').getByRole("slider").fill("40");
    await expect(panel.locator('[data-setting="spots"] [data-value]')).toHaveText("40 %");
    await shot(page, "customise-5-dark");

    // Save: said in the panel, and nothing more to save.
    await save.click();
    await expect(panel.locator(".kfsc-note")).toHaveText("Saved. Visitors see this room now.", { timeout: STEP_MS });
    await expect(save).toBeDisabled();
    expect(calls.filter((call) => call.startsWith("POST"))).toHaveLength(1);
    await shot(page, "customise-6-saved");

    // It is the live page's look and the draft's, which had the same; a version is kept, and it is written down for the store.
    const look = { mood: "spotlight", walls: "ink", ceiling: "ink", floor: "stone", frames: "black", spots: 0.4, lens: false };
    const sql = testDb();
    try {
      const [row] = await sql`
        select published #> '{rows,0,columns,0,blocks,0,look}' as live, draft #> '{rows,0,columns,0,blocks,0,look}' as draft from commerce.pages where id = ${pageId}`;
      expect(row.live).toEqual(look);
      expect(row.draft).toEqual(look);
      const [version] = await sql`select kind from commerce.page_versions where page_id = ${pageId} order by created_at desc limit 1`;
      expect(version.kind).toBe("site_showroom");
      const [entry] = await sql`select action, details from commerce.audit_log where target_id = ${pageId} and action = 'store.page_showroom_edited'`;
      expect(entry.details).toMatchObject({ block: "visning", draftKept: false });
    } finally {
      await sql.end();
    }

    // Escape closes the panel first and leaves the room after; the door's still picture is the room as it now is.
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(room).toBeVisible();
    await expect(chip).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(room).toBeHidden();
    await expect.poll(() => wall(page), { timeout: STEP_MS }).not.toBe(gallery);
    const dark = await wall(page);

    // A fresh load is the same room, and Customise starts from what was saved.
    await page.reload();
    expect(await wall(page)).toBe(dark);
    await enterRoom(page);
    await chip.click();
    await expect(panel.getByRole("radio", { name: "Your own" })).toBeChecked();
    await expect(panel.getByRole("radio", { name: "Spotlight" })).toBeChecked();
    await expect(room.locator(".kfs-lens")).toHaveCount(0);

    // Back to the room as it comes, saved: the showroom keeps no look at all.
    await panel.getByRole("button", { name: "Back to the room as it comes" }).click();
    await expect(panel.getByRole("radio", { name: "Gallery" })).toBeChecked();
    await expect(room.locator(".kfs-lens")).toHaveCount(1);
    await save.click();
    await expect(panel.locator(".kfsc-note")).toHaveText("Saved. Visitors see this room now.", { timeout: STEP_MS });
    const after = testDb();
    try {
      const [row] = await after`select published #> '{rows,0,columns,0,blocks,0}' as block from commerce.pages where id = ${pageId}`;
      expect(row.block).not.toHaveProperty("look");
    } finally {
      await after.end();
    }
    expect(failed).toEqual([]);
  });

  test("has the panel as a sheet under the room on a phone, the chip an icon with its name", async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 390, height: 780 });
    await page.goto(ADDRESS);
    await enterRoom(page);
    const { room, chip, panel } = parts(page);
    await expect(chip).toBeVisible({ timeout: STEP_MS });
    await expect(room.getByRole("button", { name: "Customise" })).toBeVisible();
    await chip.click();
    await expect(panel).toBeVisible();
    const [sheet, view] = [await panel.boundingBox(), page.viewportSize()!];
    // Edge to edge at the bottom, the room still to be seen over it.
    expect(sheet!.x).toBe(0);
    expect(Math.round(sheet!.width)).toBe(view.width);
    expect(Math.round(sheet!.y + sheet!.height)).toBe(view.height);
    expect(sheet!.y).toBeGreaterThan(view.height * 0.4);
    // Nothing of the room's top bar is wider than the screen.
    expect(await page.evaluate(() => document.querySelector(".kfs-top")!.scrollWidth <= window.innerWidth)).toBe(true);
    await panel.getByRole("radio", { name: "Evening" }).first().check();
    await shot(page, "customise-7-phone");
    await panel.getByRole("button", { name: "Close" }).click();
    await expect(panel).toBeHidden();
    await expect(chip).toBeFocused();
  });
});

test.describe("someone who may not change the website", () => {
  test.use({ storageState: READER.state });

  test("is asked about once, and gets no chip", async ({ page }) => {
    test.setTimeout(240_000);
    const calls = watch(page);
    const answered = page.waitForResponse((response) => response.url().includes("/api/platform/editor/showroom"), { timeout: ROOM_MS + STEP_MS });
    await page.goto(ADDRESS);
    await enterRoom(page);
    expect((await answered).status()).toBe(403);
    await expect(parts(page).chip).toHaveCount(0);
    expect(calls).toEqual(["GET /api/platform/editor/showroom"]);
  });
});

test.describe("a visitor", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("gets the room without Customise: no chip, its script never fetched and the server never asked", async ({ page }) => {
    test.setTimeout(240_000);
    const calls = watch(page);
    const scripts: string[] = [];
    page.on("response", (response) => {
      if (response.request().resourceType() === "script") scripts.push(response.url());
    });
    await page.goto(ADDRESS);
    await enterRoom(page);
    const { room, chip } = parts(page);
    await expect(room.locator(".kfs-top .kfs-chip").first()).toBeVisible();
    // Staff's script is asked for as the room is first seen: long after that, a visitor's page has asked for nothing.
    await page.waitForTimeout(2000);
    await expect(chip).toHaveCount(0);
    expect(calls).toEqual([]);
    // The panel's own styles name it, and the styles of the tool that hangs works by hand: no script the visitor fetched holds them.
    const bodies = await Promise.all(scripts.map((url) => page.request.get(url).then((response) => response.text())));
    expect(bodies.some((body) => body.includes("kfsc-foot") || body.includes("kfsa-ghost"))).toBe(false);
    expect(bodies.some((body) => body.includes("kfs-veil") || body.includes("data-showroom-room"))).toBe(true);
  });
});
