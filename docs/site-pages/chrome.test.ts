// The site's chrome in ink (site-map.md, *The header* and *The footer, which is the site map*), made on 9 December 2026 for Part 3, the
// switch: the main menu, the header and the footer, and the site's own CSS and theme that make ink the whole site's look rather than each
// page's (ink.ts, INK_CSS: "When every page is ink, this belongs in the site's CSS and theme instead"). Nothing here is live until the switch:
// the menu is a new row no header uses yet, the header and footer are drafts over their rows, and the CSS and theme are written to the system's
// temporary folder for the switch's SQL (README.md, *The switch*).
//
// The header: the logo, one menu (Product, Pricing, Switch, Company, Docs) and the account and *Get started* parts, on Ink seen through. The
// Product mega menu holds the front page's parts where a shop owner looks for them (Sell, Build, Grow, Run) and, beside them, the AI manager
// in a card of its own, its name in Indigo (ink.ts: Indigo is the AI manager's colour and nothing else's). The footer lists every page, grouped
// as the menu is (WCAG 2.4.5, *Multiple ways*), then the legal row: the business, the legal pages, cookies and the languages.
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { expect, it } from "vitest";

import { menuInput } from "../../src/lib/navigation-schema";
import { storeThemeInput } from "../../src/lib/theme-schema";
import { DISPLAY, GRAPHITE, INDIGO, INK, MIST, PAPER, SEAM, STONE, inkPage, px } from "./ink";
import { checkPage, para } from "./parts";
import { badLinks } from "./switch-parts";

const OUT = path.join(tmpdir(), "kaizena-site-pages");
/** The footer's ground: a step under Ink, as the pages' INK_CSS has drawn the old footer since 8 December. */
const DEEP = "#08090c";
/** Where the theme store is: `/themes` answers 308 to it (checked 9 December 2026). */
const THEMES = "https://themes.kaizenaflow.com/";
const DOCS = "https://docs.kaizenaflow.com";

type Two = { en: string; nb: string };
const two = (en: string, nb: string): Two => ({ en, nb });
/** A link: a page of the house store by its address, or an address of the platform's own. */
type Link = { name: Two; href: string };
const page = (slug: string, en: string, nb: string): Link => ({ name: two(en, nb), href: `/${slug}` });
const url = (href: string, en: string, nb: string): Link => ({ name: two(en, nb), href });

// The four groups of the Product menu, and of the footer (site-map.md, *The header*); each page's name is its title (both languages).
const SELL = { name: two("Sell", "Selg"), links: [
  page("selling-products", "Online store", "Nettbutikk"),
  page("selling-subscriptions", "Subscriptions", "Abonnementer"),
  page("selling-bookings", "Stays and rentals", "Opphold og utleie"),
  page("selling-appointments", "Appointments", "Timeavtaler"),
  // Since 15 December 2026, the owner's ask (C4.3). The menu leaves a page link out until the page is published (linkExists, D54).
  page("online-courses", "Online courses", "Nettkurs"),
  page("selling-drop-shipping", "Drop shipping", "Direktelevering"),
  page("b2b-b2c", "B2B and wholesale", "B2B og engros"),
  page("languages-and-currencies", "Selling across Europe", "Salg i hele Europa"),
] };
const BUILD = { name: two("Build", "Bygg"), links: [
  page("page-builder", "Page builder", "Sidebygger"),
  url(THEMES, "Themes", "Temaer"),
  page("integrations", "Integrations", "Integrasjoner"),
  page("custom-extensions", "Custom extensions", "Egne utvidelser"),
] };
const GROW = { name: two("Grow", "Voks"), links: [
  page("email-automation", "Email marketing", "E-postmarkedsføring"),
  page("social-media", "Social media", "Sosiale medier"),
  page("campaigns", "Campaigns and ads", "Kampanjer og annonser"),
  page("discounts", "Discounts and offers", "Rabatter og tilbud"),
  page("bonus-program", "Loyalty and referrals", "Fordelsprogram og verving"),
  page("affiliate-program", "Affiliates", "Affiliateprogram"),
  page("analytics", "Analytics", "Analyse"),
] };
const RUN = { name: two("Run", "Driv"), links: [
  page("support-desk", "Support desk", "Kundestøtte"),
  page("crm", "Customers and CRM", "Kunder og CRM"),
  page("deals", "Deals and contracts", "Avtaler og kontrakter"),
  page("projects", "Projects", "Prosjekter"),
  page("work", "Work and Books", "Work og regnskap"),
  page("orders-and-shipping", "Orders, payments and shipping", "Bestillinger, betaling og frakt"),
] };
const AI = page("store-manager", "The AI manager", "KI-sjefen");
const GET_STARTED = page("get-started-fast", "How to get started", "Slik kommer du i gang");
const TRY = url("/admin/try", "Try the builder, no account needed", "Prøv sidebyggeren, uten konto");
const SWITCH = [
  page("move-your-store", "Move your store", "Flytt nettbutikken"),
  page("move-your-store/move-from-shopify", "Move from Shopify", "Flytt fra Shopify"),
  page("move-your-store/move-from-woocommerce", "Move from WooCommerce", "Flytt fra WooCommerce"),
  page("compare", "Compare platforms", "Sammenlign plattformer"),
];
const COMPANY = [
  page("about-us", "About Kaizena Flow", "Om Kaizena Flow"),
  page("investors", "Investors", "Investorer"),
  page("the-100-days-challenge", "The 100 Days Challenge", "100-dagersutfordringen"),
];

// ---------------------------------------------------------------------------------------------------------------------------------
// The main menu (commerce.menus): a new row, used by the header below and as the store's header menu (the phone's) from the switch.

type Entry = { label: Record<string, string>; link: { kind: "url"; url: string } | { kind: "page"; slug: string }; depth: number; mega?: { columns: number } };
const label = (n: Two) => ({ "en-GB": n.en, "nb-NO": n.nb });
/** A page of the house store as a page link (its address followed if it moves); anything else by its address. */
const entry = (l: Link, depth: number): Entry => ({
  label: label(l.name),
  link: /^\/[a-z0-9]+(?:[-/][a-z0-9]+)*$/.test(l.href) && l.href !== "/admin/try" ? { kind: "page", slug: l.href.slice(1) } : { kind: "url", url: l.href },
  depth,
});

export function mainMenu() {
  const group = (head: Link, links: Link[]) => [entry(head, 1), ...links.map((l) => entry(l, 2))];
  const items: Entry[] = [
    // The Product menu opens on hover and focus; pressed, it goes to the front page's parts (`#what-flow-does`, home.test.ts).
    { ...entry(url("/#what-flow-does", "Product", "Produkt"), 0), mega: { columns: 5 } },
    // A column's name is a link to its first page, read quietly (the site CSS): the builder's menu has no heading without a link.
    ...group({ name: SELL.name, href: SELL.links[0].href }, SELL.links),
    ...group({ name: BUILD.name, href: BUILD.links[0].href }, BUILD.links),
    ...group({ name: GROW.name, href: GROW.links[0].href }, GROW.links),
    ...group({ name: RUN.name, href: RUN.links[0].href }, RUN.links),
    // The AI manager's card: it works across every part you have; the two ways to begin under it.
    ...group(AI, [GET_STARTED, TRY]),
    entry(page("pricing", "Pricing", "Priser"), 0),
    entry({ name: two("Switch", "Bytt til Flow"), href: "/move-your-store" }, 0),
    ...SWITCH.map((l) => entry(l, 1)),
    entry({ name: two("Company", "Selskapet"), href: "/about-us" }, 0),
    ...COMPANY.map((l) => entry(l, 1)),
    entry(url(DOCS, "Docs", "Dokumentasjon"), 0),
  ];
  return { name: "Main menu (ink, December 2026)", items };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The header and the footer: built twice, English and Norwegian, as the pages are (ink.ts, `bilingual`).

const head = inkPage("site-header");
const foot = inkPage("site-footer");

/** The new menu's row in production, made on 9 December 2026 and unused until the switch points the header at it (a local copy swaps in its own). */
export const MENU_ID = "68c9d569-7903-405e-9ce9-efacaa869ff0";

function header() {
  const { id } = head;
  return {
    seo: { title: "", description: "" },
    slug: "custom-header",
    title: "Custom header",
    tags: [],
    categories: [],
    thumbnail: null,
    overlay: { tags: [], where: "everywhere", categories: [] },
    aiAssistants: true,
    searchEngines: true,
    rows: [
      {
        id: id(),
        type: "row",
        layout: "3",
        align: "middle",
        stack: false,
        width: "full",
        contentMax: 1440,
        backgroundFixed: true,
        // Ink, seen through by the site CSS (`header.site-header .kz-on-dark`), with the header's own hairline under it.
        background: { type: "color", color: INK },
        style: { padding: { top: 12, left: 20, right: 20, bottom: 12 } },
        at: { sm: { gap: 8 } },
        columns: [
          {
            id: id(),
            width: 21,
            inline: true,
            at: { sm: { width: 82 } },
            blocks: [
              { id: id(), type: "site", part: "menuButton" },
              { id: id(), type: "site", part: "logo", height: 30 },
            ],
          },
          {
            id: id(),
            width: 58,
            at: { sm: { width: 5 } },
            blocks: [
              {
                id: id(),
                type: "menu",
                menuId: MENU_ID,
                align: "center",
                typography: { text: { color: MIST, size: px(16), weight: 500 } },
                itemHover: { kind: "background", color: GRAPHITE, radius: 30, travel: "slide" },
                visibility: { hideAt: ["sm"] },
              },
            ],
          },
          {
            id: id(),
            width: 21,
            inline: true,
            justify: "end",
            at: { sm: { width: 13 } },
            blocks: [
              { id: id(), type: "site", part: "account" },
              { id: id(), type: "site", part: "signUp", visibility: { hideAt: ["sm"] } },
            ],
          },
        ],
      },
    ],
  };
}

/** A group's name over its links (`.kf-foot`): Stone in Mona Sans, the links in Mist, Paper on hover (the site CSS). */
function footGroup(name: Two, links: Link[]) {
  const { L, id, rich } = foot;
  return [
    {
      id: id(),
      type: "heading",
      level: 2,
      text: L(name.en, name.nb),
      className: "kf-foot-head",
      typography: { text: { family: DISPLAY, color: STONE, size: px(14), weight: 600, letterSpacing: { unit: "em", value: -0.005 } } },
      style: { margin: { top: 0, left: 0, right: 0, bottom: -6 } },
    },
    rich(
      links.map((l) => para({ text: L(l.name.en, l.name.nb), href: l.href })),
      { className: "kf-foot", typography: { text: { color: MIST, size: px(15), lineHeight: { unit: "", value: 2 } } } },
    ),
  ];
}

/** The footer's groups: the menu's four, the AI manager with Build, and the ways in and the company. */
const MAP = [
  SELL,
  { name: BUILD.name, links: [...BUILD.links, AI] },
  GROW,
  RUN,
  {
    name: two("Switch", "Bytt til Flow"),
    links: [
      GET_STARTED,
      ...SWITCH,
      page("compare/shopify", "Flow or Shopify", "Flow eller Shopify"),
      page("compare/woocommerce", "Flow or WooCommerce", "Flow eller WooCommerce"),
      page("compare/wix", "Flow or Wix", "Flow eller Wix"),
      page("compare/squarespace", "Flow or Squarespace", "Flow eller Squarespace"),
    ],
  },
  {
    name: two("Company", "Selskapet"),
    links: [...COMPANY, page("pricing", "Pricing", "Priser"), url(DOCS, "Documentation", "Dokumentasjon"), url("/status", "Status", "Driftsstatus")],
  },
];

const LEGAL: Link[] = [
  page("terms", "Terms of service", "Vilkår for bruk"),
  page("privacy", "Privacy notice", "Personvernerklæring"),
  page("data-processing-agreement", "Data processing agreement", "Databehandleravtale"),
  // The imprint joins when it is published, once its phone number is filled in (site-map.md, *Open for the owner*): no link to a page that is not live.
  // Report illegal content is the cookies part's, beside the cookie link (DSA art. 16, D411), so it is not here twice.
];

function footer() {
  const { L, id, rich } = foot;
  const column = (blocks: unknown[], extra: Record<string, unknown> = {}) => ({ id: id(), blocks, ...extra });
  return {
    seo: { title: "", description: "" },
    slug: "custom-footer",
    title: "Custom Footer",
    tags: [],
    categories: [],
    thumbnail: null,
    aiAssistants: true,
    searchEngines: true,
    rows: [
      // 1. Who we are, in one line with the front page's own words, and the newsletter; the social link the owner keeps.
      {
        id: id(),
        type: "row",
        layout: "2",
        align: "middle",
        contentMax: 1440,
        background: { type: "color", color: DEEP },
        style: { padding: { top: 56, left: 20, right: 20, bottom: 8 } },
        columns: [
          column([
            { id: id(), type: "site", part: "logo", height: 28 },
            rich([para({ text: L("One platform for your whole business, and an AI manager to run it.", "Én plattform for hele virksomheten, og en KI-sjef som driver den.") })], {
              typography: { text: { color: MIST, size: px(16), lineHeight: { unit: "", value: 1.6 } } },
              style: { margin: { top: -4, left: 0, right: 0, bottom: 0 } },
            }),
          ]),
          column(
            [
              {
                id: id(),
                type: "button",
                href: "#modal-newsletter-signup",
                label: L("Get the newsletter", "Få nyhetsbrevet"),
                align: "right",
                at: { sm: { align: "left" } },
              },
              {
                id: id(),
                type: "socialLinks",
                links: [{ id: id(), href: "https://x.com/kaizenalabs", network: "x" }],
                align: "right",
                at: { sm: { align: "left" } },
              },
            ],
            { inline: true, justify: "end" },
          ),
        ],
      },
      // 2. Every page, grouped as the menu is: the site map (site-map.md). Six columns on a computer; on a tablet and a phone the same
      // groups two to a line, as three lines (a row's lines are the same at every size, so the narrow one is a row of its own).
      ...(["wide", "narrow"] as const).map((fit) => ({
        id: id(),
        type: "row",
        layout: fit === "wide" ? "6" : "2",
        ...(fit === "narrow" && { moreLines: ["2", "2"], stack: false, gap: 20 }),
        contentMax: 1440,
        background: { type: "color", color: DEEP },
        style: { padding: { top: 40, left: 20, right: 20, bottom: 48 } },
        visibility: { hideAt: fit === "wide" ? ["md", "sm"] : ["xl", "lg"] },
        columns: MAP.map((g) => column(footGroup(g.name, g.links))),
      })),
      // 3. The legal row: the business (name, address and organisation number from the store's settings), the legal pages, cookies and
      // the languages.
      {
        id: id(),
        type: "row",
        layout: "2",
        align: "middle",
        contentMax: 1440,
        background: { type: "color", color: DEEP },
        style: { padding: { top: 24, left: 20, right: 20, bottom: 32 } },
        columns: [
          column([
            { id: id(), type: "site", part: "business", typography: { text: { color: STONE, size: px(14) } } },
            rich([para(...LEGAL.flatMap((l, i) => [...(i ? [{ text: "   " }] : []), { text: L(l.name.en, l.name.nb), href: l.href }]))], {
              className: "kf-foot kf-foot-row",
              typography: { text: { color: STONE, size: px(14) } },
            }),
          ]),
          column(
            [
              { id: id(), type: "site", part: "cookies", typography: { text: { color: STONE, size: px(14) } } },
              { id: id(), type: "site", part: "languages", langFlag: false, typography: { text: { color: STONE, size: px(14) } } },
            ],
            { inline: true, justify: "end" },
          ),
        ],
      },
      // 4. The newsletter's window, as the old footer had it (its form kept: a763ab1c, the owner's).
      {
        id: id(),
        type: "row",
        layout: "1",
        modal: { key: "newsletter-signup", name: "Newsletter-signup", size: "md", triggers: { button: true, exitIntent: true }, frequency: "session" },
        // The window in Graphite, a step above the page behind it.
        background: { type: "color", color: GRAPHITE },
        style: { padding: { top: 32, left: 28, right: 28, bottom: 28 } },
        columns: [
          column([
            {
              id: id(),
              type: "heading",
              level: 2,
              text: L("Get the newsletter", "Få nyhetsbrevet"),
              typography: { text: { family: DISPLAY, color: PAPER, size: px(26), weight: 600, letterSpacing: { unit: "em", value: -0.02 } } },
            },
            rich([para({ text: L("What we built this month, and how store owners use it. Once a month, no more.", "Det vi har bygget denne måneden, og hvordan butikkeiere bruker det. Én gang i måneden, ikke mer.") })], {
              typography: { text: { color: MIST, size: px(16) } },
              style: { margin: { top: -8, left: 0, right: 0, bottom: 0 } },
            }),
            { id: id(), type: "form", formId: "a763ab1c-c25f-4497-a52f-dc37fd4d0621" },
          ]),
        ],
      },
    ],
  };
}

export const headerPage = () => head.bilingual(header);
export const footerPage = () => foot.bilingual(footer);

// ---------------------------------------------------------------------------------------------------------------------------------
// The site's CSS and theme at the switch: ink for every page and for what no page draws (the header, its menus, the phone's menu, the
// footer, the account, the cart and the platform's own pages on this site: sign-up, status, the content report).

export const SITE_CSS = [
  // The header: Ink seen through, a little, as the pages have drawn it since 8 December; the sign-up button on one line.
  `header.site-header .kz-on-dark{background:rgba(12,13,18,.78)!important;-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}`,
  `header.site-header a.bg-foreground{white-space:nowrap}`,
  // A menu's list (Switch, Company): Graphite with a hairline. Its links' colours carry !important: a menu block with a text colour makes
  // every link in it inherit with !important (`color:inherit!important`, as src/lib/colour.test.ts shows), which beat these until 10 December.
  `.kz-menu [data-menu-panel]:not([data-mega-panel])>div{background:${GRAPHITE};border-color:${SEAM}}`,
  `.kz-menu [data-menu-panel]:not([data-mega-panel]) a{color:${MIST}!important}.kz-menu [data-menu-panel]:not([data-mega-panel]) a:hover{color:${PAPER}!important}`,
  // The Product menu: Ink across the header's width; a column's name quiet in Stone and Mona Sans, its pages in Mist, Paper on hover.
  // Solid: under the header's blur a panel that lets anything through shows the page's headline behind it (seen 9 December).
  `.kz-menu [data-mega-panel]>div{background:${INK};border-color:${SEAM};box-shadow:0 40px 80px -24px rgba(5,6,9,.7)}`,
  // Left aligned, whatever the header's menu is (it is centred, and its panel would take that).
  `.kz-menu [data-mega-panel]>div>ul{padding-top:28px;padding-bottom:32px;text-align:left}`,
  `.kz-menu [data-mega-panel]>div>ul>li>a{font-family:"${DISPLAY}",ui-sans-serif,system-ui,sans-serif;font-size:14px;font-weight:600;color:${STONE}!important;letter-spacing:-.005em}`,
  `.kz-menu [data-mega-panel] li a:hover{color:${PAPER}!important;text-decoration:none}`,
  `.kz-menu [data-mega-panel] li li a{font-size:15px;color:${MIST}!important}`,
  // The AI manager's card: Graphite, its name in Indigo (the AI manager's colour).
  `.kz-menu [data-mega-panel]>div>ul>li:last-child{background:${GRAPHITE};border:1px solid ${SEAM};border-radius:14px;padding:20px 22px}`,
  `.kz-menu [data-mega-panel]>div>ul>li:last-child>a{color:${INDIGO}!important;font-size:17px}`,
  // The footer: the groups' links in Mist, Paper and underlined on hover; the legal links in a line.
  `.kf-foot a{color:inherit;text-decoration:none}.kf-foot a:hover{color:${PAPER};text-decoration:underline;text-underline-offset:4px}`,
  `.kf-foot-row p{display:flex;flex-wrap:wrap;column-gap:20px;row-gap:4px}`,
].join("\n");

/** The theme at the switch: the owner's, made ink in both colour sets (the site is dark by design), its headings in Mona Sans. */
export function inkTheme(current: { base: string; savedId: string | null; settings: Record<string, unknown> }) {
  const ink = { text: PAPER, muted: STONE, accent: PAPER, border: SEAM, surface: GRAPHITE, accentText: INK, background: INK };
  const fonts = { ...(current.settings.fonts as Record<string, unknown>), heading: DISPLAY };
  return { ...current, settings: { ...current.settings, mode: "dark", visitorSwitch: false, light: ink, dark: ink, fonts } };
}

/** The house store's theme as read on 9 December 2026 (commerce.stores.theme, md5 42c8b0efad79516d653ac5132912cdcb), for the test. */
const THEME_NOW = {
  base: "minimal",
  savedId: null,
  settings: {
    mode: "auto",
    visitorSwitch: false,
    light: { text: "#171717", muted: "#525252", accent: "#171717", border: "#e5e5e5", surface: "#f5f5f4", accentText: "#ffffff", background: "#ffffff" },
    dark: { text: "#ededed", muted: "#a3a3a3", accent: "#ededed", border: "#2e2e2e", surface: "#1c1c1c", accentText: "#0a0a0a", background: "#1c1c1c" },
    fonts: { body: "Inter", heading: "Montserrat" },
    layout: { width: "normal", maxWidth: 1440, headerAlign: "left", headerBackground: "page" },
    buttons: { style: "filled", corners: "pill" },
    corners: { cards: "medium", fields: "small" },
    headings: { case: "normal", weight: "semibold" },
    productCards: { align: "left", image: "square", style: "plain" },
  },
};

// ---------------------------------------------------------------------------------------------------------------------------------

const hrefs = (value: unknown): string[] => {
  const out: string[] = [];
  const walk = (v: unknown, k = ""): void => {
    if (typeof v === "string" && (k === "href" || k === "url")) out.push(v);
    else if (Array.isArray(v)) v.forEach((x) => walk(x, k));
    else if (v && typeof v === "object") for (const [kk, vv] of Object.entries(v)) walk(vv, kk);
  };
  walk(value);
  return out;
};

/** Every page of the site map (site-map.md, *The footer*), by address. */
const EVERY_PAGE = [
  ...[SELL, BUILD, GROW, RUN].flatMap((g) => g.links.map((l) => l.href)),
  AI.href, GET_STARTED.href, ...SWITCH.map((l) => l.href), "/compare/shopify", "/compare/woocommerce", "/compare/wix", "/compare/squarespace",
  ...COMPANY.map((l) => l.href), "/pricing", ...LEGAL.map((l) => l.href),
];

it("makes the main menu the menu editor would save, every page of the header plan in it", () => {
  const menu = mainMenu();
  const parsed = menuInput.safeParse(menu);
  expect(parsed.success ? [] : parsed.error.issues).toEqual([]);
  const items = menu.items;
  expect(items.filter((i) => i.depth === 0).map((i) => i.label["en-GB"])).toEqual(["Product", "Pricing", "Switch", "Company", "Docs"]);
  expect(items.filter((i) => i.depth === 1 && items.indexOf(i) < items.findIndex((x) => x.label["en-GB"] === "Pricing")).map((i) => i.label["en-GB"])).toEqual([
    "Sell", "Build", "Grow", "Run", "The AI manager",
  ]);
  // Every label in both languages, and no link that is a bare `#` or an address that redirects at the switch.
  for (const i of items) expect(Object.keys(i.label).sort()).toEqual(["en-GB", "nb-NO"]);
  const links = items.map((i) => (i.link.kind === "page" ? `/${i.link.slug}` : i.link.url));
  expect(links.filter((l) => l === "#" || badLinks({ href: l }).length > 0)).toEqual([]);
  mkdirSync(OUT, { recursive: true });
  writeFileSync(path.join(OUT, "main-menu.json"), JSON.stringify(menu));
});

it("builds the header as the editor would save it", () => {
  const checked = checkPage("site-header", headerPage());
  expect(checked.errors).toEqual([]);
  expect(checked.blocking).toBe(0);
  expect(JSON.stringify(headerPage())).toBe(JSON.stringify(headerPage()));
  expect(JSON.stringify(headerPage())).toContain(MENU_ID);
  expect(JSON.stringify(headerPage())).not.toContain("dream-factory");
});

it("builds the footer with every page of the site map, in both languages", () => {
  const checked = checkPage("site-footer", footerPage());
  expect(checked.errors).toEqual([]);
  expect(checked.blocking).toBe(0);
  expect(checked.claims).toEqual([]);
  const footerLinks = hrefs(footerPage());
  for (const href of EVERY_PAGE) expect(footerLinks).toContain(href);
  expect(badLinks(footerPage())).toEqual([]);
  expect(footerLinks.filter((h) => h === "#")).toEqual([]);
  // Every text has its Norwegian: the business, cookies and languages parts word themselves.
  const nb = footerPage().translations["nb-NO"];
  expect(Object.keys(nb).length).toBeGreaterThan(10);
  expect(JSON.stringify(footerPage())).not.toContain("mission-statement");
});

it("writes the site's CSS and an ink theme the theme editor accepts", () => {
  expect(SITE_CSS).not.toContain("<");
  expect(SITE_CSS.length).toBeLessThan(4_000);
  const theme = inkTheme(THEME_NOW);
  const parsed = storeThemeInput.safeParse(theme);
  expect(parsed.success ? [] : parsed.error.issues).toEqual([]);
  expect(theme.settings).toMatchObject({ mode: "dark", light: { background: INK }, dark: { background: INK }, fonts: { heading: DISPLAY, body: "Inter" } });
  mkdirSync(OUT, { recursive: true });
  writeFileSync(path.join(OUT, "site.css"), SITE_CSS);
});
