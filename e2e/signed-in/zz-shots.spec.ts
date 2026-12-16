import { expect, test } from "@playwright/test";

import { testDb } from "../db";
import { E2E_STORE, OWNER } from "./accounts";

const OUT = "/tmp/claude-0/s/621903785325/scratchpad/shots2";
test.use({ storageState: OWNER.state, viewport: { width: 1360, height: 1000 }, deviceScaleFactor: 2 });

test("shots", async ({ page }) => {
  test.setTimeout(240_000);
  const base = `/admin/${E2E_STORE}`;
  await page.goto(`${base}/settings/payments`);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/0-settings-with-shipping.png` });

  await page.goto(`${base}/settings/features`);
  const selling = page.locator("section", { has: page.locator("#feature-group-selling") });
  await selling.scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  await selling.screenshot({ path: `${OUT}/1-features-ship-goods.png` });

  const shipSwitch = page.getByRole("switch", { name: "Ship goods" });
  await shipSwitch.click();
  const panel = page.getByRole("region", { name: "Switch off Ship goods" });
  await expect(panel).toBeVisible();
  await page.waitForTimeout(400);
  await panel.screenshot({ path: `${OUT}/2-ship-goods-blocked.png` });

  // The store's goods go: archived, as the blocker asks.
  const sql = testDb();
  try {
    await sql`update commerce.products set status = 'archived' where store_id = (select id from commerce.stores where slug = ${E2E_STORE}) and kind in ('goods', 'bundle')`;
  } finally {
    await sql.end();
  }
  await page.reload();
  await page.getByRole("switch", { name: "Ship goods" }).click();
  await expect(panel.getByRole("button", { name: "Switch off" })).toBeVisible();
  await page.waitForTimeout(400);
  await panel.screenshot({ path: `${OUT}/3-ship-goods-confirm.png` });
  await panel.getByRole("button", { name: "Switch off" }).click();
  await expect(page.getByRole("switch", { name: "Ship goods" })).toHaveAttribute("aria-checked", "false");
  await page.waitForTimeout(600);
  await selling.screenshot({ path: `${OUT}/4-features-ship-goods-off.png` });

  await page.goto(`${base}/settings/payments`);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/5-settings-without-shipping.png` });
  await page.goto(`${base}/orders`);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/6-orders-without-sending.png` });
  await page.goto(`${base}/products/new`);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/7-new-product-download.png`, fullPage: true });
  await page.goto(`${base}/settings/shipping`);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/8-shipping-page-off.png` });
});
