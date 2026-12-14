import { createHash, randomBytes, randomUUID } from "node:crypto";

import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import type postgres from "postgres";

import { storePageRows, testDb } from "./db";

/**
 * A paid page (D981, `docs/locked-content.md`): a page locked past its gate row, opened by buying its pass. A signed-out visitor, and a
 * customer who has not bought it, get the free rows, the price and the button to pay, and the locked words are not in the HTML at all; a
 * customer with a paid order of the pass gets the locked rows in the gate's place.
 */

type Json = postgres.JSONValue;
const doc = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
const text = (id: string, words: string): Json => ({ id: `r-${id}`, type: "row", layout: "1", columns: [{ id: `c-${id}`, blocks: [{ id: `b-${id}`, type: "richText", doc: doc(words) }] }] });

const FREE = "Everyone reads the start of this paid guide";
const GATE = "Read the rest";
const LOCKED = "The paid half of the guide, for readers who bought it";
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

const passId = randomUUID();
let address = "";
let storeId = "";
let variantId = "";

test.beforeAll(async () => {
  address = await storePageRows("paid", [
    text("free", FREE),
    {
      id: "r-gate",
      type: "row",
      layout: "1",
      gate: { keys: ["pass"], pass: passId },
      columns: [{ id: "c-gate", blocks: [{ id: "b-heading", type: "heading", text: GATE, level: 2 }, { id: "b-unlock", type: "unlock", news: false }] }],
    },
    text("locked", LOCKED),
  ]);
  const slug = address.split("/")[2];
  // The page's pass, as its lock's price makes it (`savePagePass()`): a hidden digital product, 49 kr in Norway.
  const sql = testDb();
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${slug}`;
    storeId = String(store.id);
    await sql.begin(async (tx) => {
      await tx`
        insert into commerce.products (id, store_id, handle, tax_code, kind, delivery, skip_cart)
        values (${passId}, ${storeId}, ${`pass-${slug}`}, 'txcd_10000000', 'pass', 'digital', true)`;
      const [variant] = await tx`
        insert into commerce.product_variants (store_id, product_id, sku, delivery, max_quantity)
        values (${storeId}, ${passId}, ${`PASS-${slug}`}, 'digital', 1) returning id`;
      variantId = String(variant.id);
      await tx`insert into commerce.product_translations (store_id, product_id, locale, title) values (${storeId}, ${passId}, 'nb-NO', 'Guiden')`;
      await tx`select commerce.set_price(${variantId}, 'NO', 4900)`;
      await tx`update commerce.products set status = 'active' where id = ${passId}`;
    });
  } finally {
    await sql.end();
  }
});

/** The page's HTML as the server sends it, whole (the stream read to its end). */
async function html(request: APIRequestContext, path: string): Promise<string> {
  const response = await request.get(path);
  expect(response.status()).toBe(200);
  return response.text();
}

/** A customer of the store with a proven email and a session, as the store's sign-in leaves them; `paid` gives them a paid order of the pass. */
async function signedIn(email: string, paid: boolean): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const sql = testDb();
  try {
    const [customer] = await sql`insert into commerce.customers (store_id, email, email_verified_at) values (${storeId}, ${email}, now()) returning id`;
    await sql`
      insert into commerce.customer_sessions (store_id, customer_id, token_hash, expires_at, verified_at)
      values (${storeId}, ${customer.id}, ${sha256(token)}, now() + interval '1 day', now())`;
    if (paid) {
      const [order] = await sql`
        insert into commerce.orders (store_id, number, market_code, currency, locale, email, status, customer_id,
          subtotal_minor, shipping_minor, tax_minor, total_minor, billing_address, shipping_address)
        values (${storeId}, ${`P-${randomBytes(4).toString("hex")}`}, 'NO', 'NOK', 'nb-NO', ${email}, 'paid', ${customer.id}, 4900, 0, 980, 4900, '{}', '{}')
        returning id`;
      await sql`
        insert into commerce.order_lines (store_id, order_id, variant_id, unit_price_minor, total_minor, tax_minor, tax_rate, quantity, sku, title, tax_code, delivery)
        values (${storeId}, ${order.id}, ${variantId}, 4900, 4900, 980, 0.25, 1, 'PASS', 'Guiden', 'txcd_10000000', 'digital')`;
      await sql`
        insert into commerce.payments (store_id, order_id, provider, provider_reference, amount_minor, currency, status)
        values (${storeId}, ${order.id}, 'stripe', ${`pi_${randomBytes(6).toString("hex")}`}, 4900, 'NOK', 'captured')`;
    }
  } finally {
    await sql.end();
  }
  return token;
}

const cookie = (token: string) => ({ name: `account_${storeId}`, value: token, url: `http://localhost:${process.env.PORT ?? 3000}`, httpOnly: true, sameSite: "Lax" as const });

/**
 * The page as the reader has it once React has put its streamed parts in place: until then the gate, and its pay box, are in the page
 * twice (the shell's, shown, and the locked rows' hole's own copy, hidden), as `locked-content.spec.ts` says.
 */
async function settled(page: Page) {
  await page.waitForLoadState("load");
  await expect(page.locator('div[hidden][id^="S:"]')).toHaveCount(0);
}

test("a signed-out visitor gets the start, the price and the button to pay: the paid words are not in the HTML", async ({ page }) => {
  await page.goto(address);
  await settled(page);
  await expect(page.getByText(FREE)).toBeVisible();
  const pay = page.locator("[data-pass-pay]");
  await expect(pay.getByRole("button", { name: /^Betal .*49/ })).toBeVisible();
  await expect(pay).toContainText("Din å lese for alltid.");
  await expect(page.getByText("Allerede betalt? Logg inn med e-posten du betalte med.")).toBeVisible();
  expect(await html(page.request, address)).not.toContain(LOCKED);
});

test("a customer who has not bought it is still at the gate", async ({ context }) => {
  await context.addCookies([cookie(await signedIn(`${storeId}-browser@example.com`, false))]);
  const page = await html(context.request, address);
  expect(page).toContain(GATE);
  expect(page).not.toContain(LOCKED);
});

test("a customer with a paid order of the page's pass reads the paid rows in the gate's place", async ({ context, page }) => {
  await context.addCookies([cookie(await signedIn(`${storeId}-buyer@example.com`, true))]);
  const text = await html(context.request, address);
  expect(text).toContain(FREE);
  expect(text).toContain(LOCKED);
  // The gate is the prerendered page's stand-in while the locked rows are read (D974), so the HTML holds it; once they arrive it is gone.
  await page.goto(address);
  await settled(page);
  await expect(page.getByText(LOCKED)).toBeVisible();
  await expect(page.locator("[data-pass-pay]")).toHaveCount(0);
});
