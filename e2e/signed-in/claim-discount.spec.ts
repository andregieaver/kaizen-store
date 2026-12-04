import { expect, test } from "@playwright/test";

import { testDb } from "../db";

import { ADMIN, E2E_STORE, OWNER } from "./accounts";

/**
 * A button that claims a discount (D932): its *Link to* offers *Discount*, whose field asks for the store's shared codes once it opens
 * (`claimChoicesAction()`, never with the editor's first load) and lists them; the code chosen becomes the button's claim link
 * (`claimHref()`, `src/lib/claim-link.test.ts`), which the canvas draws without a link, as every button there. On Kaizena Flow's own
 * pages it lists the platform's plan codes instead, claimed at sign-up (D934).
 */
test.use({ storageState: OWNER.state, viewport: { width: 1600, height: 900 } });

const CODE = "E2EKOMTILBAKE";
const PLAN_CODE = "E2EPLANSTART";

test.beforeAll(async () => {
  const sql = testDb();
  try {
    await sql`
      insert into commerce.discount_codes (store_id, code, kind, percent, active, unique_codes)
      select id, ${CODE}, 'percent', 10, true, false from commerce.stores where slug = ${E2E_STORE}
      on conflict do nothing`;
    await sql`
      insert into commerce.platform_discount_codes (code, kind, percent, duration) values (${PLAN_CODE}, 'percent', 20, 'once')
      on conflict do nothing`;
  } finally {
    await sql.end();
  }
});

test.afterAll(async () => {
  const sql = testDb();
  try {
    await sql`delete from commerce.discount_codes where code = ${CODE} and store_id = (select id from commerce.stores where slug = ${E2E_STORE})`;
    await sql`delete from commerce.platform_discount_codes where code = ${PLAN_CODE}`;
  } finally {
    await sql.end();
  }
});

test("a button's Discount lists the store's codes once opened and keeps the one chosen", async ({ page }) => {
  await page.goto(`/admin/${E2E_STORE}/pages/new`);
  await page.getByRole("tab", { name: "Components" }).click();
  await page.getByRole("button", { name: "Add button", exact: true }).press("Enter");
  const panel = page.locator("[data-settings-panel]");
  await panel.getByText("Discount", { exact: true }).click();
  await expect(panel.getByRole("radio", { name: "Discount" })).toBeChecked();

  // The codes arrive with the field's words, and the code chosen stays chosen.
  const field = panel.getByLabel("Discount code", { exact: true });
  await expect(field.locator("option", { hasText: CODE })).toHaveCount(1);
  await field.selectOption(CODE);
  await expect(field).toHaveValue(CODE);
  await expect(panel.getByText("A press puts the code in the shopper's cart")).toBeVisible();
});

test.describe("on Kaizena Flow's own pages", () => {
  test.use({ storageState: ADMIN.state });

  test("a button's Discount lists the plan codes, claimed at sign-up (D934)", async ({ page }) => {
    await page.goto("/admin/platform/pages/new");
    await page.getByRole("tab", { name: "Components" }).click();
    await page.getByRole("button", { name: "Add button", exact: true }).press("Enter");
    const panel = page.locator("[data-settings-panel]");
    await panel.getByText("Discount", { exact: true }).click();
    const field = panel.getByLabel("Discount code", { exact: true });
    await expect(field.locator("option", { hasText: PLAN_CODE })).toHaveCount(1);
    // A store's code is never offered here.
    await expect(field.locator("option", { hasText: CODE })).toHaveCount(0);
    await field.selectOption(PLAN_CODE);
    await expect(field).toHaveValue(PLAN_CODE);
    await expect(panel.getByText("A press opens sign-up with the code")).toBeVisible();
  });
});
