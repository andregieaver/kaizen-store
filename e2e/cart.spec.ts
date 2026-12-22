import { expect, test, type Locator, type Page } from "@playwright/test";

import { testDb, testStore } from "./db";

/**
 * Goes to the cart by its link and waits until it is ready for the shopper's hand. Entering the cart from another page loads it afresh
 * once (PayRouteGuard, wave 1 1e), and until the cart's script has taken over (a line's Update button is drawn only before it,
 * CartQuantity) a change typed or pressed there can be lost: WebKit kept a quantity at 1 and a removed line in the cart so (CI #983,
 * and here 1 run in 5 before this wait, 10 in 10 after).
 */
async function openCart(page: Page, link: Locator) {
  const reloaded = page.waitForEvent("load");
  await link.click();
  await expect(page).toHaveURL(/\/cart$/);
  await reloaded;
  await expect(page.getByRole("button", { name: /Fjern/ }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Oppdater" })).toHaveCount(0);
}

test("on a wide screen the header's cart link loads the cart page at once, and nothing fetches it ahead", async ({ page }) => {
  const seen: { url: string; rsc: boolean; doc: boolean }[] = [];
  page.on("request", (request) => {
    const url = request.url();
    seen.push({ url, rsc: request.headers()["rsc"] === "1" || url.includes("_rsc="), doc: request.resourceType() === "document" });
  });
  const isCart = (entry: { url: string }) => new URL(entry.url).pathname.endsWith("/cart");
  await page.goto("/s/demo/no/p/demo-keramikkopp");
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(2000);
  expect(seen.filter(isCart)).toHaveLength(0);
  seen.length = 0;
  await page.locator("header").getByRole("link", { name: /handlekurv/i }).first().click();
  await page.waitForURL(/\/cart$/);
  expect(seen.filter((entry) => entry.doc && isCart(entry))).toHaveLength(1);
  expect(seen.filter((entry) => entry.rsc && isCart(entry))).toHaveLength(0);
});

test("a store page served as a static file shows one visitor's cart to that visitor only", async ({ page, browser }) => {
  // The front page is one file for everyone (bloat review step 2.4): the count is asked by each browser for itself.
  await page.goto("/s/demo/no/p/demo-handlenett");
  await page.getByRole("button", { name: "Legg i handlekurven" }).first().click();
  await expect(page.getByRole("link", { name: "Handlekurv (1)" }).first()).toBeAttached();
  await page.goto("/s/demo/no");
  await expect(page.getByRole("link", { name: "Handlekurv (1)" }).first()).toBeAttached();

  const other = await browser.newContext();
  try {
    const stranger = await other.newPage();
    const response = await stranger.goto("/s/demo/no");
    expect(response?.headers()["x-nextjs-cache"]).toBe("HIT");
    await stranger.waitForLoadState("networkidle");
    await expect(stranger.getByRole("link", { name: "Handlekurv", exact: true }).first()).toBeAttached();
    await expect(stranger.getByRole("link", { name: /Handlekurv \(\d+\)/ })).toHaveCount(0);
    // The marker says only yes; the cart's id stays out of the page's reach (D14).
    const cookies = await page.context().cookies();
    expect(cookies.find((c) => c.name.startsWith("kaizen_mine_"))).toMatchObject({ value: "1", httpOnly: false });
    expect(cookies.find((c) => c.name.startsWith("cart_"))).toMatchObject({ httpOnly: true });
  } finally {
    await other.close();
  }
});

test("add to cart, change quantity within stock, and remove", async ({ page }) => {
  await page.goto("/s/demo/no/p/demo-keramikkopp");

  // The variants are one dropdown with their pictures, stock and prices.
  const variants = page.getByRole("region", { name: "Varianter" });
  const choose = variants.getByRole("combobox", { name: "Velg variant" });
  await choose.click();
  const black = variants.getByRole("option", { name: /Farge: Svart/ });
  await expect(black.locator("img")).toHaveAttribute("src", "/demo/mug-black.svg");
  await black.click();
  await expect(choose).toContainText("Farge: Svart");
  await expect(variants.getByRole("listbox")).toBeHidden();
  // Pressed from the keyboard, the button keeps the focus once added (PSI 2026-10-24, ACC-02): it is disabled while the cart is
  // asked, and the browser would otherwise leave the focus on the page itself.
  const add = variants.getByRole("button", { name: "Legg i handlekurven" });
  await add.focus();
  await page.keyboard.press("Enter");
  await expect(variants.getByRole("status")).toContainText("Lagt i handlekurven.");
  await expect(page.getByRole("link", { name: "Handlekurv (1)" })).toBeVisible();
  await expect(add).toBeFocused();

  await openCart(page, variants.getByRole("link", { name: "Gå til handlekurven" }));
  await expect(page).toHaveURL("/s/demo/no/cart");
  await expect(page.getByRole("heading", { level: 1, name: "Handlekurv" })).toBeVisible();
  await expect(page.getByText("Farge: Svart").filter({ visible: true })).toBeVisible();

  // Only 3 black mugs are in stock: asking for 5 settles on 3.
  await page.getByRole("spinbutton", { name: /^Antall/ }).fill("5");
  await page.getByRole("spinbutton", { name: /^Antall/ }).press("Enter");
  await expect(page.getByRole("spinbutton", { name: /^Antall/ })).toHaveValue("3");
  await expect(page.getByRole("link", { name: "Handlekurv (3)" })).toBeVisible();
  await expect(page.getByRole("complementary")).toContainText("747,00");
  // Shipping and total are shown before checkout; the demo store takes no payments.
  const summary = page.getByRole("complementary");
  await expect(summary).toContainText("Frakt");
  await expect(summary).toContainText("99,00");
  await expect(summary).toContainText("846,00");
  await expect(summary).toContainText("Denne butikken tar ikke imot betaling ennå.");

  await page.getByRole("button", { name: /Fjern/ }).click();
  await expect(page.getByText("Handlekurven er tom.")).toBeVisible();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 800 }, hasTouch: true });

  test("the cart slides out over the page, changes there, and closes back to it", async ({ page }) => {
    await page.goto("/s/demo/se/p/demo-notatbok");
    await page.getByRole("button", { name: "Lägg i varukorgen", disabled: false }).first().click();
    await expect(page.getByRole("status").filter({ hasText: "Tillagd i varukorgen." }).first()).toBeVisible();

    await page.locator("header").getByRole("link", { name: /Varukorg/ }).click();
    const drawer = page.getByRole("dialog", { name: "Varukorg" });
    await expect(drawer).toBeVisible();
    await expect(page).toHaveURL("/s/demo/se/cart");
    // The product page stays under it.
    await expect(page.getByRole("heading", { level: 1, name: "Demo: Anteckningsbok A5" })).toBeAttached();

    await drawer.getByRole("spinbutton", { name: /^Antal/ }).fill("2");
    await drawer.getByRole("spinbutton", { name: /^Antal/ }).press("Enter");
    await expect(drawer.getByRole("spinbutton", { name: /^Antal/ })).toHaveValue("2");
    await expect(drawer).toBeVisible();

    await drawer.getByRole("button", { name: "Stäng varukorgen" }).click();
    await expect(drawer).toBeHidden();
    await expect(page).toHaveURL("/s/demo/se/p/demo-notatbok");

    // Opened by its address, the cart is its own page: in a new tab with the same cart, as closing went back in history and WebKit may
    // still be finishing that navigation when the next one starts (CI run 782).
    const direct = await page.context().newPage();
    await direct.goto("/s/demo/se/cart");
    await expect(direct.getByRole("heading", { level: 1, name: "Varukorg" })).toBeVisible();
    await expect(direct.getByRole("dialog", { name: "Varukorg" })).toHaveCount(0);
  });
});

test.describe("on a phone, Add to cart", () => {
  test.use({ viewport: { width: 390, height: 800 }, hasTouch: true });

  test("one Add to cart is one small request", async ({ page }) => {
    // The first add makes the cart and sets its cookies, and Next empties the router's cache after an action that sets a cookie: the cart is
    // made first, so the add measured is a shopper's usual one.
    await page.goto("/s/demo/no/p/demo-keramikkopp");
    const variants = page.getByRole("region", { name: "Varianter" });
    await variants.getByRole("button", { name: "Legg i handlekurven" }).first().click();
    await expect(variants.getByRole("status").first()).toContainText("Lagt i handlekurven.");
    await page.reload();
    await expect(page.locator("header").getByRole("link", { name: "Handlekurv (1)" })).toBeVisible();
    await page.waitForTimeout(3000);
    const seen: { url: string; method: string; headers: Record<string, string> }[] = [];
    page.on("request", (request) => seen.push({ url: request.url(), method: request.method(), headers: request.headers() }));
    // The action's answer is a stream the browser does not keep: read it on its way.
    let body = "";
    await page.route("**/s/demo/no/p/demo-keramikkopp", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      const response = await route.fetch();
      body = await response.text();
      await route.fulfill({ response, body });
    });
    await variants.getByRole("button", { name: "Legg i handlekurven" }).first().click();
    await expect.poll(() => body).not.toBe("");
    await page.waitForTimeout(3000);
    // The action answers the count (bloat review step 2.4); the page is not drawn again, and nothing is fetched ahead. The one script
    // file an add may load is the flight into the bag (D964, `fly-to-cart.ts`), a static file the browser keeps.
    const scripts = seen.filter((r) => new URL(r.url).pathname.startsWith("/_next/static/"));
    expect(scripts.length).toBeLessThanOrEqual(1);
    expect(seen.filter((r) => !scripts.includes(r)).map((r) => `${r.method} ${new URL(r.url).pathname}`)).toEqual(["POST /s/demo/no/p/demo-keramikkopp"]);
    expect(seen.filter((r) => r.headers["next-router-prefetch"] || r.headers["rsc"])).toHaveLength(0);
    expect(body.length).toBeLessThan(5000);
    expect(body).toContain('"count":2');
    await expect(page.locator("header").getByRole("link", { name: "Handlekurv (2)" })).toBeVisible();
  });
});

test("an add on a page with a free-shipping note draws the note again", async ({ page }) => {
  const { slug, id } = await testStore("redraw");
  const sql = testDb();
  try {
    const content = {
      title: "produkt",
      slug: "produkt",
      thumbnail: null,
      seo: { title: "", description: "" },
      searchEngines: true,
      aiAssistants: true,
      categories: [],
      tags: [],
      rows: [
        {
          id: "row",
          type: "row",
          layout: "1",
          columns: [
            {
              id: "column",
              blocks: [
                { id: "title", type: "product", part: "title" },
                { id: "free", type: "product", part: "free_shipping" },
                { id: "buy", type: "product", part: "buy" },
              ],
            },
          ],
        },
      ],
    };
    const [layout] = await sql`
      insert into commerce.pages (store_id, type, slug, draft, published, published_at)
      values (${id}, 'product_layout', 'produkt', ${sql.json(content)}, ${sql.json(content)}, now()) returning id`;
    await sql`update commerce.stores set product_layout_id = ${layout.id} where id = ${id}`;
  } finally {
    await sql.end();
  }
  await page.goto(`/s/${slug}/p/demo-handlenett`);
  const note = page.locator('[data-shop-note="free_shipping"]');
  const before = (await note.textContent()) ?? "";
  expect(before).not.toBe("");
  await page.getByRole("button", { name: "Legg i handlekurven" }).first().click();
  // The form says the page draws the cart (`redraw`), so the note follows the cart.
  await expect(note).toContainText("til for fri frakt");
  await expect(note).not.toHaveText(before);
  await expect(page.getByRole("link", { name: "Handlekurv (1)" }).first()).toBeAttached();
});

/** Counts the copies that fly into the bag (D964, `fly-to-cart.ts`): a hidden, fixed element added to the page's body. */
const countFlights = (page: Page) =>
  page.evaluate(() => {
    const seen = window as unknown as { flights: number };
    seen.flights = 0;
    new MutationObserver((changes) => {
      for (const change of changes)
        for (const node of change.addedNodes) if (node instanceof HTMLElement && node.style.position === "fixed" && node.getAttribute("aria-hidden") === "true") seen.flights++;
    }).observe(document.body, { childList: true });
  });
const flights = (page: Page) => page.evaluate(() => (window as unknown as { flights: number }).flights);
const flying = (page: Page) => page.evaluate(() => [...document.body.children].filter((e) => e instanceof HTMLElement && e.style.position === "fixed" && e.getAttribute("aria-hidden") === "true").length);

test("an added product flies into the bag, and lands; not for less motion, nor where the store turns it off", async ({ page }) => {
  await page.goto("/s/demo/no/p/demo-handlenett");
  await expect(page.locator("header [data-cart-link]").first()).toBeAttached();
  await countFlights(page);
  await page.getByRole("button", { name: "Legg i handlekurven", disabled: false }).first().click();
  await expect.poll(() => flights(page)).toBe(1);
  // Gone once it lands.
  await expect.poll(() => flying(page)).toBe(0);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await countFlights(page);
  await page.getByRole("button", { name: "Legg i handlekurven", disabled: false }).first().click();
  await expect(page.getByRole("link", { name: /Handlekurv \(2\)/ }).first()).toBeAttached();
  await page.waitForTimeout(500);
  expect(await flights(page)).toBe(0);

  const slug = `still-cart-${Date.now()}`;
  const sql = testDb();
  try {
    const [request] = await sql`
      insert into commerce.access_requests (email, name, store_name)
      values (${`${slug}@example.com`}, 'Kari', 'Kari') returning id`;
    await sql`select commerce.approve_access_request(${request.id}, ${slug}, 'Karis Kopper', null)`;
    await sql`update commerce.stores set fly_to_cart = false where slug = ${slug}`;
  } finally {
    await sql.end();
  }
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(`/s/${slug}/no/p/demo-handlenett`);
  await expect(page.locator("header").getByRole("link", { name: /handlekurv/i }).first()).toBeAttached();
  await expect(page.locator("[data-cart-link]")).toHaveCount(0);
  await countFlights(page);
  await page.getByRole("button", { name: "Legg i handlekurven", disabled: false }).first().click();
  await expect(page.getByRole("link", { name: "Handlekurv (1)" }).first()).toBeAttached();
  await page.waitForTimeout(500);
  expect(await flights(page)).toBe(0);
});

test.describe("on a phone, in a store that opens the cart on adding", () => {
  test.use({ viewport: { width: 360, height: 760 }, hasTouch: true });

  test("adding opens the cart over everything, and it stays on top when the shopper comes back to it", async ({ page }) => {
    const slug = `open-cart-${Date.now()}`;
    const sql = testDb();
    try {
      const [request] = await sql`
        insert into commerce.access_requests (email, name, store_name)
        values (${`${slug}@example.com`}, 'Kari', 'Kari') returning id`;
      await sql`select commerce.approve_access_request(${request.id}, ${slug}, 'Karis Kopper', null)`;
      await sql`update commerce.stores set open_cart_on_add = true where slug = ${slug}`;
    } finally {
      await sql.end();
    }
    const drawer = page.getByRole("dialog", { name: "Handlekurv" });
    /** The drawer is in the top layer: what is at its top is its own, not the store's header. */
    const onTop = () =>
      page.evaluate(() => {
        const dialog = document.querySelector("dialog[open]");
        return Boolean(dialog?.matches(":modal") && dialog.contains(document.elementFromPoint(window.innerWidth - 20, 20)));
      });
    /** Nothing in it reaches past the screen's right edge. */
    const overflowing = () =>
      page.evaluate(() =>
        [...document.querySelectorAll("dialog[open] *")].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).length,
      );

    await page.goto(`/s/${slug}/no/p/demo-handlenett`);
    await page.getByRole("button", { name: "Legg i handlekurven", disabled: false }).first().click();
    await expect(drawer).toBeVisible();
    await expect(page).toHaveURL(`/s/${slug}/cart`);
    await expect.poll(onTop).toBe(true);
    await expect.poll(overflowing).toBe(0);

    // Out through a link in it and back again: still on top.
    await drawer.getByRole("link", { name: "Demo: Handlenett i lerret" }).click();
    await expect(page).toHaveURL(`/s/${slug}/p/demo-handlenett`);
    await page.goBack();
    await expect(drawer).toBeVisible();
    await expect.poll(onTop).toBe(true);
  });
});

test("out-of-stock variants cannot be added", async ({ page }) => {
  await page.goto("/s/demo/se/p/demo-bordlampe");
  await expect(page.getByRole("button", { name: "Lägg i varukorgen" })).toBeDisabled();
});

test("each market has its own cart", async ({ page }) => {
  await page.goto("/s/demo/dk/p/demo-handlenett");
  await page.getByRole("button", { name: "Læg i kurven" }).click();
  await expect(page.getByRole("link", { name: "Kurv (1)" })).toBeVisible();

  await page.goto("/s/demo/se");
  await expect(page.getByRole("link", { name: "Varukorg", exact: true })).toBeVisible();

  await page.goto("/s/demo/dk/cart");
  await expect(page.getByRole("complementary")).toContainText("149,00");
  await expect(page.getByRole("complementary")).toContainText("inkl. moms");
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("product details are plain HTML", async ({ page }) => {
    await page.goto("/s/demo/no/p/demo-notatbok");
    await expect(page.getByRole("heading", { level: 1, name: "Demo: Notatbok A5" })).toBeVisible();
    await expect(page.getByText("129,00").first()).toBeVisible();
    await expect(page.getByText("Kaizena Flow Demo AS, Storgata 1")).toBeVisible();
  });
});

test("the checkout page sends shoppers without an order waiting for payment back to the cart", async ({ page }) => {
  await page.goto("/s/demo/no/checkout");
  await expect(page).toHaveURL("/s/demo/no/cart");
});

test("a download needs no stock or shipping", async ({ page }) => {
  // A digital product in the demo store, as the editor saves one (D24).
  const handle = `e2e-e-bok-${Date.now().toString(36)}`;
  const db = testDb();
  try {
    await db.begin(async (tx) => {
      const [store] = await tx`select id from commerce.stores where slug = 'demo'`;
      const [product] = await tx`
        insert into commerce.products (store_id, handle, tax_code, delivery, download_limit, download_days)
        values (${store.id}, ${handle}, 'txcd_10302000', 'digital', 5, 30) returning id`;
      await tx`
        insert into commerce.product_translations (store_id, product_id, locale, title, description, safety_information)
        values (${store.id}, ${product.id}, 'nb-NO', 'Demo: E-bok', 'En bok å laste ned.', '')`;
      await tx`
        insert into commerce.product_media (store_id, product_id, url, position)
        values (${store.id}, ${product.id}, '/demo/notebook.svg', 0)`;
      const [variant] = await tx`
        insert into commerce.product_variants (store_id, product_id, sku, options, delivery)
        values (${store.id}, ${product.id}, ${handle.toUpperCase()}, '{}', 'digital') returning id`;
      await tx`select commerce.set_price(${variant.id}, 'NO', 9900)`;
      await tx`
        insert into commerce.product_files (store_id, product_id, name, path, size_bytes, content_type)
        values (${store.id}, ${product.id}, 'E-bok.pdf', ${`${store.id}/${handle}/e-bok.pdf`}, 1000, 'application/pdf')`;
      await tx`update commerce.products set status = 'active' where id = ${product.id}`;
    });
  } finally {
    await db.end();
  }

  await page.goto(`/s/demo/no/p/${handle}`);
  await expect(page.getByText("Leveres digitalt etter betaling")).toBeVisible();
  await expect(page.getByText("Nedlastinger har ikke angrerett")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sikkerhet og produsent" })).toHaveCount(0);
  const offer = page.locator('script[type="application/ld+json"]');
  const product = (await offer.allTextContents()).map((t) => JSON.parse(t)).find((d) => JSON.stringify(d).includes(handle));
  expect(JSON.stringify(product)).not.toContain("shippingDetails");

  await page.getByRole("button", { name: "Legg i handlekurven" }).click();
  await openCart(page, page.getByRole("link", { name: "Gå til handlekurven" }));
  await expect(page.getByText("Digital nedlasting").filter({ visible: true })).toBeVisible();
  const summary = page.getByRole("complementary");
  await expect(summary).toContainText("99,00");
  await expect(summary).not.toContainText("Frakt");
  await page.getByRole("button", { name: /Fjern/ }).click();
  await expect(page.getByText("Handlekurven er tom.")).toBeVisible();
});

test("a shopper subscribes from the product page and sees the terms in the cart", async ({ page }) => {
  // A product with two purchase options in the demo store, as the editor saves one (D25).
  const handle = `e2e-kaffe-${Date.now().toString(36)}`;
  const db = testDb();
  try {
    await db.begin(async (tx) => {
      const [store] = await tx`select id from commerce.stores where slug = 'demo'`;
      // Purchase options are offered while Subscriptions is on (D178), as an owner switches it under Features.
      await tx`update commerce.stores set features = array_append(features, 'subscriptions') where id = ${store.id} and not 'subscriptions' = any (features)`;
      const [maker] = await tx`select id from commerce.economic_operators where store_id = ${store.id} and country = 'SE'`;
      const [product] = await tx`
        insert into commerce.products (store_id, handle, tax_code, manufacturer_id)
        values (${store.id}, ${handle}, 'txcd_99999999', ${maker.id}) returning id`;
      await tx`
        insert into commerce.product_translations (store_id, product_id, locale, title, description, safety_information)
        values (${store.id}, ${product.id}, 'nb-NO', 'Demo: Kaffe', 'Ferskbrent.', '')`;
      await tx`
        insert into commerce.product_media (store_id, product_id, url, position)
        values (${store.id}, ${product.id}, '/demo/mug.svg', 0)`;
      const [variant] = await tx`
        insert into commerce.product_variants (store_id, product_id, sku, options)
        values (${store.id}, ${product.id}, ${handle.toUpperCase()}, '{}') returning id`;
      await tx`select commerce.set_price(${variant.id}, 'NO', 20000)`;
      const [location] = await tx`select id from commerce.inventory_locations where store_id = ${store.id} limit 1`;
      await tx`
        insert into commerce.inventory_levels (store_id, variant_id, location_id, on_hand)
        values (${store.id}, ${variant.id}, ${location.id}, 50)`;
      await tx`
        insert into commerce.selling_plans (store_id, product_id, interval, interval_count, discount_percent, position)
        values (${store.id}, ${product.id}, 'month', 1, 10, 0), (${store.id}, ${product.id}, 'week', 2, 0, 1)`;
      await tx`update commerce.products set status = 'active' where id = ${product.id}`;
    });
  } finally {
    await db.end();
  }

  await page.goto(`/s/demo/no/p/${handle}`);
  const options = page.getByRole("group", { name: "Kjøpsalternativ" });
  await expect(options.getByRole("radio", { name: "Engangskjøp" })).toBeChecked();
  await options.getByRole("radio", { name: /Hver måned/ }).check();
  // A product of one variant: its buying has no Variants heading, and is named for the product.
  const variants = page.getByRole("region", { name: "Demo: Kaffe" });
  await expect(page.getByRole("heading", { name: "Varianter" })).toHaveCount(0);
  await expect(variants.getByText("180,00").filter({ visible: true })).toBeVisible();

  await variants.getByRole("button", { name: "Legg i handlekurven" }).click();
  await expect(variants.getByRole("status")).toContainText("Lagt i handlekurven.");

  // One checkout makes one subscription, on one schedule.
  await options.getByRole("radio", { name: /Hver 2\. uke/ }).check();
  await variants.getByRole("button", { name: "Legg i handlekurven" }).click();
  await expect(variants.getByRole("status")).toContainText("annen frekvens");

  await page.goto("/s/demo/no/cart");
  await expect(page.getByText("Abonnement: hver måned · Spar 10 %")).toBeVisible();
  const summary = page.getByRole("complementary");
  await expect(summary).toContainText("per levering");
  await expect(summary).toContainText("Fornyes hver måned for 279,00");
  await page.getByRole("button", { name: /Fjern/ }).click();
  await expect(page.getByText("Handlekurven er tom.")).toBeVisible();
});
