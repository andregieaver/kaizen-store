import { expect, test, type Page } from "@playwright/test";
import type postgres from "postgres";

import { storePageRows } from "./db";

/**
 * A picture of its own per screen size, and its focal point (D971), arranged in the database as the builder saves them: a row's
 * picture background with a tall picture for phones, and a square-cut picture component with one too. Each screen shows its own
 * picture, cut around its focal point, and never loads the other.
 */

const port = Number(process.env.PORT ?? 3000);
const file = (name: string, width: number, height: number) => ({ url: `http://localhost:${port}/e2e-orbit/${name}`, width, height });
const WIDE = file("botanica-hero.webp", 1600, 900);
const TALL = file("botanica-plant-monstera.webp", 1200, 1600);

const ROWS: postgres.JSONValue[] = [
  {
    id: "hero",
    type: "row",
    layout: "1",
    height: 60,
    background: { type: "image", image: { ...WIDE, focus: { x: 20, y: 80 } }, overlay: null, atSize: { sm: { ...TALL, focus: { x: 50, y: 30 } } } },
    columns: [{ id: "c1", blocks: [{ id: "words", type: "heading", text: "Lys", level: 1 }] }],
  },
  {
    id: "second",
    type: "row",
    layout: "1",
    columns: [{ id: "c2", blocks: [{ id: "pic", type: "image", image: { ...WIDE, alt: "Et skilt", focus: { x: 70, y: 40 } }, caption: "", shape: "square", atSize: { sm: TALL } }] }],
  },
];

let url = "";
test.beforeAll(async () => {
  url = await storePageRows("bildestr", ROWS);
});

/** The page at a width, and the pictures the browser asked for while drawing it. */
async function open(page: Page, width: number) {
  const asked: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "image") asked.push(request.url());
  });
  await page.setViewportSize({ width, height: 900 });
  await page.goto(url);
  await page.locator('[data-kz-pic^="pic:"]').filter({ visible: true }).scrollIntoViewIfNeeded();
  await page.waitForLoadState("networkidle");
  const shown = (mark: string) => page.locator(`[data-kz-pic="${mark}"]`).first().evaluate((img) => getComputedStyle(img).display !== "none");
  const position = (mark: string) => page.locator(`[data-kz-pic="${mark}"]`).first().evaluate((img) => getComputedStyle(img).objectPosition);
  return { asked, shown, position };
}

const loaded = (asked: string[], picture: { url: string }) => asked.some((one) => one.includes(new URL(picture.url).pathname.replace(/\.webp$/, "")));

test("a computer shows the main pictures, cut around their focal points, and never loads the phone's", async ({ page }) => {
  const { asked, shown, position } = await open(page, 1280);
  expect([await shown("hero:xl"), await shown("hero:sm"), await shown("pic:xl"), await shown("pic:sm")]).toEqual([true, false, true, false]);
  expect(await position("hero:xl")).toBe("20% 80%");
  expect(await position("pic:xl")).toBe("70% 40%");
  expect(loaded(asked, WIDE), "the main picture is loaded").toBe(true);
  expect(loaded(asked, TALL), "the phone's picture is not").toBe(false);
});

test("a phone shows its own pictures, and never loads the main one", async ({ page }) => {
  const { asked, shown, position } = await open(page, 400);
  expect([await shown("hero:xl"), await shown("hero:sm"), await shown("pic:xl"), await shown("pic:sm")]).toEqual([false, true, false, true]);
  expect(await position("hero:sm")).toBe("50% 30%");
  expect(loaded(asked, TALL), "the phone's picture is loaded").toBe(true);
  expect(loaded(asked, WIDE), "the main picture is not").toBe(false);
});
