import { chromium } from "@playwright/test";
const [id, out] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
const context = await browser.newContext({ storageState: "e2e/.auth/owner.json", viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });
const page = await context.newPage();
await page.goto(`http://localhost:3000/admin/e2e-shop/pages/${id}`);
const block = page.locator('[data-builder-item="block"]').filter({ hasText: "Show the details" }).first();
for (let i = 0; i < 20; i++) {
  await block.hover();
  await block.locator(":scope > [data-builder-tools]").getByRole("button", { name: /^Settings/ }).first().click().catch(() => {});
  if (await page.getByRole("tab", { name: "Motion" }).isVisible()) break;
  await page.waitForTimeout(500);
}
await page.getByRole("tab", { name: "Motion" }).click();
const section = page.locator("[data-interactions]");
await section.scrollIntoViewIfNeeded();
await page.waitForTimeout(500);
await section.evaluate((el) => el.scrollIntoView({ block: "start" }));
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/6-builder-when-clicked.png` });
// Lisa's fold: looks and states, on a plan card.
await page.keyboard.press("Escape");
const card = page.locator('[data-builder-item="column"]').filter({ hasText: "Growth" }).first();
for (let i = 0; i < 20; i++) {
  await card.locator('[data-builder-item="block"]').first().hover();
  await card.locator(":scope > [data-builder-tools]").getByRole("button", { name: /^Settings/ }).first().click().catch(() => {});
  if (await page.getByRole("tab", { name: "Motion" }).isVisible()) break;
  await page.waitForTimeout(500);
}
await page.getByRole("tab", { name: "Motion" }).click();
const fold = page.locator('[data-fold="states"] > button');
if ((await fold.getAttribute("aria-expanded")) !== "true") await fold.click();
await page.locator('[data-fold="states"]').evaluate((el) => el.scrollIntoView({ block: "start" }));
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/7-builder-looks.png` });
await browser.close();
