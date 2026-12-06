import { expect, test, type Page } from "@playwright/test";

import { testDb, testStore } from "../db";
import { OWNER } from "./accounts";

/**
 * A country sold in later, and the responsible person it asks for (D943), in a store of the owner's own: Norwegian, with the template's
 * Sweden and Denmark left active behind Several countries, which is off. Its products name a Norwegian maker and nobody else, which the
 * publish check passes while Norway is the only country sold in. Switching Several countries on makes Sweden and Denmark countries it
 * sells in, and Settings, Countries then names the products on sale that need a responsible person, each a link to its editor. The rule
 * is held by commerce.test.ts and quick-product.int.test.ts; this holds the screen.
 */

test.use({ storageState: OWNER.state });
test.describe.configure({ mode: "serial" });

let store = { slug: "", id: "" };
let products = 0;

/** The Features page's switch for Several countries, pressed until it says `on` (switching off asks for a confirmation first). */
async function severalCountries(page: Page, on: boolean) {
  await page.goto(`/admin/${store.slug}/settings/features`);
  const toggle = page.getByRole("switch", { name: "Several countries", exact: true });
  if ((await toggle.getAttribute("aria-checked")) === String(on)) return;
  await toggle.click();
  if (!on) await page.getByRole("region", { name: "Switch off Several countries" }).getByRole("button", { name: "Switch off", exact: true }).click();
  await expect(toggle).toHaveAttribute("aria-checked", String(on), { timeout: 30_000 });
}

const note = (page: Page) => page.locator("main").getByRole("note").filter({ hasText: "responsible person" });

test.beforeAll(async () => {
  store = await testStore("trygg");
  const sql = testDb();
  try {
    await sql`
      insert into commerce.store_members (store_id, account_id, role, kind)
      select ${store.id}, a.id, 'owner', 'staff' from commerce.accounts a where lower(a.email) = ${OWNER.email}
      on conflict (store_id, account_id) do update set role = 'owner'`;
    await sql`update commerce.stores set country = 'NO', setup_completed_at = now() where id = ${store.id}`;
    // The store's goods name their Norwegian maker alone. The database takes that while Norway is the only country sold in (D943):
    // before, Sweden and Denmark, kept active for when Several countries is on, made it refuse.
    const changed = await sql`
      update commerce.products p set responsible_person_id = null
       where p.store_id = ${store.id} and p.status = 'active' and p.responsible_person_id is not null
         and exists (select 1 from commerce.economic_operators o where o.id = p.manufacturer_id and o.country = 'NO')
      returning p.id`;
    products = changed.length;
    expect(products).toBeGreaterThan(5);
  } finally {
    await sql.end();
  }
});

test("Countries says nothing about product safety while the store sells in Norway alone", async ({ page }) => {
  await page.goto(`/admin/${store.slug}/settings/countries`);
  await expect(page.getByRole("heading", { level: 1, name: "Countries" })).toBeVisible();
  await expect(note(page)).toHaveCount(0);
});

test("Countries names the products on sale that need a responsible person once more countries are sold in", async ({ page }) => {
  await severalCountries(page, true);
  await page.goto(`/admin/${store.slug}/settings/countries`);
  const card = note(page);
  await expect(card.getByRole("heading", { name: `${products} products on sale need a responsible person` })).toBeVisible();
  await expect(card).toContainText("Open each product and add one under Advanced, Product safety.");
  // The first five by name, each a link to its editor, and the rest counted with the way to all of them.
  const links = card.getByRole("listitem").getByRole("link");
  await expect(links).toHaveCount(6);
  await expect(links.first()).toHaveAttribute("href", new RegExp(`/admin/${store.slug}/products/[0-9a-f-]{36}$`));
  await expect(card).toContainText(`and ${products - 5} more`);
  await expect(card.getByRole("link", { name: "All products" })).toHaveAttribute("href", `/admin/${store.slug}/products?show=active`);

  // With a responsible person in the EU on all but one, the one left is named alone.
  const sql = testDb();
  try {
    await sql`
      update commerce.products p set responsible_person_id = (
        select o.id from commerce.economic_operators o where o.store_id = p.store_id and commerce.is_established_in('eu', o.country) order by o.name limit 1)
       where p.store_id = ${store.id} and p.status = 'active' and p.responsible_person_id is null
         and p.id <> (select x.id from commerce.products x where x.store_id = ${store.id} and x.status = 'active' and x.responsible_person_id is null order by x.handle limit 1)`;
  } finally {
    await sql.end();
  }
  await page.reload();
  await expect(card.getByRole("heading", { name: "1 product on sale needs a responsible person" })).toBeVisible();
  await expect(card.getByRole("listitem")).toHaveCount(1);
});

test("and nothing again when the store goes back to its own country", async ({ page }) => {
  await severalCountries(page, false);
  await page.goto(`/admin/${store.slug}/settings/countries`);
  await expect(page.getByRole("heading", { level: 1, name: "Countries" })).toBeVisible();
  await expect(note(page)).toHaveCount(0);
});
