import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { checkoutSignInAction } from "@/app/s/[store]/[market]/(shop)/account/actions";
import { BackorderOrderLine } from "@/components/backorder-note";
import { DeliveryBlock } from "@/components/delivery-block";
import { GiftNote } from "@/components/gift-note";
import { OrderDocuments as DocumentLinks } from "@/components/documents/order-documents";
import { OwnBookings } from "@/components/own-bookings";
import { OrderReturns } from "@/components/withdraw/order-returns";
import { PasswordReset } from "@/components/account-sign-in";
import { LineThumbnail } from "@/components/line-thumbnail";
import { OrderShipments } from "@/components/order-shipments";
import { OrderTotals as TotalsList } from "@/components/order-totals";
import { LineUnitPrice } from "@/components/price";
import { RefreshOnce, RefreshWhile } from "@/components/refresh-while";
import { componentsText } from "@/lib/bundles";
import { dateIn } from "@/lib/dates";
import { earnedText } from "@/lib/bonus-shopper";
import { bookingWhen, isRange } from "@/lib/booking-text";
import { t, type Messages } from "@/lib/i18n";
import type { Market } from "@/lib/markets";
import type { StoreQuery } from "@/lib/store-parts";
import { lockText } from "@/lib/lock-text";
import { formatMoney } from "@/lib/money";
import { paidPath } from "@/lib/paid-reads";
import { marketPath, marketHome } from "@/lib/paths";
import { fileSize } from "@/lib/file-size";
import { getCheckoutAccount, type CheckoutAccount } from "@/server/customers";
import { termsForOrder } from "@/server/checkout-terms";
import { shopperFulfilment } from "@/server/fulfilment";
import { parcelTrackingFor } from "@/server/shipment-tracking";
import { exchangeOfOrder } from "@/server/exchanges";
import { getOrderDocuments } from "@/server/invoices";
import { deliveredByStore, deliveredOn } from "@/lib/digital-delivery-text";
import { digitalDelivery, getCheckoutInfo, getOrderDownloads, getShopperOrder, type OrderDownload } from "@/server/orders";
import { listOrderReturns } from "@/server/returns";
import { perRequest } from "@/server/request-memo";
import type { Store } from "@/server/stores";
import { getSubscriptionForOrder } from "@/server/subscriptions";
import { dayWords } from "@/lib/payment-terms";

import { payOnTermsAction } from "../terms-actions";

type Shop = { store: Store; market: Market; orderId: string; query: Promise<StoreQuery> };
type OrderView = Awaited<ReturnType<typeof loadOrderView>>;

/** The order and what its pieces show of it, read once for a request whichever pieces a page holds (D117). */
function orderView({ store, market, orderId, query }: Shop) {
  return perRequest(`order:${store.id}:${orderId}`, () => loadOrderView(store, market, orderId, query));
}

async function loadOrderView(store: Store, market: Market, orderId: string, query: Promise<StoreQuery>) {
  const sessionId = (await query).session_id;
  if (!z.uuid().safeParse(orderId).success || typeof sessionId !== "string") notFound();
  const order = await getShopperOrder(store.id, orderId, sessionId);
  if (!order) notFound();
  const m: Messages = t(market.lang);
  const money = (minor: number) => formatMoney(minor, order.currency, market.locale, market.priceStyle);
  const delivered = order.lines.filter((line) => line.delivery === "digital" && line.variantId !== null && line.giftCard === null);
  const paid = order.status === "paid" || order.status === "fulfilled" || order.status === "closed";
  // A page's pass (D981) is digital but downloads nothing: its page is linked once the order is paid (`passesBlock`), and it is left out of
  // the downloads.
  const passes =
    delivered.length > 0 ? await import("@/server/page-pass").then((pass) => pass.orderPasses(store.id, order.id)) : { variantIds: [], pages: [] };
  const digital = delivered.some((line) => !passes.variantIds.includes(line.variantId!));
  // A course bought (D998) is linked in its own words, loaded only for an order that bought one.
  const courseWords = passes.pages.some((pass) => pass.course) ? (await import("@/lib/course-text")).courseText(market.lang) : null;
  const [downloads, delivery, subscription, account, returns, terms, documents, fulfilment, tracking, exchange, app] = await Promise.all([
    digital && paid ? getOrderDownloads(store.id, order.id) : [],
    // What has a file and what the store delivers itself (D1073).
    digital ? digitalDelivery(store.id, order.id) : null,
    order.subscriptionId ? getSubscriptionForOrder(store.id, order.id) : null,
    getCheckoutAccount(store.id, order.id),
    // The order's own key has just been checked, so its returns (withdrawal and return requests, D153) are the visitor's to see.
    listOrderReturns(store.id, order.id),
    // What the shopper was shown of the store's terms when they ordered (wave 1, 1e); nothing for an order that kept none.
    termsForOrder(store.id, order.id),
    // Its invoice and credit notes (D159): the order's own key has been checked, so its documents are the visitor's to see.
    getOrderDocuments(store.id, order.id),
    // Its parcels and what is still to come (D174): the order's own key has been checked; nothing is read before it is paid or for an order with nothing to send.
    order.ships && paid ? shopperFulfilment(store.id, order.id) : null,
    // Where each parcel is (D238 2.7): the events the poll stored, never a carrier call here (this is a pay route).
    order.ships && paid ? parcelTrackingFor(store.id, order.id) : [],
    // The exchange this order was made for (D239 2.1), so its page names the return; the original order's page is never linked (its key is another).
    exchangeOfOrder(store.id, order.id),
    // Where a plan is used (D922): the store's own app it is linked to, once it is paid.
    order.subscriptionId && paid ? import("@/server/store-apps").then((apps) => apps.appOfOrder(store.id, order.id)) : null,
  ]);
  // Bought on payment terms (D293): whether the balance can be paid here (Stripe connected; a Mollie-only store has none) and whether a press failed.
  const termsPay =
    order.paymentTerms && !order.paymentTerms.paidAt && order.status !== "cancelled"
      ? await getCheckoutInfo(store.id, order.marketCode).then((info) => info.paymentsOn && info.provider === "stripe")
      : false;
  const payFailed = (await query).pay === "failed";
  return { store, market, order, sessionId, m, money, digital, paid, passes: passes.pages, courseWords, downloads, delivery, subscription, account, returns, terms, documents, fulfilment, tracking, exchange, termsPay, payFailed, app };
}

const FRAME = "rounded-lg border border-border p-4";

/**
 * The order's page (D22): what the shopper sees after paying and when they
 * open the order from an email. Everything here depends on the order in the
 * address, so it all renders per request. The order page shows it, and so
 * does a store's own page for it (D113), whole or in pieces (D117:
 * `OrderStatus`, `OrderAccount`, `OrderBookings`, `OrderLines`,
 * `OrderTotals`, `OrderDocuments`, `OrderSubscription`, `OrderDownloads`,
 * `OrderAddress`, `OrderContinue`, and the parcels, `OrderParcels`, D174).
 */
export async function OrderDetails(shop: Shop) {
  const view = await orderView(shop);
  const { m } = view;
  const [account, subscription, downloads, documents] = [accountBlock(view), subscriptionBlock(view), downloadsBlock(view), documentsBlock(view)];
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      {statusBlock(view)}
      {account && <div className={FRAME}>{account}</div>}
      {bookingsBlock(view)}
      {parcelsBlock(view)}
      <section aria-label={m.cart} className={FRAME}>
        {linesList(view)}
        {giftBlock(view)}
        <div className="mt-3 border-t border-border pt-3">
          {totalsList(view)}
          {earnedNote(view)}
        </div>
      </section>
      {documents}
      {returnsBlock(view)}
      {subscription && <div className={FRAME}>{subscription}</div>}
      {downloads && <div className={FRAME}>{downloads}</div>}
      {addressBlock(view)}
      {termsBlock(view)}
      {continueLink(view)}
    </div>
  );
}

/** The thank-you heading, the order number and the payment being confirmed (D117). It also keeps the page current while the payment is confirmed. */
export async function OrderStatus(shop: Shop) {
  return statusBlock(await orderView(shop));
}

/** What became of the account asked for at checkout (D117); nothing when none was asked for. */
export async function OrderAccount(shop: Shop) {
  return accountBlock(await orderView(shop));
}

/** The order's appointments, stays and rentals (D117). */
export async function OrderBookings(shop: Shop) {
  return bookingsBlock(await orderView(shop));
}

/** The order's parcels, each with its lines, and what is still to come (D174); nothing before the first parcel. */
export async function OrderParcels(shop: Shop) {
  return parcelsBlock(await orderView(shop));
}

/** The lines the shopper bought (D117). */
export async function OrderLines(shop: Shop) {
  const view = await orderView(shop);
  return (
    <>
      {linesList(view)}
      {giftBlock(view)}
    </>
  );
}

/**
 * An order bought on payment terms (D293): what is owed and by when (or that it is paid or was cancelled), with *Pay now* where the store takes payments
 * on Stripe: a plain form, so it works without script, and the press leaves the page for Stripe's own.
 */
function termsPaymentBlock({ store, market, order, sessionId, m, money, termsPay, payFailed }: OrderView) {
  const t = order.paymentTerms;
  if (!t) return null;
  const day = dayWords(t.dueOn, market.locale);
  const words = m.paymentTerms;
  const line =
    t.state === "paid" ? words.paid : t.state === "cancelled" ? words.cancelled : t.state === "overdue" ? words.overdue(money(order.balanceMinor), day) : words.due(money(order.balanceMinor), day);
  return (
    <section aria-labelledby="terms-payment" className={FRAME} data-payment-terms={t.state}>
      <h2 id="terms-payment" className="font-heading text-lg">
        {words.heading}
      </h2>
      <p className="mt-1">{line}</p>
      {termsPay ? (
        <form action={payOnTermsAction.bind(null, store.slug, market.slug, order.id, sessionId)} className="mt-3 flex flex-col items-start gap-2">
          <button type="submit" className="inline-flex min-h-11 items-center justify-center button-primary px-5 font-medium">
            {words.payNow}
          </button>
          <span className="text-sm text-muted">{words.payNowNote}</span>
          {payFailed && (
            <span role="alert" className="text-sm">
              {words.payProblem}
            </span>
          )}
        </form>
      ) : (
        t.state !== "paid" && t.state !== "cancelled" && <p className="mt-1 text-sm text-muted">{words.payAsInvoice}</p>
      )}
    </section>
  );
}

/** The order's shipping, discounts, total and VAT (D117). */
export async function OrderTotals(shop: Shop) {
  const view = await orderView(shop);
  return (
    <>
      {totalsList(view)}
      {earnedNote(view)}
    </>
  );
}

/** The order's invoice and credit notes (D159); nothing for an order without any, and "Test order: no invoice" for one paid in Stripe's test mode. */
export async function OrderDocuments(shop: Shop) {
  return documentsBlock(await orderView(shop));
}

/** The subscription the order started (D117); nothing for an order without one. */
export async function OrderSubscription(shop: Shop) {
  return subscriptionBlock(await orderView(shop));
}

/** The files bought (D117); nothing for an order without any. */
export async function OrderDownloads(shop: Shop) {
  return downloadsBlock(await orderView(shop));
}

/** Where the order is delivered (D117); nothing for an order that is not shipped. */
export async function OrderAddress(shop: Shop) {
  return addressBlock(await orderView(shop));
}

/** The terms and privacy statement the shopper was shown when they ordered, each a read-only page (wave 1, 1e); nothing for an order that kept none. */
export async function OrderTerms(shop: Shop) {
  return termsBlock(await orderView(shop));
}

/** A link back to the store (D117). The order's address is checked first: it is the shopper's own order. */
export async function OrderContinue(shop: Shop) {
  return continueLink(await orderView(shop));
}

function statusBlock(view: OrderView) {
  const { order, m, exchange } = view;
  return (
    <>
      {/* A bank payment takes days (D291): the page does not keep asking. */}
      <RefreshWhile waiting={order.status === "pending_payment" && !order.awaitingBank} />
      {/* The paid order has emptied the cart; show the header without it. */}
      {order.status !== "pending_payment" && <RefreshOnce id={`order:${order.id}:${order.status}`} />}
      <div className="flex flex-col gap-6">
        <div role="status" aria-live="polite">
          <h1 className="text-3xl font-heading tracking-tight">
            {order.status === "cancelled" ? (order.wasPaid ? m.orderCancelledPaid : m.orderCancelled) : m.thanks}
          </h1>
          {order.status === "pending_payment" && <p className="mt-2">{order.awaitingBank ? m.paymentBank : m.paymentPending}</p>}
        </div>
        <p>
          {m.orderNumber}: <strong>{order.number}</strong>. {order.status !== "cancelled" && m.keepNumber}
        </p>
        {exchange && (
          <p data-exchange-order>{m.exchange.orderLine(exchange.returnNumber, exchange.orderNumber)}</p>
        )}
      </div>
      {termsPaymentBlock(view)}
    </>
  );
}

/** The way into the withdrawal function with this order filled in, and the order's returns (D153). */
function returnsBlock({ store, market, order, sessionId, returns }: OrderView) {
  return (
    <OrderReturns
      m={t(market.lang).returns}
      base={marketPath(store.slug, market.slug)}
      order={order}
      orderKey={sessionId}
      returns={returns}
    />
  );
}

function accountBlock({ store, market, order, sessionId, m, account }: OrderView) {
  if (!account?.outcome) return null;
  return (
    <AccountOutcome
      account={account}
      store={store.slug}
      market={market.slug}
      m={m}
      signIn={checkoutSignInAction.bind(null, store.slug, market.slug, order.id, sessionId)}
      accountUrl={marketPath(store.slug, market.slug, "/account")}
    />
  );
}

function parcelsBlock({ store, market, order, m, fulfilment, tracking }: OrderView) {
  // The store's own delivery (D237): where to collect it and where it stands, or the local delivery and the buyer's note. A collected pickup order is
  // one handover, not a parcel, so its parcels are not listed (the block says when it was collected).
  return (
    <>
      <DeliveryBlock order={order} m={m} locale={market.locale} timeZone={store.timeZone} />
      {order.deliveryMethod !== "pickup" && (
        <OrderShipments fulfilment={fulfilment} tracking={tracking} m={m} locale={market.locale} timeZone={store.timeZone} business={order.company !== null} />
      )}
    </>
  );
}

function bookingsBlock({ store, market, order, sessionId, m }: OrderView) {
  return <OwnBookings order={order} store={store.slug} market={market} m={m} sessionId={sessionId} />;
}

function linesList({ market, order, m, money }: OrderView) {
  return (
    <ul className="divide-y divide-border">
      {order.lines.map((line) => (
        <li key={line.id} className="flex items-center gap-3 py-2">
          <LineThumbnail src={line.image} />
          <span className="min-w-0 flex-1">
            {isRange(line.booking) ? line.title : `${line.quantity} × ${line.title}`}
            {line.booking && <span className="block text-sm">{bookingWhen(line.booking, market.locale, m)}</span>}
            {/* A bundle's components as sold (D322), per bundle. */}
            {line.components.length > 0 && <span className="block text-sm text-muted">{m.bundleIncludes(componentsText(line.components))}</span>}
            {/* What it was sold with (D160): the line's price as charged, over the content kept on the line, so a later change to the product never rewrites it. */}
            <LineUnitPrice
              shownMinor={line.unitPriceMinor}
              measure={line.measure}
              gift={line.gift}
              currency={order.currency}
              locale={market.locale}
              decimals={market.priceStyle?.decimals}
              m={m}
            />
            {/* Units on backorder and the days stated when it was sold (D172): never a date, never "in stock". */}
            <BackorderOrderLine backorder={line.backorder} quantity={line.quantity} m={m} locale={market.locale} />
          </span>
          <span className="whitespace-nowrap">
            {line.gift ? (
              <>
                <span className="text-muted line-through">{money(line.unitPriceMinor * line.quantity)}</span>{" "}
                {m.freeGift}
              </>
            ) : (
              money(line.unitPriceMinor * line.quantity)
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The buyer's own gift message under the lines (wave 3, D173); nothing for an order that is not a gift. */
function giftBlock({ order, m }: OrderView) {
  return <GiftNote gift={order.gift} m={m} />;
}

function totalsList({ order, m, money, store, market }: OrderView) {
  return <TotalsList order={order} m={m} lang={market.lang} timeZone={store.timeZone} money={money} balanceAtVenue={!order.paymentTerms} />;
}

/** What the order earned in bonus credits (D130) and from when they can be used; nothing for an order that earned none. */
function earnedNote({ store, market, order, m, money }: OrderView) {
  const earned = earnedText(order.bonus, {
    money,
    date: (iso) => dateIn(store, iso, "long", market.locale),
    line: m.bonus.earnedLine,
    ready: m.bonus.earnedNow,
  });
  return earned && <p className="mt-3 text-sm">{earned}</p>;
}

/** The invoice and its credit notes as links to the hosted page and the PDF (D159); a waiting invoice is not mentioned to the shopper. */
function documentsBlock({ store, market, documents }: OrderView) {
  return (
    <DocumentLinks
      lang={market.lang}
      locale={market.locale}
      base={marketPath(store.slug, market.slug)}
      invoice={documents.invoice}
      creditNotes={documents.creditNotes}
      testOrder={!documents.invoice && documents.eligibility === "test_mode"}
    />
  );
}

function subscriptionBlock({ store, market, m, subscription, app }: OrderView) {
  if (!subscription || subscription.status === "pending" || subscription.status === "expired") return null;
  return (
    <section aria-labelledby="subscription-heading">
      <h2 id="subscription-heading" className="mb-1 font-medium">
        {m.subscription}
      </h2>
      <p>
        {m.planEvery(subscription.interval, subscription.intervalCount)} · {m.subscriptionStatus[subscription.status]}
      </p>
      {app && subscription.status === "active" && (
        <a href={app.url} className="mt-3 inline-flex min-h-11 items-center button-primary px-4 text-sm font-medium">
          {m.openApp(app.name)}
        </a>
      )}
      <Link
        href={marketPath(store.slug, market.slug, `/subscription/${subscription.manageToken}`)}
        className="mt-2 block underline"
      >
        {m.manageSubscription}
      </Link>
    </section>
  );
}

/** The order's files and the pages its passes open (D981): the downloads piece holds both, so a store's own order page (D117) shows them too. */
function downloadsBlock(view: OrderView) {
  const [files, pages] = [filesBlock(view), passesBlock(view)];
  if (!files || !pages) return files ?? pages;
  return (
    <div className="flex flex-col gap-4">
      {files}
      {pages}
    </div>
  );
}

function filesBlock(view: OrderView) {
  if (!view.delivery || view.order.status === "cancelled") return null;
  const { files, direct } = view.delivery;
  const done = view.delivery.lines.filter((line) => line.deliveredAt);
  if (direct.length === 0 && done.length === 0) return files || view.downloads.length > 0 ? downloadList(view) : null;
  return (
    <div className="flex flex-col gap-4">
      {files && downloadList(view)}
      <section aria-labelledby="direct-heading">
        <h2 id="direct-heading" className="mb-2 font-medium">
          {view.m.digitalDelivery}
        </h2>
        {direct.length > 0 && (
          <>
            <p>{direct.join(", ")}</p>
            <p className="text-sm text-muted">{deliveredByStore(view.market.lang)}</p>
          </>
        )}
        {done.map((line) => (
          <p key={line.lineId}>
            {line.title} <span className="block text-sm text-muted">{deliveredOn(view.market.lang, line.deliveredAt!, view.market.locale, view.store.timeZone)}</span>
          </p>
        ))}
      </section>
    </div>
  );
}

function downloadList({ store, market, m, paid, downloads }: OrderView) {
  return (
    <section aria-labelledby="downloads-heading">
      <h2 id="downloads-heading" className="mb-2 font-medium">
        {m.downloads}
      </h2>
      {paid ? (
        <Downloads
          downloads={downloads}
          base={marketPath(store.slug, market.slug, "/download")}
          m={m}
          locale={market.locale}
          timeZone={store.timeZone}
        />
      ) : (
        <p className="text-sm text-muted">{m.downloadsAfterPayment}</p>
      )}
    </section>
  );
}

/**
 * The pages and courses the order's passes open (D981, D998), once it is paid: each a link to read or take it, through `/api/unlock` (D994),
 * which opens it for this browser, as the order page's own key proves it paid. On another device the reader signs in on the page or the course
 * with the order's email (the sign-in makes the order theirs, `claimOrders()`). A plain link: a route is never fetched ahead.
 */
function passesBlock({ market, order, paid, passes, courseWords, sessionId }: OrderView) {
  if (!paid || passes.length === 0) return null;
  const w = lockText(market.lang);
  const pages = passes.filter((pass) => !pass.course);
  const courses = passes.filter((pass) => pass.course);
  const list = (items: typeof passes, heading: string, note: string, id: string) => (
    <section aria-labelledby={id}>
      <h2 id={id} className="mb-2 font-medium">
        {heading}
      </h2>
      <ul className="flex flex-col gap-2">
        {items.map((pass) => (
          <li key={pass.path}>
            <a href={`${paidPath(order.id, pass.course ? { course: pass.id } : { page: pass.id })}&session_id=${encodeURIComponent(sessionId)}`} className="underline underline-offset-2">
              {pass.title}
            </a>
          </li>
        ))}
      </ul>
      {order.email && <p className="mt-2 text-sm text-muted">{note.replace("{email}", order.email)}</p>}
    </section>
  );
  return (
    <>
      {pages.length > 0 && list(pages, w.readPage, w.readPageNote, "passes-heading")}
      {courses.length > 0 && courseWords && list(courses, courseWords.orderCourse, courseWords.orderNote, "courses-heading")}
    </>
  );
}

function addressBlock({ order, m }: OrderView) {
  const address = order.shippingAddress;
  if (!order.ships || !address.line1) return null;
  return (
    <section>
      <h2 className="mb-1 font-medium">{m.deliverTo}</h2>
      <address className="not-italic">
        {[address.name, address.line1, address.line2, `${address.postalCode ?? ""} ${address.city ?? ""}`]
          .filter((part) => part && part.trim())
          .map((part) => (
            <span key={part} className="block">
              {part}
            </span>
          ))}
      </address>
    </section>
  );
}

function termsBlock({ store, market, order, sessionId, terms, m }: OrderView) {
  if (!terms || terms.snapshots.length === 0) return null;
  const date = dateIn(store, terms.acceptedAt, "long", market.locale);
  return (
    <section aria-labelledby="terms-heading">
      <h2 id="terms-heading" className="mb-1 font-medium">
        {m.terms.orderHeading}
      </h2>
      <p className="mb-2 text-sm text-muted">{terms.mode === "checkbox" ? m.terms.orderTicked(date) : m.terms.orderShown(date)}</p>
      <ul className="flex flex-col gap-1">
        {terms.snapshots.map((shown) => (
          <li key={shown.role}>
            <Link
              href={`${marketPath(store.slug, market.slug, `/order/${order.id}/terms/${shown.role}`)}?session_id=${encodeURIComponent(sessionId)}`}
              className="underline"
            >
              {shown.title}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function continueLink({ store, market, m }: OrderView) {
  return (
    <Link href={marketHome(store.slug, market.slug)} className="underline">
      {m.continueShopping}
    </Link>
  );
}

/** Each file with its link; a plain link, so nothing fetches it ahead of a click. */
function Downloads({
  downloads,
  base,
  m,
  locale,
  timeZone,
}: {
  downloads: OrderDownload[];
  base: string;
  m: Messages;
  locale: string;
  /** The store's zone: a link's last day is the store's (D796). */
  timeZone: string;
}) {
  const date = (iso: string) => dateIn(timeZone, iso, "long", locale);
  return (
    <ul className="divide-y divide-border">
      {downloads.map((file) => (
        <li key={file.token} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div>
            <p className="font-medium">{file.name}</p>
            <p className="text-sm text-muted">
              {[
                fileSize(file.sizeBytes),
                !file.gone && file.left !== null && m.downloadsLeft(file.left),
                !file.gone && file.expiresAt && m.downloadUntil(date(file.expiresAt)),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          {file.gone ? (
            <p className="max-w-sm text-sm">{m.downloadGone}</p>
          ) : (
            <a
              href={`${base}/${file.token}`}
              className="inline-flex min-h-11 items-center button-primary px-5 text-sm font-medium"
            >
              {m.download}
              <span className="sr-only">: {file.name}</span>
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}

/** What became of the account asked for at checkout (D32). */
function AccountOutcome({
  account,
  store,
  market,
  m,
  signIn,
  accountUrl,
}: {
  account: CheckoutAccount;
  store: string;
  market: string;
  m: Messages;
  signIn: () => Promise<void>;
  accountUrl: string;
}) {
  const a = m.account;
  if (account.outcome === "created") {
    return (
      <section aria-labelledby="account-heading" className="flex flex-col gap-3">
        <h2 id="account-heading" className="font-medium">
          {a.accountCreated}
        </h2>
        <p>{a.accountCreatedIntro(account.email)}</p>
        {account.canSignIn ? (
          <form action={signIn}>
            <button type="submit" className="min-h-11 button-primary px-5 font-medium">
              {a.goToAccount}
            </button>
          </form>
        ) : (
          <Link href={accountUrl} className="underline">
            {a.goToAccount}
          </Link>
        )}
      </section>
    );
  }
  return (
    <section aria-labelledby="account-heading" className="flex flex-col gap-3">
      <h2 id="account-heading" className="font-medium">
        {a.accountKnownTitle}
      </h2>
      <p>{a.accountKnown(account.email)}</p>
      <PasswordReset
        store={store}
        market={market}
        email={account.email}
        labels={{
          email: a.email,
          sendCode: a.sendCode,
          sending: a.sending,
          code: a.code,
          newCode: a.newCode,
          resetIntro: a.resetIntro,
          newPassword: a.newPassword,
          passwordRule: a.passwordRule,
          saveAndSignIn: a.saveAndSignIn,
          signingIn: a.signingIn,
        }}
      />
    </section>
  );
}
