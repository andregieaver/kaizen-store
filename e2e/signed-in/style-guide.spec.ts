import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { ADMIN, E2E_STORE, OWNER } from "./accounts";

/**
 * A theme's style guide (D976): Design's *Style guide* draws the live theme's colours, reading pairs, type, shapes and hover in the site's
 * own look, with the values the browser draws beside each specimen, and downloads its tokens (and, one step away, its CSS variables).
 * The store's and Kaizena Flow's own site's.
 */

/** Saves what a press downloads and gives its name and text. */
async function download(page: Page, press: () => Promise<void>): Promise<{ name: string; text: string }> {
  const [file] = await Promise.all([page.waitForEvent("download"), press()]);
  const path = await file.path();
  return { name: file.suggestedFilename(), text: readFileSync(path, "utf8") };
}

async function readsTheGuide(page: Page) {
  await expect(page.getByRole("heading", { level: 1, name: "Style guide" })).toBeVisible();
  for (const section of ["Colours", "Reading", "Type", "Shapes and sizes", "Hover"]) {
    await expect(page.getByRole("heading", { level: 2, name: section })).toBeVisible();
  }
  // Each colour with its variable, to copy.
  await expect(page.getByText("var(--foreground)").first()).toBeVisible();
  // What the browser draws for a heading: its size, line height, weight and font, read from the specimen itself.
  const h1 = page.getByRole("listitem").filter({ hasText: "Heading 1" });
  await expect(h1.locator(".font-mono")).toHaveText(/^\d+(\.\d+)?px \/ (\d+(\.\d+)?|normal) · \d+( · \S+)?\S/);
  // The specimens are pictures: nothing in them is read out or pressed.
  await expect(page.locator('[data-sg-specimen="h1"]')).toHaveAttribute("aria-hidden", "true");
}

test.describe("a store's style guide", () => {
  test.use({ storageState: OWNER.state });

  test("opens from Design and downloads the theme's tokens, and its CSS variables one step away", async ({ page }) => {
    await page.goto(`/admin/${E2E_STORE}/settings/design`);
    await page.getByRole("link", { name: "Style guide" }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/${E2E_STORE}/settings/design/style-guide$`));
    await readsTheGuide(page);

    const tokens = await download(page, () => page.getByRole("button", { name: "Download tokens" }).click());
    expect(tokens.name).toMatch(/-tokens\.json$/);
    const json = JSON.parse(tokens.text);
    expect(json.color.light.text).toMatchObject({ $type: "color", $description: "var(--foreground)" });
    expect(json.color.light.text.$value.hex).toMatch(/^#[0-9a-f]{6}$/);
    expect(json.radius.button.$type).toBe("dimension");
    expect(json.motion.hover.duration.$value.unit).toBe("ms");

    await page.getByText("Other formats").click();
    const css = await download(page, () => page.getByRole("button", { name: "Download CSS variables" }).click());
    expect(css.name).toMatch(/-variables\.css$/);
    expect(css.text).toContain(":root {");
    expect(css.text).toContain("--foreground:");
  });
});

test.describe("Kaizena Flow's style guide", () => {
  test.use({ storageState: ADMIN.state });

  test("opens from the site's Design and downloads its tokens", async ({ page }) => {
    await page.goto("/admin/platform/site-design");
    await page.getByRole("link", { name: "Style guide" }).click();
    await expect(page).toHaveURL(/\/admin\/platform\/site-design\/style-guide$/);
    await readsTheGuide(page);
    const tokens = await download(page, () => page.getByRole("button", { name: "Download tokens" }).click());
    expect(tokens.name).toBe("kaizena-flow-tokens.json");
    expect(JSON.parse(tokens.text).$description).toContain("Kaizena Flow");
  });
});
