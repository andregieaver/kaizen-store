import type { Page } from "@playwright/test";

import type { ReadyPart } from "../src/components/admin/ready-mark";

/**
 * Waits until a part of the admin answers presses (incident 5d86f488): the part names itself on `<html data-ready>` once React has taken
 * it over (`useReadyMark`, `src/components/admin/ready-mark.ts`). A press before then opens nothing, so a test waits for this and presses
 * once, instead of pressing again and again until something opens.
 */
export async function awake(page: Page, part: ReadyPart, timeout = 30_000): Promise<void> {
  await page.locator(`html[data-ready~="${part}"]`).waitFor({ state: "attached", timeout });
}
