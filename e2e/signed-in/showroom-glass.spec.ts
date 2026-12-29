import { expect, test } from "@playwright/test";

import { testDb } from "../db";
import { E2E_STORE, OWNER } from "./accounts";
import { enterRoom, parts, ROOM_MS, ROOM_TEST_MS, shot, showroomPage, SOFTWARE_3D, STEP_MS } from "./showroom-room";

/**
 * Glass on a garden outside (D1069), from *Customise* inside the room: under *Windows and garden* a corner window by itself, the
 * window wall, the season, blinds at the window wall and a tinted roof. The garden is fetched only then, and a room saved with
 * glass opens with it. A second room's own glass (D1070) is offered only where there is a second room.
 *
 * This file holds that one test and nothing after it: the garden is the heaviest thing the suite draws, and a room opened in the
 * browser that had just drawn one waited over half a minute for it on CI's machine (ci-red #184). What it shares with the room's
 * other specs is `showroom-room.ts`.
 */

test.use(SOFTWARE_3D);
test.describe.configure({ timeout: ROOM_TEST_MS });

const SLUG = `hage-${Date.now().toString(36)}`;
const ADDRESS = `/s/${E2E_STORE}/${SLUG}`;
let pageId = "";

test.beforeAll(async () => {
  pageId = await showroomPage(SLUG, "Hage");
});

test.describe("the store's owner", () => {
  test.use({ storageState: OWNER.state });

  test("gives the room glass on a garden: a corner window by itself, the window wall with blinds, the season and a tinted roof, saved to the live page", async ({ page }) => {
    test.setTimeout(300_000);
    const failed: string[] = [];
    page.on("pageerror", (error) => failed.push(String(error)));
    // The garden's own pictures, which only a room with glass asks for.
    const fetched: string[] = [], photographs: string[] = [];
    page.on("request", (request) => {
      const at = new URL(request.url()).pathname;
      if (at.startsWith("/showroom/garden/")) fetched.push(at);
      if (at.startsWith("/showroom/photographed/")) photographs.push(at);
    });
    // This browser draws the garden in software, which costs by the dot and by the picture, and the suite has minutes to spare, not
    // tens of them: at 1440 by 900 the garden's arrival alone held CI's page still for over 90 seconds (ci-red #184). So the page is
    // small, still wide enough for the panel beside the room; the owner asks for stillness, as anyone may, and the garden is then
    // drawn when something changes and not again and again; and no step only repeats another. That a look loses what a piece of
    // glass alone showed when the glass goes is `withGlass()`'s test (src/lib/showroom.test.ts), and that a visitor's room opens on
    // a garden that moves is the visitor's (e2e/showroom.spec.ts), whose suite has the time.
    await page.setViewportSize({ width: 960, height: 600 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(ADDRESS);
    const { room, chip, panel } = parts(page);
    await enterRoom(page);
    await expect(chip).toBeVisible({ timeout: STEP_MS });
    await chip.click();
    await expect(panel).toBeVisible();
    await panel.locator('details[data-part="windows"] > summary').click();
    const west = panel.getByRole("checkbox", { name: "A corner window by the door, on the left" });
    const east = panel.getByRole("checkbox", { name: "A corner window by the door, on the right" });
    const glassWall = panel.getByRole("checkbox", { name: "The right-hand wall as a window" });
    const blinds = panel.getByRole("checkbox", { name: "Vertical blinds at the window wall" });
    const cornerBlinds = panel.getByRole("checkbox", { name: "Vertical blinds at the corner windows" });
    const season = panel.locator('[data-setting="season"]');

    // A room without glass has no garden: nothing of one was fetched, and nothing is offered that only glass shows.
    // Nor a second room's glass (D1070) where the works fit one room.
    await expect(panel.locator("[data-glass-room]")).toHaveCount(1);
    for (const glass of [west, east, glassWall]) await expect(glass).not.toBeChecked();
    await expect(season).toHaveCount(0);
    await expect(blinds).toHaveCount(0);
    await expect(cornerBlinds).toHaveCount(0);
    expect(fetched).toEqual([]);
    expect(await room.getAttribute("data-garden")).toBeNull();

    // The glass in the roof, tinted: it needs no garden, and none comes for it.
    await panel.locator('details[data-part="ceiling"] > summary').click();
    await panel.getByRole("radio", { name: "Tinted" }).check();
    expect(fetched).toEqual([]);

    // One corner by itself: the garden is fetched and planted, that corner alone is glass, and its season is summer as it comes.
    await west.check();
    await expect(room).toHaveAttribute("data-garden", "here", { timeout: ROOM_MS });
    expect(fetched.length).toBeGreaterThan(10);
    await expect(east).not.toBeChecked();
    await expect(glassWall).not.toBeChecked();
    await expect(season.getByRole("radio", { name: "Summer" })).toBeChecked();
    await expect(blinds).toHaveCount(0);
    // The corner window has blinds of its own (D1072), offered with it and not with a window wall: hung, they bring their own
    // slider, and the room hangs a row before each of the corner's two panes.
    await cornerBlinds.check();
    await expect(panel.locator('[data-setting="cornerBlindTurn"] [data-value]')).toHaveText("76 %");
    await expect(panel.locator('[data-setting="blindTurn"]')).toHaveCount(0);
    await shot(page, "windows-1-corner");

    // The window wall too, with blinds half shut, in autumn.
    await glassWall.check();
    await blinds.check();
    await panel.locator('[data-setting="blindTurn"]').getByRole("slider").fill("40");
    await expect(panel.locator('[data-setting="blindTurn"] [data-value]')).toHaveText("40 %");
    await season.getByRole("radio", { name: "Autumn" }).check();
    await shot(page, "windows-2-wall");

    // A photographed garden (D1081) comes with Photoreal, the courtyard first; without it one line tells of it. It has a season of its own; the drawn garden's is there again after it, and
    // no photograph is fetched before the room has the light for it.
    const outside = panel.locator('[data-setting="outside"]'), photo = panel.getByRole("checkbox", { name: "Photoreal" });
    await expect(outside).toHaveCount(0);
    await expect(panel.getByText("With Photoreal on, you can have a photographed garden outside instead.")).toBeVisible();
    await photo.check();
    await expect(outside.getByRole("radio", { name: "Courtyard in the sun" })).toBeChecked();
    await expect(season).toHaveCount(0);
    await expect(panel.locator("[data-photo]")).toHaveAttribute("data-photo", "save");
    await outside.scrollIntoViewIfNeeded();
    await shot(page, "windows-3-photographed");
    await outside.getByRole("radio", { name: "Drawn garden" }).check();
    await expect(season.getByRole("radio", { name: "Autumn" })).toBeChecked();
    await outside.getByRole("radio", { name: "Courtyard in the sun" }).check();
    await photo.uncheck();
    await expect(season.getByRole("radio", { name: "Autumn" })).toBeChecked();
    expect(photographs).toEqual([]);

    const save = panel.getByRole("button", { name: "Save", exact: true });
    await save.click();
    await expect(panel.locator(".kfsc-note")).toHaveText("Saved. Visitors see this room now.", { timeout: STEP_MS });
    const kept = { cornerWest: true, cornerBlinds: "vertical", garden: true, blinds: "vertical", blindTurn: 0.4, season: "autumn", skylight: "tinted" };
    const sql = testDb();
    try {
      const [row] = await sql`select published #> '{rows,0,columns,0,blocks,0,look}' as live from commerce.pages where id = ${pageId}`;
      expect(row.live).toEqual(kept);
    } finally {
      await sql.end();
    }
    expect(failed).toEqual([]);
  });
});
