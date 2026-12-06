import { expect, test } from "@playwright/test";

import { testDb, testStore } from "../db";
import { OWNER } from "./accounts";

/**
 * A first product, the demo products and the lists with nothing in them (D941), in a store of the owner's own whose demo products are
 * marked as the app marks a store it makes: *Add product* asks four things while the store has no product of its own, and what it saves
 * is said where it leads; the demo products are labelled and raise no stock warning, and go in one step; Orders, Customers and the
 * analytics overview with nothing in them lead to the next real step with none of a full list's tools.
 */

test.use({ storageState: OWNER.state });
test.describe.configure({ mode: "serial" });

let store = { slug: "", id: "" };

test.beforeAll(async () => {
  store = await testStore("forste");
  const sql = testDb();
  try {
    await sql`
      insert into commerce.store_members (store_id, account_id, role, kind)
      select ${store.id}, a.id, 'owner', 'staff' from commerce.accounts a where lower(a.email) = ${OWNER.email}
      on conflict (store_id, account_id) do update set role = 'owner'`;
    // As `markDemoContent()` marks a store made for an owner: its products are its demo content. And none of them has any stock left.
    await sql`
      insert into commerce.store_demo_items (store_id, kind, ref_id, marked_at)
      select p.store_id, 'product', p.id, clock_timestamp() from commerce.products p where p.store_id = ${store.id} and p.status <> 'archived'
      on conflict do nothing`;
    await sql`update commerce.inventory_levels set on_hand = 0 where store_id = ${store.id}`;
  } finally {
    await sql.end();
  }
});

test("the demo products are labelled Demo and raise no stock warning, on Products and on Inventory", async ({ page }) => {
  await page.goto(`/admin/${store.slug}/products`);
  const main = page.locator("main");
  await expect(main.getByText(/\d+ demo products came with your store/)).toBeVisible();
  await expect(main.getByRole("link", { name: "Replace them with your own" })).toHaveAttribute("href", `/admin/${store.slug}/products/new`);
  await expect(main.getByText("Demo", { exact: true }).first()).toBeVisible();
  // Every one of them is out of stock, and nothing says so: they show the store and are not to be restocked.
  await expect(main.getByText(/sold out/i)).toHaveCount(0);

  await page.goto(`/admin/${store.slug}/inventory`);
  await expect(page.locator("main").getByText("Demo", { exact: true }).first()).toBeVisible();
  await expect(page.locator("main").getByText("Sold out", { exact: true })).toHaveCount(0);
});

test("Add product asks four things while the store has no product of its own, and says what became of it", async ({ page }) => {
  await page.goto(`/admin/${store.slug}/products/new`);
  await expect(page.getByRole("heading", { level: 1, name: "Your first product" })).toBeVisible();
  const main = page.locator("main");
  await expect(main.getByRole("checkbox", { name: "Remove the demo products once this one is on sale" })).toBeChecked();
  // The full editor is one press away, as it was.
  await expect(main.getByRole("link", { name: "All the settings" })).toHaveAttribute("href", `/admin/${store.slug}/products/new?full=1`);

  // A name is asked for by the form itself; a number that is no stock is refused beside its field.
  await main.getByLabel("Name").fill("Blå vase");
  await main.getByLabel(/^Price/).first().fill("349");
  await main.getByLabel("How many do you have?").fill("4");
  await main.getByRole("button", { name: "Save product" }).click();

  // No photo and no business details yet, so it is a draft, and the note says what it waits for, with the ways there.
  await expect(page).toHaveURL(new RegExp(`/admin/${store.slug}/products\\?added=`), { timeout: 30_000 });
  const note = page.locator("main").getByRole("status").filter({ hasText: "Blå vase" });
  await expect(note).toContainText("“Blå vase” is saved as a draft.");
  await expect(note).toContainText("Before it can go on sale:");
  await expect(note.getByRole("link", { name: "Add business details" })).toHaveAttribute("href", `/admin/${store.slug}/setup/details`);
  await expect(note).toContainText(/picture/i);
  await expect(note.getByRole("link", { name: /Finish it/ })).toHaveAttribute("href", new RegExp(`/admin/${store.slug}/products/[0-9a-f-]{36}$`));
  // A draft takes no demo product out: the store would have nothing to show.
  await expect(page.locator("main").getByText(/\d+ demo products came with your store/)).toBeVisible();

  // What was typed is the product: its web address and SKU from its name, its price and its stock.
  const sql = testDb();
  try {
    const [saved] = await sql`
      select p.handle, p.status, v.sku, (select coalesce(sum(l.on_hand), 0)::int from commerce.inventory_levels l where l.variant_id = v.id) as stock
      from commerce.products p join commerce.product_variants v on v.product_id = p.id
      where p.store_id = ${store.id} and p.handle = 'bla-vase'`;
    expect(saved).toMatchObject({ handle: "bla-vase", status: "draft", sku: "BLA-VASE", stock: 4 });
  } finally {
    await sql.end();
  }

  // With a product of the owner's own, Add product is the editor.
  await page.goto(`/admin/${store.slug}/products/new`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your first product" })).toHaveCount(0);
  // Its manufacturer is not a demo company that came with the store (D942): this store has none of its own and no business details yet,
  // so none is chosen, and the demo companies are only there to choose. Product safety is under Advanced.
  await page.locator("summary").filter({ hasText: "Advanced" }).click();
  const maker = page.getByRole("combobox", { name: "Manufacturer", exact: true });
  await expect(maker).toHaveValue("");
  await expect(maker.getByRole("option", { name: /Demo A[BS]/ })).toHaveCount(2);
});

test("the demo products go in one step once the owner has a product, and theirs stays", async ({ page }) => {
  await page.goto(`/admin/${store.slug}/products`);
  const main = page.locator("main");
  await expect(main.getByText("They showed how it looks and works. You have your own products now.")).toBeVisible();
  // It asks first, and says they are archived, not deleted.
  await main.getByRole("button", { name: /Remove the \d+ demo products/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("They are archived, not deleted: you find them under Archived.");
  await dialog.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(main.getByText(/demo products came with your store/)).toHaveCount(0, { timeout: 30_000 });
  await expect(main.getByText("Demo", { exact: true })).toHaveCount(0);
  await expect(main.getByText("Blå vase").first()).toBeVisible();
});

test("Orders with no order at all leads to its first step, with none of a full list's tools", async ({ page }) => {
  await page.goto(`/admin/${store.slug}/orders`);
  const main = page.locator("main");
  await expect(main.getByText("No orders yet. They appear here as soon as they are paid.")).toBeVisible();
  // The step is a test order where the platform takes test payments (`orders-views.test.ts` holds each case); this server has no
  // Stripe key, so checkout shows as off and switching it on comes first. Never a draft order for a store that has sold nothing.
  const step = main.getByRole("link", { name: /Place a test order|Switch on checkout/ });
  await expect(step).toHaveAttribute("href", new RegExp(`(/s/${store.slug}|/api/private/preview\\?store=${store.slug}|/admin/${store.slug}/settings/payments)$`));
  await expect(main.getByRole("link", { name: "Make a draft order" })).toHaveCount(0);
  await expect(main.getByText("Save this list as a view")).toHaveCount(0);
  await expect(main.locator("#orders-q")).toHaveCount(0);
  // A view of the list that finds nothing keeps its tools: the filters are there to change.
  await page.goto(`/admin/${store.slug}/orders?show=all&pay=refunded`);
  await expect(page.locator("main").getByText("No order matches these filters")).toBeVisible();
  await expect(page.locator("main").locator("#orders-q")).toHaveCount(1);
});

test("Customers with nobody and the analytics overview with nothing sold show no tools for a full list", async ({ page }) => {
  await page.goto(`/admin/${store.slug}/customers`);
  const main = page.locator("main");
  await expect(main.getByText("No customers yet. They show here once someone signs up or buys.")).toBeVisible();
  await expect(main.getByRole("searchbox")).toHaveCount(0);
  await expect(main.getByRole("textbox")).toHaveCount(0);

  await page.goto(`/admin/${store.slug}/analytics`);
  await expect(page.getByRole("heading", { level: 1, name: "How you're doing" })).toBeVisible();
  // No list of best sellers to read, and none is drawn; every other figure stays one fold away.
  await expect(page.locator("main").getByRole("heading", { name: "Best sellers" })).toHaveCount(0);
  await expect(page.locator("main").getByText("Every figure, compared")).toBeVisible();
});
