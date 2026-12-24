import { expect, test, type Page } from "@playwright/test";

import { testDb } from "../db";
import { E2E_STORE, OWNER } from "./accounts";
import { enterRoom, parts, ROOM_MS, ROOM_TEST_MS, shot, showroomPage, SOFTWARE_3D, STEP_MS } from "./showroom-room";

/**
 * A photoreal showroom (D1080), from the owner's switch to a visitor's room: *Photoreal* in *Customise* inside the room is saved, the
 * room's light is asked for as this very room is hung, the room has its ordinary look until that light is there and turns by itself when
 * it comes, and a visitor who enters afterwards has it as the veil lifts.
 *
 * The tracer (`services/light`) is not run here: its files are answered in its place, the room just as the store asked for it and every
 * sheet of light one flat grey. A file of its own, as the other specs that open the room are (`showroom-room.ts`).
 */

test.use(SOFTWARE_3D);
test.describe.configure({ timeout: ROOM_TEST_MS });

const SLUG = `lys-${Date.now().toString(36)}`;
const ADDRESS = `/s/${E2E_STORE}/${SLUG}`;
let pageId = "";

/** A sheet of light as the tracer packs it, eight dots a side and all of them alike: how strong it is, and its fine part, which adds nothing. */
const STRENGTH = Buffer.from("UklGRh4AAABXRUJQVlA4TBEAAAAvB8ABAAdQrWpVq/+BiOh/AAA=", "base64");
const FINE = Buffer.from("UklGRh4AAABXRUJQVlA4TBEAAAAvB8ABAAdQwAIWsP+BiOh/AAA=", "base64");

/**
 * Answers for the bucket the light lies in: nothing is there until `light.room` is. Says what a page asked for.
 */
async function bucket(page: Page, light: { room: unknown }) {
  const asked: string[] = [];
  await page.route("**/storage/v1/object/public/showroom-light/**", async (route) => {
    const [key, file] = new URL(route.request().url()).pathname.split("/").slice(-2);
    asked.push(`${key}/${file}`);
    const headers = { "access-control-allow-origin": "*" };
    if (!light.room) return route.fulfill({ status: 400, headers, json: { error: "not_found" } });
    if (file.endsWith(".webp")) return route.fulfill({ status: 200, headers, contentType: "image/webp", body: file.endsWith("-low.webp") ? STRENGTH : FINE });
    return route.fulfill({ status: 200, headers, json: file === "room.json" ? light.room : { seconds: {} } });
  });
  return asked;
}

test.beforeAll(async () => {
  pageId = await showroomPage(SLUG, "Lyset");
});

test.describe("the store's owner", () => {
  test.use({ storageState: OWNER.state });

  test("switches Photoreal on inside the room: its light is asked for on Save, comes on by itself once it is there, and comes on for a visitor", async ({ page, browser }) => {
    test.setTimeout(400_000);
    const failed: string[] = [];
    page.on("pageerror", (error) => failed.push(String(error)));
    const light: { room: unknown } = { room: null };
    const asked = await bucket(page, light);
    // Software 3D costs by the dot, and here each dot follows a reflection through the room: the page is as small as the panel beside it allows.
    await page.setViewportSize({ width: 960, height: 600 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(ADDRESS);
    const { room, chip, panel } = parts(page);
    await enterRoom(page);
    await expect(chip).toBeVisible({ timeout: STEP_MS });
    await chip.click();

    // Off as it comes, and one line says what it is. A room without it looks for no light.
    const photo = panel.getByRole("checkbox", { name: "Photoreal" });
    const says = panel.locator("[data-photo]");
    await expect(photo).not.toBeChecked();
    await expect(says).toHaveText(/as in a photograph/);
    expect(await room.getAttribute("data-light")).toBeNull();
    expect(asked).toEqual([]);

    // On: what Save will do is said, and the room keeps the look it has. So with every floor, a mirror too.
    const bench = panel.locator('[data-setting="bench"]');
    await expect(bench).toHaveCount(0);
    await photo.check();
    await expect(says).toHaveAttribute("data-photo", "save");
    // A bench is offered only now, and there is none until somebody chooses one.
    await expect(bench.getByRole("radio", { name: "None" })).toBeChecked();
    await bench.getByRole("radio", { name: "Leather" }).check();
    await expect(says).toHaveAttribute("data-photo", "save");
    const floor = panel.locator('details[data-part="floor"]');
    await floor.locator("summary").click();
    await floor.getByRole("radio", { name: "Mirror" }).check();
    await expect(says).toHaveAttribute("data-photo", "save");
    await floor.getByRole("radio", { name: "Oak boards" }).check();
    await expect(says).toHaveAttribute("data-photo", "save");
    await floor.getByRole("radio", { name: "Polished concrete" }).check();
    await expect(says).toHaveAttribute("data-photo", "save");
    await photo.scrollIntoViewIfNeeded();
    await shot(page, "photo-1-switch");

    // Saved: this room's light is asked for as it hangs, and the room says that it is being worked out. A computer that draws with its processors, as
    // this one does, is too slow for the look: the room says so at once and looks for no light, until the owner asks for it here all the same.
    await panel.getByRole("button", { name: "Save", exact: true }).click();
    await expect(panel.locator(".kfsc-note")).toHaveText("Saved. Visitors see this room now.", { timeout: STEP_MS });
    await expect(room).toHaveAttribute("data-light", /^(waiting|weak)$/, { timeout: STEP_MS });
    const noCard = (await room.getAttribute("data-light")) === "weak";
    if (noCard) {
      await expect(says).toHaveAttribute("data-photo", "weak");
      await expect(room.locator(".kfs-lens")).toBeVisible();
      expect(asked).toEqual([]);
      await photo.scrollIntoViewIfNeeded();
      await shot(page, "photo-2-weak");
      await panel.getByRole("button", { name: "Show it here anyway" }).click();
      await expect(room).toHaveAttribute("data-light", "waiting", { timeout: STEP_MS });
    }
    await expect(says).toHaveAttribute("data-photo", "working", { timeout: STEP_MS });
    await expect(room.locator(".kfs-lens")).toBeVisible();
    await photo.scrollIntoViewIfNeeded();
    await shot(page, "photo-2-working");
    const key = asked[0].split("/")[0];
    const sql = testDb();
    try {
      const [row] = await sql`select published #> '{rows,0,columns,0,blocks,0,look}' as live from commerce.pages where id = ${pageId}`;
      expect(row.live).toEqual({ photo: true, bench: "leather" });
      // The page and the store worked the same key out, each by itself: the light that is asked for is the one the browser looks for.
      await expect
        .poll(async () => (await sql`select key, status from commerce.showroom_lights where page_id = ${pageId}`).map((one) => `${one.key} ${one.status}`), { timeout: STEP_MS })
        .toEqual([`${key} wanted`]);
      const [row2] = await sql`select job from commerce.showroom_lights where key = ${key}`;
      expect(Object.keys(row2.job).sort()).toEqual(["colours", "room"]);
      light.room = row2.job.room;
    } finally {
      await sql.end();
    }

    // Its files are there: the room looks again by itself and turns, with a lens of its own in place of the page's. A computer nobody could tell a
    // graphics card of is timed now, and may be too slow for it: then the room says so and keeps its look, and the owner asks for the other all the same.
    await expect(room).toHaveAttribute("data-light", /^(on|weak)$/, { timeout: ROOM_MS });
    const weak = (await room.getAttribute("data-light")) === "weak";
    if (weak) {
      await expect(says).toHaveAttribute("data-photo", "weak");
      await expect(room.locator(".kfs-lens")).toBeVisible();
      await photo.scrollIntoViewIfNeeded();
      await shot(page, "photo-3-weak");
      await panel.getByRole("button", { name: "Show it here anyway" }).click();
      await expect(room).toHaveAttribute("data-light", "on", { timeout: ROOM_MS });
    }
    await expect(says).toHaveAttribute("data-photo", "on");
    await expect(room.locator(".kfs-lens")).toBeHidden();
    expect(new Set(asked.map((one) => one.split("/")[0]))).toEqual(new Set([key]));
    // The lights that are off by day are not fetched before they are needed.
    expect(asked.filter((one) => one.endsWith("/room.json"))).toHaveLength(weak ? 2 : 1);
    await photo.scrollIntoViewIfNeeded();
    await shot(page, "photo-3-on");

    // Off again: the ordinary look at once.
    await photo.uncheck();
    await expect(room.locator(".kfs-lens")).toBeVisible();
    await expect(bench).toHaveCount(0);
    expect(await room.getAttribute("data-light")).toBeNull();
    expect(failed).toEqual([]);

    // A visitor, who never saw the switch: the light is looked for once, and there as the veil lifts. A computer without a graphics card looks for
    // none and keeps the ordinary look; one that is only slow at it lifts the veil first, and may keep that look.
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] }, viewport: { width: 640, height: 480 }, reducedMotion: "reduce" });
    try {
      const visitor = await context.newPage();
      visitor.on("pageerror", (error) => failed.push(String(error)));
      const looked = await bucket(visitor, light);
      await visitor.goto(ADDRESS);
      await enterRoom(visitor);
      await expect(parts(visitor).room).toHaveAttribute("data-light", noCard || weak ? /^(on|weak)$/ : "on", { timeout: ROOM_MS });
      await expect(parts(visitor).chip).toHaveCount(0);
      const looks = looked.filter((one) => one.endsWith("/done.json"));
      expect(looks).toEqual(noCard && looks.length === 0 ? [] : [`${key}/done.json`]);
      await shot(visitor, "photo-4-visitor");
      expect(failed).toEqual([]);
    } finally {
      await context.close();
    }
  });
});
