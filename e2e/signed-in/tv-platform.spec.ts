import { expect, test } from "@playwright/test";

import { ADMIN, OWNER } from "./accounts";

/**
 * Kaizena Flow's own TV board (D1017) as its team meets it: a TV that opens `/tv` shows a code; on Platform › Plans › Plan analytics › Show
 * on a TV a platform admin types it, picks a look and presses Connect, and the TV shows Kaizena Flow's day (the plans, the way from a visit to
 * a paying store, the sign-ups by channel), never a store's board. Disconnect sends it back to a new code. A link (D1020) shows the same
 * board on a screen signed in to nothing until it is turned off. A store's owner, who is not on the team, cannot open Kaizena Flow's board
 * in their browser.
 */

test.describe.configure({ mode: "serial" });

const run = Date.now().toString(36);

test.describe("a platform admin", () => {
  test.use({ storageState: ADMIN.state });

  test("connects a TV from Plan analytics, and the TV shows Kaizena Flow's board", async ({ browser, page }) => {
    const tvContext = await browser.newContext({ storageState: { cookies: [], origins: [] }, viewport: { width: 1280, height: 720 } });
    const tv = await tvContext.newPage();
    await tv.goto("/tv");
    await expect(tv.locator(".tv-code")).toHaveText(/^[A-Z2-9]{3} [A-Z2-9]{3}$/, { timeout: 15_000 });
    const code = ((await tv.locator(".tv-code").textContent()) ?? "").trim();

    await page.goto("/admin/platform/plans/analytics");
    await page.getByRole("link", { name: "Show on a TV" }).click();
    await expect(page).toHaveURL(/\/admin\/platform\/plans\/tv/);
    await expect(page.getByRole("heading", { name: "TV board" })).toBeVisible();

    const connect = page.getByRole("region", { name: "Connect a TV" });
    await connect.getByLabel("Code on the TV").fill(code);
    await connect.getByRole("radio", { name: /Mission control/ }).check();
    await connect.getByText("Customise", { exact: true }).click();
    await connect.getByLabel("Name", { exact: true }).fill(`Office ${run}`);
    await connect.getByRole("button", { name: "Connect", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: `Office ${run} is connected` })).toBeVisible();

    // The TV's next reading: Kaizena Flow's board in the look picked, with its own panels and no store's.
    const stage = tv.locator("[data-tv-stage]");
    await expect(stage).toHaveClass(/tv-mission/, { timeout: 20_000 });
    await expect(stage).toHaveClass(/tv-platform/);
    await expect(tv.locator(".tv-name")).toHaveText("Kaizena Flow");
    await expect(tv.locator(".tv-title").filter({ hasText: "Sign-ups by channel today" })).toBeVisible();
    await expect(tv.locator(".tv-title").filter({ hasText: "Campaigns today" })).toHaveCount(0);

    await page.getByRole("listitem").filter({ hasText: `Office ${run}` }).getByRole("button", { name: "Disconnect" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: `Office ${run}` })).toHaveCount(0);
    await expect(tv.locator(".tv-code")).toHaveText(/^[A-Z2-9]{3} [A-Z2-9]{3}$/, { timeout: 20_000 });
    await tvContext.close();
  });

  test("makes a link that shows Kaizena Flow's board on a screen signed in to nothing, until it is turned off", async ({ browser, page }) => {
    await page.goto("/admin/platform/plans/tv");
    const card = page.getByRole("region", { name: "Show it on any screen" });
    await card.getByText("Customise", { exact: true }).click();
    await card.getByLabel("Name", { exact: true }).fill(`Lobby ${run}`);
    await card.getByRole("button", { name: "Make a link" }).click();
    const row = card.getByRole("listitem").filter({ hasText: `Lobby ${run}` });
    await expect(row).toContainText("Ink · not seen yet");
    const address = await row.getByRole("textbox", { name: `Address of Lobby ${run}` }).inputValue();
    const { pathname, hash } = new URL(address);

    const context = await browser.newContext({ storageState: { cookies: [], origins: [] }, viewport: { width: 1280, height: 720 } });
    const screen = await context.newPage();
    await screen.goto(`${pathname}${hash}`);
    await expect(screen.locator("[data-tv-stage]")).toHaveClass(/tv-platform/, { timeout: 20_000 });
    await expect(screen.locator(".tv-code")).toHaveCount(0);

    await row.getByRole("button", { name: "Turn off" }).click();
    await expect(row).toHaveCount(0);
    await expect(screen.getByText("This link to the board has been turned off")).toBeVisible({ timeout: 20_000 });
    await context.close();
  });

  test("opens the board in their own browser, without a code", async ({ page }) => {
    await page.goto("/tv?platform=1");
    await expect(page.locator("[data-tv-stage]")).toHaveClass(/tv-platform/, { timeout: 20_000 });
  });
});

test.describe("a store's owner", () => {
  test.use({ storageState: OWNER.state });

  test("cannot open Kaizena Flow's board: the screen asks them to sign in", async ({ page }) => {
    await page.goto("/tv?platform=1");
    await expect(page.getByText("Sign in to Kaizena Flow in this browser")).toBeVisible({ timeout: 20_000 });
    await expect(page.locator(".tv-platform")).toHaveCount(0);
  });
});
