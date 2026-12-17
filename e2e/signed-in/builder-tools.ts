import { expect, type Locator, type Page } from "@playwright/test";

import { awake } from "../awake";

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

/**
 * Opens a block's settings from its Edit tool, as a person does: once the builder answers presses (`awake`, incident 5d86f488), one hover
 * and one press. Pressing until the panel opened (the loop this replaced) hid a slow page behind retries and turned main red when the
 * retries ran out (ci-red #131).
 */
export async function openBlockSettings(page: Page, block: Locator): Promise<void> {
  await awake(page, "builder");
  await block.hover();
  await block.locator(":scope > [data-builder-tools]").getByRole("button", { name: /^Edit \(/ }).click();
  await expect(page.locator("[data-settings-panel]")).toBeVisible();
}
