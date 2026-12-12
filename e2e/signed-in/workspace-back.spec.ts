import { expect, test } from "@playwright/test";

import { E2E_STORE, OWNER } from "./accounts";

/**
 * A page opened from Pages in the builder, a workspace with no sidebar, leads back to Pages from the top bar (`WorkspaceBack`): the way
 * back was the rail's Website tile, which few would think of.
 */
test.use({ storageState: OWNER.state });

test("a page opened in the builder leads back to Pages from the top bar", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/admin/${E2E_STORE}/pages`);
  const editors = await page
    .locator(`a[href^="/admin/${E2E_STORE}/pages/"]`)
    .evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? "").filter((href) => /\/pages\/[0-9a-f-]{36}$/.test(href)));
  expect(editors.length).toBeGreaterThan(0);
  await page.goto(editors[0]);
  await expect(page.locator("[data-editor-bar]")).toBeVisible();

  const back = page.locator("header[data-admin-topbar]").getByRole("link", { name: "Pages", exact: true });
  await expect(back).toBeVisible();
  await expect(back).toHaveAttribute("href", `/admin/${E2E_STORE}/pages`);
  await back.click();
  await expect(page).toHaveURL(new RegExp(`/admin/${E2E_STORE}/pages$`));
  await expect(page.locator("header[data-admin-topbar] [data-workspace-back]")).toHaveCount(0);
});
