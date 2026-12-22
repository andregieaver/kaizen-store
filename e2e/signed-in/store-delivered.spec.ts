import { expect, test } from "@playwright/test";

import { testDb, testStore } from "../db";
import { OWNER } from "./accounts";

/** Digital goods the store delivers itself, on the order's page (D1075): one press marks them as delivered, and Undo takes it back. */

test.use({ storageState: OWNER.state });

let store = { slug: "", id: "" };
let orderId = "";

test.beforeAll(async () => {
  store = await testStore("levert");
  const sql = testDb();
  try {
    await sql`
      insert into commerce.store_members (store_id, account_id, role, kind)
      select ${store.id}, a.id, 'owner', 'staff' from commerce.accounts a where lower(a.email) = ${OWNER.email}
      on conflict (store_id, account_id) do update set role = 'owner'`;
    const [variant] = await sql`
      update commerce.product_variants set delivery = 'digital'
      where id = (select v.id from commerce.product_variants v join commerce.products p on p.id = v.product_id
                   where v.store_id = ${store.id} and p.kind = 'goods' order by v.sku limit 1) returning id`;
    const address = sql.json({ name: "Kari Nordmann", line1: "Storgata 5", line2: null, postalCode: "0182", city: "Oslo", country: "NO" });
    const [order] = await sql`
      insert into commerce.orders (store_id, number, market_code, currency, locale, email, status, subtotal_minor, shipping_minor, discount_minor, tax_minor, total_minor,
        shipping_tax_rate, billing_address, shipping_address, digital_consent_at)
      values (${store.id}, ${`OWN-${Date.now().toString(36)}`}, 'NO', 'NOK', 'nb-NO', 'kari@example.com', 'paid', 49000, 0, 0, 9800, 49000, 0.25, ${address}, ${address}, now()) returning id`;
    orderId = String(order.id);
    await sql`
      insert into commerce.order_lines (store_id, order_id, variant_id, sku, title, quantity, unit_price_minor, discount_minor, total_minor, tax_minor, tax_rate, tax_code, delivery, store_delivers)
      values (${store.id}, ${orderId}, ${variant.id}, 'COURSE', 'Online course', 1, 49000, 0, 49000, 9800, 0.25, 'txcd_10000000', 'digital', true)`;
  } finally {
    await sql.end();
  }
});

test("a digital product without a file is marked as delivered on its order, and the mark is taken back", async ({ page }) => {
  await page.goto(`/admin/${store.slug}/orders/${orderId}`);
  const main = page.locator("main");
  await expect(main.getByText("Online course: no file to download, so deliver it to the customer yourself.")).toBeVisible();
  // The consent in its own words: a download's would say the right is lost already.
  await expect(main.getByText(/the right of withdrawal ends once you deliver/)).toBeVisible();
  await expect(main.getByText(/agreed to immediate delivery/)).toHaveCount(0);
  await main.getByRole("button", { name: "Mark as delivered", exact: true }).click();
  await expect(main.getByText(/^Online course: delivered /)).toBeVisible();
  await expect(main.getByRole("button", { name: "Mark as delivered", exact: true })).toHaveCount(0);
  const section = main.getByRole("region").filter({ hasText: "Online course: delivered" });
  await section.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(main.getByRole("button", { name: "Mark as delivered", exact: true })).toBeVisible();
});
