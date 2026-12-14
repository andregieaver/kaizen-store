import { createHash, randomBytes } from "node:crypto";

import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import type postgres from "postgres";

import { storePageRows, testDb } from "./db";

/**
 * Locked content (D974, `docs/locked-content.md`): a page locked past its gate row. A signed-out visitor, and a customer whose email is
 * not proven, get the free rows and the gate, and the locked words are not in the HTML at all; a customer with a proven email gets the
 * locked rows in the gate's place. In the browser, a reader types their email and the code and reads on.
 */

type Json = postgres.JSONValue;
const doc = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
const text = (id: string, words: string): Json => ({ id: `r-${id}`, type: "row", layout: "1", columns: [{ id: `c-${id}`, blocks: [{ id: `b-${id}`, type: "richText", doc: doc(words) }] }] });

const FREE = "Everyone reads the start of this guide";
const GATE = "Keep reading, free";
const LOCKED = "The locked half of the guide, for readers with an email";
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

let address = "";
let slug = "";
let storeId = "";

test.beforeAll(async () => {
  address = await storePageRows("locked", [
    text("free", FREE),
    {
      id: "r-gate",
      type: "row",
      layout: "1",
      gate: { keys: ["email"] },
      columns: [{ id: "c-gate", blocks: [{ id: "b-heading", type: "heading", text: GATE, level: 2 }, { id: "b-unlock", type: "unlock" }] }],
    },
    text("locked", LOCKED),
  ]);
  slug = address.split("/")[2];
  const sql = testDb();
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${slug}`;
    storeId = String(store.id);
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

/** A customer of the store and a session for them, as the store's sign-in leaves them; `proven` sets the email as confirmed. */
async function signedIn(email: string, proven: boolean): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const sql = testDb();
  try {
    const [customer] = await sql`
      insert into commerce.customers (store_id, email, email_verified_at) values (${storeId}, ${email}, ${proven ? sql`now()` : null}) returning id`;
    await sql`
      insert into commerce.customer_sessions (store_id, customer_id, token_hash, expires_at, verified_at)
      values (${storeId}, ${customer.id}, ${sha256(token)}, now() + interval '1 day', now())`;
  } finally {
    await sql.end();
  }
  return token;
}

const cookie = (token: string) => ({ name: `account_${storeId}`, value: token, url: `http://localhost:${process.env.PORT ?? 3000}`, httpOnly: true, sameSite: "Lax" as const });

test("a signed-out visitor gets the start and the gate: the locked words are not in the HTML", async ({ request }) => {
  const page = await html(request, address);
  expect(page).toContain(FREE);
  expect(page).toContain(GATE);
  expect(page).not.toContain(LOCKED);
});

test("a customer whose email is not proven is still at the gate", async ({ context }) => {
  await context.addCookies([cookie(await signedIn(`${slug}-unproven@example.com`, false))]);
  const page = await html(context.request, address);
  expect(page).toContain(GATE);
  expect(page).not.toContain(LOCKED);
});

test("a customer with a proven email reads the locked rows in the gate's place", async ({ context }) => {
  await context.addCookies([cookie(await signedIn(`${slug}-proven@example.com`, true))]);
  const page = await html(context.request, address);
  expect(page).toContain(FREE);
  expect(page).toContain(LOCKED);
});

/**
 * The page as the reader has it once React has put its streamed parts in place. Until then the gate is in the page twice: the shell's,
 * shown, and the streamed copy in a hidden `S:` segment, which React reveals after a short throttle. A look or a typed email before that
 * meets two gates, or is lost when the shell's is replaced (main went red on it, ci-red #138).
 */
async function settled(page: Page) {
  await page.waitForLoadState("load");
  await expect(page.locator('div[hidden][id^="S:"]')).toHaveCount(0);
}

test("a reader opens the lock with their email and the code", async ({ page }) => {
  // The store sells in Norway: the box speaks Norwegian.
  const email = `${slug}-reader@example.com`;
  await page.goto(address);
  await settled(page);
  await expect(page.getByRole("heading", { name: GATE })).toBeVisible();
  await expect(page.getByText(LOCKED)).toHaveCount(0);
  await page.getByLabel("E-posten din").fill(email);
  await page.getByRole("button", { name: "Les videre" }).click();
  await expect(page.getByLabel("Koden fra e-posten")).toBeVisible();
  // The code went by email: the test knows it by setting the code the store keeps (its hash) to one of its own.
  const code = "246810";
  const sql = testDb();
  try {
    await sql`
      update commerce.customer_codes set code_hash = ${sha256(`${storeId}:${email}:${code}`)}
      where store_id = ${storeId} and lower(email) = ${email} and used_at is null`;
  } finally {
    await sql.end();
  }
  await page.getByLabel("Koden fra e-posten").fill(code);
  await page.getByRole("button", { name: "Åpne" }).click();
  await expect(page.getByText(LOCKED)).toBeVisible();
  await expect(page.getByText(GATE)).toHaveCount(0);
});
