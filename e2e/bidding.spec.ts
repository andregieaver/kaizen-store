import { expect, test } from "@playwright/test";

import { testDb } from "./db";

/**
 * A bidder's card and address under My account (D1059): the page is there in a store that sells a showroom by auction, asks for the address
 * and the agreement before Stripe saves a card, and shows the kept card with its address once there is one.
 */
test("a bidder keeps an address and a card under My account", async ({ page }) => {
  const slug = `auksjon-${Date.now().toString(36)}`;
  const email = `${slug}@example.com`;
  const sql = testDb();
  let storeId = "";
  try {
    const [request] = await sql`
      insert into commerce.access_requests (email, name, store_name) values (${`owner-${email}`}, 'Test', 'Auksjonen') returning id`;
    const [store] = await sql`select commerce.approve_access_request(${request.id}, ${slug}, 'Auksjonen', null) as id`;
    storeId = String(store.id);
  } finally {
    await sql.end();
  }

  await page.goto(`/s/${slug}/no/account?tab=register`);
  await page.getByLabel("Navn").fill("Kari Nordmann");
  await page.getByLabel("E-post").fill(email);
  await page.getByLabel("Passord").fill("blå fjord seiler stille");
  await page.getByRole("button", { name: "Opprett konto" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Hei, Kari!" })).toBeVisible();
  // No auction in the store: no Bidding in My account, and no page for it.
  await expect(page.getByRole("link", { name: /Budgivning/ })).toHaveCount(0);
  await page.goto(`/s/${slug}/no/account/bidding`);
  await expect(page.locator("[data-bidding-setup]")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1, name: "Budgivning" })).toHaveCount(0);

  // A published page sells a showroom by auction.
  const first = testDb();
  try {
    // Bids are taken in the store's own country; the showroom sells one category, which holds the tote bag.
    await first`update commerce.stores set country = 'NO' where id = ${storeId}`;
    const [term] = await first`
      insert into commerce.terms (store_id, content_type, kind, name, slug) values (${storeId}, 'product', 'category', 'Auksjon', 'auksjon') returning id`;
    await first`
      insert into commerce.product_terms (store_id, product_id, term_id)
      select p.store_id, p.id, ${term.id} from commerce.products p where p.store_id = ${storeId} and p.handle = 'demo-handlenett'`;
    const showroom = { id: "b1", type: "showroom", categories: [String(term.id)], tags: [], sort: "newest", limit: 24, title: "", text: "", auction: true, buyUntil: "2099-01-01T00:00:00.000Z" };
    const content = { title: "Auksjon", rows: [{ id: "r1", columns: [{ id: "c1", blocks: [showroom] }] }] };
    await first`
      insert into commerce.pages (store_id, type, slug, draft, published, published_at)
      values (${storeId}, 'page', 'auksjon', ${first.json(content)}, ${first.json(content)}, now())`;
  } finally {
    await first.end();
  }
  // The work's own page says bidding is open, and what a bidder needs first: an address and a card.
  await page.goto(`/s/${slug}/no/p/demo-handlenett`);
  await expect(page.locator("[data-auction-stands]")).toContainText("Budgivningen er åpen til");
  await expect(page.getByRole("button", { name: "Legg i handlekurv" })).toHaveCount(0);
  await page.getByRole("link", { name: "Lagre adresse og kort for å by" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Budgivning" })).toBeVisible();

  // The address and the agreement; this store takes no payments yet.
  const start = page.getByRole("region", { name: "Adressen og kortet ditt" });
  await expect(start.getByLabel("Navn")).toHaveValue("Kari Nordmann");
  await start.getByLabel("Adresse", { exact: true }).fill("Storgata 1");
  await start.getByLabel("Postnummer").fill("0155");
  await start.getByLabel("Sted").fill("Oslo");
  await start.getByLabel(/Jeg godtar at dette kortet belastes/).check();
  await start.getByRole("button", { name: "Fortsett for å lagre kortet" }).click();
  await expect(start.getByText("Butikken kan ikke ta imot betaling akkurat nå.")).toBeVisible();

  // As if the store took payments and Stripe had saved the card.
  const db = testDb();
  try {
    await db`
      insert into commerce.stripe_accounts (store_id, mode, account_id, card_payments, requirements_due) values (${storeId}, 'test', 'acct_e2ebidding', 'active', false)
      on conflict do nothing`;
    await db`update commerce.payment_providers set enabled = true, active_mode = 'test' where store_id = ${storeId}`;
    await db`
      insert into commerce.auction_bidders (store_id, customer_id, shipping_address, stripe_account, mode, stripe_customer, payment_method, card_label, consent_at)
      select c.store_id, c.id, ${db.json({ name: "Kari Nordmann", line1: "Storgata 1", line2: "", postalCode: "0155", city: "Oslo", phone: "", country: "NO" })},
        'acct_e2ebidding', 'test', 'cus_test', 'pm_test', 'Visa •••• 4242', now()
      from commerce.customers c where c.store_id = ${storeId} and c.email = ${email}`;
  } finally {
    await db.end();
  }
  await page.reload();
  const kept = page.getByRole("region", { name: "Kortet ditt" });
  await expect(kept.getByText("Visa •••• 4242")).toBeVisible();
  await expect(kept.getByText("Du er klar til å by.")).toBeVisible();

  // The address a won work is sent to, changed.
  const address = page.getByRole("region", { name: "Hit sendes et verk du vinner" });
  await expect(address.getByLabel("Adresse", { exact: true })).toHaveValue("Storgata 1");
  await address.getByLabel("Adresse", { exact: true }).fill("Fjordgata 9");
  await address.getByRole("button", { name: "Lagre adresse" }).click();
  await expect(address.getByText("Adressen er lagret.")).toBeVisible();

  // Removing the card asks first; Stripe cannot be asked here (no platform keys), so the card stays and the page says to try again.
  page.once("dialog", (dialog) => void dialog.accept());
  await kept.getByRole("button", { name: "Fjern kortet" }).click();
  await expect(page.getByText("Kortet kunne ikke fjernes akkurat nå. Prøv igjen om litt.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Kortet ditt" }).getByText("Visa •••• 4242")).toBeVisible();
});

/** A bid from the work's own page (D1060): the least is said, a bid leads, and the page says what the work stands at. */
test("a bidder with a card kept bids from the work's page", async ({ page }) => {
  const slug = `bud-${Date.now().toString(36)}`;
  const email = `${slug}@example.com`;
  const sql = testDb();
  let storeId = "";
  try {
    const [request] = await sql`
      insert into commerce.access_requests (email, name, store_name) values (${`owner-${email}`}, 'Test', 'Galleriet') returning id`;
    const [store] = await sql`select commerce.approve_access_request(${request.id}, ${slug}, 'Galleriet', null) as id`;
    storeId = String(store.id);
    await sql`update commerce.stores set country = 'NO' where id = ${storeId}`;
    await sql`
      insert into commerce.stripe_accounts (store_id, mode, account_id, card_payments, requirements_due) values (${storeId}, 'test', 'acct_e2ebid', 'active', false)`;
    await sql`update commerce.payment_providers set enabled = true, active_mode = 'test' where store_id = ${storeId}`;
    const [term] = await sql`
      insert into commerce.terms (store_id, content_type, kind, name, slug) values (${storeId}, 'product', 'category', 'Auksjon', 'auksjon') returning id`;
    await sql`
      insert into commerce.product_terms (store_id, product_id, term_id)
      select p.store_id, p.id, ${term.id} from commerce.products p where p.store_id = ${storeId} and p.handle = 'demo-handlenett'`;
    const showroom = { id: "b1", type: "showroom", categories: [String(term.id)], tags: [], sort: "newest", limit: 24, title: "", text: "", auction: true, buyUntil: "2099-01-01T00:00:00.000Z" };
    const content = { title: "Auksjon", rows: [{ id: "r1", columns: [{ id: "c1", blocks: [showroom] }] }] };
    await sql`
      insert into commerce.pages (store_id, type, slug, draft, published, published_at)
      values (${storeId}, 'page', 'auksjon', ${sql.json(content)}, ${sql.json(content)}, now())`;
  } finally {
    await sql.end();
  }

  // Signed out, the work's page asks for a sign-in before a bid.
  await page.goto(`/s/${slug}/no/p/demo-handlenett`);
  await expect(page.getByRole("link", { name: "Logg inn for å by" })).toBeVisible();

  await page.goto(`/s/${slug}/no/account?tab=register`);
  await page.getByLabel("Navn").fill("Kari Nordmann");
  await page.getByLabel("E-post").fill(email);
  await page.getByLabel("Passord").fill("blå fjord seiler stille");
  await page.getByRole("button", { name: "Opprett konto" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Hei, Kari!" })).toBeVisible();
  // As if Stripe had saved the card.
  const db = testDb();
  try {
    await db`
      insert into commerce.auction_bidders (store_id, customer_id, shipping_address, stripe_account, mode, stripe_customer, payment_method, card_label, consent_at)
      select c.store_id, c.id, ${db.json({ name: "Kari Nordmann", line1: "Storgata 1", line2: "", postalCode: "0155", city: "Oslo", phone: "", country: "NO" })},
        'acct_e2ebid', 'test', 'cus_test', 'pm_test', 'Visa •••• 4242', now()
      from commerce.customers c where c.store_id = ${storeId} and c.email = ${email}`;
  } finally {
    await db.end();
  }

  await page.goto(`/s/${slug}/no/p/demo-handlenett`);
  const form = page.locator("[data-auction-bid]");
  await expect(form.getByText("Minst 199,00 kr")).toBeVisible();
  await expect(form.getByText(/belastes kortet ditt \(Visa •••• 4242\)/)).toBeVisible();
  // Under the price it starts at: the least is said and nothing is taken.
  await form.getByLabel(/Ditt høyeste bud/).fill("150");
  await form.getByRole("button", { name: "Legg inn bud" }).click();
  await expect(form.getByText("By minst 199,00 kr.")).toBeVisible();
  // A limit above it: the bid leads at the starting price, and the page says so.
  await form.getByLabel(/Ditt høyeste bud/).fill("500");
  await form.getByRole("button", { name: "Legg inn bud" }).click();
  await expect(form.getByText("Du har det høyeste budet, på 199,00 kr.")).toBeVisible();
  await expect(page.locator("[data-auction-stands]")).toContainText("(1 bud)");
  await expect(page.locator('[data-auction-mine="leading"]')).toBeVisible();
  // The Bidding page lists the bid from her side, with a link back to the work (D1061).
  await page.goto(`/s/${slug}/no/account/bidding`);
  const mine = page.getByRole("region", { name: "Budene dine" });
  await expect(mine.locator('[data-my-bid="leading"]')).toContainText("Du leder med 199,00 kr. Budgivningen slutter");
  await expect(mine.getByRole("link", { name: /handlenett/i })).toBeVisible();
});
