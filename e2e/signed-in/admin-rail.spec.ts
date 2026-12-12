import { expect, test, type Locator, type Page } from "@playwright/test";

import { E2E_STORE, OWNER } from "./accounts";

/**
 * A tile of the narrowed rail names its section beside it, under the pointer and the keyboard, above whatever the page lifts: in the
 * builder its sidebar covered the name, as the rail is sticky, a layer of its own (`admin-rail.tsx`). Escape hides the name.
 */
test.use({ storageState: OWNER.state });

/**
 * Whether the name is what the page shows at its far end, where it lies over the page beside the rail. The name lets the pointer through,
 * which `elementFromPoint()` follows, so it takes the pointer for the one look.
 */
async function nameOnTop(page: Page, name: Locator): Promise<boolean> {
  const box = await name.boundingBox();
  if (!box) return false;
  return page.evaluate(
    ([x, y]) => {
      const shown = document.querySelector<HTMLElement>("[data-rail-name]");
      if (!shown) return false;
      shown.style.pointerEvents = "auto";
      const top = document.elementFromPoint(x, y);
      shown.style.pointerEvents = "";
      return Boolean(top?.closest("[data-rail-name]"));
    },
    [box.x + box.width - 4, box.y + box.height / 2],
  );
}

test("the narrowed rail names a tile above the builder's sidebar, by pointer and keyboard, and Escape hides it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/admin/${E2E_STORE}/pages`);
  const editors = await page
    .locator(`a[href^="/admin/${E2E_STORE}/pages/"]`)
    .evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? "").filter((href) => /\/pages\/[0-9a-f-]{36}$/.test(href)));
  expect(editors.length).toBeGreaterThan(0);
  await page.goto(editors[0]);
  await expect(page.locator("[data-editor-bar]")).toBeVisible();
  const rail = page.locator("[data-admin-rail]");
  await expect(rail).toHaveAttribute("data-collapsed", "");

  const products = rail.getByRole("link", { name: "Products", exact: true });
  const name = page.locator("[data-rail-name]");
  await products.hover();
  await expect(name).toHaveText("Products");
  await expect.poll(() => nameOnTop(page, name)).toBe(true);
  await page.mouse.move(700, 600);
  await expect(name).toHaveCount(0);

  await products.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(name).toHaveText("Products");
  await expect.poll(() => nameOnTop(page, name)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(name).toHaveCount(0);
});
