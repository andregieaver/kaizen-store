import { expect, test, type Page } from "@playwright/test";

import { testDb } from "../db";

import { E2E_SECOND, E2E_STORE, E2E_STORE_NB, OWNER, OWNER_NB, READER } from "./accounts";

/**
 * The frame says less (D938). One store, one level: a person with one store and nowhere else to go has no control center and no level
 * switcher. The Norwegian owner owns one store and works nowhere else (`auth.setup.ts`), so they are that person, and the Read-only
 * member works in one store; the owner of `E2E_STORE` has a second store from the setup (`E2E_SECOND`), so they keep both. And the top
 * bar holds three things, at every level: the page finder, the AI manager with its microphone, and the account menu.
 */

/** The stores a person works in, as the level switcher would list them. */
async function storesOf(email: string): Promise<string[]> {
  const sql = testDb();
  try {
    const rows = await sql`
      select s.slug from commerce.store_members m
      join commerce.accounts a on a.id = m.account_id
      join commerce.stores s on s.id = m.store_id
      where lower(a.email) = ${email} and m.disabled_at is null and s.status <> 'closed' and not s.starter and not s.sandbox and not s.workspace
      order by s.slug`;
    return rows.map((row) => String(row.slug));
  } finally {
    await sql.end();
  }
}

const bar = (page: Page) => page.locator("[data-admin-topbar]");
const rail = (page: Page) => page.locator("[data-admin-rail]");

test.describe("the owner of one store", () => {
  test.use({ storageState: OWNER_NB.state });

  test("lands on the store's Home from the control center's address, under the store's name alone", async ({ page }) => {
    // The rule is about this person: a spec that gave them a second store would change what they are shown, so say that first.
    expect(await storesOf(OWNER_NB.email), "the Norwegian owner's stores").toEqual([E2E_STORE_NB]);
    await page.goto("/admin");
    await expect(page).toHaveURL(new RegExp(`/admin/${E2E_STORE_NB}$`));
    await expect(page.locator("html")).toHaveAttribute("lang", "nb");
    await expect(bar(page).getByText("E2E Butikk", { exact: true })).toBeVisible();
    await expect(bar(page).getByRole("button", { name: /Kaizena Flow/ })).toHaveCount(0);
    // The way to the storefront sits with the store's name.
    await expect(bar(page).getByRole("link", { name: "Se butikken" })).toBeVisible();
    // The rail's logo is the store's Home, not the way to all their stores.
    await expect(rail(page).getByRole("link", { name: "E2E Butikk", exact: true })).toHaveAttribute("href", `/admin/${E2E_STORE_NB}`);
  });

  test("the owner's own pages have no Home of their own, and their top bar leads back to the store", async ({ page }) => {
    await page.goto("/admin/account");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(rail(page).getByRole("link", { name: "Butikker", exact: true })).toBeVisible();
    await expect(rail(page).getByRole("link", { name: "Konto", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(rail(page).getByRole("link", { name: "Hjem", exact: true })).toHaveCount(0);
    await expect(bar(page).getByRole("button", { name: /Kaizena Flow/ })).toHaveCount(0);
    await bar(page).getByRole("link", { name: "E2E Butikk", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/${E2E_STORE_NB}$`));
  });
});

test.describe("a member of one store", () => {
  test.use({ storageState: READER.state });

  test("sees the store's name without a switcher: there is nowhere to switch to", async ({ page }) => {
    expect(await storesOf(READER.email), "the reader's stores").toEqual([E2E_STORE]);
    await page.goto(`/admin/${E2E_STORE}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(bar(page).getByText("E2E Shop", { exact: true })).toBeVisible();
    await expect(bar(page).getByRole("button", { name: /Kaizena Flow/ })).toHaveCount(0);
  });
});

test.describe("the owner of several stores", () => {
  test.use({ storageState: OWNER.state });

  test("keeps the control center and the switcher, in a top bar of three: the finder, the AI manager and the account", async ({ page }) => {
    expect(await storesOf(OWNER.email), "the owner's stores").toEqual(expect.arrayContaining([E2E_SECOND, E2E_STORE]));
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { level: 1, name: "Control center" })).toBeVisible();

    await page.goto(`/admin/${E2E_STORE}/orders`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(bar(page).getByRole("button", { name: /^Kaizena Flow/ })).toBeVisible();
    await expect(bar(page).getByRole("link", { name: "View store" })).toBeVisible();
    // The tools at the right: the finder, the AI manager with the microphone inside its outline, the account menu. Nothing else.
    const tools = bar(page).locator("> div").last();
    await expect(tools.getByRole("button")).toHaveCount(4);
    await expect(tools.getByRole("button", { name: "Search the admin" })).toBeVisible();
    const ai = tools.locator('[data-guide="ai"]');
    await expect(ai.getByRole("button", { name: "AI manager", exact: true })).toBeVisible();
    await expect(ai.getByRole("button", { name: "Talk to the AI manager" })).toBeVisible();
    await expect(tools.getByRole("button", { name: /account menu/ })).toBeVisible();
    await expect(tools.getByRole("link")).toHaveCount(0);
  });
});
