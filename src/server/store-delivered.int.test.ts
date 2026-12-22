import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { storeDeliversConsent } from "@/lib/digital-delivery-text";
import { toMarket } from "@/lib/markets";

type Row = Record<string, unknown>;

/**
 * Digital goods the store delivers itself (D1075): the right of withdrawal stands from the order until staff press *Mark as delivered*, Undo
 * gives it back, and a withdrawal under way is never overtaken by the press.
 */

vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ id: "em_own" }), { status: 200, headers: { "content-type": "application/json" } }));
process.env.RESEND_API_KEY = "re_test_key";
process.env.EMAIL_FROM = "butikk@example.com";

const { placeOrder, completeOrderPayment } = await import("./checkout");
const { digitalDelivery } = await import("./orders");
const { setStoreDelivered } = await import("./store-delivered");
const { sendOrderConfirmation } = await import("./shopper-emails");
const w = await import("./withdrawals");

const run = Date.now().toString(36);
const no = toMarket({ code: "NO", currency: "NOK", defaultLocale: "nb-NO" });
let storeId = "";
let staff = "";
let seq = 0;

beforeAll(async () => {
  const slug = `own-${run}`;
  const [request] = await db().execute<Row>(sql`insert into commerce.access_requests (email, name, store_name) values (${`${slug}@example.com`}, 'T', 'Own') returning id`);
  const [store] = await db().execute<Row>(sql`select commerce.approve_access_request(${String(request.id)}::uuid, ${slug}, 'Own', null) as id`);
  storeId = String(store.id);
  staff = crypto.randomUUID();
  await db().execute(sql`insert into commerce.stripe_accounts (store_id, mode, account_id, card_payments, requirements_due) values (${storeId}::uuid, 'test', ${`acct_own${run}`}, 'active', false)`);
  await db().execute(sql`update commerce.stores set contact_email = ${`butikk-${slug}@example.com`} where id = ${storeId}::uuid`);
  await db().execute(sql`update commerce.product_variants set delivery = 'digital' where store_id = ${storeId}::uuid and sku = 'DEMO-LAMP'`);
  await db().execute(sql`
    update commerce.products p set delivery = 'digital' from commerce.product_variants v
    where v.store_id = ${storeId}::uuid and v.product_id = p.id and v.sku = 'DEMO-LAMP'
  `);
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await closeDb();
});

async function bought() {
  const email = `own${++seq}-${run}@example.com`;
  const [cart] = await db().execute<Row>(sql`
    insert into commerce.carts (store_id, market_code, currency, locale, expires_at)
    values (${storeId}::uuid, 'NO', 'NOK', 'nb-NO', now() + interval '1 day') returning id
  `);
  await db().execute(sql`
    insert into commerce.cart_lines (store_id, cart_id, variant_id, quantity)
    select ${storeId}::uuid, ${String(cart.id)}::uuid, id, 1 from commerce.product_variants where store_id = ${storeId}::uuid and sku = 'DEMO-LAMP'
  `);
  const placed = await placeOrder({ storeId, market: no }, String(cart.id), { digital: true });
  if (!placed.ok) throw new Error(placed.problem);
  const { orderId, totalMinor } = placed.order;
  const [line] = await db().execute<Row>(sql`select id from commerce.order_lines where order_id = ${orderId}::uuid`);
  const lineId = String(line.id);
  // Not paid yet: nothing to mark.
  expect(await setStoreDelivered(storeId, orderId, lineId, true, staff)).toEqual({ ok: false, problem: "gone" });
  await db().execute(sql`
    insert into commerce.payments (store_id, order_id, provider, provider_reference, provider_account, amount_minor, currency, status)
    values (${storeId}::uuid, ${orderId}::uuid, 'stripe', ${`cs_${orderId}`}, ${`acct_own${run}`}, ${totalMinor}, 'NOK', 'captured')
  `);
  await completeOrderPayment(storeId, orderId, `cs_${orderId}`);
  await db().execute(sql`update commerce.orders set email = ${email} where id = ${orderId}::uuid`);
  const [order] = await db().execute<Row>(sql`select number from commerce.orders where id = ${orderId}::uuid`);
  return { orderId, lineId, statement: { orderNumber: String(order.number), email, name: "K N", lines: [{ lineId, quantity: 1 }] } };
}
const facts = async (lineId: string) =>
  (await db().execute<Row>(sql`select store_delivers, store_delivered_at is not null as delivered, withdrawal_exclusion::text as exclusion from commerce.order_lines where id = ${lineId}::uuid`))[0];
const step1 = async (statement: unknown) => {
  const started = await w.startWithdrawal(storeId, statement, { floorMs: 0 });
  if (!started.ok || !started.matched) throw new Error(JSON.stringify(started));
  return started;
};

describe("digital goods the store delivers itself", () => {
  it("keeps the right until it is marked as delivered, and Undo gives it back", async () => {
    const { orderId, lineId, statement } = await bought();
    expect(await facts(lineId)).toEqual({ store_delivers: true, delivered: false, exclusion: "none" });
    expect((await digitalDelivery(storeId, orderId)).lines).toMatchObject([{ lineId, deliveredAt: null, canMark: true }]);

    expect(await setStoreDelivered(storeId, orderId, lineId, true, staff)).toEqual({ ok: true });
    // Pressed again, it is as asked, and is written once.
    expect(await setStoreDelivered(storeId, orderId, lineId, true, staff)).toEqual({ ok: true });
    expect(await facts(lineId)).toEqual({ store_delivers: true, delivered: true, exclusion: "digital_content" });
    expect(await digitalDelivery(storeId, orderId)).toMatchObject({ files: false, direct: [], lines: [{ canMark: false }] });
    expect(await step1(statement)).toMatchObject({ request: null, problems: [{ code: "no_right" }] });

    expect(await setStoreDelivered(storeId, orderId, lineId, false, staff)).toEqual({ ok: true });
    expect(await facts(lineId)).toEqual({ store_delivers: true, delivered: false, exclusion: "none" });
    const events = await db().execute<Row>(sql`select type from commerce.order_events where order_id = ${orderId}::uuid and type like 'order.digital%' order by id`);
    expect(events.map((e) => e.type)).toEqual(["order.digital_delivered", "order.digital_undelivered"]);
  });

  it("is not marked while the buyer withdraws, and not after", async () => {
    const { orderId, lineId, statement } = await bought();
    const { request } = await step1(statement);
    expect(await setStoreDelivered(storeId, orderId, lineId, true, staff)).toEqual({ ok: false, problem: "withdrawing" });
    expect(await w.confirmWithdrawal(storeId, { requestId: request!.id })).toMatchObject({ ok: true });
    expect(await setStoreDelivered(storeId, orderId, lineId, true, staff)).toEqual({ ok: false, problem: "gone" });
    expect(await digitalDelivery(storeId, orderId)).toMatchObject({ direct: [], lines: [{ canMark: false }] });
  });

  it("belongs to its own store and order", async () => {
    const { orderId, lineId } = await bought();
    expect(await setStoreDelivered(crypto.randomUUID(), orderId, lineId, true, staff)).toEqual({ ok: false, problem: "gone" });
    expect(await setStoreDelivered(storeId, crypto.randomUUID(), lineId, true, staff)).toEqual({ ok: false, problem: "gone" });
  });

  it("confirms the sentence agreed to in the confirmation, with the right and how to use it", async () => {
    const { orderId } = await bought();
    await sendOrderConfirmation(storeId, orderId);
    const [mail] = await db().execute<Row>(sql`select text from commerce.email_messages where order_id = ${orderId}::uuid order by created_at desc limit 1`);
    expect(String(mail.text)).toContain(storeDeliversConsent("nb"));
    expect(String(mail.text)).toContain("angrerett");
    expect(String(mail.text)).not.toContain("nedlastingen blir tilgjengelig");
  });

  it("keeps a download as it was: the right ends with the tick", async () => {
    const [file] = await db().execute<Row>(sql`
      insert into commerce.product_files (store_id, product_id, name, path, size_bytes, content_type)
      select v.store_id, v.product_id, 'Lampe.pdf', ${`${storeId}/lampe.pdf`}, 1234, 'application/pdf'
      from commerce.product_variants v where v.store_id = ${storeId}::uuid and v.sku = 'DEMO-LAMP' returning id
    `);
    const { orderId, lineId, statement } = await bought();
    expect(await facts(lineId)).toEqual({ store_delivers: false, delivered: false, exclusion: "digital_content" });
    expect(await setStoreDelivered(storeId, orderId, lineId, true, staff)).toEqual({ ok: false, problem: "gone" });
    expect(await step1(statement)).toMatchObject({ request: null });
    await db().execute(sql`update commerce.product_files set removed_at = now() where id = ${String(file.id)}::uuid`);
  });
});
