import { expect, test, type Page } from "@playwright/test";

import { testDb, testStore } from "./db";

/**
 * A box a shopper ticks before the store's scripts have arrived is heard once they have (`src/lib/early-press.ts`). The cart's gift
 * box (D173) is drawn on the server; with every script of the page held back it is ticked, and once the scripts come its To, From and
 * message open and the cart keeps it as a gift. Before the store's first script kept such a press, React 19 took the box over ticked
 * and never heard the tick: the message never opened and the cart was no gift (as in the admin, `signed-in/early-press.spec.ts`).
 */

let store = { slug: "", id: "" };

test.beforeAll(async () => {
  // Several countries (D178), so the cart keeps its market in its address, as in `gift.spec.ts`.
  store = await testStore("tidlig-gave", ["countries"]);
  const sql = testDb();
  try {
    await sql`
      insert into commerce.order_settings (store_id, gift_messages) values (${store.id}, true)
      on conflict (store_id) do update set gift_messages = true`;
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

async function isGift(): Promise<boolean | undefined> {
  const sql = testDb();
  try {
    const [row] = await sql<{ is_gift: boolean }[]>`select is_gift from commerce.carts where store_id = ${store.id} order by created_at desc limit 1`;
    return row?.is_gift;
  } finally {
    await sql.end();
  }
}

test("a gift box ticked before the cart's scripts arrive opens its message once they have, and the cart keeps it", async ({ page }) => {
  await page.goto(`/s/${store.slug}/no/p/demo-notatbok`);
  await page.getByRole("button", { name: "Legg i handlekurven", disabled: false }).first().click();
  await expect(page.getByRole("link", { name: /Handlekurv \(1\)/ })).toBeVisible();

  const release = await holdScripts(page);
  await page.goto(`/s/${store.slug}/no/cart`, { waitUntil: "domcontentloaded" });
  const tick = page.getByRole("checkbox", { name: "Dette er en gave" });
  await expect(tick).toBeVisible({ timeout: 30_000 });
  // Ticked by its words, as a shopper does: the label hands the press to the box.
  await page.locator("label", { hasText: "Dette er en gave" }).click();
  await expect(tick).toBeChecked();
  // Nothing of the page's own scripts has run: the tick shows in the page and waits there.
  expect(await tick.evaluate((box) => Object.keys(box).some((key) => key.startsWith("__reactFiber$")))).toBe(false);

  const saved = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === `/s/${store.slug}/no/cart`);
  await release();
  await saved;
  await expect(page.getByLabel("Melding", { exact: true })).toBeVisible();
  await expect(tick).toBeChecked();
  expect(await isGift()).toBe(true);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the product bar's variant picker tapped before the page's scripts arrive opens once they have", async ({ page }) => {
    const release = await holdScripts(page);
    await page.goto("/s/demo/no/p/demo-notatbok", { waitUntil: "domcontentloaded" });
    // One bar, drawn in the product's part and moved (the same element) to the end of the body once the page has hydrated.
    const bar = page.locator("[data-product-bar]");
    const choose = bar.getByRole("combobox", { name: "Velg variant" });
    await expect(choose).toBeVisible({ timeout: 30_000 });
    await choose.click();
    // Nothing of the page's own scripts has run: the tap waits in the page, and nothing opened.
    expect(await choose.evaluate((box) => Object.keys(box).some((key) => key.startsWith("__reactFiber$")))).toBe(false);
    await expect(bar.getByRole("listbox")).toHaveCount(0);

    await release();
    await expect(page.locator("body > [data-product-bar]")).toHaveCount(1);
    await expect(choose).toHaveAttribute("aria-expanded", "true");
    const lined = bar.getByRole("option", { name: /Linjert/ });
    await expect(lined).toBeVisible();
    await lined.click();
    await expect(choose).toContainText("Linjert");
    await expect(choose).toHaveAttribute("aria-expanded", "false");
  });

  test("a press held on the bar's variant picker while the page takes it over opens it when let go", async ({ page }) => {
    const release = await holdScripts(page);
    await page.goto("/s/demo/no/p/demo-notatbok", { waitUntil: "domcontentloaded" });
    const bar = page.locator("[data-product-bar]");
    const choose = bar.getByRole("combobox", { name: "Velg variant" });
    await expect(choose).toBeVisible({ timeout: 30_000 });
    const box = (await choose.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();

    // The page takes the bar over under the held press; the bar waits for the press to end before it moves to the end of the body:
    // moved in between, the browser gives the click to what holds both places, never to the picker.
    await release();
    await expect.poll(() => choose.evaluate((el) => Object.keys(el).some((key) => key.startsWith("__reactFiber$"))), { timeout: 30_000 }).toBe(true);
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await expect(page.locator("body > [data-product-bar]")).toHaveCount(0);

    await page.mouse.up();
    await expect(choose).toHaveAttribute("aria-expanded", "true");
    await expect(bar.getByRole("option", { name: /Linjert/ })).toBeVisible();
    await expect(page.locator("body > [data-product-bar]")).toHaveCount(1);
  });
});
