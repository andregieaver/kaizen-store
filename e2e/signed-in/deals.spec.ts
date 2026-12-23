import { expect, test, type Page } from "@playwright/test";

import { awake } from "../awake";
import { testDb } from "../db";

import { E2E_STORE, OWNER } from "./accounts";

/**
 * Deals and pipelines (S2, D464) as an owner uses them: Deals offered to the store as a pilot is switched on under Features; the board
 * shows the first pipeline's stages and Won and Lost; a deal is added for a customer found by name, moved on its page, won, and deleted.
 * The store is left as it was found: Deals switched off again and the pilot closed.
 */
test.use({ storageState: OWNER.state });
test.describe.configure({ mode: "serial" });

const run = Date.now().toString(36);
const PERSON = `deal-buyer-${run}@example.com`;
const NAME = `Dina Deal ${run}`;
let salesWasOn = false;

async function deals(page: Page, on: boolean) {
  await page.goto(`/admin/${E2E_STORE}/settings/features`);
  const toggle = page.getByRole("switch", { name: "Deals", exact: true });
  if ((await toggle.getAttribute("aria-checked")) === String(on)) return;
  await toggle.click();
  if (!on) {
    const confirm = page.getByRole("region", { name: "Switch off Deals" }).getByRole("button", { name: "Switch off", exact: true });
    if (await confirm.isVisible().catch(() => false)) await confirm.click();
  }
  await expect(toggle).toHaveAttribute("aria-checked", String(on), { timeout: 30_000 });
}

test.beforeAll(async () => {
  const sql = testDb();
  try {
    const [store] = await sql`select id, 'sales' = any(features) as sales from commerce.stores where slug = ${E2E_STORE}`;
    salesWasOn = Boolean(store.sales);
    await sql`update commerce.stores set sales_pilot = true where slug = ${E2E_STORE}`;
    // A try that failed half-way leaves its deal, and the next one starts from a store with none.
    await sql`delete from commerce.deals where store_id = ${String(store.id)} and title like ${"Tote bags %"}`;
    await sql`insert into commerce.customers (store_id, email, name) values (${String(store.id)}, ${PERSON}, ${NAME})`;
  } finally {
    await sql.end();
  }
});

test.afterAll(async ({ browser }) => {
  const page = await browser.newPage({ storageState: OWNER.state });
  if (!salesWasOn) await deals(page, false);
  await page.close();
  const sql = testDb();
  try {
    await sql`update commerce.stores set sales_pilot = false where slug = ${E2E_STORE}`;
  } finally {
    await sql.end();
  }
});

test("an owner switches Deals on, adds a deal for a customer, moves it, wins it and deletes it", async ({ page }) => {
  await deals(page, true);

  await page.goto(`/admin/${E2E_STORE}/deals`);
  await expect(page.getByRole("heading", { level: 1, name: "Deals" })).toBeVisible();
  // With no deal, one card to add the first, the stages on it (round 14, D641); the board comes with the first deal.
  const stages = page.getByRole("list", { name: "The stages a deal goes through" });
  for (const column of ["New", "Talking", "Quote sent", "Won", "Lost"]) await expect(stages.getByText(column, { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "New deal" }).click();
  await page.getByLabel("What they might buy").fill(`Tote bags ${run}`);
  await page.getByRole("searchbox", { name: "Search by name, email or company" }).fill(NAME);
  await page.getByRole("button", { name: new RegExp(NAME) }).click();
  await page.getByLabel(/^Estimate in/).fill("12 500");
  await page.getByRole("button", { name: "Add the deal" }).click();

  await expect(page.getByRole("heading", { level: 1, name: `Tote bags ${run}` })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("The estimate, until something is linked.")).toBeVisible();

  // Its next step (S3, D468): a call for today, on the deal and under Today on the store's home, done there with one press.
  const call = `Call about the totes ${run}`;
  await page.getByText("Add activity", { exact: true }).click();
  await page.getByLabel("What to do").fill(call);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText(call)).toBeVisible({ timeout: 30_000 });
  await page.goto(`/admin/${E2E_STORE}`);
  const today = page.getByRole("region", { name: "Today" });
  await expect(today.getByText(call)).toBeVisible({ timeout: 30_000 });
  await today.getByRole("button", { name: `Mark ${call} done` }).click();
  await expect(today.getByRole("button", { name: `Mark ${call} not done` })).toBeVisible({ timeout: 30_000 });
  await today.getByRole("link", { name: `Tote bags ${run}` }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Tote bags ${run}` })).toBeVisible({ timeout: 30_000 });

  await page.getByLabel("Move to").selectOption({ label: "Talking" });
  await expect(page.getByRole("status").filter({ hasText: "Moved to Talking." })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Won", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Moved to Won." })).toBeVisible({ timeout: 30_000 });
  await page.reload();
  await expect(page.getByRole("button", { name: "Open again" })).toBeVisible();
  await expect(page.getByText("Entered Talking")).toBeVisible();

  // The page was just drawn again: a press before React has the button opens nothing (ci-red #189).
  await awake(page, "delete");
  await page.getByRole("button", { name: "Delete the deal" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete the deal" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/${E2E_STORE}/deals$`), { timeout: 30_000 });
  await expect(page.getByRole("link", { name: `Tote bags ${run}` })).toHaveCount(0);
});

test("an owner makes a deal of a lead from the leads inbox, and the deal opens", async ({ page }) => {
  await deals(page, true);
  // A message sent with one of the store's forms (D705), kept as the form's response: the lead, by the address it gave.
  const lead = `lead-${run}@example.com`;
  const sql = testDb();
  let formId = "";
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${E2E_STORE}`;
    const [form] = await sql`insert into commerce.forms (store_id, kind, name) values (${String(store.id)}, 'message', ${`Contact ${run}`}) returning id`;
    formId = String(form.id);
    await sql`
      insert into commerce.form_responses (form_id, answers, contact_email, path, locale, delivery)
      values (${formId}, ${sql.json([{ label: "Email", value: lead }, { label: "Message", value: "Do you make totes in green?" }])}, ${lead}, '/contact', 'en', 'sent')`;
  } finally {
    await sql.end();
  }

  try {
    // Leads is a page of its own under Customers (ecosystem plan E2.8, D713); the tab's old address finds it.
    await page.goto(`/admin/${E2E_STORE}/deals?view=leads`);
    await expect(page).toHaveURL(new RegExp(`/admin/${E2E_STORE}/leads$`), { timeout: 30_000 });
    await expect(page.getByRole("heading", { level: 1, name: "Leads" })).toBeVisible();
    await expect(page.getByText(lead)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Do you make totes in green?")).toBeVisible();
    // What they asked opens where it is kept: the form's responses.
    await expect(page.getByRole("link", { name: `Open the question from ${lead}` })).toHaveAttribute("href", `/admin/${E2E_STORE}/forms/responses/${formId}`);
    await page.getByRole("button", { name: `Make a deal of ${lead}` }).click();
    await expect(page.getByRole("heading", { level: 1, name: `${lead}: question` })).toBeVisible({ timeout: 30_000 });

    await awake(page, "delete");
    await page.getByRole("button", { name: "Delete the deal" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete the deal" }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/${E2E_STORE}/deals$`), { timeout: 30_000 });
  } finally {
    const cleanup = testDb();
    try {
      await cleanup`delete from commerce.forms where id = ${formId}`;
    } finally {
      await cleanup.end();
    }
  }
});
