import { join } from "node:path";
import { brotliCompressSync } from "node:zlib";

import { expect, test, type Page } from "@playwright/test";

import stylesheetBudgets from "../scripts/stylesheet-budgets.json";
import { parsePageContent } from "../src/lib/page-content";
import { PAYMENT_CAPABILITIES } from "../src/lib/payment-methods";
import { ORBIT_PACK, orbitHomePage } from "../src/lib/signature/orbit";

import { storePageRows, storePageWith, testDb, testStore } from "./db";
import { mergedRunBytes, runBytes } from "./run-bytes";

/**
 * What a visitor's page loads first (D211, `docs/performance.md`): held here in the real build, as numbers a Lighthouse score
 * would move with but that do not wobble as a score does. `pnpm perf` runs Lighthouse itself.
 */

const base = `http://localhost:${process.env.PORT ?? 3000}`;

/** `E2E_MEASURE=1` prints every figure the budgets below are set from (`[first-scripts]`, `[document]`, `[stylesheet]`, `[wire]`) and holds none. */
const MEASURE = process.env.E2E_MEASURE === "1";

/**
 * The scripts the page's HTML asks for, as the server sends it, each fetched with its text, each file once: every `<script src>` tag
 * but a `nomodule` one (Next's polyfills, 225,082 bytes twice over, which no browser that runs the page loads), never what the page has
 * loaded by the time it is looked at, which grows with what it does after (bloat review step 1.3, as `e2e/signed-in/admin-scripts.spec.ts`).
 */
function scriptAddresses(html: string, origin = base): string[] {
  return [
    ...new Set(
      [...html.matchAll(/<script\b[^>]*>/g)]
        .map((match) => match[0])
        .filter((tag) => !/\snomodule\b/i.test(tag))
        .map((tag) => /\ssrc="([^"]+)"/.exec(tag)?.[1])
        .filter((src): src is string => Boolean(src))
        .map((src) => new URL(src.replaceAll("&amp;", "&"), origin).href),
    ),
  ];
}

/** The page's first scripts, `address` fetched with the page's cookies; `origin` is the server's when it is not the main one (the money path's). */
async function firstScripts(page: Page, address: string, origin = base): Promise<{ url: string; text: string }[]> {
  const html = await (await page.request.get(address)).text();
  return Promise.all(scriptAddresses(html, origin).map(async (url) => ({ url, text: await (await page.request.get(url)).text() })));
}

test("the front page's first scripts carry no zod, no lightbox and no checkout form", async ({ page }) => {
  const scripts = await firstScripts(page, "/s/demo/no");
  // zod's own messages: a schema in the visitor's scripts (`storefront-bundle.scan.test.ts` holds the imports; this, the build).
  expect(scripts.filter((script) => /invalid_type|ZodError/.test(script.text)).map((s) => s.url)).toEqual([]);
  // A part the page does not draw is not in its first scripts: the gallery's lightbox, the checkout's payment form.
  expect(scripts.filter((script) => script.text.includes("kz-lightbox")).map((s) => s.url)).toEqual([]);
  expect(scripts.filter((script) => script.text.includes("CheckoutSdkContext")).map((s) => s.url)).toEqual([]);
  // Not a visitor's scripts (bloat review step 0.16): the features table and the admin's words, the cookie catalogue's purposes, and
  // the listing filter's dialog, which loads on the first press or when a pointer nears (only its button is here).
  for (const marker of ["Sell to businesses", "Waiting for payment", "Kommer ihåg om du valde ljusa", "filter-dialog-title"]) {
    expect(scripts.filter((script) => script.text.includes(marker)).map((s) => s.url), marker).toEqual([]);
  }
});

/**
 * Every route a visitor or a person signing in meets first has its own first-scripts budget (PSI PERF-11; bloat review step 1.3), raw
 * (before compression): the text of the files the server's HTML names, no `nomodule` file, each file once. The eight store routes
 * (`/s/...`) are set to their figure plus 3 %, the six others to plus 4 %, each rounded up to the next 1,000. Measured on the build of
 * 17 November 2026: the front page 614,339, the product page 662,244, the other store routes 729,906 each, Kaizena Flow's front page
 * 608,377, sign-up 626,891, status 617,496, sign-in 487,166, forgot password 486,102, the docs page 498,519. A budget only falls: a change that lowers a figure by more than its room lowers the budget in the same change, and one
 * that needs a budget raised says why in docs/decisions.md. Since each working route loads its own parts (bloat review step 2.9), measured on
 * the build of 20 November 2026: a category, a tag and the search 621,749 each (the front page's figure), the cart 683,531, the checkout
 * 673,336, My account 636,534, the wishlist 626,775, an order 644,334, the cookie list 625,054 (729,906 each before); the step's ceiling
 * of 650,000 caps My account and the order, and the cart and checkout are over the step's 670,000. With the shop's stand-ins split by
 * group (step 2.9, commit 3): the cart 678,956 (still over), the checkout 668,938, My account 634,240, the wishlist 622,192.
 */
const FIRST_SCRIPTS_BUDGETS: Record<string, number> = {
  "/s/demo/no": 633_000,
  "/s/demo/no/p/demo-keramikkopp": 683_000,
  "/s/demo/no/om-oss": 633_000,
  "/s/demo/no/category/belysning": 641_000,
  "/s/demo/no/tag/nyhet": 641_000,
  "/s/demo/no/search?q=lampe": 641_000,
  "/s/demo/no/cart": 705_000,
  "/s/demo/no/checkout": 694_000,
  "/s/demo/no/account": 650_000,
  "/s/demo/no/wishlist": 646_000,
  // Raised by 1,000 on 23 November 2026 (D878): the form's own labels (hidden or animated) add about 620 bytes to every page that can
  // draw a form, and the order page had 7 bytes left; its look is worked out on the server and its stylesheet comes only with a styled form.
  // Raised by 1,000 on 3 December 2026 (D928): every store page's list of lazy parts names the Christmas calendar (about 130 bytes), and
  // the order page measured 651,108.
  // Raised by 1,000 on 14 December 2026 (D974): the list names the lock's email box too, and the order page measured 652,216.
  // Raised by 1,000 on 14 December 2026 (D990): the list names the free pages' keeper too, and the order page measured 653,176.
  // D991 (the same day) fits in that room: the site's form, in every store page's first scripts, draws `EarlyPresses` (634 bytes), and the
  // order page measured 653,813 with both. D996 (the same day) draws it with the dropdown too, and the bar lost its portal: 653,729.
  // Raised by 1,000 on 18 December 2026 (D1047): the list names the showroom's door too (123 bytes), and the order page measured 654,028.
  "/s/demo/no/order/6f1c0b9e-1111-2222-3333-444444444444": 655_000,
  "/s/demo/no/cookies": 644_000,
  "/": 633_000,
  "/sign-up": 652_000,
  "/status": 643_000,
  "/admin/sign-in": 507_000,
  "/admin/forgot-password": 506_000,
  "/docs/owners/getting-started/create-your-store": 519_000,
};

for (const [path, max] of Object.entries(FIRST_SCRIPTS_BUDGETS)) {
  test(`${path}'s first scripts stay within their budget`, async ({ page }) => {
    const scripts = await firstScripts(page, path);
    const total = scripts.reduce((sum, script) => sum + script.text.length, 0);
    if (MEASURE) {
      console.log(`[first-scripts] ${path} ${total}`);
      return;
    }
    expect(total, `${path} first scripts: ${total} bytes`).toBeLessThan(max);
  });
}

/**
 * The document a page sends and what is in it (bloat review step 1.3): `document` is the characters of the HTML, `payload` the characters
 * of the inline scripts that carry the page's data to the browser (`self.__next_f.push(`), `main` the characters from the first `<main` to
 * the last `</main>`. Six pages, the last a six-row page made from Orbit's home. The home's document (112,000) and /om-oss (payload 53,000, main 2,500) were set when the layout began to be sent once (bloat review step 2.2: the home 135,935 bytes before, 105,599 after, on one machine's data); /om-oss's document fell from 82,000 to 80,000 when the breakpoint sheet began to be drawn once per document (step 2.3: 78,855 measured), and the six-row page's from 154,500 to 116,500 and its payload from 109,500 to 72,500 when its rows began to share one part sheet (step 2.3: 115,290 before, 110,759 after, payload 71,474 before and 68,946 after, on one machine's data). Each budget is its figure plus 5 %, rounded up to the next
 * 500, measured on the build of 17 November 2026 (the home 134,151 and its payload 93,017, the product page 138,003, /products 153,070 and 107,040, Kaizena Flow's front page 39,827, the six-row page 147,059). In CI's e2e job the specs before this one add to the demo
 * store, so the home's main and /products are set from CI's run of 18 November (the home's main 12,173; /products 163,817, 113,030 and 9,957). A budget only falls.
 */
async function documentOf(page: Page, address: string): Promise<{ document: number; payload: number; main: number }> {
  const html = await (await page.request.get(address)).text();
  const payload = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)]
    .map((match) => match[1])
    .filter((text) => text.startsWith("(self.__next_f=self.__next_f||[]).push(") || text.startsWith("self.__next_f.push("))
    .reduce((sum, text) => sum + text.length, 0);
  const from = html.indexOf("<main");
  const to = html.lastIndexOf("</main>");
  return { document: html.length, payload, main: from >= 0 && to > from ? to + "</main>".length - from : 0 };
}

/**
 * How many times a document's payload carries the layout (bloat review step 2.2): `htmlElements` counts the `["$","html"` rows of the
 * joined payload, which is 1 for one layout and 2 when a parallel slot on a root layout makes Next draw it again as a not-found fallback;
 * `duplicateBytes` sums the rows whose first 160 characters (references to other rows blanked) and length were already seen, the way
 * `docs/audits/bloat-review-2026-11/scripts/flight.mjs` splits the payload into rows.
 */
function layoutCopies(html: string): { htmlElements: number; duplicateBytes: number } {
  let payload = "";
  for (const match of html.matchAll(/<script[^>]*>(?:\(self\.__next_f=self\.__next_f\|\|\[\]\)|self\.__next_f)\.push\((\[[\s\S]*?\])\)<\/script>/g)) {
    let entry: unknown;
    try {
      entry = JSON.parse(match[1]);
    } catch {
      continue;
    }
    if (Array.isArray(entry) && entry[0] === 1 && typeof entry[1] === "string") payload += entry[1];
  }
  const htmlElements = payload.split('["$","html"').length - 1;
  const buf = Buffer.from(payload, "utf8");
  const seen = new Set<string>();
  let duplicateBytes = 0;
  let at = 0;
  while (at < buf.length) {
    const colon = buf.indexOf(0x3a, at);
    if (colon < 0) break;
    let bodyStart = colon + 1;
    let end: number;
    if (String.fromCharCode(buf[colon + 1]) === "T") {
      const comma = buf.indexOf(0x2c, colon);
      const length = parseInt(buf.subarray(colon + 2, comma).toString(), 16);
      bodyStart = comma + 1;
      end = comma + 1 + length;
    } else {
      const newline = buf.indexOf(0x0a, colon);
      end = newline < 0 ? buf.length : newline + 1;
    }
    const size = end - at;
    const key = buf.subarray(bodyStart, end).toString().slice(0, 160).replace(/\$L?[0-9a-f]+/g, "$X") + size;
    if (seen.has(key)) duplicateBytes += size;
    else seen.add(key);
    at = end;
  }
  return { htmlElements, duplicateBytes };
}

const DOCUMENT_BUDGETS: Record<string, { document: number; payload: number; main: number }> = {
  "/s/demo/no": { document: 112_000, payload: 98_000, main: 13_000 },
  "/s/demo/no/om-oss": { document: 81_000, payload: 53_000, main: 2_500 },
  "/s/demo/no/p/demo-keramikkopp": { document: 145_000, payload: 95_500, main: 4_000 },
  "/s/demo/no/products": { document: 172_500, payload: 119_000, main: 10_500 },
  "/": { document: 42_000, payload: 25_500, main: 1_500 },
  "six-row page": { document: 116_500, payload: 72_500, main: 18_000 },
};

test.describe("a page's document and its payload stay within their budgets", () => {
  let sixRows = "";
  test.beforeAll(async () => {
    const content = parsePageContent(orbitHomePage(ORBIT_PACK, () => null));
    expect(content).not.toBeNull();
    expect(content!.rows).toHaveLength(6);
    sixRows = await storePageRows("ytelse-seks-rader", content!.rows as never);
  });

  test("a store document carries its layout once", async ({ page }) => {
    const addresses = new Set(["/s/demo/no", "/s/demo/no/om-oss", "/s/demo/no/p/demo-keramikkopp", "/s/demo/no/cart"]);
    for (const key of Object.keys(DOCUMENT_BUDGETS)) addresses.add(key === "six-row page" ? sixRows : key);
    for (const address of addresses) {
      const html = await (await page.request.get(address)).text();
      const copies = layoutCopies(html);
      if (MEASURE) {
        console.log(`[layout] ${address} ${html.length} ${copies.htmlElements} ${copies.duplicateBytes}`);
        continue;
      }
      expect(copies.htmlElements, address).toBe(1);
      // The six-row page repeated its own sections' rows (10,825 bytes) until its rows shared one part sheet (bloat review step 2.3: 217).
      expect(copies.duplicateBytes, address).toBeLessThan(3_000);
    }
  });

  test("a page's rows share one part stylesheet each for the header, the page and the footer", async ({ page }) => {
    // Bloat review step 2.3: the part rules of an article's rows are one sheet (`ArticleStyles`), not one per row.
    const html = await (await page.request.get(sixRows)).text();
    const sheets = new Set(html.match(/kz-parts-[0-9a-z]+/g) ?? []);
    if (MEASURE) {
      console.log(`[part-sheets] six-row page ${sheets.size}`);
      return;
    }
    expect(sheets.size, [...sheets].join(" ")).toBeLessThanOrEqual(3);
  });

  for (const [key, budget] of Object.entries(DOCUMENT_BUDGETS)) {
    test(key, async ({ page }) => {
      const measured = await documentOf(page, key === "six-row page" ? sixRows : key);
      if (MEASURE) {
        console.log(`[document] ${key} ${measured.document} ${measured.payload} ${measured.main}`);
        return;
      }
      const text = `${key}: ${JSON.stringify(measured)}`;
      expect(measured.document, text).toBeLessThan(budget.document);
      expect(measured.payload, text).toBeLessThan(budget.payload);
      expect(measured.main, text).toBeLessThan(budget.main);
    });
  }
});

/**
 * The stylesheets a page links (bloat review step 1.3): every `<link>` whose `rel` is stylesheet and whose `href` is under `/_next/static/`
 * (the fonts' route is not counted), each fetched once; `raw` is the sum of the bodies' bytes, `brotli` the sum of what Brotli makes of
 * each. Each budget is its figure plus 4 %, rounded up to the next 500, measured on the build of 17 November 2026 (the store home and Kaizena Flow's front page, one file each: 217,830 raw and 28,866 Brotli, 183,124 raw on the review's build of 12 November; the admin's sign-in, two files: 238,913 raw and 32,362 Brotli).
 * Lowered on 15 December 2026 (bloat review step 2.11, D997: the site's sheet reads no admin code; measured on 14 December): the store home and Kaizena Flow's front page 132,964 raw and
 * 20,153 Brotli, held at the step's caps of 135,000 and 20,600; the sign-in's two sheets, the admin's own, 246,277 and 33,519.
 * The motion sheet (D1021, `/kaizen/motion.<hash>.css`) is counted with them where a page links it; the store home and the front page do not.
 * A budget only falls.
 */
async function stylesheetsOf(page: Page, address: string): Promise<{ raw: number; brotli: number; files: number }> {
  const html = await (await page.request.get(address)).text();
  const hrefs = [
    ...new Set(
      [...html.matchAll(/<link\b[^>]*>/g)]
        .map((match) => match[0])
        .filter((tag) => /\srel="stylesheet"/.test(tag))
        .map((tag) => /\shref="([^"]+)"/.exec(tag)?.[1])
        .filter((href): href is string => Boolean(href) && /^\/(?:_next\/static\/|kaizen\/motion\.[0-9a-f]{8}\.css)/.test(href!))
        .map((href) => new URL(href.replaceAll("&amp;", "&"), base).href),
    ),
  ];
  const bodies = await Promise.all(hrefs.map(async (href) => (await page.request.get(href)).body()));
  return {
    raw: bodies.reduce((sum, body) => sum + Buffer.byteLength(body), 0),
    brotli: bodies.reduce((sum, body) => sum + brotliCompressSync(body).length, 0),
    files: hrefs.length,
  };
}

/** The budgets, shared with scripts/stylesheet-budget.mjs, which holds them from the build in `pnpm budgets` before a push (incident 65d4c30e). */
const STYLESHEET_BUDGETS: Record<string, { raw: number; brotli: number }> = stylesheetBudgets;

for (const [path, budget] of Object.entries(STYLESHEET_BUDGETS)) {
  test(`${path}'s stylesheets stay within their budget, raw and Brotli`, async ({ page }) => {
    const measured = await stylesheetsOf(page, path);
    if (MEASURE) {
      console.log(`[stylesheet] ${path} ${measured.raw} ${measured.brotli} ${measured.files} files`);
      return;
    }
    const text = `${path}: ${JSON.stringify(measured)}`;
    expect(measured.files, text).toBeGreaterThanOrEqual(1);
    expect(measured.raw, text).toBeLessThan(budget.raw);
    expect(measured.brotli, text).toBeLessThan(budget.brotli);
  });
}

test("the store home's style text and breakpoint sheets stay few", async ({ page }) => {
  const html = await (await page.request.get("/s/demo/no")).text();
  const styleText = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].reduce((sum, match) => sum + match[1].length, 0);
  const breakpointSheets = html.split("kz-bp-").length - 1;
  if (MEASURE) {
    console.log(`[style-text] /s/demo/no ${styleText} ${breakpointSheets}`);
    return;
  }
  expect(styleText, "characters inside <style> elements").toBeLessThanOrEqual(6_000);
  expect(breakpointSheets, "occurrences of kz-bp-").toBeLessThanOrEqual(4);
});

test("the motion sheet (D1021): linked once by a page with an entrance, never by the store home or the front page", async ({ page }) => {
  const MOTION_LINK = /<link\b[^>]*\shref="(\/kaizen\/motion\.[0-9a-f]{8}\.css)"[^>]*>/g;
  const links = (html: string) => [...html.matchAll(MOTION_LINK)].map((match) => match[1]);
  for (const path of ["/s/demo/no", "/"]) expect(links(await (await page.request.get(path)).text()), path).toEqual([]);
  const address = await storePageWith("bevegelsesark", [{ id: "h1", type: "heading", text: "Inn", level: 2, motion: { enter: { effect: "fade-up" } } }]);
  const found = links(await (await page.request.get(address)).text());
  expect(found).toHaveLength(1);
  // Served as it is on any host (`/kaizen/`), as CSS, and kept for good: a change is a new name.
  const sheet = await page.request.get(found[0]);
  expect(sheet.status()).toBe(200);
  expect(sheet.headers()["content-type"]).toContain("text/css");
  expect(sheet.headers()["cache-control"]).toBe("public, max-age=31536000, immutable");
  expect(await sheet.text()).toContain('[data-fx-enter="fade-up"]');
});

test("a three-row page draws each fixed sheet twice: in the HTML and in the payload", async ({ page }) => {
  // The breakpoint sheet is drawn once per document by the layout (bloat review step 2.3), the theme sheet once by the layout too:
  // each href is in the HTML once and in the payload once, however many rows the page has.
  const address = await storePageWith("tre-rader", [
    { id: "h1", type: "heading", text: "En", level: 2 },
    { id: "h2", type: "heading", text: "To", level: 2 },
    { id: "h3", type: "heading", text: "Tre", level: 2 },
  ]);
  const html = await (await page.request.get(address)).text();
  const breakpoint = (html.match(/kz-bp-/g) ?? []).length;
  const theme = (html.match(/theme-[0-9a-f-]{36}-/g) ?? []).length;
  if (MEASURE) {
    console.log(`[fixed-sheets] ${address} kz-bp- ${breakpoint} theme ${theme}`);
    return;
  }
  expect(breakpoint, "occurrences of kz-bp-").toBe(2);
  expect(theme, "occurrences of the theme sheet's href").toBe(2);
});

test("a page's scripts carry the texts its client components read, never a language's whole interface text (D212)", async ({ page }) => {
  // Each language's words for a store's summary, which only its whole module holds (the server's and the admin's).
  const summaries = { nb: "nettbutikk med levering i", sv: "webbutik med leverans i", da: "webshop med levering i", en: "online store delivering in" };
  const loaded: Promise<string>[] = [];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.request().resourceType() === "script") loaded.push(response.text().catch(() => ""));
  });
  await page.goto("/s/demo/no");
  await page.waitForLoadState("networkidle");
  const text = (await Promise.all(loaded)).join("\n");
  const found = Object.entries(summaries).filter(([, words]) => text.includes(words)).map(([lang]) => lang);
  expect(found).toEqual([]);
  expect(errors).toEqual([]);
});

test("the first grid's first picture loads at once and first; the next grid's as they come near", async ({ page }) => {
  await page.goto("/s/demo/no");
  const pictures = page.locator("ul[data-carousel-track], ul.grid").first().locator("img");
  await expect(pictures.first()).toHaveAttribute("loading", "eager");
  await expect(pictures.first()).toHaveAttribute("fetchpriority", "high");
});

test("a first row's background picture loads at once, a later row's lazily, and a blurred one from its small copy", async ({ page }) => {
  // The media library keeps one row per address: each run's picture has its own.
  const run = Date.now().toString(36);
  const big = `${base}/demo/cabin.svg?run=${run}`;
  const small = `${base}/demo/mug.svg?run=${run}`;
  const background = (blur?: number) => ({ type: "image", image: { url: big, width: 1600, height: 900 }, overlay: null, ...(blur ? { blur } : {}) });
  const text = (id: string, words: string) => ({ id, type: "heading", text: words, level: 2 });
  const url = await storePageRows("ytelse-bakgrunn", [
    { id: "r1", type: "row", layout: "1", background: background(), columns: [{ id: "c1", blocks: [text("h1", "Først")] }] },
    { id: "r2", type: "row", layout: "1", background: background(8), columns: [{ id: "c2", blocks: [text("h2", "Senere")] }] },
  ]);
  const store = url.split("/")[2];
  const sql = testDb();
  try {
    // The picture is in the store's media library with its small copy, as an upload leaves it.
    await sql`
      insert into commerce.media (store_id, kind, url, thumbnail_url, bucket, path, file_name, content_type)
      select id, 'image', ${big}, ${small}, 'product-media', ${`${store}/cabin.webp`}, 'cabin.webp', 'image/webp'
      from commerce.stores where slug = ${store}`;
  } finally {
    await sql.end();
  }
  await page.goto(url);
  const first = page.locator('div[aria-hidden] > img[src]').first();
  await expect(first).toHaveAttribute("loading", "eager");
  await expect(first).toHaveAttribute("fetchpriority", "high");
  await expect(first).toHaveAttribute("srcset", `${small} 480w, ${big} 1600w`);
  const later = page.locator('div[aria-hidden] > img[src]').nth(1);
  await expect(later).toHaveAttribute("loading", "lazy");
  // Blurred, the small copy is all it needs.
  await expect(later).toHaveAttribute("src", small);
});

test("a full-width picture on a 2x phone and a two-column picture on a 3x phone draw the 800 px copy", async ({ browser }) => {
  test.setTimeout(120_000);
  // The media library keeps one row per address: each run's picture has its own. The files are the site's own public ones, so the
  // browser can fetch them.
  const run = Date.now().toString(36);
  const big = `${base}/demo/cabin.svg?run=${run}&w=1600`;
  const medium = `${base}/demo/cabin.svg?run=${run}&w=800`;
  const small = `${base}/demo/mug.svg?run=${run}`;
  const picture = (id: string) => ({ id, type: "image", image: { url: big, width: 1600, height: 900, alt: "Hytte" } });
  const url = await storePageRows("ytelse-bilde", [
    { id: "r1", type: "row", layout: "1", columns: [{ id: "c1", blocks: [picture("p1")] }] },
    {
      id: "r2",
      type: "row",
      layout: "2",
      stack: false,
      columns: [
        { id: "c2", blocks: [picture("p2")] },
        { id: "c3", blocks: [{ id: "h1", type: "heading", text: "Ved siden av", level: 2 }] },
      ],
    },
  ]);
  const store = url.split("/")[2];
  const sql = testDb();
  try {
    // The picture is in the store's media library with its small and 800 px copies, as an upload leaves it.
    await sql`
      insert into commerce.media (store_id, kind, url, thumbnail_url, medium_url, bucket, path, file_name, content_type, width, height)
      select id, 'image', ${big}, ${small}, ${medium}, 'product-media', ${`${store}/cabin.webp`}, 'cabin.webp', 'image/webp', 1600, 900
      from commerce.stores where slug = ${store}`;
  } finally {
    await sql.end();
  }
  const size = { width: 390, height: 844 };
  const source = (img: import("@playwright/test").Locator) => img.evaluate((el) => (el as HTMLImageElement).currentSrc);
  const twoX = await browser.newContext({ viewport: size, screen: size, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const threeX = await browser.newContext({ viewport: size, screen: size, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  try {
    const first = await twoX.newPage();
    await first.goto(url);
    await expect.poll(() => source(first.locator('img[alt="Hytte"]').first())).toBe(medium);
    // Chromium draws a picture from a larger copy the page already holds: once the full-width picture's 1,600 px file has arrived, the
    // two-column picture can take it in place of the 800 px copy its `sizes` asks for (main red on 286c5a7, #94: one request, for the large
    // file). So this page never gets the large file, and the copy left is the one `sizes` chooses.
    const second = await threeX.newPage();
    await second.route((address) => address.href === big, (route) => route.abort());
    await second.goto(url);
    await expect.poll(() => source(second.locator('img[alt="Hytte"]').nth(1))).toBe(medium);
    // At 3x a full-width picture needs 1,170 pixels, so the large file is right there.
    const third = await threeX.newPage();
    await third.goto(url);
    await expect.poll(() => source(third.locator('img[alt="Hytte"]').first())).toBe(big);
  } finally {
    await twoX.close();
    await threeX.close();
  }
});

test("a product tile takes the 800 px copy on a 3x phone, and no tile or gallery picture is fetched more than 1.5 times too wide (bloat review 0.33)", async ({ browser }) => {
  test.setTimeout(120_000);
  // A store of its own, nothing of it cached yet: its products' first pictures are three real files of 480, 800 and 1,600 px, as an
  // upload leaves a picture wider than 800 px, with this run's own addresses (the media library keeps one row per address).
  const { slug, id } = await testStore("tre-filer");
  const run = Date.now().toString(36);
  const file = (width: number) => `${base}/demo/e2e/tile-${width}.webp?run=${run}`;
  const sql = testDb();
  try {
    await sql`
      update commerce.product_media pm set url = ${file(1600)}, thumbnail_url = ${file(480)}
      where pm.store_id = ${id} and pm.position = (select min(o.position) from commerce.product_media o where o.product_id = pm.product_id)`;
    await sql`
      insert into commerce.media (store_id, kind, url, thumbnail_url, medium_url, bucket, path, file_name, content_type, width, height)
      values (${id}, 'image', ${file(1600)}, ${file(480)}, ${file(800)}, 'product-media', ${`${id}/tile.webp`}, 'tile.webp', 'image/webp', 1600, 800)`;
  } finally {
    await sql.end();
  }

  const FILES = [480, 800, 1600];
  /** Which file the browser took, and whether it is at most 1.5 times what the box needs, or the smallest file that covers it. */
  const fetched = async (img: import("@playwright/test").Locator) => {
    await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).currentSrc), { timeout: 15_000 }).toMatch(/tile-\d+\.webp/);
    const { src, box, ratio } = await img.evaluate((el) => ({
      src: (el as HTMLImageElement).currentSrc,
      box: el.getBoundingClientRect().width,
      ratio: window.devicePixelRatio,
    }));
    const fileWidth = Number(src.match(/tile-(\d+)\.webp/)?.[1]);
    const needed = Math.ceil(box * ratio);
    const smallestEnough = FILES.find((width) => width >= needed) ?? FILES[FILES.length - 1];
    return { src, fileWidth, needed, fits: fileWidth <= 1.5 * needed || fileWidth === smallestEnough };
  };

  for (const device of [
    { width: 390, height: 844, scale: 2, tile: 480 },
    { width: 390, height: 844, scale: 3, tile: 800 },
    { width: 360, height: 800, scale: 3, tile: 480 },
  ]) {
    // The screen as a phone's, the size of its viewport: left at the project's desktop screen (1920 px), Chromium's preload of the first
    // tile reads its `sizes` against that screen and fetches the 1,600 px file, which no phone does.
    const size = { width: device.width, height: device.height };
    const context = await browser.newContext({ viewport: size, screen: size, deviceScaleFactor: device.scale, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    try {
      await page.goto(`/s/${slug}/products`);
      const card = page.locator("li.product-card").filter({ has: page.locator("img.product-card-image") }).first();
      const tile = card.locator("img.product-card-image");
      await expect(tile).toHaveAttribute("srcset", `${file(480)} 480w, ${file(800)} 800w, ${file(1600)} 1600w`);
      const onTile = await fetched(tile);
      const at = `${device.width} px at ${device.scale}x`;
      if (device.tile) expect(onTile.src, `tile ${at}: ${JSON.stringify(onTile)}`).toMatch(new RegExp(`tile-${device.tile}\\.webp`));
      expect(onTile.fits, `tile ${at}: ${JSON.stringify(onTile)}`).toBe(true);

      // The product page's main gallery picture, from the same three files.
      const href = await card.locator("h2 a").getAttribute("href");
      await page.goto(href!);
      const main = page.locator('[aria-roledescription="slide"] img').first();
      const onGallery = await fetched(main);
      expect(onGallery.fits, `gallery ${at}: ${JSON.stringify(onGallery)}`).toBe(true);
    } finally {
      await context.close();
    }
  }
});

/**
 * Five pages as a phone loads them, from a cold cache until the network has been quiet for three seconds (bloat review step 1.3): the
 * bytes on the wire (`wire`: body and headers of every request), the script files the page's HTML did not name (`lateScripts` and
 * `lateScriptBytes`, decoded: one file more fails, and the bytes have room of max(2,000, 2 %), as everyday code moves shared chunks by a few bytes), the page's own fetches that are not the router's
 * (`ownFetches`: the visit count, the tiles' call) and every request to another host (none is allowed). `wire` is its figure plus 4 %,
 * rounded up to the next 1,000. Measured on the build of 17 November 2026 (three runs: the largest wire of each page is the figure: the front page 351,687, the product page 370,098, /products 360,361, /om-oss 405,020 and the cart 410,890 bytes; the late scripts, 3, 4, 3, 7 and 5 files, were the same each time). Each wire budget fell
 * by 13,000 on 15 December 2026: the site's stylesheet, which every one of these pages links, fell 13,516 bytes gzip (bloat review step 2.11). A budget only falls.
 * `ownFetches` is 1 since bloat review step 2.4: the demo store sells in three countries, so each page asks `/api/shop/mine` once for the
 * country suggestion, which the page drew per request before (a store in one country with no marker cookie asks nothing: wishlist.spec).
 */
const WIRE_BUDGETS: Record<string, { wire: number; lateScripts: number; lateScriptBytes: number; ownFetches: number }> = {
  "/s/demo/no": { wire: 353_000, lateScripts: 3, lateScriptBytes: 61_416, ownFetches: 1 },
  "/s/demo/no/p/demo-keramikkopp": { wire: 372_000, lateScripts: 4, lateScriptBytes: 65_979, ownFetches: 1 },
  "/s/demo/no/products": { wire: 362_000, lateScripts: 3, lateScriptBytes: 61_416, ownFetches: 1 },
  "/s/demo/no/om-oss": { wire: 409_000, lateScripts: 7, lateScriptBytes: 197_608, ownFetches: 1 },
  "/s/demo/no/cart": { wire: 415_000, lateScripts: 5, lateScriptBytes: 81_954, ownFetches: 1 },
};

const QUIET_MS = 3_000;

for (const [path, budget] of Object.entries(WIRE_BUDGETS)) {
  test(`${path} on a phone: bytes on the wire, late scripts and the page's own calls stay within their budgets`, async ({ browser }) => {
    test.setTimeout(120_000);
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    try {
      const firstTags = new Set(scriptAddresses(await (await context.request.get(path)).text()).map((url) => url.split("#")[0]));
      const requests: Promise<{ url: string; type: string; bytes: number; router: boolean; bodyLength: number }>[] = [];
      const last: string[] = [];
      let moved = Date.now();
      page.on("request", (request) => {
        moved = Date.now();
        last.push(request.url());
      });
      page.on("requestfinished", (request) => {
        moved = Date.now();
        requests.push(
          (async () => {
            const headers = await request.allHeaders();
            const sizes = await request.sizes();
            const type = request.resourceType();
            const bodyLength = type === "script" ? ((await (await request.response())?.body().catch(() => null))?.length ?? 0) : 0;
            return {
              url: request.url(),
              type,
              bytes: sizes.responseBodySize + sizes.responseHeadersSize,
              router: "next-router-prefetch" in headers || "next-router-segment-prefetch" in headers || "rsc" in headers,
              bodyLength,
            };
          })().catch(() => ({ url: request.url(), type: "", bytes: 0, router: false, bodyLength: 0 })),
        );
      });
      page.on("requestfailed", () => {
        moved = Date.now();
      });
      await page.goto(path, { waitUntil: "load" });
      const giveUp = Date.now() + 30_000;
      while (Date.now() - moved < QUIET_MS) {
        if (Date.now() > giveUp) throw new Error(`${path}: the page never went quiet; the last requests: ${last.slice(-5).join(", ")}`);
        await page.waitForTimeout(250);
      }
      const seen = await Promise.all(requests);
      const wire = seen.reduce((sum, r) => sum + r.bytes, 0);
      const late = seen.filter((r) => r.type === "script" && !firstTags.has(r.url.split("#")[0]));
      const lateScripts = late.length;
      const lateScriptBytes = late.reduce((sum, r) => sum + r.bodyLength, 0);
      const otherHosts = seen.filter((r) => new URL(r.url).host !== new URL(base).host && !r.url.startsWith("data:") && !r.url.startsWith("blob:")).map((r) => r.url);
      const ownFetches = seen.filter((r) => (r.type === "fetch" || r.type === "xhr") && !r.router).length;
      if (MEASURE) {
        console.log(`[wire] ${path} ${wire} ${lateScripts} ${lateScriptBytes} ${ownFetches} ${otherHosts.length}`);
        return;
      }
      const text = `${path}: wire ${wire}, late scripts ${lateScripts} (${lateScriptBytes} bytes: ${late.map((r) => r.url).join(", ")}), own fetches ${ownFetches}`;
      expect(wire, text).toBeLessThan(budget.wire);
      // A late script more fails; its bytes have room, as everyday code changes shared chunks by a few bytes. A fall is a note.
      expect(lateScripts, text).toBeLessThanOrEqual(budget.lateScripts);
      expect(lateScriptBytes, text).toBeLessThanOrEqual(budget.lateScriptBytes + Math.max(2_000, Math.round(budget.lateScriptBytes * 0.02)));
      if (lateScripts < budget.lateScripts) console.info(`[wire] ${path}: ${lateScripts} late scripts, budget ${budget.lateScripts}; lower it`);
      expect(ownFetches, text).toBeLessThanOrEqual(budget.ownFetches);
      expect(otherHosts, `${path} asked another host for these`).toEqual([]);
    } finally {
      await context.close();
    }
  });
}

/**
 * The demo store's front page and a product page as a phone loads them (D336): the bytes sent over the wire, the largest picture and
 * the time to the page's first byte, each under its budget. Bytes are as transferred (compressed), counted from every response the
 * page asked for until two seconds after it loaded; the first load is cold (its bytes are the weight), and the first byte is the
 * median of the three loads after it. Measured on the build of 2026-10-27: the front page 311 KB, the product page 331 KB, the largest
 * picture about 1 KB (the demo's pictures are drawings), the first byte under 10 ms. The weight is the page's wire budget above (one number per page; this load waits two seconds, the other until three quiet ones). The budgets leave room for ordinary growth and a
 * slower runner: a change that passes one is a regression to look at, not a number to raise.
 */
const SPEED_BUDGETS = {
  "/s/demo/no": { weight: WIRE_BUDGETS["/s/demo/no"].wire, largestPicture: 200_000, firstByteMs: 250 },
  "/s/demo/no/p/demo-keramikkopp": { weight: WIRE_BUDGETS["/s/demo/no/p/demo-keramikkopp"].wire, largestPicture: 200_000, firstByteMs: 250 },
};

for (const [path, budget] of Object.entries(SPEED_BUDGETS)) {
  test(`${path} stays within its page weight, largest picture and first byte budget`, async ({ browser }) => {
    test.setTimeout(120_000);
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    try {
      const firstBytes: number[] = [];
      let weight = 0;
      let largestPicture = 0;
      for (let load = 0; load < 4; load++) {
        const sizes: Promise<{ bytes: number; picture: boolean }>[] = [];
        const counting = (response: import("@playwright/test").Response) => {
          sizes.push(
            response
              .request()
              .sizes()
              .then((s) => ({ bytes: s.responseBodySize + s.responseHeadersSize, picture: response.request().resourceType() === "image" }))
              .catch(() => ({ bytes: 0, picture: false })),
          );
        };
        page.on("response", counting);
        await page.goto(path, { waitUntil: "load" });
        // What the page asks for after it has loaded (pictures coming near, the late scripts): a quiet moment, not "network idle",
        // which a page that keeps a connection open never reaches.
        await page.waitForTimeout(2_000);
        page.off("response", counting);
        if (load === 0) {
          // The first load is the cold one, as a new visitor's: what it transfers is the page's weight. The browser's cache then
          // serves the rest, so later loads only time the first byte.
          const all = await Promise.all(sizes);
          weight = all.reduce((sum, s) => sum + s.bytes, 0);
          largestPicture = Math.max(0, ...all.filter((s) => s.picture).map((s) => s.bytes));
          continue;
        }
        firstBytes.push(await page.evaluate(() => {
          const [nav] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
          return nav.responseStart - nav.requestStart;
        }));
      }
      const firstByte = firstBytes.sort((a, b) => a - b)[1];
      const measured = `${path}: ${weight} bytes, largest picture ${largestPicture} bytes, first byte ${firstByte.toFixed(0)} ms`;
      console.log(measured);
      expect(weight, measured).toBeLessThan(budget.weight);
      expect(largestPicture, measured).toBeLessThan(budget.largestPicture);
      expect(firstByte, measured).toBeLessThan(budget.firstByteMs);
    } finally {
      await context.close();
    }
  });
}

/**
 * A store on a launch theme (bloat review step 1.6): `e2e-orbit`, which `pnpm seed:themed` (e2e/seed/themed-store.seed.ts) makes before
 * the build through the platform's own functions: a demo store wearing Orbit whole on its own content, with its header, footer, product
 * layout, two font families (Unbounded and Manrope, installed from e2e/fixtures/fonts) and its photographs with all three stored sizes.
 * Four pages are held, each figure at its first measure plus 5 % (rounded up to the next 500 for characters and bytes): the home, its first
 * product's page, the products listing and the about page (a built page). For each: the document, its payload and `<main>`
 * (`documentOf()`), the characters inside `<style>` elements, and `identicalRows`, the rows (`[data-row]`) in `<main>` whose outer HTML
 * equals another's (held at the count measured). For the home also: each linked stylesheet by its address's pattern (raw bytes; a new one
 * fails), the font files a phone loads from a cold cache (at most 2 files and 80,000 bytes, each named in one of the font stylesheets
 * the document links: not preloaded since D1007, as every face swaps and a preload took the site's stylesheet's bandwidth), the pictures a 3x phone draws (none from a file more than 1.5 times as wide as its box; their
 * transferred bytes), and the router requests after load, read to the footer (the count plus 2). Orbit's home as stored is held too.
 * Measured on the build of 18 November 2026 (four runs): the home 216,550 / 154,157 / 22,855, style text 17,224; the product page 177,126
 * / 124,513 / 10,533 and 11,376; the listing 192,183 / 136,556 / 10,444 and 11,373; the about page 153,134 / 112,645 / 4,833 and 12,709;
 * no identical rows; the stylesheets 217,830, 584 and 576 bytes; two font files of 75,740 bytes together; pictures at 3x 142,903 bytes
 * (none too wide, on 4G: the test pins it); 21 router requests. The first request after the server starts streams the product page in another order (tens of
 * bytes); later runs are identical. A first figure is not the end: after phase 2 the themed pages are judged against the bare
 * store's bars (docs/rules/budgets.md). `E2E_MEASURE=1` prints each figure as `[themed] <page> <measure> <value>` and holds none.
 * Without the seed a local run skips them; in CI a missing store fails.
 */
const THEMED_PAGES = ["home", "product", "products", "page"] as const;
type ThemedPage = (typeof THEMED_PAGES)[number];

const THEMED_BUDGETS: Record<ThemedPage, { document: number; payload: number; main: number; styleText: number; identicalRows: number }> = {
  home: { document: 227_500, payload: 162_000, main: 24_000, styleText: 18_500, identicalRows: 0 },
  product: { document: 186_000, payload: 131_000, main: 11_500, styleText: 12_000, identicalRows: 0 },
  products: { document: 202_000, payload: 143_500, main: 11_000, styleText: 12_000, identicalRows: 0 },
  page: { document: 161_000, payload: 118_500, main: 5_500, styleText: 13_500, identicalRows: 0 },
};

/** The themed home's stylesheets, by the pattern of their address: the build's one file and the two families' sheets. Raw bytes plus 5 %, to the byte
 * (the build's file: 132,964 at bloat review step 2.11, measured 14 December 2026; 113,817 without motion.css, step 2.49, 16 December). Orbit draws
 * no builder motion, so it links no motion sheet (`/kaizen/motion.*.css`). */
const THEMED_STYLESHEETS: Record<string, number> = {
  "/_next/static/chunks/*.css": 119_508,
  "/api/fonts/css/unbounded": 614,
  "/api/fonts/css/manrope": 605,
};

/** The themed home on a phone: its font files, its pictures' transferred bytes on a 3x phone, and its router requests (the count plus 2). */
const THEMED_HOME = { fontFiles: 2, fontBytes: 80_000, pictureBytes: 150_500, routerRequests: 23 };

/**
 * Orbit's home as stored (`octet_length(published::text)`): the brief's bar was 11,100 bytes; the first seeded figure is 11,384 (its six
 * pictures' full addresses on the test server), held at that figure rounded up to the next 100, as a ceiling already passed is held.
 */
const THEMED_HOME_STORED = 11_400;

/** A stylesheet's address as a pattern: the build's hashed file names folded, the query left off. */
const sheetPattern = (href: string) =>
  new URL(href, base).pathname
    .replace(/^\/_next\/static\/chunks\/[^/]+\.css$/, "/_next/static/chunks/*.css")
    .replace(/^\/kaizen\/motion\.[0-9a-f]{8}\.css$/, "/kaizen/motion.*.css");

/** A reader's pace (as e2e/prefetch.spec.ts reads): down 400 px every 300 ms to the bottom, then 3 s more for what the footer's links ask for. */
async function readToFooter(page: Page) {
  for (let step = 0; step < 300; step++) {
    const atEnd = await page.evaluate(() => {
      window.scrollBy(0, 400);
      return window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
    });
    if (atEnd) break;
    await page.waitForTimeout(300);
  }
  await page.waitForTimeout(3000);
}

/** A router request, as e2e/prefetch.spec.ts's `watch()` tells one: it carries one of Next's prefetch headers. */
const ROUTER_HEADERS = ["next-router-prefetch", "next-router-segment-prefetch"];

test.describe("a store on a launch theme (Orbit)", () => {
  const addresses = {} as Record<ThemedPage, string>;
  let homeStored = 0;

  test.beforeAll(async () => {
    const sql = testDb();
    try {
      const [store] = await sql`
        select s.id, s.country,
          (select count(*)::int from commerce.markets m where m.store_id = s.id and m.active) as markets,
          (select lower(m.code) from commerce.markets m where m.store_id = s.id and m.active order by m.code <> coalesce(s.country, 'NO'), m.code limit 1) as market,
          (select p.handle from commerce.products p where p.store_id = s.id and p.status = 'active' order by p.created_at, p.handle limit 1) as product,
          (select octet_length(pg.published::text) from commerce.pages pg where pg.id = s.front_page_id and pg.store_id = s.id) as home
        from commerce.stores s where s.slug = 'e2e-orbit'`;
      if (!store) {
        if (process.env.CI) throw new Error("The store e2e-orbit is missing: CI seeds it before the build (pnpm seed:themed)");
        test.skip(true, "no store e2e-orbit: run pnpm seed:themed before the build");
        return;
      }
      const root = Number(store.markets) > 1 ? `/s/e2e-orbit/${store.market}` : "/s/e2e-orbit";
      addresses.home = root;
      addresses.product = `${root}/p/${store.product}`;
      addresses.products = `${root}/products`;
      addresses.page = `${root}/about`;
      homeStored = Number(store.home);
    } finally {
      await sql.end();
    }
  });

  test("Orbit's home as stored stays within its bytes", () => {
    if (MEASURE) {
      console.log(`[themed] home stored ${homeStored}`);
      return;
    }
    expect(homeStored, "octet_length(published::text) of the home page").toBeLessThanOrEqual(THEMED_HOME_STORED);
  });

  for (const key of THEMED_PAGES) {
    test(`the themed ${key}: document, payload, main, style text and identical rows`, async ({ browser, page }) => {
      const address = addresses[key];
      const measured = await documentOf(page, address);
      const html = await (await page.request.get(address)).text();
      const styleText = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].reduce((sum, match) => sum + match[1].length, 0);
      // The rows as the server drew them: a context without JavaScript keeps the HTML as sent.
      const plain = await browser.newContext({ javaScriptEnabled: false });
      let identicalRows = 0;
      try {
        const raw = await plain.newPage();
        await raw.goto(address);
        const rows = await raw.locator("main [data-row]").evaluateAll((els) => els.map((el) => el.outerHTML));
        identicalRows = rows.filter((row, i) => rows.some((other, j) => j !== i && other === row)).length;
      } finally {
        await plain.close();
      }
      const figures = { ...measured, styleText, identicalRows };
      if (MEASURE) {
        for (const [measure, value] of Object.entries(figures)) console.log(`[themed] ${key} ${measure} ${value}`);
        return;
      }
      const budget = THEMED_BUDGETS[key];
      const text = `${address}: ${JSON.stringify(figures)}`;
      expect(figures.document, text).toBeLessThan(budget.document);
      expect(figures.payload, text).toBeLessThan(budget.payload);
      expect(figures.main, text).toBeLessThan(budget.main);
      expect(figures.styleText, text).toBeLessThan(budget.styleText);
      expect(figures.identicalRows, text).toBeLessThanOrEqual(budget.identicalRows);
    });
  }

  test("the themed home's stylesheets: each file's bytes, and no new sheet", async ({ page }) => {
    const html = await (await page.request.get(addresses.home)).text();
    const hrefs = [
      ...new Set(
        [...html.matchAll(/<link\b[^>]*>/g)]
          .map((match) => match[0])
          .filter((tag) => /\srel="stylesheet"/i.test(tag))
          .map((tag) => /\shref="([^"]+)"/.exec(tag)?.[1])
          .filter((href): href is string => Boolean(href))
          .map((href) => href.replaceAll("&amp;", "&")),
      ),
    ];
    const sheets = await Promise.all(hrefs.map(async (href) => ({ pattern: sheetPattern(href), bytes: (await (await page.request.get(href)).body()).length })));
    if (MEASURE) {
      for (const sheet of sheets) console.log(`[themed] home stylesheet ${sheet.pattern} ${sheet.bytes}`);
      return;
    }
    const text = `${addresses.home} stylesheets: ${JSON.stringify(sheets)}`;
    expect(sheets.map((sheet) => sheet.pattern).sort(), text).toEqual(Object.keys(THEMED_STYLESHEETS).sort());
    // At most three of the build's own, beside the two font sheets.
    expect(sheets.filter((sheet) => !sheet.pattern.startsWith("/api/fonts/")).length, text).toBeLessThanOrEqual(3);
    for (const sheet of sheets) expect(sheet.bytes, text).toBeLessThan(THEMED_STYLESHEETS[sheet.pattern]);
  });

  test("the themed home on a phone: at most two font files and 80 KB, each named in its font stylesheets", async ({ browser }) => {
    test.setTimeout(120_000);
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    try {
      const fonts: Promise<{ url: string; bytes: number }>[] = [];
      let moved = Date.now();
      page.on("request", () => {
        moved = Date.now();
      });
      page.on("requestfinished", (request) => {
        moved = Date.now();
        if (request.resourceType() !== "font") return;
        fonts.push(
          (async () => ({ url: new URL(request.url()).pathname, bytes: (await (await request.response())?.body().catch(() => null))?.length ?? 0 }))(),
        );
      });
      const response = await page.goto(addresses.home, { waitUntil: "load" });
      const giveUp = Date.now() + 30_000;
      while (Date.now() - moved < QUIET_MS) {
        if (Date.now() > giveUp) throw new Error(`${addresses.home}: the page never went quiet`);
        await page.waitForTimeout(250);
      }
      const files = await Promise.all(fonts);
      const bytes = files.reduce((sum, file) => sum + file.bytes, 0);
      // Named in a font stylesheet the document links (D1007: not preloaded), so no file is fetched that the page does not ask for.
      const html = (await response?.text()) ?? "";
      const sheets = [...new Set([...html.matchAll(/href="(\/api\/fonts\/css\/[^"]+)"/g)].map((m) => m[1].replaceAll("&amp;", "&")))];
      const named = (await Promise.all(sheets.map(async (sheet) => (await page.request.get(new URL(sheet, base).href)).text())))
        .flatMap((css) => [...css.matchAll(/url\((\/api\/fonts\/files\/[0-9a-f]{32}\.woff2)\)/g)].map((m) => m[1]));
      if (MEASURE) {
        console.log(`[themed] home fontFiles ${files.length}`);
        console.log(`[themed] home fontBytes ${bytes}`);
        return;
      }
      const text = `${addresses.home} fonts: ${JSON.stringify(files)}; named in its font stylesheets: ${[...new Set(named)].join(", ")}`;
      expect(files.length, text).toBeLessThanOrEqual(THEMED_HOME.fontFiles);
      expect(bytes, text).toBeLessThanOrEqual(THEMED_HOME.fontBytes);
      expect(files.filter((file) => !named.includes(file.url)).map((file) => file.url), text).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test("the themed home on a 3x phone: no picture from a file more than 1.5 times too wide, and its pictures' bytes", async ({ browser }) => {
    test.setTimeout(120_000);
    const size = { width: 390, height: 844 };
    const context = await browser.newContext({ viewport: size, screen: size, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    try {
      // A phone on 4G, whatever this machine's own network reads as: Chromium loads a lazy picture 1,250 px ahead of the screen on 4G and
      // 2,500 px on 3G, and CI's runner reads as 3G, where two more tiles load (deep sky and charts: 223,837 bytes on 18 November 2026).
      const cdp = await context.newCDPSession(page);
      await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 20, downloadThroughput: 1_250_000, uploadThroughput: 1_250_000 });
      const pictures: Promise<number>[] = [];
      let moved = Date.now();
      page.on("request", () => {
        moved = Date.now();
      });
      page.on("requestfinished", (request) => {
        moved = Date.now();
        if (request.resourceType() !== "image") return;
        pictures.push(
          request
            .sizes()
            .then((s) => s.responseBodySize + s.responseHeadersSize)
            .catch(() => 0),
        );
      });
      await page.goto(addresses.home, { waitUntil: "load" });
      const giveUp = Date.now() + 30_000;
      while (Date.now() - moved < QUIET_MS) {
        if (Date.now() > giveUp) throw new Error(`${addresses.home}: the page never went quiet`);
        await page.waitForTimeout(250);
      }
      const bytes = (await Promise.all(pictures)).reduce((sum, n) => sum + n, 0);
      // Every picture in view after load: the file's width against what its box needs at 3x.
      const tooWide = await page.evaluate(() =>
        [...document.querySelectorAll("img")]
          .filter((img) => {
            const box = img.getBoundingClientRect();
            return img.complete && img.naturalWidth > 0 && box.width > 0 && box.bottom > 0 && box.top < window.innerHeight;
          })
          .map((img) => ({ src: img.currentSrc, ratio: img.naturalWidth / (img.getBoundingClientRect().width * 3) }))
          .filter((seen) => seen.ratio > 1.5),
      );
      if (MEASURE) {
        console.log(`[themed] home pictureBytes ${bytes}`);
        console.log(`[themed] home tooWide ${tooWide.length}`);
        return;
      }
      expect(tooWide, `pictures drawn from a file more than 1.5 times as wide as their box at 3x`).toEqual([]);
      expect(bytes, `${addresses.home}: picture bytes on a 3x phone`).toBeLessThan(THEMED_HOME.pictureBytes);
    } finally {
      await context.close();
    }
  });

  test("the themed home's router requests on a phone, read to the footer, and it goes quiet", async ({ browser }) => {
    test.setTimeout(120_000);
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    try {
      const routed: Promise<boolean>[] = [];
      let lastRouter = Date.now();
      page.on("request", (request) => {
        routed.push(
          request.allHeaders().then((headers) => {
            const router = ROUTER_HEADERS.some((name) => name in headers);
            if (router) lastRouter = Date.now();
            return router;
          }),
        );
      });
      await page.goto(addresses.home);
      await readToFooter(page);
      const giveUp = Date.now() + 30_000;
      while (Date.now() - lastRouter < 3_000) {
        if (Date.now() > giveUp) throw new Error(`${addresses.home}: never went quiet`);
        await page.waitForTimeout(250);
      }
      const count = (await Promise.all(routed)).filter(Boolean).length;
      if (MEASURE) {
        console.log(`[themed] home routerRequests ${count}`);
        return;
      }
      expect(count, `router requests of ${addresses.home}`).toBeLessThanOrEqual(THEMED_HOME.routerRequests);
    } finally {
      await context.close();
    }
  });
});

/**
 * The money path (bloat review step 1.7): a cart with two lines and the checkout at its payment step, on a phone. A store made for the run
 * (`testStore("betaling")`, the template's catalogue) takes payments in test mode through rows made with SQL, as e2e/draft-pay.spec.ts
 * makes them. Its checkout opens Stripe's session only with Kaizena Flow's platform keys, so these pages are asked of the second server of
 * the same build (playwright.config.ts, `E2E_MONEY_BASE`): its keys are dummy values in Stripe's test shape, and its Stripe calls go to
 * the stand-in e2e/fixtures/stripe-stub.mjs (`STRIPE_TEST_URL` with `STRIPE_ALLOW_TEST_URL=1`, never on Vercel). In the browser,
 * https://js.stripe.com/** is routed to e2e/fixtures/stripe-js-stub.js, which draws the payment form as a box; every other host is
 * aborted and listed, and the list must be empty. Held for each page: its first scripts and its document (`firstScripts()` and
 * `documentOf()` on the page's address, fetched with the shopper's cookies), the router requests the page asks for (by referrer) until
 * three quiet seconds, none on the checkout in three seconds on its settled payment form, and the requests to another host: none on the cart,
 * exactly one, the provider's script, on the checkout. The routed script's real size is not known here: the nightly production run of
 * step 1.14 reads the real script's bytes, so no wire figure is held for these pages. Each figure is its first measure plus 5 % (bytes and
 * characters rounded up to the next 500, counts up to the next whole), measured on the build of 18 November 2026 on a fresh database and
 * again after the whole suite (five runs each, the same figures): the cart 729,906 / 99,324 / 69,173 / 406 and 19 router requests, the
 * checkout 729,906 / 89,441 / 64,402 / 401 and 18. The stand-in's boxes are about as tall as Stripe's elements: shorter, they pulled the
 * page's lower links into view after the form showed (2 to 5 router requests in 4 runs of 11). The stand-in's form shows at once, before
 * Stripe's real one could, so a prefetch the page's hydration starts can still land between the form showing and the page settling (two
 * for the cart's link in 2 runs of 2 on a busy machine): those count in the total, and the window held at none starts once it settles.
 * Bloat review step 2.6 (links state what they may fetch ahead): router requests measured on 19 November 2026 at 7 for the cart (15 before
 * it, after step 2.4's fix) and 3 for the checkout (18), twice the same; each is held at the count plus 2, as e2e/prefetch.spec.ts's rows are.
 * After phase 2
 * the two-line cart is judged against the bare store's bars, and the checkout at its payment step has first scripts of at most 670,000
 * bytes (docs/rules/budgets.md). `E2E_MEASURE=1` prints each figure as `[money] <page> <measure> <value>`, holds none, and keeps the
 * shopper's browser state in e2e/.auth/money.json for docs/audits/bloat-review-2026-11/scripts/measure-routes.mjs.
 */
const MONEY_BASE = process.env.E2E_MONEY_BASE;

type MoneyPage = "cart" | "checkout";

const MONEY_BUDGETS: Record<MoneyPage, { firstScripts: number; document: number; payload: number; main: number; routerRequests: number; thirdParty: number }> = {
  cart: { firstScripts: 766_500, document: 104_500, payload: 73_000, main: 500, routerRequests: 9, thirdParty: 0 },
  checkout: { firstScripts: 766_500, document: 94_000, payload: 68_000, main: 500, routerRequests: 5, thirdParty: 1 },
};

test.describe("the money path", () => {
  let slug = "";
  let handles: string[] = [];

  test.beforeAll(async () => {
    if (!MONEY_BASE) {
      if (process.env.CI) throw new Error("The money path's server is missing: playwright.config.ts starts it unless E2E_CUSTOM_HOSTS or E2E_SIGNED_IN is set");
      test.skip(true, "no second server for the money path (E2E_CUSTOM_HOSTS or E2E_SIGNED_IN is set)");
      return;
    }
    const store = await testStore("betaling");
    slug = store.slug;
    const sql = testDb();
    try {
      // Payments on in test mode with an active account; every payment method already asked for, so nothing asks Stripe for more.
      await sql`
        insert into commerce.payment_providers (store_id, provider, enabled, active_mode) values (${store.id}, 'stripe', true, 'test')
        on conflict (store_id, provider) do update set enabled = true, active_mode = 'test'`;
      await sql`
        insert into commerce.stripe_accounts (store_id, mode, account_id, card_payments, requirements_due, payment_methods_requested)
        values (${store.id}, 'test', ${`acct_E2E${Date.now()}`}, 'active', false, ${PAYMENT_CAPABILITIES})
        on conflict (store_id, mode) do update set card_payments = 'active', requirements_due = false, payment_methods_requested = excluded.payment_methods_requested`;
      // Two of the template's own products, in stock (the specs add others to the template as they run, so none is picked by order).
      const products = await sql`
        select distinct p.handle from commerce.products p join commerce.product_variants v on v.store_id = p.store_id and v.product_id = p.id
        join commerce.variant_availability a on a.variant_id = v.id
        where p.store_id = ${store.id} and p.status = 'active' and a.in_stock > 0 and p.handle in ('demo-notatbok', 'demo-handlenett')
        order by p.handle desc`;
      handles = products.map((row) => String(row.handle));
      expect(handles, "the notebook and the shopping bag, in stock").toEqual(["demo-notatbok", "demo-handlenett"]);
    } finally {
      await sql.end();
    }
  });

  test("a cart with two lines and the checkout at its payment step: first scripts, document, router requests and other hosts", async ({ browser }) => {
    test.setTimeout(180_000);
    const money = MONEY_BASE!;
    const host = new URL(money).host;
    const context = await browser.newContext({ baseURL: money, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const provider: string[] = [];
    const aborted: string[] = [];
    await context.route(
      (url) => url.host !== host,
      (route) => {
        const url = route.request().url();
        if (url.startsWith("https://js.stripe.com/")) {
          provider.push(url);
          return route.fulfill({ path: join(__dirname, "fixtures", "stripe-js-stub.js"), contentType: "text/javascript" });
        }
        aborted.push(url);
        return route.abort();
      },
    );
    const page = await context.newPage();
    // Every router request with the page that asked for it (its referrer), and the time of the last request of any kind.
    const routed: Promise<{ url: string; from: string } | null>[] = [];
    let moved = Date.now();
    page.on("request", (request) => {
      moved = Date.now();
      routed.push(
        request.allHeaders().then((headers) =>
          ROUTER_HEADERS.some((name) => name in headers) ? { url: request.url(), from: headers.referer ? new URL(headers.referer).pathname : "" } : null,
        ),
      );
    });
    page.on("requestfinished", () => {
      moved = Date.now();
    });
    page.on("requestfailed", () => {
      moved = Date.now();
    });
    const quiet = async (what: string) => {
      const giveUp = Date.now() + 30_000;
      while (Date.now() - moved < QUIET_MS) {
        if (Date.now() > giveUp) throw new Error(`${what}: the page never went quiet`);
        await page.waitForTimeout(250);
      }
    };
    /** The router requests a page asked for, from the `from`-th request seen on. */
    const routerRequestsOf = async (path: string, from = 0) =>
      (await Promise.all(routed.slice(from))).filter((seen) => seen !== null && seen.from === path).map((seen) => new URL(seen!.url).pathname);
    const routers: Record<MoneyPage, string[]> = { cart: [], checkout: [] };
    // The checkout's router requests from the moment the payment form shows until the page settles (printed: the stand-in's form shows
    // at once, so a prefetch the page's hydration starts can land after it), and while the shopper is on the settled form (none).
    let settling: string[] = [];
    let afterForm: string[] = [];
    const figures = {} as Record<MoneyPage, { firstScripts: number; document: number; payload: number; main: number; routerRequests: number; thirdParty: number }>;
    const measureHtml = async (address: string) => {
      const scripts = await firstScripts(page, address, money);
      return { firstScripts: scripts.reduce((sum, script) => sum + script.text.length, 0), ...(await documentOf(page, address)) };
    };
    try {
      for (const [index, handle] of handles.entries()) {
        await page.goto(`/s/${slug}/p/${handle}`);
        await page.getByRole("button", { name: "Legg i handlekurven", disabled: false }).first().click();
        await expect(page.getByRole("link", { name: `Handlekurv (${index + 1})` })).toBeVisible();
      }

      // The cart, loaded afresh: two lines, then quiet.
      const cart = `/s/${slug}/cart`;
      provider.length = 0;
      const cartFrom = routed.length;
      await page.goto(cart, { waitUntil: "load" });
      await expect(page.getByRole("button", { name: /Fjern/ }).filter({ visible: true })).toHaveCount(2);
      await quiet(cart);
      routers.cart = await routerRequestsOf(cart, cartFrom);
      figures.cart = { ...(await measureHtml(cart)), routerRequests: routers.cart.length, thirdParty: provider.length };
      if (MEASURE) await context.storageState({ path: "e2e/.auth/money.json" });

      // The checkout: the cart's button places the order and opens the session, and the page shows the payment form.
      const checkout = `/s/${slug}/checkout`;
      provider.length = 0;
      const checkoutFrom = routed.length;
      await page.getByRole("button", { name: "Til kassen" }).click();
      await expect(page).toHaveURL(new RegExp(`${checkout}$`));
      await expect(page.getByTestId("payment-form-stub")).toBeVisible({ timeout: 30_000 });
      const formShown = routed.length;
      await quiet("the checkout's payment step");
      // The shopper on the form: once the page has settled, three more seconds in which nothing asks the router.
      const settled = routed.length;
      await page.waitForTimeout(QUIET_MS);
      routers.checkout = await routerRequestsOf(checkout, checkoutFrom);
      settling = await routerRequestsOf(checkout, formShown);
      afterForm = await routerRequestsOf(checkout, settled);
      figures.checkout = { ...(await measureHtml(checkout)), routerRequests: routers.checkout.length, thirdParty: provider.length };
    } finally {
      await context.close();
    }

    if (MEASURE) {
      console.log(`[money] address cart /s/${slug}/cart`);
      console.log(`[money] address checkout /s/${slug}/checkout`);
      for (const key of ["cart", "checkout"] as const) {
        for (const [measure, value] of Object.entries(figures[key])) console.log(`[money] ${key} ${measure} ${value}`);
        for (const path of routers[key]) console.log(`[money] ${key} router ${path}`);
      }
      console.log(`[money] checkout routerWhileFormSettles ${settling.length}${settling.map((path) => ` ${path}`).join("")}`);
      console.log(`[money] checkout routerOnSettledForm ${afterForm.length}${afterForm.map((path) => ` ${path}`).join("")}`);
      console.log(`[money] other hosts ${aborted.length}`);
      return;
    }
    expect(aborted, "requests to a host that is neither the app's nor the payment provider's script").toEqual([]);
    expect(afterForm, "router requests of the checkout while the shopper is on its settled payment form").toEqual([]);
    for (const key of ["cart", "checkout"] as const) {
      const budget = MONEY_BUDGETS[key];
      const measured = figures[key];
      const text = `${key}: ${JSON.stringify(measured)}; router requests: ${routers[key].join(", ")}`;
      expect(measured.firstScripts, text).toBeLessThan(budget.firstScripts);
      expect(measured.document, text).toBeLessThan(budget.document);
      expect(measured.payload, text).toBeLessThan(budget.payload);
      expect(measured.main, text).toBeLessThan(budget.main);
      expect(measured.routerRequests, text).toBeLessThanOrEqual(budget.routerRequests);
      expect(measured.thirdParty, text).toBe(budget.thirdParty);
    }
  });
});

test("a page load's speed reaches the store's report when the visitor closes the tab, and nothing with Do Not Track (D336)", async ({ browser }) => {
  const { slug, id } = await testStore("fart");
  const sql = testDb();
  try {
    await sql`update commerce.stores set visit_counting = true where id = ${id}`;
    const count = async () => Number((await sql`select count(*)::int as n from commerce.speed_samples where store_id = ${id}`)[0].n);
    // With Do Not Track the beacon sends nothing.
    const private_ = await browser.newContext({ extraHTTPHeaders: { DNT: "1" } });
    const hidden = await private_.newPage();
    await hidden.addInitScript(() => Object.defineProperty(navigator, "doNotTrack", { get: () => "1" }));
    await hidden.goto(`/s/${slug}`);
    await hidden.waitForTimeout(1_000);
    await hidden.close();
    await private_.close();
    // A visitor on a phone opens the front page and closes the tab: its figures are sent as it is hidden, with its main content's
    // time (which the browser knows only then), kept as the page's kind and the screen. (Headless Chromium does not deliver a
    // beacon sent while it navigates to another page, so closing is what is tested here; a browser sends on either.)
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.goto(`/s/${slug}`);
    await page.waitForTimeout(1_000);
    await page.close();
    await expect.poll(count, { timeout: 10_000 }).toBe(1);
    const [row] = await sql`select kind, screen, lcp_ms, ttfb_ms from commerce.speed_samples where store_id = ${id}`;
    expect(row).toMatchObject({ kind: "home", screen: "phone" });
    expect(row.lcp_ms).not.toBeNull();
    expect(row.ttfb_ms).not.toBeNull();
    await context.close();
  } finally {
    await sql.end();
  }
});

test("an embedded HTML frame always has a name for screen readers", async ({ page }) => {
  const url = await storePageRows("ytelse-ramme", [
    { id: "r1", type: "row", layout: "1", columns: [{ id: "c1", blocks: [{ id: "f1", type: "html", html: "<p>Hei</p>", title: "" }] }] },
  ]);
  await page.goto(url);
  await expect(page.locator("iframe")).toHaveAttribute("title", "Innebygd innhold");
});

/**
 * The script a store page has run by the time it is idle (bloat review step 1.14, `docs/performance.md` *Time on a slow phone*): the
 * bytes V8 counted as run in the page's own scripts, each byte once, on a phone's screen, after the load, the network going idle and
 * three more seconds (`e2e/run-bytes.ts`). Held within 5 % over, as these figures are steady (a fall is a note): a page that runs more says what
 * was added, one that runs less lowers its figure here. `E2E_MEASURE=1` prints them (`[run-bytes]`). Chromium only: `page.coverage`
 * is V8's. Measured on the build of 18 November 2026 against the demo store, three runs each: the front page 346,960 to 346,999, the product page
 * 376,312 to 376,414, /products 361,828 to 362,644, the cart 318,245 to 318,666 (under 0.3 % apart); each held at its highest figure, rounded up.
 * The specs before this one in CI add to the demo store: a listing's figure there that is over 5 % is read from CI's run, with the cause said.
 */
const RUN_BYTES: Record<string, number> = {
  "/s/demo/no": 347_000,
  "/s/demo/no/p/demo-keramikkopp": 376_400,
  "/s/demo/no/products": 362_600,
  "/s/demo/no/cart": 318_600,
};

test.describe("script run by idle", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "page.coverage is Chromium's");
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("two overlapping ranges are counted once, and a range that did not run inside one that did is not counted", () => {
    expect(
      mergedRunBytes(30, [
        { startOffset: 0, endOffset: 10, count: 1 },
        { startOffset: 5, endOffset: 20, count: 1 },
      ]),
    ).toBe(20);
    expect(
      mergedRunBytes(30, [
        { startOffset: 0, endOffset: 30, count: 1 },
        { startOffset: 10, endOffset: 15, count: 0 },
      ]),
    ).toBe(25);
  });

  for (const [path, held] of Object.entries(RUN_BYTES)) {
    test(`${path} runs the script it has held`, async ({ page }) => {
      const { runBytes: figure } = await runBytes(page, path);
      if (MEASURE) {
        console.log(`[run-bytes] ${path} ${figure}`);
        return;
      }
      expect(figure, `${path}: ${figure} bytes of script run by idle, held ${held}: more script runs before idle: find what was added`).toBeLessThanOrEqual(held * 1.05);
      // A fall is a note, not a failure: lower RUN_BYTES in this file.
      if (figure < held * 0.95) console.info(`${path}: ${figure} bytes of script run by idle, held ${held}: less script runs; lower RUN_BYTES in this file`);
    });
  }
});
