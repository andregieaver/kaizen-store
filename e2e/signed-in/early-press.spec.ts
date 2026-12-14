import { expect, test, type Page } from "@playwright/test";

import { testDb, testStore } from "../db";
import { OWNER } from "./accounts";

/**
 * A round choice pressed before the page's scripts have arrived is heard once they have (`src/lib/early-press.ts`). The builder's
 * settings are drawn on the server; with every script held back, "Only some countries" is pressed, and once the scripts come the
 * countries' boxes it opens are drawn. Before the admin's first script kept such a press, React 19 took the part over with the radio
 * chosen and never heard the press: the boxes never came and pressing the chosen radio again did nothing (main's run 49291812622).
 */

test.use({ storageState: OWNER.state });

let store = { slug: "", id: "" };

test.beforeAll(async () => {
  store = await testStore("tidlig-trykk", ["countries"]);
  const sql = testDb();
  try {
    await sql`update commerce.stores set setup_completed_at = now() where id = ${store.id}`;
    await sql`
      insert into commerce.store_members (store_id, account_id, role, kind)
      select ${store.id}, a.id, 'owner', 'staff' from commerce.accounts a where lower(a.email) = ${OWNER.email}
      on conflict (store_id, account_id) do update set role = 'owner'`;
  } finally {
    await sql.end();
  }
});

/** Holds every script of the page's own until the returned function lets them come. */
async function holdScripts(page: Page): Promise<() => Promise<void>> {
  const held: (() => Promise<void>)[] = [];
  let open = false;
  await page.route(/\/_next\/static\/chunks\/.*\.js(\?|$)/, async (route) => {
    if (open) return route.continue();
    held.push(() => route.continue());
  });
  return async () => {
    open = true;
    await Promise.all(held.splice(0).map((go) => go()));
  };
}

test("a round choice pressed before the builder's scripts arrive is heard once they have", async ({ page }) => {
  const release = await holdScripts(page);
  await page.goto(`/admin/${store.slug}/pages/new`, { waitUntil: "domcontentloaded" });
  const countries = page.getByRole("group", { name: "Countries" });
  const some = countries.getByRole("radio", { name: "Only some countries" });
  await expect(some).toBeVisible({ timeout: 30_000 });
  await some.check();
  // Nothing of the page's own scripts has run: the press shows in the page and waits there.
  expect(await some.evaluate((radio) => Object.keys(radio).some((key) => key.startsWith("__reactFiber$")))).toBe(false);
  await release();
  await expect(countries.getByRole("checkbox", { name: /Sverige|Sweden/ })).toBeVisible({ timeout: 30_000 });
  await expect(some).toBeChecked();
  await expect(countries.getByRole("radio", { name: "Every country" })).not.toBeChecked();
});

test("a choice pressed and pressed back before the scripts arrive changes nothing", async ({ page }) => {
  const release = await holdScripts(page);
  await page.goto(`/admin/${store.slug}/pages/new`, { waitUntil: "domcontentloaded" });
  const countries = page.getByRole("group", { name: "Countries" });
  const every = countries.getByRole("radio", { name: "Every country" });
  await expect(every).toBeVisible({ timeout: 30_000 });
  await countries.getByRole("radio", { name: "Only some countries" }).check();
  await every.check();
  await release();
  // Once React has the radios the script would have pressed again by its next look (50 ms); a while after, nothing has been.
  await expect.poll(() => every.evaluate((radio) => Object.keys(radio).some((key) => key.startsWith("__reactFiber$"))), { timeout: 30_000 }).toBe(true);
  await page.waitForTimeout(1_000);
  await expect(every).toBeChecked();
  await expect(countries.getByRole("checkbox")).toHaveCount(0);
});
