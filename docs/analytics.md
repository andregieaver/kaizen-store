# Store analytics (D152)

The owner's cockpit: `/admin/{store}/analytics`. It answers four questions fast:

1. **Are we making money?** (Overview, Finance)
2. **Why are sales changing?** (the change explained: traffic × conversion × basket, by device, channel, market, product)
3. **Which customers and products drive the business?** (Customers, Products, Marketing)
4. **Is there anything to act on today?** (alerts, targets, stock)

Eight to twelve instruments on the first screen; everything else is a drill-down. Every number has one
definition (below), worked out in code from the database, never by a model. The AI manager repeats it.

## Honesty rules

- A figure that cannot be known is **not shown as zero**: it shows what is missing and how to add it
  (costs not entered, visit counting off, no marketing spend entered).
- A figure that is estimated says so in its label ("estimated payment fees") and where the estimate comes from.
- Profit figures say how much of sales they cover (`costCoverage`): "based on 83 % of sales". Where cost is known for only part
  of sales, profit is an **estimate** and says so ("estimated from the 83 % of sales whose cost is known"); with too little known
  (under 30 %) it is missing, never a number that treats unknown cost as free (see Gross profit below).
- Small numbers do not raise alerts or verdicts: every rule has a minimum volume.
- Never a model for a number; a model may only word a diagnosis that code already worked out.

## Definitions (the one place they are written down)

All amounts are in the **store's main currency** (`mainCurrency(store)`), **without VAT**, unless a label says otherwise.
Dates are in the store's time zone (`store.timeZone`), a day being midnight to midnight there; a period is
`[from, to)` in whole days.

| Term | Definition |
|---|---|
| **Paid order** | `orders.copied_from is null and orders.host_id is null` and a `captured` payment exists. A paid order that was later cancelled and refunded still counts here; its refund is subtracted as a refund. Pending, unpaid and copied orders and hosts' orders (the store earns a commission there, not the sale) never count. Dated by `placed_at`, except an order on payment terms (D387): dated by the moment its balance was paid in full (`orders.sold_at`, `SOLD_AT` in `analytics-sql.ts`, set by the database when `order_payment_terms.paid_at` is), and in no period before that, even while part of it is paid. |
| **Revenue** | Σ over paid orders of `total_minor − tax_minor`: goods after discounts plus shipping income, without VAT. |
| **Gross sales** | Goods before discounts, without VAT: Σ line `unit_price × quantity / (1 + tax_rate)`. |
| **Discounts** | Σ line `discount_minor / (1 + tax_rate)` (campaign, group, referral, bonus credit and code, all of them) **plus the discount on shipping** (a free-shipping code): what an order's `discount_minor` holds beyond its lines' discounts, without VAT at the shipping's rate (the country's standard rate). |
| **Orders after a message** | Paid orders placed within 7 days of the latest broadcast, automation email or text that reached the buyer (address or account), each counted once for that message (D761, `creditOrders()`): a broadcast's report, a text's page, Automations and Analytics → Marketing's *Your emails and texts*. Some would have come anyway. |
| **Shipping income** | Shipping **as charged before any discount on it**, without VAT: `shipping_minor` less its VAT, plus the shipping discount's VAT-free amount (which Discounts holds). Shipping charged after the discount is `shipping_minor − shipping discount − (the order's `tax_minor` − its lines' `tax_minor`)`, because `placeOrder()` takes VAT on `shipping − shipping discount`. Revenue = gross sales − discounts + shipping income (a free-shipping code lowers both discounts and shipping income's net by the same amount, so nothing is left for a "rounding" line). |
| **VAT** | Σ `tax_minor`: the VAT **charged**. An order whose VAT was not charged (reverse charge to a business with a valid EU VAT number, D157: `orders.vat_kind = 'reverse_charge'`) has `tax_minor` 0 and its total is net; the VAT it did not charge (the **VAT relieved**, `orders.vat_relief_minor`, each line's share in `order_lines.vat_relief_minor`) is part of the order's `discount_minor` so the database's sums add up, and is **never a discount here**: Discounts, the discount kinds and the shipping split all take `vat_relief_minor` out of `discount_minor` first, so the same sale is the same gross sales, discounts, shipping income and revenue with or without its VAT. Shipping's VAT rate is the order's own `shipping_tax_rate` (the country's current standard rate only for an order that has none). |
| **Refunds** | Succeeded `refunds`, dated by `refunds.created_at`, each scaled to without-VAT by its order's `(total − tax) / total`. A refund made in Stripe's or Mollie's own dashboard is counted once the provider reports it (D159: `applyStripeRefund()`, `applyRefundReport()` write its row); one the provider cannot match to a payment here is not, and the page says so. **A refund that settles an order change is not a refund** (D174, `refunds.order_edit_id` set, `NOT_EDIT_REFUND` in `analytics-sql.ts`): the change already lowered the order's total, so counting it as well would take the sale off twice. It is left out of Refunds, Net revenue, the refund rate, the share of orders with a refund, a product's and a customer's refunds, the refund alert, the AI manager's `sales_summary` and the reconciliation's refunds line. A refund made after a change (a later return, a goodwill refund) is a refund as any other. |
| **Card held, to capture** (D289, wave 4 unit B) | An order whose card is authorised and not yet charged (`orders.status = 'authorized'`) has no captured payment, so it is **not a paid order** and counts in no figure (orders, revenue, VAT, units, conversion, the staff alert) until it is captured; it is then a paid order dated by `placed_at` like any other. One that is cancelled or whose hold ends never counts. **Capturing less than was held** records the rest as a succeeded refund of kind `release` dated at the capture: it is a refund in every figure (Refunds, Net revenue, the refund rate), with its credit note, since the invoice is issued on the whole order. |
| **Net revenue** | Revenue − refunds. |
| **Orders** | Count of paid orders. |
| **Staff-made order** (D173, wave 3) | A paid order with `orders.source = 'draft'`: made by staff from a draft order (sent to the customer as a pay link, or taken as paid outside Kaizen). It is **a paid order like any other** for revenue, VAT, orders, AOV, discounts, refunds, customers, the Finance bridge and the product figures, and it is **left out of everything that asks where a sale came from**: conversion rate (the numerator counts `source = 'checkout'` orders only), the funnel's purchases (a draft has no cart, so no visit), the device, market and landing-page tables of the Traffic page (their orders are visits' orders; the staff-made ones are named in a note and counted in `staffOrders`), and the product views' conversion. In the channel table it is its own row, **Staff-made** (`STAFF_CHANNEL`, no sessions, no conversion, no ad spend, never the diagnosis's or the CAC rule's channel): the table's revenue still adds up to the period's revenue, and the blended conversion leaves it out. A customer whose first order was staff-made is a new customer of the Staff-made channel. An order is staff-made when it is, never by who clicked: archived orders (`archived_at`) and orders with tags count exactly as before (archive is a visibility state, tags are labels: no figure reads either). |
| **Edited order** (D174, wave 3) | A paid order staff changed after purchase (`order_edits` with status `applied`, `orders.edited_at` set). It is **one paid order at its amounts as they are now**, dated by `placed_at` like every order: revenue, VAT, gross sales, discounts, shipping income, units, COGS and the product figures read its lines and totals as edited, so a change moves the figures of the day the order was **placed**, not of the day it was changed (Shopify shows a later change as an order of its own; Kaizen amends the order, and the Finance page says so in a note). Added lines are units sold and removed units are not; units kept keep the price, discounts and cost they were sold with (`unit_cost_minor` of an added line is the variant's cost on the day of the change, copied as a sale copies it). **The payment of a higher total** (`payments.order_edit_id`) is not an order and adds nothing to Orders or AOV (`PAID` asks only whether a captured payment exists); its Kaizen fee is a platform fee like any other. **The refund of a lower total** is not a refund (Refunds, above). A change **waiting for the customer's payment** (`awaiting_payment`) changes no figure: the order is as it was until it is paid. The tax reports (D161) date the change's documents (an additional invoice and a credit note, D159 extended) by the change, so the reconciliation names the difference (below, *Reconciliation*). |
| **Exchange order** (D239, wave 3) | A paid order with `orders.source = 'exchange'`: the replacement goods of a return, paid partly or wholly by the return's credit (`docs/wave-3-exchanges.md`). It is **a paid order like any other** for revenue, VAT, orders, AOV, discounts, refunds, units, COGS, the Finance bridge, the product figures and the returns cohort (its goods can come back too), dated by `placed_at`, and its captured payments include the `exchange` payment (`payments.provider = 'exchange'`) that carries the credit. It is **left out of everything that asks where a sale came from**, as a staff-made order is: conversion (`FROM_CHECKOUT`), the funnel, the device, market and landing-page tables of the Traffic page (named apart in `TrafficReport.exchangeOrders`, one note) and the product views' conversion. In the channel table it is its own row, **Exchanges** (`EXCHANGE_CHANNEL`, `EXCHANGE_ORDER` in `analytics-sql.ts`: no sessions, no conversion, no ad spend, never the diagnosis's or the CAC rule's channel), so the table's revenue still adds up. **Known limits, said here rather than hidden**: the payment-fee estimate (`analytics_settings`) is made on the order's total, as for every order, though the part paid by the credit took no card fee (it overstates the fees by that share, as it does for an order paid outside Kaizen); and on the Customers page the exchange order is an order of the customer like any other, so a customer who exchanged has one order more and can count as returning or repeat: Kaizen does not yet tell a replacement from a repeat purchase there. |
| **Lost parcel sent again** (D679, `docs/100-day-challenge.md` B3) | An order with `orders.source = 'replacement'` (`replaces_order_id` the order whose parcel the carrier lost or sent back): the same goods at 0, paid at once without a payment, its stock drawn, no invoice and no VAT. It has no captured payment, so it is **no sale**: never among the orders, revenue, AOV, units, COGS, conversion or the customers' counts (`PAID`). Its cost is its own line on the Finance bridge, **Lost parcels sent again** (`Totals.replacementsMinor`): its goods at the cost frozen on its lines, each parcel at its label's price and one without (or none sent yet) at the store's estimate per parcel, dated by the replacement's `placed_at` and subtracted before contribution profit. Profit per order shows it on the lost order (line `replacement`); a replacement line without a cost leaves that order's profit unknown. |
| **Transfer** (D239) | The part of a return's credit that paid for an exchange order: on the original order a `refunds` row with `kind = 'transfer'` (succeeded, no Stripe call), on the exchange order the equal `exchange` payment. **It is a refund** (goods came back and the original sale is reduced, with a credit note): it is in Refunds, Net revenue, the refund rate, the share of orders with a refund, the products' and customers' refunds, `sales_summary` and the reconciliation's refunds line exactly as a money refund is, and it is in the Returns section's *Refunded for returns*. The money the shopper got back (the remainder, `kind = 'money'`) is a refund as any other. The exchange order's revenue is the new sale, so an even exchange shows the original sale, its refund and the new sale: net revenue moves only by the price difference. |
| **Custom item** (D173) | A line staff typed into a draft (`order_lines.custom`, no variant, a service). It is in revenue, VAT, gross sales and units of nothing (a service is not a unit of goods), and **not in the product rankings** (it has no product): the Products page shows all custom items as one row, **Custom items**, apart from *Other lines* (sign-up fees and the like), with no views and no conversion. Its cost is **not known** (staff entered none and there is no variant to hold one): it counts against cost coverage like a goods line without a cost, never as a cost of 0. |
| **Custom price** (D173) | A price staff typed over the list price on a draft's line is **the price charged, not a discount**: Gross sales are the price charged (`unit_price × quantity`), `order_lines.list_price_minor` is information only and no total reads it. The **staff discount** (`orders.staff_discount_minor`, each line's share in `order_lines.staff_discount_minor`) is a discount: it is in Discounts and in the discount-dependency figures, as its own kind **Staff discounts** in the Marketing page's discount breakdown (never lumped into *Discount codes*, whose figure is what is left after every named kind, this one included). |
| **AOV** | Revenue / orders. |
| **COGS** | Σ `order_lines.unit_cost_minor × quantity` (main currency, kept on the line when it was sold). A line whose cost was not known has `unit_cost_minor` null and is not counted in COGS; **cost coverage** = share of the **lines'** revenue (Σ line `total − tax`) whose cost is known (lines with no variant, such as sign-up fees, count as known at 0; an order with no line at all counts as known too). Shipping income is not a line, so it is in neither the numerator nor the denominator: with no product cost entered, coverage is 0 and profit needs costs, whatever shipping was charged. The Overview, Finance, Products and Marketing (per channel) all use this one definition. |
| **Gross profit** | Net revenue − COGS, by **coverage** (`costModeOf()` in `analytics-kpi.ts`, `ESTIMATE_MIN_COVERAGE` = 0.3): at coverage **1** (or nothing sold) it is exact. From **0.3 up to, not including, 1** it is **estimated**: COGS is scaled from the covered sales to all of them, `COGS_est = COGS / coverage` (= COGS / covered line revenue × line revenue; `estimatedCogs()`), gross profit = net revenue − COGS_est, and every place that shows it says "estimated from the N % of sales whose cost is known" (the Finance bridge marks the COGS, gross, contribution and operating lines estimated; KPI cards carry the "based on N % of sales" hint). **Below 0.3** (and at 0) there is **no figure** (null, an "add costs" prompt): too little is known to scale from. Unknown cost is never taken as zero. **Gross margin %** is computed on the **covered revenue only** and is shown whenever coverage > 0, with its coverage: (covered net revenue − COGS) / covered net revenue, where covered net revenue = net revenue × coverage (refunds and shipping income spread in proportion; `coveredMargin()`). It therefore equals estimated gross profit / net revenue where profit is estimated, and gross profit / net revenue where it is exact. A series point (a day, a week) is judged on its own coverage, so its estimates do not add up to the period's own. Per-product and per-channel profit is **not** estimated: a product's profit is net revenue − the cost of the lines whose cost is known (none known: no figure) and a channel's contribution counts a sale's cost only where it is known, so both say so ("based on N % of this product's sales", the Marketing page's note) and a part-costed row looks better than it is. |
| **Payment fees** | Per paid order: **Stripe's own fee** (`payments.provider_fee_minor`, read from the charge's balance transaction, D290; Kaizena Flow's application fee is the platform fee and not in it) when every captured Stripe payment of the order has one in a currency the store converts; otherwise **estimated**, `payment_fee_bps` of its total (with VAT) + `payment_fee_fixed_minor` (settings). The label says *estimated* unless every order's fee is real, and how many are. |
| **Platform fees** | Σ `payments.kaizen_fee_minor` of captured payments (what Kaizen took, real). |
| **Shipping costs** | Each parcel at its booked label's price (`shipments.label_cost_minor`, without VAT, in the order's currency) where it was given, as profit per order counts it (D415, D623); `shipping_cost_minor` (settings) for each parcel without one, and once for a paid order with a physical line sent in no parcel yet. |
| **Marketing spend** | Σ `marketing_spend.amount_minor` in the period (entered by the owner, per day, channel and campaign). |
| **Lost disputes** (D288, wave 4) | Disputes (chargebacks) Stripe closed as **lost** (`payment_disputes.outcome = 'lost'`), dated by `closed_at`, not in Stripe's test mode, copied and hosts' orders left out: each disputed amount scaled to without VAT by its order's `(total − tax) / total`, as refunds are, **plus the dispute fee** where Stripe's balance transactions give it in the dispute's currency (a fee has no VAT; unknown, it is left out and the line says *where it is known*). Money out, **never a refund**: it is not in Refunds, Net revenue, the refund rate or the reconciliation's refunds line, has no credit note and puts nothing back in stock. It is a cost line of the Finance bridge between Marketing and Contribution profit, shown only when there is one. A dispute won, an inquiry closed or a dispute prevented takes nothing. Converted at today's rates; a currency with no rate is left out and counted. |
| **Contribution profit** | Net revenue − COGS − payment fees − platform fees − shipping costs − marketing spend − lost disputes, with the COGS of the Gross profit row (so estimated while coverage is under 1 and missing under 0.3). |
| **Owed to customers** (D381, wave 11 unit B) | Bonus credit and gift cards are money the store owes until they are used. Each is a **roll-forward from its own ledger**: *at the start* is the sum of the ledger's entries dated before the period's first instant (the store's day), *at the end* the sum dated before its end (or now, if the period is still running), and between them each kind's entries in the period in a column (bonus: given = earned and referral rewards, used = redeemed, given back = restored, taken back = reversed, expired, changed by staff; gift cards: given = issued, used = spent and held for unpaid orders, given back = refunded back, taken back = deactivated, expired, changed by staff); a kind not mapped is *other*. A row adds up by construction; one that does not says by how much (never made to fit). **Held now**: bonus credit is the sum of `commerce.bonus_balance()` (available and pending) over the store's customers, the bonus page's figure; gift cards as above (live, delivered cards). The two can differ from *at the end*: bonus credit that ran out is written off by the night's job, and a gift card not yet delivered is owed but held by nobody. Bonus credit is in the program's currency; when that is not the main currency, the main currency's amount is shown beside it for display only. Gift cards per currency; nothing is converted into or added across currencies (`liabilityRows()`, `src/server/liabilities.ts`). The CSV is `finance.liabilities`, a currency per row. |
| **Gift cards** (D300 F4, wave 5) | A gift card sold is a multi-purpose voucher: money the store owes until it is spent, **never a sale**. A gift card line (an order line of a product of kind `gift_card`, `GIFT_CARD_LINE` in `analytics-sql.ts`, no VAT) is left out of Revenue, Gross sales, units and cost coverage; an order whose lines are all gift cards is not counted as an order; a refund of an order is scaled by what of the order is not gift cards, `(total − tax − gift cards) / total` (`VOUCHER_NET`), so a mixed order's refund is shared by its goods (an estimate when only its gift card was withdrawn). **Spending** a card is a sale like any: the order counts in full whatever paid it, and what gift cards paid is no card payment to estimate a fee on. **What customers hold** is, per currency and never converted or added across currencies, the balance (`commerce.gift_card_balance()`) of live cards now: active, delivered, not expired, of the store's payment mode now (a store still testing sees its test cards, a live store only its real ones). The period's movements per currency are the ledger's entries dated in it: issued, spent (an order's hold, less what was given back, on the day it was spent), refunded back, changed by staff (up and down together), expired and deactivated (`giftCardLiability()`). The CSV is `finance.gift_cards`, a currency per row. |
| **Owed on payment terms** (D293, wave 4) | The balance of orders bought on a company's payment terms and not yet paid (`order_payment_terms.paid_at` null, the order `paid` or `fulfilled` as a shop status, its `balance_minor`), **as it stands when the page is read**: not a figure of the period. **Overdue** is the part whose `due_on` is before the store's day, **Due** the rest. Never revenue, never in Net revenue, VAT or the bridge: an order on terms is a sale only when its balance is paid in full, and is then dated by that moment (`orders.sold_at`, D387; before D387 by `placed_at`), so a closed period's figures never grow when an order placed in it is paid later. A part paid (money recorded outside, or one of several payments) lowers the balance shown here and is in no figure until the rest arrives. An invoice cancelled before it was paid (a `void`, its credit note) is in no figure. Copied orders left out. Converted at today's rates; a currency with no rate is left out and counted. |
| **Payments by method** (D288, wave 4) | The Finance page's table: the captured payments of the period's paid orders (by the order's `placed_at`, as revenue), grouped by what the provider said they were (`payments.wallet` over `method_type`: *Apple Pay*, *Card*, *Klarna*; a payment staff recorded by its own method, *Recorded by staff: Cash*; a return's credit, *Credit from a return*; a venue payment, *At the venue*), with the refunds made on them **in the period** (by the refund's own date, an order change's refund left out, as Refunds) and the payment fee estimated from Analytics settings for Stripe payments only (none for the others). **With VAT, as the money moved** (the one table of the page that is, its headers say so): the rows add up to the money received for the period's paid orders. A Stripe payment whose charge Kaizena Flow has not read yet is **Unknown** and counted in a note; nothing is guessed. Its fee is Stripe's real fee where the payment has one in its own currency (D290), else the estimate, counted in a note. |
| **Payouts** (D290, wave 4) | The Payouts page: every Stripe payout to the store's bank whose arrival day (in the store's time zone; the day it was made when Stripe gives none) is in the period, in **its own currency** as Stripe paid it, with Stripe's fees and Kaizena Flow's fee in it apart (its lines' fees, Kaizena Flow's application fee read from each charge's payment) and what it settles (payments, refunds, disputes). A payout **adds up** when its lines' net equals its amount; one that does not shows the difference; one holding charges, refunds or disputes with no order shows that amount as *money not tied to an order*. A payout not yet paid, a manual one (Stripe lists no lines) and one with more lines than are read say so and are never reconciled by guess. Totals are the **paid, live** payouts converted to the main currency (a currency without a rate left out and counted; test payouts listed and left out). With VAT, as the money moved. |
| **Operating profit (estimate)** | Contribution profit − fixed costs (`fixed_costs_monthly_minor`, pro rata by day); estimated and missing with contribution profit. |
| **Customer key** | `lower(coalesce(customers.email, orders.email))` over paid orders (an account's orders follow the account, a guest is their email). Orders with no key are not customers. **An erased person's order** (its personal data restricted for the bookkeeping duty, or anonymised: `orders.restricted_at` / `anonymised_at`, D162) belongs to nobody: it counts in revenue, VAT, refunds and orders exactly as before, but as a customer of its own with the key `order:{id}` (`GONE`, `CUSTOMER_KEY` in `analytics-sql.ts`), never joined to the person's other orders or to a later sign-up with the same address, and never in the top-customers list (which names people). The AI manager's `customer_insights` leaves such an order out of its customers but keeps it in the period's average order. |
| **New customer** | Their first paid order is in the period. **Returning customer**: a paid order in the period, first one earlier. |
| **Sessions (visits)** | Rows in `visits` for the period (a visitor-day: one hashed visitor on one day), bots and people who send Global Privacy Control left out. Only when `stores.visit_counting` is on. |
| **Conversion rate** | Paid orders **from a shopper's checkout** (`orders.source = 'checkout'`, `FROM_CHECKOUT`) / sessions over the days both are known (from the first counted day). A staff-made order (below) was not a visit and is left out of the numerator, so a store that makes draft orders is not shown a conversion it did not earn. |
| **Revenue per visitor** | Net revenue / sessions. **Contribution profit per visitor** likewise. |
| **Repeat purchase rate (N days)** | Of customers whose first order is at least N days old, the share who bought again within N days of it. N = 30, 90, 180, 365. |
| **Purchase frequency** | Paid orders in the last 365 days / distinct customers in the last 365 days. |
| **LTV (historic)** | Mean over customers of (their net revenue, and contribution when costs are known, to date). **LTV (predicted)** = contribution per order × orders per customer per year × lifespan (`ltv_lifespan_years`, default 3); with no costs, revenue per order is used and the label says revenue. |
| **CAC** | Acquisition marketing spend / new customers (blended; per channel where spend and attribution allow). **ROAS** (a channel's) = revenue attributed to the channel / its spend. **ROAS (blended)**, the "All channels" row and the Marketing headline = revenue attributed to the channels that **have ad spend** / the spend of those channels: direct, organic and unknown sales are not a return on ad spend and are never in it. **MER** (marketing efficiency ratio) = **all** revenue / **all** ad spend, shown as its own card, labelled "every sale divided by every ad krone" (the currency's own unit), never as a ROAS; it flatters the ads, since sales that came without them are in it. **Profit ROAS** = contribution before marketing / spend, per channel, and blended likewise over the channels that have spend (none when any of those channels' costs are unknown; per-channel profit is on known costs, see Gross profit). **LTV:CAC** = predicted LTV / CAC. |
| **Campaign** (D303 I3, wave 5) | A pair of the visit's tidied `source` and `campaign` (from `utm_source`/`utm_campaign`, as kept on `visits`), only where the campaign is not empty. A campaign's **sessions** are its visits in the period; its **orders** and **revenue** are the paid orders (`PAID`, from a shopper's checkout) whose cart's visit carried it, without VAT, in the main currency, copied and host orders out (as the channel table's); its **spend** is `marketing_spend` whose campaign equals the campaign's (case-insensitive, tidied the same way) in the period, whatever its channel; **CAC** = spend / its new customers and **ROAS** = revenue / spend, both shown only with spend (*No spend entered*, never 0). **Attribution model**: *Last visit* (default) is the visit of the day the cart was made, as for channels; *First visit in 30 days* uses that visit's `first_*` columns, known only for visitors who allowed statistics cookies (`kaizen_touch_{store}`), so the page counts only orders that have one and says how many of the period's orders it covers; it never fills the rest. |
| **Post** (D870 S1.1) | A visit's `source`, `campaign` and `content` (`utm_content`, kept on `visits.content`), where the content is not empty (`p-` and a post's reference, or `bio`). Its sessions, carts, and the paid checkout orders of those carts with revenue, line revenue and cost of goods, as a campaign's; gross profit only when every line's cost is known (`postRows()`). Last visit only. |
| **Company visits** (D890) | Rows in `company_visits` for the period: a company, a store day, its visitor-days (a visitor counts once a day, on the view that began their visit) and page views. A company's **visits** are those summed, its **days** the days with any. Only while `company_recognition` is on; more under "Companies". |
| **Refund rate** | Refunds / revenue (same period, refunds by their own date). Also shown: share of orders with a refund. |
| **Discount dependency** | Paid orders with any discount / paid orders. |
| **Velocity** | Units sold per day over 7 and over 30 days (goods only); **days of stock** = on hand / (0.6 × 7-day + 0.4 × 30-day velocity); none when nothing sold. |
| **Dead stock** | On hand > 0 and not sold for 90 days. **Sell-through** = units sold / (units sold + on hand at the end). **Turnover** = COGS over 365 days / current stock at cost. |
| **On hand** (D172, wave 3) | Units at the store's **active** locations, summed (`inventory_levels.on_hand`). It is below zero only for a variant that sells on backorder (`stock_policy = 'continue'`), where it is what the store still has to receive. **A negative figure counts as 0** in stock value, units on hand, days of stock, dead stock, sell-through and the stock-out alert's "on hand"; the table shows the figure as it is and the owed units beside it, never a 0 that hides a debt. A variant on backorder is **out** (nothing on hand), not a separate state: its pill says "On backorder" and the page says how many units are owed. |
| **Owed** (D172, per line since D174) | Units on backorder that paid orders still wait for: Σ per line `min(order_lines.backorder_quantity, units to send)` of orders with status `paid` (a captured payment, not yet sent in full), copied (`C-…`) orders left out. *Units to send* is `commerce.line_to_send()` (ordered − in parcels − withdrawn, D174), so a backordered unit already sent in a parcel of a partly sent order, or withdrawn before sending, is not owed (`OWED_LINE` and `OWED_UNITS` in `analytics-sql.ts`). Per variant and in total; it is the Inventory page's own figure (`inventoryCounts().owed`, held equal by a test). A sent order owes nothing. Units are a count, so there is no currency and no VAT in it. |
| **Warning level** (D172) | The variant's own `low_stock_threshold` (set in the product editor or by file; empty = none). A variant is **at or below its level** when on hand is at or below it, **and is shown as running low** unless it is out (nothing on hand is out) or dead (unsold for 90 days, where restocking is not the advice). Without a level of its own, **running low** is the pace rule (days of stock 14 or fewer, with at least 3 units sold in 30 days). The control center's and the store Home's "at or below their level" count is `stock_alerts` rows in state `low` for the store's goods in active or draft products, the same variants the Inventory page lists under *low* (`inventoryCounts().low`, held equal by a test): a level that never was set is never counted, and a variant that is out is counted there only when it has a level. Their other stock counts (D172): **out of stock** is a variant that stops at zero (`deny`) with nothing on hand over the active locations (one that sells on backorder is not out, it is owed); **running low** is a variant with no level of its own and 1 to 3 on hand (a variant that is gone is out, not also low); **owed** is the figure above, for the same variants the Inventory page lists. A member who may not open Products sees none of them, left out and never shown as 0. |
| **Drafts waiting for payment** (D173, wave 3) | `commerce.draft_orders` of status `sent`: a draft order staff sent to a customer as a pay link, whose order exists (`pending_payment`, numbered, its goods held) and is not paid. Counted per store by the control center and the store Home, only for a member who may read orders (`sales` is not in `hides`; left out, never shown as 0), with when the oldest was sent (`min(sent_at)`) and how many pay links end within `DRAFT_EXPIRING_DAYS` = 2 days (`expires_at <= now() + 2 days`: their order is then cancelled by the five-minute job and keeps its number). Not a sale: an unpaid draft's order is in no revenue figure until a payment is captured, and an open draft (no order yet) is not counted at all. Counts only, never a customer's name or email. |
| **MRR** | Active and past-due subscriptions: renewal total without VAT, per interval normalised to a month (week × 52/12, year / 12, divided by `interval_count`), in the main currency (subscriptions are in the country's own currency). |
| **Churn rate** | Of the subscriptions active at the period's start, the share cancelled during it: `cancelled.fromStart / activeAtStart`. A subscription begun and cancelled inside the period is not in the base and so not in the rate (it is in the MRR bridge's churned line, which counts every cancellation). **Revenue churn** = MRR of those cancelled-from-start subscriptions / MRR at the start. |

### Currencies

`orders.currency` is the currency the shopper saw; no rate is kept on an order and `store_currencies` keeps only
today's rate. Aggregates are grouped by currency in SQL and converted **in code** with `convertMinor()` and
`store.localization.rates`; a currency with no rate is left out and counted (`unconverted`), and the page says so. This holds on every page: the Customers page leaves such orders out of its new/returning customers and orders (the customer is counted in `unconverted`), as the Overview does, never as an order of 0. History is
therefore valued at today's rates. Costs, spend, fees and targets are entered in the main currency.

## Data

New (migration `analytics` + `analytics_rules`):

- `product_variants.cost_minor` (nullable, main currency): what one unit costs. Edited in the product editor.
- `product_variants.low_stock_threshold` (nullable, wave 3, D172): the owner's own warning level (units, on hand over the active locations); `stock_policy` (`deny` or `continue`) and `order_lines.backorder_quantity` say what sells on backorder and what is owed. Read, never written, by the Inventory analysis, the control center and the AI manager's stock tools.
- `order_lines.unit_cost_minor` (nullable): the variant's cost when the line was sold (`placeOrder()`, the subscription renewal, `copy_orders`), so later cost changes never rewrite history. Costs entered later can be applied to earlier lines with null cost (`backfillCosts()`, owner only).
- `analytics_settings` (store): `payment_fee_bps`, `payment_fee_fixed_minor`, `shipping_cost_minor`, `fixed_costs_monthly_minor`, `ltv_lifespan_years`.
- `analytics_targets` (store, month): net revenue target.
- `marketing_spend` (store, day, channel, campaign): amount.
- `stores.visit_counting` (default **off**): cookieless visit counting (below).
- `visits`, `product_views`, `carts.visit_id`: only filled while visit counting is on.

All are `never` in `COPY_RULES` except the variant cost column, which `duplicate_store()` and `clone_store()` copy with the variant.

## Visit counting (no cookies, no storage, no cookie banner)

An owner switches it on under Analytics settings, knowing what it is; it is off until then. The store's Cookies page
(shopper-facing, in each of the store's languages, `visitCounting` in `src/lib/i18n.ts`) and the admin's Cookies page say what
it does, including that a cart ties the visit to a sale. The owner's own privacy policy is theirs to write.

**What is and is not claimed.** A visit row holds no name, contact detail, IP address or user agent, and nothing is set or
stored in the browser, so it shows no cookie banner. It is *not* "anonymous": the id is a keyed hash of address and user agent
(not random), and a visit that has a cart is tied to that cart, and so to the order made from it and whoever placed it.
Whoever holds the server's secret (`SETTINGS_ENCRYPTION_KEY`, from which every day's key is derived; it is not destroyed) could
test a known address and user agent against a day's ids, so the id is a pseudonym, not a proof of anonymity. What the text to
shoppers promises is only: no cookies, no IP address or browser details stored, an id that changes every store day so it
cannot be followed from one day to the next, and that adding to the cart lets the store tell which channel a sale came from.

- **The beacon.** `VisitBeacon` (`src/components/visit-beacon.tsx`, mounted by `StoreVisits` in the market layout and in the
  country chooser's layout, only while the store has counting on) sends `navigator.sendBeacon` (a plain-text body) with the
  page's path (never its query), on the first page view of a page load the referring site's host (when it is another site), the
  four `utm_*` tags (`utm_content` since D870), and a flag for each ad click id that was in the address (`gclid`, `fbclid`, `ttclid`: true or absent,
  never its value), and nothing else. It sends nothing when the browser says Global Privacy Control or Do Not Track. The
  path is raw in the request; the server never stores it (below).
- **The endpoint.** `/api/visit` (POST only, same-site, at most 1000 bytes, no cookie, always an empty uncached 204 once the
  request is read) drops bots (`isBot()`), and anyone who sends Global Privacy Control or Do Not Track, and keeps **no IP
  address and no user agent**. The request must also come from a page *of the store the body names*
  (`fromStoresOwnPage()`): `Origin` and/or `Referer` must be the host the request came to, which is one of this store's own
  hosts, or, while stores live on Kaizen's host, a page under `/s/{store}` (so a `Referer` is needed there). A request with
  neither header, or from another store's page, is dropped (`wrong_site`).
  The check is `sameSite()` of `src/lib/same-site.ts`, imported from there: a beacon route must stay light and never import the
  chat's modules (`src/server/beacon-imports.scan.test.ts`).
- **The visitor.** One day clock: the **store's calendar day** (`storeDayKey(now, store.timeZone)`) is both the row's `day` and
  the day the key is for. The visitor is `HMAC-SHA256(key = HMAC(purpose key, store day), JSON[store id, ip, user agent])` cut
  to 24 hex characters, where the purpose key is `HMAC(SETTINGS_ENCRYPTION_KEY, "kaizen:visit-counting")`. The key changes every
  store day, so a stored id cannot be followed from one day to the next, and the cut hash cannot be turned back into an
  address. A row is one visitor-day: `visits (store_id, day, visitor)` with market, device class, channel, source, campaign,
  landing path, page views, product views, and when checkout was reached. One person on one store day is one row, whichever side
  of UTC midnight they are on.
- **The landing path is never the raw path.** Pages carry orders' ids and tokens in their addresses (a sign-in link, an invoice,
  an unsubscribe link), so `placeOfPath().landing` (`src/lib/visit-record.ts`) keeps only a short list of shapes, with the
  market's country in front (`/no`), and everything else is `(other)`: `/` (the country chooser), `/no`, `/no/p/{handle}` (the
  handle checked against a handle's characters and 100 characters), `/no/category/{slug}`, `/no/tag/{slug}`, `/no/blog`,
  `/no/blog/{slug}`, `/no/cart`, `/no/checkout`, `/no/search`, `/no/products`, and `/no/{slug}` for one segment that is a slug
  and not a working route (`account`, `order`, `unsubscribe`, `download`, `subscription`, `deliveries`, `wishlist`, `cookies`
  and the other reserved page slugs). Anything after those shapes (`/account/sign-in/{token}`, `/order/{id}`,
  `/cart/restore/{token}`, `/download/{token}`) makes the whole path `(other)`; the query and fragment are dropped first.
  The product counter still follows the real product handle.
- **Channel** is decided once, on the visitor-day's first page view, by `classifyChannel()` (referrer host and `utm_medium`
  / `utm_source`): direct, organic search, paid search, organic social, paid social, email, affiliate, referral, AI agents, other.
  **AI agents** (`ai_agent`, D353) is a visit from ChatGPT (`chatgpt.com`, `chat.openai.com`), Perplexity, Copilot or Gemini, or one whose
  `utm_source` names one; an order from a cart a shopping agent handed over (`carts.source = 'agent'`) counts there whatever visit opened it.
- **Carts.** A cart made when the same visitor-day already has a row gets `carts.visit_id` (`openCart()` →
  `attachVisitToCart()`: the same store day, one lookup), which is how an order knows its channel and device; orders with no
  visit are "Unknown" (a shopping agent's cart excepted, above). This is the one place a visit meets an order, and so a customer: nothing else links them, and deleting a
  visit (below) sets `visit_id` to null.
- **Limits against abuse** (`NEW_VISITS_PER_STORE_DAY` = 50,000 new rows per store per day; `NEW_VISITS_PER_ADDRESS_WINDOW` =
  100 new rows per address in ten minutes; `PAGE_VIEW_CAP` = 3,000 page views per visitor-day). They are counted in
  `commerce.chat_usage` (buckets `visits` and `vn:{keyed hash of the address}`, a keyed hash that holds no address and is
  deleted with the other counters after two days, `pruneChatUsage()`), before a *new* row is written; page views on a row that
  exists are not counted against the first two. They **bound** what a script can do (varying its user agent to start many
  rows, or posting from a script on the same host); they do not prevent it, and a count is not tamper-proof: the endpoint is
  open to the web and `Origin`/`Referer` are only what the sender says. A sudden jump in visits is worth a look before it is
  trusted. The check and the count are two statements, so a burst can overshoot a limit slightly.
- Rows older than 25 months are deleted by the daily job.


**Error pages (D663).** When a store page fails to render, the store's error page sends the store and the path to `/api/visit/error`, only where
the visit beacon runs and the browser does not ask not to be tracked. `recordPageError()` checks it as a page view (robots, privacy signals, the
store's own pages, counting on) and writes `visits.error_at` on the visitor's counted visit of the store's day, the first time only; it starts no
visit, so an error never counts a visitor. The autopilot's watch (`docs/100-day-challenge.md` F4) counts visitors who met an error per hour.
## Companies (D890, `src/server/company-visits.ts`, `src/lib/company-lookup.ts`, `/admin/{store}/analytics/companies`)

Which companies' own networks a store's counted visits came from. It rides on visit counting and adds no cookie, storage or banner.

- **The switch.** `stores.company_recognition` (default off), set on Analytics → Settings by the owner (`setCompanyRecognition()`), needs
  visit counting on. It is part of the paid Company insight extension (D1031): the owner switches it on while the account has it, and lookups stop
  while it does not; Kaizena Flow's own store always has it. The store's
  Cookies page says it while it is on (`cookieCompanies`, in each hand-written shop language).
- **The lookup.** A page view `recordVisit()` counted returns its store day, whether it started the visitor's row, its page shape and the
  address, which `/api/visit` hands to `recordCompanyVisit()` after the answer. The address is asked about once a **UTC day** whatever the
  store: the day's answer is kept in `company_lookups` under `lookupKey()` (HMAC of the day and the address with the visit purpose key, 32
  hex), never the address, and deleted after two days. Without an answer, within `LOOKUPS_PER_STORE_DAY` (2,000 a store a day, counted in
  `chat_usage` bucket `company-lookups`), Kaizena Flow's Leadfeeder connection (`company_lookup_settings`, the key encrypted) is asked:
  `GET https://api.leadfeeder.com/v1/ip/enrich?ip=…&account_id=…` with `X-Api-Key`, 3 s, 64 KB read, no redirect. Only
  `company_type = company` with a company id and a name is a company; a shared network or a 404 is none; anything else, a timeout or a
  network error is `failed`, kept for the day as well. Private, loopback and link-local addresses are never sent (`isLookupAddress()`).
  The address never reaches the database: every statement gets only its keyed hash, so neither a table nor a failed query's log holds it.
- **What is kept.** A company once, platform-wide (`visit_companies`: the source's id, name, legal form, website host, country, city, first
  industry, headcount range, register number, `do_not_contact`), updated from each new answer. A store's day for it (`company_visits`):
  visitors, page views and `{ shape: views }` for at most `COMPANY_PAGES_KEPT` (30) shapes, the rest under `(other)`, in one statement so
  concurrent page views add up. No visitor id, no address, and no link to a visit row, a cart, an order or a customer.
- **Never a person.** A sole trader (`isSoleTrader()`: the legal forms of eleven countries, and for a new Norwegian company with an
  organisation number Brønnøysund's `ENK`, asked before it is saved) is never kept, counted or shown.
- **The page.** Analytics → Companies over the period picked: one card per company, most recently seen first (`companySummaries()`), with its
  facts, its visits and days, a bar per day of the period (a picture of the figures beside it, `aria-hidden`) and its four most viewed pages
  (a marketless store's without the country, `pageLabel()`). States: off (one button to the switch), on without a connection, on with nothing
  counted yet, an empty period.
- **What it cannot know**, said on the page and the switch: visitors at home, on a phone or a VPN show their internet provider and are not
  named; visitors sending Global Privacy Control or Do Not Track, and robots, are never counted.
- **Retention.** `pruneCompanyVisits()` in the daily run: lookups after two days, company days after 25 months (as visits), companies no
  day or lookup points at after a week.

## Markets (D900, `docs/market-check.md` M1, `src/lib/market-check.ts`, `src/server/market-check.ts`, `/admin/{store}/analytics/markets`)

The store against itself, country by country, over the period picked: where it sells well, where it sells badly, and what each country
asked for and could not find, and, where the owner added rivals (M2), how their offers stand against the store's prices and what changed on
their sites (D905). Nothing new is kept for it but those offers and the rivals' pages: every figure is read when the page or the AI
manager's `market_check` asks.

A **country** is a country the store sells to (`store.markets`, one row per country whatever its language and currency views) or any
other country a visit or a search of the period was in (a country no longer offered). The front door (a visit with no country) is no
country and is left out.

| Figure | Definition |
|---|---|
| Visits, conversion (per country) | The Traffic page's country table (`marketTraffic()`, the same reads as `trafficReport().byMarket`): visitor-days of the covered days by the visit's country, and paid orders from shoppers' checkouts on those days by the order's country, over them. Not known while visit counting is off or no day of the period is covered. |
| Orders, revenue, average order (per country) | Sales by country (`geoReport()`): paid orders (`PAID`) placed in the country's market, revenue without VAT in the main currency, revenue ÷ orders. Known with visit counting off. |
| Searches, found nothing (per country) | The store search's searches of the period with the country's `market_code`, and those that found nothing (`MISS`, as on the Traffic page). Searches are kept 90 days: a period before that is cut and says so. |
| Terms that found nothing (per country) | The `MARKET_TERMS` (5) terms with the most misses in the country, the latest first on a tie. |
| Products with no price | Active products, demo products left out, of which no variant has a price kept in the country (`kept_prices`) and that are not switched off there as a whole (`market_availability` without a variant). Only for a country the store sells to, and only with a shop. |
| Products without a name in its language | Active products, demo products left out, with no title in the country's own language (no translation, or an empty one): shoppers there read them in the main language. Only when the country's own language is not the store's main one. |

**Findings** (`marketFindings()`, pure; each with a minimum volume, an estimate says so):

| Finding | When |
|---|---|
| A country buys less | Its conversion is under the rest's: at least `MIN_VISITS` (200) visits in it and in the rest, at least `MIN_ORDERS` (10) orders in the rest, and `twoProportionZ()` of the rest against it at −1.96 or lower. Its figure: the orders it would have had at the rest's rate, less those it had (an estimate). |
| A country buys more | The same the other way round, at +1.96 or higher. |
| Asks less, asks more | For a store without a shop (D905 M5e): the same test with enquiries for orders, the visits that sent a message through one of the site's forms (`visits.enquiry_at`, marked on the sender's visit for the day), the same minimums. |
| Searched for, not found | A term with at least `MIN_MISSES` (5) misses in the period, its countries' misses added up; at most `DEMAND_TERMS` (10). |
| Not in its language | A country whose own language is not the main one, with products without a name in it. |
| No price there | A country the store sells to with products that have no price there. |
| A rival is cheaper | An offer read from a rival's own product page (D900 M2) within 30 days, in the currency of the store's own price for the product it is held against in that country (the lowest of its variants' current prices there, VAT included), at least a tenth cheaper. Never converted between currencies. |
| A rival is dearer | The same offer the other way round: the store at least a tenth cheaper. |
| Sold out at a rival | An offer read within 30 days whose own page says it cannot be bought now (`out_of_stock` or `discontinued`), held against a product of the store's with a price in that country: a gap the rival leaves. No price is compared. |
| A rival's move | An offer read within 30 days whose last read changed it, within 30 days, in the rival's favour (D900 M3, `rivalMove()`): its price down by a twentieth or more against the read before in one currency, else its shipping down, else its returns window longer. |
| A rival's service price | A rival's published price for a service (D905 M5d), kept by a person with its page and found on that page by code (`priceOnPage()`) within 30 days and not gone since, against the store's own price for the same in that currency (as the owner gave it, or a product's lowest current price in the rival's country): at least a tenth cheaper. Never converted. |
| Cheaper than a rival's service | The same the other way round: the store at least a tenth cheaper. |
| Behind a rival in search | A word the store follows (D905 M5b), searched within 45 days: a rival in that country came up above the store on the first page of results, or on it where the store did not. The highest such rival. Places are counted by code from one page (10 results) of the platform's search. |
| First in search | The same word with the store at number 3 or higher and no rival it follows above it. |
| Slower than a rival | One of Google's three Core Web Vitals (D905 M5c) by the Chrome UX Report's 75th percentile over 28 days, read within 45 days: the store's own site rated poor (LCP over 4 s, INP over 500 ms, CLS over 0.25) where a rival's is rated good (LCP to 2.5 s, INP to 200 ms, CLS to 0.1). The rival with the best figure. |
| A rival's site | A rival's site (D905, `siteGrowth()`) whose sitemaps, read weekly and listed whole (not past `RIVAL_PATHS_MAX`, 1,000), added at least `SITE_ADDED_MIN` (5) pages in 30 days after its first listing, more than twice the pages and articles the store first published in those 30 days (a new store's starter pages count). Every store's: no shop needed. |

The order is code's: one of each kind (a country that buys less, searched for, a rival is cheaper, a rival's service price, behind a rival in search, slower than a rival, a rival's move, a rival's site, not in its language, no
price, sold out at a rival, a country that buys more, a rival is dearer, cheaper than a rival's service, first in search), then the next of each, each kind's largest first. The page shows the first three as *What to do in your markets*, each with *Make a plan*
(the AI manager opened with the finding's words and figures, `askAboutFinding()`, sent by the person) and a link to the page that fixes it.

The **SWOT** (`SWOT_OF`, `swotOf()`) draws every finding in one of four parts by its kind, never a text of its own: **strengths** (a country
that buys more, a rival is dearer or its service dearer, first in search), **weaknesses** (a country that buys less, a rival or its service cheaper, behind a rival in search, slower than a rival, not in its language, no price),
**opportunities** (searched for, sold out at a rival) and **threats** (a rival's move, M3, and a rival's site, D905; with none, the part says so). `market_check` names each finding's part.

Kaizena Flow's own store (`house`) sells plans, not goods: its orders, average order and prices are left out and the page says so; its
site sells in one country, so it has no conversion by country to compare (D900 M1b, parked). Its rivals are other store platforms, kept
beside its plans on Platform → Plans (M4).

## Speed (D336, wave 7 unit B, `docs/wave-7-storefront.md` B)

How fast a store's pages are for the people who open them, measured in their browsers (field data), never a score from nothing.

- **What is measured.** The four Core Web Vitals as Google defines them, by the `web-vitals` library: Largest Contentful Paint
  (LCP, milliseconds), Interaction to Next Paint (INP, milliseconds; only for a page load where the visitor pressed or typed),
  Cumulative Layout Shift (CLS, unitless, kept as thousandths) and Time to First Byte (TTFB, milliseconds). One sample per page
  load, sent once when the page is hidden (`SpeedBeacon`, `src/lib/speed.ts`), with the page's **kind** only (`speedPlace()`:
  front page, product, category or tag, list (products, search, blog), other page) and the **screen** (phone below 768 CSS
  pixels, else computer). Never the path, a handle, a query, an id or a token.
- **When.** Only while the store counts visits (the same switch, the same promises: no cookie, no storage, nothing sent with
  Global Privacy Control or Do Not Track), never on the pay routes (cart, checkout, order: the beacon is not on those pages,
  `OffPayRoutes`), never from a robot (`isBot()`), only from the store's own pages (`fromStoresOwnPage()`). No IP address, user
  agent or visitor id is kept: a sample is a row of `commerce.speed_samples` (store, store day, kind, screen, the four
  figures, and `ab`: on a page under an A/B test, the versions the page showed that the visitor's own A/B cookie confirms for a
  running test, for the speed guardrail, D712).
- **Limits.** `SPEED_SAMPLES_PER_STORE_DAY` (10,000) samples a store day, counted before the row is written (`chat_usage`
  bucket `speed`); values outside what a browser can report (`speedProblem()`) are dropped. The count bounds a script; it does
  not prevent one. Samples older than 90 days are deleted by the daily job.
- **The figure.** For each kind and screen, the **75th percentile** of each metric over the last 28 store days (Google's choice:
  three in four page loads were as fast or faster), worked out in code from the samples (`percentile75()`, nearest rank). With
  fewer than `MIN_SPEED_SAMPLES` (20) samples of a metric the report says how many there are and that it needs 20, never a
  figure. A metric's rating is Google's: good, needs improvement or poor (`rateMetric()`: LCP 2.5 s and 4 s, INP 200 ms and
  500 ms, CLS 0.1 and 0.25, TTFB 0.8 s and 1.8 s).
- **What to fix.** Each metric rated other than good comes with what usually causes it in a Kaizena Flow store and where to
  change it (`speedAdvice()`, written in code, never a model's): a heavy first picture, fonts, own code, a slow first answer.
- **What it cannot measure, said on the page.** Pages nobody opened (or fewer than 20), the pay routes, visitors who ask not to
  be counted, stores with visit counting off (the report says to switch it on and that nothing is collected before), and lab
  scores (a test run of a page by a robot), which are not run (wave 7 decision 1).

## Pages

`/admin/{store}/analytics` and below, one new store section **Analytics** (`src/lib/store-nav.ts`), pages in `ADMIN_PAGES`:

| Page | For |
|---|---|
| Overview | 8–12 KPIs with change vs previous period and vs last year, revenue and profit charts, funnel, top products, top channels, alerts, target progress |
| Finance | gross sales → net revenue → contribution → operating profit, costs, refunds, VAT |
| Customers | new vs returning, repeat rate, frequency, LTV, RFM segments, cohorts |
| Products | revenue, units, orders, margin, refund rate, revenue and profit share, velocity |
| Inventory | stock, value, days remaining, stockouts, dead stock, turnover, sell-through |
| Marketing | channels: sessions, orders, revenue, conversion, CAC, ROAS, profit ROAS, LTV:CAC; spend entry; discounts and coupons |
| Subscriptions | MRR and its movements, churn, failed renewals, subscribers |
| Traffic | funnel, devices, geography, search, sales by weekday and hour; refunds and returns (D153) at the bottom |
| Markets | the store's countries side by side and what to do in them (D900): conversion against the rest, searches that found nothing, prices and text per country |
| Settings | costs, fees, fixed costs, lifespan, targets, visit counting |

Common: a period (today, yesterday, 7 days, 30 days, this month, previous month, this year, custom) and a comparison
(previous period, same period last year, none) kept in the address (`?period=&from=&to=&compare=`); every chart has a table
behind it; amounts and percentages are formatted once, by the same functions. "Same period last year" starts on the same
date one year earlier (29 February becomes 28 February) and is as many days long as the period (`lastYearOf()`), so totals
are never held against a span a day longer or shorter. Figures are written one way
everywhere (`formatNumber()` in `analytics-core.ts` is the only place digits are rounded and grouped): a decimal point and
thousands split by a no-break space ("2 110", "2.7 %", "1 234.5"), whatever the store's market; only an amount of money
follows its market's locale (through `formatAmount()` in `analytics-format.ts`). A negative number or amount is written with
the proper minus sign **−** (U+2212) everywhere ("−3.2 %", "−1 234", "−300,00 kr"; `MINUS`, `withMinus()`), never a hyphen.
Months and days are labelled by one helper (`formatMonth()`, `formatDate()` in `analytics-core.ts`; the short names "Jan" …
"Sep" … "Dec", never the runtime's "Sept"), so a cohort's "Sep 2026" and a period's "3 Sep 2026" agree. Customer segments (RFM) are scored by rank percentiles with ties
sharing the middle of their places; At risk and Lost are only for customers who have gone quiet (R 1 or 2).

The comparison's dashed line is aligned **by day offset**, never by bucket index: when a chart is by week or month, each
current bucket (cut to the period at its edges) is held against the comparison's days at the same offsets from its own
start (`alignedSpans()`), so a 5-day first bucket meets 5 days, not a whole week that starts on another weekday. A bucket
the comparison has too few days for has no point (null), not a shorter one.

## Reports (D345, wave 8 unit A, `docs/wave-8-analytics-ai.md` section 3)

Analytics → Reports builds a table from a closed catalogue (`src/lib/report-catalogue.ts`), never from SQL an owner or a model writes:
`src/server/report-query.ts` is the one module that turns a report into a query. Every metric is one of the definitions above, read the
same way as the page it comes from, so a report's total equals that page's figure (`report-query.int.test.ts` holds it):

| Key | Metric | Grain | Definition |
|---|---|---|---|
| `net_sales` | Revenue | order | As **Revenue** above. Cut by a line dimension: each line's `total − tax`, with a row of its own, *Shipping and other order amounts*, for the rest of each order, so the column adds up to the period. |
| `gross_sales` | Gross sales | line | As **Gross sales** above. |
| `discounts` | Discounts | line | What came off the goods lines, without VAT (a free-shipping code's part is in Revenue's shipping, as on Finance). |
| `refunds` | Refunds | refund | Succeeded refunds dated by their own day, without VAT by their order's share, as on Finance; cut only by time, country, currency, payment method and new or returning. |
| `orders` | Orders | order | Paid orders; cut by a line dimension, the orders that bought it (rows do not add up). |
| `units` | Units sold | line | Goods only, as the Overview's units. |
| `aov` | Average order value | order | Revenue / orders, per row; never cut by a line dimension. |
| `customers` | Customers | order | Distinct customer keys (the document's key), once across currencies; never adds up across rows. |
| `gross_profit` | Gross profit | line | Line revenue less the cost of goods, before refunds; the cost scaled up from the covered sales from 30 % coverage (`estimatedCogs()`), none below, with the row's coverage beside it. |
| `vat` | VAT | order | `tax_minor` of paid orders; cut by a line dimension, each line's VAT with the rest (shipping's) in the rest row. |

Dimensions are time (day, week from Monday, month, quarter, in the store's days), the line's product, variant, category, tag and kind of
product (a category or tag filled by rules counts by its rules), and the order's country, currency (the one the shopper paid in), channel and
device (from the order's counted visit, else *Unknown*), discount code (each code of an order a row of its own), payment method (the
largest captured payment, by `methodGroup()`'s groups) and new or returning (the customer's first paid order). A product in two categories,
or an order with two codes, is in both rows, so such a column does not add up and the page says so. Money is summed per currency in SQL and
converted in code at today's rates; a currency with no rate is left out and counted. Visits, sessions and conversion are not in the
catalogue yet (unit C).

## Live and revenue after a search (D347, wave 8 unit C, `docs/wave-8-analytics-ai.md` section 4)

**Live** (`/admin/{store}/analytics/live`, `liveFigures()` in `src/server/analytics-live.ts`) is read on each request and again every
10 seconds while the tab is shown (`LiveRefresh`, polling, never a socket). Nothing is kept for it.

| Figure | Definition |
|---|---|
| Visitors now | Visitor-days (`commerce.visits`) of today or yesterday with `last_seen` in the last 5 minutes. Only while the store counts visits: otherwise not known, never 0. |
| Where visitors are now | The same, by `visits.market_code` (a visit keeps no place finer than the country, so there is no map). |
| Visits today | Visitor-days of the store's day. Only while counting is on. |
| Orders today, Revenue today | `periodTotals()` for the store's day: paid orders (`PAID`) and revenue without VAT in the main currency; an order in a currency with no rate is left out of both and counted. |
| Carts in use | Open, unexpired carts with at least one line whose `updated_at` (moved by every change, `openCart()`) is in the last 30 minutes. |
| Checkouts in progress | Orders from a shopper's checkout (`source = 'checkout'`) waiting for payment, placed in the last `CHECKOUT_MINUTES` (30), the time a checkout stays open. |

**Revenue after a search** (`searchReport()` in `src/server/analytics-search-data.ts`, the Traffic page's search section). While the store
counts visits, a search keeps the day's visit of the same hashed visitor (`search_queries.visit_id`): the search page keys the visitor as
`/api/visit` does (`visitKeyOf()`, the store day and the keyed hash, never with a robot or a privacy signal) and the search's own insert
finds the visit row. Nothing new is stored about the person, no cookie is set and nothing is kept in the browser.

| Figure | Definition |
|---|---|
| Searches tied to a visit | Searches of the period with a visit; their share of all searches. Only these can be followed to an order. |
| Searches followed by an order | Tied searches after which a paid order (`PAID`) was placed from a cart of the same visit (`carts.visit_id`), at or after the search; their share of tied searches. |
| Orders after a search | Those orders, each once however many searches came before it. |
| Revenue after a search | Their revenue (D152: without VAT, gift cards sold left out), summed per currency and converted (`inMain()`); a currency with no rate is left out and counted. |
| Orders after (per term) | The orders that followed the term's searches, each once. |
| Day by day | Tied and followed searches per store day. |
| Found, but rarely opened | Terms with at least `LOW_CLICK_MIN` (5) searches that found something and a click-through under `LOW_CLICK_RATE` (10 %), linked to a synonym and to search rules. |

A period with no tied search says so (*not counted for this period*) and why, never a zero. An erasure deletes the searches of the
visits the person's carts were made in.

## TV board (D1014, `boardFigures()` in `src/server/tv-board.ts`, `/tv`)

A store's day on a TV, read every 5 seconds (one read per store, however many TVs). Amounts are in the main currency as Revenue counts
them (`periodTotals()`: without VAT and vouchers, gift-card-only orders left out); an order in a currency with no rate is left out and
counted, as on Live.

| Figure | Definition |
|---|---|
| Sales today | Paid orders (`PAID`) of the store's day, by `SOLD_AT`. Against the same weekday a week before, up to the same time. |
| The day's goal | What is left of the month's `net_sales` target (D152) spread evenly over the days left, today's included; 0 once reached; none without a target. Approximate: the target is net of refunds, the board counts sales. |
| Week, month, year | So far against the same days a year before: the week 364 days back (the weekdays match), the month and year by the calendar. |
| The buying steps | Visitors whose `last_seen` is in the last 5 minutes, by `visits.last_kind`: looking around (other pages, and an order's page), on a product, in the cart, at checkout. Only while visits are counted. No category step: visits keep no category kind. |
| Bought | Paid orders in the last 30 minutes. |
| To pack | The Orders list's To send (`TO_SEND_SQL`), copies and archived orders left out. |
| With the carrier, out for delivery, need a look | Orders placed in the last 90 days not yet delivered: a parcel sent in the last 14 days with no newer phase; out for delivery or ready to collect; a carrier problem, a failed attempt or a hold. |
| Delivered today | `delivered_at` in the store's day. |
| The feed | Orders, parcels sent, deliveries and new subscribers of the day, newest first, at most 12: the amount, the country and the count of items. Never a name, email, address or city. |
| The email list | Subscribed now and joined today (consent events); its size at each of the last 12 months' ends, drawn back from now by each month's joins less leaves. |
| The campaign race | Each paid order of the day once: the message before it (D761), else its visit's `utm_campaign` (lowercased), else the first sales campaign that reduced it. Top 6 by sales, with their orders. |
| Countdown | The active sales campaign that ends first within 7 days. |
| Celebrations | When the day's sales pass 100, 200, 500, 1,000 ... in the main currency, and when they reach the day's goal; never on the board's first reading. |

### Kaizena Flow's own board (D1017, `platformBoardFigures()` in `src/server/tv-platform.ts`, `/tv?platform=1`)

The platform's day, by Oslo's day, read every 5 seconds (one read for every TV and team member). Amounts are `platform_sales` of the live
mode before VAT (plans, themes, domains), in the currency Kaizena Flow was paid most in (`mainCurrency()`); a payment in another is left out
and counted. The stores are owners' stores as the platform home counts them: no template, starter, sandbox, workspace or the house.

| Figure | Definition |
|---|---|
| Sales today | Live paid invoices of Oslo's day, by `paid_at`, net. Against the same weekday a week before, up to the same time. |
| The day's goal | What is left of the month's `sales` target (`platform_targets`, D513) in that currency, spread over the days left, today's included; none without one. |
| Week, month, year | As a store's board: the week 364 days back, the month and year by the calendar. |
| Today, from a visit to a plan | Each step on its own, not a funnel of the same people: visits to Kaizena Flow's site today (the house store's, only while it counts them); requests for a store today (`access_requests`); owners' stores made today; owners' stores set up today (`setup_completed_at`); owners' stores whose live plan started today (`plan_moves` `started`). On the site now: the house store's visitors in the last 5 minutes. |
| Plans | Plan analytics' live figures (`planAnalytics()`): the recurring revenue in the board's currency, on trial, paying, payment late, ending. Moved this month: the sum of live `plan_moves` changes to it since the 1st. Trials ending: live trials ending within 3 days. |
| The feed | Today's requests, stores set up, live payments (plan, theme, domain), plan starts and changes, and the house list's joins, newest first, at most 12: a country, an amount, a plan's name. Never a person or a store. |
| The email list | The house store's list, as a store's board draws its own. |
| Sign-ups by channel | Today's requests by their first touch (`first_channel`, D522, and `first_campaign`); without one, Unknown. Top 6. |
| Celebrations | A store's board's, and a party each time a store starts paying. |

Kaizena Flow's own store (`stores.house`) shows this board under Analytics › TV board too (D1023): the same TVs and links as Plans › TV board.

On a phone (D1028), every board is added to the home screen from its link and reopens as that board, full screen; held upright, its panels stand one under another and scroll. The figures are the same.

### A website's board (D1023, `siteBoardFigures()` in `src/server/tv-site.ts`)

The board of a store whose shop is off, by the store's day, read every 5 seconds: counts only, never money.

| Figure | Definition |
|---|---|
| Visitors today | Today's `visits` (only while visits are counted, else a dash), per hour by `first_seen`. Against the same weekday a week before, up to the same time. |
| Week, month, year | Visitors per day as the sales are on a store's board: the week 364 days back, the month and year by the calendar. |
| Today, from a visit to a lead | Each step on its own today: visitors; visitors with more than one page view; joined the list (consent events); got in touch (`form_submissions` of kind message or quote, so it counts without visit counting); and the last step by what the store does: deals won today (Deals on), else courses started today (Courses on), else customers made today. On the site now: visitors in the last 5 minutes. |
| Deals | Open now, won today, won and lost this month (`closed_at`). Counts only. |
| Courses | Learners who started today and this month; certificates given today and this month, withdrawn ones not. |
| Where visitors landed | Without Deals or Courses: today's visitors by `landing_path`, top 6. |
| The feed | Today's enquiries (kind and page), list joins, deals won, courses started and completed (the course's title), newest first, at most 12. Never a person, a deal's title or its value. |
| Visitors by channel | Today's visitors by channel and campaign, with how many of them got in touch (`enquiry_at`). Top 6. |
| Celebrations | When today's visitors pass 100, 200, 500, 1,000 ...; a deal won; never on the board's first reading. |

## Staff-made orders and the AI manager's order tools (D173, wave 3)

The definitions of **Staff-made order**, **Custom item**, **Custom price** and **Drafts waiting for payment** are in the table above. Where they are implemented, once each:

- `FROM_CHECKOUT` and `STAFF_MADE` (`src/server/analytics-sql.ts`) are the one pair of fragments that tell a shopper's order from
  a staff-made one. `Totals.checkoutOrders` (`analytics-totals.ts`, read by `derive()` for the conversion rate),
  `SeriesPoint.checkoutOrders` and `DailyPoint.checkoutOrders` (the alerts' conversion window) carry it; every other figure still
  reads all paid orders. The Traffic page's device, market and landing tables take `FROM_CHECKOUT` orders and name the staff-made
  ones apart (`TrafficReport.staffOrders`, one note); the channel table has the row `STAFF_CHANNEL` (`analytics-traffic.ts`: no
  sessions, no conversion, no spend, left out of the blended conversion, the CAC rule and the diagnosis's channel split).
- A custom item's cost is not known: the four places that decide a line's cost is known (`analytics-totals.ts`, `analytics-traffic-data.ts`, `analytics-products-data.ts`, `analytics-customers-data.ts`) read `(variant is not null or custom) and unit cost is null` as unknown. The Products page's row **Custom items** (`CUSTOM_ID`, `isNoProduct()`) is in the table's revenue, in no ranking and the pareto, with no views.
- The Marketing page's discount breakdown has **Staff discounts** (`DiscountKind` `staff`, from `order_lines.staff_discount_minor`), a row only for a store that gave one; the code kind is what is left after it, as after every named kind.
- Order files (`order-csv.ts`, `order-export.ts`) gain `tags`, `archived`, `source` (`checkout`, `draft` or `copied`) and `gift_order` in both profiles and `gift_to`, `gift_from`, `gift_message` in the Full profile only (a third party's name and words: personal), none of it for an erased person's order (`[removed]`), formula characters escaped by `writeCsv()`. They follow the amounts, so the line columns and the payment reference still end the lines layout.
- The AI manager's order tools (`src/lib/order-ops-tools.ts`, `src/server/order-ops-tools.ts`) read and write only through the
  Orders page's own functions: `list_orders` is `resolveOrderList()` and `listOrdersPage()` (search, filters, keyset paging),
  `tag_orders` and `archive_orders` are `runBulk()` (up to 25 orders, per order, each refusal in the page's words),
  `list_draft_orders` is `listDrafts()`, `create_draft_order` is `createDraft()` and `saveDraft()` (a draft only, priced by
  `previewDraft()`, amounts through `formatMoney`), `send_draft_order` is `sendDraft()` behind the `send` gate (checked again by
  `preflightSendDraft()`, described from the draft by `draftApprovalSummary()`). No tool records a payment, takes money outside
  Kaizen or deletes a draft, and `refund_order` refuses an order paid outside Kaizen. The tools never give the model a gift
  message, and show tags and names only of orders whose person was not erased.

## Several codes on one order (D299 E2, wave 5)

- *Discount codes used in the period* (the Marketing page's coupon table, `readCoupons()` in `analytics-discounts-data.ts`) has a row per code. An
  order that used several codes (`order_discount_codes`) counts as one order **of each code it used**, with its whole revenue and gross sales,
  and the codes' part of each line's discount is split among them by what each took off (`amount_minor`; equal shares when every code took
  nothing). An order placed before keeps its one code from the order's own columns, as before. The page's totals (orders, revenue, discounts)
  count every order once, whatever number of codes it used; only the per-code table counts an order under each of its codes.
- A generated code (D299 E1) is counted under its code's own text, never the generated text.

## Campaigns in depth (D299 E3, wave 5)

- An amount off and a tiered campaign are a line's campaign discount like every campaign (`order_lines.campaign_discount_minor`), so the
  discounts table's *Campaigns* counts them as it always did.
- A campaign's free shipping is the order's, not a line's (`orders.campaign_shipping`, inside `orders.campaign_discount_minor`): like a free-shipping
  code's, it is in neither a code's nor a campaign's line figure of the discounts table; revenue is without it, as the order's total is.

## Order changes and parcels (D174, wave 3)

The definitions of **Edited order**, **Refunds** (without the refunds that settle a change) and **Owed** (per line) are in the table above;
`docs/wave-3-fulfilment.md` 4.7 and 5.5 are the contract. Where they are implemented, once each:

- `NOT_EDIT_REFUND` (`src/server/analytics-sql.ts`, `r.order_edit_id is null` on a `commerce.refunds r`) is in **every** refund reader of the analytics and
  the AI manager: Finance (`periodTotals()`), the refunds drill-down (`refundsReport()`), the Products page's refunds, the customers' net revenue,
  the refund alert, `sales_summary` and the reconciliation's refunds line. `analytics-edits.int.test.ts` holds that an order lowered by a change and
  refunded the difference counts once, at its new amount, in kroner and in a euro order, and that another store's change is never read.
- `OWED_LINE` / `OWED_UNITS` (`analytics-sql.ts`): the line is owed only while its order is `paid` and the units counted are
  `least(backorder_quantity, commerce.line_to_send(line))`. The Inventory analysis, the control center and the AI manager's insights read them.
- **The control center and the store's Home** (`controlCenter()`, `attentionFor()`) add, only for a member who may read orders (`sales` not in `hides`;
  left out, never shown as 0): **Orders partly sent**: paid orders with at least one parcel and units still to send (`commerce.order_fulfilment()` =
  `partly_sent`), with how long ago the oldest one's first parcel left; and **Order changes waiting for the customer's payment**: `order_edits` in
  `awaiting_payment`, with how many end within `EDIT_EXPIRING_DAYS` (2) (the held units are released and the order stays as it was when one ends).
  Counts only, never a customer.
- **The tax reports' reconciliation** (D161) gains three causes, each counted and itemised, never netted silently: *Additional invoices of order changes
  dated in this period for orders placed in another* (`edit_in`, added), *Order changes of this period's orders whose additional invoice is dated in another
  period* (`edit_out`, taken away) and *VAT an order change took off* (`edit_credited`, added: Finance reads the order after the change, the report's
  *VAT charged* does not subtract the change's credit note, which is in *VAT credited*). A change whose documents wait is in `waiting`. Finance's side of an
  edited order is split into its original invoice's part and each change's documents, so every part bridges on its own and a difference that is not
  named still says **Does not reconcile**.
- **The order file** (D165, `docs/wave-2-data.md` 4.2): the accounting profile gains `fulfilment` (`none`, `unsent`, `partly_sent`, `sent`, `withdrawn`, `closed`:
  `commerce.order_fulfilment()`) and `edited` (`true`/`false`); the lines layout lists the lines as they are now.
- **The AI manager** (read only): `get_order` gives the fulfilment state, each parcel's lines, the units still to send and the order's changes (label,
  date, difference, state; never staff's note); `list_orders` takes `ship=partly_sent` and `ship=edit_pending`; `pick_list` (ungated, `orders:read`) is
  `pickListData()`: the orders named, or everything to send (`ordersToSend()`, at most 100), by product or by order, with no prices, names or addresses.
  No tool changes an order, marks a part of one sent or records a payment for a change.

### Orders handed over by the store (D237, `docs/wave-3-shipping-methods.md` 5.5)

No new sales figure: shipping income is unchanged (a pickup or local delivery price is the order's `shipping_minor`, as any shipping), and a figure by
delivery method is wave 8. Counts only, never a customer, for a member who may read orders (left out, never shown as 0), copied orders never:

- **Waiting to be sent** (the control center, `toSend`; the store checkup's *to send* and *late*) counts parcels only: paid orders with a physical line and
  `delivery_method = 'ship'`, the Orders page's *To send*.
- **Waiting to be collected**: paid orders with `delivery_method = 'pickup'`, not archived (the Orders page's *To hand over*), with when the oldest was
  placed. **Local deliveries not delivered**: `delivery_method = 'local'`, `paid` or `fulfilled` (taking it out fulfils it), `delivered_at` null, not
  archived (*Local deliveries*). Both in `controlCenter()` (`handOver`), the store checkup and the AI manager's `pickup_orders` (by place or area, with
  the order numbers, how many are marked ready and how many are out; at most 500 read, more said). `shipping_overview` repeats the Shipping pages and
  works out nothing: amounts are each country's own, written by `formatMoney()`.

## Alerts, targets, forecast, diagnosis

- **Alerts** (`alertsFor()`, computed on read, never stored): conversion drop, a day's revenue far under its weekday's
  normal, a product's refunds over twice its normal, CAC up, stock out within a week, high checkout abandonment, rising
  discount dependency, target at risk, missing costs (under 30 % of sales with a cost: a warning that profit is not shown;
  from there to 80 %: information that profit is estimated), and the good news (yesterday the best day in 90 days; returning
  customers' revenue at a 12-month high), and since E4.2 a page where visitors get stuck, a kind of page that turned slow and a
  domain that needs a look (below). Each has severity, words, a link (a path after the store's admin base), and its
  evidence; each has a minimum volume (`ALERT_RULES`). The stock-out alert names a variant that keeps selling with nothing on hand as *on backorder* with the units owed, and is a warning, not urgent (the store chose to sell past its stock; D172): it is urgent only when something that stops at zero is gone. `alertSnapshotFor()` (`src/server/analytics-insights.ts`) reads the
  inputs from the existing reports, all at once; a report that fails leaves its rule out and never reaches the page
  (`alertsForStore()` does not throw). A product's refund rate is in units, and Kaizen keeps a refund as an amount: a refund
  counts as the share of the order it paid back of each goods line's quantity. The Overview shows them under "Needs you
  today", the store's home page the top three (read after the page is shown) with a link to the Overview.
  Rising discount dependency (`detectCreeping()`) needs three consecutive monthly rises of at least 8 points, **and** at least
  30 paid orders in the first and in the last month of the run, **and** a pooled two-proportion z-test of the first month's
  share against the last's at z >= 2.58 (p < 0.01): small months move by chance (7, 16, 18, 32 % on 15, 28, 33, 41 orders
  does not fire; 22, 31, 46, 58 % on 120 orders or more does).
  Two rules guard against chance, proved by simulation tests over 200 ordinary days each (fewer than 3 % may fire):
  a day's revenue against its weekday's usual speaks only from 20:00 (sales are not linear over the clock, and the
  snapshot has no hourly profile) and only when a usual day brings 15 orders by then; a target at risk needs seven whole
  days of the month, 30 orders in it, and a shortfall over 2.5 standard deviations of what the days so far could add up
  to by chance (from the last 56 days' spread of a day's revenue).
  Since E4.2 (D729) three rules read what the store measures besides sales, each through `alertSnapshotFor()` and so in every
  place that reads the alerts (the Overview, Home, the alert emails, the briefing, `analytics_alerts` and the autopilot's `alert`
  events):
  - *Visitors get stuck more often* (`page-frustration`, heatmaps D656): a page's share of page views with a dead or rage click over
    the last 7 complete days, against its own 28 days before, up by 10 points or more **and** to 1.5 times it or more (a page with
    none before on the points alone); 100 views in the week and 200 before (at both, 10 points is about three standard errors);
    urgent from 25 points (a part that stopped working). Every visitor's totals (`tag ''`), pages with 100 views in the week only
    (`pageFrustrationRows()`); the link opens the page's heatmap.
  - *A kind of page turned slow* (`page-slow`, speed D336): per kind of page, screen and Core Web Vital (largest paint, response to
    a press, layout moving; never the server's first answer), the 75th percentile of the last 7 days, today included, is poor on
    Google's line (`rateMetric()`) and that of the 21 days before was not; 50 measurements in the week and 100 before; urgent at
    twice the poor line. Worked out by the database (`percentile_disc`, the speed report's nearest rank, `speedWindowRows()`), no
    sample fetched; per kind of page, since a sample keeps the address's kind, never the address. Figures are written in the store's
    way of writing numbers, as its amounts are.
  - *A domain needs a look* (`domain-problem`, domains D315): the store's domains through `domainHealth()` over what is kept
    (`domainAlertRows()`): an active domain the daily watch found no longer reaching the store or with a failing certificate
    (`points_away`, `certificate_failing`, urgent), a registration with Kaizena Flow lapsed within 30 days (urgent), expiring
    within 30 days without renewal or with its registrant's email unconfirmed, a domain registered elsewhere whose registry says it
    expires within 30 days (an expiry urgent within 14 days, as on the Domains page), and a domain added two days ago or more that
    still does not point at the store (a warning). Email
    records and advice stay on the Domains page. One line per domain, the store's address first. The watch (`watchDomains()`,
    `src/server/domain-watch.ts`, the dispatcher's `domainWatch`, every active domain once a day) asks
    `https://{domain}/api/health` at its public address: the store's own health answer is fine, a TLS error is a failing
    certificate, another site's answer or nothing listening is a domain that points away, a time-out, a redirect or a server error
    is not known; it keeps the answer, and RDAP's expiry for a domain registered elsewhere, in the connection's checks
    (`checks.watch`), read for three days (`WATCH_FRESH_DAYS`). The Domains page's health reads the same answer.
  Kaizena Flow's own store raises the three on the platform's home and in its briefing too (E5.2, D757): `signalSnapshotFor()` reads
  them for it, `signalAlertsFor()` runs the same three rules alone, and kaizenaflow.com itself is among its domains, from the watch's
  answer kept for it in `platform_settings.domain_watch`.
- **Targets** (`analytics_targets`): a month's net revenue; progress, the share expected by today (the month's
  weekday-weighted run), and ahead or behind. Since D348 a target is also of **orders**, the **conversion rate** or the
  **average order value**, over a **week** (Monday to Sunday), a **month**, a **quarter** or **chosen days** (up to two years),
  one per metric, period and first day, each worked out by `periodProgress()` (`runningTargets()` for every target whose period
  covers today):
  - *Net sales* and *orders* are sums: the period's `revenueMinor − refundsMinor` (or `orders`) of `periodTotals()` so far,
    against the target times the share of the period passed, weighted by the weekday pattern of the daily history when it has
    four weeks of every weekday (`weekdayWeights()`), else every day alike; ahead or behind past 3 % of the expected figure,
    no verdict in the first three days, and where the period ends if the pace holds (an estimate).
  - *Average order value* is net sales over paid orders so far, against the target itself; no verdict under 10 paid orders.
  - *Conversion* is checkout orders over visits so far, in basis points, against the target itself; **not known** while visits
    were not counted on every day of the period, and no verdict under 300 visits.
  - A currency without a rate is left out of the period's figures and counted beside the target.
- **Forecast** (`forecastMonth()`): level from the last eight weeks × weekday profile × last year's seasonality when a year
  exists; a range from the spread of the days; labelled an estimate. Under 14 days of sales it says too little history and
  gives no figure. The level is the plain eight-week mean, so a steady rise or fall is not extended (the card says so).
  Since D348 the month's **paid orders** are forecast the same way, from orders per day, with their own range.
- **Alerts by email** (D348): the staff alert event *Analytics alerts* (members whose role reads analytics, chosen on Staff
  alerts, none by default), checked once per store day from 20:00 store time (`sendAnalyticsAlertEmails()`): the same
  `alertsFor()` over one snapshot, so the same minimum volumes, at or above the store's floor (urgent; urgent and warnings, the
  default; or everything but good news, which is never emailed), each alert emailed once a day (`analytics_alert_sends`).
- **Diagnosis** (`explainChange()`): revenue = sessions × conversion × AOV (orders × AOV without visits), each factor's
  share of the change in code, the segment that moved most (device, channel, market, product), when it started, and
  a recommended place to look. The words are templates; a model is never involved. Revenue here is before refunds,
  without VAT (the AOV of the definitions, and what the tables by device, channel, market and product show; refunds are
  on the Finance page). Sessions, and the device and channel tables, are used only when visits were counted from before
  both periods began; otherwise it is orders × AOV and says so. A period with fewer than 10 orders is explained with a
  warning that it may be chance.
- The AI manager gets read-only, ungated tools over the same functions (`analytics_overview`, `explain_change`,
  `analytics_alerts`; `src/server/analytics-tools.ts`), served to Kaizen Life's assistant like every owner tool.

## Returns (D153)

The Returns section of the Traffic page (under Refunds), `returnsReport()` in `src/server/analytics-returns-data.ts`, pure parts in
`src/lib/analytics-returns.ts`. It reads `commerce.returns` and `return_lines` (`docs/returns.md`); copied and hosts' orders never count,
amounts are in the main currency without VAT, days are the store's, and an order (or a return of an order) in a currency with no rate is left
out of every figure and counted (`unconverted`), like every other page.

| Term | Definition |
|---|---|
| **Return** | A row of `returns` (a withdrawal return, `kind = 'withdrawal'`, or a voluntary return, `kind = 'return'`), dated by `created_at` (a withdrawal return is made when the withdrawal is confirmed). A **counting return** is one that is not `declined` or `cancelled`: it asks for goods back. **Returns made** = counting returns created in the period, split into withdrawals and voluntary returns; declined voluntary requests and cancelled returns are shown beside, never in the rates. |
| **Cohort** | Paid orders placed in the period that have at least one **goods line** (`variant_id` set and `delivery = 'physical'`): orders that could be returned. **Units sold** = Σ quantity of those goods lines. Services, bookings and digital content are not units that can come back, so they are in neither the numerator nor the denominator. |
| **Return rate (orders)** | Cohort orders with at least one counting return, **made at any time**, / cohort orders. Like the share of orders with a refund it keeps growing while the cohort's returns arrive; the page says so when the period's last days are still inside the store's return window (`return_settings.window_days`). |
| **Return rate (units)** | Units on accepted lines (`return_lines.decision = 'accept'`) of counting returns of cohort orders / units sold in the cohort. A line the law excludes is declined, so it is never in the numerator. |
| **Returned value** | The cohort's accepted return lines at what they were sold for, without VAT: `(total − tax) × returned quantity / line quantity`, before any deduction for diminished value. |
| **Refunded for returns** | Σ `returns.refund_minor` dated by `refunded_at` in the period, each scaled to without VAT by its order's `(total − tax) / total`, as Refunds scales a refund. A return refunded outside Kaizen's Stripe (`refund_outside`) is included, because the return records it, and counted apart. |
| **Reasons** | `returns.reason`, a fixed list. A withdrawal asks for no reason and is never refused for one, so most withdrawals have none: **No reason given** is its own row and is never spread over the others. Shares are of the returns that have a reason, and are shown only when at least `MIN_REASON_SAMPLE` (10) returns made in the period have one; counts are always shown. |
| **Time to refund** | For returns refunded in the period: **request to refund** (a withdrawal's confirmation, or a voluntary request's date, to `refunded_at`) and **received to refund** (`received_at` to `refunded_at`; only returns received before the refund: a store that refunds on the request has none). Shown as the **median** in days with the slowest, only from `MIN_TIMING_SAMPLE` (5) returns; fewer shows what is missing. **Refunded after the deadline** counts withdrawals refunded in the period after their `refund_deadline` (14 days after the confirmation). |
| **Overdue** | Right now (not in the period): withdrawal returns past their refund deadline with no refund recorded and still open. It is the queue's own condition (`OVERDUE_SQL`), so the figure is the queue's count. |
| **By product** | The cohort per product: units returned (accepted lines of counting returns) and their value, against units sold of the same product in the same cohort. The most returned first. A product's rate is shown only from `MIN_PRODUCT_UNITS` (20) units sold, otherwise the units are shown and the rate says why it is not. |
| **Exchanged return** (D239) | A counting return made in the period whose outcome is `exchanged` (`returns.outcome`): its credit paid, wholly or in part, for an exchange order. **Exchanged** = their count, split by kind; **Exchange share** = exchanged / counting returns made in the period, shown only from `MIN_RATE_ORDERS` (30) returns made (fewer: the count and why there is no share). An exchange still being proposed, confirmed or processed is not exchanged yet and is not counted. **Kept as replacements** = Σ the period's transfers (`refunds.kind = 'transfer'`, succeeded, dated by `created_at`), without VAT by the original order's `(total − tax) / total` as Refunds scales a refund: the part of *Refunded for returns* that went to replacement goods rather than back to the shopper. A store that has never exchanged shows what is missing ("no return has been exchanged in Kaizen yet"), never 0 %. |

Honesty: the rates need at least `MIN_RATE_ORDERS` (30) cohort orders and `MIN_RATE_UNITS` (30) units sold; below that the card says how many
there were and shows no percentage. A store with **no return recorded at all** shows what is missing ("no return has been recorded in Kaizen yet"),
never 0 %. Returns a shopper made without using Kaizen (a parcel sent back with no withdrawal) are not seen, and the page says so, always. Reasons
are the shopper's own choice (and never asked first for a withdrawal): they describe, they never refuse. The section is for the owner; the AI manager's
`list_returns` and `explain_return` repeat the queue, not these figures.

## Exchanges (D239, wave 3)

The definitions of **Exchange order**, **Transfer** and **Exchanged return** are in the tables above; `docs/wave-3-exchanges.md` 5.5 is the contract. Where they are implemented, once each:

- `EXCHANGE_ORDER` (`src/server/analytics-sql.ts`, `o.source = 'exchange'`) beside `FROM_CHECKOUT` and `STAFF_MADE`:
  `FROM_CHECKOUT` already leaves the exchange order out of every conversion, funnel and visit table; the Traffic page names them
  apart (`exchangeOrders`); the channel table's row is `EXCHANGE_CHANNEL` (`src/lib/analytics-traffic.ts`, label *Exchanges*,
  `isNotAChannel()`), also for a customer whose first order was one (it cannot normally be, since the original came first), and
  the blended conversion leaves it out as it does the staff-made row.
- `PAID` is unchanged: the exchange payment is a captured payment. `NOT_EDIT_REFUND` is unchanged: a transfer is a refund.
- The Returns section (`returnsReport()`): `exchanged` per kind (`ReturnKindRow.exchanged`), `exchanges` (`{ returns, share: Figure, keptMinor, tracked }`, the share through `exchangeShare()` in `src/lib/analytics-returns.ts`), the card *Exchanged*, and the column *Exchanged* of the kinds table and its file.
- The AI manager repeats the queue, not these figures: `list_returns` and `explain_return` say an exchange's state and amounts, `get_order` says when an order is an exchange (`src/server/return-tools.ts`, `src/server/owner-tools.ts`).

## Tax reports (D161)

`/admin/{store}/analytics/tax` (`docs/wave-1c-reports.md`): VAT per country and rate, the quarterly OSS and monthly IOSS return data in euro, and a
reconciliation. **These are the owner's own figures for the owner's accountant. They are never a tax return and Kaizen files nothing**; every rule
(where a sale is reported, which date, the euro conversion, corrections) is `needs review: accountant` and lives in one pure function. The reports
read **documents only** (the store's invoices and credit notes, D159) through the one database function `commerce.tax_document_groups()`; an order with
no document is counted and shown on the reconciliation by its cause, never added, and VAT is never recomputed from orders for a report.

| Figure | Definition |
|---|---|
| **Document** | An invoice or a credit note. Copied (`C-...`) and hosts' orders have none, so they are in no report and no reconciliation line. |
| **Tax date** | An invoice's `supply_date` (the payment day in the store's time zone), a credit note's `issued_on`. A period is half open, `[from, to)`, in store days. Finance dates an order by `placed_at` (an order on terms by when its balance was paid, D387), so the two differ by a named line, not an error. |
| **Delivery country** | `orders.market_code` of the document's order (D109), never the snapshot's address (it is anonymised later). |
| **VAT charged / Net / Gross** | Σ of the invoices' VAT buckets (`snapshot.buckets`, shipping inside the bucket of its own rate) in the document's currency. In the main currency each bucket is converted on its own with the document's **stored** rate (`snapshot.vatMain.fxRate`, the store's rate the day it was issued, `commerce.convert_with`), so an invoice's converted VAT is its stored `vatMain.vatMinor` exactly. A document with no stored rate is **not converted**: counted, left out of the main-currency figures, kept in its own currency. Nothing is converted at today's rate. |
| **VAT credited / after credits** | Σ of the credit notes' buckets (positive amounts in the table, negative in files), converted likewise with the credit note's own stored rate (its invoice's); a credit note's converted VAT can differ from its stored `vatMain.vatMinor` by at most one minor unit per bucket. VAT after credits is charged less credited. |
| **Orders** | Per row the distinct orders with an invoice in the period that have a bucket in the row; the total is the number of distinct orders (not the sum of rows), and likewise a document with two rates is one document. |
| **Where it is reported** | Only `classify()` (`src/lib/tax-classes.ts`): IOSS (the invoice's `vat_kind`), the Union scheme part 2a, 2b or 2d, the non-Union scheme, the national return (a market outside the EU, or a domestic sale), or a named reason it is in no return. A row of the VAT table is one `(country, rate, basis, currency, where it is reported)`, so a row never straddles two returns. The dispatch country is frozen on the order (`orders.vat_treatment.dispatchCountry`); an order without it uses the store's live setting and is counted as assumed. A credit note is classed like its invoice's order. |
| **Return euro amounts** | Taxable amount and VAT in euro per `(period, part, Member State, rate, document currency)`: each summed in the document currency and converted **once** at the ECB reference rate of the period's last day (or of the next publication day), `round_half_up(amount / rate)` in BigInt, kept in `commerce.ecb_reference_rates` (append-only) or the owner's override with its reason. A missing rate makes the return **incomplete**: left out of the totals, counted, and its file refused. A document in euro is not converted. |
| **Books and filing** | *Books*: a credit note counts, negative, in the period it is issued (as Finance counts a refund), no Part 3. *Filing*: a credit note of the same period as its invoice reduces Part 2; a later one is a Part 3 correction of the period of its sale, converted at that period's rate. Part 4 is the balance per Member State (Part 2 plus Part 3, negative = the Member State reimburses it); Part 5 is the sum of the positive balances only. |
| **Reconciliation** | Per document currency, exactly: `report = Finance + timing_in + not_captured + edit_in + edit_credited - timing_out - edit_out - invoicing_off - test_mode - waiting - other` (the three `edit_*` causes since D174, *Order changes and parcels* below), where Finance is `periodTotals().vatMinor`'s source (Σ `tax_minor` of `PAID` orders placed in the period). A bridge that does not balance says **Does not reconcile**. In the main currency each line is converted at today's rates as Finance does, with a named *Rounding* line and a named *Exchange-rate difference* (stored against today's). |
| **Registration** | A warning, never a block, when the sales found do not fit the profile (Union sales with no OSS registration, goods with a non-Union registration, IOSS sales with no number). |

Exports are four fixed CSV layouts (`src/lib/tax-csv.ts`), formula-safe, with no totals row, each written to `commerce.tax_report_exports` with its aggregate
totals so that a later change to a period shows as drift ("changed since you exported this"). Not built, and said on the page: filing, the EC sales list,
national return mapping, the 10,000 EUR threshold watch, booked services in OSS.

The AI manager repeats these figures and makes none (`vat_report` and `oss_return_data`, `src/server/tax-report-tools.ts`): read only, `analytics:read`, each
answer from the functions the page calls with the amounts written by `formatMoney`; a rate that is missing is said as not known, never as zero; every answer
says it is not a tax return. The owner's overview and the store's Home add a not-urgent item when an OSS or IOSS return period has ended, its due date is
within 14 days or passed in the last 45, and no Return data was exported in filing mode (`returnsDue()`, `src/lib/tax-returns-due.ts`; owners only, a registration
with an intermediary or a period with nothing to report is left out): it says the data has not been exported and when it is due, never that a return is late.

## CSV of every table (D165)

Every table and chart data table of the analytics pages has a **Download CSV** button (`ExportButton`, `src/components/admin/analytics/export-scope.tsx`: a
POST form to `/admin/{store}/analytics/export`, never a link, drawn only for a member with `analytics:write`). The file is the table **as the page shows it**
for the period, the comparison and the sort in the address, made by `exportAnalyticsTable()` (`src/server/analytics-export.ts`) from the page's own loaders
(`overviewHead()`, `productsReport()`, `trafficReport()` and the rest, with the arguments the page passes): there is no second query, so a figure cannot differ
from the page's. No figure is defined here that is not defined above; the file adds none.

- **Registry.** `ANALYTICS_TABLES` (`src/lib/analytics-export.ts`) names every exportable table: its id, the page and view that draw it, its columns (a fixed
  English snake_case header, a kind: text, whole number, amount, percentage, decimal, date) and whether it has amounts. `NOT_EXPORTED` lists the tables that are
  deliberately not here, each with its reason: the VAT, OSS and IOSS tables keep the four files of D161. `analytics-export-views.scan.test.ts` scans every view and fails
  for a table or chart with neither an `exportId` in the registry nor `exportable={false}` with a reason in `NOT_EXPORTED`.
- **The columns.** The table's own columns, then `{column}_previous` for each figure the page compares (the comparison's row lined up with the current one, empty where it
  has none), then `currency` (the store's main currency, where the table has amounts), `period_from` and `period_to` (the last day, inclusive), and `previous_from` and
  `previous_to` when the page compares. A table with no period (the stock today, the targets) says the day it was made. A chart's series are its buckets (`bucket`: the
  bucket's first day) and a bar chart is a `label` and a `value`.
- **Amounts** are decimals without VAT in the main currency (`amountCell()`, minor units to a decimal by the currency's own digits, never a float), a share is a
  percentage with two decimals (`42.55`), a figure the page shows as a dash is **empty, never 0**, and there is **no totals row**, so a column sums. The file goes beyond
  the screen's row limits (every product, not the first 50), with the page's own filter and sort.
- **A currency with no rate** is left out as on the page, and counted: the button's label repeats it ("Download CSV: 3 orders in SEK left out, as on this page") and the
  activity-log entry records the count.
- **Who.** `analytics:write`; the top customers (people) and the owner's targets are also the owner's (`OWNER_ONLY_TABLES`). The entry `analytics.table_exported` (table
  id, period, rows, left-out count; never a cell) is written **before** the file is handed back, and with no entry there is no file. Spreadsheet text goes through the one
  writer (`src/lib/csv.ts`), so a product titled `=1+1` is written as text. Defaults: Excel (Nordic), a semicolon and a decimal comma with a byte order mark.
- Orders and customers are not tables of these pages: they are the owner's exports of `docs/wave-2-data.md` 2.3 and 2.4.

## Support (D216, step 14)

The support desk's report (`/admin/{store}/support/reports`, `/admin/platform/support/reports`) and the platform's per-store
totals (`/admin/platform/support/stores`). Every figure is worked out once, in `src/lib/support-reports.ts`, from one row per
conversation that `src/server/support-reports.ts` reads (no words, no names, no customer: the times, the mode, the outcome and
topics of the summary, the rating and the tone). The AI manager's support tools and the platform's totals call the same
functions. **Per desk, never per agent** (`docs/support.md` 7: monitoring employees is the owner's decision with their staff).

A conversation belongs to the period it **started** in (`created_at`, the store's days in its time zone; Kaizen's desk uses
Europe/Oslo). Conversations whose transcripts were deleted (`anonymised_at`) still count in every figure that the conversation's
own row holds; requests and partner drafts lived in the deleted messages and actions, so those two count only conversations
still holding them, and the page says how many conversations of the period that leaves out.

| Figure | Definition |
|---|---|
| **Conversations** | Count of conversations started, split by the desk's mode when each started (`support_conversations.desk_mode`: `off`, `ai_first`, `people`; null for a conversation started before step 14, counted as *mode not recorded*). |
| **Handled by the AI alone** | Of the **ended** conversations started in mode `ai_first`: the share never queued for a person, never taken over and never answered by one (`queued_at`, `claimed_at` and `first_agent_at` all null). A fact, not a judgement. |
| **Resolved by the AI (the AI's judgement)** | Of the conversations handled by the AI alone that have a summary with an outcome other than `spam`: the share whose outcome is `resolved`. The outcome is written by the AI in the summary (or corrected by staff), so the label says it is the AI's judgement. |
| **Hand-over rate** | Of the ended conversations started in mode `ai_first`: the share queued for a person or taken over (1 − handled by the AI alone). Split by why (`handoff_reason`: the customer asked, the AI passed it, the tone, no AI, the daily limit; a person who took over unasked has none: *taken over*). |
| **Time to a person's first answer** | For conversations with `queued_at` and `first_agent_at`, `first_agent_at − queued_at`, when that is not negative. `queued_at` is the last time it entered the queue, so a conversation queued again after a person answered is left out. Median, and the **slowest tenth** (the value under which 90 % fall, nearest rank). |
| **Missed** | Ended conversations that were queued (`queued_at` set) and that no person ever answered (`first_agent_at` null). Shown as a count and as a share of the ended conversations that were queued. |
| **Time to the end** | Ended conversations: `ended_at − created_at`, median. |
| **Rating** | The share of rated conversations rated *good*; the count of ratings beside it. |
| **Tone at the end** | Ended conversations by the band of their tone (`bandOf()` of `support_conversations.tone`, the rolling tone when it ended); *not measured* is its own count, never a band. |
| **Topics** | How many ended conversations' summaries name each topic (a summary names one to three, so they add up to more than the conversations). |
| **Requests** | Staff requests (`support_actions`, `confirmer = 'staff'`) of the period's conversations: opened, done, declined, still open; the median time to decide (`decided_at − created_at`) over done and declined ones. |
| **The partner's drafts** | Partner messages with a draft in the period's conversations, and the people's replies that started from one (*Use the partner's draft*, recorded on the reply as `tools = ["partner_draft"]`). For the desk, never for a person. |

**Minimum**: every rate (a share) and every median or slowest tenth is shown only from `MIN_SUPPORT_SAMPLE` (10) cases; with
fewer it shows how many there are and how many it needs ("4 of the 10 needed"), never a percentage of four. Counts are always
shown. A period has no comparison yet. The platform's per-store totals are the same figures for each store over the period
(Europe/Oslo days), counts and rates only, without requests and the partner's drafts (they live with the transcripts, which the
platform never reads): never a conversation, a customer, a message or a summary's words (`src/server/support-platform.ts`,
held by `support-platform.scan.test.ts`).

## Staff summary (D238, wave 3, `docs/wave-3-notifications.md` 2.8)

The daily or weekly email to the recipients of *Summary* (`staffSummaryFigures()` in `src/server/staff-summary.ts`, sent by `sendDueSummaries()`).
The period is yesterday, or the seven store days ending yesterday, in the store's time zone. Nothing per customer; in each recipient's admin language (D312 A10; the store's contact address in Norwegian when that is the store's main language, else English).

| Figure | Definition |
|---|---|
| **Paid orders** | `orders` of `periodTotals()` over the period (the `PAID` definition above). |
| **Net sales, excl. VAT** | `revenueMinor − refundsMinor` of `periodTotals()`, in the store's main currency. A currency without a rate is left out and said (*{n} orders or refunds in {currency} are not included: no exchange rate*), never summed. |
| **Refunds, excl. VAT** | `refundsMinor` of `periodTotals()`. |
| **Returns requested** | Returns created in the period (`returns.created_at` in store days), of any kind. |
| **Open returns** | Returns not `closed`, `declined` or `cancelled`, now. |
| **Orders to send** | Now: the Orders page's *To send* (paid, a physical line, shipped by parcel), copied and archived orders left out. |
| **Variants at or below their level** | Now: `stock_alerts` in state `low`. |
| **Conversations waiting in support** | Now, only while the desk is not off: open conversations in the queue (`handler = 'queue'`), as the control center counts them. |

Since D348 the summary is the **briefing**: beside each figure the same figure of the period before (as long, ending the day
before the period; left out when a currency of either has no rate), then what the analytics found (`alertsFor()`, the top
five), the findings of the store checkup (`checkupFindings()`, each counted, the approvals one person waits on left out), the
targets running (`runningTargets()`), and an optional note a model writes from those items only, kept only through
`checkedNote()` (no digit, no claim). Every item links to the admin page that acts on it. A **quiet period**, with no paid order
and no alert, sends nothing and is marked done (`quietPeriod()`); before D348 it sent *No orders yesterday*.

Since D415 the briefing has **Profit before fixed costs, excl. VAT**: the Finance page's contribution profit for the period
(`financeStatement()` on the same totals, so cost of goods, fees, sending and marketing are taken off), marked *(estimated)* when it
rests on estimates, and left out while too few sales have a cost price for it. Since D416 each finding carries its **one-press action**
(`alertAction()`, `checkupAction()` in `src/lib/briefing-actions.ts`): stock running out (`stockout`, the checkup's `restock` and
`stock_low`) opens *Prepare reorder* (Purchase orders with `?reorder=1`, the form filled in from `reorderDraft()`), customers coming back
(`returning-high`) opens *Create campaign* (a broadcast from the thank-you template), a change in the figures (conversion, a weekday's
revenue, refunds, CAC, checkout abandonment, discounts creeping, a target behind) opens *Ask the AI manager* (the home page with
`?ask={alert}`, which opens the AI manager with `askAboutAlert()`'s words, unsent); the rest keep their page. A link only opens a page:
nothing is made, saved or sent until the person presses the page's own button, as a mail program may follow links by itself.

## Profit per order (D415, `src/lib/order-profit.ts`, `src/server/order-profit.ts`)

One paid order's profit, by the definitions above for one order, in the order's own currency (the store's estimates, written in the main
currency, converted at the store's rates; with no rate the profit is not known and says why):

| Line | Definition |
|---|---|
| **Sales without VAT** | `total_minor − tax_minor`, gift card lines left out (they are no sale). |
| **Refunded** | Succeeded refunds of the order's payments, the settlements of an order change left out (`NOT_EDIT_REFUND`), shared by the order's revenue as on the Finance page (`refund × revenue / total`). |
| **Cost of the goods** | `unit_cost_minor × quantity` as frozen on each line at the sale. **A goods or custom line without a cost makes the profit unknown**: the order page names how many lines and links to the products, rather than show a figure that leaves them out. |
| **Payment fee** | Stripe's own fee when every captured Stripe payment of the order has one (D290), converted when it is in another currency; else *estimated*: `payment_fee_bps` of the total less what gift cards paid, plus the fixed fee. |
| **Kaizena Flow's fee** | Σ `payments.kaizen_fee_minor` of the captured payments. |
| **Sending** | Each parcel (not a handover, not undone) at its own label's cost where it was kept (`shipments.label_cost_minor`: without VAT, in the order's currency, written once by `recordLabelCost()` right after a Bring, Porterbuddy or Helthjem booking from the carrier's own price for the service booked); a parcel without one, or an order with something to send and no parcel yet, at the store's estimate per parcel (*estimated*). |
| **Lost dispute** | A lost dispute's amount scaled to without VAT, plus its fee in a currency the store converts. |

Profit is the sum; the margin is profit over sales less refunds. **Before ads and fixed costs**, which belong to no one order. The order page
shows it to members who may read analytics (it shows cost prices and fees); the Finance page lists the period's orders (by the day they were
sold, at most 5,000) with their average in the main currency, how many lost money and how many wait on cost prices, and the ten least
profitable, each a link to its order.

## Heatmaps and recordings (D656)

Click, scroll and attention heatmaps, dead and rage clicks, and recordings of visits, planned in
[`heatmaps-and-recordings.md`](heatmaps-and-recordings.md) (section 3 holds every definition; section 13 says what each step built).
Both are off for every store until its owner switches them on under Analytics → Settings; recordings also wait for the platform's hold
(`platform_settings.recordings_open`), which only Kaizena Flow's own store passes until the owner opens it.

**What the owner sees.**

- **Analytics → Heatmaps** (`analytics:read`): the pages where visitors get stuck (page views with a dead or rage click, from 30 page
  views), the most viewed pages, and a page's map on a phone, tablet or computer over 7 to 365 days: clicks (all, dead, rage), how far
  people scroll with the 75, 50 and 25 % lines and the fold, or where people look, each over a robot's picture of the page and beside
  its table. With an A/B test running on the page, version chips show one version's totals on that version's own picture.
- **Analytics → Recordings** (the owner only): the list, most frustrated first or newest, with chips, rows by day, coarse times and
  watched rows dimmed; a recording's player (1 to 8×, the quiet parts skipped, a timeline and a list of the pages and frustrated
  clicks). Every viewing is in the activity log; deleting one is a confirmed step.
- **On an A/B test's page:** *How visitors behaved* per version (page views, reached half the page, page views with rage and dead
  clicks), links to each version's heatmap and recordings, and a warning when a version meets clearly more rage or dead clicks than the
  original (`frustratedVersion()`); it never stops a test.
- **In the alerts** (E4.2, D729): a page whose frustration rose clearly against its own four weeks before is *Visitors get stuck more
  often* (`page-frustration`, see *Alerts* above), linked to its heatmap.

**What is measured.** Per page view, only for a visitor who allowed statistics (heatmaps, asked again when they start) or recordings
(a category of its own): scroll reach, attention, clicks by part of the page, dead and rage clicks, the A/B versions the visitor's
cookie confirms; for a sampled tab with consent to recordings, the page as drawn and the visitor's clicks, taps, scrolling and pointer.

**What is not.** No visitor id, address, IP address or user agent is kept with heatmaps (daily totals only); a recording's id is a
random one per tab, joined to nothing. Never what anyone types (masked to nothing, not even its length), passwords, payment data, the
chat, the cart drawer, forms, search suggestions or text people wrote; never the cart, checkout, order, account, search or admin pages,
pay routes or any address with a query; never staff on their own store, visitors with Global Privacy Control or Do Not Track, or
robots. Heatmap totals are kept 13 months (cells 90 days), recordings 30 days; neither is copied with a store or exported.

The figures, as built in code (constants in `src/lib/page-heat.ts` and `src/lib/click-signals.ts`, tested against the plan):

| Figure | Definition |
|---|---|
| Page view | A load, soft navigation or back/forward restore to an allowed page (`signalPlace()`, mirroring `placeOfPath()` + `speedKind()`), until the next page or `pagehide`; under 1 s visible is never sent. |
| Dead click | A candidate click (not a field, label, media or frame; not the same element again within 1 s) with no counted mutation from its pointerdown to 2.5 s after, no scroll within 300 ms, no text selected within 100 ms, no focus move or leaving within 1 s, no address change within 2.5 s. |
| Rage click | Three clicks each within 1 s of the last and 30 px of the first or on the same element, not on text fields; counted once, on the third, at the first click's place. |
| Scroll reach | The deepest point seen over the tallest the page was, in 5 % buckets; 100 % for a page no taller than the window. |
| Fold | The window's share of the page at the first look; averaged per page view. |
| Attention | Ms per 50 px strip on screen in two 250 ms ticks running, while visible and with input in the last 15 s; sent as 20 bands of the first 20,000 px (each band the mean of its strips, at most 120 s a view). |
| Frustration | Page views with a dead or rage click, over page views. |

## Not tracked (said on the pages)

Refunds the payment provider cannot match to a payment here; returns made without Kaizen's withdrawal function or return request; subscription expansion, contraction and
reactivation (no status history); regions inside a country (only country and city); revenue after a search before visit
counting was switched on (a search is tied to a visit only while it is on, and never with a privacy signal); anything else before visit
counting was switched on.
