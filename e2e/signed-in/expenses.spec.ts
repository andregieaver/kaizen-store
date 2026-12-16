import { expect, type Locator, test } from "@playwright/test";

import { E2E_STORE, OWNER, READER } from "./accounts";

/**
 * Expenses (D953) as an owner uses them: the owner's level lists each store, an expense added by hand is changed and counted in its
 * category on the overview and is offered again under Same as before (D1009), its category gets a budget by the month (and Expenses says
 * what is left of it, D1011), a regular expense joins the forecast, is ended and deleted (D956),
 * and the expense is removed again so a run leaves the month as it found it. A Read-only member of the store finds no Expenses.
 */
const base = `/admin/account/expenses/s/${E2E_STORE}`;

/** A row of the list opens on its form (a disclosure, D956): opened unless it is open already. */
async function openRow(row: Locator) {
  if ((await row.locator("details").first().getAttribute("open")) === null)
    await row.locator("summary").first().click();
}

test.describe("an owner", () => {
  test.use({ storageState: OWNER.state });

  test("adds an expense by hand, sees it counted, budgets its category, adds a regular expense and removes the expense", async ({
    page,
  }) => {
    // Five screens and as many saves.
    test.setTimeout(120_000);
    const run = Date.now().toString(36);
    // Two stores: the owner's level lists both, each opening its own Expenses.
    await page.goto("/admin/account/expenses");
    await expect(
      page.getByRole("heading", { name: "Expenses", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Open" }).first(),
    ).toBeVisible();

    await page.goto(`${base}/list`);
    await expect(
      page.getByRole("heading", { name: "Expenses", level: 1 }),
    ).toBeVisible();
    await page.getByText("Add an expense", { exact: true }).click();
    const payee = `Papirhuset e2e ${run}`;
    const add = page.locator("#add");
    await add.getByLabel("Amount").fill("249");
    await add.getByLabel("Paid to").fill(payee);
    await add.getByLabel("Category").selectOption("office");
    await page.getByRole("button", { name: "Add the expense" }).click();
    await expect(page.getByText("Expense added.")).toBeVisible({
      timeout: 30_000,
    });
    const row = page.getByRole("listitem").filter({ hasText: payee });
    await expect(row).toBeVisible({ timeout: 30_000 });
    await expect(row.getByText(/Added by you/)).toBeVisible();
    // Same as before (D1009): the payee added by hand is a button that fills the form in again, the amount left to write.
    const again = add.getByRole("button", { name: new RegExp(payee) });
    await expect(again).toBeVisible({ timeout: 30_000 });
    // The store's currency is listed first, and was last time's.
    const storeCurrency =
      (await add
        .getByLabel("Currency")
        .locator("option")
        .first()
        .getAttribute("value")) ?? "";
    await add.getByLabel("Amount").fill("1");
    await add.getByLabel("Paid to").fill("");
    await add
      .getByLabel("Currency")
      .selectOption(storeCurrency === "GBP" ? "USD" : "GBP");
    await again.click();
    await expect(add.getByLabel("Paid to")).toHaveValue(payee);
    await expect(add.getByLabel("Category")).toHaveValue("office");
    await expect(add.getByLabel("Currency")).toHaveValue(storeCurrency);
    await expect(add.getByLabel("Amount")).toHaveValue("");
    await expect(add.getByLabel("Amount")).toBeFocused();
    // Typed wrong: the row opens on its form and the amount is changed.
    await openRow(row);
    await row.getByLabel("Amount").fill("259");
    await row.getByRole("button", { name: "Save changes" }).click();
    await expect(row.getByText("Saved.")).toBeVisible({ timeout: 30_000 });
    await expect(row.locator("summary").getByText(/259\.00/)).toBeVisible({
      timeout: 30_000,
    });

    // The overview counts it in its category, linked to the list of that category.
    await page.goto(base);
    await expect(page.getByText("Spent", { exact: true }).first()).toBeVisible({
      timeout: 30_000,
    });
    await expect(
      page.getByRole("link", { name: "Office supplies" }),
    ).toBeVisible();

    // A budget for the category made of one item, whatever the year held before: a category there is removed first, which asks (it cannot
    // be undone), then added by choosing it alone and giving its first item (its budget is its items' sum, D1011).
    await page.goto(`${base}/budget`);
    await expect(
      page.getByRole("heading", { name: "Budget", level: 1 }),
    ).toBeVisible();
    const budgeted = page
      .getByRole("listitem")
      .filter({ has: page.getByText("Office supplies", { exact: true }) });
    if ((await budgeted.count()) > 0) {
      await budgeted
        .first()
        .getByRole("button", { name: "Remove category" })
        .click();
      const ask = page.getByRole("dialog");
      await expect(ask).toContainText("This cannot be undone.");
      await ask.getByRole("button", { name: "Remove", exact: true }).click();
      await expect(budgeted).toHaveCount(0, { timeout: 30_000 });
    }
    const category = page
      .locator("form")
      .filter({ has: page.getByRole("button", { name: "Add", exact: true }) });
    await expect(category.getByLabel("Per month")).toHaveCount(0);
    await category.getByLabel("Category").selectOption("office");
    await category.getByRole("button", { name: "Add", exact: true }).click();
    const fresh = page
      .getByRole("listitem")
      .filter({ has: page.getByText("Office supplies", { exact: true }) });
    await fresh.getByLabel("What for").fill("Paper");
    await fresh.getByLabel("Amount", { exact: true }).fill("500");
    await fresh.getByRole("button", { name: "Add an item" }).click();
    // Saved, the chosen category becomes its row, made of the item.
    await expect(fresh.getByText("Paper", { exact: true })).toBeVisible({
      timeout: 30_000,
    });
    // The budget month by month, and in Expenses what is left of it (D1011): the category's budget against the expense.
    await expect(
      page.getByRole("heading", { name: "Month by month" }),
    ).toBeVisible();
    // The overview shows the category's item under it with what is left of it this month.
    await page.goto(base);
    await expect(
      page
        .getByRole("listitem")
        .filter({ has: page.getByText("Paper", { exact: true }) }),
    ).toContainText("Left: NOK 500.00", { timeout: 30_000 });
    // The category's own row says what is left of its budget (or how far over it is), its budget beside its forecast.
    const officeRow = page
      .getByRole("listitem")
      .filter({ has: page.getByRole("link", { name: "Office supplies" }) });
    await expect(officeRow).toContainText(/Budget:\sNOK\s500\.00/);
    await expect(officeRow).toContainText(
      /Left:\sNOK\s[\d,.]+|NOK\s[\d,.]+\sover/,
    );
    // And on the Budget tile, what is left of the whole year's budget (or how far over it is).
    await expect(page.getByRole("link", { name: /^Budget NOK/ })).toContainText(
      /Left for \d{4}:\sNOK\s[\d,.]+|NOK\s[\d,.]+\sover the budget for \d{4}/,
    );
    await page.goto(`${base}/list`);
    const left = page
      .locator("section")
      .filter({
        has: page.getByRole("heading", { name: "Left of the budget" }),
      });
    await expect(
      left.getByRole("row").filter({ hasText: "Office supplies" }),
    ).toContainText("500.00", { timeout: 30_000 });

    // A regular expense: listed with its next day, ended, and deleted as one typed wrong (D956).
    await page.goto(`${base}/regular`);
    await expect(
      page.getByRole("heading", { name: "Regular expenses", level: 1 }),
    ).toBeVisible();
    await page.getByText("Add a regular expense", { exact: true }).click();
    const name = `Nettskyen e2e ${run}`;
    const adding = page
      .locator("details")
      .filter({
        has: page.locator("summary", { hasText: "Add a regular expense" }),
      });
    await adding.getByLabel("Name", { exact: true }).fill(name);
    await adding
      .getByLabel("Words in the bank statement")
      .fill(`nettskyen ${run}`);
    await adding
      .getByLabel("Category", { exact: true })
      .selectOption("software");
    await adding.getByLabel("About how much").fill("199");
    await adding.getByRole("button", { name: "Save", exact: true }).click();
    await expect(adding.getByText("Saved.")).toBeVisible({ timeout: 30_000 });
    const regular = page.getByRole("listitem").filter({ hasText: name });
    await expect(regular).toBeVisible({ timeout: 30_000 });
    await expect(
      regular.locator("summary").getByText(/Software and subscriptions/),
    ).toBeVisible();
    await openRow(regular);
    await regular.getByRole("button", { name: "End it" }).click();
    await expect(regular.locator("summary").getByText(/^Ended /)).toBeVisible({
      timeout: 30_000,
    });
    await openRow(regular);
    await regular.getByRole("button", { name: "Delete" }).click();
    await expect(
      page.getByRole("listitem").filter({ hasText: name }),
    ).toHaveCount(0, { timeout: 30_000 });

    // The expense is removed again.
    await page.goto(`${base}/list`);
    const added = page.getByRole("listitem").filter({ hasText: payee });
    await openRow(added);
    await added.getByRole("button", { name: "Remove" }).click();
    // The row goes with its form, so the row gone is the answer.
    await expect(
      page.getByRole("listitem").filter({ hasText: payee }),
    ).toHaveCount(0, { timeout: 30_000 });
  });
});

test.describe("a Read-only member", () => {
  test.use({ storageState: READER.state });

  test("finds no Expenses for the store", async ({ page }) => {
    // A streamed page answers 200 with the not-found page, so its content is what is checked.
    await page.goto(`${base}/list`);
    await expect(
      page.getByRole("button", { name: "Add the expense" }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Expenses", level: 1 }),
    ).toHaveCount(0);
  });
});
