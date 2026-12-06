import { expect, test } from "@playwright/test";

import { testDb, testStore } from "../db";
import { OWNER } from "./accounts";

/**
 * A new store's way to opening as its owner meets it (D937), in a store of the owner's own that is not open yet: Home is the way there (the
 * wizard's steps and one press into it) and no longer sends the owner into the wizard, so *Leave setup* leads somewhere; the wizard's last
 * step opens the store and then says so, with the address and the two places to go; Home then says the store is open.
 */

test.use({ storageState: OWNER.state });
test.describe.configure({ mode: "serial" });

let store = { slug: "", id: "" };

test.beforeAll(async () => {
  store = await testStore("apning");
  const sql = testDb();
  try {
    await sql`
      insert into commerce.store_members (store_id, account_id, role, kind)
      select ${store.id}, a.id, 'owner', 'staff' from commerce.accounts a where lower(a.email) = ${OWNER.email}
      on conflict (store_id, account_id) do update set role = 'owner'`;
  } finally {
    await sql.end();
  }
});

test("Home of a store not open yet shows the way to opening, and Leave setup comes back to it", async ({ page }) => {
  await page.goto(`/admin/${store.slug}`);
  await expect(page).toHaveURL(new RegExp(`/admin/${store.slug}$`));
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Let's open Testbutikk.");
  // The wizard's own steps by their names, with the first one to do marked.
  const path = page.locator('[data-guide="todo"]');
  await expect(path.getByRole("listitem")).toHaveText([/What you sell/, /Your business/, /Where you sell/, /Payments/, /Products/, /Open your store/]);
  await expect(path.locator('[aria-current="step"]')).toContainText("What you sell");

  await path.getByRole("link", { name: /Start setup/ }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/${store.slug}/setup/features$`), { timeout: 30_000 });
  await page.getByRole("link", { name: "Leave setup" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/${store.slug}$`), { timeout: 30_000 });
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Let's open Testbutikk.");
});

test("the last step opens the store and says so, with its address and the way to Home, which then says it is open", async ({ page }) => {
  // What a store needs to open: its business details, through the wizard's own step (the country came with the store).
  await page.goto(`/admin/${store.slug}/setup/details`);
  await page.getByLabel("Legal name of the business").fill("Testbutikk AS");
  await page.getByLabel("Contact email for shoppers").fill("hei@example.com");
  await page.getByLabel("Registered business address").fill("Gata 1\n0150 Oslo");
  await page.getByLabel("Country the business is registered in").selectOption({ label: "Norway" });
  await page.locator("main").getByRole("button", { name: "Save and continue" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/${store.slug}/setup/countries$`), { timeout: 30_000 });
  // Home picks up where the owner left off: the step done is ticked, and the press now continues.
  await page.getByRole("link", { name: "Leave setup" }).click();
  const path = page.locator('[data-guide="todo"]');
  await expect(path.getByRole("link", { name: /Continue setup/ })).toBeVisible({ timeout: 30_000 });
  await expect(path.getByRole("listitem").filter({ hasText: "Your business" })).toContainText("Done");

  await page.goto(`/admin/${store.slug}/setup/launch`);
  await expect(page.getByRole("heading", { name: "Open your store" })).toBeVisible();
  await page.getByRole("button", { name: "Open my store" }).click();

  await expect(page.getByRole("heading", { name: "Your store is open" })).toBeVisible({ timeout: 30_000 });
  const opened = page.getByRole("status").filter({ hasText: "Its address" });
  await expect(opened.getByRole("link", { name: "View your store" })).toHaveAttribute("href", new RegExp(`/s/${store.slug}`));
  // What is done has had its use: only what is left is listed.
  await expect(page.getByText("Still to do, when you like")).toBeVisible();
  await expect(page.locator("main").getByText("Business details")).toHaveCount(0);

  await opened.getByRole("link", { name: "Go to Home" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/${store.slug}$`), { timeout: 30_000 });
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Testbutikk is open");
});
