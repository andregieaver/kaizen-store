import { expect, test } from "@playwright/test";

import { testDb } from "./db";

/**
 * Menus (D85): a store's menus, with links under links, in the standard
 * header (opening below a link on hover or focus), in the phone's menu, and
 * with a menu component on any page; and a row that blurs what is behind
 * it (D86).
 */
async function storeWithMenus(): Promise<string> {
  const slug = `menus-${Date.now()}`;
  const sql = testDb();
  try {
    const [request] = await sql`
      insert into commerce.access_requests (email, name, store_name)
      values (${`${slug}@example.com`}, 'Ola', 'Olas Butikk') returning id`;
    const [{ id }] = await sql`select commerce.approve_access_request(${request.id}, ${slug}, 'Olas Butikk', null) as id`;
    const items = [
      { label: {}, link: { kind: "home" }, depth: 0 },
      { label: { "nb-NO": "Utvalg" }, link: { kind: "products" }, depth: 0 },
      { label: { "nb-NO": "Skrivesaker" }, link: { kind: "product", handle: "demo-notatbok" }, depth: 1 },
      { label: { "nb-NO": "Koppen" }, link: { kind: "product", handle: "demo-keramikkopp" }, depth: 2 },
      { label: { "nb-NO": "Kaizena Flow" }, link: { kind: "url", url: "https://kaizenaflow.com" }, depth: 0, newTab: true },
    ];
    const [menu] = await sql`
      update commerce.menus set items = ${sql.json(items)}
      where id = (select header_menu_id from commerce.stores where id = ${id}) returning id`;
    const content = {
      title: "Meny",
      slug: "meny",
      thumbnail: null,
      seo: { title: "", description: "" },
      searchEngines: true,
      aiAssistants: true,
      categories: [],
      tags: [],
      rows: [
        {
          id: "r",
          type: "row",
          layout: "1",
          background: { type: "color", color: "#ffffff", opacity: 60 },
          backdropBlur: 8,
          columns: [{ id: "c", blocks: [{ id: "m", type: "menu", menuId: menu.id, direction: "column" }] }],
        },
      ],
    };
    await sql`
      insert into commerce.pages (store_id, slug, draft, published, published_at)
      values (${id}, 'meny', ${sql.json(content)}, ${sql.json(content)}, now())`;
  } finally {
    await sql.end();
  }
  return slug;
}

test("a menu's links under a link open below it in the header, and show nested in a menu component", async ({ page }) => {
  const slug = await storeWithMenus();
  await page.goto(`/s/${slug}`);
  const main = page.getByRole("navigation", { name: "Hovedmeny" });
  await expect(main.getByRole("link", { name: "Utvalg" })).toBeVisible();
  const under = main.getByRole("link", { name: "Skrivesaker" });
  await expect(under).toBeHidden();
  await main.getByRole("link", { name: "Utvalg" }).hover();
  await expect(under).toBeVisible();
  await expect(main.getByRole("link", { name: "Koppen" })).toBeVisible();
  await expect(under).toHaveAttribute("href", `/s/${slug}/p/demo-notatbok`);
  // A link set to open in a new tab says so.
  await expect(main.getByRole("link", { name: "Kaizena Flow (åpnes i ny fane)" })).toHaveAttribute("target", "_blank");

  // On its own page, a menu component shows the same menu, one level under another.
  await page.goto(`/s/${slug}/meny`);
  const component = page.getByRole("navigation", { name: "Main menu" });
  await expect(component.locator("> ul > li")).toHaveCount(3);
  await expect(component.locator("> ul > li").nth(1).locator("ul ul a")).toHaveText("Koppen");
  // Its row is frosted glass: a see-through colour, and what is behind blurred.
  const row = page.locator("main .store-page > div, main [class*='isolate']").filter({ has: component }).first();
  await expect(row).toHaveCSS("backdrop-filter", "blur(8px)");
  await expect(row).toHaveCSS("background-color", /rgba\(255, 255, 255, 0\.6\)|color\(srgb 1 1 1 \/ 0\.6\)/);
});

test.describe("on a computer whose browser counts touch as its main input", () => {
  // A laptop with a touch screen, or a tablet with a trackpad, may say its pointer cannot hover (`(hover: hover)` false), yet a mouse
  // or trackpad still moves over the links: the list opens all the same.
  test.use({ viewport: { width: 1280, height: 720 }, hasTouch: true, isMobile: true });

  test("the links under a link open when the pointer reaches it", async ({ page }) => {
    const slug = await storeWithMenus();
    await page.goto(`/s/${slug}`);
    expect(await page.evaluate(() => matchMedia("(hover: hover)").matches), "the browser counts touch as its main input").toBe(false);
    const main = page.getByRole("navigation", { name: "Hovedmeny" });
    const under = main.getByRole("link", { name: "Skrivesaker" });
    await expect(under).toBeHidden();
    await main.getByRole("link", { name: "Utvalg" }).hover();
    await expect(under).toBeVisible();
  });
});

// A router prefetch is a request carrying one of these headers (the test `e2e/prefetch.spec.ts`'s `watch()` makes, bloat review step 2.6).
const PREFETCH_HEADERS = ["next-router-prefetch", "next-router-segment-prefetch"];

test("a sub-link in a closed drop-down is not fetched ahead until the pointer reaches it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const slug = await storeWithMenus();
  const asked: Promise<string | null>[] = [];
  page.on("request", (request) => {
    if (!request.url().includes("demo-notatbok")) return;
    asked.push(request.allHeaders().then((headers) => (PREFETCH_HEADERS.some((name) => name in headers) ? new URL(request.url()).pathname : null)));
  });
  const routerRequests = async () => (await Promise.all(asked)).filter((path) => path !== null);
  await page.goto(`/s/${slug}`);
  const main = page.getByRole("navigation", { name: "Hovedmeny" });
  await expect(main.getByRole("link", { name: "Utvalg" })).toBeVisible();
  await page.waitForTimeout(3000);
  expect(await routerRequests(), "router requests for the sub-link before the pointer reaches it").toHaveLength(0);
  await main.getByRole("link", { name: "Utvalg" }).hover();
  const under = main.getByRole("link", { name: "Skrivesaker" });
  await expect(under).toBeVisible();
  await under.hover();
  await page.waitForTimeout(1000);
  expect((await routerRequests()).length, "router requests for the sub-link once the pointer is on it").toBeGreaterThanOrEqual(1);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the slide-out menu folds the links under a link away, and its arrow opens them beneath it", async ({ page }) => {
    const slug = await storeWithMenus();
    await page.goto(`/s/${slug}`);
    const drawer = page.getByRole("dialog", { name: "Meny" });
    // A tap before the page has come alive does nothing, so tap again as a shopper would.
    await expect(async () => {
      await page.getByRole("banner").getByRole("button", { name: "Åpne menyen" }).click();
      await expect(drawer.getByRole("link", { name: "Utvalg" })).toBeVisible({ timeout: 1000 });
    }).toPass();
    // Closed at first: the link is there, the links under it are not.
    await expect(drawer.getByRole("link", { name: "Skrivesaker" })).toBeHidden();
    await drawer.locator("summary", { hasText: "Lenker under Utvalg" }).click();
    await expect(drawer.getByRole("link", { name: "Skrivesaker" })).toBeVisible();
    // Each level opens on its own, and the menu stays open: only a link closes it.
    await expect(drawer.getByRole("link", { name: "Koppen" })).toBeHidden();
    await drawer.locator("summary", { hasText: "Lenker under Skrivesaker" }).click();
    await expect(drawer.getByRole("link", { name: "Koppen" })).toBeVisible();
    // The arrow closes them again.
    await drawer.locator("summary", { hasText: "Lenker under Utvalg" }).click();
    await expect(drawer.getByRole("link", { name: "Skrivesaker" })).toBeHidden();
  });
});

test("a mega menu opens its links side by side across the header, in columns with their pictures (D87)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const slug = `mega-${Date.now()}`;
  const sql = testDb();
  try {
    const [request] = await sql`
      insert into commerce.access_requests (email, name, store_name)
      values (${`${slug}@example.com`}, 'Kari', 'Karis Butikk') returning id`;
    const [{ id }] = await sql`select commerce.approve_access_request(${request.id}, ${slug}, 'Karis Butikk', null) as id`;
    const picture = { url: "/demo/mug.svg", width: 400, height: 300 };
    const items = [
      { label: { "nb-NO": "Kjøkken" }, link: { kind: "products" }, depth: 0, mega: { columns: 3, center: true } },
      { label: { "nb-NO": "Kopper" }, link: { kind: "product", handle: "demo-keramikkopp" }, depth: 1, image: picture },
      { label: { "nb-NO": "Hvit kopp" }, link: { kind: "product", handle: "demo-keramikkopp" }, depth: 2 },
      { label: { "nb-NO": "Lamper" }, link: { kind: "product", handle: "demo-bordlampe" }, depth: 1 },
    ];
    await sql`
      update commerce.menus set items = ${sql.json(items)}
      where id = (select header_menu_id from commerce.stores where id = ${id})`;
  } finally {
    await sql.end();
  }

  await page.goto(`/s/${slug}`);
  const main = page.getByRole("navigation", { name: "Hovedmeny" });
  const kopper = main.getByRole("link", { name: "Kopper" });
  await expect(kopper).toBeHidden();
  await main.getByRole("link", { name: "Kjøkken" }).hover();
  await expect(kopper).toBeVisible();
  await expect(kopper.locator("img")).toHaveAttribute("src", "/demo/mug.svg");
  await expect(main.getByRole("link", { name: "Hvit kopp" })).toBeVisible();

  // The panel spans the header's width; its columns share the content's width, centred.
  const panel = page.locator("[data-mega-menu] > div").first();
  expect((await panel.boundingBox())?.width).toBe(1280);
  const columns = panel.locator("ul").first();
  await expect(columns).toHaveCSS("justify-content", "center");
  const [first, second] = await Promise.all([kopper.boundingBox(), main.getByRole("link", { name: "Lamper" }).boundingBox()]);
  // Side by side, each a third of the content's width.
  expect(Math.abs((first?.y ?? 0) - (second?.y ?? 1))).toBeLessThan(200);
  expect(second!.x).toBeGreaterThan(first!.x + 200);

  // Pressing one of its links closes it on the next page, though the header stays and the pointer still lies over it; it opens
  // again once the pointer has left and comes back.
  await main.getByRole("link", { name: "Lamper" }).click();
  await expect(page).toHaveURL(/demo-bordlampe/);
  await expect(kopper).toBeHidden();
  await page.mouse.move(640, 700);
  await main.getByRole("link", { name: "Kjøkken" }).hover();
  await expect(kopper).toBeVisible();
});

test("in a header built in the page builder, a mega menu opens along the header's bottom edge, across the content's width (D87)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const slug = `mega-top-${Date.now()}`;
  const sql = testDb();
  try {
    const [request] = await sql`
      insert into commerce.access_requests (email, name, store_name)
      values (${`${slug}@example.com`}, 'Per', 'Pers Butikk') returning id`;
    const [{ id }] = await sql`select commerce.approve_access_request(${request.id}, ${slug}, 'Pers Butikk', null) as id`;
    const items = [
      { label: { "nb-NO": "Produkter" }, link: { kind: "products" }, depth: 0, mega: { columns: 4 } },
      { label: { "nb-NO": "Kopper" }, link: { kind: "product", handle: "demo-keramikkopp" }, depth: 1 },
      { label: { "nb-NO": "Lamper" }, link: { kind: "product", handle: "demo-bordlampe" }, depth: 1 },
    ];
    const [menu] = await sql`
      update commerce.menus set items = ${sql.json(items)}
      where id = (select header_menu_id from commerce.stores where id = ${id}) returning id`;
    // Logo, the menu in the middle column, the cart: the layout a header built from the standard one has.
    const header = {
      title: "Topp",
      slug: "topp",
      thumbnail: null,
      seo: { title: "", description: "" },
      searchEngines: true,
      aiAssistants: true,
      categories: [],
      tags: [],
      rows: [
        {
          id: "h",
          type: "row",
          layout: "fit-sides",
          sideBySide: true,
          align: "middle",
          style: { padding: { top: 10, right: 16, bottom: 10, left: 16 } },
          columns: [
            { id: "h-logo", blocks: [{ id: "logo", type: "site", part: "logo" }] },
            { id: "h-menu", blocks: [{ id: "menu", type: "menu", menuId: menu.id }] },
            { id: "h-tools", blocks: [{ id: "cart", type: "site", part: "cart" }] },
          ],
        },
      ],
    };
    const [layout] = await sql`
      insert into commerce.pages (store_id, type, slug, draft, published, published_at)
      values (${id}, 'header', 'topp', ${sql.json(header)}, ${sql.json(header)}, now()) returning id`;
    await sql`update commerce.stores set header_id = ${layout.id} where id = ${id}`;
  } finally {
    await sql.end();
  }

  await page.goto(`/s/${slug}`);
  const top = page.locator("header.site-header");
  await top.getByRole("link", { name: "Produkter" }).hover();
  const kopper = top.getByRole("link", { name: "Kopper" });
  await expect(kopper).toBeVisible();
  const panel = page.locator("[data-mega-panel]");
  const [panelBox, headerBox, columnsBox] = await Promise.all([
    panel.boundingBox(),
    top.boundingBox(),
    panel.locator("ul").first().boundingBox(),
  ]);
  // Along the header's whole bottom edge, not under the menu's column.
  expect(panelBox?.x).toBe(0);
  expect(panelBox?.width).toBe(1280);
  expect(Math.abs((panelBox?.y ?? 0) - ((headerBox?.y ?? 0) + (headerBox?.height ?? 0)))).toBeLessThan(2);
  // Its columns take the content's width, as the page's content does.
  const content = await page.evaluate(() => getComputedStyle(document.body).getPropertyValue("--content-width"));
  expect(columnsBox?.width).toBe(Math.min(1280, parseFloat(content) * (content.includes("rem") ? 16 : 1)));
  // Four columns: two links side by side, each a quarter of the content's width less the gaps.
  const [first, second] = await Promise.all([kopper.boundingBox(), top.getByRole("link", { name: "Lamper" }).boundingBox()]);
  expect(Math.round(second!.y)).toBe(Math.round(first!.y));
  expect(second!.x - first!.x).toBeGreaterThan(columnsBox!.width / 4 - 40);
});
