import { expect, test, type Browser } from "@playwright/test";

import { E2E_STORE, OWNER, READER } from "./accounts";

/**
 * The TV board (D1014) as Homer meets it: a TV that opens `/tv` shows a six-character code; on Analytics › Live › Show on a TV the owner
 * types it in small letters, picks a look and presses Connect, and within seconds the TV shows the store's board in that look. Changing the
 * look reaches the TV at its next reading; Disconnect sends it back to a new code. A code nobody shows is refused under its field, and a
 * Read-only member sees the store's TVs and opens the board in their own browser, but connects nothing. The page is in the Analytics menu,
 * and a link (D1020) shows the board on a screen signed in to nothing, with no code, until it is turned off.
 */

test.use({ storageState: OWNER.state });
test.describe.configure({ mode: "serial" });

const run = Date.now().toString(36);

/** A TV: a browser of its own, signed in to nothing. */
async function openTv(browser: Browser) {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] }, viewport: { width: 1280, height: 720 } });
  const screen = await context.newPage();
  await screen.goto("/tv");
  const code = screen.locator(".tv-code");
  await expect(code).toHaveText(/^[A-Z2-9]{3} [A-Z2-9]{3}$/, { timeout: 15_000 });
  return { context, screen, code: ((await code.textContent()) ?? "").trim() };
}

test("a TV shows a code, the owner connects it in a look, and the TV shows the store's board", async ({ browser, page }) => {
  const tv = await openTv(browser);
  await page.goto(`/admin/${E2E_STORE}/analytics/live`);
  await page.getByRole("link", { name: "Show on a TV" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/${E2E_STORE}/analytics/tv`));
  await expect(page.getByRole("heading", { name: "TV board" })).toBeVisible();

  const connect = page.getByRole("region", { name: "Connect a TV" });
  await connect.getByLabel("Code on the TV").fill(tv.code.toLowerCase());
  await connect.getByRole("radio", { name: /Stadium/ }).check();
  await connect.getByText("Customise", { exact: true }).click();
  await connect.getByLabel("Name", { exact: true }).fill(`Shop floor ${run}`);
  await connect.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: `Shop floor ${run} is connected` })).toBeVisible();
  const row = page.getByRole("listitem").filter({ hasText: `Shop floor ${run}` });
  await expect(row).toContainText("Stadium");

  // The TV asks again every few seconds: the board takes over, in the look picked, and names no one.
  const stage = tv.screen.locator("[data-tv-stage]");
  await expect(stage).toHaveClass(/tv-stadium/, { timeout: 20_000 });
  await expect(tv.screen.locator(".tv-name")).not.toBeEmpty();
  await expect(tv.screen.locator(".tv-title").filter({ hasText: "Campaigns today" })).toBeVisible();
  await expect(tv.screen.locator(".tv-code")).toHaveCount(0);

  // Lisa changes the look; the TV follows at its next reading.
  await row.getByRole("link", { name: "Change" }).click();
  const change = page.locator("#tv-form");
  await change.getByRole("radio", { name: /Daylight/ }).check();
  await change.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  await expect(stage).toHaveClass(/tv-daylight/, { timeout: 20_000 });

  // Disconnect: the TV leaves the list (its row, and the form with it), is forgotten and shows a new code.
  await page.getByRole("listitem").filter({ hasText: `Shop floor ${run}` }).getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: `Shop floor ${run}` })).toHaveCount(0);
  await expect(tv.screen.locator(".tv-code")).toHaveText(/^[A-Z2-9]{3} [A-Z2-9]{3}$/, { timeout: 20_000 });
  await tv.context.close();
});

test("the TV board is in the Analytics menu, and a link shows the board on any screen until it is turned off", async ({ browser, page }) => {
  await page.goto(`/admin/${E2E_STORE}/analytics/tv`);
  await expect(page.getByRole("navigation", { name: "More" }).getByRole("link", { name: "TV board" })).toHaveAttribute("aria-current", "page");

  const card = page.getByRole("region", { name: "Show it on any screen" });
  await card.getByText("Customise", { exact: true }).click();
  await card.getByRole("radio", { name: /Mission control/ }).check();
  await card.getByLabel("Name", { exact: true }).fill(`Lobby ${run}`);
  await card.getByRole("button", { name: "Make a link" }).click();
  await expect(page.getByRole("status").filter({ hasText: `Lobby ${run} is ready` })).toBeVisible();
  const row = card.getByRole("listitem").filter({ hasText: `Lobby ${run}` });
  const address = await row.getByRole("textbox", { name: `Address of Lobby ${run}` }).inputValue();
  expect(address).toMatch(/\/tv#tvl_[A-Za-z0-9_-]{43}$/);
  const { pathname, hash } = new URL(address);

  // A screen signed in to nothing opens the link: the board in its look, with no code, the token in no request's address.
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] }, viewport: { width: 1280, height: 720 } });
  const screen = await context.newPage();
  const asked: string[] = [];
  screen.on("request", (request) => asked.push(request.url()));
  await screen.goto(`${pathname}${hash}`);
  await expect(screen.locator("[data-tv-stage]")).toHaveClass(/tv-mission/, { timeout: 20_000 });
  await expect(screen.locator(".tv-title").filter({ hasText: "Campaigns today" })).toBeVisible();
  await expect(screen.locator(".tv-code")).toHaveCount(0);
  expect(asked.filter((url) => url.includes(hash.slice(1)))).toEqual([]);
  await page.reload();
  await expect(row).toContainText("Mission control · seen");

  // Turned off: the link leaves the list, and the screen says it has ended instead of asking for a code.
  await row.getByRole("button", { name: "Turn off" }).click();
  await expect(row).toHaveCount(0);
  await expect(screen.getByText("This link to the board has been turned off")).toBeVisible({ timeout: 20_000 });
  await expect(screen.locator(".tv-code")).toHaveCount(0);
  await context.close();
});

test("a code no TV shows is refused under its field, and nothing is connected", async ({ page }) => {
  await page.goto(`/admin/${E2E_STORE}/analytics/tv`);
  const field = page.getByLabel("Code on the TV");
  await field.fill("ZZZ 222");
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(page.getByText("No TV is waiting with that code").first()).toBeVisible();
  await expect(field).toHaveAttribute("aria-invalid", "true");
});

test.describe("a Read-only member", () => {
  test.use({ storageState: READER.state });

  test("sees the TVs and opens the board here, but connects nothing", async ({ page, context }) => {
    await page.goto(`/admin/${E2E_STORE}/analytics/tv`);
    await expect(page.getByRole("heading", { name: "TV board" })).toBeVisible();
    await expect(page.getByLabel("Code on the TV")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Connect", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Make a link" })).toHaveCount(0);
    const [board] = await Promise.all([context.waitForEvent("page"), page.getByRole("link", { name: "Open the board here" }).click()]);
    await expect(board.locator("[data-tv-stage]")).toHaveClass(/tv-ink/, { timeout: 20_000 });
    await expect(board.locator(".tv-title").filter({ hasText: "Campaigns today" })).toBeVisible();
  });
});
