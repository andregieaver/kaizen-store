import { expect, test, type Page } from "@playwright/test";

import { testDb } from "../db";

import { ADMIN, E2E_STORE, OWNER } from "./accounts";

/**
 * Basic and Advanced (D454): a store's admin starts in Basic, lists each section's everyday pages, says in one line how many more there
 * are and shows them with that one press (D938); the switch back is in the account menu, the choice is kept with the account, and holds
 * at the owner's level and on the platform too (D884). Each test sets the person's view first and puts Basic back after, so the other
 * specs find the default.
 */
test.use({ storageState: OWNER.state });
test.describe.configure({ mode: "serial" });

/**
 * The switch (D938): a row of the account menu, on every page of every level. Opened as a person does; a press before the page has
 * hydrated opens nothing, so press until the menu says it is open. It stays open while the view is chosen.
 */
async function viewSwitch(page: Page) {
  const opener = page.getByRole("button", { name: /account menu/ }).first();
  await expect(async () => {
    if ((await opener.getAttribute("aria-expanded")) !== "true") await opener.click();
    await expect(opener).toHaveAttribute("aria-expanded", "true", { timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  return page.locator("header").getByRole("group", { name: "How much the admin shows" });
}

async function setView(view: "basic" | "advanced") {
  const sql = testDb();
  try {
    await sql`update commerce.accounts set admin_view = ${view} where lower(email) = ${OWNER.email}`;
  } finally {
    await sql.end();
  }
}

/**
 * The view kept on the account. A press switches the page at once and saves in the background, so a test waits for this before it opens
 * another page (drawn from the account) or ends (a save landing after `afterEach` would leave the view changed for the other specs).
 */
async function storedView(email: string = OWNER.email): Promise<string> {
  const sql = testDb();
  try {
    const [row] = await sql`select admin_view from commerce.accounts where lower(email) = ${email}`;
    return String(row.admin_view);
  } finally {
    await sql.end();
  }
}

test.afterEach(async () => setView("basic"));

// No page of cards follows the view since round 3 (D597, D603): Settings and the Website list every page by name. The sidebars still do.
test("Basic lists the everyday pages, says where the rest are, and switches to Advanced for good", async ({ page }) => {
  await setView("basic");
  await page.goto(`/admin/${E2E_STORE}/pages`);
  const sidebar = page.getByRole("navigation", { name: "More" });
  await expect(sidebar.getByRole("link", { name: "Menus" })).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Redirects" })).toHaveCount(0);

  // One line, and nothing in the top bar (D938): the count is the press that shows the rest.
  await expect(page.locator("header").getByRole("group", { name: "How much the admin shows" })).toHaveCount(0);
  const more = sidebar.getByRole("button", { name: /^\d+ more in Advanced view$/ });
  await expect(more).toBeVisible();
  await expect(sidebar.getByText("Can't find what you're looking for?")).toHaveCount(0);
  await more.click();

  // At once, without a reload: every link, no line, and the account menu's switch says Advanced.
  await expect(sidebar.getByRole("link", { name: "Redirects" })).toBeVisible();
  await expect(more).toHaveCount(0);
  await expect((await viewSwitch(page)).getByRole("button", { name: "Advanced" })).toHaveAttribute("aria-pressed", "true");

  // Kept with the account, so it is there on the next visit.
  await expect.poll(storedView).toBe("advanced");
  await page.reload();
  await expect(sidebar.getByRole("link", { name: "Redirects" })).toBeVisible();
});

test("the account menu's switch goes back to Basic", async ({ page }) => {
  await setView("advanced");
  await page.goto(`/admin/${E2E_STORE}/pages`);
  const sidebar = page.getByRole("navigation", { name: "More" });
  await expect(sidebar.getByRole("link", { name: "Redirects" })).toBeVisible();
  await (await viewSwitch(page)).getByRole("button", { name: "Basic" }).click();
  await expect(sidebar.getByRole("link", { name: "Redirects" })).toHaveCount(0);
  await expect.poll(storedView).toBe("basic");
});

test("an advanced page opened from a link stays in its sidebar in Basic", async ({ page }) => {
  await setView("basic");
  await page.goto(`/admin/${E2E_STORE}/settings/checkout`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const sidebar = page.getByRole("navigation", { name: "More" });
  await expect(sidebar.getByRole("link", { name: "Checkout rules" })).toHaveAttribute("aria-current", "page");
  await expect(sidebar.getByRole("link", { name: "Prices and quantity" })).toHaveCount(0);
  await expect(sidebar.getByRole("button", { name: /more in Advanced view$/ })).toBeVisible();
});

test("Home says nothing about views: the sidebars say it, and the account menu switches (D938)", async ({ page }) => {
  await setView("basic");
  await page.goto(`/admin/${E2E_STORE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("#admin-main").getByText(/Basic view|Advanced view/)).toHaveCount(0);
  await expect((await viewSwitch(page)).getByRole("button", { name: "Basic" })).toHaveAttribute("aria-pressed", "true");
});

// D884: the owner's level and the platform have the same two views, and one choice is the person's at every level.
test("the choice made in a store holds at the owner's level, whose Account is in groups", async ({ page }) => {
  await setView("basic");
  await page.goto(`/admin/${E2E_STORE}/pages`);
  await (await viewSwitch(page)).getByRole("button", { name: "Advanced" }).click();
  await expect.poll(storedView).toBe("advanced");

  await page.goto("/admin/account/billing");
  const sidebar = page.getByRole("navigation", { name: "More" });
  await expect(sidebar.getByRole("heading", { name: "Billing and usage" })).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Appearance" })).toBeVisible();
  await expect((await viewSwitch(page)).getByRole("button", { name: "Advanced" })).toHaveAttribute("aria-pressed", "true");

  // Your account's own switch is the layout's: the sidebar beside it follows at once.
  await page.goto("/admin/account");
  await page.locator("#admin-main").getByRole("group", { name: "How much the admin shows" }).getByRole("button", { name: "Basic" }).click();
  await expect(sidebar.getByRole("link", { name: "Appearance" })).toHaveCount(0);
  await expect(sidebar.getByRole("link", { name: "Billing" })).toBeVisible();
  await expect(sidebar.getByRole("button", { name: /more in Advanced view$/ })).toBeVisible();
  await expect.poll(storedView).toBe("basic");
});

test.describe("Kaizena Flow's admin", () => {
  test.use({ storageState: ADMIN.state });

  async function setAdminView(view: "basic" | "advanced") {
    const sql = testDb();
    try {
      await sql`update commerce.accounts set admin_view = ${view} where lower(email) = ${ADMIN.email}`;
    } finally {
      await sql.end();
    }
  }

  test.afterEach(async () => setAdminView("basic"));

  test("the platform's Settings are in six groups, Basic lists their everyday pages and the switch shows the rest", async ({ page }) => {
    await setAdminView("basic");
    await page.goto("/admin/platform/team");
    const sidebar = page.getByRole("navigation", { name: "More" });
    for (const heading of ["Site", "Money and tax", "AI", "Apps and connections", "Privacy and law", "Running the platform"]) {
      await expect(sidebar.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    }
    await expect(sidebar.getByRole("link", { name: "VAT rates" })).toBeVisible();
    await expect(sidebar.getByRole("link", { name: "Duty rates" })).toHaveCount(0);
    await expect(sidebar.getByRole("link", { name: "Team" })).toHaveAttribute("aria-current", "page");

    const more = sidebar.getByRole("button", { name: "19 more in Advanced view" });
    await more.click();
    await expect(sidebar.getByRole("link", { name: "Duty rates" })).toBeVisible();
    await expect(more).toHaveCount(0);
    await expect.poll(() => storedView(ADMIN.email)).toBe("advanced");
  });

  test("the platform's Settings hub shows every setting in its six groups, in either view", async ({ page }) => {
    await setAdminView("basic");
    await page.goto("/admin/platform/settings");
    const main = page.locator("#admin-main");
    for (const heading of ["Site", "Money and tax", "AI", "Apps and connections", "Privacy and law", "Running the platform"]) {
      await expect(main.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    }
    await expect(main.getByRole("region", { name: "Money and tax" }).getByRole("link", { name: /Duty rates/ })).toBeVisible();
    // No sidebar beside the cards (D940): they are the map. The switch is in the account menu, as in a store, and the cards stay.
    await expect(page.getByRole("navigation", { name: "More" })).toHaveCount(0);
    await (await viewSwitch(page)).getByRole("button", { name: "Advanced" }).click();
    await expect(main.getByRole("region", { name: "Money and tax" }).getByRole("link", { name: /Duty rates/ })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "More" })).toHaveCount(0);
    // A page inside Settings has its sidebar, which follows the view: once it is kept, as the page is drawn from the account (CI run
    // 2354 opened it while the save was on its way and found Basic).
    await expect.poll(() => storedView(ADMIN.email)).toBe("advanced");
    await page.goto("/admin/platform/team");
    await expect(page.getByRole("navigation", { name: "More" }).getByRole("link", { name: "Duty rates" })).toBeVisible();
  });
});
