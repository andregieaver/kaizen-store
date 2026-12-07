import { expect, test, type Page } from "@playwright/test";

import { ADMIN_PAGES_CACHE } from "../../src/lib/admin-offline";
import { E2E_STORE, OWNER } from "./accounts";

/**
 * Reading the admin offline (D946): a page the owner opened online opens again with no connection, from the copy the admin's service
 * worker kept, under the line that says so and with no form sent; a page never opened gets the offline page, which lists what was saved;
 * signing out forgets every copy. The worker's rules in full are in src/lib/admin-sw.test.ts.
 */

test.use({ storageState: OWNER.state });

const PRODUCTS = `/admin/${E2E_STORE}/products`;
const ORDERS = `/admin/${E2E_STORE}/orders`;

/** The addresses of the copies kept on this device. */
async function copies(page: Page): Promise<string[]> {
  try {
    return await page.evaluate(async (name) => {
      const cache = await caches.open(name);
      return (await cache.keys()).map((request) => new URL(request.url).pathname);
    }, ADMIN_PAGES_CACHE);
  } catch {
    return []; // asked while a page was loading: the poll asks again
  }
}

test("a page opened online reads offline from its copy, a page never opened lists what was saved, and signing out forgets them", async ({ page, context }) => {
  await page.goto(ORDERS);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  // The first load came before the worker; the next passes through it and is kept as loaded.
  await page.goto(PRODUCTS);
  await expect.poll(() => copies(page), { timeout: 15_000 }).toContain(PRODUCTS);
  // A page reached inside the admin, with no page load, is kept a few seconds after it opens.
  await page.waitForLoadState("networkidle");
  let loads = 0;
  page.on("request", (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) loads += 1;
  });
  await page.locator(`a[href="${ORDERS}"]`).first().click();
  await expect(page).toHaveURL(ORDERS);
  await expect.poll(() => copies(page), { timeout: 15_000 }).toContain(ORDERS);
  expect(loads).toBe(0);

  await context.setOffline(true);
  await page.goto(PRODUCTS);
  const line = page.locator("[data-offline-banner]");
  await expect(line).toContainText("You are offline. Changes are off until you are back online. Saved on this device at");
  await expect(page.locator("html")).toHaveAttribute("data-offline", "");
  // No form is sent while the page is a copy: a submit is stopped before React or the browser sees it.
  const sent = await page.evaluate(() => {
    const form = document.createElement("form");
    form.method = "post";
    form.action = "/admin/nowhere";
    form.appendChild(Object.assign(document.createElement("button"), { type: "submit" }));
    document.body.appendChild(form);
    let reached = false;
    form.addEventListener("submit", () => (reached = true));
    form.requestSubmit();
    return reached;
  });
  expect(sent).toBe(false);

  await page.goto(`/admin/${E2E_STORE}/customers`);
  await expect(page.getByRole("heading", { name: /Saved on this device/ })).toBeVisible();
  await expect(page.locator(`a[href="${PRODUCTS}"]`)).toBeVisible();
  await expect(page.locator(`a[href="${ORDERS}"]`)).toBeVisible();

  await context.setOffline(false);
  await page.goto(PRODUCTS);
  await expect(line).toHaveCount(0);
  await page.goto("/admin/sign-in");
  await expect.poll(() => copies(page)).toEqual([]);
});
