import { expect, test, type Page } from "@playwright/test";
import type postgres from "postgres";

import { storePageRows } from "./db";

/**
 * A grid row (D969), arranged in the database as the builder saves one: the row's `tracks` and `cellHeight`, each column's `area`
 * on the grid and its `layer` where it overlaps another. On a computer a column spans the tracks and rows of its area and a higher
 * layer is drawn on top; a phone stacks the columns in order, as any row.
 */

const column = (id: string, words: string, extra: Record<string, postgres.JSONValue> = {}) => ({
  id,
  blocks: [{ id: `${id}-b`, type: "heading", text: words, level: 2 }],
  ...extra,
});

const ROWS: postgres.JSONValue[] = [
  // One large, two beside (the builder's "feature" grid).
  {
    id: "bento",
    type: "row",
    layout: "3",
    tracks: 3,
    cellHeight: 200,
    columns: [
      column("big", "Stor", { area: { x: 1, y: 1, w: 2, h: 2 } }),
      column("top", "Oppe", { area: { x: 3, y: 1, w: 1, h: 1 } }),
      column("low", "Nede", { area: { x: 3, y: 2, w: 1, h: 1 } }),
    ],
  },
  // A card over a picture: the card overlaps the column under it and is drawn on top.
  {
    id: "layered",
    type: "row",
    layout: "2",
    tracks: 12,
    cellHeight: 80,
    columns: [
      column("under", "Under", { area: { x: 1, y: 1, w: 8, h: 5 }, background: { type: "color", color: "#dbeafe" } }),
      column("over", "Over", { area: { x: 7, y: 2, w: 6, h: 3 }, layer: 1, background: { type: "color", color: "#1e3a8a" } }),
    ],
  },
];

let url = "";
test.beforeAll(async () => {
  url = await storePageRows("rutenett", ROWS);
});

async function box(page: Page, id: string) {
  const found = await page.locator(`.kz-${id}`).first().boundingBox();
  expect(found, `column ${id} is drawn`).not.toBeNull();
  return found!;
}
const near = (actual: number, expected: number, message: string, tolerance = 2) =>
  expect(Math.abs(actual - expected), `${message} (${actual} against ${expected})`).toBeLessThanOrEqual(tolerance);

test("a grid row's columns span their areas and a higher layer is drawn on top", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.goto(url);

  const [big, top, low] = [await box(page, "big"), await box(page, "top"), await box(page, "low")];
  near(big.y, top.y, "the large column and the first beside it start on one row");
  expect(top.x, "the two sit to the right of the large one").toBeGreaterThan(big.x + big.width - 1);
  near(low.x, top.x, "one under the other");
  expect(low.y).toBeGreaterThan(top.y + top.height - 1);
  near(big.y + big.height, low.y + low.height, "the large column is as tall as the two and the gap between them");
  near(big.width / top.width, 2, "and two tracks wide", 0.15);
  expect(top.height, "a row of the grid is at least its height").toBeGreaterThanOrEqual(199);

  await page.locator(".kz-over").first().scrollIntoViewIfNeeded();
  const [under, over] = [await box(page, "under"), await box(page, "over")];
  expect(over.x, "the card starts inside the picture").toBeLessThan(under.x + under.width);
  expect(over.y).toBeGreaterThan(under.y);
  expect(over.y).toBeLessThan(under.y + under.height);
  expect(await page.locator(".kz-over").first().evaluate((el) => getComputedStyle(el).zIndex)).toBe("1");
  // Where the two overlap, the card is what the pointer finds (the point is in the window: the row is scrolled into view).
  const x = (over.x + under.x + under.width) / 2;
  const y = over.y + over.height / 2;
  const found = await page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.closest("[class*='kz-']")?.className ?? "", [x, y]);
  expect(found).toContain("kz-over");
});

test("a phone stacks a grid row's columns in order", async ({ page }) => {
  await page.setViewportSize({ width: 420, height: 900 });
  await page.goto(url);
  const order = ["big", "top", "low", "under", "over"];
  const boxes = await Promise.all(order.map((id) => box(page, id)));
  for (const [index, found] of boxes.entries()) {
    near(found.x, boxes[0].x, `${order[index]} is at the left edge of the one column`);
    if (index > 0) expect(found.y, `${order[index]} is under ${order[index - 1]}`).toBeGreaterThanOrEqual(boxes[index - 1].y + boxes[index - 1].height - 1);
  }
});
