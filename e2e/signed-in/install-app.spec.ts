import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";

import { describeFindings, violationsOn } from "../a11y";
import { OWNER } from "./accounts";

/**
 * *Install the app* in the account menu and on Your account (D920), by Kaizen Life's rule: shown only while there is something to install,
 * hidden once the admin is installed on the device. Headless Chromium makes no offer to install, so the test makes Chrome's: an event
 * `beforeinstallprompt` with its `prompt()` and `userChoice`, sent until the page's catcher (`NativeApp`, after hydration) has it.
 */
test.use({ storageState: OWNER.state });

const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

/** Sends the browser's offer to install; `outcome` is what the person answers in Chrome's dialog. */
async function offer(page: Page, outcome: "accepted" | "dismissed") {
  await page.evaluate((answer) => {
    const event = new Event("beforeinstallprompt", { cancelable: true });
    Object.assign(event, {
      prompt: async () => void ((window as { prompted?: number }).prompted = ((window as { prompted?: number }).prompted ?? 0) + 1),
      userChoice: Promise.resolve({ outcome: answer }),
    });
    window.dispatchEvent(event);
  }, outcome);
}

const card = (page: Page) => page.getByRole("heading", { name: "Install the app" });
const menuButton = (page: Page) => page.getByRole("button", { name: /account menu/ }).first();

/** Opens the account menu (a disclosure: its panel is drawn after its button) and returns the panel. */
async function openMenu(page: Page): Promise<Locator> {
  await menuButton(page).click();
  await expect(menuButton(page)).toHaveAttribute("aria-expanded", "true");
  const panel = menuButton(page).locator("xpath=following-sibling::div[1]");
  await expect(panel.getByRole("link", { name: /Your account/ })).toBeVisible();
  return panel;
}

const menuItem = (panel: Locator) => panel.getByRole("button", { name: "Install the app" });

async function phone(browser: Browser, standalone: boolean): Promise<Page> {
  // The rule reads the browser, not the screen: a wide window keeps the account menu in the header.
  const context = await browser.newContext({ storageState: OWNER.state, userAgent: IPHONE_SAFARI, viewport: { width: 1280, height: 900 } });
  // Added to the Home Screen, Safari runs the admin on its own and says so here.
  if (standalone) await context.addInitScript(() => Object.defineProperty(navigator, "standalone", { get: () => true }));
  const page = await context.newPage();
  await page.goto("/admin/account");
  await expect(page.getByRole("heading", { name: "Notifications on this device" })).toBeVisible();
  return page;
}

test("a browser that offers the install shows it in the menu and on Your account, and hides both once it is installed", async ({ page }) => {
  await page.goto("/admin/account");
  await expect(page.getByRole("heading", { name: "Notifications on this device" })).toBeVisible();
  // No offer (installed already, or a browser that cannot install): nothing is shown.
  await expect(card(page)).toHaveCount(0);
  await expect(menuItem(await openMenu(page))).toHaveCount(0);
  await page.keyboard.press("Escape");

  await expect(async () => {
    await offer(page, "accepted");
    await expect(card(page)).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  const panel = await openMenu(page);
  await menuItem(panel).click();
  await expect.poll(() => page.evaluate(() => (window as { prompted?: number }).prompted)).toBe(1);
  // Accepted: installed on this device, so neither is offered any more.
  await expect(menuItem(panel)).toHaveCount(0);
  await expect(card(page)).toHaveCount(0);
});

test("an offer turned down stays away until the browser offers again, and the browser's own install hides it", async ({ page }) => {
  await page.goto("/admin/account");
  await expect(async () => {
    await offer(page, "dismissed");
    await expect(card(page)).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await page.getByRole("button", { name: "Install the app" }).click();
  // Chrome's offer is used once: turned down, it is gone until the browser makes another.
  await expect(card(page)).toHaveCount(0);
  await offer(page, "dismissed");
  await expect(card(page)).toBeVisible();
  // Installed from the browser's own menu: the page hears `appinstalled`.
  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await expect(card(page)).toHaveCount(0);
  await expect(menuItem(await openMenu(page))).toHaveCount(0);
});

test("Safari on an iPhone is told how, and the admin added to the Home Screen offers nothing", async ({ browser }) => {
  const page = await phone(browser, false);
  await expect(card(page)).toBeVisible();
  await expect(page.getByText("open this page in Safari, tap Share, then Add to Home Screen")).toBeVisible();
  const panel = await openMenu(page);
  await menuItem(panel).click();
  await expect(menuItem(panel)).toHaveAttribute("aria-expanded", "true");
  await expect(panel.getByText("open this page in Safari, tap Share, then Add to Home Screen")).toBeVisible();
  // The card and the open account menu, which `a11y.spec.ts` never sees (headless Chromium offers no install), held to serious and critical
  // findings. Only they are scanned: the rest of the page is `a11y.spec.ts`'s, and what it shows depends on the specs before this one (a
  // waiting support conversation's count on the rail, ci-red on bd7632a).
  for (const part of [page.getByRole("region", { name: "Install the app" }), panel]) await part.evaluate((element) => element.setAttribute("data-scanned", ""));
  expect(describeFindings(await violationsOn(page, { include: ["[data-scanned]"] }))).toEqual([]);
  await page.context().close();

  const installed = await phone(browser, true);
  await expect(card(installed)).toHaveCount(0);
  await expect(menuItem(await openMenu(installed))).toHaveCount(0);
  await installed.context().close();
});
