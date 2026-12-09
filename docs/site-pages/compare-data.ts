// The facts the comparison pages share (site-map.md, *The pages*: Compare platforms and Flow or Shopify, WooCommerce, Wix, Squarespace),
// so the hub's short EU table and the four pages say the same thing. Every line is a pair, English and Norwegian (`T`), resolved by the
// page's own `L`.
//
// Kaizena Flow's lines are the Flow column of the old comparisons (docs/comparison-evidence/pages/compare.test.ts, `LINES`), each a Full
// row of docs/parity/rows or the built part of a Partial one, shortened; their rows are named beside them. The other platforms' lines come
// only from the dated evidence (docs/comparison-evidence/{shopify,woocommerce,wix,squarespace}.md and pages/data/*.json): their own help
// pages, read on 4 and 5 November 2026, five weeks before these pages were made; the evidence's cautions are kept (a Wix *not possible*
// rests on its own feature-request page; WooCommerce and Wix *through a plugin* or *an app* name third-party listings, never *X can't*;
// Squarespace's three *can't* sentences are its own). A topic the evidence leaves open has no line. No competitor's price is given.
export type T = readonly [en: string, nb: string];

/** The lines a comparison can have, in the order the tables show them. */
export type Key = "vat" | "invoices" | "omnibus" | "withdrawal" | "vies" | "gpsr" | "bookings" | "subscriptions" | "b2b" | "stores" | "reviews" | "preorders" | "email" | "ai" | "mobilepay";
export const KEYS: Key[] = ["vat", "invoices", "omnibus", "withdrawal", "vies", "gpsr", "bookings", "subscriptions", "b2b", "stores", "reviews", "preorders", "email", "ai", "mobilepay"];
/** The six the EU asks of every shop selling to its consumers: the hub's short table. */
export const EU: Key[] = ["vat", "invoices", "omnibus", "withdrawal", "vies", "gpsr"];

/** Each line's name, and what Kaizena Flow does, with the row it rests on. */
export const FLOW: Record<Key, { label: T; flow: T; short: T }> = {
  // checkout.oss-and-ioss-support (D157, D161)
  vat: { label: ["EU VAT, OSS and IOSS", "EU-mva., OSS og IOSS"], flow: ["{{check}} Built in, with OSS and IOSS figures", "{{check}} Innebygd, med tall for OSS og IOSS"], short: ["{{check}} Built in", "{{check}} Innebygd"] },
  // international.legal-invoices-and-credit-notes-for-orders (D159)
  invoices: { label: ["Invoices and credit notes", "Fakturaer og kreditnotaer"], flow: ["{{check}} Built in, in one gap-free series", "{{check}} Innebygd, i én sammenhengende serie"], short: ["{{check}} Built in", "{{check}} Innebygd"] },
  // customers.omnibus-30-day-lowest-price-reference (`prior_30d_minor`, commerce.current_prices)
  omnibus: { label: ["The 30-day price on a sale", "30-dagersprisen ved salg"], flow: ["{{check}} Built in, shown on a real reduction", "{{check}} Innebygd, vist ved en ekte reduksjon"], short: ["{{check}} Built in", "{{check}} Innebygd"] },
  // international.eu-withdrawal-function-and-self-service-returns, .withdrawal-exclusions-and-digital-waiver
  withdrawal: { label: ["Withdrawal, with exclusions", "Angrerett, med unntak"], flow: ["{{check}} Built in, with the 14-day clock", "{{check}} Innebygd, med 14-dagersfristen"], short: ["{{check}} Built in", "{{check}} Innebygd"] },
  // checkout.b2b-vat-id-reverse-charge-exemption (D157)
  vies: { label: ["A business's VAT number checked", "En bedrifts mva.-nummer sjekket"], flow: ["{{check}} Built in, with the EU's VIES", "{{check}} Innebygd, med EUs VIES"], short: ["{{check}} Built in", "{{check}} Innebygd"] },
  // international.gpsr-safety-information
  gpsr: { label: ["Product safety details (GPSR)", "Produktsikkerhet (GPSR)"], flow: ["{{check}} Built in, on the product page", "{{check}} Innebygd, på produktsiden"], short: ["{{check}} Built in", "{{check}} Innebygd"] },
  // platform.bookings-appointments-rentals
  bookings: { label: ["Appointments, stays and rentals", "Timeavtaler, opphold og utleie"], flow: ["{{check}} Built in, in the same checkout", "{{check}} Innebygd, i samme kasse"], short: ["", ""] },
  // catalogue.selling-plans-and-subscriptions
  subscriptions: { label: ["Subscriptions", "Abonnementer"], flow: ["{{check}} Built in; customers pause and skip", "{{check}} Innebygd; kundene pauser og hopper over"], short: ["", ""] },
  // catalogue.b2b-company-accounts, .b2b-catalogs-and-price-lists, checkout.b2b-payment-terms
  b2b: { label: ["Company accounts and price lists", "Bedriftskontoer og prislister"], flow: ["{{check}} Built in, with payment terms", "{{check}} Innebygd, med betalingsbetingelser"], short: ["", ""] },
  // platform.multi-store-management (plan limits)
  stores: { label: ["Several stores, one owner", "Flere butikker, én eier"], flow: ["{{check}} From the Grow plan", "{{check}} Fra Grow-planen"], short: ["", ""] },
  // customers.product-reviews-and-ugc (D301: verified only for a buyer of an order line)
  reviews: { label: ["Product reviews", "Produktanmeldelser"], flow: ["{{check}} Built in, verified for real buyers", "{{check}} Innebygd, verifisert for ekte kjøpere"], short: ["", ""] },
  // catalogue.pre-orders
  preorders: { label: ["Pre-orders", "Forhåndsbestillinger"], flow: ["{{check}} Built in, with an optional deposit", "{{check}} Innebygd, med valgfritt depositum"], short: ["", ""] },
  // customers.email-marketing-broadcasts-and-lifecycle-automations
  email: { label: ["Email campaigns", "E-postkampanjer"], flow: ["{{check}} Built in, to people who said yes", "{{check}} Innebygd, til dem som sa ja"], short: ["", ""] },
  // D94, D104, D105 (text or voice), D309 (what always waits, `NEVER_AUTOMATIC`)
  ai: { label: ["An AI assistant in the admin", "En KI-assistent i adminpanelet"], flow: ["{{check}} The AI manager, by text or voice", "{{check}} KI-sjefen, med tekst eller stemme"], short: ["", ""] },
  // checkout.mobilepay
  mobilepay: { label: ["MobilePay at checkout", "MobilePay i kassen"], flow: ["{{check}} Built in, for Denmark and Finland", "{{check}} Innebygd, for Danmark og Finland"], short: ["", ""] },
};

/** A competitor's line: what its own page says (`text`), shortened for the hub's table (`short`), and where it was read. */
type Cell = { text: T; short?: T; url: string };
/** A part of Flow that differs, named with the feature page it links to. */
type Difference = { icon: string; name: T; line: T; href: string; link: T; url?: string };
type Fit = { icon: string; name: T; line: T; url: string };

export type Platform = {
  key: "shopify" | "woocommerce" | "wix" | "squarespace";
  name: string;
  slug: string;
  readOn: T;
  /** Whose pages were read: *Shopify's own help pages*. */
  pages: T;
  /** The hero's lead: choose Flow if, choose it if. */
  chooseFlow: T;
  chooseThem: T;
  /** The hub's card. */
  card: T;
  /** The comparison's lines, 8 to 10, in `KEYS` order; a line the evidence leaves open is not here. */
  rows: Key[];
  cells: Partial<Record<Key, Cell>>;
  /** The receipt: what a store would add to it for the EU's rules, each with what it takes, and the evidence it rests on. */
  receiptTitle: T;
  receipt: { item: T; takes: T; url: string }[];
  differences: Difference[];
  fits: Fit[];
};

export const FIX_URL = "mailto:support@kaizenaflow.com";

export const PLATFORMS: Platform[] = [
  {
    key: "shopify",
    name: "Shopify",
    slug: "compare/shopify",
    readOn: ["4 and 5 November 2026", "4. og 5. november 2026"],
    pages: ["Shopify's own help pages", "Shopifys egne hjelpesider"],
    chooseFlow: ["Choose Flow if you sell in the EU and want its rules, more ways to sell and an AI manager built in.", "Velg Flow hvis du selger i EU og vil ha reglene, flere måter å selge på og en KI-sjef innebygd."],
    chooseThem: ["Choose Shopify if you want its App Store, a till for your shop, or Shop Pay.", "Velg Shopify hvis du vil ha App Store, en kasse til butikklokalet, eller Shop Pay."],
    card: ["The EU's rules built in, or Shopify's App Store and tills.", "EUs regler innebygd, eller Shopifys App Store og kasser."],
    rows: ["vat", "invoices", "omnibus", "withdrawal", "vies", "subscriptions", "stores", "preorders", "ai", "mobilepay"],
    cells: {
      vat: { text: ["{{check}} Built in, with your OSS or IOSS registration", "{{check}} Innebygd, med din OSS- eller IOSS-registrering"], short: ["{{check}} Built in", "{{check}} Innebygd"], url: "https://help.shopify.com/en/manual/taxes/eu/eu-tax-reference" },
      invoices: { text: ["VAT invoices with Shopify Tax; credit notes through an app", "Mva.-fakturaer med Shopify Tax; kreditnotaer med en app"], short: ["Credit notes: an app", "Kreditnota: en app"], url: "https://help.shopify.com/en/manual/taxes/shopify-tax/vat-invoices" },
      omnibus: { text: ["Typed in by hand, says its help centre; or an app", "Skrives inn for hånd, sier hjelpesenteret; eller en app"], short: ["By hand, or an app", "For hånd, eller en app"], url: "https://help.shopify.com/en/manual/compliance/legal/pricing-indication-directive" },
      withdrawal: { text: ["Cancelling from the customer account; a withdrawal form through an app", "Avbestilling fra kundekontoen; et angreskjema med en app"], short: ["Form: an app", "Skjema: en app"], url: "https://help.shopify.com/en/manual/compliance/legal/eu-right-of-withdrawal" },
      vies: { text: ["{{check}} With Shopify Tax, but not in B2B checkouts", "{{check}} Med Shopify Tax, men ikke i B2B-kasser"], short: ["{{check}} Not in B2B checkouts", "{{check}} Ikke i B2B-kasser"], url: "https://help.shopify.com/en/manual/taxes/shopify-tax/vat-validate" },
      gpsr: { text: ["{{check}} In product fields you fill in", "{{check}} I produktfelt du fyller ut"], short: ["{{check}} Fields you fill in", "{{check}} Felt du fyller ut"], url: "https://help.shopify.com/en/manual/international/gpsr" },
      subscriptions: { text: ["Through Shopify's free Subscriptions app", "Med Shopifys gratis Subscriptions-app"], url: "https://help.shopify.com/en/manual/products/purchase-options/shopify-subscriptions" },
      stores: { text: ["{{check}} On any plan; more on Plus", "{{check}} På alle planer; mer på Plus"], url: "https://help.shopify.com/en/manual/your-account/manage-orgs-and-stores/manage-orgs/group-store" },
      preorders: { text: ["Needs an app, says its help centre", "Krever en app, sier hjelpesenteret"], url: "https://help.shopify.com/en/manual/products/purchase-options/pre-orders" },
      ai: { text: ["{{check}} Sidekick, on every plan; features vary", "{{check}} Sidekick, på alle planer; funksjonene varierer"], url: "https://help.shopify.com/en/manual/shopify-admin/productivity-tools/sidekick" },
      mobilepay: { text: ["{{check}} Through Shopify Payments", "{{check}} Gjennom Shopify Payments"], url: "https://help.shopify.com/en/manual/payments/shopify-payments/local-payment-methods" },
    },
    receiptTitle: ["Added to Shopify for the EU", "Lagt til Shopify for EU"],
    receipt: [
      { item: ["Credit notes", "Kreditnotaer"], takes: ["An app", "En app"], url: "https://help.shopify.com/en/manual/taxes/shopify-tax/vat-invoices" },
      { item: ["The 30-day price", "30-dagersprisen"], takes: ["By hand, or an app", "For hånd, eller en app"], url: "https://help.shopify.com/en/manual/compliance/legal/pricing-indication-directive" },
      { item: ["A withdrawal form", "Et angreskjema"], takes: ["An app", "En app"], url: "https://help.shopify.com/en/manual/compliance/legal/eu-right-of-withdrawal" },
      { item: ["VAT numbers in B2B checkouts", "Mva.-nummer i B2B-kasser"], takes: ["Not available today", "Ikke tilgjengelig i dag"], url: "https://help.shopify.com/en/manual/taxes/shopify-tax/vat-validate" },
    ],
    differences: [
      {
        icon: "shieldCheck",
        name: ["The EU's rules, built in", "EUs regler, innebygd"],
        line: ["Credit notes, the 30-day price and a withdrawal button, with no app to add.", "Kreditnotaer, 30-dagersprisen og en angreknapp, uten app å legge til."],
        href: "/languages-and-currencies",
        link: ["Selling across Europe", "Salg i hele Europa"],
      },
      {
        icon: "calendarDays",
        name: ["More ways to sell", "Flere måter å selge på"],
        line: ["Appointments, stays and rentals share one checkout with your products.", "Timeavtaler, opphold og utleie deler én kasse med produktene dine."],
        href: "/selling-appointments",
        link: ["Appointments", "Timeavtaler"],
      },
      {
        icon: "sparkles",
        name: ["An AI manager that asks", "En KI-sjef som spør"],
        line: ["It works across your store; refunds and emails to your whole list wait for your yes.", "Den jobber i hele butikken; refusjoner og e-post til hele listen venter på ditt ja."],
        href: "/store-manager",
        link: ["The AI manager", "KI-sjefen"],
      },
    ],
    fits: [
      { icon: "plug", name: ["The App Store", "App Store"], line: ["You want a ready-made app for everything: its App Store has over 16,000, says Shopify.", "Du vil ha en ferdig app til alt: App Store har over 16 000, sier Shopify."], url: "https://apps.shopify.com" },
      { icon: "store", name: ["Selling in person", "Salg i butikk"], line: ["You also sell in a shop of your own: in-person selling comes with every plan.", "Du selger også i eget butikklokale: salg i butikk følger med alle planer."], url: "https://www.shopify.com/pos/pricing" },
      { icon: "zap", name: ["Shop Pay", "Shop Pay"], line: ["You want Shop Pay's quick checkout and the Shop app's shoppers.", "Du vil ha Shop Pays raske kasse og kundene i Shop-appen."], url: "https://www.shopify.com/shop" },
    ],
  },
  {
    key: "woocommerce",
    name: "WooCommerce",
    slug: "compare/woocommerce",
    readOn: ["4 November 2026", "4. november 2026"],
    pages: ["WooCommerce's and WordPress's own pages", "WooCommerces og WordPress' egne sider"],
    chooseFlow: ["Choose Flow if you want the EU's rules built in, and your store hosted and kept up to date for you.", "Velg Flow hvis du vil ha EUs regler innebygd, og butikken driftet og oppdatert for deg."],
    chooseThem: ["Choose WooCommerce if you want open source on a server of your own, and the WordPress world around it.", "Velg WooCommerce hvis du vil ha åpen kildekode på egen server, og WordPress-verdenen rundt."],
    card: ["Built in and hosted for you, or open source on your own server.", "Innebygd og driftet for deg, eller åpen kildekode på egen server."],
    rows: ["vat", "invoices", "omnibus", "withdrawal", "vies", "bookings", "subscriptions", "stores", "reviews", "ai"],
    cells: {
      vat: { text: ["Rates by country; OSS and IOSS reports through a plugin", "Satser per land; OSS- og IOSS-rapporter med en utvidelse"], short: ["Reports: a plugin", "Rapporter: en utvidelse"], url: "https://woocommerce.com/document/setting-up-taxes-in-woocommerce/" },
      invoices: { text: ["Through a plugin; credit notes in its paid version", "Med en utvidelse; kreditnotaer i den betalte versjonen"], short: ["A plugin", "En utvidelse"], url: "https://wordpress.org/plugins/woocommerce-pdf-invoices-packing-slips/" },
      omnibus: { text: ["Through a plugin", "Med en utvidelse"], short: ["A plugin", "En utvidelse"], url: "https://wordpress.org/plugins/omnibus/" },
      withdrawal: { text: ["{{check}} A form in core since 11.1, off by default", "{{check}} Et skjema i kjernen siden 11.1, avslått som standard"], short: ["{{check}} Off by default", "{{check}} Avslått som standard"], url: "https://developer.woocommerce.com/2026/09/03/wc-11-1-release-notes/" },
      vies: { text: ["Through an extension by WooCommerce", "Med en utvidelse fra WooCommerce"], short: ["An extension", "En utvidelse"], url: "https://woocommerce.com/products/eu-vat-number/" },
      gpsr: { text: ["Through a plugin", "Med en utvidelse"], short: ["A plugin", "En utvidelse"], url: "https://wordpress.org/plugins/woocommerce-germanized/" },
      bookings: { text: ["Through an extension by WooCommerce", "Med en utvidelse fra WooCommerce"], url: "https://woocommerce.com/products/woocommerce-bookings/" },
      subscriptions: { text: ["Through an extension by WooCommerce", "Med en utvidelse fra WooCommerce"], url: "https://woocommerce.com/products/woocommerce-subscriptions/" },
      stores: { text: ["{{check}} Through WordPress Multisite", "{{check}} Gjennom WordPress Multisite"], url: "https://woocommerce.com/posts/woocommerce-multiple-stores/" },
      reviews: { text: ["{{check}} Built in, with moderation", "{{check}} Innebygd, med moderering"], url: "https://woocommerce.com/document/product-reviews/" },
      ai: { text: ["WooCommerce AI, in beta for U.S. stores in English", "WooCommerce AI, i beta for butikker i USA, på engelsk"], url: "https://woocommerce.com/products/woocommerce-ai/" },
    },
    receiptTitle: ["Added to WooCommerce for the EU", "Lagt til WooCommerce for EU"],
    receipt: [
      { item: ["Invoices and credit notes", "Fakturaer og kreditnotaer"], takes: ["A plugin", "En utvidelse"], url: "https://wordpress.org/plugins/woocommerce-pdf-invoices-packing-slips/" },
      { item: ["The 30-day price", "30-dagersprisen"], takes: ["A plugin", "En utvidelse"], url: "https://wordpress.org/plugins/omnibus/" },
      { item: ["Product safety details", "Produktsikkerhet"], takes: ["A plugin", "En utvidelse"], url: "https://wordpress.org/plugins/woocommerce-germanized/" },
      { item: ["OSS and IOSS reports", "OSS- og IOSS-rapporter"], takes: ["A plugin", "En utvidelse"], url: "https://wordpress.org/plugins/woocommerce-eu-vat-compliance/" },
      { item: ["VAT number checks", "Sjekk av mva.-nummer"], takes: ["An extension", "En utvidelse"], url: "https://woocommerce.com/products/eu-vat-number/" },
    ],
    differences: [
      {
        icon: "shieldCheck",
        name: ["Hosted and kept up to date", "Driftet og oppdatert"],
        // woocommerce.md: "routine maintenance and decisions are in the hands of the store owner".
        line: ["No server, updates or backups to look after; WooCommerce leaves those to you.", "Ingen server, oppdateringer eller sikkerhetskopier å passe på; WooCommerce overlater dem til deg."],
        href: "/get-started-fast",
        link: ["Get started", "Kom i gang"],
        url: "https://woocommerce.com/posts/open-source-ecommerce/",
      },
      {
        icon: "listChecks",
        name: ["The EU's rules, no plugins", "EUs regler, uten utvidelser"],
        line: ["Invoices, the 30-day price, product safety and VIES checks are part of Flow.", "Fakturaer, 30-dagersprisen, produktsikkerhet og VIES-sjekk er en del av Flow."],
        href: "/languages-and-currencies",
        link: ["Selling across Europe", "Salg i hele Europa"],
      },
      {
        icon: "plug",
        name: ["Keep WordPress if you like", "Behold WordPress om du vil"],
        line: ["Move only the store, and your WordPress pages show its products.", "Flytt bare butikken, så viser WordPress-sidene produktene."],
        href: "/move-your-store/move-from-woocommerce",
        link: ["Move from WooCommerce", "Flytt fra WooCommerce"],
      },
    ],
    fits: [
      { icon: "wrench", name: ["Open source", "Åpen kildekode"], line: ["You want open source on a server of your own choosing, and every part of it yours.", "Du vil ha åpen kildekode på en server du velger selv, og hver del av den din."], url: "https://wordpress.org/plugins/woocommerce/" },
      { icon: "globe", name: ["The WordPress world", "WordPress-verdenen"], line: ["You rely on the WordPress world: over 7 million active installations, says WordPress.org.", "Du bygger på WordPress-verdenen: over 7 millioner aktive installasjoner, sier WordPress.org."], url: "https://wordpress.org/plugins/woocommerce/" },
      { icon: "package", name: ["Nordic plugins", "Nordiske utvidelser"], line: ["You like the official plugins Nordic companies make for it, such as Vipps MobilePay and Posten Bring.", "Du liker de offisielle utvidelsene nordiske selskaper lager, som Vipps MobilePay og Posten Bring."], url: "https://wordpress.org/plugins/woo-vipps/" },
    ],
  },
  {
    key: "wix",
    name: "Wix",
    slug: "compare/wix",
    readOn: ["4 November 2026", "4. november 2026"],
    pages: ["Wix's own help centre", "Wix' eget hjelpesenter"],
    chooseFlow: ["Choose Flow if you sell across the EU or to businesses and want the rules built in.", "Velg Flow hvis du selger i hele EU eller til bedrifter og vil ha reglene innebygd."],
    chooseThem: ["Choose Wix if you want its booking and hotel tools, or sell on many channels from one store.", "Velg Wix hvis du vil ha booking- og hotellverktøyene, eller selger i mange kanaler fra én butikk."],
    card: ["The EU's rules and selling to businesses, or Wix's bookings and channels.", "EUs regler og salg til bedrifter, eller Wix' booking og kanaler."],
    rows: ["vat", "invoices", "omnibus", "withdrawal", "vies", "bookings", "subscriptions", "b2b", "preorders", "ai"],
    cells: {
      vat: { text: ["Tax by location; OSS and IOSS through an app", "Avgift etter sted; OSS og IOSS med en app"], short: ["OSS: an app", "OSS: en app"], url: "https://support.wix.com/en/article/wix-stores-setting-up-tax-9768352" },
      invoices: { text: ["{{check}} Invoices; a credit note is not possible, says its help centre", "{{check}} Fakturaer; kreditnota er ikke mulig, sier hjelpesenteret"], short: ["No credit notes", "Ingen kreditnota"], url: "https://support.wix.com/en/article/wix-invoices-request-creating-a-negative-balance-invoice-for-refundedreturned-products-or-services" },
      omnibus: { text: ["Not possible by itself, says its help centre; an app does it", "Ikke mulig av seg selv, sier hjelpesenteret; en app gjør det"], short: ["An app", "En app"], url: "https://support.wix.com/en/article/wix-stores-request-displaying-a-products-lowest-price-over-30-days" },
      withdrawal: { text: ["Built by the owner from a form, says its help centre; or an app", "Bygges av eieren med et skjema, sier hjelpesenteret; eller en app"], short: ["A form, or an app", "Et skjema, eller en app"], url: "https://support.wix.com/en/article/displaying-an-order-cancelation-button-on-your-site" },
      vies: { text: ["Through an app", "Med en app"], short: ["An app", "En app"], url: "https://support.wix.com/en/article/sales-tax-request-validating-vat-id-during-checkout" },
      gpsr: { text: ["Through an app", "Med en app"], short: ["An app", "En app"], url: "https://www.wix.com/app-market/e15ec2a7-774b-4b5d-8317-5ff9ce8cd838" },
      bookings: { text: ["{{check}} Built in: Wix Bookings and Wix Hotels", "{{check}} Innebygd: Wix Bookings og Wix Hotels"], url: "https://www.wix.com/booking" },
      subscriptions: { text: ["{{check}} Built in, for physical products", "{{check}} Innebygd, for fysiske produkter"], url: "https://support.wix.com/en/article/selling-product-subscriptions-in-wix-stores" },
      b2b: { text: ["Through an app", "Med en app"], url: "https://support.wix.com/en/article/wix-stores-selling-wholesale-with-sparklayer" },
      preorders: { text: ["{{check}} Built in, paid in full upfront", "{{check}} Innebygd, betalt fullt på forhånd"], url: "https://support.wix.com/en/article/wix-stores-setting-up-pre-orders" },
      ai: { text: ["{{check}} Aria and other AI agents; some use AI credits", "{{check}} Aria og andre KI-agenter; noen bruker KI-kreditter"], url: "https://support.wix.com/en/article/ai-tools-about-wixs-ai-agents" },
    },
    receiptTitle: ["Added to Wix for the EU", "Lagt til Wix for EU"],
    receipt: [
      { item: ["Credit notes", "Kreditnotaer"], takes: ["Not possible, says Wix", "Ikke mulig, sier Wix"], url: "https://support.wix.com/en/article/wix-invoices-request-creating-a-negative-balance-invoice-for-refundedreturned-products-or-services" },
      { item: ["The 30-day price", "30-dagersprisen"], takes: ["An app", "En app"], url: "https://support.wix.com/en/article/wix-stores-request-displaying-a-products-lowest-price-over-30-days" },
      { item: ["A withdrawal button", "En angreknapp"], takes: ["A form, or an app", "Et skjema, eller en app"], url: "https://support.wix.com/en/article/displaying-an-order-cancelation-button-on-your-site" },
      { item: ["Product safety details", "Produktsikkerhet"], takes: ["An app", "En app"], url: "https://www.wix.com/app-market/e15ec2a7-774b-4b5d-8317-5ff9ce8cd838" },
      { item: ["OSS and IOSS", "OSS og IOSS"], takes: ["An app", "En app"], url: "https://support.wix.com/en/article/wix-stores-setting-up-tax-9768352" },
      { item: ["VAT number checks", "Sjekk av mva.-nummer"], takes: ["An app", "En app"], url: "https://support.wix.com/en/article/sales-tax-request-validating-vat-id-during-checkout" },
    ],
    differences: [
      {
        icon: "shieldCheck",
        name: ["The EU's rules, built in", "EUs regler, innebygd"],
        line: ["Credit notes, the 30-day price and VIES checks, with no app to add.", "Kreditnotaer, 30-dagersprisen og VIES-sjekk, uten app å legge til."],
        href: "/languages-and-currencies",
        link: ["Selling across Europe", "Salg i hele Europa"],
      },
      {
        icon: "briefcase",
        name: ["Selling to businesses", "Salg til bedrifter"],
        line: ["Company accounts, price lists and payment terms, built in; Wix points to an app.", "Bedriftskontoer, prislister og betalingsbetingelser, innebygd; Wix viser til en app."],
        href: "/b2b-b2c",
        link: ["B2B and wholesale", "B2B og engros"],
      },
      {
        icon: "lock",
        name: ["Your data in Ireland", "Dataene dine i Irland"],
        // CLAUDE.md: Supabase eu-west-1 and Vercel dub1. wix.md T25: the Trust Center names data centres in the US and Ireland.
        line: ["Your store's database and servers are in Dublin. Wix's Trust Center names data centres in the US and Ireland.", "Butikkens database og servere er i Dublin. Wix' Trust Center oppgir datasentre i USA og Irland."],
        href: "/privacy",
        link: ["Privacy", "Personvern"],
        url: "https://www.wix.com/trust-center/faq",
      },
    ],
    fits: [
      { icon: "calendarDays", name: ["Bookings and hotels", "Booking og hotell"], line: ["You want Wix's own booking and hotel tools in the same product as your shop.", "Du vil ha Wix' egne booking- og hotellverktøy i samme produkt som butikken."], url: "https://www.wix.com/booking" },
      { icon: "globe", name: ["Many channels", "Mange kanaler"], line: ["You sell on many channels from the store, from Amazon and eBay to TikTok and Instagram.", "Du selger i mange kanaler fra butikken, fra Amazon og eBay til TikTok og Instagram."], url: "https://support.wix.com/en/article/wix-stores-wix-store-features" },
      { icon: "phone", name: ["AI on the phone", "KI på telefonen"], line: ["You want AI agents beyond the dashboard, such as one that answers your phone.", "Du vil ha KI-agenter utenfor kontrollpanelet, som en som svarer telefonen."], url: "https://support.wix.com/en/article/ai-tools-about-wixs-ai-agents" },
    ],
  },
  {
    key: "squarespace",
    name: "Squarespace",
    slug: "compare/squarespace",
    readOn: ["4 November 2026", "4. november 2026"],
    pages: ["Squarespace's own help centre", "Squarespaces eget hjelpesenter"],
    chooseFlow: ["Choose Flow if you sell appointments beside products, or to businesses across the EU.", "Velg Flow hvis du selger timeavtaler ved siden av produkter, eller til bedrifter i hele EU."],
    chooseThem: ["Choose Squarespace if design comes first and its automated EU VAT is all the tax help you need.", "Velg Squarespace hvis design kommer først og den automatiske EU-mva.-en er all avgiftshjelpen du trenger."],
    card: ["Appointments and businesses in one checkout, or design first.", "Timeavtaler og bedrifter i én kasse, eller design først."],
    rows: ["vat", "invoices", "withdrawal", "vies", "bookings", "subscriptions", "reviews", "preorders", "email", "ai"],
    cells: {
      vat: { text: ["{{check}} Automated EU VAT with OSS, from the Core plan", "{{check}} Automatisk EU-mva. med OSS, fra Core-planen"], short: ["{{check}} From Core", "{{check}} Fra Core"], url: "https://support.squarespace.com/hc/en-us/articles/360053592211" },
      invoices: { text: ["Order receipts can show your VAT number and the tax", "Ordrekvitteringer kan vise mva.-nummeret og avgiften"], short: ["Receipts with the VAT", "Kvitteringer med mva."], url: "https://support.squarespace.com/hc/en-us/articles/215074868" },
      withdrawal: { text: ["A form you set up and answer by hand, says its guide", "Et skjema du setter opp og besvarer for hånd, sier veiledningen"], short: ["A form, by hand", "Et skjema, for hånd"], url: "https://support.squarespace.com/hc/en-us/articles/46757991027213" },
      vies: { text: ["Customers can't be exempted from VAT, says its VAT guide", "Kunder kan ikke fritas for mva., sier mva.-veiledningen"], short: ["No exemption", "Ingen fritak"], url: "https://support.squarespace.com/hc/en-us/articles/215074868" },
      bookings: { text: ["Acuity Scheduling, a separate subscription", "Acuity Scheduling, et eget abonnement"], url: "https://support.squarespace.com/hc/en-us/articles/45175469686541" },
      subscriptions: { text: ["{{check}} Built in, with Squarespace Payments or Stripe", "{{check}} Innebygd, med Squarespace Payments eller Stripe"], url: "https://support.squarespace.com/hc/en-us/articles/360002012247" },
      reviews: { text: ["{{check}} Built in, on every plan", "{{check}} Innebygd, på alle planer"], url: "https://support.squarespace.com/hc/en-us/articles/4413194180365" },
      preorders: { text: ["No dedicated feature, says its help centre", "Ingen egen funksjon, sier hjelpesenteret"], url: "https://support.squarespace.com/hc/en-us/articles/360002116567" },
      email: { text: ["Email Campaigns, an add-on subscription", "Email Campaigns, et tilleggsabonnement"], url: "https://support.squarespace.com/hc/en-us/articles/360002077567" },
      ai: { text: ["{{check}} Clarkson AI chat, rolling out in waves", "{{check}} Clarkson KI-chat, rulles ut gradvis"], url: "https://support.squarespace.com/hc/en-us/articles/16282290976013" },
    },
    receiptTitle: ["Added to Squarespace", "Lagt til Squarespace"],
    receipt: [
      { item: ["A withdrawal function", "En angrefunksjon"], takes: ["A form, by hand", "Et skjema, for hånd"], url: "https://support.squarespace.com/hc/en-us/articles/46757991027213" },
      { item: ["Sales to businesses without VAT", "Salg til bedrifter uten mva."], takes: ["Not possible", "Ikke mulig"], url: "https://support.squarespace.com/hc/en-us/articles/215074868" },
      { item: ["Appointments", "Timeavtaler"], takes: ["A separate subscription", "Et eget abonnement"], url: "https://support.squarespace.com/hc/en-us/articles/45175469686541" },
      { item: ["Email campaigns", "E-postkampanjer"], takes: ["An add-on subscription", "Et tilleggsabonnement"], url: "https://support.squarespace.com/hc/en-us/articles/360002077567" },
    ],
    differences: [
      {
        icon: "calendarDays",
        name: ["Appointments in one checkout", "Timeavtaler i én kasse"],
        line: ["Appointments share the cart with your products; Squarespace uses Acuity, a separate subscription.", "Timeavtaler deler handlekurven med produktene; Squarespace bruker Acuity, et eget abonnement."],
        href: "/selling-appointments",
        link: ["Appointments", "Timeavtaler"],
      },
      {
        icon: "briefcase",
        name: ["Businesses buy without VAT", "Bedrifter kjøper uten mva."],
        line: ["Their VAT number is checked with VIES and VAT left off; Squarespace's VAT guide says customers can't be exempted.", "Mva.-nummeret sjekkes med VIES og mva. trekkes fra; Squarespaces mva.-veiledning sier at kunder ikke kan fritas."],
        href: "/b2b-b2c",
        link: ["B2B and wholesale", "B2B og engros"],
      },
      {
        icon: "lock",
        name: ["Your data in Ireland", "Dataene dine i Irland"],
        // CLAUDE.md: Supabase eu-west-1 and Vercel dub1. squarespace.md T25: its data page, edited 4 May 2023, names US data centres.
        line: ["Your store's database and servers are in Dublin. Squarespace's data page (May 2023) names data centres across the US.", "Butikkens database og servere er i Dublin. Squarespaces dataside (mai 2023) oppgir datasentre i hele USA."],
        href: "/privacy",
        link: ["Privacy", "Personvern"],
        url: "https://support.squarespace.com/hc/en-us/articles/115012540827",
      },
    ],
    fits: [
      { icon: "paintbrush", name: ["Design first", "Design først"], line: ["Design comes first for you: templates and drag-and-drop editing on every plan.", "Design kommer først for deg: maler og dra-og-slipp-redigering på alle planer."], url: "https://support.squarespace.com/hc/en-us/articles/29215717722637" },
      { icon: "percent", name: ["Automated EU VAT", "Automatisk EU-mva."], line: ["You want automated EU VAT with OSS worked out for you, from the Core plan.", "Du vil ha automatisk EU-mva. med OSS regnet ut for deg, fra Core-planen."], url: "https://support.squarespace.com/hc/en-us/articles/360053592211" },
      { icon: "calendarDays", name: ["Acuity Scheduling", "Acuity Scheduling"], line: ["You book with Acuity Scheduling: reminders, intake forms and deposits.", "Du booker med Acuity Scheduling: påminnelser, skjemaer og depositum."], url: "https://support.squarespace.com/hc/en-us/articles/45175469686541" },
    ],
  },
];

/** Kaizena Flow's fee per sale on its plans, read from production on 9 December 2026 (`commerce.plans.sale_fee_bps`: Basic 199, Plus 159). */
export const FEES = { lowest: "1.59%", highest: "1.99%", lowestNb: "1,59 %", highestNb: "1,99 %" };
