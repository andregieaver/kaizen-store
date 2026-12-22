import path from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { newBlock } from "../../src/lib/page-rows";
import { testDb } from "../db";
import { E2E_STORE, OWNER, READER } from "./accounts";
import { openBlockSettings } from "./builder-tools";

/**
 * *Customise* inside a showroom's room on the live site (D1067), as the store's owner uses it: a chip beside Leave that visitors and
 * people who may not change the website never get, a panel with the room's look whose choices are seen in the room at once, Undo
 * changes, and Save, which writes the look to that showroom of the published page (and its draft, which had the same look), keeps a
 * version and is written down. Homer picks one of three rooms and saves; Lisa's settings are one press away in the same panel.
 *
 * Its second view hangs the works by hand (D1068): a work is dragged along its wall and pulled larger by a corner, directly in the
 * room, or set by its fields; Save keeps where each hangs with the page, and *Hang them all evenly again* gives them back to the room.
 * The page builder opens the same room from a showroom's settings (*Arrange on the walls*), with that tool alone: Done keeps the
 * hanging in the page's draft, Cancel keeps nothing, and the page is published as it was hung.
 *
 * Under *Windows and garden* the room gets glass on a garden outside (D1069): a corner window by itself, the window wall, the season,
 * blinds at the window wall and a tinted roof. The garden is fetched only then, and a room saved with glass opens with it.
 *
 * With `E2E_SHOTS` set to a folder, each step is also kept there as a picture, drawn at twice the pixels.
 */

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
const RUN = Date.now().toString(36);
const SLUG = `rom-${RUN}`;
const ADDRESS = `/s/${E2E_STORE}/${SLUG}`;
// A page of its own for hanging the works by hand, so neither test finds the other's room.
const HANG_SLUG = `henging-${RUN}`;
const HANG_ADDRESS = `/s/${E2E_STORE}/${HANG_SLUG}`;
// And one the page builder hangs by hand.
const WALLS_SLUG = `vegger-${RUN}`;
const WALLS_ADDRESS = `/s/${E2E_STORE}/${WALLS_SLUG}`;
// And one that is given glass on a garden (D1069).
const GARDEN_SLUG = `hage-${RUN}`;
const GARDEN_ADDRESS = `/s/${E2E_STORE}/${GARDEN_SLUG}`;
let pageId = "";
let hangPageId = "";
let wallsPageId = "";
let gardenPageId = "";

async function shot(page: Page, name: string) {
  if (process.env.E2E_SHOTS) await page.screenshot({ path: path.join(process.env.E2E_SHOTS, `${name}.png`) });
}

test.beforeAll(async () => {
  const sql = testDb();
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${E2E_STORE}`;
    const content = {
      title: "Rommet",
      slug: SLUG,
      thumbnail: null,
      seo: { title: "", description: "" },
      searchEngines: true,
      aiAssistants: true,
      categories: [],
      tags: [],
      rows: [{ id: "row-r", type: "row", layout: "1", columns: [{ id: "col-r", blocks: [{ ...newBlock("showroom", () => "visning") }] }] }],
    };
    const [row] = await sql`
      insert into commerce.pages (store_id, slug, draft, published, published_at)
      values (${store.id}, ${SLUG}, ${sql.json(content as never)}, ${sql.json(content as never)}, now()) returning id`;
    pageId = String(row.id);
    const hanging = { ...content, title: "Henging", slug: HANG_SLUG };
    const [second] = await sql`
      insert into commerce.pages (store_id, slug, draft, published, published_at)
      values (${store.id}, ${HANG_SLUG}, ${sql.json(hanging as never)}, ${sql.json(hanging as never)}, now()) returning id`;
    hangPageId = String(second.id);
    const walls = { ...content, title: "Vegger", slug: WALLS_SLUG };
    const [third] = await sql`
      insert into commerce.pages (store_id, slug, draft, published, published_at)
      values (${store.id}, ${WALLS_SLUG}, ${sql.json(walls as never)}, ${sql.json(walls as never)}, now()) returning id`;
    wallsPageId = String(third.id);
    const garden = { ...content, title: "Hage", slug: GARDEN_SLUG };
    const [fourth] = await sql`
      insert into commerce.pages (store_id, slug, draft, published, published_at)
      values (${store.id}, ${GARDEN_SLUG}, ${sql.json(garden as never)}, ${sql.json(garden as never)}, now()) returning id`;
    gardenPageId = String(fourth.id);
  } finally {
    await sql.end();
  }
});

function parts(page: Page) {
  const door = page.locator("[data-showroom]");
  const room = page.locator("dialog[data-showroom-room]");
  return { door, room, chip: room.locator("[data-showroom-customise]"), panel: room.locator("[data-showroom-panel]") };
}

/** Presses Enter once the door answers, and waits until the room is shown: its veil lifted, the works hung. */
async function enterRoom(page: Page) {
  const { door, room } = parts(page);
  await expect(page.locator("[data-showroom][data-ready]")).toBeAttached({ timeout: STEP_MS });
  await door.getByRole("button", { name: "Gå inn i visningsrommet" }).click();
  await expect(room).toBeVisible({ timeout: STEP_MS });
  await expect(room.locator(".kfs-veil[data-gone]")).toBeAttached({ timeout: ROOM_MS });
}

/** The calls a page makes to the route behind Customise, and the scripts it fetches, from here on. */
function watch(page: Page) {
  const calls: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/platform/editor/showroom")) calls.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  return calls;
}

const wall = (page: Page) => parts(page).door.locator(".kfs-still").evaluate((el) => getComputedStyle(el).getPropertyValue("--kfs-wall").trim());

type Spot = { x: number; y: number };
/** The chosen work as its tool outlines it on the screen: top left, top right, bottom right, bottom left; none while it is out of sight. */
async function outlineOf(page: Page): Promise<Spot[]> {
  const points = (await page.locator("[data-showroom-arrange] polygon").getAttribute("points")) ?? "";
  return points.split(" ").filter(Boolean).map((pair) => ({ x: Number(pair.split(",")[0]), y: Number(pair.split(",")[1]) }));
}
/** The same once the room has stopped moving: a walk up to a work, or the walls hung again. */
async function steadyOutline(page: Page): Promise<Spot[]> {
  // The room says while it walks to the chosen work: a slow machine draws the same picture twice in the middle of a walk.
  await expect(page.locator("[data-showroom-arrange][data-walking]")).toHaveCount(0, { timeout: ROOM_MS });
  let before = "";
  await expect
    .poll(
      async () => {
        const now = JSON.stringify(await outlineOf(page));
        const still = now !== "[]" && now === before;
        before = now;
        return still;
      },
      { timeout: ROOM_MS, intervals: [600] },
    )
    .toBe(true);
  return outlineOf(page);
}
const middleOf = (spots: Spot[]): Spot => ({ x: spots.reduce((sum, spot) => sum + spot.x, 0) / spots.length, y: spots.reduce((sum, spot) => sum + spot.y, 0) / spots.length });
const widthOf = (spots: Spot[]) => Math.hypot(spots[1].x - spots[0].x, spots[1].y - spots[0].y);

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

  test("gives the room glass on a garden: a corner window by itself, the window wall with blinds, the season and a tinted roof, saved to the live page", async ({ page }) => {
    test.setTimeout(300_000);
    const failed: string[] = [];
    page.on("pageerror", (error) => failed.push(String(error)));
    // The garden's own pictures, which only a room with glass asks for.
    const fetched: string[] = [];
    page.on("request", (request) => {
      const at = new URL(request.url()).pathname;
      if (at.startsWith("/showroom/garden/")) fetched.push(at);
    });
    // This browser draws the garden in software, which costs by the dot and by the picture, and the suite has minutes to spare, not
    // tens of them: at 1440 by 900 the garden's arrival alone held CI's page still for over 90 seconds (ci-red #184). So the page is
    // small, still wide enough for the panel beside the room; the owner asks for stillness, as anyone may, and the garden is then
    // drawn when something changes and not again and again; and no step only repeats another. That a look loses what a piece of
    // glass alone showed when the glass goes is `withGlass()`'s test (src/lib/showroom.test.ts), and that a visitor's room opens on
    // a garden that moves is the visitor's (e2e/showroom.spec.ts), whose suite has the time.
    await page.setViewportSize({ width: 960, height: 600 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(GARDEN_ADDRESS);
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
    const season = panel.locator('[data-setting="season"]');

    // A room without glass has no garden: nothing of one was fetched, and nothing is offered that only glass shows.
    for (const glass of [west, east, glassWall]) await expect(glass).not.toBeChecked();
    await expect(season).toHaveCount(0);
    await expect(blinds).toHaveCount(0);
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
    await shot(page, "windows-1-corner");

    // The window wall too, with blinds half shut, in autumn.
    await glassWall.check();
    await blinds.check();
    await panel.locator('[data-setting="blindTurn"]').getByRole("slider").fill("40");
    await expect(panel.locator('[data-setting="blindTurn"] [data-value]')).toHaveText("40 %");
    await season.getByRole("radio", { name: "Autumn" }).check();
    await shot(page, "windows-2-wall");

    const save = panel.getByRole("button", { name: "Save", exact: true });
    await save.click();
    await expect(panel.locator(".kfsc-note")).toHaveText("Saved. Visitors see this room now.", { timeout: STEP_MS });
    const kept = { cornerWest: true, garden: true, blinds: "vertical", blindTurn: 0.4, season: "autumn", skylight: "tinted" };
    const sql = testDb();
    try {
      const [row] = await sql`select published #> '{rows,0,columns,0,blocks,0,look}' as live from commerce.pages where id = ${gardenPageId}`;
      expect(row.live).toEqual(kept);
    } finally {
      await sql.end();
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
