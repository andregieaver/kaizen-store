import { expect, test } from "@playwright/test";

import { E2E_STORE, OWNER, READER } from "./accounts";

/**
 * Receipts in Expenses (D957) as an owner sees them: the section in Expenses' navigation, where to forward receipts, the vendors to connect
 * (a key Vercel would never take is refused before anything is sent), and a receipt that is not the store's is a 404. A Read-only member of
 * the store finds no Receipts.
 */
const base = `/admin/account/expenses/s/${E2E_STORE}`;

test.describe("an owner", () => {
  test.use({ storageState: OWNER.state });

  test("finds where to forward receipts and the vendors to connect, and a key that cannot be one is refused", async ({ page }) => {
    await page.goto(base);
    await page.getByRole("link", { name: "Receipts", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${base}/receipts$`));
    await expect(page.getByRole("heading", { name: "Receipts", level: 1 })).toBeVisible();
    await expect(page.getByText("Forward receipts here")).toBeVisible();
    await expect(page.getByText(/^books-[a-z0-9]+@|Receiving email is not set up/).first()).toBeVisible();

    await expect(page.getByText("Fetched for you")).toBeVisible();
    const vercel = page.getByRole("listitem").filter({ hasText: "Paid invoices with their PDF" });
    await expect(vercel).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: "Claude API" })).toBeVisible();

    await vercel.locator("summary", { hasText: "Connect" }).click();
    await vercel.getByLabel("Key").fill("too-short");
    await vercel.getByRole("button", { name: "Connect", exact: true }).click();
    await expect(page.getByText("Vercel refused the key. Paste a new one.")).toBeVisible({ timeout: 30_000 });
  });

  test("gets no receipt that is not there", async ({ page }) => {
    const answer = await page.request.get(`${base}/receipts/00000000-0000-4000-8000-000000000000`);
    expect(answer.status()).toBe(404);
  });
});

test.describe("a Read-only member", () => {
  test.use({ storageState: READER.state });

  test("finds no Receipts for the store", async ({ page }) => {
    // A streamed page answers 200 with the not-found page, so its content is what is checked.
    await page.goto(`${base}/receipts`);
    await expect(page.getByRole("heading", { name: "Receipts", level: 1 })).toHaveCount(0);
    await expect(page.getByText("Forward receipts here")).toHaveCount(0);
  });
});
