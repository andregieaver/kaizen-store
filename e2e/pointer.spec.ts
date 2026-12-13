import { expect, test, type Locator, type Page } from "@playwright/test";
import type postgres from "postgres";

import { storePageWith, testDb } from "./db";

/**
 * The pointer (D968): the site's own cursor (a theme choice), a part's own cursor and a part that moves with the pointer, arranged in
 * the database as the builder saves them. What matters: the browser's cursor is hidden only while the site's is drawn and comes back
 * over a part that asks for it; phones and visitors who prefer less motion keep their own; a part's sign shows over that part only.
 */

const heading = (id: string, text: string, motion?: Record<string, postgres.JSONValue>) => ({ id, type: "heading", text, level: 2, ...(motion && { motion }) });
const BLOCKS: postgres.JSONValue[] = [
  heading("plain", "Bare tekst"),
  { id: "go", type: "button", label: "Til et sted", href: "/et-sted" },
  heading("play", "Se filmen", { cursor: "play" }),
  heading("own", "Nettleserens her", { cursor: "native" }),
  heading("drift", "Flyter med", { hover: { effect: "follow", intensity: "strong" } }),
];

async function themeCursor(url: string, cursor: string) {
  const slug = url.split("/")[2];
  const sql = testDb();
  try {
    await sql`
      update commerce.stores set theme = jsonb_set(coalesce(theme, '{}'::jsonb), '{settings}',
        coalesce(theme->'settings', '{}'::jsonb) || ${sql.json({ cursor })}::jsonb, true)
      where slug = ${slug}`;
  } finally {
    await sql.end();
  }
}

let site = "";
let parts = "";
test.beforeAll(async () => {
  site = await storePageWith("peker", BLOCKS);
  await themeCursor(site, "dot");
  parts = await storePageWith("pekerdel", BLOCKS);
});

const part = (page: Page, id: string) => page.locator(`.kz-${id}`).first();
const ring = (page: Page) => page.locator('[data-kz-cur="ring"]');
const cursorOf = (page: Page, selector: string) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).cursor);

async function pointAt(page: Page, id: string | Locator) {
  const box = await (typeof id === "string" ? part(page, id) : id).boundingBox();
  if (!box) throw new Error(`${String(id)} has no box`);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
}

test("the site's cursor follows the pointer, grows over a link and shows a part's sign", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.goto(site);
  await expect(page.locator("html")).toHaveAttribute("data-kz-cursor", "dot");
  // The cursor script comes after hydration, with the motion runtime.
  await expect(page.locator("html")).toHaveAttribute("data-kz-cur-live", "");
  await pointAt(page, "plain");
  await expect(ring(page)).toHaveAttribute("data-shown", "");
  expect(await cursorOf(page, "body")).toBe("none");

  await pointAt(page, page.getByRole("link", { name: "Til et sted" }));
  await expect(ring(page)).toHaveAttribute("data-at", "link");

  await pointAt(page, "play");
  await expect(ring(page)).toHaveAttribute("data-sign", "play");
  await expect(ring(page)).not.toHaveAttribute("data-at", /.*/);

  // A part that keeps the browser's cursor: the site's goes, the browser's is back.
  await pointAt(page, "own");
  await expect(ring(page)).not.toHaveAttribute("data-shown", /.*/);
  expect(await cursorOf(page, ".kz-own")).toBe("auto");

  // It sits where the pointer is (the ring catches up).
  await page.mouse.move(300, 200);
  await expect.poll(() => ring(page).evaluate((el) => el.style.translate)).toBe("300px 200px");
});

test("a part's own cursor shows over that part only where the site has none", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.goto(parts);
  await expect(page.locator("html")).toHaveAttribute("data-kz-cur-parts", "");
  await pointAt(page, "plain");
  await expect(ring(page)).not.toHaveAttribute("data-shown", /.*/);
  expect(await cursorOf(page, "body")).not.toBe("none");
  await pointAt(page, "play");
  await expect(ring(page)).toHaveAttribute("data-shown", "");
  await expect(ring(page)).toHaveAttribute("data-sign", "play");
  expect(await cursorOf(page, ".kz-play")).toBe("none");
});

test("a part moves with the pointer and goes home when the pointer is in the middle", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.goto(parts);
  await expect(page.locator("html")).toHaveAttribute("data-fx-ready", "");
  const transform = () => part(page, "drift").evaluate((el) => (el as HTMLElement).style.transform);
  await page.mouse.move(600, 450);
  await page.mouse.move(1190, 450, { steps: 6 });
  // About 28 pixels to the right at its strong strength (18 × 1.6, the pointer near the edge), none up or down.
  await expect.poll(transform).toMatch(/^translate3d\((2\d|1\d)\.\d+px, 0px, 0px\)$/);
  await page.mouse.move(600, 450, { steps: 6 });
  await expect.poll(transform).toBe("");
});

test.describe("less motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("keeps the browser's cursor, and nothing moves with the pointer", async ({ page }) => {
    await page.goto(site);
    await page.mouse.move(200, 200);
    await page.mouse.move(400, 300, { steps: 4 });
    await expect(page.locator("[data-kz-cur]")).toHaveCount(0);
    await expect(page.locator("html")).not.toHaveAttribute("data-kz-cur-live", /.*/);
    expect(await part(page, "drift").evaluate((el) => (el as HTMLElement).style.transform)).toBe("");
  });
});

test.describe("a phone", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test("keeps its own: no cursor is drawn", async ({ page }) => {
    await page.goto(site);
    await expect(page.locator("html")).toHaveAttribute("data-fx-ready", "");
    await expect(page.locator("[data-kz-cur]")).toHaveCount(0);
  });
});
