import { expect, test, type Page } from "@playwright/test";

import { testDb } from "./db";

/**
 * Stores on their own hosts (P7) and their own code (D61). Needs a build
 * with the store domain set, as CI's `hosts` job makes:
 *
 *   node e2e/hosts-seed.mjs   # a store on a domain of its own, read when building
 *   NEXT_PUBLIC_STORE_DOMAIN=localhost:3000 pnpm build
 *   E2E_CUSTOM_HOSTS=1 NEXT_PUBLIC_STORE_DOMAIN=localhost:3000 pnpm exec playwright test e2e/store-hosts.spec.ts
 *
 * Chromium sends every `*.localhost` to this machine.
 */
const domain = process.env.NEXT_PUBLIC_STORE_DOMAIN;
test.skip(!domain, "needs a build with NEXT_PUBLIC_STORE_DOMAIN set");

/** The store `e2e/hosts-seed.mjs` puts on a domain of its own: kept in step with it. */
const CUSTOM_STORE = "kari-domene";
const CUSTOM_HOST = "butikk.kari.localhost";
const ENGLISH_HOST = "english.kari.localhost";

const storeUrl = (slug: string, path = "") => `http://${slug}.${domain}${path}`;

// The demo store's country chooser leads each visitor into a country in their browser's language (D479): a Norwegian visitor here,
// so the first link is Norway in its own.
test.describe("a Norwegian visitor to a store's own host", () => {
  test.use({ locale: "nb-NO" });

  test("a store is served on its own host, and its old address moves there", async ({ page }) => {
    await page.goto(storeUrl("demo", "/"));
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const market = page.getByRole("link", { name: /Norge|Norway/ }).first();
    await expect(market).toHaveAttribute("href", "/no");

    await page.goto(storeUrl("demo", "/no/p/demo-keramikkopp"));
    expect(await page.locator("link[rel=canonical]").getAttribute("href")).toBe(storeUrl("demo", "/no/p/demo-keramikkopp"));
    // Actions post to the store's host.
    await page.getByRole("button", { name: "Legg i handlekurven" }).first().click();
    await expect(page.getByRole("status").filter({ hasText: "Lagt i handlekurven." })).toBeVisible();
    // The cart is a pay route, entered by a full page load (`PayRouteGuard` reloads one reached by a client navigation): the link is
    // followed as a load of its own, so no reload is still on its way when the next page is asked for.
    const toCart = page.getByRole("link", { name: "Gå til handlekurven" });
    await expect(toCart).toHaveAttribute("href", "/no/cart");
    await page.goto(storeUrl("demo", "/no/cart"));
    await expect(page).toHaveURL(storeUrl("demo", "/no/cart"));

    // Kaizen's address for the store moves to the store's own.
    await page.goto("/s/demo/no/p/demo-keramikkopp");
    await expect(page).toHaveURL(storeUrl("demo", "/no/p/demo-keramikkopp"));

    // Nothing of Kaizen's but shared files answers on a store's host: not the admin.
    expect((await page.goto(storeUrl("demo", "/admin/sign-in")))?.status()).toBe(404);
    expect((await page.goto(storeUrl("demo", "/demo/logo.svg")))?.status()).toBe(200);
    // And what a showroom's room is drawn with.
    expect((await page.goto(storeUrl("demo", "/showroom/garden/sky-summer.webp")))?.status()).toBe(200);
  });
});

/** A new store with code in each place: necessary in the head, statistics at the body's start, marketing at its end. */
async function storeWithCode(): Promise<string> {
  const slug = `code-${Date.now()}`;
  const sql = testDb();
  try {
    const [request] = await sql`
      insert into commerce.access_requests (email, name, store_name)
      values (${`${slug}@example.com`}, 'Kari', 'Karis Kode') returning id`;
    await sql`select commerce.approve_access_request(${request.id}, ${slug}, 'Karis Kode', null)`;
    const code = {
      head: {
        code: '<meta name="kaizen-test" content="head"><script>window.ran = (window.ran || []).concat("head")</script>',
        category: "necessary",
      },
      bodyStart: {
        code: '<div id="stats-start"></div><script>window.ran = (window.ran || []).concat("statistics")</script>',
        category: "statistics",
      },
      bodyEnd: {
        code: '<script>window.ran = (window.ran || []).concat("marketing")</script>',
        category: "marketing",
      },
    };
    await sql`update commerce.stores set custom_code = ${sql.json(code)} where slug = ${slug}`;
  } finally {
    await sql.end();
  }
  return slug;
}

const ran = (page: Page) => page.evaluate(() => (window as unknown as { ran?: string[] }).ran ?? []);

test("the store's own code is added as far as the shopper allows", async ({ page }) => {
  const slug = await storeWithCode();
  await page.goto(storeUrl(slug, "/"));

  // Necessary code runs at once, in the head; the rest waits for consent.
  await expect(page.locator('head meta[name="kaizen-test"]')).toHaveCount(1);
  await expect.poll(() => ran(page)).toEqual(["head"]);
  await expect(page.locator("#stats-start")).toHaveCount(0);

  // Declining keeps it that way; allowing statistics adds that code, in its place, once.
  await page.getByRole("button", { name: "Avslå alle" }).click();
  await page.goto(storeUrl(slug, "/cookies"));
  await expect.poll(() => ran(page)).toEqual(["head"]);
  await page.getByRole("button", { name: "Innstillinger for informasjonskapsler" }).click();
  const dialog = page.getByRole("dialog", { name: "Innstillinger for informasjonskapsler" });
  await dialog.getByRole("switch", { name: /Statistikk/ }).check();
  await dialog.getByRole("button", { name: "Lagre valgene" }).click();
  await expect.poll(() => ran(page)).toEqual(["head", "statistics"]);
  expect(await page.evaluate(() => document.body.firstElementChild?.id)).toBe("stats-start");

  // A later visit adds what was allowed straight away, still once each.
  await page.goto(storeUrl(slug, "/"));
  await expect.poll(() => ran(page)).toEqual(["head", "statistics"]);
});

// A Norwegian visitor: the store starts with the browser's language at its front door (D479), and English is on a domain of its own.
test.describe("a Norwegian browser", () => {
  test.use({ locale: "nb-NO" });

  test("a store on a domain of its own is served there, and its other addresses lead there (P8)", async ({ page }) => {
    test.skip(!process.env.E2E_CUSTOM_HOSTS, "needs e2e/hosts-seed.mjs before the build");
    const own = `http://${CUSTOM_HOST}:${new URL(storeUrl("x")).port}`;
    // It sells in its own country alone, so its addresses have no country (D181): `butikk.kari.localhost/om-oss`.
    const response = await page.goto(`${own}/`);
    expect(response?.status()).toBe(200);
    expect(await page.locator("link[rel=canonical]").getAttribute("href")).toBe(own);
    await expect(page.getByRole("link", { name: /Handlekurv/ }).first()).toHaveAttribute("href", "/cart");
    expect((await page.goto(`${own}/om-oss`))?.status()).toBe(200);
    expect(await page.locator("link[rel=canonical]").getAttribute("href")).toBe(`${own}/om-oss`);

    // Its old addresses with the country, and its other addresses, lead there.
    await page.goto(`${own}/no/om-oss`);
    await expect(page).toHaveURL(`${own}/om-oss`);
    await page.goto(storeUrl(CUSTOM_STORE, "/no/cart"));
    await expect(page).toHaveURL(`${own}/cart`);
    await page.goto(`/s/${CUSTOM_STORE}/no`);
    await expect(page).toHaveURL(`${own}/`);
  });
});

test.describe("an English browser", () => {
  test.use({ locale: "en-GB" });

  test("at the front door of a store in its browser's language is taken to that language's own domain (D479)", async ({ page }) => {
    test.skip(!process.env.E2E_CUSTOM_HOSTS, "needs e2e/hosts-seed.mjs before the build");
    const port = new URL(storeUrl("x")).port;
    await page.goto(`http://${CUSTOM_HOST}:${port}/`);
    await expect(page).toHaveURL(`http://${ENGLISH_HOST}:${port}/`);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    // A page's own address stays in its language.
    await page.goto(`http://${CUSTOM_HOST}:${port}/om-oss`);
    await expect(page).toHaveURL(`http://${CUSTOM_HOST}:${port}/om-oss`);
  });
});

test("a language on a domain of its own shows the store in it, without the language in its addresses (D313)", async ({ page }) => {
  test.skip(!process.env.E2E_CUSTOM_HOSTS, "needs e2e/hosts-seed.mjs before the build");
  const port = new URL(storeUrl("x")).port;
  const own = `http://${CUSTOM_HOST}:${port}`;
  const english = `http://${ENGLISH_HOST}:${port}`;
  expect((await page.goto(`${english}/`))?.status()).toBe(200);
  expect(await page.locator("html").getAttribute("lang")).toBe("en");
  expect(await page.locator("link[rel=canonical]").getAttribute("href")).toBe(english);
  await expect(page.getByRole("link", { name: /Cart/ }).first()).toHaveAttribute("href", "/cart");
  expect((await page.goto(`${english}/om-oss`))?.status()).toBe(200);
  expect(await page.locator("link[rel=canonical]").getAttribute("href")).toBe(`${english}/om-oss`);

  // English on the store's address moves to its own domain, and the language is never in the addresses there.
  await page.goto(`${own}/en/om-oss`);
  await expect(page).toHaveURL(`${english}/om-oss`);
  await page.goto(`${english}/en/om-oss`);
  await expect(page).toHaveURL(`${english}/om-oss`);

  // The store's address says where English is, and English where the store's own language is.
  await page.goto(`${own}/`);
  expect(await page.locator('link[rel=alternate][hreflang="en-NO"]').getAttribute("href")).toBe(english);
  await page.goto(`${english}/`);
  expect(await page.locator('link[rel=alternate][hreflang="nb-NO"]').getAttribute("href")).toBe(own);
});

test("a country on a domain of its own is served there without its code, and its addresses elsewhere move there (D338)", async ({ page }) => {
  const port = new URL(`http://${domain}`).port || "80";
  const own = `http://butikk.lars.localhost:${port}`;
  const sweden = `http://sverige.lars.localhost:${port}`;
  // Sweden's front page in Swedish at the domain's root, its links without the country.
  expect((await page.goto(`${sweden}/`))?.status()).toBe(200);
  expect(await page.locator("html").getAttribute("lang")).toBe("sv");
  expect(await page.locator("link[rel=canonical]").getAttribute("href")).toBe(sweden);
  await expect(page.locator('a[href="/cart"]').first()).toBeAttached();
  expect((await page.goto(`${sweden}/products`))?.status()).toBe(200);

  // Sweden on the store's address moves to its domain; the country is never in the addresses there; Norway on Sweden's goes home.
  await page.goto(`${own}/se/products`);
  await expect(page).toHaveURL(`${sweden}/products`);
  await page.goto(`${sweden}/se/products`);
  await expect(page).toHaveURL(`${sweden}/products`);
  await page.goto(`${sweden}/no/products`);
  await expect(page).toHaveURL(`${own}/no/products`);

  // The store's address says where Sweden is.
  await page.goto(`${own}/no`);
  expect(await page.locator('link[rel=alternate][hreflang="sv-SE"]').getAttribute("href")).toBe(sweden);
});

test("a domain activated after the build answers without a deployment (bloat review step 2.35)", async ({ page }) => {
  test.skip(!process.env.E2E_CUSTOM_HOSTS, "needs e2e/hosts-seed.mjs before the build");
  test.slow();
  const port = new URL(storeUrl("x")).port;
  // `e2e/hosts-seed.mjs` makes the store with no domain before the build: this one is the database's alone.
  const own = `http://sent.etter.localhost:${port}`;
  const sql = testDb();
  try {
    await sql`
      insert into commerce.store_domains (store_id, hostname, token, status, is_primary, activated_at)
      select id, 'sent.etter.localhost', 'e2e-late', 'active', true, now() from commerce.stores where slug = 'etter-bygg'`;
    const response = await page.goto(`${own}/`);
    expect(response?.status()).toBe(200);
    const storeName = page.getByRole("banner").getByRole("link", { name: "Etters Bygg" });
    await expect(storeName).toBeVisible();
    // Its links are on the new domain too: the store's facts, not the build, say where it is (the store is first drawn now).
    expect(await page.locator("link[rel=canonical]").getAttribute("href")).toBe(own);
    const headerLinks = await page.getByRole("banner").locator("a[href]").evaluateAll((links) => links.map((a) => (a as HTMLAnchorElement).href));
    expect(headerLinks.length).toBeGreaterThan(0);
    for (const href of headerLinks) expect(new URL(href).origin, href).toBe(own);
    // Its other addresses lead there: its host under the store domain, and its old address on Kaizena Flow's (through that host).
    await page.goto(storeUrl("etter-bygg", "/"));
    await expect(page).toHaveURL(`${own}/`);
    await page.goto("/s/etter-bygg");
    await expect(page).toHaveURL(`${own}/`);
    // Its files at the root are the store's (its host under the store domain now leads here too), never Kaizena Flow's. Through the browser,
    // which sends every `*.localhost` to this machine.
    const text = async (url: string) => (await (await page.goto(url))?.text()) ?? "";
    const platformRobots = await text("/robots.txt");
    const robots = await text(`${own}/robots.txt`);
    expect(robots).toBe(await text(storeUrl("etter-bygg", "/robots.txt")));
    expect(robots).not.toBe(platformRobots);

    // Removed, the domain answers as the store's until the proxy's memory of it lapses: a minute. The hosts job runs one app process
    // (`pnpm start`, playwright.config.ts), so the request that read the host before is answered by the same memory.
    await sql`delete from commerce.store_domains where hostname = 'sent.etter.localhost'`;
    await page.waitForTimeout(61_000);
    expect(await text(`${own}/robots.txt`)).toBe(platformRobots);
    await page.goto(`${own}/`);
    await expect(storeName).toHaveCount(0);
  } finally {
    await sql`delete from commerce.store_domains where hostname = 'sent.etter.localhost'`;
    await sql.end();
  }
});

test("staff who came from the admin get their way back, and the page's editor, on the store's own host", async ({ page }) => {
  await page.goto(storeUrl("demo", "/no/cart"));
  await expect(page.getByRole("link", { name: "← Back to admin" })).toHaveCount(0);

  // The admin hands its page over in the link; the store keeps it and takes it out of the address.
  await page.goto(storeUrl("demo", `/no#kaizen-admin=${encodeURIComponent("/admin/demo/pages")}`));
  const back = page.getByRole("link", { name: "← Back to admin" });
  await expect(back).toHaveAttribute("href", "http://localhost:3000/admin/demo/pages");
  await expect(page).toHaveURL(storeUrl("demo", "/no"));
  await expect(page.getByRole("link", { name: "Edit page" })).toHaveAttribute(
    "href",
    /^http:\/\/localhost:3000\/admin\/demo\/pages\/[0-9a-f-]{36}$/,
  );
  await page.goto(storeUrl("demo", "/no/p/demo-keramikkopp"));
  await expect(back).toBeVisible();
});
