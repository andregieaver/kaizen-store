import { expect, type Page } from "@playwright/test";

/**
 * Every streamed boundary is in place: React moves a finished one's server copy out of its hidden `S:` segment once its stylesheets
 * have loaded, and leaves it there for good when it gives the boundary up. Until then a boundary's fallback and its finished copy are
 * both in the page (a locked page's gate, D974, twice), so a test reads or types into the page after this.
 */
export async function streamed(page: Page): Promise<void> {
  await page.waitForLoadState("load");
  await expect(page.locator('div[hidden][id^="S:"]')).toHaveCount(0);
}
