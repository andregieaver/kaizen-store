import path from "node:path";

import { expect, test, type Locator, type Page } from "@playwright/test";

import { momentWords } from "../../src/lib/buying-dates";
import { localInstant } from "../../src/lib/follow-ups";
import { awake } from "../awake";
import { testDb } from "../db";
import { ADMIN, E2E_STORE, OWNER } from "./accounts";

/**
 * A showroom in the page builder (D1047). Homer adds it from the sidebar and is done: every product hangs in the gallery as it comes, and
 * the canvas shows a still picture of that room with the store's own works, without loading 3D. What he may want to change is in front of
 * him (which works, three rooms, a heading and words); a sold work's sticker and its words are under Selling (D1052), and Lisa's settings
 * (order, how many, a second room, sizes, light, walls, ceiling, floor, frames, lamps, windows on a garden) are one press away under Customise. Published, the
 * page shows the door as the owner set it. Under Selling too are the times the works can be bought between (D1053): typed on the store's
 * own clock wherever the owner sits, and only for a showroom of chosen works. Kaizena Flow's own builder has the same component, which
 * names the store whose works hang (the platform has no products of its own, and sets no such times).
 *
 * With `E2E_SHOTS` set to a folder, each step is also kept there as a picture.
 */

async function shot(page: Page, name: string) {
  if (process.env.E2E_SHOTS) await page.screenshot({ path: path.join(process.env.E2E_SHOTS, `${name}.png`) });
}

/** A custom property of the still picture, as the browser has it. */
const property = (still: Locator, name: string) => still.evaluate((el, key) => getComputedStyle(el).getPropertyValue(key).trim(), name);

/** Adds a showroom from the sidebar; its settings open. Returns the component on the canvas and the settings panel. */
async function addShowroom(page: Page) {
  await awake(page, "builder");
  await page.getByRole("tab", { name: "Components" }).click();
  await page.getByRole("button", { name: "Add showroom", exact: true }).click();
  const panel = page.locator("[data-settings-panel]");
  await expect(panel).toBeVisible();
  const block = page.locator('[data-builder-item="block"]').filter({ has: page.locator(".kfs-still") });
  await expect(block).toHaveCount(1);
  return { block, panel, still: block.locator(".kfs-still") };
}

test.describe("in a store's builder", () => {
  test.use({ storageState: OWNER.state });

  test("a showroom is added with one press, set with a room, a heading, a sold work's sticker and what is under Customise, and published as it was set", async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto(`/admin/${E2E_STORE}/pages/new`);
    const { block, panel, still } = await addShowroom(page);

    // Homer's settings are all there is at first: which works, three rooms, a heading and words.
    await expect(panel.getByText("Which works hang", { exact: true })).toBeVisible();
    await expect(panel.getByRole("radio", { name: "Gallery" })).toBeChecked();
    await expect(panel.getByRole("textbox", { name: "Heading", exact: true })).toBeVisible();
    await expect(panel.getByText("Frames", { exact: true })).toBeHidden();
    await shot(page, "showroom-builder-1-settings");

    // The canvas shows the room as it comes, with the store's own products on its wall, and no 3D.
    await expect(still.locator(".kfs-spot img").first()).toBeVisible();
    await expect(block.locator(".kfs-enter")).toHaveText("Gå inn i visningsrommet");
    const gallery = await property(still, "--kfs-wall");

    // Another room: the still picture is that room at once.
    await panel.getByText("Evening", { exact: true }).first().click();
    await expect(panel.getByRole("radio", { name: "Evening" }).first()).toBeChecked();
    await expect.poll(() => property(still, "--kfs-wall")).not.toBe(gallery);
    const evening = await property(still, "--kfs-wall");

    // A heading of the owner's own stands on the door.
    await panel.getByRole("textbox", { name: "Heading", exact: true }).fill("Vårens utstilling");
    await expect(block.locator(".kfs-title")).toHaveText("Vårens utstilling");

    // The same works as a list under the door (D1077): there as it comes, and the owner's to switch off and on again.
    const listed = panel.getByRole("checkbox", { name: "List the works under the door" });
    await expect(listed).toBeChecked();
    await listed.uncheck();
    await expect(listed).not.toBeChecked();
    await shot(page, "showroom-builder-list-off");
    await listed.check();

    // Selling: a work that is sold keeps hanging with a sticker (D1052). It is on as it comes; its words are the owner's to give.
    await panel.locator("details > summary").filter({ hasText: "Selling" }).first().click();
    const sticker = panel.getByRole("checkbox", { name: "A sticker on a work that is sold" });
    const stickerWords = panel.getByRole("textbox", { name: "The sticker's words" });
    await expect(sticker).toBeChecked();
    // Unticked it stays unticked, and there are no words to give.
    await sticker.uncheck();
    await expect(sticker).not.toBeChecked();
    await expect(stickerWords).toBeHidden();
    await sticker.check();
    await stickerWords.fill("Ervervet");
    await expect(panel.getByText("Ervervet", { exact: true })).toBeVisible();
    await shot(page, "showroom-builder-2-selling");

    // Lisa: the rest is one press away.
    const frame = await property(still, "--kfs-frame");
    await panel.locator("details > summary").filter({ hasText: "Customise" }).first().click();
    await expect(panel.getByText("Frames", { exact: true })).toBeVisible();
    await expect(panel.getByText("A second room").first()).toBeVisible();
    await expect(panel.getByText("Lamps", { exact: true })).toBeVisible();
    // The photoreal look (D1080), off as it comes: switched on, it says when the room's light is worked out.
    const photo = panel.getByRole("checkbox", { name: "Photoreal" });
    await expect(photo).not.toBeChecked();
    await photo.check();
    await expect(panel.getByText("Once the page is published, this room's light is worked out")).toBeVisible();
    // The evening room comes with oak frames; black ones are the owner's own choice.
    // (A canvas's sides can be black too, D1076: the frames are asked for by their own set.)
    const frames = panel.locator("fieldset").filter({ has: page.locator("legend", { hasText: /^Frames$/ }) });
    await expect(frames.getByRole("radio", { name: "Oak", exact: true })).toBeChecked();
    await frames.getByText("Black", { exact: true }).click();
    await expect(frames.getByRole("radio", { name: "Black", exact: true })).toBeChecked();
    await expect.poll(() => property(still, "--kfs-frame")).not.toBe(frame);
    // No frame at all (D1074): every work a stretched canvas. There is no glass to choose then, and the still picture draws no frame.
    const seen = panel.locator("legend", { hasText: "A work is seen" }); // its explanation stands beside it
    await expect(seen).toBeVisible();
    await panel.getByText("None: a stretched canvas", { exact: true }).click();
    await expect(seen).toBeHidden();
    await expect(still.locator(".kfs-spot[data-bare]").first()).toBeVisible();
    await expect(still.locator(".kfs-spot:not([data-bare])")).toHaveCount(0);
    // A canvas's sides (D1076): the picture carried round them as it comes, or left white, or painted black.
    const sides = panel.locator("fieldset").filter({ has: page.locator("legend", { hasText: "A canvas's sides show" }) });
    await expect(sides.getByRole("radio", { name: "The picture", exact: true })).toBeChecked();
    await sides.getByText("White", { exact: true }).click();
    await expect(sides.getByRole("radio", { name: "White", exact: true })).toBeChecked();
    await panel.getByText("Frames", { exact: true }).scrollIntoViewIfNeeded();
    await shot(page, "showroom-builder-frameless");
    await sides.getByText("The picture", { exact: true }).click();
    await frames.getByText("Black", { exact: true }).click();
    // Where the labels hang (D1077): beside each work as it comes, or under it so works that belong together can hang close.
    const labels = panel.locator("fieldset").filter({ has: page.locator("legend", { hasText: "Labels hang" }) });
    await expect(labels.getByRole("radio", { name: "Beside the work", exact: true })).toBeChecked();
    await labels.getByText("Below the work", { exact: true }).click();
    await expect(labels.getByRole("radio", { name: "Below the work", exact: true })).toBeChecked();
    await labels.scrollIntoViewIfNeeded();
    await shot(page, "showroom-builder-labels");
    await labels.getByText("Beside the work", { exact: true }).click();
    // How the room hangs them (D1080): one by one as it comes. In groups every label hangs under its work, so there is no place left to choose for it.
    const hanging = panel.locator("fieldset").filter({ has: page.locator("legend", { hasText: /^Hanging / }) });
    await expect(hanging.getByRole("radio", { name: "One by one", exact: true })).toBeChecked();
    await hanging.getByText("In groups", { exact: true }).click();
    await expect(hanging.getByRole("radio", { name: "In groups", exact: true })).toBeChecked();
    await expect(labels).toHaveCount(0);
    await hanging.scrollIntoViewIfNeeded();
    await shot(page, "showroom-builder-groups");
    await hanging.getByText("One by one", { exact: true }).click();
    await expect(labels.getByRole("radio", { name: "Beside the work", exact: true })).toBeChecked();
    await expect(seen).toBeVisible();
    await expect(still.locator(".kfs-spot:not([data-bare])").first()).toBeVisible();
    // Glass on a garden outside (D1069): each piece a switch of its own, off until it is pressed; the season comes with the first, and
    // the blinds only with the window wall they hang at. Each room has its own three (D1070).
    const windows = panel.locator("[data-showroom-windows]");
    await expect(windows.getByRole("checkbox")).toHaveCount(6);
    await expect(windows.getByRole("checkbox", { checked: true })).toHaveCount(0);
    await expect(windows.getByRole("radio", { name: "Autumn" })).toHaveCount(0);
    await windows.getByRole("checkbox", { name: "A corner window by the door, on the left" }).check();
    await expect(windows.getByRole("checkbox", { checked: true })).toHaveCount(1);
    // What lies behind the glass (D1081): with Photoreal on, a photographed courtyard. It has the season it was taken in; the drawn garden's is chosen, and kept.
    const outside = windows.locator("fieldset").filter({ has: page.locator("legend", { hasText: "Behind the glass" }) });
    await expect(outside.getByRole("radio", { name: "Courtyard in the sun" })).toBeChecked();
    await expect(windows.getByRole("radio", { name: "Summer" })).toHaveCount(0);
    await outside.getByText("Drawn garden", { exact: true }).click();
    await expect(windows.getByRole("radio", { name: "Summer" })).toBeChecked();
    await windows.getByText("Autumn", { exact: true }).click();
    await photo.uncheck();
    await expect(outside).toHaveCount(0);
    await expect(windows).toContainText("With Photoreal on, you can have a photographed garden outside instead.");
    await photo.check();
    await outside.getByText("Lawn in autumn", { exact: true }).click();
    await expect(outside.getByRole("radio", { name: "Lawn in autumn" })).toBeChecked();
    await expect(windows.getByRole("radio", { name: "Autumn", exact: true })).toHaveCount(0);
    await outside.getByText("Drawn garden", { exact: true }).click();
    await expect(windows.getByRole("radio", { name: "Autumn", exact: true })).toBeChecked();
    await outside.getByText("Lawn in autumn", { exact: true }).click();
    await outside.scrollIntoViewIfNeeded();
    await shot(page, "showroom-builder-outside");
    await expect(windows.getByRole("checkbox", { name: "Vertical blinds at the window wall" })).toHaveCount(0);
    // The corner windows have blinds of their own (D1072): offered with the first corner window, with their own turn and the cloth.
    await expect(windows.getByText("Corner blinds: how far shut")).toHaveCount(0);
    await windows.getByRole("checkbox", { name: "Vertical blinds at the corner windows" }).check();
    await expect(windows.getByText("Corner blinds: how far shut")).toBeVisible();
    await expect(windows.getByText("Blinds: light through the cloth")).toBeVisible();
    await expect(windows.getByText(/^Blinds: how far shut/)).toHaveCount(0);
    // The second room's glass is its own: a window wall there brings the blinds, and takes them away with it; a corner stays.
    const second = windows.locator('[data-showroom-glass-room="2"]');
    await expect(second.getByRole("checkbox")).toHaveCount(3);
    await expect(second).toContainText("Seen when the showroom has a second room.");
    await second.getByRole("checkbox", { name: "Its right-hand wall as a window" }).check();
    await expect(windows.getByRole("checkbox", { name: "Vertical blinds at the window wall" })).toHaveCount(1);
    await second.getByRole("checkbox", { name: "Its right-hand wall as a window" }).uncheck();
    await expect(windows.getByRole("checkbox", { name: "Vertical blinds at the window wall" })).toHaveCount(0);
    await second.getByRole("checkbox", { name: "A corner window at its far end, on the right" }).check();
    await expect(windows.getByRole("checkbox", { checked: true })).toHaveCount(3);
    await shot(page, "showroom-builder-3-customise");
    await panel.getByRole("button", { name: "Done" }).click();

    // On the canvas Enter is a picture of the button, not one: the room is the site's, and the builder loads no 3D.
    await expect(block.getByRole("button", { name: "Gå inn i visningsrommet" })).toHaveCount(0);
    expect(await page.evaluate(() => "__THREE__" in window)).toBe(false);
    await shot(page, "showroom-builder-4-canvas");

    const title = `Visningsrom ${Date.now()}`;
    await page.getByRole("textbox", { name: "Title", exact: true }).fill(title);
    await page.getByRole("button", { name: "Publish", exact: true }).click();
    await page.waitForURL(/saved=published/);
    // The sticker's words went with the page as they were typed.
    const sql = testDb();
    try {
      const kept = await sql`
        select 1 from commerce.pages p join commerce.stores s on s.id = p.store_id
         where s.slug = ${E2E_STORE} and p.slug = ${title.toLowerCase().replace(" ", "-")}
           and jsonb_path_exists(p.published::jsonb, '$.** ? (@.type == "showroom" && @.stickerText == "Ervervet" && @.look.cornerWest == true && @.look.corner2East == true && !exists(@.look.garden2) && @.look.photo == true && @.look.outside == "lawn" && @.look.season == "autumn" && @.look.cornerBlinds == "vertical" && !exists(@.look.blinds))')`;
      expect(kept).toHaveLength(1);
    } finally {
      await sql.end();
    }

    // As a visitor sees it: the door in the room the owner chose, under their heading, and the same works listed under it.
    await page.goto(`/s/${E2E_STORE}/${title.toLowerCase().replace(" ", "-")}`);
    const door = page.locator("[data-showroom]");
    await expect(door.getByRole("heading", { level: 2, name: "Vårens utstilling" })).toBeVisible();
    expect(await property(door.locator(".kfs-still"), "--kfs-wall")).toBe(evening);
    await expect(door.getByRole("button", { name: "Gå inn i visningsrommet" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 3, name: "Alle verkene" })).toBeVisible();
    await expect(page.locator(".kfs-list ~ * a[href*='/p/']").first()).toBeVisible();
  });
});

test.describe("in a store's builder, with the owner's browser on another clock than the store", () => {
  test.use({ storageState: OWNER.state, timezoneId: "America/New_York" });

  test("the times a showroom's works can be bought between wait for chosen works, are typed on the store's clock and are kept as moments", async ({ page }) => {
    test.setTimeout(90_000);
    const sql = testDb();
    try {
      const [store] = await sql`select time_zone from commerce.stores where slug = ${E2E_STORE}`;
      const zone = String(store.time_zone);
      expect(zone).not.toBe("America/New_York");
      const kept = (text: string) => new Date(localInstant(text, zone)!).toISOString();

      await page.goto(`/admin/${E2E_STORE}/pages/new`);
      const { block, panel } = await addShowroom(page);
      await panel.locator("details > summary").filter({ hasText: "Selling" }).first().click();
      const from = panel.getByLabel("From", { exact: true });
      const until = panel.getByLabel("Until", { exact: true });

      // A room of every product: times there would close the whole store, so they cannot be set, and the settings say what to choose first.
      await expect(from).toBeDisabled();
      await expect(until).toBeDisabled();
      await expect(panel.getByText(/^First choose a category or a tag under Which works hang:/)).toBeVisible();

      // With a tag chosen they open, and say whose clock they are on.
      await panel.getByRole("group", { name: "Tags" }).getByRole("checkbox").first().check();
      await expect(from).toBeEnabled();
      await expect(panel.getByText(`Times are in your store's time zone, ${zone}.`, { exact: false })).toBeVisible();

      // Six in the evening is six in the evening in the store, whatever this browser's clock says: the canvas says it as the site's door will.
      await from.fill("2031-06-20T18:00");
      await expect(from).toHaveValue("2031-06-20T18:00");
      const line = block.locator(".kfs-dates");
      await expect(line).toHaveText(`Verkene kan kjøpes fra ${momentWords(kept("2031-06-20 18:00"), "nb-NO", zone)}`);
      await expect(line).toContainText("kl. 18:00");

      // A last moment before the first is said at once; a later one is taken.
      await until.fill("2031-06-19T18:00");
      await expect(panel.getByText("The last time must come after the first.")).toBeVisible();
      await until.fill("2031-06-27T20:30");
      await expect(panel.getByText("The last time must come after the first.")).toBeHidden();
      await shot(page, "showroom-builder-6-dates");

      // Saved as a draft: published, the times would hold this shared store's products for every other test. The moments kept are the
      // store's hours, and a draft holds nothing.
      const title = `Visningsrom tider ${Date.now()}`;
      await page.getByRole("textbox", { name: "Title", exact: true }).fill(title);
      await page.getByRole("button", { name: "Save draft" }).click();
      await expect(page.getByRole("status").filter({ hasText: "Draft saved." })).toBeVisible();
      const [saved] = await sql`
        select jsonb_path_query_first(p.draft, '$.** ? (@.type == "showroom")') as showroom, p.buy_windows
          from commerce.pages p join commerce.stores s on s.id = p.store_id
         where s.slug = ${E2E_STORE} and p.draft ->> 'title' = ${title}`;
      expect(saved.showroom).toMatchObject({ buyFrom: kept("2031-06-20 18:00"), buyUntil: kept("2031-06-27 20:30") });
      expect(saved.buy_windows).toBeNull();
    } finally {
      await sql.end();
    }
  });
});

test.describe("in Kaizena Flow's own builder", () => {
  test.use({ storageState: ADMIN.state });

  test("a showroom names the store whose works hang, and its market", async ({ page }) => {
    await page.goto("/admin/platform/pages/new");
    const { block, panel } = await addShowroom(page);

    // The platform has no products of its own: the settings start with whose works hang, and where.
    const store = panel.getByRole("combobox", { name: "Store", exact: true });
    await expect(store).toBeVisible();
    await expect(panel.getByRole("combobox", { name: "Market", exact: true })).toBeVisible();
    await expect(panel.getByText("Each label links to the product in its store")).toBeVisible();
    await store.selectOption({ label: "E2E Shop" });
    await expect(block.locator(".kfs-spot img").first()).toBeVisible();
    await expect(panel.getByRole("radio", { name: "Gallery" })).toBeChecked();
    await shot(page, "showroom-builder-5-platform");
  });
});
