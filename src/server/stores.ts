import "server-only";

import { sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";

import { readDb } from "@/db/client";
import { storeZoneOf } from "@/lib/dates";
import { INTERNATIONAL, internationalName, type Market } from "@/lib/markets";
import { isAccountsMode, type AccountsMode } from "@/lib/customer-accounts";
import { isContactMode, type CheckoutContactSettings } from "@/lib/checkout-contact";
import { parseStoreAudience, type StoreAudience } from "@/lib/b2b";
import { effectiveAudience } from "@/lib/store-audience";
import type { StoreCurrency } from "@/lib/currency";
import type { Localization } from "@/lib/localization";
import { isTermsMode, type TermsMode } from "@/lib/checkout-terms";
import { isLegalRole, type LegalRole } from "@/lib/legal-roles";
import { isPageRole, type PageRole } from "@/lib/page-role-copy";
import { isStoreSlug, rememberSiteStore, rememberStoreHosts, storeHostsFrom, type StoreHosts } from "@/lib/paths";
import { type TrackingSettings } from "@/lib/cookie-consent";
import { parseTracking } from "@/lib/cookie-consent-schema";
import { type CustomCode } from "@/lib/custom-code";
import { parseCustomCode } from "@/lib/custom-code-schema";
import type { SiteFonts } from "@/lib/fonts-schema";
import { MENU_MAX_ITEMS, type AnyLinkKind, type AnyMenuLink, type BarIcon, type Menu, type StoreNavigation } from "@/lib/navigation";
import { parseMenuItems, parseNavigation } from "@/lib/navigation-schema";
import type { StoreSeo } from "@/lib/seo";
import { parseStoreSeo } from "@/lib/seo-schema";
import { returnPolicyOf, type ReturnPolicyFacts } from "@/lib/structured-data";
import { featureOn, normaliseFeatures, type FeatureId } from "@/lib/store-features";
import type { StoreTheme } from "@/lib/theme";
import { parseStoreTheme } from "@/lib/theme-schema";
import { rememberStoreAddress, type FrontDoor, type StoreAddress } from "@/lib/store-address";
import { localized, type LanguageSettings } from "@/lib/store-localized";
import { isPriceDecimals, type PriceDecimals } from "@/lib/money";
import { parseWordsByLocale, type WordsByLocale } from "@/lib/price-words";
import { isQuantityPicker, type QuantityPicker } from "@/lib/quantity-stepper";
import { storeTag } from "@/lib/cache-tags";

export type StoreStatus = "active" | "suspended" | "closed";

export type Store = {
  id: string;
  slug: string;
  name: string;
  status: StoreStatus;
  /** When the store was closed, as an ISO date (D171); null while it is not closed. */
  closedAt: string | null;
  isTemplate: boolean;
  /** A store template (D175, docs/store-templates.md): a preview that takes no orders and is never indexed. */
  starter: boolean;
  /** The page builder's sandbox (D457, docs/builder-sandbox.md): a visitor's private try of the builder, never a real business. */
  sandbox: boolean;
  /** Kaizena Flow's own store (D466, docs/platform-parity-plan.md): its site and customers; never billed, limited, closed or counted as a customer. */
  house: boolean;
  /** A standalone account's workspace (D748 E7): the extensions' data, no website or shop; never listed or served as a store. */
  workspace: boolean;
  /**
   * A demo store (D1045): set by a platform admin. Its own dashboard shows its figures, but the platform's figures, the owner's total
   * across stores and the AI manager's totals leave it out, and the AI manager is told its numbers are not a real business's.
   */
  demo: boolean;
  /**
   * Its pages are Kaizena Flow's own site now (D484): Kaizena Flow's own store while the switch is on. Its addresses are then on Kaizena
   * Flow's own host (`storeOrigin()`, remembered by `getStore()`).
   */
  onSite: boolean;
  /**
   * Its own active domains (P8), null for none: links to it are on its primary and its languages' and countries' own domains
   * (`storeOrigin()`, `marketUrl()`, remembered by `getStore()`; bloat review step 2.35). Optional only for stores made by hand in tests.
   */
  hosts?: StoreHosts[string] | null;
  setupCompletedAt: string | null;
  /** Stripe is switched on with keys for its mode, so shoppers can pay. */
  paymentsOn: boolean;
  /** Payments are in test mode: shoppers pay with Stripe's test cards, no real money. */
  paymentsTest: boolean;
  /** The business behind the store, shown to shoppers. */
  details: StoreDetails;
  /**
   * Who the store sells to (B2B) as shoppers see it: the owner's choice while Sell to businesses is on (D178), else consumers
   * (`effectiveAudience()`). Read this everywhere; `chosenAudience` is only for the settings that edit it.
   */
  audience: StoreAudience;
  /** The owner's own choice of audience (`stores.audience`), kept while Sell to businesses is off. */
  chosenAudience: StoreAudience;
  /** Selling to both: ask first-time visitors whether they buy privately or for a business. */
  businessPopup: boolean;
  /** On phones, open the slide-out cart once something is added to it (D64). */
  openCartOnAdd: boolean;
  /** The product's picture flies into the header's bag once added (D964, `fly-to-cart.ts`). */
  flyToCart: boolean;
  /**
   * Prices with or without decimals, the store's own choice (D429); a market may differ, so shoppers' amounts are written with the market's
   * `priceStyle`, never with this. The settings page edits it.
   */
  priceDecimals: PriceDecimals;
  /** The store's words before and after a product's price, by language (D429); the markets carry them with the main language. */
  priceWords: WordsByLocale;
  /** The quantity chooser on a product page (D430): − and + buttons, a number box alone, or none; a layout's buy part may differ. */
  quantityPicker: QuantityPicker;
  /** The store's return rules as search engines are told them (D153): the window, who pays return shipping, excluded goods. */
  returnPolicy: ReturnPolicyFacts;
  /** Cookieless visit counting for the analytics is on (D152); off until the owner switches it on. */
  visitCounting: boolean;
  /** Heatmaps and recordings of visits (D656, `docs/heatmaps-and-recordings.md`): each off until the owner switches it on. */
  heatmaps: boolean;
  recordings: boolean;
  /** The share of tabs recorded, in percent (10, 25, 50 or 100), and how much is masked in recordings. */
  recordingShare: number;
  recordingMask: "balanced" | "strict";
  /** Which companies visited (D890, `docs/analytics.md` "Companies"): off until the owner switches it on; Kaizena Flow's own store first. */
  companyRecognition: boolean;
  /**
   * Private mode is on (D339, `src/server/private-mode.ts`): visitors without the unlock pass see the landing page. Never for a store template
   * or demo store, whatever its column says. `privatePassword`: a password lets visitors in (the hash itself never leaves the server module).
   */
  privateMode: boolean;
  /** Shopping agents may use the store's public MCP endpoint (D353); never for a store template or demo store. */
  shoppingAgents: boolean;
  privatePassword: boolean;
  /**
   * The features the owner keeps switched on (D178, `src/lib/store-features.ts`): read what is *on* with `featureOn(store, id)`, which also asks
   * for what the feature needs (the shop above all).
   */
  features: FeatureId[];
  /** Appointments or stays and rentals are on (D65, D178: the feature `appointments` or `bookings`, with the shop). */
  bookingsOn: boolean;
  /** Subscription boxes are on (D102, D178: the feature `boxes`, with the shop). */
  deliveriesOn: boolean;
  /** Work: clients, assignments, time and invoices for consultants (D122). */
  workOn: boolean;
  /** The account that owns the store (D748 E1); null while nobody owns it. */
  organisationId: string | null;
  /**
   * The account's paid-extension facts as `commerce.store_extension_facts()` gives them (D748 E3), kept as read: what works is decided against
   * the clock by `storeExtensionsOn()` (`src/lib/extensions.ts`), so a trial ends on time though the store is cached. A writer of the
   * facts refreshes the account's stores' tags (`refreshExtensionFacts()`, `src/server/extensions.ts`).
   */
  extensionFacts: unknown;
  /** Where the store's times are, e.g. appointments' (D65). */
  timeZone: string;
  /** Hours before an appointment its reminder goes (D65); 0 sends none. */
  bookingReminderHours: number;
  /**
   * The countries offered (D178), each as it is shown by default: every active market while Several countries is on, else the store's own
   * alone. The store's own country (`homeMarket()`) is first. Read this everywhere a country is offered, listed or chosen.
   */
  markets: Market[];
  /** Every active market the owner keeps, the store's own first, offered or not (the Countries page, the facts of a switch). */
  keptMarkets: Market[];
  /** Every market the store has had, active or not: an order's after-sale links open in its own country, offered or not (D178). */
  allMarkets: Market[];
  /**
   * The languages and currencies it offers, whatever its countries (D109):
   * the languages (main first) products, pages and emails are written in, and
   * the currencies shoppers can choose with the rates they are converted at.
   */
  localization: Localization;
  /**
   * How the store's addresses are shaped (D181, `src/lib/store-address.ts`): without the country while it sells in one (`marketless`), with
   * the languages and currencies a short address may name. `marketPath()` reads it (through `storeAddress()`); null for a store with no country.
   */
  address: StoreAddress | null;
  /** The rates are kept up to date from the ECB's, and when they last were. */
  ratesAuto: boolean;
  ratesUpdatedAt: string | null;
  /** What the owner chose (the store's own, before the countries' are added): the settings page edits these. */
  chosenLocales: string[];
  chosenCurrencies: StoreCurrency[];
  /** How a visitor is first shown a language and whether its currency goes with it, as the owner chose (D479); what applies is in `localization`. */
  languageSettings: LanguageSettings;
  /** What the address opens while the store sells in several countries (D918): the country chooser, or its main country for everyone. */
  frontDoor: FrontDoor;
  /** Search and sharing settings. */
  seo: StoreSeo;
  /** Logo and menus for the storefront's header and footer (D30). */
  navigation: StoreNavigation;
  /** The store's menus (D85), and those its standard header (and phone menu) and footer show. */
  menus: Menu[];
  headerMenuId: string | null;
  footerMenuId: string | null;
  /** The store's own page shown as its front page (D54), or null for the product list. */
  frontPageId: string | null;
  /** The page shown as its All products page at /products (D83), or null for the standard list. */
  productsPageId: string | null;
  /** The pages chosen for the blog, the search page and the 404 page (D112), by role. */
  pageRoles: Partial<Record<PageRole, string>>;
  /** The pages chosen for the terms, privacy statement and the like (wave 1, 1e): linked roles, served at their own address. */
  legalPages: Partial<Record<LegalRole, string>>;
  /** What checkout says about the terms: a sentence with links, with a tick box, or nothing (wave 1, 1e). */
  termsAtCheckout: TermsMode;
  /** Whether shoppers may, must or cannot have an account (D365); read through `accountsMode()`. */
  customerAccounts: AccountsMode;
  /** Phone and a person's name at checkout (D357, `contactAsked()`): off, optional or required each. */
  checkoutContact: CheckoutContactSettings;
  /** Analytics and marketing tools, loaded only with the shopper's consent (D58). */
  tracking: TrackingSettings;
  /** The owner's own code for the head and body (D61), as saved; `liveCustomCode()` says whether it is added. */
  customCode: CustomCode;
  /** The owner's own CSS for every page of the storefront (D100), checked when saved. */
  customCss: string;
  /** The storefront's design (D60): colours, fonts and the rest, from a template. */
  theme: StoreTheme;
  /** The theme's heading and body fonts (D59), self-hosted. */
  fonts: SiteFonts;
};

export type StoreDetails = {
  legalName: string | null;
  organisationNumber: string | null;
  contactEmail: string | null;
  postalAddress: string | null;
  country: string | null;
};

export type Country = { code: string; name: string; currency: string; inEu: boolean };

export { storeTag } from "@/lib/cache-tags";
/** The tag of a store's address by its id (`storeSlugOf()`); a kept sandbox is the one time an address changes, and it marks this stale. */
export const storeIdTag = (storeId: string) => `store-id:${storeId}`;
export const TEMPLATE_TAG = "template-store";

import { refreshTag } from "./refresh";
import { platformModes } from "./stripe-keys";

type Row = Record<string, unknown>;

/**
 * Refreshes a store's cache tag by its id (PSI DATA-02): for a writer of `commerce.stores` that knows the store by its id alone. Call it after
 * the write's transaction has committed, so the page drawn again reads the new row.
 */
export async function refreshStoreById(storeId: string): Promise<void> {
  const slug = await storeSlugOf(storeId);
  if (slug) refreshTag(storeTag(slug));
}

/**
 * A store's address by its id, for code that knows the store by id (menus, jobs, saves). Cached a week under `storeIdTag(id)` (D1024): an
 * address changes only when a sandbox is kept, and `adoptRequestSandbox()` marks this tag stale then (`tag-writers.scan.test.ts`). Never
 * write this lookup by hand (`store-slug.scan.test.ts`); the support reads that also ask `store_is_active()` stay live.
 */
export async function storeSlugOf(storeId: string): Promise<string | null> {
  "use cache";
  cacheLife("tagged");
  cacheTag(storeIdTag(storeId));
  const [row] = await readDb().execute<Row>(sql`select slug from commerce.stores where id = ${storeId}::uuid`);
  return row ? String(row.slug) : null;
}

const text = (value: unknown): string | null =>
  value === null || value === undefined ? null : String(value);

/** A store and its active markets, by slug, or null. */
export async function getStore(slug: string): Promise<Store | null> {
  const store = isStoreSlug(slug) ? await loadStore(slug) : null;
  // Links to the store's pages are made without the country while it sells in one (D181): `marketPath()` reads what was read here.
  if (store) rememberStoreAddress(store.slug, store.address);
  // Kaizena Flow's own store while its site is served from it (D484): its addresses are on Kaizena Flow's own host.
  if (store) rememberSiteStore(store.slug, store.onSite);
  // Its own domains (P8): links to it are on them, no deployment holding them (bloat review step 2.35).
  if (store) rememberStoreHosts(store.slug, store.hosts ?? null);
  return store;
}

/**
 * Reads a store so links to it made after are shaped as its addresses are (D181): for jobs, webhooks and emails that read the store their own
 * way. A failure leaves the links with their country, which still work (the proxy moves them).
 */
export async function knowStoreAddress(slug: string): Promise<void> {
  await getStore(slug).catch(() => null);
}

async function loadStore(slug: string): Promise<Store | null> {
  "use cache";
  cacheLife("tagged");
  cacheTag(storeTag(slug));
  return readStore(slug);
}

/**
 * The store as it is in the database now, past the cache: for the AI manager's setup tools (D308), which change a store and read it again in the
 * same turn, where a refreshed tag still serves the store as it was until the refresh lands. Pages read `getStore()`.
 */
export async function currentStore(slug: string): Promise<Store | null> {
  return isStoreSlug(slug) ? readStore(slug) : null;
}

async function readStore(slug: string): Promise<Store | null> {
  const [row] = await readDb().execute<Row>(sql`
    select
      s.id, s.slug, s.name, s.status, s.closed_at, s.is_template, s.starter, s.sandbox, s.house, s.workspace, s.demo, s.setup_completed_at,
      (s.house and coalesce((select p.site_from_store from commerce.platform_settings p), false)) as on_site,
      (
        select coalesce(json_agg(json_build_object('hostname', d.hostname, 'primary', d.is_primary, 'language', d.language, 'market', lower(d.market)) order by d.hostname), '[]')
        from commerce.store_domains d where d.store_id = s.id and d.status = 'active'
      ) as domains,
      s.legal_name, s.organisation_number, s.contact_email, s.postal_address, s.country, s.seo, s.navigation, s.header_menu_id, s.footer_menu_id, s.front_page_id, s.products_page_id, s.tracking, s.custom_code, s.custom_css, s.theme,
      s.terms_at_checkout, s.customer_accounts, s.checkout_phone, s.checkout_name, s.audience, s.business_popup, s.open_cart_on_add, s.fly_to_cart, s.visit_counting, s.heatmaps, s.recordings, s.recording_share, s.recording_mask, s.company_recognition, s.private_mode, s.shopping_agents, s.private_password is not null as private_password, s.modules, s.features, s.time_zone, s.booking_reminder_hours,
      s.organisation_id, commerce.store_extension_facts(s.id) as extension_facts,
      s.price_decimals, s.price_words, s.quantity_picker,
      s.locales, s.rates_auto, s.rates_updated_at, s.language_rule, s.currency_follows_language, s.language_currencies, s.front_door,
      (
        select coalesce(json_agg(json_build_object('currency', c.currency, 'rate', c.rate, 'roundTo', c.round_to) order by c.position, c.currency), '[]')
        from commerce.store_currencies c where c.store_id = s.id
      ) as currencies,
      (select coalesce(jsonb_object_agg(r.role, r.page_id), '{}'::jsonb) from commerce.page_roles r where r.store_id = s.id) as page_roles,
      (
        select json_build_object('windowDays', rs.window_days, 'whoPaysReturn', rs.who_pays_return, 'acceptExcluded', rs.accept_excluded, 'exchanges', rs.exchanges)
        from commerce.return_settings rs where rs.store_id = s.id
      ) as return_policy,
      exists (
        select 1 from commerce.payment_providers p
        where p.store_id = s.id and p.enabled
          and (p.active_mode = 'test' or exists (
            select 1 from commerce.stripe_accounts a
            where a.store_id = p.store_id and a.mode = p.active_mode and a.card_payments = 'active'
          ))
      ) as payments_on,
      exists (
        select 1 from commerce.payment_providers p
        where p.store_id = s.id and p.enabled and p.active_mode = 'test'
      ) as payments_test,
      coalesce(
        json_agg(json_build_object(
          'code', m.code, 'currency', m.currency, 'defaultLocale', m.default_locale, 'priceDecimals', m.price_decimals
        ) order by (m.code = s.country) desc nulls last, m.created_at, m.code)
          filter (where m.code is not null),
        '[]'
      ) as markets,
      (
        select coalesce(json_agg(json_build_object('code', a.code, 'currency', a.currency, 'defaultLocale', a.default_locale, 'priceDecimals', a.price_decimals)
          order by a.active desc, (a.code = s.country) desc nulls last, a.created_at, a.code), '[]')
        from commerce.markets a where a.store_id = s.id
      ) as all_markets,
      (
        select coalesce(json_agg(json_build_object('id', mn.id, 'name', mn.name, 'items', mn.items) order by mn.name), '[]')
        from commerce.menus mn where mn.store_id = s.id
      ) as menus
    from commerce.stores s
    left join commerce.markets m on m.store_id = s.id and m.active
    where s.slug = ${slug}
    group by s.id
  `);
  if (!row) return null;

  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    status: row.status as StoreStatus,
    closedAt: row.closed_at ? new Date(String(row.closed_at)).toISOString() : null,
    isTemplate: Boolean(row.is_template),
    starter: Boolean(row.starter),
    sandbox: Boolean(row.sandbox),
    house: Boolean(row.house),
    workspace: Boolean(row.workspace),
    demo: Boolean(row.demo),
    onSite: row.on_site === true,
    hosts: storeHostsFrom(row.domains),
    setupCompletedAt: row.setup_completed_at
      ? new Date(String(row.setup_completed_at)).toISOString()
      : null,
    // Test payments also need Kaizen's own test keys to be set.
    // A store template (D175) takes no payment whatever its switches say.
    paymentsOn: !row.starter && !row.sandbox && Boolean(row.payments_on) && (!row.payments_test || platformModes().includes("test")),
    paymentsTest: Boolean(row.payments_test),
    details: {
      legalName: text(row.legal_name),
      organisationNumber: text(row.organisation_number),
      contactEmail: text(row.contact_email),
      postalAddress: text(row.postal_address),
      country: text(row.country),
    },
    audience: effectiveAudience(row.audience, normaliseFeatures(((row.features ?? []) as unknown[]).map(String))),
    chosenAudience: parseStoreAudience(row.audience),
    businessPopup: Boolean(row.business_popup) && effectiveAudience(row.audience, normaliseFeatures(((row.features ?? []) as unknown[]).map(String))) === "both",
    openCartOnAdd: Boolean(row.open_cart_on_add),
    flyToCart: row.fly_to_cart !== false,
    priceDecimals: isPriceDecimals(row.price_decimals) ? row.price_decimals : "always",
    priceWords: parseWordsByLocale(row.price_words),
    quantityPicker: isQuantityPicker(row.quantity_picker) ? row.quantity_picker : "buttons",
    returnPolicy: returnPolicyOf(row.return_policy),
    visitCounting: Boolean(row.visit_counting),
    heatmaps: Boolean(row.heatmaps),
    recordings: Boolean(row.recordings),
    recordingShare: Number(row.recording_share ?? 50),
    recordingMask: row.recording_mask === "strict" ? "strict" : "balanced",
    companyRecognition: Boolean(row.company_recognition),
    privateMode: Boolean(row.private_mode) && !row.is_template && !row.starter,
    shoppingAgents: Boolean(row.shopping_agents) && !row.is_template && !row.starter && !row.sandbox,
    privatePassword: Boolean(row.private_password),
    ...featured(row.features),
    workOn: ((row.modules ?? []) as string[]).includes("work"),
    organisationId: text(row.organisation_id),
    extensionFacts: row.extension_facts ?? null,
    timeZone: storeZoneOf(row.time_zone),
    bookingReminderHours: Number(row.booking_reminder_hours ?? 24),
    ...localized(row),
    seo: parseStoreSeo(row.seo),
    navigation: readNavigation(row.navigation),
    menus: (row.menus as { id: string; name: string; items: unknown }[]).map((m) => ({ id: m.id, name: m.name, items: withBarIcons(m.items, parseMenuItems) })),
    headerMenuId: text(row.header_menu_id),
    footerMenuId: text(row.footer_menu_id),
    frontPageId: text(row.front_page_id),
    productsPageId: text(row.products_page_id),
    pageRoles: Object.fromEntries(Object.entries((row.page_roles ?? {}) as Record<string, string>).filter(([role]) => isPageRole(role))),
    legalPages: Object.fromEntries(Object.entries((row.page_roles ?? {}) as Record<string, string>).filter(([role]) => isLegalRole(role))),
    termsAtCheckout: isTermsMode(row.terms_at_checkout) ? row.terms_at_checkout : "link",
    customerAccounts: isAccountsMode(row.customer_accounts) ? row.customer_accounts : "optional",
    checkoutContact: {
      phone: isContactMode(row.checkout_phone) ? row.checkout_phone : "off",
      name: isContactMode(row.checkout_name) ? row.checkout_name : "off",
    },
    tracking: parseTracking(row.tracking),
    customCode: parseCustomCode(row.custom_code),
    customCss: String(row.custom_css ?? ""),
    ...themed(row.theme),
  };
}

function featured(value: unknown): Pick<Store, "features" | "bookingsOn" | "deliveriesOn"> {
  const features = normaliseFeatures(Array.isArray(value) ? value.map(String) : []);
  return {
    features,
    bookingsOn: featureOn(features, "appointments") || featureOn(features, "bookings"),
    deliveriesOn: featureOn(features, "boxes"),
  };
}

function themed(value: unknown): Pick<Store, "theme" | "fonts"> {
  const theme = parseStoreTheme(value);
  return { theme, fonts: theme.settings.fonts };
}

/** A store whose storefront is open to shoppers, or null. */
export async function getOpenStore(slug: string): Promise<Store | null> {
  const store = await getStore(slug);
  // A workspace (D748 E7) has no shop: it is never served as a storefront.
  return store?.status === "active" && !store.workspace ? store : null;
}

/**
 * A store that serves its customers while it is open, a workspace (D748 E7 part three b) included: the pages an email links to (signing a
 * contract, a Work invoice, unsubscribing, a document: `resolveAfterSaleShop()`), its desk's inbound email and its website chat. Never a
 * storefront: those ask `getOpenStore()`.
 */
export async function getServingStore(slug: string): Promise<Store | null> {
  const store = await getStore(slug);
  return store?.status === "active" ? store : null;
}

/**
 * A store whose course site is open (D1005): an open store, or a workspace (D748 E7) with the Courses feature (every workspace has it), whose
 * course site is the one place it is seen. Only the pages a learner uses ask this (`resolveCourseShop()`, the email gate's sign-in); a
 * storefront asks `getOpenStore()`. Read without the time, as a page's shell is drawn before its request: the courses themselves still need
 * the account's extension, asked where the request is known (`coursesOn()` in `courseShop()` and the routes), so a learner keeps their
 * account and its privacy pages after the account stops teaching.
 */
export async function getCourseSiteStore(slug: string): Promise<Store | null> {
  const store = await getServingStore(slug);
  return store && (!store.workspace || featureOn(store, "courses")) ? store : null;
}

/** The template store's slug: the demo shown to visitors, prerendered at build. */
export async function templateStoreSlug(): Promise<string | null> {
  "use cache";
  cacheLife("tagged");
  cacheTag(TEMPLATE_TAG);
  const [row] = await readDb().execute<Row>(sql`
    select slug from commerce.stores where is_template
  `);
  return row ? String(row.slug) : null;
}

/** Every country the platform can sell to, by English name: real countries, never the international market's code (D926). */
export async function listCountries(): Promise<Country[]> {
  "use cache";
  cacheLife("days");
  const rows = await readDb().execute<Row>(sql`
    select code, name, currency, in_eu from commerce.countries where code <> ${INTERNATIONAL} order by name
  `);
  return rows.map((row) => ({
    code: String(row.code),
    name: String(row.name),
    currency: String(row.currency),
    inEu: Boolean(row.in_eu),
  }));
}

/**
 * What a store can choose to sell to (D926): every country, then the international market, named in the language given. Only where a store
 * chooses its markets (Settings, Countries); every other list of countries is `listCountries()`.
 */
export async function listMarketChoices(locale: string): Promise<Country[]> {
  return [...(await listCountries()), { code: INTERNATIONAL, name: internationalName(locale), currency: "EUR", inEu: false }];
}

// ---------------------------------------------------------------------------
// The phone's bottom bar (D949)
// ---------------------------------------------------------------------------
//
// A site's phone bar is a menu it names in `navigation.bottomMenuId`: the menu's first top links, each with an icon, then the Menu button;
// with none the bar is the standard one. The shared schema (`navigation-schema.ts`) does not read the bar, because shoppers' scripts carry it:
// the list of icons, and reading and keeping them, are here, on the server, and `store-layout.tsx` draws them.

/** The icons a link in the bar can show, offered in the menu editor (`MenuEntry.icon`, the type `BarIcon`). */
export const BAR_ICONS = [
  "home",
  "page",
  "grid",
  "bag",
  "tag",
  "star",
  "spark",
  "book",
  "calendar",
  "chat",
  "mail",
  "info",
  "play",
  "user",
  "signIn",
  "heart",
  "search",
  "globe",
] as const satisfies readonly BarIcon[];

/** The top links the bar takes from its menu: four, and the Menu button makes five. */
export const BAR_MAX_LINKS = 4;

export const isBarIcon = (value: unknown): value is BarIcon => (BAR_ICONS as readonly unknown[]).includes(value);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A stored navigation value (a store's or the platform's): the logo and icons, and the bar's menu, or null for the standard bar. */
export function readNavigation(value: unknown): StoreNavigation {
  const id = (value as { bottomMenuId?: unknown } | null)?.bottomMenuId;
  return { ...parseNavigation(value), bottomMenuId: typeof id === "string" && UUID.test(id) ? id : null };
}

/**
 * Stored menu items with each top link's icon in the bar: the items `parse` keeps, each with the icon stored on it where it is one of the
 * bar's. An item `parse` leaves out is left out before the icons are matched, so each icon stays with its own link.
 */
export function withBarIcons<E extends { depth: number }>(value: unknown, parse: (value: unknown) => E[]): (E & { icon?: BarIcon })[] {
  const iconOf = (raw: unknown) => (raw as { icon?: unknown } | null)?.icon;
  if (!Array.isArray(value) || !value.some((raw) => iconOf(raw) !== undefined)) return parse(value);
  const kept = value.slice(0, MENU_MAX_ITEMS).filter((raw) => parse([raw]).length === 1);
  return parse(kept).map((item, i) => {
    const icon = iconOf(kept[i]);
    return item.depth === 0 && isBarIcon(icon) ? { ...item, icon } : item;
  });
}

/**
 * A menu's items as the editor or a tool sent them, once the menu's schema has read them, with the icons sent for top links; null when a
 * sent icon is not one of the bar's. The schema reads the items one for one, so the sent item at each place is the read one's.
 */
export function withSentBarIcons<E extends { depth: number }>(items: E[], input: unknown): (E & { icon?: BarIcon })[] | null {
  const sent = (input as { items?: unknown } | null)?.items;
  if (!Array.isArray(sent)) return items;
  const icons = items.map((_, i) => (sent[i] as { icon?: unknown } | null)?.icon ?? undefined);
  if (icons.some((icon) => icon !== undefined && !isBarIcon(icon))) return null;
  return items.map((item, i) => {
    const icon = icons[i];
    return item.depth === 0 && isBarIcon(icon) ? { ...item, icon } : item;
  });
}

/** What a sent icon that is not one of the bar's is told. */
export const BAR_ICON_PROBLEM = "Choose one of the bar's icons.";

/** A link's icon when it has none of its own, by what it links to. */
const BY_KIND: Record<AnyLinkKind, BarIcon> = {
  home: "home",
  products: "bag",
  page: "page",
  product: "tag",
  category: "grid",
  tag: "tag",
  blog: "book",
  article: "page",
  blogCategory: "book",
  account: "user",
  cart: "bag",
  url: "globe",
  signUp: "spark",
  signIn: "signIn",
};

/** The icon a link shows in the bar: its own, or its kind's. */
export function barIcon(item: { link: AnyMenuLink; icon?: BarIcon }): BarIcon {
  return item.icon ?? BY_KIND[item.link.kind];
}

/** The links the bar shows: the menu's top links the site can show (`shown`), the first `BAR_MAX_LINKS`; the links under them stay in the menu. */
export function barLinks<E extends { depth: number }>(items: readonly E[], shown: (item: E) => boolean = () => true): E[] {
  return items.filter((item) => item.depth === 0 && shown(item)).slice(0, BAR_MAX_LINKS);
}
