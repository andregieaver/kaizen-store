import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Gives a part of the builder's canvas the focus and waits for the canvas's tools (Measure's layer, the clipboard's keys, Shift + click),
 * which the focus brings (D977). The part is drawn before the builder's scripts come, so the focus can come first: the builder then brings
 * the tools for the focus it finds. Focusing it again would not help: a part that holds the focus gets no new focus event.
 */
export async function focusForTools(page: Page, part: Locator): Promise<void> {
  await expect(part).toBeVisible();
  await part.focus();
  await expect(page.locator("[data-builder-measure]")).toBeAttached({ timeout: 20_000 });
  await expect(part).toBeFocused();
}
