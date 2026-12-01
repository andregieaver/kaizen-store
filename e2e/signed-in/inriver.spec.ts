import { expect, test } from "@playwright/test";

import { E2E_STORE, OWNER, READER } from "./accounts";

/**
 * inRiver (D925) as an owner meets it before connecting: under Products on the Integrations list, one guide, one field, one
 * button, and a paste that is not a key answered in plain words with nothing kept. A Read-only member sees the page and cannot connect.
 * Nothing here reaches inRiver: a real connection is tested against the inRiver in memory (`inriver.int.test.ts`).
 */

test.describe("as the owner", () => {
  test.use({ storageState: OWNER.state });

  test("finds inRiver on the Integrations list and connects with one paste", async ({ page }) => {
    await page.goto(`/admin/${E2E_STORE}/integrations`);
    const inriver = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "inRiver" }) });
    await expect(inriver).toContainText("Your products from inRiver");
    await inriver.getByRole("link", { name: /Set up/ }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/${E2E_STORE}/integrations/inriver$`));

    await expect(page.getByRole("heading", { name: "Connect inRiver" })).toBeVisible();
    await expect(page.getByText("In inRiver, open Control Center and then Users.")).toBeVisible();
    await page.getByLabel("API key").fill("hello");
    await page.getByRole("button", { name: "Connect" }).click();
    await expect(page.getByText("That doesn't look like an inRiver API key.")).toBeVisible();
    // Nothing was kept: the page still offers to connect.
    await page.reload();
    await expect(page.getByRole("heading", { name: "Connect inRiver" })).toBeVisible();
  });

  test("refuses an address that is not inRiver's before reaching anything", async ({ page }) => {
    await page.goto(`/admin/${E2E_STORE}/integrations/inriver`);
    await page.getByLabel("API key").fill("abcdefgh12345678abcdefgh");
    await page.getByText("Customise").click();
    await page.getByLabel("inRiver API address").fill("evil.example.com");
    await page.getByRole("button", { name: "Connect" }).click();
    await expect(page.getByText("That is not an inRiver API address.")).toBeVisible();
  });
});

test.describe("as a Read-only member", () => {
  test.use({ storageState: READER.state });

  test("sees the page but cannot connect", async ({ page }) => {
    await page.goto(`/admin/${E2E_STORE}/integrations/inriver`);
    await expect(page.getByText("Only the store's owner can connect inRiver")).toBeVisible();
    await expect(page.getByLabel("API key")).toHaveCount(0);
  });
});
