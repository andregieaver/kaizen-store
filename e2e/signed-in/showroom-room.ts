import path from "node:path";

import { expect, type Page } from "@playwright/test";

import { newBlock } from "../../src/lib/page-rows";
import { testDb } from "../db";
import { E2E_STORE } from "./accounts";

/**
 * What the specs that open a showroom's room as signed-in people share (`showroom-customise`, `showroom-arrange`,
 * `showroom-glass`, `showroom-photo`): the browser's software 3D, a page with one showroom on it, the room's parts and how to enter it, and the
 * outline of the work the hanging tool has chosen.
 *
 * They are four files and not one because the room is the heaviest thing this suite draws: one file runs in one worker from its
 * first test to its last, and as one file these tests ran alone at the suite's end for a third of its time (ci-red #184). The
 * test that draws the garden has a file to itself, so no test opens a room in the browser that has just drawn one.
 */

// The room is drawn in 3D and the test browser has no graphics card: it is told to draw 3D in software, which a browser does not do unasked.
export const SOFTWARE_3D = {
  launchOptions: {
    ...(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {}),
    args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"],
  },
  ...(process.env.E2E_SHOTS ? { deviceScaleFactor: 2 } : {}),
};

// Software 3D is slow: a room that a phone opens in a second takes this browser many.
export const ROOM_MS = 90_000;
// A test's own limit (`test.setTimeout()` in its body) starts with its body. Until then, while its browser context is made, the
// limit is the suite's 30 seconds, and a browser that has just drawn a room in software, beside another that is drawing one, can
// take longer than that to hand a context out on a slow runner (ci-red #184 and #185: both times the test after a room's waited
// over 30 seconds for its context, failed there and was run again). So each of the four files gives its tests this limit from
// their start (`test.describe.configure()`): the wait is then part of the test, which says in its body how long it may take.
export const ROOM_TEST_MS = 540_000;
export const STEP_MS = 30_000;

/** With `E2E_SHOTS` set to a folder, a step is kept there as a picture, drawn at twice the pixels. */
export async function shot(page: Page, name: string) {
  if (process.env.E2E_SHOTS) await page.screenshot({ path: path.join(process.env.E2E_SHOTS, `${name}.png`) });
}

/** A published page of the test store with one showroom on it, as it comes: a spec's own room, so no test finds another's. */
export async function showroomPage(slug: string, title: string) {
  const sql = testDb();
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${E2E_STORE}`;
    const content = {
      title,
      slug,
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
      values (${store.id}, ${slug}, ${sql.json(content as never)}, ${sql.json(content as never)}, now()) returning id`;
    return String(row.id);
  } finally {
    await sql.end();
  }
}

export function parts(page: Page) {
  const door = page.locator("[data-showroom]");
  const room = page.locator("dialog[data-showroom-room]");
  return { door, room, chip: room.locator("[data-showroom-customise]"), panel: room.locator("[data-showroom-panel]") };
}

/** Presses Enter once the door answers, and waits until the room is shown: its veil lifted, the works hung. */
export async function enterRoom(page: Page) {
  const { door, room } = parts(page);
  await expect(page.locator("[data-showroom][data-ready]")).toBeAttached({ timeout: STEP_MS });
  await door.getByRole("button", { name: "Gå inn i visningsrommet" }).click();
  await expect(room).toBeVisible({ timeout: STEP_MS });
  await expect(room.locator(".kfs-veil[data-gone]")).toBeAttached({ timeout: ROOM_MS });
}

/** The calls a page makes to the route behind Customise, and the scripts it fetches, from here on. */
export function watch(page: Page) {
  const calls: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/platform/editor/showroom")) calls.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  return calls;
}

export const wall = (page: Page) => parts(page).door.locator(".kfs-still").evaluate((el) => getComputedStyle(el).getPropertyValue("--kfs-wall").trim());

export type Spot = { x: number; y: number };
/** The chosen work as its tool outlines it on the screen: top left, top right, bottom right, bottom left; none while it is out of sight. */
export async function outlineOf(page: Page): Promise<Spot[]> {
  const points = (await page.locator("[data-showroom-arrange] polygon").getAttribute("points")) ?? "";
  return points.split(" ").filter(Boolean).map((pair) => ({ x: Number(pair.split(",")[0]), y: Number(pair.split(",")[1]) }));
}
/** The same once the room has stopped moving: a walk up to a work, or the walls hung again. */
export async function steadyOutline(page: Page): Promise<Spot[]> {
  // The room says while it walks to the chosen work: a slow machine draws the same picture twice in the middle of a walk.
  const walking = page.locator("[data-showroom-arrange][data-walking]");
  await expect(walking).toHaveCount(0, { timeout: ROOM_MS });
  let before = "";
  await expect
    .poll(
      async () => {
        // Such a machine can take longer over one picture than lies between two looks: only what was drawn anew since the last look can tell that nothing moved.
        await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => done())))));
        const now = JSON.stringify(await outlineOf(page));
        const still = now !== "[]" && now === before && (await walking.count()) === 0;
        before = now;
        return still;
      },
      { timeout: ROOM_MS, intervals: [600] },
    )
    .toBe(true);
  return outlineOf(page);
}
export const middleOf = (spots: Spot[]): Spot => ({ x: spots.reduce((sum, spot) => sum + spot.x, 0) / spots.length, y: spots.reduce((sum, spot) => sum + spot.y, 0) / spots.length });
export const widthOf = (spots: Spot[]) => Math.hypot(spots[1].x - spots[0].x, spots[1].y - spots[0].y);
