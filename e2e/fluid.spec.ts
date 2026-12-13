import { expect, test, type Page } from "@playwright/test";
import type postgres from "postgres";

import { storePageRows } from "./db";

/**
 * Sizes that scale with the screen (D970), arranged in the database as the builder saves them: a part with `fluid` slides its text
 * sizes and spacing from its phone values (375 pixels wide) to its computer values (1,440 wide); the same part without it steps at the
 * screen sizes, keeping its computer values down to the size that sets others.
 */

const heading = (id: string, fluid: boolean): postgres.JSONValue => ({
  id,
  type: "heading",
  text: fluid ? "Glir" : "Trinn",
  level: 2,
  ...(fluid && { fluid: true }),
  typography: { text: { size: { value: 64, unit: "px" } } },
  at: { sm: { typography: { text: { size: { value: 32, unit: "px" } } } } },
});

const ROWS: postgres.JSONValue[] = [
  {
    id: "sliding",
    type: "row",
    layout: "1",
    fluid: true,
    style: { padding: { top: 80, right: 16, bottom: 80, left: 16 } },
    at: { sm: { style: { padding: { top: 20, right: 16, bottom: 20, left: 16 } } } },
    columns: [{ id: "c1", blocks: [heading("glir", true), heading("trinn", false)] }],
  },
];

let url = "";
test.beforeAll(async () => {
  url = await storePageRows("glir", ROWS);
});

async function measure(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(url);
  const px = (selector: string, property: "fontSize" | "paddingTop") =>
    page.locator(selector).first().evaluate((el, key) => parseFloat(getComputedStyle(el)[key]), property);
  return {
    sliding: await px(".kz-glir h2", "fontSize"),
    stepping: await px(".kz-trinn h2", "fontSize"),
    padding: await px(".kz-sliding", "paddingTop"),
  };
}

const near = (actual: number, expected: number, message: string) =>
  expect(Math.abs(actual - expected), `${message} (${actual} against ${expected})`).toBeLessThanOrEqual(1);

test("a part that scales with the screen slides from its phone size to its computer size", async ({ page }) => {
  const phone = await measure(page, 375);
  near(phone.sliding, 32, "on a phone the heading is its phone size");
  near(phone.padding, 20, "and the row its phone spacing");

  const computer = await measure(page, 1440);
  near(computer.sliding, 64, "on a computer the heading is its computer size");
  near(computer.padding, 80, "and the row its computer spacing");

  // Half way between, on a tablet's width: half way between in size, where the heading without it still has its computer size.
  const between = await measure(page, 908);
  near(between.sliding, 48, "half way between, the heading is half way between");
  near(between.padding, 50, "and the row's spacing too");
  near(between.stepping, 64, "the heading that steps keeps its computer size");
});
