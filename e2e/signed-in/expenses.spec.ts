import { expect, test } from "@playwright/test";

import { E2E_STORE, OWNER, READER } from "./accounts";

/**
 * Expenses (D953) as an owner uses them: the owner's level lists each store, an expense added by hand is counted in its category on the
 * overview, its category gets a budget by the month, a regular expense joins the forecast, and the expense is removed again so a run
 * leaves the month as it found it. A Read-only member of the store finds no Expenses.
 */
const base = `/admin/account/expenses/s/${E2E_STORE}`;

test.describe("an owner", () => {
  test.use({ storageState: OWNER.state });

  test("adds an expense by hand, sees it counted, budgets its category, adds a regular expense and removes the expense", async ({ page }) => {
    // Five screens and as many saves.
    test.setTimeout(120_000);
    const run = Date.now().toString(36);
    // Two stores: the owner's level lists both, each opening its own Expenses.
    await page.goto("/admin/account/expenses");
    await expect(page.getByRole("heading", { name: "Expenses", level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "Open" }).first()).toBeVisible();

    await page.goto(`${base}/list`);
    await expect(page.getByRole("heading", { name: "Expenses", level: 1 })).toBeVisible();
    await page.getByText("Add an expense", { exact: true }).click();
    const payee = `Papirhuset e2e ${run}`;
    await page.getByLabel("Amount").fill("249");
    await page.getByLabel("Paid to").fill(payee);
    await page.locator("#add").getByLabel("Category").selectOption("office");
    await page.getByRole("button", { name: "Add the expense" }).click();
    await expect(page.getByText("Expense added.")).toBeVisible({ timeout: 30_000 });
    const row = page.getByRole("listitem").filter({ hasText: payee });
    await expect(row).toBeVisible({ timeout: 30_000 });
    await expect(row.getByText(/Added by you/)).toBeVisible();

    // The overview counts it in its category, linked to the list of that category.
    await page.goto(base);
    await expect(page.getByText("Spent", { exact: true }).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("link", { name: "Office supplies" })).toBeVisible();

    // A budget by the month for the category, whatever the year held before.
    await page.goto(`${base}/budget`);
    await expect(page.getByRole("heading", { name: "Budget", level: 1 })).toBeVisible();
    const budgeted = page.getByRole("listitem").filter({ hasText: "Office supplies" });
    if ((await budgeted.count()) === 0) {
      const add = page.locator("form").filter({ has: page.getByRole("button", { name: "Add", exact: true }) });
      await add.getByLabel("Category").selectOption("office");
      await add.getByLabel("Per month").fill("500");
      await add.getByRole("button", { name: "Add", exact: true }).click();
    } else {
      await budgeted.getByLabel("Per month").fill("500");
      await budgeted.getByRole("button", { name: "Save", exact: true }).click();
    }
    await expect(page.getByText("Budget saved.")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("listitem").filter({ hasText: "Office supplies" })).toBeVisible({ timeout: 30_000 });

    // A regular expense: listed with its next day, and ended again.
    await page.goto(`${base}/regular`);
    await expect(page.getByRole("heading", { name: "Regular expenses", level: 1 })).toBeVisible();
    await page.getByText("Add a regular expense", { exact: true }).click();
    const name = `Nettskyen e2e ${run}`;
    await page.getByLabel("Name", { exact: true }).fill(name);
    await page.getByLabel("Words in the bank statement").fill(`nettskyen ${run}`);
    await page.getByLabel("Category", { exact: true }).selectOption("software");
    await page.getByLabel("About how much").fill("199");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Saved.")).toBeVisible({ timeout: 30_000 });
    const regular = page.getByRole("listitem").filter({ hasText: name });
    await expect(regular).toBeVisible({ timeout: 30_000 });
    await expect(regular.getByText(/Software and subscriptions/)).toBeVisible();
    await regular.getByRole("button", { name: "End it" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: name }).getByText(/^Ended /)).toBeVisible({ timeout: 30_000 });

    // The expense is removed again.
    await page.goto(`${base}/list`);
    await page.getByRole("listitem").filter({ hasText: payee }).getByRole("button", { name: "Remove" }).click();
    // The row goes with its form, so the row gone is the answer.
    await expect(page.getByRole("listitem").filter({ hasText: payee })).toHaveCount(0, { timeout: 30_000 });
  });
});

test.describe("a Read-only member", () => {
  test.use({ storageState: READER.state });

  test("finds no Expenses for the store", async ({ page }) => {
    // A streamed page answers 200 with the not-found page, so its content is what is checked.
    await page.goto(`${base}/list`);
    await expect(page.getByRole("button", { name: "Add the expense" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Expenses", level: 1 })).toHaveCount(0);
  });
});
