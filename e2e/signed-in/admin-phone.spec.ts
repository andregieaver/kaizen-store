import { expect, test, type Page } from "@playwright/test";

import { testDb } from "../db";
import { OWNER } from "./accounts";

/**
 * The admin on a phone (D568; row platform.mobile-admin-app, criterion 4): at 390 px wide an owner opens the orders list, one order, the
 * products, the inventory and the team, and nothing on them scrolls the page sideways or is cut off at the screen's edge. The orders list
 * shows each order's number, customer, payment and sending under it and its total; an order's items show their quantity and total.
 */

test.use({ storageState: OWNER.state, viewport: { width: 390, height: 844 } });
test.describe.configure({ mode: "serial" });

const STORE = "e2e-phone";
const NUMBER = `PHONE-${Date.now().toString(36).toUpperCase()}`;
let orderId = "";

test.beforeAll(async () => {
  const sql = testDb();
  try {
    // The owner's store, made once: other specs make theirs for the same owner at the same time, and a pending request is one per email.
    await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtext('e2e-owner-request'))`;
      if ((await tx`select 1 from commerce.stores where slug = ${STORE}`).length > 0) return;
      const [request] = await tx`insert into commerce.access_requests (email, name, store_name) values (${OWNER.email}, ${OWNER.name}, 'E2E Phone') returning id`;
      await tx`select commerce.approve_access_request(${request.id}, ${STORE}, 'E2E Phone', null)`;
    });
    await sql`update commerce.stores set setup_completed_at = coalesce(setup_completed_at, now()) where slug = ${STORE}`;
    const [store] = await sql`select id from commerce.stores where slug = ${STORE}`;
    const address = sql.json({ name: "Kari Nordmann", line1: "Storgata 5", line2: null, postalCode: "0182", city: "Oslo", country: "NO" });
    const [order] = await sql`
      insert into commerce.orders (store_id, number, market_code, currency, locale, email, status, subtotal_minor, shipping_minor, discount_minor, tax_minor, total_minor,
        billing_address, shipping_address, shipping_tax_rate)
      values (${store.id}, ${NUMBER}, 'NO', 'NOK', 'nb-NO', 'kari@example.com', 'paid', 150000, 0, 0, 30000, 150000, ${address}, ${address}, 0.25)
      returning id`;
    orderId = String(order.id);
    const [variant] = await sql`
      select v.id from commerce.product_variants v join commerce.products p on p.store_id = v.store_id and p.id = v.product_id
       where v.store_id = ${store.id} and p.kind = 'goods' and v.delivery = 'physical' order by v.sku limit 1`;
    await sql`
      insert into commerce.order_lines (store_id, order_id, variant_id, sku, title, quantity, unit_price_minor, discount_minor, total_minor, tax_minor, tax_rate, tax_code, delivery)
      values (${store.id}, ${order.id}, ${variant.id}, ${`${NUMBER}-G`}, 'Ullgenser i merinoull, håndstrikket', 3, 50000, 0, 150000, 30000, 0.25, 'txcd_99999999', 'physical')`;
    await sql`
      insert into commerce.payments (store_id, order_id, provider, provider_reference, amount_minor, currency, status)
      values (${store.id}, ${order.id}, 'stripe', ${`cs_e2e_${NUMBER.toLowerCase()}`}, 150000, 'NOK', 'captured')`;
  } finally {
    await sql.end();
  }
});

/** The page is no wider than the screen, and no element of its main part reaches past the screen's edge outside a box that scrolls. */
async function fitsThePhone(page: Page) {
  await page.waitForLoadState("networkidle");
  const report = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const cut: string[] = [];
    for (const el of document.querySelectorAll("main *")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.right <= vw + 1) continue;
      let inside = false;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        if (getComputedStyle(p).overflowX !== "visible") {
          inside = true;
          break;
        }
      }
      if (!inside) cut.push(`${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 30)}"`);
    }
    return { page: document.documentElement.scrollWidth, screen: vw, cut: cut.slice(0, 5) };
  });
  expect(report.cut, "past the screen's edge").toEqual([]);
  expect(report.page, "the page's width").toBeLessThanOrEqual(report.screen);
}

test("the orders list shows each order's number, customer, states and total on a phone", async ({ page }) => {
  await page.goto(`/admin/${STORE}/orders`);
  const row = page.getByRole("row").filter({ hasText: `#${NUMBER}` });
  await expect(row).toContainText("Kari Nordmann");
  await expect(row).toContainText("Paid");
  await expect(row.getByText("1 500,00 kr")).toBeVisible();
  await fitsThePhone(page);
});

test("an order shows its items' quantity and total without scrolling sideways", async ({ page }) => {
  await page.goto(`/admin/${STORE}/orders/${orderId}`);
  // While the order waits to be packed the items and totals are folded (round 6, D620): open them.
  const fold = page.locator("details:not([open]) > summary", { hasText: "Items and totals" });
  if ((await fold.count()) > 0) await fold.click();
  const items = page.getByRole("region", { name: "Items" });
  const line = items.getByRole("row").filter({ hasText: "Ullgenser i merinoull" });
  await expect(line.getByRole("cell", { name: "3", exact: true })).toBeVisible();
  // Scrolled down to, the line's total is whole on the screen: its column is not past the edge.
  await line.getByText("1 500,00 kr").scrollIntoViewIfNeeded();
  await expect(line.getByText("1 500,00 kr")).toBeInViewport({ ratio: 1 });
  await fitsThePhone(page);
});

test("the products, the inventory and the team fit the phone", async ({ page }) => {
  for (const path of ["products", "inventory", "staff"]) {
    await page.goto(`/admin/${STORE}/${path}`);
    await fitsThePhone(page);
  }
});

test("the menu shows the sections as a row of icons and only the section's pages", async ({ page }) => {
  // Code review step 2.7 (FN10): before, the menu was every section and then the section's pages, one long scroll.
  await page.goto(`/admin/${STORE}/orders`);
  await page.locator("[data-phone-tabs] [data-open-menu]").click();
  const menu = page.getByRole("dialog");
  const row = menu.locator("[data-section-row]");
  await expect(row).toBeVisible();
  await expect(row.getByRole("link", { name: "Products" })).toBeVisible();
  await expect(row.locator('[aria-current="page"]')).toHaveText(/Orders/);
  await expect(row.locator("svg").first()).toBeVisible();
  // The pages below are the orders' own: Returns, and no other section's pages, such as Inventory.
  const pages = menu.getByRole("navigation", { name: "All pages" });
  await expect(pages.getByRole("link", { name: "Returns" })).toBeVisible();
  await expect(pages.getByRole("link", { name: "Inventory" })).toHaveCount(0);
  await expect(menu.getByRole("heading", { name: "Sections" })).toHaveCount(0);
});

test("a section pressed in the menu shows its pages and the menu stays open; every section is in view (D940)", async ({ page }) => {
  await page.goto(`/admin/${STORE}/orders`);
  await page.locator("[data-phone-tabs] [data-open-menu]").click();
  const menu = page.getByRole("dialog");
  const row = menu.locator("[data-section-row]");
  const pages = menu.getByRole("navigation", { name: "All pages" });
  // Settings, the last section, without scrolling sideways.
  await expect(row.getByRole("link", { name: "Settings" })).toBeInViewport({ ratio: 1 });
  // Another section's pages, here: nothing is opened behind the menu.
  await row.getByRole("link", { name: "Products" }).click();
  await expect(pages.getByRole("heading", { name: "Products" })).toBeVisible();
  await expect(pages.getByRole("link", { name: "Products", exact: true })).toBeVisible();
  await expect(pages.getByRole("link", { name: "Returns" })).toHaveCount(0);
  await expect(row.locator("[aria-current]")).toHaveText(/Products/);
  await expect(menu).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/admin/${STORE}/orders$`));
  // Settings' page of cards leads its pages, by the section's name.
  await row.getByRole("link", { name: "Settings" }).click();
  await expect(pages.getByRole("link").first()).toHaveText("Settings");
  // A page chosen opens, and closes the menu.
  await pages.getByRole("link", { name: "Shipping" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/${STORE}/settings/shipping$`));
  await expect(menu).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("the support inbox shows every one of its tabs on a phone (D940)", async ({ page }) => {
  await page.goto(`/admin/${STORE}/support`);
  const tabs = page.getByRole("tablist").getByRole("tab");
  await expect(tabs).toHaveCount(5);
  for (const name of ["All open", "Ended"]) await expect(page.getByRole("tab", { name })).toBeInViewport({ ratio: 1 });
});
