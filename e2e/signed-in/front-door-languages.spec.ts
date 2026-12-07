import { expect, test, type Page } from "@playwright/test";

import { testDb, testStore } from "../db";
import { OWNER } from "./accounts";

/**
 * What a store's address opens, as an owner meets it on Languages and currencies (D918): a store of the owner's own selling in Norway,
 * Sweden and Denmark in Norwegian and English, its address showing the country chooser. The language a visitor sees first decides that
 * front page only while the address opens the main country, so the section says what the address opens and carries the button that opens
 * Norway instead; once pressed, the address sends a visitor to Norway and the section says so. Asked for by the owner for Kaizena Life,
 * whose address kept showing the chooser whatever they set under Languages. With `DOOR_SHOTS` set to a folder it keeps screenshots.
 */

test.use({ storageState: OWNER.state });
test.describe.configure({ mode: "serial" });

const shots = process.env.DOOR_SHOTS;
let store = { slug: "", id: "" };

const note = (page: Page) => page.getByRole("note", { name: "Your store's address" });

async function frontDoor(): Promise<string> {
  const sql = testDb();
  try {
    const [row] = await sql`select front_door from commerce.stores where id = ${store.id}`;
    return String(row.front_door);
  } finally {
    await sql.end();
  }
}

test.beforeAll(async () => {
  store = await testStore("dorr", ["countries", "languages"]);
  const sql = testDb();
  try {
    await sql`
      insert into commerce.store_members (store_id, account_id, role, kind)
      select ${store.id}, a.id, 'owner', 'staff' from commerce.accounts a where lower(a.email) = ${OWNER.email}
      on conflict (store_id, account_id) do update set role = 'owner'`;
    await sql`
      update commerce.stores set country = 'NO', setup_completed_at = now(), locales = array['nb-NO', 'en-GB'], language_rule = 'browser',
        front_door = 'chooser'
      where id = ${store.id}`;
  } finally {
    await sql.end();
  }
});

test("Languages says the address shows the country chooser, and opens Norway with one button", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1100 });
  await page.goto(`/admin/${store.slug}/settings/localization`);
  const section = page.getByRole("region", { name: "The language a visitor sees first" });
  await expect(section).toBeVisible();
  await expect(note(page)).toContainText("Your store's address opens a page where visitors choose their country.");
  await expect(note(page).getByRole("link", { name: "More choices under Countries" })).toHaveAttribute("href", `/admin/${store.slug}/settings/countries`);
  // The rule no longer claims to decide the front page while the chooser is shown.
  await expect(section).not.toContainText("This decides what your front page shows.");
  await note(page).scrollIntoViewIfNeeded();
  if (shots) await section.screenshot({ path: `${shots}/languages-chooser.png` });

  await note(page).getByRole("button", { name: "Open Norway instead" }).click();
  await expect(note(page)).toContainText("Your store's address opens Norway for every visitor, in the language this picks.", { timeout: 30_000 });
  await expect(note(page).getByRole("button")).toHaveCount(0);
  expect(await frontDoor()).toBe("main");
  if (shots) await section.screenshot({ path: `${shots}/languages-main.png` });
});

test("the address then opens Norway instead of the country chooser", async ({ request }) => {
  const answer = await request.get(`/s/${store.slug}`, { maxRedirects: 0 });
  expect(answer.status()).toBe(307);
  expect(answer.headers().location).toMatch(new RegExp(`/s/${store.slug}/no(?:-en)?$`));
});

test("Countries keeps the other choices, and a store in one country has no note", async ({ page }) => {
  await page.goto(`/admin/${store.slug}/settings/countries`);
  await expect(page.getByRole("button", { name: "Show the country page instead" })).toBeVisible();

  // Several countries off, as an owner switches it (its confirmation first), so the store's cached facts follow.
  await page.goto(`/admin/${store.slug}/settings/features`);
  const toggle = page.getByRole("switch", { name: "Several countries", exact: true });
  await toggle.click();
  await page.getByRole("region", { name: "Switch off Several countries" }).getByRole("button", { name: "Switch off", exact: true }).click();
  await expect(toggle).toHaveAttribute("aria-checked", "false", { timeout: 30_000 });
  await page.goto(`/admin/${store.slug}/settings/localization`);
  await expect(page.getByRole("region", { name: "The language a visitor sees first" })).toContainText("This decides what your front page shows.");
  await expect(note(page)).toHaveCount(0);
});
