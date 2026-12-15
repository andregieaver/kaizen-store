import { expect, test, type Page, type Route } from "@playwright/test";

import { newPageContent, pageInput } from "../../src/lib/page-content";
import { testDb } from "../db";
import { E2E_STORE, OWNER } from "./accounts";

/**
 * Forms as their own records (D705, docs/forms.md step F1): the owner makes a contact form from a starter under Website → Forms, changes a
 * question and saves; a page shows it with the Form component, a visitor sends it from the site, and the owner reads the response, which is
 * new until opened. `FORMS_SHOTS` (a folder) keeps a picture of each screen for the owner.
 */

test.use({ storageState: OWNER.state });
test.describe.configure({ mode: "serial" });

const base = `/admin/${E2E_STORE}/forms`;
const slug = "e2e-forms-contact";
const shots = process.env.FORMS_SHOTS;
let storeId = "";
let formId = "";

const shoot = async (p: Page, name: string) => {
  if (shots) await p.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
};

test.beforeAll(async () => {
  const sql = testDb();
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${E2E_STORE}`;
    storeId = String(store.id);
    await sql`delete from commerce.pages where store_id = ${storeId} and slug = ${slug}`;
    await sql`delete from commerce.form_templates where store_id = ${storeId} and name ->> 'text' like 'E2E %'`;
    await sql`delete from commerce.forms where store_id = ${storeId} and name like 'E2E %'`;
  } finally {
    await sql.end();
  }
});

test.afterAll(async () => {
  const sql = testDb();
  try {
    await sql`delete from commerce.pages where store_id = ${storeId} and slug = ${slug}`;
    await sql`delete from commerce.form_templates where store_id = ${storeId} and name ->> 'text' like 'E2E %'`;
    await sql`delete from commerce.forms where store_id = ${storeId} and name like 'E2E %'`;
  } finally {
    await sql.end();
  }
});

test("makes a contact form from a starter, ready to place, and saves a change", async ({ page: p }) => {
  await p.goto(base);
  await expect(p.getByRole("heading", { level: 1, name: "Forms" })).toBeVisible();
  await shoot(p, "1-forms-list");
  await p.goto(`${base}/new`);
  await expect(p.locator('[data-starter="newsletter"]')).toBeVisible();
  await shoot(p, "2-new-form");
  await p.locator('[data-starter="contact"]').click();
  await expect(p).toHaveURL(new RegExp(`${base}/[0-9a-f-]{36}$`));
  formId = p.url().split("/").at(-1)!;
  // Ready to place: it sends to the owner's own address.
  await expect(p.locator("[data-form-recipients]")).not.toHaveValue("");
  await p.locator("[data-form-name]").fill("E2E Contact");
  await p.locator("[data-form-add]").click();
  const added = p.locator("[data-question]").last();
  await added.getByLabel("Question", { exact: true }).fill("Order number");
  await expect(p.locator("[data-form-preview]")).toContainText("Order number");
  await p.locator("[data-form-save]").click();
  await expect(p.getByRole("status")).toHaveText("Saved.");
  await shoot(p, "3-form-editor");
  await p.reload();
  await expect(p.locator("[data-form-name]")).toHaveValue("E2E Contact");
  await expect(p.locator("[data-question]")).toHaveCount(4);
});

test("a page shows the form, a visitor sends it, and the owner reads the response", async ({ page: p, browser }) => {
  const sql = testDb();
  let pageId = "";
  try {
    const content = pageInput.parse({
      ...newPageContent(),
      title: "E2E forms",
      slug,
      rows: [{ id: "r1", type: "row", layout: "1", columns: [{ id: "c1", blocks: [{ id: "f1", type: "form", formId }] }] }],
    });
    const [row] = await sql`insert into commerce.pages (store_id, type, slug, draft) values (${storeId}, 'page', ${slug}, ${sql.json(content as never)}) returning id`;
    pageId = String(row.id);
  } finally {
    await sql.end();
  }
  // The builder draws the form the component picked, and publishing puts it on the site.
  await p.goto(`/admin/${E2E_STORE}/pages/${pageId}`);
  await expect(p.locator(`[data-form-standin="${formId}"]`)).toBeVisible();
  await expect(p.locator(`[data-form-standin="${formId}"]`)).toContainText("Order number");
  await shoot(p, "6-builder");
  await p.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(p.locator("[data-editor-bar]").getByRole("status")).toContainText(/Published/);

  // The visitor starts typing before the page's scripts have come, as on a slow phone: what they typed is kept and sent
  // (`src/lib/typed-early.ts`). It used to be put back to empty at the send, which then stopped at the empty field (main's run 2328).
  const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const site = await visitor.newPage();
  const held: Route[] = [];
  let holding = true;
  await site.route("**/_next/static/chunks/**/*.js", (route) => (holding ? void held.push(route) : route.continue()));
  await site.goto(`/s/${E2E_STORE}/${slug}`, { waitUntil: "commit" });
  const form = site.locator("form").filter({ has: site.getByRole("textbox", { name: /order number/i }) });
  await expect(form).toBeVisible();
  await shoot(site, "7-site");
  await form.getByRole("textbox").nth(0).fill("Ada Visitor");
  await form.getByRole("textbox").nth(1).fill("ada.visitor@example.com");
  await form.getByRole("textbox").nth(2).fill("Where is my parcel?");
  await form.getByRole("textbox", { name: /order number/i }).fill("1042");
  holding = false;
  for (const route of held.splice(0)) await route.continue();
  // Sent once React has the form (a press before then is the browser's own sending, which this test is not about).
  await site.waitForFunction(() => {
    const button = document.querySelector("form button[type=submit]");
    return Boolean(button && Object.keys(button).some((key) => key.startsWith("__reactProps$")));
  });
  // People take a few seconds: a form sent at once is taken for a robot's.
  await site.waitForTimeout(2200);
  await form.getByRole("button").click();
  await expect(site.locator("p[role=status]").first()).toBeVisible();
  await visitor.close();

  await p.goto(base);
  await expect(p.getByText("1 new")).toBeVisible();
  await shoot(p, "4-forms-list-with-response");
  await p.goto(`${base}/responses/${formId}`);
  const row = p.locator("[data-response]").first();
  await expect(row).toContainText("ada.visitor@example.com");
  await row.getByRole("button").first().click();
  await expect(row).toContainText("1042");
  await shoot(p, "5-form-responses");
});

test("a Send pressed before the page's scripts come is kept, and sent once they have, never in the page's address (D1006)", async ({ page: p, browser }) => {
  const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const site = await visitor.newPage();
  const held: Route[] = [];
  let holding = true;
  await site.route("**/_next/static/chunks/**/*.js", (route) => (holding ? void held.push(route) : route.continue()));
  // Every page the visitor's tab asks for: the browser's own sending of the form would ask for this one again, the answers in its address.
  const asked: string[] = [];
  site.on("request", (request) => {
    if (request.isNavigationRequest() && request.frame() === site.mainFrame()) asked.push(request.url());
  });
  await site.goto(`/s/${E2E_STORE}/${slug}`, { waitUntil: "commit" });
  const form = site.locator("form").filter({ has: site.getByRole("textbox", { name: /order number/i }) });
  await expect(form).toBeVisible();
  await form.getByRole("textbox").nth(0).fill("Grace Visitor");
  await form.getByRole("textbox").nth(1).fill("grace.visitor@example.com");
  await form.getByRole("textbox").nth(2).fill("Has my order left?");
  await form.getByRole("textbox", { name: /order number/i }).fill("2077");
  // People take a few seconds (a form sent at once is taken for a robot's): here while the scripts are still coming.
  await site.waitForTimeout(2200);
  await form.getByRole("button").click();
  // Nothing of the page's own scripts has run: the first script kept the send, and the answers wait in their fields.
  expect(await form.evaluate((element) => Object.keys(element).some((key) => key.startsWith("__reactFiber$")))).toBe(false);
  await expect(form.getByRole("textbox", { name: /order number/i })).toHaveValue("2077");
  holding = false;
  for (const route of held.splice(0)) await route.continue();
  // Sent by the page once React has the form, without a second press.
  await expect(site.locator("p[role=status]").first()).toBeVisible();
  expect(asked).toEqual([asked[0]]);
  expect(new URL(site.url()).search).toBe("");
  await visitor.close();

  // It arrived, answers and all: a send taken for a robot's is told it worked, and dropped.
  await p.goto(`${base}/responses/${formId}`);
  const row = p.locator("[data-response]").filter({ hasText: "grace.visitor@example.com" });
  await expect(row).toBeVisible();
  await row.getByRole("button").first().click();
  await expect(row).toContainText("2077");
});

test("asks a question only when an earlier answer holds (F3)", async ({ page: p, browser }) => {
  await p.goto(`${base}/${formId}`);
  // One choice, and a question asked only when it is Order.
  await p.locator("[data-form-add]").click();
  const topic = p.locator("[data-question]").last();
  await topic.locator("select").first().selectOption("radio");
  await topic.getByLabel("Question", { exact: true }).fill("E2E topic");
  await topic.locator("textarea").first().fill("Order\nOther");
  await p.locator("[data-form-add]").click();
  const ref = p.locator("[data-question]").last();
  await ref.getByLabel("Question", { exact: true }).fill("E2E reference");
  await ref.locator("[data-question-more] summary").click();
  await ref.locator("[data-add-condition]").click();
  await ref.locator("[data-condition] select").nth(1).selectOption("is");
  await expect(ref.locator("[data-condition]").getByLabel("Order")).toBeChecked();
  await shoot(p, "8-conditions");
  await p.locator("[data-form-save]").click();
  await expect(p.getByRole("status")).toHaveText("Saved.");

  const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const site = await visitor.newPage();
  await site.goto(`/s/${E2E_STORE}/${slug}`);
  const form = site.locator("form").filter({ has: site.getByRole("textbox", { name: /order number/i }) });
  await expect(form.getByRole("radio", { name: "Order" })).toBeVisible();
  await expect(form.getByRole("textbox", { name: /E2E reference/ })).toHaveCount(0);
  await form.getByRole("radio", { name: "Order" }).check();
  await expect(form.getByRole("textbox", { name: /E2E reference/ })).toBeVisible();
  await shoot(site, "9-site-conditions");
  await form.getByRole("radio", { name: "Other" }).check();
  await expect(form.getByRole("textbox", { name: /E2E reference/ })).toHaveCount(0);
  await visitor.close();
});

test("keeps a campaign from the address the form was sent on (F6a)", async ({ page: p, browser }) => {
  await p.goto(`${base}/${formId}`);
  await p.locator("[data-form-add]").click();
  const hidden = p.locator("[data-question]").last();
  await hidden.locator("select").first().selectOption("hidden");
  await expect(hidden.locator("[data-param]")).toHaveValue("utm_campaign");
  await hidden.getByLabel("Name in the responses").fill("E2E campaign");
  await shoot(p, "12-hidden-field");
  await p.locator("[data-form-save]").click();
  await expect(p.getByRole("status")).toHaveText("Saved.");

  const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const site = await visitor.newPage();
  await site.goto(`/s/${E2E_STORE}/${slug}?utm_campaign=e2e-winter`);
  const form = site.locator("form").filter({ has: site.getByRole("textbox", { name: /order number/i }) });
  await expect(form).toBeVisible();
  // Never asked: the visitor sees no field for it.
  await expect(form.getByText("E2E campaign")).toHaveCount(0);
  await form.getByRole("textbox").nth(0).fill("Ada Campaign");
  await form.getByRole("textbox").nth(1).fill("ada.campaign@example.com");
  await form.getByRole("textbox").nth(2).fill("From the winter mail");
  await site.waitForTimeout(2200);
  await form.getByRole("button").click();
  await expect(site.locator("p[role=status]").first()).toBeVisible();
  await visitor.close();

  await p.goto(`${base}/responses/${formId}`);
  const row = p.locator("[data-response]").filter({ hasText: "ada.campaign@example.com" });
  await row.getByRole("button").first().click();
  await expect(row).toContainText("E2E campaign");
  await expect(row).toContainText("e2e-winter");
  await shoot(p, "13-hidden-response");
});

test("asks for a file, drawing a picture again in the browser and refusing a program (F6b)", async ({ page: p, browser }) => {
  await p.goto(`${base}/${formId}`);
  await p.locator("[data-form-add]").click();
  const file = p.locator("[data-question]").last();
  await file.locator("select").first().selectOption("file");
  await file.getByLabel("Question", { exact: true }).fill("E2E photo");
  await shoot(p, "14-file-question");
  await p.locator("[data-form-save]").click();
  await expect(p.getByRole("status")).toHaveText("Saved.");

  const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const site = await visitor.newPage();
  await site.goto(`/s/${E2E_STORE}/${slug}`);
  const form = site.locator("form").filter({ has: site.getByRole("textbox", { name: /order number/i }) });
  await expect(form.locator("[data-file-input]")).toHaveCount(1);
  // A program is refused at once, in the visitor's language (the store's is Norwegian).
  await form.locator("[data-file-input]").setInputFiles({ name: "setup.exe", mimeType: "application/octet-stream", buffer: Buffer.from("MZ") });
  await expect(form.getByText(/kan ikke tas imot/)).toBeVisible();
  // A picture (a PNG, drawn again as a WebP) is taken.
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGM4YaOBFTEMLQkAdntLARs7+acAAAAASUVORK5CYII=", "base64");
  await form.locator("[data-file-input]").setInputFiles({ name: "IMG_0042.png", mimeType: "image/png", buffer: png });
  await expect(form.locator("[data-file-chosen]")).toContainText(/IMG_0042\.(webp|jpg)/);
  await shoot(site, "15-site-file");
  // Storing and downloading need the private bucket, which this build has not: src/server/forms-admin.int.test.ts sends a file to an
  // in-memory one, and downloads it as staff.
  await form.locator("[data-file-chosen] button").click();
  await expect(form.locator("[data-file-chosen]")).toHaveCount(0);
  await visitor.close();
});

test("asks for a payment with one of the store's products (F6c)", async ({ page: p }) => {
  await p.goto(`${base}/${formId}`);
  const card = p.locator("[data-form-payment]");
  await expect(card).toBeVisible();
  // Found by its name, chosen, saved, and still chosen after a reload; No payment takes it off again.
  await card.locator("[data-payment-query]").fill("Keramikkopp");
  await card.getByRole("button", { name: "Search" }).click();
  await card.locator("[data-payment-results] button").first().click();
  await expect(card.locator("[data-payment-chosen]")).toContainText("Keramikkopp");
  await shoot(p, "17-payment");
  await p.locator("[data-form-save]").click();
  await expect(p.getByRole("status")).toHaveText("Saved.");
  await p.reload();
  await expect(p.locator("[data-payment-chosen]")).toContainText("Keramikkopp");
  await p.locator("[data-payment-chosen]").getByRole("button", { name: "No payment" }).click();
  await p.locator("[data-form-save]").click();
  await expect(p.getByRole("status")).toHaveText("Saved.");
  await p.reload();
  await expect(p.locator("[data-payment-chosen]")).toHaveCount(0);
});

test("saves a form as a template and starts a new form from it (F4)", async ({ page: p }) => {
  await p.goto(`${base}/${formId}`);
  const card = p.locator("[data-save-template]");
  await card.locator("summary").click();
  await card.locator("[data-template-name]").fill("E2E Contact template");
  await shoot(p, "10-save-as-template");
  await card.locator("[data-template-save]").click();
  await expect(card.getByRole("status")).toHaveText("Saved. It is under New form.");

  await p.goto(`${base}/new`);
  const mine = p.getByRole("button", { name: /E2E Contact template/ });
  await expect(mine).toBeVisible();
  // Kaizena Flow's starters are still offered beside the owner's own.
  await expect(p.locator('[data-starter="contact"]')).toBeVisible();
  await shoot(p, "11-new-form-templates");
  await mine.click();
  await expect(p).toHaveURL(new RegExp(`${base}/[0-9a-f-]{36}$`));
  expect(p.url()).not.toContain(formId);
  await expect(p.locator("[data-form-name]")).toHaveValue("E2E Contact template");
  // It asks what the form asked (F6a and F6b added a hidden field and a file), and sends to the owner's own address, ready to place.
  await expect(p.locator("[data-question]")).toHaveCount(8);
  await expect(p.locator("[data-form-recipients]")).not.toHaveValue("");
  await p.locator("[data-form-name]").fill("E2E From template");
  await p.locator("[data-form-save]").click();
  await expect(p.getByRole("status").first()).toHaveText("Saved.");
});

test("draws the form's fields in the owner's style, with labels that move above the field (D878)", async ({ page: p, browser }) => {
  const sql = testDb();
  let pageId = "";
  try {
    const [row] = await sql`select id from commerce.pages where store_id = ${storeId} and slug = ${slug}`;
    pageId = String(row.id);
  } finally {
    await sql.end();
  }
  await p.goto(`/admin/${E2E_STORE}/pages/${pageId}`);
  // A component's settings open with a double-click; the fields' look is under Design.
  await p.locator(`[data-form-standin="${formId}"]`).dblclick();
  await p.locator("[data-settings-panel]").getByRole("tab", { name: "Design" }).click();
  const panel = p.locator("[data-field-style]");
  await expect(panel).toBeVisible();
  // Homer's two choices; the animation's own settings open a step away.
  await panel.getByText("Animated", { exact: true }).click();
  await panel.getByText("Filled", { exact: true }).click();
  await panel.locator("[data-motion-settings] summary").click();
  await expect(panel.locator("[data-motion-settings]")).toContainText("Crossfade");
  await expect(p.locator(`[data-form-standin="${formId}"] form[data-kf-labels="animated"][data-kf-look="filled"]`)).toBeVisible();
  await shoot(p, "18-field-style-panel");
  await p.getByRole("button", { name: "Done" }).click();
  await p.getByRole("button", { name: /^Publish/ }).first().click();
  await expect(p.locator("[data-editor-bar]").getByRole("status")).toContainText(/Published/);

  const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const site = await visitor.newPage();
  await site.goto(`/s/${E2E_STORE}/${slug}`);
  const form = site.locator('form[data-kf-labels="animated"]');
  await expect(form).toBeVisible();
  const field = form.getByRole("textbox", { name: /order number/i });
  const label = form.locator(".kf-float").filter({ hasText: /^Order number/ });
  // At rest the label is the size of the field's text, where its placeholder would be; clicked into, it moves above, smaller and in capitals.
  await expect(label).toHaveCSS("font-size", "16px");
  await shoot(site, "19-site-labels-resting");
  await field.click();
  await expect(label).toHaveCSS("font-size", "11px");
  await expect(label.locator(".kf-up")).toHaveCSS("opacity", "1");
  await expect(label.locator(".kf-up")).toHaveCSS("text-transform", "uppercase");
  // It stays above once the field holds an answer.
  await field.fill("1042");
  await form.getByRole("textbox").first().click();
  await expect(label).toHaveCSS("font-size", "11px");
  // The first field's label is moving as it takes focus: let it arrive before the picture.
  await site.waitForTimeout(400);
  await shoot(site, "20-site-labels-moved");
  await visitor.close();
});
