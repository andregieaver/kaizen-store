import type { RetentionKind } from "./retention";
import { PURPOSE_OF, type PurposeKey } from "./personal-purposes";

/**
 * The register of personal data (wave 1, 1g, D162, `docs/wave-1g-gdpr.md` 3.5): every table that can hold a person's data names how it
 * links to them, which columns hold the data, which section of the export carries it and what erasure does to it, or says why it holds none.
 * Export, erasure and retention are three readers of this one list, so a table added later cannot be forgotten by all three at once: a test
 * (`src/db/privacy.test.ts`) runs the three detectors below over every table of the `commerce` schema after every migration and fails for a
 * table that matches one and is in neither `PERSONAL_DATA` nor `NOT_PERSONAL`.
 *
 * A new table of shopper data therefore needs: an entry here, an export section (`shapeExport()` / `exportCustomerData()`), an erasure step
 * (`eraseSubject()`), a retention rule if it grows, and a decision in `COPY_RULES`. Nothing here is legal advice; every `reason` that states
 * a legal ground is for review (section 8 of the spec).
 */

/** The sections of the export (`docs/wave-1g-gdpr.md` 2.2). Every key is always present in a file. */
export const EXPORT_SECTIONS = [
  "profile",
  "addresses",
  "orders",
  "invoices",
  "creditNotes",
  "returns",
  "subscriptions",
  "deliveries",
  "wishlists",
  "bonus",
  "referrals",
  "consents",
  "marketing",
  "emails",
  "carts",
  "forms",
  "company",
  "customFields",
  "support",
  "reviews",
  "comments",
  "courses",
  "bids",
] as const;
export type ExportSection = (typeof EXPORT_SECTIONS)[number];

export type Subject = "shopper" | "staff" | "host" | "owner" | "business" | "pseudonymous" | "none";
export type LinkVia = "customer" | "email" | "order" | "cart" | "subscription" | "standing_order" | "return" | "withdrawal" | "visitor" | "none";
/** What erasure does: delete the rows, anonymise them (the row stays, the person goes), restrict them (kept for the law until the period ends, then anonymised), keep (not personal or the person's own wish), or nothing (not this unit's subject). */
export type ErasureAction = "delete" | "anonymise" | "restrict" | "keep" | "none";

export type PersonalEntry = {
  /** A `commerce` table, or `storage:{bucket}` for a storage bucket. */
  table: string;
  subject: Subject;
  link: { via: LinkVia; columns: string[] };
  /** The columns (or `col.jsonKey`) that hold the data. Never empty except for `subject: "none"`. */
  personal: string[];
  /** The section of the export that carries it, or null (with the reason in `reason`: a secret, or a pseudonymous log). */
  export: ExportSection | null;
  /** Further sections the table also feeds (a table of orders also feeds `addresses` and `consents`). */
  also?: ExportSection[];
  erasure: ErasureAction;
  /** The retention rule that ends a restrict, a keep or a slow clean-up. */
  until?: RetentionKind;
  /** One sentence: why, for the preview and the shopper's page. */
  reason: string;
  /** What it is processed for, which names the legal basis (`PURPOSES`, `src/lib/personal-purposes.ts`; PSI REG-01). */
  purpose: PurposeKey;
};

const via = (v: LinkVia, ...columns: string[]) => ({ via: v, columns });
const none = via("none");

type Extra = { also?: ExportSection[]; until?: RetentionKind };
const entry = (
  table: string,
  subject: Subject,
  link: PersonalEntry["link"],
  personal: string[],
  exportSection: ExportSection | null,
  erasure: ErasureAction,
  reason: string,
  extra: Extra = {},
): PersonalEntry => ({ table, subject, link, personal, export: exportSection, erasure, reason, purpose: PURPOSE_OF[table], ...extra });

const LAW = "Kept because bookkeeping law requires it until the retention period ends, then the personal fields are replaced by a marker; used for nothing else.";
const OWN = "Not a shopper's data: this is the store's own, a host's, a staff member's or the platform's, which is a different subject (docs/wave-1g-gdpr.md section 7).";
const PSEUDO = "Kept under a random browser or tab id and cannot be tied to a person; it has its own retention.";
/** Recordings of visits (D656): pseudonymous, never found from a person, deleted after 30 days or by the visitor's own browser. */
const RECORDING = "A recording of one browser tab's visit, under a random id with coarse times. It holds no name or contact detail, but could be linked to a person by its context, so it is personal data; it cannot be found from a person (GDPR Art. 11) and is deleted after 30 days, or at once by the visitor's browser.";
const ADMIN_RECORDING =
  "A recording of a store owner's own use of the admin (D895 phase 3b), only with their consent, under a random id with coarse times, every word and address scrubbed, joined to no account or store. It could still be linked to a person by its context, so it is personal data; it cannot be found from a person (GDPR Art. 11) and is deleted after 30 days.";
const KEEP_ORDER = "No personal field of its own; it is linked to a person only through the order, and follows the order's restriction and anonymisation.";

export const PERSONAL_DATA: PersonalEntry[] = [
  // The person -----------------------------------------------------------------------------------------------------------------------
  entry("customers", "shopper", via("customer", "id"), ["email", "name", "phone", "address", "company_name", "organisation_number", "locale", "last_sign_in_at", "email_verified_at", "avatar_path", "referred_by_customer_id", "birthday", "birthday_set_at"], "profile", "delete", "The account is deleted; the password and sign-in records go with it.", { also: ["addresses"] }),
  entry("storage:avatars", "shopper", via("customer", "avatar_path"), ["avatar_path"], "profile", "delete", "The picture is removed from storage after the account is deleted.", {}),

  // Orders and what hangs on them ------------------------------------------------------------------------------------------------------
  entry("orders", "shopper", via("customer", "customer_id", "email"), ["email", "billing_address", "shipping_address", "company_name", "organisation_number", "gift_to", "gift_from", "gift_message", "vat_treatment.buyerVatNumber", "vat_treatment.vies", "delivery.postalCode", "delivery_note", "held_reason", "checkout_answers"], "orders", "restrict", "A sale is kept for the bookkeeping duty (restricted from the person, then anonymised); an unpaid or copied order is anonymised at once. The note for the driver of a local delivery (D237) is the buyer's own words: exported, and cleared when the order is anonymised. A hold's reason (D238) typed by a person is staff's own text (it can hold a name): exported with the order and replaced by a marker when it is anonymised; a rule's reason is the owner's words about the rule.", { also: ["addresses", "consents"], until: "bookkeeping" }),
  entry("order_lines", "shopper", via("order", "order_id"), ["order_id"], "orders", "keep", KEEP_ORDER),
  entry("payments", "shopper", via("order", "order_id"), ["order_id"], "orders", "keep", "A payment's amount and status; no personal field (the card is held by Stripe, not by the store). " + KEEP_ORDER),
  entry("payout_lines", "shopper", via("order", "order_id"), ["order_id"], "orders", "keep", "What a Stripe payout settled (D290): amounts, Stripe's type and ids, tied to the payment, refund or dispute and its order; no personal field. " + KEEP_ORDER),
  entry("payment_disputes", "shopper", via("order", "order_id"), ["order_id"], "orders", "keep", "A dispute on a payment as Stripe reported it (D288): amount, Stripe's reason code, status and dates; no personal field. " + KEEP_ORDER),
  entry("dispute_evidence", "shopper", via("none"), ["fields"], "orders", "anonymise", "The evidence for a dispute (D417), drafted from the order and changed by staff: the buyer's name, email and addresses, the parcels and the buyer's own messages to the store, kept so the store can answer the bank and show what it sent. Linked through its dispute to the order; exported with the order, and emptied by a trigger when the order is anonymised (the row stays as the record that evidence was sent, and when)."),
  entry("refunds", "shopper", via("order", "payment_id"), ["reason"], "orders", "keep", "Amount and status are kept; the reason is text staff typed (it can hold a name), so it is exported and replaced by a marker when the order is anonymised. " + KEEP_ORDER),
  entry("shipments", "shopper", via("order", "order_id"), ["tracking_number", "tracking_url", "label_url", "undo_reason"], "orders", "keep", "A parcel's carrier and tracking number, linked to a person only through the order. " + "Kept with it. The reason staff gave for undoing a parcel (D174 follow-up) is their own text (it can hold a name): exported with the parcel and replaced by a marker when the order is anonymised."),
  entry("carrier_labels", "shopper", via("order", "order_id"), ["pdf"], "orders", "delete", "A shipping label a carrier gives only once (DHL Express, D458): a PDF with the recipient's name and address, kept so staff can print it. Deleted 30 days after the parcel was booked (retention kind carrier_labels) and when the person's data is erased; not exported (the parcel and its address are, with the order)."),
  entry("marketplace_orders", "shopper", via("email", "buyer_email"), ["buyer_name", "buyer_email", "ship_to"], "orders", "keep", "An order a buyer placed on a marketplace such as eBay (D555): the buyer's name, the address the marketplace gave to send it to and, where given, an email. A sale of the store, kept under the bookkeeping duty; the marketplace holds the buyer's account and answers their own requests.", { until: "bookkeeping" }),
  entry("supplier_orders", "shopper", via("order", "order_id"), ["problem"], "orders", "keep", "What a drop-shipping supplier was asked to send for an order (D551): its state, times and the hash of its page's link; the words the supplier gave when it could not send (its own text, which can name the customer) are exported with the order and kept with it. The delivery address is the order's, read when the supplier is emailed and on its page while there is something to send, never copied here. " + KEEP_ORDER),
  entry("supplier_order_lines", "shopper", via("order", "supplier_order_id"), ["order_line_id"], "orders", "keep", "Which order lines and units a supplier was asked to send (D551); no personal field. " + KEEP_ORDER),
  entry("shipment_tracking", "shopper", via("order", "order_id"), ["events"], "orders", "anonymise", "A parcel's carrier events (D238): times, codes and the carrier's own descriptions and places, which can name who signed for it. Exported with the parcel, cleared when the order is anonymised (commerce.anonymise_order(), an update) and 90 days after the parcel stopped being followed."),
  entry("order_rule_runs", "shopper", via("order", "order_id"), ["order_id"], "orders", "keep", "An automation rule's run for an order (D238): the rule's name, ids and which conditions and actions held, never a person's data; deleted 12 months after it ran. " + KEEP_ORDER),
  entry("bookings", "shopper", via("order", "order_id"), ["order_id"], "orders", "keep", "A time slot of an appointment, stay or rental; " + KEEP_ORDER),
  entry("shipment_lines", "shopper", via("order", "shipment_id"), ["shipment_id"], "orders", "keep", "Which units of an order went in which parcel (D174); ids and quantities, no personal field. " + KEEP_ORDER),
  entry("order_edits", "shopper", via("order", "order_id"), ["order_id"], "orders", "keep", "A change staff made to an order after purchase (D174): amounts, ids and dates, no personal field (staff's note is only in the history event's data.note, which anonymising removes; the pay link is kept only as a hash). " + KEEP_ORDER),
  entry("order_edit_lines", "shopper", via("order", "order_edit_id"), ["order_edit_id"], "orders", "keep", "The items a change added or took off (D174): titles, SKUs, quantities and amounts, no personal field. " + KEEP_ORDER),
  entry("unsent_closures", "shopper", via("order", "order_id"), ["order_id"], "orders", "keep", "Units of an order line staff took off what was still to send (D174): ids, quantities and the staff account that did it, no personal field of the shopper. " + KEEP_ORDER),
  entry("order_payment_terms", "shopper", via("order", "order_id"), ["order_id"], "orders", "keep", "An order bought on payment terms (D293): the company's id, the terms, the day it is due and when reminders went and it was paid; no personal field. " + KEEP_ORDER),
  entry("order_terms", "shopper", via("order", "order_id"), ["order_id"], "orders", "keep", "The record of which terms were accepted and when; no personal field. " + KEEP_ORDER, { also: ["consents"] }),
  entry("legal_snapshots", "none", none, [], null, "none", "The store's own page text as it stood when accepted, never a person's data."),
  entry("order_events", "shopper", via("order", "order_id"), ["data.reason", "data.note", "data.priced", "data.address"], "orders", "keep", "Events hold types, ids and dates, except the free text staff typed (data.reason of a cancellation or refund, data.note of a note) and the two postal codes of an order.delivery_mismatch event (data.priced, the one a delivery was priced for, and data.address, the address's; D237). The free text is exported as the event's; the two postal codes are copies of the order's delivery.postalCode and shipping address, exported with the order. All four are removed when the order is anonymised, which the append-only rule allows for those keys only (the postal codes of that event only).", {}),
  entry("order_downloads", "shopper", via("order", "order_id"), ["token"], "orders", "keep", "No personal field; erasure ends the link (its expiry) because it opens a purchase without a sign-in."),
  entry("order_tags", "shopper", via("order", "order_id"), ["label"], "orders", "keep", "A tag is text staff typed on an order (it can hold a name): exported inside the order's section and kept with the order, then deleted by the daily clean-up once the order is anonymised (the SQL anonymising function deletes nothing). " + KEEP_ORDER),
  entry("draft_orders", "shopper", via("customer", "customer_id"), ["customer_id", "email", "phone", "shipping_address", "billing_address", "company_name", "organisation_number", "note_to_buyer", "internal_note", "request_note", "request_company", "quote_reply"], "carts", "delete", "A draft is a basket staff made for a buyer, not yet an order: it holds the contact data staff typed, or, for a request for a quote (D431), the name, email, phone, company and note the shopper typed and staff's reply when they declined it. The drafts of a customer account are deleted with it (never matched by an address staff typed, only by the account); any other draft goes 90 days after its last edit (open), 30 days after it ended or a request was declined, by the daily clean-up. The order a draft made is an order.", { also: ["addresses"] }),
  entry("draft_order_lines", "shopper", via("cart", "draft_id"), ["draft_id"], "carts", "delete", "The lines of a draft order; no personal field of their own, deleted with the draft."),
  entry("inventory_reservations", "shopper", via("cart", "cart_id", "order_id"), ["cart_id", "order_id"], null, "keep", "Stock held for a cart or order; no personal field."),
  entry("host_commissions", "host", via("order", "order_id", "host_id"), ["order_id"], null, "none", OWN),
  entry("document_deliveries", "shopper", via("order", "email_message_id"), ["email_message_id"], null, "keep", "A link between a document and the email that carried it; no personal field."),

  // Documents -------------------------------------------------------------------------------------------------------------------------
  entry("invoices", "shopper", via("order", "order_id"), ["snapshot"], "invoices", "restrict", "An invoice is an accounting document: " + LAW + " Only commerce.anonymise_expired_documents() changes it.", { until: "bookkeeping" }),
  entry("credit_notes", "shopper", via("order", "invoice_id"), ["snapshot"], "creditNotes", "restrict", "A credit note is an accounting document: " + LAW + " Only commerce.anonymise_expired_documents() changes it.", { until: "bookkeeping" }),
  entry("storage:documents", "shopper", via("order", "pdf_path"), ["pdf_path"], null, "restrict", "The PDF of an invoice or credit note holds the same data as the document and is removed when the document is anonymised.", { until: "bookkeeping" }),
  entry("storage:exports", "shopper", none, ["files"], null, "delete", "A store-wide customer or order file an owner made (D165) is not one person's section of the export, so it is not in it: it holds personal data of many people, is deleted after 7 days, and an erasure deletes the store's ready ones; the owner exports again if they need a file without the person.", {}),

  // Withdrawal and returns -----------------------------------------------------------------------------------------------------------
  entry("withdrawal_requests", "shopper", via("withdrawal", "order_id"), ["name", "email"], "returns", "restrict", "A confirmed withdrawal is a legal record of the contract: " + LAW, { also: ["consents"], until: "bookkeeping" }),
  entry("withdrawal_request_lines", "shopper", via("withdrawal", "withdrawal_request_id"), ["withdrawal_request_id"], "returns", "keep", "Quantities of an order's lines; " + KEEP_ORDER),
  entry("returns", "shopper", via("order", "order_id", "withdrawal_request_id"), ["reason_note", "decision_note", "staff_note", "refund_note", "label_url", "exchange_wish_note"], "returns", "restrict", "A return is history that is never deleted: " + LAW + " The customer's exchange wish (D239) is their own words: exported with the return and blanked when the order is anonymised. The booked label's columns hold the carrier's numbers and a carrier address that names no person.", { until: "bookkeeping" }),
  entry("return_exchanges", "shopper", via("order", "order_id", "return_id"), ["delivery_address"], "returns", "keep", "An exchange of a return (D239): ids, amounts, dates and the delivery address of the new order. Part of the orders' bookkeeping record, kept with the order; the address is replaced by the marker when the order is anonymised (commerce.anonymise_order()), and the pay link is kept only as a hash. Staff's note of a recorded agreement is only in the history event's data.note, which anonymising removes. " + KEEP_ORDER),
  entry("return_exchange_lines", "shopper", via("return", "exchange_id"), ["exchange_id"], "returns", "keep", "The replacement goods of an exchange (D239): titles, SKUs, quantities and prices, no personal field. " + KEEP_ORDER),
  entry("return_lines", "shopper", via("return", "return_id"), ["decline_reason", "deduction_note"], "returns", "keep", "Quantities, the condition of the goods and a staff note about the goods, not the person; " + KEEP_ORDER),
  entry("withdrawal_attempts", "pseudonymous", via("none"), ["key_hash"], null, "none", "Hashed keys of guesses at the withdrawal function, kept one day to limit abuse; they cannot be tied to a person."),

  // Subscriptions and standing lists --------------------------------------------------------------------------------------------------
  entry("subscriptions", "shopper", via("customer", "customer_id", "email"), ["email", "shipping_address", "manage_token", "customer_id"], "subscriptions", "anonymise", "The subscription is cancelled at once (no refund) and its email and address are replaced by a marker; its renewal orders are restricted as orders.", { also: ["addresses"] }),
  entry("subscription_lines", "shopper", via("subscription", "subscription_id"), ["subscription_id"], "subscriptions", "keep", "Product lines of a subscription; no personal field."),
  entry("standing_orders", "shopper", via("customer", "customer_id"), ["shipping_address", "card_label", "stripe_customer", "payment_method"], "deliveries", "delete", "The standing list is deleted and the saved card is detached at Stripe.", { also: ["addresses", "consents"] }),
  entry("standing_order_lines", "shopper", via("standing_order", "standing_order_id"), ["standing_order_id"], "deliveries", "delete", "The lines of the standing list go with it."),
  entry("standing_deliveries", "shopper", via("standing_order", "standing_order_id", "order_id"), ["standing_order_id"], "deliveries", "delete", "The record of each delivery goes with the standing list; the order it made is an order."),
  // A showroom's auction (D1055): the bids are a person's; a work's lot is the store's (NOT_PERSONAL).
  entry("auction_bids", "shopper", via("customer", "customer_id"), ["customer_id", "max_minor"], "bids", "anonymise", "A bid in a showroom's auction: the most the person said they would pay for a work, and when. On erasure the bid stays with nobody on it; a lot that is still open is worked out again without them, and one that has ended keeps its result (the order it made is an order)."),
  entry("auction_bidders", "shopper", via("customer", "customer_id"), ["shipping_address", "card_label", "stripe_customer", "payment_method"], "addresses", "delete", "What a person keeps with a store to bid in its auctions (D1058): where a work they win is sent, and the card it is charged to. The row is deleted and the saved card is detached at Stripe.", { also: ["consents"] }),
  entry("checkout_accounts", "shopper", via("customer", "customer_id", "order_id"), ["customer_id", "password_hash"], null, "delete", "The password chosen at checkout; deleted (never exported: a secret)."),

  // Sign-in ---------------------------------------------------------------------------------------------------------------------------
  entry("customer_sessions", "shopper", via("customer", "customer_id"), ["customer_id", "token_hash"], null, "delete", "Browsers signed in: deleted (never exported: a security record).", { until: "customer_sessions" }),
  entry("lead_decisions", "shopper", via("email", "email"), ["email"], null, "delete", "What staff decided about a person who asked for something before they were a customer (D475): dismissed, or made a deal of; deleted."),
  entry("customer_codes", "shopper", via("email", "email"), ["email", "code_hash"], null, "delete", "Sign-in codes asked for by this address; deleted.", { until: "customer_codes" }),
  entry("customer_sign_in_links", "shopper", via("customer", "customer_id"), ["customer_id", "token_hash"], null, "delete", "Sign-in links; deleted."),

  // Wishlists and carts ---------------------------------------------------------------------------------------------------------------
  entry("wishlists", "shopper", via("customer", "customer_id"), ["customer_id", "name", "browser_token_hash"], "wishlists", "delete", "The lists are deleted."),
  entry("wishlist_items", "shopper", via("customer", "wishlist_id"), ["wishlist_id"], "wishlists", "delete", "The items go with the list."),
  entry("wishlist_cart_adds", "shopper", via("customer", "customer_id", "wishlist_id"), ["customer_id", "wishlist_name"], "wishlists", "anonymise", "What was added to a cart from a list; the person and the list's name are removed."),
  entry("carts", "shopper", via("customer", "customer_id"), ["customer_id", "company_name", "organisation_number", "vat_number", "vat_check_id", "affiliate_code", "gift_to", "gift_from", "gift_message", "delivery_postal_code", "delivery_note", "checkout_answers"], "carts", "anonymise", "The cart row stays (an order may point at it); the person and the company details are cleared, and so are the postal code a delivery was priced for, the note for the driver (D237) and the answers to the store's checkout fields (D357).", { until: "carts" }),
  entry("cart_lines", "shopper", via("cart", "cart_id"), ["cart_id"], "carts", "keep", "Product lines of a cart; no personal field."),
  entry("cart_gift_cards", "shopper", via("cart", "cart_id"), ["cart_id"], "carts", "keep", "The gift cards a cart will pay with (D300 F3), by the card's id alone (never its code); no personal field."),
  entry("delivery_quotes", "shopper", via("cart", "cart_id"), ["postal_code", "pickup_points"], "carts", "anonymise", "The postal code a delivery was priced for is removed.", { until: "delivery_quotes" }),
  entry("abandoned_checkouts", "shopper", via("cart", "cart_id", "email"), ["email", "lines"], "carts", "anonymise", "The email and the lines are cleared; the opt-out record stays.", { also: ["consents"] }),

  // Loyalty ---------------------------------------------------------------------------------------------------------------------------
  entry("gift_cards", "shopper", via("customer", "customer_id"), ["customer_id", "recipient_email", "recipient_name", "message"], "orders", "anonymise", "A gift card (D300) is money the card holds: erasure clears who bought it and whom it was for, and the words with it, and keeps the card and its balance, which the holder of the code may still spend."),
  entry("gift_card_entries", "shopper", via("order", "order_id"), ["order_id"], "orders", "keep", "A gift card's ledger (D300): amounts and the orders they paid, no personal field. " + KEEP_ORDER),
  entry("discount_code_items", "shopper", via("customer", "customer_id"), ["customer_id"], "bonus", "anonymise", "A loyalty reward's code a customer redeemed (D401): exported with the bonus data; deleting the account cuts the tie (the foreign key sets it to null), the code and its use stay the store's."),
  entry("bonus_entries", "shopper", via("customer", "customer_id"), ["customer_id", "note"], "bonus", "delete", "The ledger is deleted with the account: credits are forfeited (said before the person confirms)."),
  entry("bonus_allocations", "shopper", via("customer", "entry_id"), ["entry_id"], "bonus", "delete", "Which credits paid for what; deleted with the ledger."),
  entry("affiliates", "shopper", via("customer", "customer_id"), ["customer_id", "code", "blocked_reason"], "referrals", "delete", "The referral code and its record are deleted with the account."),
  entry("affiliate_attributions", "shopper", via("customer", "affiliate_customer_id", "friend_customer_id"), ["affiliate_customer_id", "friend_customer_id"], "referrals", "anonymise", "The rows stay for the other person's reward; both customer ids are set to null (the foreign keys do it)."),
  entry("referral_visits", "pseudonymous", via("none"), ["code"], null, "none", PSEUDO),
  entry("creators", "shopper", via("customer", "customer_id"), ["customer_id", "name", "channel_url"], "referrals", "anonymise", "A creator's application and record (D386): exported with the referrals; on erasure the name, channel and tie to the customer are cleared and the creator stops, and the row stays naming no one, because the store's books keep the commissions and payouts it is owed."),
  entry("creator_attributions", "shopper", via("order", "order_id"), ["order_id"], null, "keep", "Which order a creator's code was on (D386): the order and the creator by id, no personal field. " + KEEP_ORDER),
  entry("creator_commissions", "shopper", via("order", "order_id"), ["order_id"], null, "keep", "A creator's commission ledger (D386): amounts and the orders they came from, no personal field. " + KEEP_ORDER),

  // Company -------------------------------------------------------------------------------------------------------------------------
  entry("customer_companies", "business", via("customer", "id"), ["name"], "company", "keep", "The company is the business's data and stays with its other members; the preview warns when the person is its main account."),
  entry("company_location_buyers", "shopper", via("customer", "customer_id"), ["customer_id"], "company", "delete", "Where the person buys for their company and in what role (D321 C.2): deleted with their membership."),
  entry("company_invites", "shopper", via("email", "email", "customer_id"), ["email", "customer_id", "token_hash"], "company", "delete", "Invitations to the address or account are deleted."),

  // Email and consent -----------------------------------------------------------------------------------------------------------------
  entry("email_messages", "shopper", via("email", "to_address"), ["to_address", "subject", "html", "text"], "emails", "anonymise", "The address, subject and body are blanked and the row kept (its idempotency key stops a replayed webhook from sending again); the withdrawal acknowledgement waits for its order.", { until: "email_bodies" }),
  entry("marketing_subscribers", "shopper", via("customer", "customer_id", "email"), ["email", "name", "customer_id", "consent_text", "locale", "market_code"], "marketing", "delete", "The subscriber list (D295): an address that asked for the store's marketing email, with the words it agreed to, when and how. Found by the account or the account's proven email, exported with its history, and deleted with it on erasure (the person asked for more than not to be emailed). A sign-up whose link ran out goes 30 days later.", { also: ["consents"] }),
  entry("customer_addresses", "shopper", via("customer", "customer_id"), ["customer_id", "label", "address"], "addresses", "delete", "A shopper's saved addresses (D304): exported and deleted with the account."),
  entry("signup_incentives", "shopper", via("email", "email"), ["email"], "marketing", "delete", "Welcome codes sign-up forms gave a person (D304 J3), by their address: exported with the marketing data and deleted on erasure."),
  entry("customer_notes", "shopper", via("email", "email"), ["email", "body"], "marketing", "delete", "Staff's notes on a person (D366), by their address: exported with the marketing data (the words and when) and deleted on erasure."),
  entry("deals", "shopper", via("customer", "customer_id"), ["customer_id", "title", "close_reason"], "marketing", "delete", "Staff's deals with a person (D464): what they may buy, its stage and value, and why it was lost; exported with the person's notes, deleted when they are erased (a company's deal keeps the company and loses the person)."),
  entry("contracts", "shopper", via("customer", "customer_id"), ["customer_id", "title", "blocks", "snapshot"], "marketing", "restrict", "Contracts sent to a person for signing (D695): what they said, filled in with the person's name and details; exported with the person's deals. One not signed is deleted when they are erased; a signed one is a contract the law keeps (Bokføringsloven § 13(2)): kept, cut loose from the account, and deleted with its files when its period ends.", { until: "contracts" }),
  entry("contract_signers", "shopper", via("none"), ["name", "email", "signed_name", "ip", "user_agent", "evidence", "decline_reason"], "marketing", "restrict", "Who was asked to sign a contract (D695) and how they signed or why they declined, linked to the person through the contract: exported with it, deleted with an unsigned one, and kept with a signed one for its period as its evidence.", { until: "contracts" }),
  entry("contract_events", "shopper", via("none"), ["ip", "user_agent"], "marketing", "restrict", "A contract's audit trail (D695): when it was sent, viewed, signed or declined, from which address and browser, linked through the contract: exported with it, deleted with an unsigned one, and kept with a signed one for its period as its evidence.", { until: "contracts" }),
  entry("checklist_items", "shopper", via("customer", "customer_id"), ["customer_id", "title", "description"], "marketing", "delete", "The team's checklist tasks about a person (D903 P4.7): what is to be done and what was written about it; exported with the CRM's tasks, deleted when they are erased (their steps, comments and reminders with them; time logged on one stays on its client assignment). A task named after no one holds nobody's data: the store's own work, and the id of the order, return, review or conversation it came from (D904 P8.3a)."),
  entry("activities", "shopper", via("customer", "customer_id"), ["customer_id", "title", "note"], "marketing", "delete", "Staff's calls, meetings and tasks about a person (D468): what and when, and what was written about it; exported with the person's notes, deleted when they are erased (one about a company or a deal keeps that and loses the person)."),
  entry("customer_tags", "shopper", via("email", "email"), ["email", "label"], "marketing", "delete", "Staff's tags on a person (D296), by their address: exported with the marketing data and deleted on erasure."),
  entry("broadcast_recipients", "shopper", via("email", "email"), ["email"], "marketing", "delete", "The addresses a broadcast went to (D297), frozen when its send started: listed in the marketing export, deleted on erasure and 90 days after the send ended (its figures kept)."),
  entry("automation_sends", "shopper", via("customer", "subscriber_id"), ["subscriber_id", "order_id"], "marketing", "delete", "Which automation emails (D298) went to a subscriber and when: listed in the marketing export, deleted with the subscriber on erasure and after 90 days."),
  entry("marketing_topic_choices", "shopper", via("customer", "subscriber_id"), ["subscriber_id", "words"], "marketing", "delete", "A subscriber's topic choices (D882), each kept as a record: the topic, in or out, when, from where and the words they saw. Listed in the marketing export, deleted with the subscriber (the foreign key cascades) on erasure."),
  entry("email_clicks", "shopper", via("customer", "subscriber_id"), ["subscriber_id"], "marketing", "delete", "Who pressed which link of a broadcast or a flow's email and when (D754, D767), kept for a subscriber still on the list: listed in the marketing export, deleted with the subscriber on erasure and 180 days after the press."),
  entry("flow_runs", "shopper", via("customer", "subscriber_id"), ["subscriber_id"], "marketing", "delete", "A person's way through a flow (D767): which flow, when they entered, where they are and how they left: listed in the marketing export, deleted with the subscriber on erasure and 90 days after it ended."),
  entry("flow_segment_members", "shopper", via("customer", "subscriber_id"), ["subscriber_id"], null, "delete", "Who is in a segment that starts a flow (M2.3), as its last hourly read found them, so a newcomer starts it: a working list of subscriber ids, never shown or exported; deleted with the subscriber on erasure and with the flow."),
  entry("flow_run_steps", "shopper", via("none"), ["run_id"], "marketing", "delete", "What each step of a flow did for one person (D767), linked to them through their run: exported with it and deleted with it."),
  entry("product_reviews", "shopper", via("customer", "customer_id", "buyer_key"), ["customer_id", "buyer_key", "author_name", "title", "body", "locale"], "reviews", "delete", "A product review the person wrote (D301): their stars and words and the name they chose, found by the account; exported, and deleted on erasure (the words are theirs, and the product's average follows)."),
  entry("review_pictures", "shopper", via("customer", "review_id"), ["review_id"], "reviews", "delete", "A review's pictures (D301 G4): which there are, their size and whether staff hide one; listed with the review in the export (each by the address that shows it to its author) and deleted with the review."),
  entry("storage:review-pictures", "shopper", via("customer", "review_id"), ["review_id"], "reviews", "delete", "The files of a review's pictures (D301 G4) in the private bucket: removed after their review is deleted (its author, erasure) and swept daily when a row is gone.", {}),
  entry("review_requests", "shopper", via("order", "order_id"), ["order_id"], "emails", "delete", "That a review request email (D301 G3) went for an order and when, with the hash of its link (the email itself is in the export's emails): deleted on the buyer's erasure and 400 days after it was made."),
  entry("customer_product_views", "shopper", via("customer", "customer_id"), ["customer_id", "product_id"], "marketing", "delete", "Which products a signed-in subscriber looked at, for the store's browse email (D691): kept only with their marketing consent and marketing cookies, while the email is on, for 7 days; exported with the marketing data and deleted on erasure (and with the account)."),
  entry("stock_requests", "shopper", via("customer", "customer_id", "email"), ["email", "customer_id", "locale", "market_code", "visitor"], "marketing", "delete", "A request to hear once when a sold-out variant is back (D298): the address, the product and its status, exported with the marketing data and deleted on erasure; unconfirmed ones go when their link runs out, waiting ones after 180 days, sent ones after 30."),
  entry("marketing_consent_events", "shopper", via("customer", "subscriber_id"), ["consent_text"], "marketing", "delete", "A subscriber's consent history (D295): each request, subscription and unsubscription with its source and words; exported with the subscriber and deleted with it."),
  entry("sms_subscribers", "shopper", via("customer", "customer_id", "email"), ["phone", "email", "customer_id", "consent_text", "locale", "market_code"], "marketing", "delete", "A number that asked for the store's marketing texts (D565), with the words it agreed to, when and where (checkout's order). Found by the account or the account's proven email, exported with its history and the texts sent to it, and deleted with them on erasure. A checkout consent whose order was not paid goes after 7 days.", { also: ["consents"] }),
  entry("sms_consent_events", "shopper", via("customer", "subscriber_id"), ["consent_text"], "marketing", "delete", "A number's consent history (D565): each request, subscription and stop with its source and words; exported with the number and deleted with it."),
  entry("sms_messages", "shopper", via("customer", "subscriber_id"), ["subscriber_id"], "marketing", "delete", "Which marketing texts (D565) went to a number, when, and what they cost: listed in the marketing export with the words of each, deleted with the number on erasure."),
  entry("email_opt_outs", "shopper", via("email", "email"), ["email"], "consents", "keep", "A suppression record: kept so the store does not email the person again (their own wish); erasing it would undo it."),
  entry("blog_comments", "shopper", via("email", "email"), ["name", "email", "body"], "comments", "delete", "A comment the person wrote on an article (D341): the name they chose, the email they gave (never shown) and their words, found by their proven addresses; exported, and deleted on erasure. Refused and spam comments are deleted 30 days after they were posted.", { until: "blog_comments" }),
  entry("course_progress", "shopper", via("customer", "customer_id"), ["customer_id", "lesson_id", "done_at"], "courses", "delete", "Lessons a learner marked done, and when (D995): exported, deleted with the account."),
  entry("course_quiz_results", "shopper", via("customer", "customer_id"), ["customer_id", "lesson_id", "best_right", "total", "passed", "tries", "first_at", "last_at", "passed_at"], "courses", "delete", "A learner's best try at a quiz, when they passed and their tries, never the answers (D1018): exported, deleted with the account."),
  entry("course_certificates", "shopper", via("customer", "customer_id"), ["customer_id", "name", "token"], "courses", "delete", "A learner's certificate, with their name (D1019): exported, deleted with the account."),
  entry("course_starts", "shopper", via("customer", "customer_id"), ["customer_id", "started_at", "market_code", "locale", "emails", "emailed_on", "token"], "courses", "delete", "When a learner started a course, and its emails' settings and stop token (D1016): exported, deleted with the account."),
  entry("form_responses", "shopper", via("email", "contact_email"), ["answers", "contact_email", "path", "files"], "forms", "delete", "What the person sent with a store's form (D705): its answers as labelled for the owner and the files sent with it (D738, kept in the private form-files bucket and removed by the daily sweep once the row goes), found by the email address they gave (never tied to a customer by it); exported and deleted on erasure, and deleted after the form's own months (1 to 36).", { until: "form_responses" }),
  entry("form_submissions", "shopper", via("email", "email", "visitor"), ["email", "visitor", "payload", "ad_email_hash"], "forms", "delete", "Sign-ups and messages sent by this address are deleted, a message also by the hash of the address it kept for the ad platforms with marketing consent (D1027).", { also: ["consents"], until: "form_submissions" }),
  entry("consents", "pseudonymous", via("visitor", "visitor"), ["visitor", "choices"], null, "none", "Cookie consent is kept under a random browser id and cannot be tied to a person; said in the file's notIncluded.", { until: "consents" }),
  entry("visits", "pseudonymous", via("visitor", "visitor"), ["visitor"], null, "none", PSEUDO, { until: "visits" }),
  entry("recordings", "pseudonymous", none, ["entry_page", "pages", "width", "height", "tags"], null, "none", RECORDING, { until: "recordings" }),
  entry("storage:recordings", "pseudonymous", none, ["files"], null, "none", RECORDING, { until: "recordings" }),
  entry("product_views", "pseudonymous", via("none"), [], null, "none", "Counts of views per product and day; no person.", { until: "visits" }),
  entry("company_lookups", "pseudonymous", none, ["key"], null, "none", "A day's answer of the company lookup (D890) under a keyed hash of the UTC day and an address: the address is never kept and cannot be found from it without the server's secret, nor a person from it at all; deleted after two days."),
  entry("experiment_exposures", "pseudonymous", via("visitor", "visitor"), ["visitor"], null, "none", PSEUDO),
  entry("experiment_events", "pseudonymous", via("visitor", "visitor"), ["visitor"], null, "none", PSEUDO),
  entry("experiment_carts", "pseudonymous", via("visitor", "visitor"), ["visitor"], null, "none", PSEUDO),
  entry("search_queries", "pseudonymous", via("none"), ["query", "filters", "visit_id"], null, "delete", "What was typed in the search box, kept 90 days; while the store counts visits it keeps the day's visit (a hashed id that changes daily, D347), through which a cart and its order can be reached, so erasure deletes the searches of the person's carts' visits.", { until: "search_queries" }),
  entry("search_clicks", "pseudonymous", via("none"), [], null, "none", PSEUDO),
  entry("recommendation_events", "pseudonymous", via("visitor", "session"), ["session"], null, "none", PSEUDO, { until: "recommendation_events" }),
  entry("recommendation_adds", "pseudonymous", via("visitor", "session"), ["session"], null, "none", PSEUDO, { until: "recommendation_events" }),
  entry("chat_usage", "pseudonymous", via("none"), [], null, "none", "Counts of turns and checks by a hashed key; no person."),

  // Support (D216, docs/support.md 3.5) -----------------------------------------------------------------------------------------------
  entry("support_conversations", "shopper", via("customer", "customer_id"), ["customer_id", "contact_name", "contact_email", "page_path", "token_hash", "email_token_hash", "summary", "brief", "rating_comment", "reply_key", "email_subject", "email_message_id"], "support", "anonymise", "A support conversation is anonymised: its messages and actions are deleted and its personal fields cleared; the dates and counts stay for the desk's reports, and go after 24 months. A conversation by email (D332) is the sender's address's and is anonymised with it on erasure; it is never exported, since an email's sender proves no one.", { until: "support_transcripts" }),
  entry("support_inbound_emails", "shopper", via("email", "from_address"), ["from_address", "subject", "message_id"], null, "delete", "Emails received for a support desk (D332): the sender and the subject, kept 30 days to count and thread them, deleted on erasure; the words are the conversation's messages."),
  entry("filed_emails", "shopper", via("email", "addresses", "customer_ids"), ["from_address", "subject", "body", "addresses", "customer_ids"], null, "delete", "Mail the store's team copied or forwarded to its filing address about the person (D476): its words and addresses; deleted.", { until: "email_bodies" }),
  entry("support_messages", "shopper", via("none"), ["body", "data"], "support", "delete", "The messages of a support conversation are deleted with its transcript, at the desk's period (support off: a day after it ends) or on erasure; staff's notes and the partner's help are never exported.", { until: "support_transcripts" }),
  entry("support_actions", "shopper", via("none"), ["args", "summary", "details", "result"], null, "delete", "What the AI proposed or asked staff to decide for a customer is deleted with the conversation's transcript; the outcome is in the conversation's messages, which the export carries.", { until: "support_transcripts" }),
  entry("unanswered_questions", "shopper", via("none"), ["question", "key", "conversations"], "support", "delete", "A question the chat assistant could not answer (ecosystem plan E4.3), kept for the store to answer: the newest asker's words, cut, with email addresses, long numbers, links and secrets taken out, and the conversations it came from. Exported with the conversation whose words are kept, deleted with the person's conversations on erasure, and deleted 90 days after it was last asked; never sent to a model or emailed.", { until: "unanswered_questions" }),
  // The docs guide (D444): a reader of the docs, never signed in for it, known only by their tab's token.
  entry("docs_guide_conversations", "pseudonymous", via("none"), ["token_hash", "page_path"], null, "none", "A conversation with the docs' AI guide, kept under a hash of a random token only the reader's tab holds, so it cannot be tied to a person or found for one; kept as the platform chat's conversations are: its token and page are cleared and its messages deleted after Kaizena Flow's desk's period (a day while the desk has support off), and the dates and counts go after 24 months.", { until: "support_transcripts" }),
  entry("docs_guide_messages", "pseudonymous", via("none"), ["body", "data"], null, "none", "What a reader asked the docs' AI guide and what it answered (tokens, keys and passwords taken out before they are kept). Tied to no one but the tab's token; deleted with the conversation's transcript.", { until: "support_transcripts" }),

  // Fields ----------------------------------------------------------------------------------------------------------------------------
  entry("field_values", "shopper", via("customer", "entity_id"), ["values"], "customFields", "delete", "Fields staff filled in about the customer are deleted with the account; an order's are deleted when the order is anonymised."),

  // Tax -------------------------------------------------------------------------------------------------------------------------------
  entry("vat_checks", "shopper", via("order", "id"), ["name", "address", "number"], "orders", "restrict", "The answer of the VAT number check about a buyer's business: " + LAW, { until: "bookkeeping" }),

  // Processors' queues ----------------------------------------------------------------------------------------------------------------
  entry("api_idempotency_keys", "shopper", via("none"), ["body"], null, "delete", "An Admin API answer kept under the client's Idempotency-Key so a repeated request gets it again (PSI DATA-03); it can hold what a route returned of a customer (an order's fulfilment, a customer's tags). Deleted 24 hours after the request by the dispatcher (pruneApiIdempotency()), whatever the person asks."),
  entry("api_app_idempotency_keys", "shopper", via("none"), ["body"], null, "delete", "An app's Admin API answer kept under its Idempotency-Key per installation (D441), as api_idempotency_keys: it can hold what a route returned of a customer. Deleted 24 hours after the request by the dispatcher (pruneApiIdempotency()), whatever the person asks."),
  entry("webhook_events", "shopper", via("none"), ["payload"], null, "keep", "A payment provider's event holds a name, an email and an address; the payload is emptied 90 days after it was processed and the row stays so its id de-duplicates.", { until: "webhook_payloads" }),
  entry("integration_deliveries", "shopper", via("none"), ["payload"], null, "keep", "A queue of events sent to the store's connected services, deleted after 30 days; the services keep their own copies (said in the file's notIncluded).", { until: "integration_deliveries" }),
  entry("privacy_requests", "shopper", via("email", "subject_email", "subject_customer_id"), ["subject_email", "subject_customer_id", "note", "plan_summary"], null, "anonymise", "The record that a request was answered in time: the address is forgotten 30 days after it was answered, the row (counts and dates only) after 24 months.", { until: "privacy_request_contact" }),
  entry("idempotency_keys", "none", none, [], null, "none", "An unused table; it holds a request key and a response, nothing is written to it."),

  // The owner's own bookkeeping -----------------------------------------------------------------------------------------------------
  entry("page_comments", "business", via("none"), ["guest_name", "body"], null, "none", "A comment on a page's draft (D975): a client's, left through a preview link the store gave them, with the name they typed and their words, seen only by the store's team; or a team member's, under their account. Not found from a person (no address is asked); the team deletes a comment when asked, and comments go with their page."),
  entry("work_clients", "business", via("none"), ["name", "legal_name", "contact_name", "billing_email", "billing_address", "phone", "notes"], null, "none", "Income is the owner's own accounting (D122), kept under the bookkeeping duty and a separate subject; the preview warns when the person is a Work client."),
  entry("work_assignments", "business", via("none"), ["name"], null, "none", "The owner's own accounting (D122); " + OWN),
  entry("work_credit_notes", "business", via("none"), ["lines"], null, "none", "The owner's own accounting (D122); " + OWN),
  entry("work_events", "business", via("none"), ["data"], null, "none", "The owner's own accounting (D122); " + OWN),
  entry("work_invoices", "business", via("none"), ["notes"], null, "none", "The owner's own accounting (D122); " + OWN),
  entry("ledger_entries", "business", via("none"), ["text"], null, "none", "The store's own books (D478): an entry's words may name an Income client, kept under the bookkeeping duty; " + OWN),
  entry("ledger_lines", "business", via("none"), ["text"], null, "none", "The store's own books (D478): a line's words, kept under the bookkeeping duty; " + OWN),
  entry("bank_lines", "business", via("none"), ["text", "reference", "counterparty"], null, "none", "The store's own bank statement in its books (D486): a line names who paid or was paid, as the bank wrote it, kept under the bookkeeping duty; " + OWN),
  entry("bank_statements", "business", via("none"), ["file_name"], null, "none", "The store's own bank statements (D486): the file's name as uploaded, kept with its lines; " + OWN),
  entry("ledger_vouchers", "business", via("none"), ["file_name"], null, "none", "The vouchers of the store's own books (D490), such as a purchase's receipt: the file's name as uploaded, and the file in the private documents bucket, kept for the bookkeeping duty with the entry it documents; " + OWN),
  entry("suppliers", "business", via("none"), ["name", "organisation_number", "order_email", "return_address", "return_to", "order_note"], null, "none", "The store's own suppliers (D492): who sends it bills, by name and organisation number (a sole trader's is a person's name), kept with the bills under the bookkeeping duty, and for one that drop-ships (D550) the address its orders go to, its return address and the store's note to it; " + OWN),
  entry("supplier_invoices", "business", via("none"), ["text"], null, "none", "The store's own bills (D492): what each was, as the owner wrote it or the supplier's name and number, posted in its books under the bookkeeping duty; " + OWN),
  entry("expenses", "business", via("none"), ["payee", "note"], null, "none", "The store's own expenses (D953): what it paid, to whom and the owner's note, added by hand or sorted from its bank; " + OWN),
  entry("expense_rules", "business", via("none"), ["match_text"], null, "none", "The owner's rules for sorting the bank's payments (D953): the words a payment carries, which may name who was paid; " + OWN),
  entry("expense_budget_items", "business", via("none"), ["name"], null, "none", "What the owner plans to spend in a budget category (D956): the name of each item, which may name a supplier; " + OWN),
  entry("recurring_costs", "business", via("none"), ["name", "match_text"], null, "none", "The store's own recurring costs (D503): what it pays for again and again and the words its charge carries in the bank, the owner's own list; " + OWN),
  entry("books_inbox", "business", via("none"), ["from_address", "subject", "file_name"], null, "none", "Receipts and invoices sent to the store's books address (D504): who sent each and its subject, kept as the books' documents while they wait for their bank line and after, under the bookkeeping duty; " + OWN),
  entry("work_recurring_invoices", "business", via("none"), ["name"], null, "none", "The owner's own accounting (D122); " + OWN),
  entry("work_time_entries", "business", via("none"), ["note"], null, "none", "The owner's own accounting (D122); " + OWN),

  // Staff, hosts, owners, applicants, the platform ----------------------------------------------------------------------------------
  entry("accounts", "staff", via("none"), ["email", "name"], null, "anonymise", OWN + " The account's own erasure (D377, `eraseOwnAccount()`) keeps the row (many tables name it as who acted) and makes it anonymous: an address that is none, no name or picture, no sign-in, switched off."),
  entry("push_subscriptions", "staff", via("none"), ["device", "endpoint"], null, "delete", "A staff member's device that gets a store's new-order notifications (D361): its push address and a name; removed by the person, when the push service says it is gone, and when the person no longer reads the store's orders. " + OWN),
  entry("guide_progress", "staff", via("none"), ["state"], null, "delete", "What Guide showed a person in a store's admin or the platform's (D909): keys of the places they found and the moments shown, done or put away, and when the last spotlight was; no words of theirs. Deleted with the account's erasure (D377) and with the store. " + OWN),
  entry("push_devices", "staff", via("none"), ["device", "token"], null, "delete", "A staff member's phone with the Kaizena Flow app that gets a store's new-order notifications (D919): the token the phone's push service gave the app, which phone platform, and a name; removed by the person, when the push service says it is gone, and when the person no longer reads the store's orders. " + OWN),
  entry("platform_admin_signal_choices", "staff", via("none"), ["heatmaps", "recordings"], null, "delete", "A store owner's own choices about heatmaps and recordings of how they use the admin (D895 phase 3b): one row per choice with the notice's version, never edited, the record of their consent and its withdrawal (GDPR Art. 7(1)). Deleted with the account. " + OWN),
  entry("platform_admin_recordings", "owner", none, ["entry_screen", "screens", "width", "height", "age_band"], null, "none", ADMIN_RECORDING, { until: "admin_recordings" }),
  entry("storage:admin-recordings", "owner", none, ["files"], null, "none", ADMIN_RECORDING, { until: "admin_recordings" }),
  entry("account_email_changes", "staff", via("none"), ["new_email"], null, "delete", "A person's change of email waiting for its link (D836): the new address and a hash of the link's token, never the token; one per account. Replaced by a new request, deleted when cancelled, a day after it was used or ran out (the daily job, `pruneEmailChanges()`), and with the account (D377). " + OWN),
  entry("status_subscribers", "owner", via("none"), ["email"], null, "none", "People who asked for emails about Kaizena Flow's incidents (D360): an address and a language. Leaving (the link in every email) deletes the row, and one never confirmed goes after a week. " + OWN),
  entry("content_reports", "owner", via("none"), ["reporter_name", "reporter_email", "explanation", "ai_note", "ai_reading"], null, "anonymise", "Notices of illegal content on a store (DSA art. 16, D411): the sender's name, address and reasons, kept so the notice can be decided and answered. The name and address are blanked 12 months after the decision by the retention rule content_report_senders (runRetention, pruneContentReports()); the notice and its decision stay as the record of how it was handled. The AI's reading (`ai_reading`, `ai_note`, D411 part 2) summarises the notice and never names the sender. " + OWN, { until: "content_report_senders" }),
  entry("access_requests", "owner", via("none"), ["email", "name", "message"], null, "anonymise", "People who applied to open a store: the platform's applicants. " + OWN + " The account's own erasure (D377, `eraseOwnAccount()`) empties the applicant's email, name and message, and a decided application has them blanked 12 months after the decision (PSI REG-05). While an application or the person's own store lasts, they are also a customer of Kaizena Flow's own store (D467) with its tags and a deal, and go from there with the application or the account. Where they first came from (D522: the channel, source and campaign of their first visit to Kaizena Flow's site) is kept only when they allowed statistics cookies, never a visit. The ad platforms' ids their browser held as they signed up (D523: Meta's, Google's, TikTok's and Pinterest's) are kept only when they allowed marketing cookies, to send the sign-up and their first paid plan as conversions (only a hash of the email, and only at the Enhanced level), and go 90 days after the request, or with the person.", { until: "access_requests" }),
  entry("platform_integration_deliveries", "owner", via("none"), ["payload"], null, "none", "Kaizena Flow's own events on their way to its Slack, Zapier or Make (D465) or its own endpoints (D515): a request's payload names the person who asked (name and email; Slack's message never the email). " + OWN + " Deleted 30 days after the event (PLATFORM_DELIVERY_KEEP_DAYS, as the stores' deliveries); blanking the request (its retention rule, or the account's own erasure) empties the payload of every delivery about it at once.", { until: "integration_deliveries" }),
  entry("abandoned_plan_checkouts", "owner", via("none"), ["email"], null, "none", "A store owner's unfinished plan checkout. " + OWN),
  entry("accessibility_settings", "owner", via("none"), ["contact_email"], null, "none", "The store's own contact for its accessibility statement. " + OWN),
  entry("privacy_officers", "owner", via("none"), ["name", "email", "phone", "firm"], null, "none", "The data protection officer the account or store names (D763): published on its privacy statement as the law asks; deleted with the store or account, or when the owner changes it. " + OWN),
  entry("assistant_memories", "staff", via("none"), ["content"], null, "delete", "The AI manager's memory of a staff member; a retention period is the AI manager owner's decision (docs/wave-1g-gdpr.md section 7); deleted by the account's own erasure (D377). The person downloads theirs as a file from the memory page and deletes any or all; a memory never keeps contact details or numbers that name someone (`NEVER_KEPT`), and one that names a shopper goes with the shopper's erasure (PSI AGT-07)."),
  entry("assistant_messages", "staff", via("none"), ["content"], null, "delete", "The AI manager's conversations hold what its tools returned; deleted 12 months after they were written or after the store owner's own period (D391, runRetention: assistant_conversations), and by the account's own erasure (D377); a shopper's erasure blanks their email, full name and phone in them (PSI REG-03).", { until: "assistant_conversations" }),
  entry("assistant_notices", "staff", via("none"), ["facts"], null, "delete", "What the AI manager finished or waits on for a staff member (D350): a title or summary of their own work, never a customer's details; it goes with the account after 60 days."),
  entry("assistant_skills", "staff", via("none"), ["title", "when_to_use", "steps"], null, "delete", "Skills a staff member saved for the AI manager in their own words (D350), refused when they hold an email address, a long number or a password; they go with the account."),
  entry("store_drafts", "staff", via("none"), ["description"], null, "none", "A store drafted from an owner's description of their own business (D351), never a customer's details; it goes with the store."),
  entry("dream_runs", "staff", via("none"), ["prompt", "brief"], null, "none", "A Dream Factory run (D409): the owner's description of their own business and the brief read from it, with the business's own details; never a customer's; it goes with the store."),
  entry("assistant_follow_ups", "staff", via("none"), ["task"], null, "delete", "Follow-ups a staff member asked the AI manager for, in their own words; they go with the account or its conversation."),
  entry("kaizen_life_handoffs", "staff", via("none"), ["task", "result", "from_name"], null, "delete", "Tasks a person's assistants in Kaizena Flow and Kaizen Life handed each other over the account link (docs/assistants-together.md), in the person's and the assistants' words; deleted with the account (D377) and, once ended, after the AI manager's period (D391, runRetention: assistant_conversations).", { until: "assistant_conversations" }),
  entry("assistant_goals", "staff", via("none"), ["vision"], null, "none", "The owner's goals for the business in their own words (D309); the store's, not a shopper's."),
  entry("assistant_plans", "staff", via("none"), ["summary"], null, "none", "The autopilot's plans (D309), run in a staff member's name; they go with the account or its conversation."),
  entry("autopilot_reports", "staff", via("none"), ["facts", "note"], null, "none", "What the autopilot told a staff member: counts, the plans' step titles and figures, never a customer (D309)."),
  entry("autopilot_events", "staff", via("none"), ["facts", "outcome"], null, "none", "What the autopilot reacted to: the conversation, test or alert by id and figures, and a sentence on what came of it, told never to name a customer; pruned after 90 days (D331)."),
  entry("autopilot_reviews", "staff", via("none"), ["outcome"], null, "none", "The autopilot's reviews of the owner's goals: the plan it made and a sentence on what came of it, never a customer (D328)."),
  entry("brand_profiles", "staff", via("none"), ["tagline", "voice", "audience"], null, "none", "How the business describes its brand (D330), never a customer."),
  entry("research_notes", "staff", via("none"), ["topic", "finding"], null, "none", "What the store's AI found on the web for the business and where (D329), never a customer."),
  entry("research_sources", "staff", via("none"), ["title"], null, "none", "Public web pages the store's AI searched or read for its research (D329), never a customer; kept 90 days."),
  entry("legal_ai_settings", "staff", via("none"), ["turned_on_by"], null, "none", "Who turned on the AI's legal pages for a store and when, never a customer (D311)."),
  entry("legal_ai_writes", "staff", via("none"), ["results", "problems"], null, "none", "Who asked the AI to write a legal page and the page it made, built from the store's business details, never a customer (D311)."),
  entry("page_looks", "staff", via("none"), ["findings", "problem"], null, "none", "Who asked for a look at a page and what it found on the page, never a customer; kept 30 days (D310)."),
  entry("assistant_plan_steps", "staff", via("none"), ["result", "question", "answer"], null, "none", "A plan's steps: what the autopilot did and asked, and the owner's answers (D309); they go with their plan."),
  entry("audit_log", "none", none, [], null, "keep", "The change log holds ids, counts and kinds, never an email or a name (a test scans it); kept 24 months as the record of who did what.", { until: "audit_log" }),
  entry("booking_resources", "staff", via("none"), ["name", "email", "property_address"], null, "none", "A member of staff, a room or a host's property. " + OWN),
  entry("economic_operators", "owner", via("none"), ["name", "electronic_address", "postal_address"], null, "none", "The store's own manufacturer or importer details. " + OWN),
  entry("host_stripe_accounts", "host", via("none"), ["host_id"], null, "none", OWN),
  entry("host_tax_details", "host", via("none"), ["legal_name", "address"], null, "none", "A host's tax details (DAC7). " + OWN),
  entry("hosts", "host", via("none"), ["name"], null, "none", OWN),
  entry("blog_authors", "staff", via("none"), ["name", "bio"], null, "none", "The authors of the store's articles (D341), named and described by the store for its own blog. " + OWN),
  entry("wordpress_connections", "owner", via("none"), ["site_name"], null, "none", "A WordPress site an owner connected (D169): its address and name, a hash of its token, never the token. " + OWN),
  entry("design_connections", "staff", via("none"), ["display_name", "external_user_id"], null, "none", "A person's own Canva account (D898): the name and ids Canva gives, and its tokens kept encrypted; deleted when the person disconnects or their account is erased. " + OWN),
  entry("design_edits", "staff", via("none"), ["design_id"], null, "none", "Which library picture or social post a person sent to their Canva to edit and the design it became (D898), never a customer. " + OWN),
  entry("referral_entries", "owner", via("none"), ["note"], null, "none", "Referral credit between store owners (D131). " + OWN),
  entry("return_settings", "owner", via("none"), ["return_address"], null, "none", "The store's own return address. " + OWN),
  entry("store_locations", "owner", via("none"), ["name", "phone", "notes"], null, "none", "The store's own places. " + OWN),
  entry("store_roles", "staff", via("none"), ["name"], null, "none", OWN),
  entry("stores", "owner", via("none"), ["name", "legal_name", "contact_email", "postal_address"], null, "none", "The store itself. " + OWN),
  entry("organisations", "owner", via("none"), ["name"], null, "none", "The account that owns stores (D748): its name is a store's or the business's, never copied from a person (`commerce.account_organisation()`). " + OWN),
  entry("store_business_changes", "owner", via("none"), ["legal_name", "postal_address", "before"], null, "none", "The businesses behind the store over time (D473): each one's name, numbers and address from its day, and what the store was before. " + OWN),
  entry("domain_purchases", "owner", via("none"), ["vat_number", "consent_text", "buyer"], null, "none", "What a store or a person paid Kaizena Flow for a domain (D315, D317): the name, prices and invoice, and for a buyer without a store whether they bought as a private person, their business's VAT number and the consent they gave. " + OWN),
  entry("domain_registrants", "owner", via("none"), ["first_name", "last_name", "company_name", "email", "phone", "address1", "address2", "city", "postal_code"], null, "none", "Who the store's domains are registered to (D315): the owner or their company, sent to the registrar and the registry by the nature of a registration. " + OWN),
  entry("products", "host", via("none"), ["host_id"], null, "none", "A product may belong to a host. " + OWN),
];

/** Tables the detectors matched (by a column name such as `name`, `note` or `content`, or a foreign key) that hold no person's data, and why. */
export const NOT_PERSONAL: Record<string, string> = {
  auction_lots:
    "A work's lot in a showroom's auction (D1055): what it stands at, when it ends, which bid leads (an id) and the order it made (an id); who bid, and how much they would pay, is in auction_bids.",
  tv_screens:
    "A TV that shows a store's board (D1014): hashes of its secret and its waiting code, its name, look and language, when it was seen, and the account that connected it (an id); the board itself shows no person.",
  extensions: "Kaizena Flow's paid extensions (D748): their names and lines are Kaizena Flow's words, and the account that last saved one (an id); no person's data.",
  extension_bundles: "Kaizena Flow's bundles of extensions (D748): their names and lines are Kaizena Flow's words, and the account that last saved one (an id); no person's data.",
  docs_index:
    "The docs' search index (D443): the parts of Kaizena Flow's own articles and the items of its API contracts, written from the repository; no person's data.",
  docs_search_misses:
    "Searches of the docs that found nothing (D443), counted for the gap list: the words as a search reads them (never kept when they look like an email address, a long number or a token), the language and a count. Never tied to a reader (a reader's same search is counted once an hour by a counter keyed by the budgets' daily hash, gone after two days), so no request could find a person's rows; forgotten after 180 days without a miss, and a platform admin takes off the list any that names someone.",
  docs_feedback:
    "Whether a docs page helped (D442): the page's path and language, yes or no, and an optional sentence. Never tied to a reader (no address, account, cookie or browser is kept), so no request could find a person's rows; the form asks readers to leave personal details out, and a platform admin deletes a sentence that names someone anyway.",
  bonus_rewards:"A store's loyalty rewards (D401): their names and costs are the store's words, no person's.",
  search_cache: "What a search asked the store's AI (D74, D75, D139): a vector, the filters a search was read as or a recommendation's order, keyed by an md5; never tied to a visitor, deleted after 30 days (`pruneSearchCache()`), since the words typed could name someone.",
  marketplace_connections: "A store's connection to a marketplace (D555): the encrypted grant, the seller's policy and category numbers, times and the last error; no buyer's data.",
  marketplace_listings: "Which variants are listed on a marketplace (D555): ids at the marketplace, price, quantity and the last error; no buyer's data.",
  product_passports: "A product's Digital Product Passport (D554): the store's own facts about the product (materials, care, repair, certifications, documents) and the staff account that last saved it (an id); no customer.",
  workflows: "A store's workflows (D356): the owner's own words (a name, conditions, a staff email's text, a question) and who saved them; no customer.",
  checkout_rules: "A store's checkout rules (D357): the owner's conditions on a basket (countries, amounts, ids of products, terms and groups) and an effect with the owner's words; no customer.",
  checkout_rule_skips: "How often a checkout rule was left out and why (D357): a rule id, a reason and counts; no customer.",
  forms: "A store's or Kaizena Flow's form (D705): the owner's questions and words, and the staff addresses its messages are emailed to; what visitors send is in form_responses.",
  checkout_fields: "The questions a store asks at checkout (D357): the owner's words; the answers are on carts and orders.",
  site_stagings: "A store's sets of changes made ready together (D358): a name, a theme install, menus as staged and the outcome of publishing; staff accounts only by id.",
  custom_apps: "An owner's own app for the AI manager (D363): an encrypted endpoint and token, its tools and counts; staff only by id.",
  broadcast_templates: "A store's own broadcast templates (D368): a name and a broadcast's words; never a recipient, staff only by id.",
  email_saved_blocks: "A store's saved email blocks (M4.1): a name and one block of an email; never a recipient, staff only by id.",
  storefront_tokens: "Storefront API tokens (D362): a name, a public token and a market; staff only by id.",
  status_checks: "The status page's checks (D360): a component, passed or not and a reason code; no person.",
  status_incidents: "Incidents on the status page (D360): a platform admin's words and the parts affected; staff only by id.",
  status_incident_updates: "Updates to incidents on the status page (D360): a platform admin's words; staff only by id.",
  platform_incidents: "The incident log (D895): the platform's errors, warnings and suggested improvements, with ids and counts as facts (never a person's data), a store only by id, staff only by id; closed entries kept 180 days.",
  platform_incident_events: "Each change and note of an incident (D895): statuses, a note written by staff or the autopilot, staff only by id; goes with its incident.",
  platform_autopilot_runs: "The incident autopilot's runs (D895): why and when each started, a session link and counts; staff only by id, kept 180 days.",
  site_staging_pages: "Which pages a set of changes made ready together holds (D358): ids only.",
  workflow_runs: "Each run of a workflow (D356): the event, the id of what it was about, whether its conditions held and each action's outcome; no name, address or words of a customer, kept 90 days.",
  api_uploads: "A picture an Admin API caller sends (D440): where it waits in the private imports bucket, its type and size, the token and the library item it became; no name or words.",
  api_tokens: "Admin API tokens (D355): a name the owner gives, the scopes, the token's hash and first characters, who made it and when it was last used; no customer.",
  apps: "Apps for many stores (D441): what a developer publishes about an app (its description, homepage, privacy policy and the support address it gives its users), the scopes it asks for, its events address and secret encrypted, its distribution and Kaizena Flow's review; the developer only by id, no customer.",
  oauth_clients: "The clients of Kaizena Flow's authorization server (D439): an AI assistant's or app's name, addresses and logo as it published or registered them, whether Kaizena Flow verified or blocked it, and when it was seen; no person.",
  webhook_endpoints: "An owner's own endpoints (D354): a name the owner gives, the address and secret encrypted, the topics and whether it works; no customer (the deliveries' payloads are `integration_deliveries`').",
  store_apps: "The store's own apps (D922): a name the owner gives, the app's address and its paths on the store's domains, its token's id and who connected it (an id); no customer.",
  plan_apps: "Which products are the store's own apps' (D922, D923): a plan gives access in the app, a product bought once is told to it; ids only.",
  live_drills: "A run of a store's money paths in Stripe's test mode (D406): the kinds asked, who asked (an admin's account) and each outcome with order numbers and amounts; no shopper.",
  register_companies: "What Brønnøysundregistrene says of the organisation numbers stores hold (D891): a business's public facts and accounts; a sole trader, whose entry is a person's, keeps only that it is one.",
  visit_companies: "Companies the company lookup named for visits' networks (D890): a business's public facts (name, legal form, website, industry, size, place, register number) from Leadfeeder; a sole trader, whose company is a person, is never kept.",
  company_visits: "A company's visits to a store per day (D890): visitor-days, page views and the pages' shapes; no visitor, address or person, and never tied to a visit, cart, order or customer.",
  market_rivals: "A store's rivals per country (D900 M2): a shop's name and web host the owner added, and the account that added it (an id); no person's data.",
  rival_offers: "Offers read from rivals' own product pages (D900 M2): a shop's product name, price, availability, shipping and returns as its page's data states them; no person's data.",
  site_speeds: "How fast the store's own site and its rivals' sites are, by Chrome's measure (D905 M5c): an address and three figures; no person's data.",
  search_terms: "Words a store follows in search (D905 M5b) and where it and its rivals came up, with the account that added each (an id); no person's data.",
  rival_service_prices: "Rivals' published service prices kept by a member (D905 M5d): a service's name and price, the page it is on, the store's own price, and the account that kept it (an id); no person's data.",
  rival_pages: "The paths rivals' sitemaps list (D905): a page's path on a rival's site and when it was first seen and gone; no person's data.",
  company_lookup_settings: "Kaizena Flow's Leadfeeder connection (D890): the key encrypted, its hint, the account's number and the account that saved it (an id); no person's data.",
  page_heat_days: "Heatmaps' totals per page, day, device and A/B version (D656): page views, how far they scrolled in 5 % steps, folds, time on screen per band and click counts; no address beyond the page's shape, no visitor, IP address or user agent.",
  click_cells: "Click counts per part of a page and cell of its box, per day, device and A/B version (D656); no visitor, IP address or user agent.",
  page_map_shots: "A robot's picture of a public store page under its heatmap, and where each part sits on it (D656); taken as a visitor who refused every optional cookie.",
  showroom_lights: "The light of a showroom's room (D1080): the shapes and colours of the room and when it was worked out; no product, picture, visitor or person.",
  speed_samples: "How fast one page load was (D336): the store day, the page's kind (front page, product, category, list, page), phone or computer and four timings; no address, visitor, IP address or user agent.",
  own_speed_samples: "How fast one page load of Kaizena Flow's own site or of the admin was (D390): the site, the UTC day, the page's kind, phone or computer and four timings; no address, person, account, IP address or user agent.",
  platform_readings: "One day's reading of Postgres's statistics (bloat review step 0.2): table and schema names with row counts, sizes and scan counters, and the texts of the costliest statements with their values already replaced by $1, $2 by Postgres. No person, store or account.",
  text_styles: "A site's named looks for words (D393): a name, a look's settings or its CSS, and the staff who saved it.",
  legal_source_reads: "Each read of an official legal text (D311): which act, language and version, when, and whether it worked; no person.",
  legal_source_texts: "Official legal texts cut into passages (D311), as the EU, Riksdagen, Retsinformation and Lovdata publish them; no person.",
  theme_submissions:
    "Looks shared as themes by people who work on a store (D344): the look, its name and words, and the name its author chose to be shown by (author_name, a staff account's own choice, shown publicly once approved); never a shopper.",
  saved_reports: "A store's saved report definitions (D345): a name, the catalogue's keys and the staff account that saved it; never figures or a shopper.",
  report_schedules: "When a saved report is emailed (D395): the report, how often and at what hour, and the staff accounts it goes to; never figures or a shopper.",
  ai_eval_runs: "Runs of the AI evals per model (PSI 2026-10-24): counts, failed cases' ids, problems and the model's answers to scripted cases, and the platform admin account that ran it; no shopper.",
  cron_jobs: "The last run of each scheduled job (PSI 2026-10-24): its name, times, run counts and the last error's message; no person.",
  ad_connections: "A store's connection to an ad platform (D303 I2): the platform's id and the owner's encrypted token; no shopper.",
  card_wallets: "A store's AI wallet (D599): its Airwallex account id, the owner's encrypted grant, the chosen cardholder's id and name in that account, the monthly limit and the pause; no shopper.",
  agent_purchases: "What the owner approved the AI to buy (D599): what, the merchant and its page, the amount, the single-use card's id and last four digits, never its number, and the approving account; no shopper.",
  agent_purchase_charges: "The charges on an AI purchase's card (D599): the provider's transaction id, kind, status, amount, the merchant's name and category; no shopper.",
  ad_accounts: "A store's ad account connected for its budgets (D585): the platform's account number, name, currency and time zone, the owner's encrypted token and the autopilot's monthly limit; no shopper.",
  feed_settings: "A store's product feeds (D302): the hash and the encrypted secret of their address and a switch; no person.",
  ad_conversions: "That an order's event was sent to an ad platform (D303 I2): order id, platform, event, status and the platform's answer code; the payload, with the ids, is built when sent and never kept.",
  domain_registrations: "A domain registered by Kaizena Flow (D315, D317), held by an account and maybe used by a store: the name, its dates and renewal; the registrant is its own entry.",
  dns_zones: "A domain whose DNS Kaizena Flow keeps (D315, D317): its name, state and what it shows while no store uses it; no person.",
  sending_domains: "A store's or Kaizena Flow's own sending domain (D727): the domain, the part before the @, Resend's id and records, and the staff account that added it; no shopper.",
  flows: "A store's flows (D767): their name, trigger and whether on; nothing of a person.",
  flow_versions: "A flow's saved versions (D767): its steps and goals; nothing of a person.",
  marketing_topics: "A store's email topics (D882): names and lines per language, the default and the order; nothing of a person.",
  contact_policies: "A store's contact policy (D764): how many marketing messages a week, how far apart, and whether quiet hours hold; nothing of a person.",
  sending_pauses: "A store's marketing email held by the sending guard (D730): the line passed, the counts, when, and the staff account that resumed it; no shopper.",
  dns_changes: "DNS records changed (D315): record types, names and values of the store's own zone, and who changed them (a staff account id).",
  store_usage_daily: "What a store used per day (D314): counts and bytes per metric; no person, address, path or query.",
  store_traffic_hourly: "A store's requests and server errors per hour (D669): counts only; no person, address, path or query.",
  plan_limits: "A plan's limits (D314): numbers per limit; the account id is the platform admin who changed it.",
  limit_overrides: "A platform admin's limit for a store or an owner account (D314), with a business reason; never a shopper.",
  capacity_events: "A store's busy times it told Kaizena Flow about (D314): dates, how busy and a short note about the sale.",
  order_discount_codes:
    "The discount codes an order used (D299 E2): a code's text, its ids and what it took off; the order's own row holds who bought, and erasure anonymises that.",
  product_groups: "A store's combined listing (D566): the name of the option its products share, by language; never a person.",
  sms_campaigns: "A store's marketing text (D565): its name, its words and the segment it was for; never a person (who got it is in `sms_messages`).",
  social_posts: "A store's social post (D870 C1): its channel, caption, hashtags, tagged link, the product or topic it was about and its picture from Canva if edited there (D898 C3); never a person.",
  social_reviews: "The social media adviser's weekly review to a store's person (D870 S1.5): who it went to, the week and its figures; never a customer.",
  social_advice: "The social media adviser's answers to a store (D870 S1.4): the store's figures it read and its verdicts, recommendations and calendar; never a person.",
  social_post_insights: "How a store's own Instagram or Facebook Page posts did (D870 S1.2, S1.2b): each post's id, kind, date, caption's start, address and totals (reach, likes or reactions, saves, comments, shares); never who liked or saw it.",
  sms_settings: "A store's 46elks account for marketing texts (D565): its API username, an encrypted password, the sender name, the store's reply number, its hours and the month's cap, and the staff account that changed them; never a shopper's data.",
  broadcasts: "A store's broadcast (D297): its name, its words in each language and who it was for in words (a segment's name and rules); never a person.",
  automations: "A store's automation settings (D298): whether each is on, its days and its words in each language; never a person.",
  automation_steps: "An automation's follow-up emails (D653): their days and their words in each language; never a person.",
  broadcast_link_clicks: "Presses on a broadcast's links (D297): a link's key and a count, nothing of who pressed or when (who pressed is `email_clicks`, D754).",
  segments: "A store's saved segment (D296): a title and rules over its people, never a list of people; a rule may name a tag or a customer group, not a person.",
  payouts: "A store's payouts from its Stripe account to its bank (D290): amounts, dates, status and Stripe's ids; the store's money, no person's.",
  payout_reads: "When a store's payouts were last read back from Stripe (D290).",
  mollie_connections: "A store's connection to its Mollie account (D292): the business's organisation and website profile and an encrypted token; no shopper.",
  checkout_providers: "Which provider a store's checkout uses in each mode (D292).",
  notification_settings: "A store's switches for its customer emails (D238).",
  email_templates: "The owner's own wording of the store's customer emails (D238): a subject, a heading and a text with placeholders, filled per email; no person's data.",
  staff_alert_settings: "A store's staff summary choice and which alerts its contact address gets (D238).",
  staff_alert_recipients: "Which staff accounts get which store alerts (D238): staff, not shoppers.",
  store_events: "A queue of order and return events for staff alerts and rules (D238): ids, times and an error code text, never a person's data.",
  events: "The event log (ecosystem plan E3.1, D718): each event's store, name, subject id, transaction id and time, kept 90 days; ids only, never a person's data (what an event is about is read where it lives).",
  event_cursors: "Where each engine reading the event log is (ecosystem plan E3.1, D718): an engine's name, the last event's ids and a claim; no person.",
  order_rules: "A store's automation rules (D238): conditions, the owner's tag, note and hold reason, never a person.",
  ai_model_prices: "A model's price and the platform admin's note about it.",
  booking_seasons: "A season's name for a booking's price.",
  calendar_feeds: "The name of another site's calendar the store reads.",
  bulk_edit_batches: "A bulk edit's action, its figures and who made it (D165): staff account ids and counts, never a shopper's data.",
  bulk_edit_items: "A changed cell of a bulk edit (D165): a product's status, a price, stock, cost or SKU before and after; figures and codes, never a person.",
  campaigns: "The name and rules of an offer.",
  cart_reminder_steps: "The store's own reminder email text, written for every shopper.",
  chat_agents: "The name and instructions of the store's chat agent.",
  docs_guide: "The docs' AI guide's settings (D444): its name, picture, greetings and the platform's guidance, and the platform admin who saved them.",
  support_settings: "A support desk's settings (D216): its mode, hours, thresholds and the staff account that changed them; no shopper's data.",
  support_replies: "A support desk's saved replies (D216), written by staff for every customer, and the staff account that wrote them.",
  support_widgets: "A chat widget for the owner's own websites (D582): its name, public key, look and privacy page, and the staff account that made it; no shopper's data.",
  support_widget_sites: "A website a chat widget is on (D582): its host and whether the widget's tag was found there; no person's data.",
  support_widget_site_pages: "A public page of a chat widget's website that the chat reads (D583): its path, title and a hash of its text; its words are knowledge passages, the owner's own public site, no person's data looked for.",
  support_agents: "Who answers on a support desk (D216): a staff account, its status, its limit and the name customers see; staff data, not a shopper's.",
  cookie_notes: "A cookie's description.",
  countries: "Reference data.",
  country_memberships: "Reference data (D452): each country's membership of the EU and of the EEA.",
  customer_tiers: "A customer group's name and percentage, and the owner's note about the group.",
  company_locations: "A company's location (D321 C.2): its name and the business's billing and shipping addresses; the company's data, kept with it.",
  price_lists: "A store's price list (D321): its name, a percentage and whether it is on.",
  price_list_assignments: "Which customer groups and companies a price list is for (D321): the business's own groups and company accounts, never a person.",
  price_list_prices: "A price list's fixed price for a variant in a currency (D321).",
  price_list_breaks: "A price list's price breaks for a variant (D323): quantities and prices.",
  price_list_quantity_rules: "A price list's quantity rule for a variant (D323): numbers of units.",
  bundle_components: "What a bundle is made of (D322): variants and quantities of the store's catalogue.",
  search_synonyms: "The store's search synonyms (D324): words the owner says mean the same, no person in them.",
  search_rules: "The store's search merchandising (D324): searches the owner names, products, categories and pages, no person in them.",
  price_breaks: "A product's price breaks (D323): quantities and prices of the store's catalogue.",
  order_line_components: "A bundle's components as sold (D322): variants, SKUs, product titles and quantities, nothing of the buyer.",
  price_list_products: "Which products and categories a price list's percentage reaches (D321).",
  redirects: "The store's own addresses (D168): a path on the store that sends to another, and the staff account that made it. A path is the store's page, never a person's; no visitor, IP address or query string is kept.",
  not_found_hits: "Counts of requests for addresses the store did not have (D168), by day; no IP address, user agent, cookie, referrer or query string is kept, and addresses that could hold a person's data (a token, an email, an id) are never recorded.",
  not_found_ignored: "An address staff hid from the 404 report (D168) and the staff account that did it; never a person's data (the address passed the same filter as the report's).",
  old_shops: "The public addresses of the shop a store moved from (D445) and the staff account that read them; never a person's data.",
  shop_move_items: "What a move from Shopify made (D445 step 9): kinds and ids, a customer only as the md5 of their address; never an address or a name.",
  ledger_books: "A store's books (D478): the legal entity's name and organisation number, its country, currency and days; the business's, never a person's.",
  ledger_accounts: "A book's chart of accounts (D478): numbers, names and kinds; never a person's data.",
  platform_ad_conversions: "That a sign-up's or a first paid plan's event was sent to an ad platform (D523): request id, platform, event, status and the platform's answer code; the payload, with the ids, is built when sent and never kept.",
  platform_discount_codes: "Kaizena Flow's discount codes and campaigns for plans (D31, D524): codes, amounts, durations and dates, a campaign's name and plans, and the platform admin who made it (an id); a campaign's name is an offer's, never a person's.",
    platform_marketing_spend: "What Kaizena Flow spent on marketing (D522): days, channels, campaigns, amounts and the platform admin who entered them (an id).",
  platform_api_tokens: "Kaizena Flow's own API's tokens (D518): a name, the scopes, a hash of the token and its first characters, and the platform owner who made it (an id).",
  platform_workflows: "Kaizena Flow's workflows (D516): a platform owner's own words (a name, conditions, an email's or a Slack message's text) and who saved them (ids); no customer.",
  platform_workflow_runs: "A platform workflow's runs (D516): the event, what it is about (an id), whether its conditions held and each action's outcome; kept 90 days.",
  platform_webhook_endpoints: "Kaizena Flow's own endpoints (D515): a name, an encrypted address and signing secret, the platform events each gets and the platform admin who added it (an id); what is sent is in platform_integration_deliveries.",
  turnover_thresholds: "The owner's own thresholds for the turnover watch (D514): an amount, a currency, the owner's note of what they will do before it and the staff account that added it (an id); never a customer.",
  crm_moves: "A store's connection to the Pipedrive account it moves in from (D477): the Pipedrive company's id and name, an encrypted token and the account that connected it, and the run's counts; never a person's data.",
  shop_moves: "A store's connection to the Shopify or WooCommerce shop it moves from (D445, D446): the shop's name and address, encrypted tokens or key and the account that connected it; never a shopper's data.",
  data_jobs: "An import or export (D165): its kind, options, counts and the staff account that ran it. The customer and order files it points to are the `storage:exports` entry; the job itself holds no shopper's data.",
  data_job_items: "A product of an import or a finding about the file (D165): a handle, a SKU, row numbers and a plain sentence that never quotes a cell.",
  data_job_assets: "A picture address an import fetched and the library address it became (D165): product pictures only.",
  delivery_schedules: "A delivery day's name.",
  experiment_variants: "The name of a version in an A/B test.",
  experiments: "The name of an A/B test.",
  field_groups: "The name of a group of custom fields.",
  content_types: "An owner's own kinds of entries (D326): names and field definitions, never on customers or orders.",
  content_entries: "The owner's own content (D326): entries of their types for their site, no shopper's data (a type is never on customers or orders).",
  field_search: "A search index over public fields the store wrote itself.",
  font_files: "A font's files.",
  facebook_pages: "A store's Facebook Page connected for its posts' figures (D870 S1.2b): the Page's id and name, its encrypted token (and the connecting person's, only until a Page is chosen), the names of their Pages to choose among and the staff account that connected it; never a shopper's data.",
  pinterest_accounts: "A store's Pinterest account connected to pin its approved posts (D870 S3.4): the account's name, its encrypted tokens, its boards' names to choose among and the chosen one, and the staff account that connected it; never a shopper's data.",
  tiktok_accounts: "A store's TikTok account connected to post its approved videos (D870 S3.5): the account's TikTok id and name, its encrypted tokens and the staff account that connected it; never a shopper's data.",
  linkedin_accounts: "A store's LinkedIn connected to post its approved posts (D870 S3.6): the connecting member's name, their encrypted tokens, the profile or Company Page posts go to and the places to choose among, and the staff account that connected it; never a shopper's data.",
  google_places: "A business place's address, the store's own.",
  inventory_locations: "The name of a stock location.",
  inventory_movements: "Stock counts and the staff account that changed them (an id, never a name); the note is staff text about stock, and a movement holds no shopper's data.",
  stock_transfers: "Stock moved between the store's locations (D383): places, a state, times, the staff account that made it (an id) and a staff note about stock.",
  stock_transfer_lines: "A transfer's variants and units (D383).",
  purchase_orders: "What the store bought from a supplier (D383): the supplier's business name and reference as staff wrote them, a currency, a place, dates and a staff note; no shopper's data.",
  purchase_order_lines: "A purchase order's variants, units and unit costs (D383).",
  variant_cost_history: "A variant's cost over time (D383): amounts, where they came from and the staff account that set them (an id, never a name).",
  stock_alerts: "A variant's low-stock state: a state, two times and a stock figure.",
  invoice_settings: "The store's invoice footer and a switch; `email_with_confirmation` is a boolean, not an address.",
  knowledge_chunks: "Pieces of the store's own knowledge documents, written for every shopper.",
  knowledge_documents: "The store's own knowledge documents.",
  knowledge_sources: "Which published page or entry the chat agent's knowledge was cut from, and when: dates and addresses, no words.",
  marketing_spend: "The owner's note about an advertising cost.",
  menus: "A menu's name.",
  order_views: "A saved view of the order list (D173): a title, the list's filters and its columns, staff configuration. A saved search text sits in `params.q`: the screen says not to save a search for a person's name, and the audit entry never holds it.",
  order_settings: "The store's order settings (D173): switches, a number of days and the draft counter.",
  plan_features: "A plan comparison row.",
  plan_reminder_steps: "Kaizena Flow's own reminder email text.",
  plans: "A plan's name.",
  platform_languages: "A language's name.",
  product_files: "A downloadable file's name.",
  retention_rules: "The platform's retention schedule: periods, sources and dates, never a person.",
  resource_blocks: "A closure of a room or item and the staff's note about it, not about a customer.",
  saved_parts: "A saved page part's name and content.",
  form_templates: "A form template's words and questions (D705 F4): what a form asks, never what anyone answered.",
  design_presets: "A theme's title, description and snapshot of a store's look (D176), its draft details and its workspace store's id (D177): theme settings, header, footer and layout rows, CSS; never a person's data.",
  design_preset_versions: "A theme's published versions (D241): the snapshot of a look and the platform admin who published it; never a person's data.",
  store_demo_items: "Which products, pages and terms a new store came with from its template (docs/theme-showcase-phase-1.md step 4b): ids and a time, never a person's data.",
  store_home_takes: "A demo home page a store took as its front page (docs/theme-showcase-phase-1.md step 4c): page ids, a pack's key, the staff account that took it and times, never a shopper's data.",
  design_variations: "A theme's presets as drafted (docs/theme-showcase-phase-1.md): a name, a key and theme settings, and the platform admin who changed them; never a person's data.",
  theme_shots: "Photographs of themes' looks on demo stores (docs/theme-showcase-phase-2.md): ids, versions, file addresses and the page's measured boxes; never a person's data.",
  theme_install_updates: "A store's theme look before and after an update to a new version (D245), for its undo: theme settings, CSS and layout page ids; never a shopper's data.",
  page_versions: "A page's content as it was saved, published or changed on the site (D305): the page's own rows, as `pages` holds them, and the staff account that kept it; never a shopper's data.",
  theme_schedules: "A store's plan to make an installed theme live at a time and put the one before back (D340): installs, times, the staff account that planned it and the reason a leg failed, in the platform's words; never a shopper's data.",
  preview_links: "A link that opens one draft or theme (D340): the token's hash, its expiry and the staff accounts that made and revoked it; never a shopper's data.",
  look_versions: "The store's theme settings as a save left them (D340), and the staff account that saved them; never a shopper's data.",
  page_ai_jobs: "The AI manager's page work (D308): a page brief about the business or a picture's description, the page it is for, its state and the staff account that asked; never a shopper's data.",
  page_theme_detaches: "A page's content before and after the theme migration (D243), for its undo: the page's own rows, as `pages` holds them; never a shopper's data.",
  store_theme_installs: "The themes installed in a store (D241): a title, the theme and version, a look (theme settings, layout page ids, CSS) and the staff account that installed it.",
  design_preset_uses: "Which theme a store applied and the look it replaced (D176): a theme, page ids and CSS, and the staff account that did it.",
  shipping_carriers: "The store's own agreement and details with a carrier.",
  pim_links: "Which of a store's products came from which product in its PIM (D925): the PIM's id, the product and when it was last seen; never a shopper's data.",
  pim_connections: "A store's connection to its PIM (D925): the PIM's API host, an encrypted API key and its last characters, the chosen channel's name, the field mapping and the staff account that connected it; never a shopper's data.",
  tripletex_connections: "A store's connection to its Tripletex company (D453): the company's name and organisation number, an encrypted token, the store's account and VAT code choices and the staff account that changed them; never a shopper's data.",
  tripletex_sync: "What was sent to Tripletex (D453): ids, states, amounts and error codes of documents and customer cards; never a name, an address or a token.",
  fiken_connections: "A store's connection to its Fiken company (D460): the company's name, slug and organisation number, an encrypted grant (access and refresh token), the store's account and VAT type choices and the staff account that changed them; never a shopper's data.",
  deal_links: "What a deal is linked to (D464): the ids of an order, a draft order or a client assignment of the store, and who linked it; the person is the deal's and the order's own.",
  deal_pipelines: "A store's sales pipelines (D464): their names are the store's own words, no person's.",
  deal_stages: "A pipeline's stages (D464): names, order and probabilities, the store's own words.",
  projects: "A store's projects (D903): names, descriptions, status, health, next action and target date, written by staff about the store's own work, and the staff account that made one; never a shopper's data.",
  project_statuses: "A project's stages (D903): names, colours and order, the store's own words.",
  course_lessons: "A store's lessons (D995): their titles, text and video addresses, written by staff to teach; never a shopper's data.",
  course_sections: "A course's sections (D1015): headings over its lessons and their order, written by staff; never a shopper's data.",
  checklist_statuses: "A checklist's statuses (D903): names, colours and order, the store's own words.",
  project_labels: "A store's categories and tags for tasks (D903 P4.6): names, colours and order, the store's own words.",
  checklist_item_comments: "The team's comments on a task (D903 P4.4): staff writing about the store's own work. " + OWN,
  checklist_item_status_notes: "A task's status updates (D1037): one sentence each by staff on where the store's own work stands. " + OWN,
  contract_codes: "The codes a contract's signer proves their email with (D695): a hash, its tries and its expiry, tied to the signer; no person's data of its own.",
  contract_seals: "Kaizena Flow's own seal for signed contracts (D695): a certificate and its encrypted key; no person's data.",
  contract_templates: "A store's contract templates (D695): its own words, fields and signature boxes, written by staff; no person's data.",
  deal_moves: "A deal's history (D464): the stage and status it moved to, when and by which staff account; the person is the deal's own.",
  plan_moves: "How a store's plan with Kaizena Flow moved (D470): when, the plan, the mode, the currency and what it paid a month before and after; no person.",
  house_site_copies: "Kaizena Flow's site copied into its own store (D469): which copy each of the platform's own pages, menus and parts became, by ids.",
  house_customer_links:
    "Kaizena Flow's own customers (D467): which customer of its own store is an owner's account or an access request, and the deal the request opened, by ids; the person is the customer's own.",
  einvoice_sends:
    "Which documents went to their buyer as e-invoices through the Peppol network (D463): the document's type and id, the state, our own key for a problem, the access point's name and message id, and times; the buyer is the document's own and never copied here.",
  peppol_receivers:
    "What the Peppol network's public register says a business receives (D463): its participant value (the scheme and its organisation number) and whether it takes invoices and credit notes, shared by every store; a business's public identifier, never tied to a person or a store, and refreshed after a day.",
    fiken_sync: "What was sent to Fiken (D460): ids, sale numbers, states, amounts and error codes of documents and customer contacts; never a name, an address or a token.",
  shipping_settings: "The store's own shipping setup (D237): a default weight.",
  shipping_profiles: "The store's own shipping setup (D237): a profile's name.",
  shipping_zones: "The store's own shipping setup (D237): a zone's name and the postal codes and prefixes it covers, which are the store's areas, not a person's address.",
  shipping_methods: "The store's own shipping setup (D237): a method's names, transit time and amounts.",
  shipping_method_rates: "The store's own shipping setup (D237): tiers and amounts.",
  pickup_options: "The store's own shipping setup (D237): collecting at one of its places, a price and the store's instructions.",
  local_delivery_areas: "The store's own shipping setup (D237): an area's names, postal codes or radius, amounts and the store's delivery information.",
  postal_points: "Public reference data of postal-code centres (GeoNames, D237): positions of postal codes, never of a person.",
  shipping_vat_rules: "A country's shipping VAT rule and a note.",
  store_themes: "A saved design theme's name.",
  terms: "A category or tag's name.",
  ui_translations: "Interface text in a language.",
  product_safety_rules: "Reference data (D452): what the GPSR asks per destination country, with its legal basis, source and a note.",
  vat_rates: "A country's VAT rate and a note about its source.",
  duty_rates: "The platform's duty rates per country and HS heading (D343), each with its source address and a note about it: reference data, no person.",
};

export type EmailClass = "shopper" | "staff" | "security" | "evidence";

/**
 * Every kind passed to `sendEmail()` (the scan test in `personal-data.scan.test.ts` fails for one that is not here). `shopper`: sent to the person
 * and blanked by erasure; `staff`: sent to the store's people or owners (blanked when linked to the person's orders); `security`: sign-in codes,
 * links, resets and invitations, blanked after 7 days; `evidence`: kept until the order's retention ends (the withdrawal acknowledgement on a
 * durable medium, D153).
 */
export const EMAIL_KINDS: Record<string, EmailClass> = {
  // To the shopper
  "order.confirmation": "shopper",
  "draft.pay_link": "shopper",
  /** Contracts for signing (D695): the link to sign, a reminder, and the signed contract with its PDF, to the signer. */
  "contract.to_sign": "shopper",
  "contract.reminder": "shopper",
  "contract.signed": "shopper",
  /** A request for a quote (D431): its receipt to the address the shopper typed, and the store's reply when it declines. */
  "quote.received": "shopper",
  "quote.declined": "shopper",
  "order.changed": "shopper",
  "subscription.renewed": "shopper",
  "invoice.issued": "shopper",
  "credit_note.issued": "shopper",
  "affiliate.reward": "shopper",
  "bonus.expiry_reminder": "shopper",
  "form.confirm": "shopper",
  "form.welcome_code": "shopper",
  /** The link that confirms a marketing sign-up from checkout or My account (D295), to the address that asked. */
  "marketing.confirm": "shopper",
  "marketing.broadcast": "shopper",
  "marketing.broadcast.test": "staff",
  "marketing.automation": "shopper",
  "marketing.review_request": "shopper",
  "marketing.automation.test": "staff",
  /** A back-in-stock request's confirmation link, and the one email when the variant is back (D298). */
  "stock.confirm": "shopper",
  "stock.back_in_stock": "shopper",
  /** A gift card's code (D300), to the person it is for or the buyer, and the buyer's copy without the code when it went to someone else. */
  "gift_card.issued": "shopper",
  "gift_card.on_its_way": "shopper",
  "account.welcome": "shopper",
  "company.joined": "shopper",
  "company.ended": "shopper",
  "auction.outbid": "shopper",
  "auction.pay": "shopper",
  "auction.bid_taken_out": "shopper",
  "auction.restarted": "shopper",
  "delivery.started": "shopper",
  "delivery.prepared": "shopper",
  "delivery.card_failed": "shopper",
  "store.message": "shopper",
  "cart_reminder": "shopper",
  /** The email the morning a course's lesson opens (D1016), to the learner who started it. */
  "course.opening": "shopper",
  "cart_reminder.test": "staff",
  "privacy.erased": "shopper",
  "privacy.extended": "shopper",
  "privacy.refused": "shopper",
  "support.reply": "shopper",
  "support.request_done": "shopper",
  "support.request_confirm": "shopper",
  // Pickup and local delivery (D237)
  "order.ready_for_pickup": "shopper",
  "order.out_for_delivery": "shopper",
  // Order and return notifications (D238): kinds passed to orderNotice() and returnMail() as an argument, and the carrier-event emails.
  "order.sent": "shopper",
  // What a drop-shipping supplier is asked to send (D551): the customer's name and delivery address go to the supplier, a recipient the privacy
  // notice names; blanked with the person's other emails.
  "supplier.order": "shopper",
  "supplier.reminder": "shopper",
  "order.refunded": "shopper",
  "order.cancelled": "shopper",
  // Payment terms (D293): the reminder before the due day and the notice after it, to the order's own address.
  "order.payment_due": "shopper",
  "order.payment_overdue": "shopper",
  // Company approvals (D321 C.2): to the company's approvers and to the buyer, at their own accounts' addresses.
  "company.approval_waiting": "shopper",
  "company.approval_decided": "shopper",
  "order.parcel_out_for_delivery": "shopper",
  "order.parcel_delivered": "shopper",
  // An update the store sends about an order (D635): a delay or a parcel in trouble, in the store's fixed words, to the order's own address.
  "order.update": "shopper",
  "return.approved": "shopper",
  "return.declined": "shopper",
  "return.received": "shopper",
  "return.refunded": "shopper",
  // Exchanges and return labels (wave 3, D239, docs/wave-3-exchanges.md 2.5): to the order's own address only.
  "return.exchange_proposed": "shopper",
  "return.exchange_to_pay": "shopper",
  "return.exchanged": "shopper",
  "return.exchange_lapsed": "shopper",
  "return.label_ready": "shopper",
  // Security: short-lived
  "account.code": "security",
  "account.reset": "security",
  "company.invite": "security",
  /** The code a contract's signer proves their email with (D695): never kept in the log's copy. */
  "contract.code": "security",
  // Evidence (kept with the order)
  "return.acknowledgement": "evidence",
  // To the store's people or the owners
  "booking.staff": "staff",
  /** A contract waiting for the store's signature, and one a customer declined (D695). */
  "contract.store_turn": "staff",
  "contract.declined": "staff",
  "form.message": "staff",
  "form.subscription": "staff",
  "return.overdue": "staff",
  /** The customer asked for an exchange on a return (D239): the order and return numbers and a link, never the wish's words. */
  "return.exchange_wished": "staff",
  "stock.low": "staff",
  "supplier.problem": "staff",
  "supplier.late": "staff",
  /** A purchase order to a supplier (`docs/100-day-challenge.md` C3): goods, units and costs for a business, never a person's details. */
  "supplier.purchase_order": "staff",
  "experiment.guardrail": "staff",
  "marketing.paused": "staff",
  /** An A/B test has an answer (D662): the test's name, what it tested and its verdict in words, never a visitor. */
  "experiment.answered": "staff",
  "integration.endpoint_off": "staff",
  /** A follow-up the AI manager was asked for ran (PSI AGT-04): the person's own task and a link, never the answer. */
  "assistant.follow_up": "staff",
  /** The autopilot's daily digest and weekly report (D309): counts, the plans' step titles and the store's figures, never a customer. */
  "autopilot.digest": "staff",
  "autopilot.weekly": "staff",
  "autopilot.monthly": "staff",
  /** The social media adviser's weekly review (D870 S1.5): the store's post figures and the adviser's words, never a customer. */
  "social.weekly": "staff",
  /** The autopilot's own AI budget near (80 %) or spent (PSI AST-07): the store's name and the dollar figures, never a customer. */
  "autopilot.budget_near": "staff",
  "autopilot.budget_reached": "staff",
  "store.status": "staff",
  // Usage and limits (D314): to a store's owners when it nears or reaches a limit; to platform admins before a very busy time.
  "usage.near": "staff",
  "usage.reached": "staff",
  "capacity.upcoming": "staff",
  "referral.store_opened": "staff",
  // To someone who asked to open a store (D312 P6)
  "domain.registered": "staff",
  "domain.renewal_unpaid": "staff",
  "domain.renewal_stopping": "staff",
  "platform.access_received": "staff",
  // The platform's morning briefing (D513), to its owners and its finance role.
  "platform.briefing": "staff",
  // A platform workflow's email (D516), to the platform's owners.
  "platform.workflow": "staff",
  "platform.owner_journey": "staff",
  // Notices of illegal content (DSA, D411): the sender's receipt and decision go to a member of the public; the alert and the statement of
  // reasons go to Kaizena Flow's admins and the store's owners.
  "platform.content_report_received": "shopper",
  "platform.content_report_decided": "shopper",
  "platform.content_report_new": "staff",
  "platform.content_report_flood": "staff",
  "platform.content_report_urgent": "staff",
  "platform.content_report_restricted": "staff",
  // An app's listing decided by Kaizena Flow's review (D441 D3), to its developer.
  "platform.app_listing_decided": "staff",
  "platform.access_approved": "staff",
  // Added to a team (D907): to the person added, who works there.
  "platform.team_invite": "staff",
  "staff.team_invite": "staff",
  "platform.access_declined": "staff",
  "platform.access_confirm": "staff",
  "platform.status_confirm": "staff",
  "platform.status_incident": "staff",
  "platform.status_alert": "staff",
  "platform.job_failing": "staff",
  "platform.watchdog": "staff",
  /** The incident log's daily summary (D895), to platform admins: titles and counts of the platform's own problems, never a customer. */
  "platform.incident_digest": "staff",
  /** What holds a challenge store up (`docs/100-day-challenge.md` A6), to platform admins: the store's name, the kind and a count, never a customer. */
  "platform.challenge_stall": "staff",
  "referral.credit_applied": "staff",
  /** An owner told their stores now share one plan (D748 E4): the plan's name and the stores' names. */
  "billing.account_moved": "staff",
  "billing.extension_trial_ending": "staff",
  "plan_reminder": "staff",
  "plan_reminder.test": "staff",
  "privacy.owners_notice": "staff",
  "privacy.due": "staff",
  "privacy.overdue": "staff",
  "data_job.ready": "staff",
  "support.waiting": "staff",
  /** A task's person told it is theirs (D904 P8.3d): the tasks' titles and lists and who gave them, to a member of the store's team. */
  "staff.task_assigned": "staff",
  /** A reminder on a task or a list (D903 P4.3): the task's or list's title and when it is due, to a member of the store's team. */
  "staff.task_reminder": "staff",
  // Staff alerts and tests (D238): never a shopper's name, email, phone or address (docs/wave-3-notifications.md 4.8).
  "notification.test": "staff",
  "staff.new_order": "staff",
  "staff.return_requested": "staff",
  /** A shopper asked for a quote (D431): the draft's number and lines, never who asked. */
  "staff.quote_requested": "staff",
  /** A dispute opened, and its deadline near (D288): the order's number, the amount and Stripe's reason, never who the customer is. */
  "staff.dispute": "staff",
  "staff.dispute_due": "staff",
  /** A held card's deadline is near (D289): the order's number and amount, never who the customer is. */
  "staff.capture_due": "staff",
  "staff.payment_overdue": "staff",
  "staff.accounting": "staff",
  "staff.summary": "staff",
  /** Analytics alerts to the staff chosen for them (D348): the alerts' words and figures and a link each, never a customer. */
  "staff.analytics_alerts": "staff",
  /** A saved report emailed on its schedule (D395): the report's figures, names of products and countries; never a customer. */
  "staff.report": "staff",
  "staff.test": "staff",
  "automation.notify": "staff",
  // To a Work client (the owner's own bookkeeping)
  "work.invoice": "staff",
  "work.credit_note": "staff",
  "work.reminder": "staff",
  // Told once that the account was linked to Kaizen Life (D511), to the account's own address, as the security notices are.
  "kaizen_life.linked": "staff",
};

/** Kinds built from a prefix and a changing part (`subscription.${change}`, `security.${event}`, `booking.staff_${change}`). */
export const EMAIL_KIND_PREFIXES: Record<string, EmailClass> = {
  "subscription.": "shopper",
  "security.": "staff",
  "booking.staff_": "staff",
};

export function emailClassOf(kind: string): EmailClass | null {
  if (kind in EMAIL_KINDS) return EMAIL_KINDS[kind];
  const prefix = Object.keys(EMAIL_KIND_PREFIXES)
    .filter((p) => kind.startsWith(p))
    .sort((a, b) => b.length - a.length)[0];
  return prefix ? EMAIL_KIND_PREFIXES[prefix] : null;
}

/** The kinds kept with their order until its retention ends (a test holds this to exactly `return.acknowledgement`). */
export const EVIDENCE_EMAIL_KINDS: readonly string[] = Object.entries(EMAIL_KINDS)
  .filter(([, c]) => c === "evidence")
  .map(([k]) => k);

// ---------------------------------------------------------------------------
// The detectors: what makes a table "look personal" (docs/wave-1g-gdpr.md 3.5).
// ---------------------------------------------------------------------------

/** A, by column name: exactly these, or ending in `_email`, `_phone`, `_address`, or starting with `email_`, `phone_`, `address_`. */
export const DETECTOR_A_COLUMNS: readonly string[] = [
  "customer_id", "email", "phone", "address", "name", "legal_name", "contact_name", "first_name", "last_name", "full_name",
  "ip", "ip_address", "user_agent", "visitor", "to_address", "recipients",
  "postal_code", "postcode", "zip", "zip_code", "birth_date", "date_of_birth", "dob", "birthday",
];
/** `_name` is here because a person's name hides in `author_name`, `reviewer_name`, `recipient_name`, `customer_name`; `NOT_A_PERSON_NAME` lists the columns that end so and are not one. */
export const DETECTOR_A_SUFFIXES: readonly string[] = ["_email", "_phone", "_address", "_name"];
/** Columns ending in `_name` that name a thing (a file, a field, a plan, a carrier), never a person. A new one is added here on purpose, with the table's entry. */
export const NOT_A_PERSON_NAME: readonly string[] = ["file_name"];
export const DETECTOR_A_PREFIXES: readonly string[] = ["email_", "phone_", "address_"];
/** B, by anchor: a foreign key to one of the tables that identify a person (`accounts` is not one: ~80 tables point at it with `created_by`). */
export const DETECTOR_B_ANCHORS: readonly string[] = [
  "customers", "orders", "carts", "subscriptions", "standing_orders", "returns", "withdrawal_requests", "invoices", "credit_notes", "bookings", "wishlists", "hosts",
];
/** C, by free text and payload: where personal data hides in a `jsonb` or a note. */
export const DETECTOR_C_COLUMNS: readonly string[] = [
  "payload", "snapshot", "details", "changes", "query", "filters", "choices", "response", "body", "html", "text", "content", "note", "notes", "reason_note", "message", "data", "lines",
];

export type Detector = "A" | "B" | "C";

export function matchedByColumns(columns: readonly string[]): Detector[] {
  const out: Detector[] = [];
  if (
    columns.some(
      (c) =>
        DETECTOR_A_COLUMNS.includes(c) ||
        DETECTOR_A_SUFFIXES.some((s) => c.endsWith(s) && !NOT_A_PERSON_NAME.includes(c)) ||
        DETECTOR_A_PREFIXES.some((p) => c.startsWith(p)),
    )
  )
    out.push("A");
  if (columns.some((c) => DETECTOR_C_COLUMNS.includes(c))) out.push("C");
  return out;
}

/** All detectors a table matches, given its column names and the tables its foreign keys point at. */
export function detectorsOf(columns: readonly string[], referencedTables: readonly string[]): Detector[] {
  const out = matchedByColumns(columns);
  if (referencedTables.some((t) => DETECTOR_B_ANCHORS.includes(t))) out.push("B");
  return out.sort();
}

export type RegisterProblem = { table: string; problem: string };

/** What is wrong with the register as it stands against a schema (`tables`: name to its columns and the detectors it matched). Empty when complete. */
export function registerProblems(tables: Record<string, { columns: string[]; detectors: Detector[] }>): RegisterProblem[] {
  const out: RegisterProblem[] = [];
  const registered = new Map<string, number>();
  for (const e of PERSONAL_DATA) registered.set(e.table, (registered.get(e.table) ?? 0) + 1);
  for (const [name, info] of Object.entries(tables)) {
    const inRegister = registered.get(name) ?? 0;
    const inNot = name in NOT_PERSONAL;
    if (info.detectors.length > 0 && inRegister === 0 && !inNot) {
      out.push({ table: name, problem: `matched detector ${info.detectors.join("+")} (${info.columns.join(", ")}) and is in neither PERSONAL_DATA nor NOT_PERSONAL` });
    }
    if (inRegister > 0 && inNot) out.push({ table: name, problem: "is in both PERSONAL_DATA and NOT_PERSONAL" });
  }
  for (const [name, count] of registered) {
    if (count > 1) out.push({ table: name, problem: "has more than one entry in PERSONAL_DATA" });
    if (!name.startsWith("storage:") && !(name in tables)) out.push({ table: name, problem: "is in PERSONAL_DATA but is not a table of the commerce schema" });
  }
  for (const name of Object.keys(NOT_PERSONAL)) {
    if (!(name in tables)) out.push({ table: name, problem: "is in NOT_PERSONAL but is not a table of the commerce schema" });
  }
  for (const e of PERSONAL_DATA) {
    const info = tables[e.table];
    if (info) {
      for (const col of e.personal) {
        const base = col.split(".")[0];
        if (!info.columns.includes(base)) out.push({ table: e.table, problem: `lists personal column ${col}, which does not exist` });
      }
    }
  }
  return out;
}
