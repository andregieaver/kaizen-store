import { expect, test } from "@playwright/test";

import { testDb, testStore } from "../db";
import { OWNER } from "./accounts";

/**
 * A product made with only what a shopper needs (D1073): no SKU, no variant to name or switch on, and a digital product with no file. The
 * SKU is made on save, and an option begun without values does not stop the save.
 */

test.use({ storageState: OWNER.state });

let store = { slug: "", id: "" };

test.beforeAll(async () => {
  store = await testStore("enkel");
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

test("a digital product is published with a title, a picture and a price alone", async ({ page }) => {
  await page.goto(`/admin/${store.slug}/products/new?full=1`);
  const main = page.locator("main");
  await main.getByRole("textbox", { name: /^Title/ }).first().fill("Online course");
  await main.getByRole("radio", { name: /^Digital/ }).check();
  await expect(main.getByRole("heading", { name: "Files to download (optional)" })).toBeVisible();
  await expect(main.getByRole("checkbox", { name: /is for sale/ })).toHaveCount(0);
  await main.getByLabel(/^Price in /).first().fill("490");

  // The option's name can be typed before its values, and is no option until it has one.
  await main.getByRole("checkbox", { name: /comes in options/ }).check();
  await main.getByLabel("Option name").fill("Level");
  await expect(main.getByLabel("Option name")).toHaveValue("Level");

  await main.getByRole("button", { name: "Save", exact: true }).first().click();
  await expect(main.getByText(/^Saved/)).toBeVisible();
  await expect(main.getByLabel(/^SKU for/)).toHaveValue("ONLINE-COURSE");

  // On sale once it has its picture, with no file and no variant asked for.
  const sql = testDb();
  try {
    await sql`
      insert into commerce.product_media (store_id, product_id, url, alt, position)
      select ${store.id}, v.product_id, 'https://example.com/course.webp', '{}', 0 from commerce.product_variants v where v.store_id = ${store.id} and v.sku = 'ONLINE-COURSE'`;
    await page.waitForURL(/products\/[0-9a-f-]{36}$/);
    await page.reload({ waitUntil: "networkidle" });
    await main.getByText("Published", { exact: true }).first().click();
    await expect(main.getByRole("radio", { name: "Published" })).toBeChecked();
    await main.getByRole("button", { name: "Save", exact: true }).first().click();
    await expect(main.getByText(/^Saved/)).toBeVisible();
    const [row] = await sql`select p.status from commerce.products p where p.store_id = ${store.id} and p.handle = 'online-course'`;
    expect(row.status).toBe("active");
  } finally {
    await sql.end();
  }
});
