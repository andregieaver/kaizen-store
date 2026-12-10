// Kaizena Life's chrome in ink (site-map.md, *The header*, *The footer, which is the site map*, *Taken off*, *Decided by the owner*), made on
// 10 December 2026 for Part 3, as Flow's chrome was (docs/site-pages/chrome.test.ts): the main menu, the header and the footer, and the site's
// own CSS and theme, which make ink the whole site's look rather than each page's, so the pages the platform draws (the blog, the legal
// pages, the cart, cookies) are ink too. Nothing here is live until Part 3: it writes the two menus, the header, the footer, the CSS and the
// theme to the system's temporary folder (`kaizena-site-pages`, `life-*`), and the SQL that applies them is written from those files.
//
// What it replaces, read from production on 10 December 2026 (each draft's md5 checked as production works it out): the header `life-header`
// (`1ed67b63`, md5 67e914eb07fdfa554825ecd627b825b1: logo, the menu *Kaizena Life main*, language, *Sign in* to the app and *Get started* to
// `/plans`), the footer `life-footer` (`d5f4e5e9`, md5 33418222c6503221f73a021a891346b0: a line, the business, the menu *Kaizena Life
// footer*, cookies, withdrawal), the menus *Kaizena Life main* (`9dc0abf3`, items md5 2aafe0e61ebbae36109b71e6beb973ba) and *Kaizena Life
// footer* (`083ef591`, items md5 9b0a4d37baaec63e2a3a3cd741deebb8), and the store's theme (`THEME_NOW` below). The two rows and the two
// menus keep their ids: Part 3 writes over them, so every address that names them stays good.
//
// The header: the Life logo, one menu (Features, For families, Pricing, Blog, About), the language, *Sign in* (the app's, as the header has it)
// and *Start free* (`START_HREF`), on Ink seen through. Features is a mega menu: the four columns of the site map (Your day, Home, You, Made for),
// beside them the assistant in a card of its own, its name in Indigo (life.ts: Indigo is the assistant's colour), and under them one line,
// Integrations and See every feature. On a phone: the menu button, the logo and Start free. The footer lists every page, grouped as the menu is
// (WCAG 2.4.5, *Multiple ways*), then the legal row: the seller (the store's business details: Human Web André Giæver, org. 915429777,
// Ekebergveien 255b, 1166 Oslo, support@kaizenalife.com), the legal pages, cookies, withdrawal and the language switch.
//
// English first (site-map.md, *Part 2*): every line goes through `t()`. The languages come later in one table, `chrome.i18n.json`, for the
// header, the footer and the menus' labels together (the test at the end holds it to every line, and to none the chrome no longer says).
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { expect, it } from "vitest";

import { cssProblem } from "../../src/lib/custom-css";
import { menuInput } from "../../src/lib/navigation-schema";
import { pageInput } from "../../src/lib/page-content";
import { DEFAULT_PRODUCT_LAYOUT, productBlocks } from "../../src/lib/product-layout";
import { storeThemeInput } from "../../src/lib/theme-schema";
import { DISPLAY, GRAPHITE, INDIGO, INK, MIST, PAPER, SEAM, STONE, px } from "../site-pages/ink";
import { checkPage, para } from "../site-pages/parts";
import { LOCALES, START_HREF, lifePage, linesSaid, t, tablesOf, type LifeKit } from "./life";

const OUT = path.join(tmpdir(), "kaizena-site-pages");

/** The store *Kaizena Life* and the rows and menus Part 3 writes over (production, 10 December 2026). */
export const STORE = "066b3dce-44cb-42cd-a828-319341212c27";
export const HEADER_ROW = "1ed67b63-df26-4a4f-85be-517e61e1c13d";
export const FOOTER_ROW = "d5f4e5e9-f9f0-4850-8de6-d68c1f3921ec";
export const MAIN_MENU_ID = "9dc0abf3-82de-4a86-8fc1-181a3eab92f1";
export const FOOTER_MENU_ID = "083ef591-060f-4de1-9691-fbfdb1ab142e";

/** The app's sign-in: absolute and the same in every market, as the live header has it (it answers 307 to app.kaizenalife.com). */
export const SIGN_IN = "https://kaizenalife.com/sign-in";
/** Kaizena Flow, *for your business* (site-map.md, *The footer*). */
const FLOW = "https://kaizenaflow.com";
/** The footer's ground: a step under Ink, as Flow's footer. */
const DEEP = "#08090c";

/** The chrome's translations, one table per language for the header, the footer and the menus (none yet: English first). */
const TABLES = tablesOf("chrome");

// ---------------------------------------------------------------------------------------------------------------------------------
// The site map's groups (site-map.md, *The header* and *The footer*), each line said through `t()` when the chrome is built.

type Link = { name: string; href: string };
const to = (href: string, name: string): Link => ({ name, href });
type Group = { name: string; head: string; links: Link[] };

const yourDay = (): Group => ({ name: t("Your day"), head: "/today", links: [to("/today", t("Today and calendar")), to("/tasks-and-projects", t("Tasks and projects"))] });
const home = (): Group => ({
  name: t("Home"),
  head: "/families",
  links: [to("/families", t("For families")), to("/shopping-list", t("Shopping list")), to("/money", t("Money"))],
});
const you = (): Group => ({
  name: t("You"),
  head: "/training",
  links: [to("/training", t("Training")), to("/contacts", t("Contacts")), to("/community", t("Community")), to("/studio", t("Podcast Studio"))],
});
const madeFor = (): Group => ({
  name: t("Made for"),
  head: "/use-cases",
  links: [
    to("/families", t("Families")),
    to("/use-cases/the-entrepreneur", t("Founders and freelancers")),
    to("/use-cases/the-organiser", t("Organisers")),
    to("/use-cases", t("All use cases")),
  ],
});
const assistant = () => to("/assistant", t("The assistant"));
const integrations = () => to("/integrations", t("Integrations"));
const pricing = () => to("/plans", t("Pricing"));
const legal = () => [
  to("/privacy", t("Privacy")),
  to("/terms", t("Terms")),
  to("/accessibility", t("Accessibility")),
  to("/account-deletion", t("Deleting your account")),
];

// ---------------------------------------------------------------------------------------------------------------------------------
// The menus (commerce.menus): *Kaizena Life main* for the header (and the phone's menu, and the store's header menu from Part 3), and
// *Kaizena Life footer*, the footer's pages for the store's standard footer (the footer below lists them itself).

type Entry = { label: Record<string, string>; link: { kind: "page"; slug: string } | { kind: "url"; url: string } | { kind: "blog" }; depth: number; mega?: { columns: number } };

/** A label in English and in each language the chrome's table has it in. */
const label = (en: string): Record<string, string> => ({
  "en-GB": en,
  ...Object.fromEntries(LOCALES.flatMap((loc) => (TABLES[loc]?.[en] ? [[loc, TABLES[loc][en]]] : []))),
});
/** A page of the store by its address (followed if it moves), the blog as the blog, anything else by its address. */
const entry = (l: Link, depth: number): Entry => ({
  label: label(l.name),
  link: l.href === "/blog" ? { kind: "blog" } : l.href.startsWith("/") ? { kind: "page", slug: l.href.slice(1) } : { kind: "url", url: l.href },
  depth,
});

export function mainMenu() {
  // A column's name is a link to its first page (the hub for Made for), read quietly by the site CSS: the menu has no heading without a link.
  const column = (g: Group) => [entry({ name: g.name, href: g.head }, 1), ...g.links.map((l) => entry(l, 2))];
  const items: Entry[] = [
    // Features opens on hover and focus; pressed, it goes to every feature.
    { ...entry(to("/features", t("Features")), 0), mega: { columns: 5 } },
    ...column(yourDay()),
    ...column(home()),
    ...column(you()),
    ...column(madeFor()),
    // The assistant's card, beside the columns: its one line under its name (a menu's text is at most 60 characters).
    entry(assistant(), 1),
    entry(to("/assistant", t("Works across the app. You decide what it may do on its own.")), 2),
    // The line under the columns.
    entry(integrations(), 1),
    entry(to("/features", t("See every feature")), 1),
    entry(to("/families", t("For families")), 0),
    entry(pricing(), 0),
    entry(to("/blog", t("Blog")), 0),
    entry(to("/about", t("About")), 0),
  ];
  return { name: "Kaizena Life main", items };
}

/** The footer's groups (site-map.md, *The footer, which is the site map*). */
const footerGroups = (): Group[] => [
  { ...yourDay(), links: [...yourDay().links, assistant()] },
  home(),
  { ...you(), links: [...you().links, integrations()] },
  { ...madeFor(), links: [...madeFor().links.slice(1), to("/features", t("Every feature"))] },
  {
    name: t("Company"),
    head: "/about",
    links: [to("/about", t("About")), to("/blog", t("Blog")), to("/support", t("Support")), pricing(), to(SIGN_IN, t("Sign in")), to(FLOW, t("Kaizena Flow, for your business"))],
  },
];

export function footerMenu() {
  const items: Entry[] = [
    ...footerGroups().flatMap((g) => [entry({ name: g.name, href: g.head }, 0), ...g.links.map((l) => entry(l, 1))]),
    ...legal().map((l) => entry(l, 0)),
  ];
  return { name: "Kaizena Life footer", items };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The header and the footer, built as pages are (life.ts, `lifePage`): English, and each language the table has.

const shell = (slug: string, title: string) => ({ seo: { title: "", description: "" }, slug, title, tags: [], categories: [], thumbnail: null, aiAssistants: true, searchEngines: true });
const hidden = (...at: ("xl" | "lg" | "md" | "sm")[]) => ({ visibility: { hideAt: at } });
const small = (color: string, size = 14) => ({ text: { color, size: px(size), weight: 500 } });

function header(k: LifeKit) {
  const { id } = k;
  return {
    ...shell("life-header", "Kaizena Life header"),
    // Over a page whose first row has its own background (every ink page's hero), as Flow's header: the hero's padding leaves room for it.
    overlay: { tags: [], where: "everywhere", categories: [] },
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
        // 68 pixels tall on a computer, 60 on a phone, so an ink hero's first line (104 and 96 pixels down) stands 36 pixels under it.
        style: { padding: { top: 12, left: 20, right: 20, bottom: 12 } },
        at: { sm: { gap: 8, style: { padding: { top: 8, left: 16, right: 16, bottom: 8 } } } },
        columns: [
          {
            id: id(),
            width: 24,
            inline: true,
            at: { md: { width: 22 }, sm: { width: 62 } },
            blocks: [
              { id: id(), type: "site", part: "menuButton" },
              { id: id(), type: "site", part: "logo", height: 30 },
            ],
          },
          {
            id: id(),
            width: 52,
            at: { md: { width: 63 }, sm: { width: 3 } },
            blocks: [
              {
                id: id(),
                type: "menu",
                menuId: MAIN_MENU_ID,
                align: "center",
                typography: small(MIST, 16),
                itemHover: { kind: "background", color: GRAPHITE, radius: 30, travel: "slide" },
                at: { md: { typography: small(MIST, 14) } },
                ...hidden("sm"),
              },
            ],
          },
          {
            id: id(),
            width: 24,
            inline: true,
            justify: "end",
            at: { md: { width: 15 }, sm: { width: 35 } },
            blocks: [
              // The phone's menu has the languages, so the header leaves them to it on a phone; on a tablet, the footer (the menu needs the room).
              { id: id(), type: "site", part: "languages", switcher: "dropdown", langText: "code", typography: small(MIST), ...hidden("md", "sm") },
              { id: id(), type: "button", label: t("Sign in"), href: SIGN_IN, variant: "text", size: "sm", typography: { text: { ...small(MIST).text, decoration: "none" } }, ...hidden("md", "sm") },
              { id: id(), type: "button", label: t("Start free"), href: START_HREF, variant: "filled", size: "sm", shape: "pill" },
            ],
          },
        ],
      },
    ],
  };
}

/** A group's name over its links (`.kl-foot`): Stone in Mona Sans, the links in Mist, Paper on hover (the site CSS). */
function footGroup(k: LifeKit, g: Group) {
  return [
    {
      id: k.id(),
      type: "heading",
      level: 2,
      text: g.name,
      className: "kl-foot-head",
      typography: { text: { family: DISPLAY, color: STONE, size: px(14), weight: 600, letterSpacing: { unit: "em", value: -0.005 } } },
      style: { margin: { top: 0, left: 0, right: 0, bottom: -6 } },
    },
    k.rich(
      g.links.map((l) => para({ text: l.name, href: l.href })),
      { className: "kl-foot", typography: { text: { color: MIST, size: px(15), lineHeight: { unit: "", value: 2 } } } },
    ),
  ];
}

const hairline = { border: { style: "solid", color: SEAM, width: { top: 1, left: 0, right: 0, bottom: 0 } } };

function footer(k: LifeKit) {
  const { id, rich } = k;
  const column = (blocks: unknown[], extra: Record<string, unknown> = {}) => ({ id: id(), blocks, ...extra });
  const groups = footerGroups();
  return {
    ...shell("life-footer", "Kaizena Life footer"),
    rows: [
      // 1. What Kaizena Life is, in the front page's words, and the one way in.
      {
        id: id(),
        type: "row",
        layout: "2",
        align: "middle",
        contentMax: 1440,
        background: { type: "color", color: DEEP },
        style: { padding: { top: 56, left: 20, right: 20, bottom: 40 } },
        at: { sm: { gap: 20, style: { padding: { top: 44, left: 20, right: 20, bottom: 32 } } } },
        columns: [
          column([
            { id: id(), type: "site", part: "logo", height: 30 },
            rich([para({ text: t("Your whole life, in one app, with an assistant that gets things done.") })], {
              typography: { text: { color: MIST, size: px(16), lineHeight: { unit: "", value: 1.6 } } },
              style: { margin: { top: -4, left: 0, right: 0, bottom: 0 } },
            }),
          ]),
          column([{ id: id(), type: "button", label: t("Start free"), href: START_HREF, variant: "filled", size: "md", shape: "pill", align: "right", at: { sm: { align: "left" } } }]),
        ],
      },
      // 2. Every page, grouped as the menu is: the site map. Five columns on a computer; on a tablet and a phone the same groups two to a
      // line (a row's lines are the same at every size, so the narrow one is a row of its own).
      ...(["wide", "narrow"] as const).map((fit) => ({
        id: id(),
        type: "row",
        layout: fit === "wide" ? "5" : "2",
        ...(fit === "narrow" && { moreLines: ["2", "1"], stack: false, gap: 28 }),
        contentMax: 1440,
        background: { type: "color", color: DEEP },
        ...hairline,
        style: { padding: { top: 40, left: 20, right: 20, bottom: 48 } },
        ...hidden(...(fit === "wide" ? (["md", "sm"] as const) : (["xl", "lg"] as const))),
        columns: groups.map((g) => column(footGroup(k, g))),
      })),
      // 3. The legal row: the seller (the store's business details), the legal pages; cookies, reporting illegal content, withdrawal and the
      // language switch.
      {
        id: id(),
        type: "row",
        layout: "2",
        align: "middle",
        contentMax: 1440,
        background: { type: "color", color: DEEP },
        ...hairline,
        style: { padding: { top: 24, left: 20, right: 20, bottom: 32 } },
        at: { sm: { gap: 16 } },
        columns: [
          column([
            { id: id(), type: "site", part: "business", className: "kl-seller", typography: { text: { color: STONE, size: px(14) } } },
            rich([para(...legal().flatMap((l, i) => [...(i ? [{ text: "   " }] : []), { text: l.name, href: l.href }]))], {
              className: "kl-foot kl-foot-row",
              typography: { text: { color: STONE, size: px(14) } },
            }),
          ]),
          column(
            [
              { id: id(), type: "site", part: "cookies", typography: { text: { color: STONE, size: px(14) } } },
              { id: id(), type: "site", part: "withdrawal", typography: { text: { color: STONE, size: px(14) } } },
              { id: id(), type: "site", part: "languages", langFlag: false, typography: { text: { color: STONE, size: px(14) } } },
            ],
            // At the right on a computer, at the left on a phone (the site CSS: a column's place along its line is one for every size).
            { inline: true, justify: "end", className: "kl-foot-parts" },
          ),
        ],
      },
    ],
  };
}

export const headerPage = () => lifePage("chrome-header", header, TABLES);
export const footerPage = () => lifePage("chrome-footer", footer, TABLES);

// ---------------------------------------------------------------------------------------------------------------------------------
// The site's CSS and theme from Part 3: ink for every page and for what no page draws (the header, its mega menu, the phone's menu and bar,
// the footer, the blog, the legal pages, the cart, cookies).

const P = ".kz-menu [data-mega-panel]";
export const SITE_CSS = [
  // The header: Ink seen through, a little, as on Flow; its buttons on one line.
  `header.site-header .kz-on-dark{background:rgba(12,13,18,.78)!important;-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}`,
  // The header lies over a page whose first row has a background (its `overlay`); a notice over it (a preview, a demo, test payments) makes
  // it taller than the heroes leave room for, so with one the header stays in the page's flow instead and covers nothing.
  `[data-header-wrap]:has(>p){position:sticky!important}`,
  `header.site-header .kz-btn{white-space:nowrap}`,
  // *Sign in* is a text link, in Mist: an ink page's own CSS paints every button Paper (ink.ts, INK_CSS `body .kz-btn`).
  `header.site-header .kz-btn-text{background:transparent!important;--kz-btn-fill:transparent!important;border-color:transparent!important;color:${MIST}!important;text-decoration:none}`,
  `header.site-header .kz-btn-text:hover{color:${PAPER}!important}`,
  // Features: Ink across the header's width, solid (under the header's blur a panel that lets anything through shows the page behind it),
  // left aligned; a column's name quiet in Stone and Mona Sans, its pages in Mist, Paper on hover. Each colour is `!important`: the menu's own
  // colour is given to everything in it as `color: inherit !important` (its typography), which Flow's site CSS loses to (its column names and
  // the AI manager's Indigo do not show).
  `${P}>div{background:${INK};border-color:${SEAM};box-shadow:0 40px 80px -24px rgba(5,6,9,.7)}`,
  `${P}>div>ul{padding-top:28px;padding-bottom:28px;text-align:left}`,
  `${P}>div>ul>li>a{font-family:"${DISPLAY}",ui-sans-serif,system-ui,sans-serif;font-size:14px;font-weight:600;color:${STONE}!important;letter-spacing:-.005em}`,
  `${P} li a:hover{color:${PAPER}!important;text-decoration:none}${P} li li a{font-size:15px;color:${MIST}!important}`,
  // The assistant's card (the fifth): Graphite with a hairline, its name in Indigo (the assistant's colour), its line in Mist.
  `${P}>div>ul>li:nth-child(5){background:${GRAPHITE};border:1px solid ${SEAM};border-radius:14px;padding:20px 22px}`,
  `${P}>div>ul>li:nth-child(5)>a{color:${INDIGO}!important;font-size:17px}${P}>div>ul>li:nth-child(5) li a{min-height:0;line-height:1.5}`,
  // The line under the columns: Integrations, then See every feature in Indigo, over one hairline across the panel.
  `${P}>div>ul>li:nth-child(n+6){width:auto!important;border-top:1px solid ${SEAM};padding-top:18px}`,
  `${P}>div>ul>li:nth-child(6){padding-right:24px}${P}>div>ul>li:nth-child(7){flex:1;margin-left:-24px}`,
  `${P}>div>ul>li:nth-child(n+6)>a{font-family:Inter,ui-sans-serif,system-ui,sans-serif;font-size:15px;font-weight:500;color:${MIST}!important;letter-spacing:0}${P}>div>ul>li:nth-child(7)>a{color:${INDIGO}!important}`,
  `${P}>div>ul>li:nth-child(n+6)>a:hover{color:${PAPER}!important}`,
  // The footer: the groups' links in Mist, Paper and underlined on hover; the legal links and the seller each in a line.
  `.kl-foot a{color:inherit;text-decoration:none}.kl-foot a:hover{color:${PAPER};text-decoration:underline;text-underline-offset:4px}`,
  `.kl-foot-row p{display:flex;flex-wrap:wrap;column-gap:20px;row-gap:4px}`,
  `.kl-seller address{flex-direction:row;flex-wrap:wrap;column-gap:20px;row-gap:2px}.kl-foot-parts{column-gap:20px;row-gap:8px;flex-wrap:wrap}`,
  `@media (max-width:767px){.kl-foot-parts{justify-content:flex-start!important}}`,
].join("\n");

/** The store's theme as read on 10 December 2026 (commerce.stores.theme, md5 99af4ff6e80b1d4cfef56f2f1093cce8 as Postgres works it out). */
export const THEME_NOW = {
  base: "minimal",
  savedId: null,
  settings: {
    dark: { text: "#ffffff", muted: "#a9a9b0", accent: "#0975e2", border: "#38383a", surface: "#1c1c1e", accentText: "#ffffff", background: "#000000" },
    mode: "dark",
    fonts: { body: "Geist", heading: "Geist" },
    light: { text: "#0b0d12", muted: "#59595f", accent: "#0068da", border: "#ebecf0", surface: "#ffffff", accentText: "#ffffff", background: "#f4f5f8" },
    layout: { width: "normal", maxWidth: 1152, headerAlign: "left", headerBackground: "page" },
    buttons: { style: "filled", corners: "pill" },
    corners: { cards: "medium", fields: "small" },
    checkout: { mark: false, fields: "outlined", background: "page" },
    headings: { case: "normal", weight: "bold" },
    breakpoints: { lg: 1024, md: 768, xl: 1280 },
    productCards: { align: "left", image: "square", style: "plain" },
    visitorSwitch: false,
  },
};

type Theme = { base: string; savedId: string | null; settings: Record<string, unknown> };

/**
 * The theme from Part 3: the store's own, made ink as Flow's (`inkTheme()`): ink in both colour sets (the site is dark by design), dark, no
 * visitor switch, and Flow's fonts (headings in Mona Sans, words in Inter, site-map.md: "the same fonts"); as Flow's, headings semibold and the
 * content as wide as Flow's (1,440), so the mega menu's columns line up with the header. The rest is kept.
 */
export function lifeInkTheme(current: Theme): Theme {
  const ink = { text: PAPER, muted: STONE, accent: PAPER, border: SEAM, surface: GRAPHITE, accentText: INK, background: INK };
  const s = current.settings;
  return {
    ...current,
    settings: {
      ...s,
      mode: "dark",
      visitorSwitch: false,
      light: ink,
      dark: ink,
      fonts: { ...(s.fonts as Record<string, unknown>), heading: DISPLAY, body: "Inter" },
      headings: { ...(s.headings as Record<string, unknown>), weight: "semibold" },
      layout: { ...(s.layout as Record<string, unknown>), maxWidth: 1440 },
    },
  };
}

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
const partsOf = (page: unknown) => (JSON.stringify(page).match(/"part":"\w+"/g) ?? []).map((p) => p.slice(8, -1));
const linkOf = (e: Entry) => (e.link.kind === "page" ? `/${e.link.slug}` : e.link.kind === "blog" ? "/blog" : e.link.url);

/** Every page of the site map (site-map.md, *The pages*), by address, the front page aside (the logo is its link). */
const EVERY_PAGE = [
  "/features", "/assistant", "/today", "/tasks-and-projects", "/families", "/shopping-list", "/money", "/training", "/contacts", "/community",
  "/studio", "/integrations", "/use-cases", "/use-cases/the-entrepreneur", "/use-cases/the-organiser", "/plans", "/about", "/support", "/blog",
  "/privacy", "/terms", "/accessibility", "/account-deletion",
];
/** The addresses that redirect from Part 3 (site-map.md, *Redirects*): no link of the chrome goes to one. */
const REDIRECTED = ["/pricing", "/privacy-policy", "/terms-and-conditions", "/products", "/use-cases/the-family", "/use-cases/the-biohacker", "/use-cases/the-community", "/running-analyzer"];
const ALLOWED_OUT = [START_HREF, SIGN_IN, FLOW];

function linksAreGood(links: string[]) {
  for (const href of links) {
    expect(href, "no # link").not.toMatch(/^#/);
    expect(REDIRECTED, `${href} redirects from Part 3`).not.toContain(href);
    if (!href.startsWith("/")) expect(ALLOWED_OUT, `${href} leaves the site`).toContain(href);
    else expect(EVERY_PAGE, `${href} is a page of the site map`).toContain(href);
  }
}

it("makes the main menu the menu editor would save: Features as the site map's mega menu, then For families, Pricing, Blog and About", () => {
  const menu = mainMenu();
  const parsed = menuInput.safeParse(menu);
  expect(parsed.success ? [] : parsed.error.issues).toEqual([]);
  const items = menu.items;
  const en = (i: Entry) => i.label["en-GB"];
  expect(items.filter((i) => i.depth === 0).map(en)).toEqual(["Features", "For families", "Pricing", "Blog", "About"]);
  expect(items[0].mega).toEqual({ columns: 5 });
  // Under Features: the four columns, the assistant's card, then the line under them.
  const under = items.slice(1, items.findIndex((i, n) => n > 0 && i.depth === 0));
  expect(under.filter((i) => i.depth === 1).map(en)).toEqual(["Your day", "Home", "You", "Made for", "The assistant", "Integrations", "See every feature"]);
  expect(under.filter((i) => i.depth === 2).map(linkOf)).toEqual([
    "/today", "/tasks-and-projects", "/families", "/shopping-list", "/money", "/training", "/contacts", "/community", "/studio",
    "/families", "/use-cases/the-entrepreneur", "/use-cases/the-organiser", "/use-cases", "/assistant",
  ]);
  linksAreGood(items.map(linkOf));
  mkdirSync(OUT, { recursive: true });
  writeFileSync(path.join(OUT, "life-main-menu.json"), JSON.stringify(menu));
});

it("makes the footer menu the menu editor would save, every page of the site map in it", () => {
  const menu = footerMenu();
  const parsed = menuInput.safeParse(menu);
  expect(parsed.success ? [] : parsed.error.issues).toEqual([]);
  const links = menu.items.map(linkOf);
  for (const href of EVERY_PAGE) expect(links).toContain(href);
  linksAreGood(links);
  writeFileSync(path.join(OUT, "life-footer-menu.json"), JSON.stringify(menu));
});

it("builds the header as the editor would save it: the logo, the menu, the language, Sign in and Start free, and no shop part", () => {
  const page = headerPage();
  const checked = checkPage("life-chrome-header", page);
  expect(checked.errors).toEqual([]);
  expect(checked.blocking).toBe(0);
  expect(checked.claims).toEqual([]);
  expect(JSON.stringify(headerPage())).toBe(JSON.stringify(page));
  expect(JSON.stringify(page)).toContain(`"menuId":"${MAIN_MENU_ID}"`);
  expect(partsOf(page)).toEqual(["menuButton", "logo", "languages"]);
  // The shop's parts stay off the header (site-map.md, *Taken off*: the wishlist; the cart and My account are not this site's).
  expect(partsOf(page)).not.toContain("wishlist");
  const buttons = page.rows[0].columns[2].blocks.filter((b) => b.type === "button") as { label: string; href: string; visibility?: unknown }[];
  expect(buttons.map((b) => [b.label, b.href])).toEqual([["Sign in", SIGN_IN], ["Start free", START_HREF]]);
  // On a phone: the menu button, the logo and Start free.
  expect(buttons[1].visibility).toBeUndefined();
  linksAreGood(hrefs(page));
});

it("builds the footer with every page of the site map, the seller, the legal row and the language switch", () => {
  const page = footerPage();
  const checked = checkPage("life-chrome-footer", page);
  expect(checked.errors).toEqual([]);
  expect(checked.blocking).toBe(0);
  expect(checked.claims).toEqual([]);
  expect(JSON.stringify(footerPage())).toBe(JSON.stringify(page));
  const links = hrefs(page);
  for (const href of EVERY_PAGE) expect(links).toContain(href);
  expect(links).toContain(SIGN_IN);
  expect(links).toContain(FLOW);
  linksAreGood(links);
  // The seller from the store's business details (Part 3 sets its address to support@kaizenalife.com), cookies with reporting illegal
  // content, withdrawal (the law asks for it in every footer, site-layout.ts `footerRequired`) and one language switch.
  expect(partsOf(page)).toEqual(["logo", "business", "cookies", "withdrawal", "languages"]);
  expect(JSON.stringify(page)).not.toMatch(/Continuous improvement|andre@/);
});

it("writes the site's CSS and an ink theme the theme editor accepts", () => {
  expect(SITE_CSS).not.toContain("<");
  expect(SITE_CSS.length).toBeLessThan(4_000);
  expect(cssProblem(SITE_CSS)).toBeNull();
  const theme = lifeInkTheme(THEME_NOW);
  const parsed = storeThemeInput.safeParse(theme);
  expect(parsed.success ? [] : parsed.error.issues).toEqual([]);
  expect(theme.settings).toMatchObject({
    mode: "dark",
    light: { background: INK, text: PAPER },
    dark: { background: INK, accent: PAPER },
    fonts: { heading: DISPLAY, body: "Inter" },
    checkout: THEME_NOW.settings.checkout,
    breakpoints: THEME_NOW.settings.breakpoints,
  });
  mkdirSync(OUT, { recursive: true });
  writeFileSync(path.join(OUT, "life-site.css"), SITE_CSS);
  writeFileSync(path.join(OUT, "life-theme.json"), JSON.stringify(theme));
});

it("has every line of the chrome in each language its table has, and no line the chrome no longer says", () => {
  headerPage();
  const lines = linesSaid();
  footerPage();
  for (const line of linesSaid()) lines.add(line);
  mainMenu();
  footerMenu();
  for (const line of linesSaid()) lines.add(line);
  for (const loc of LOCALES) {
    const own = TABLES[loc];
    if (!own || Object.keys(own).length === 0) continue;
    expect([...lines].filter((line) => !(line in own)), `${loc}: lines without a translation`).toEqual([]);
    expect(Object.keys(own).filter((line) => !lines.has(line)), `${loc}: lines the chrome no longer says`).toEqual([]);
  }
  // English only for now: every label of both menus is in English.
  for (const e of [...mainMenu().items, ...footerMenu().items]) expect(e.label["en-GB"]).toBeTruthy();
});

// The wishlist has no store switch (src/components/product-parts.tsx `block.wishlist !== false`): its heart beside a product's title
// goes when the store's product layout says so. Life has no layout of its own (the built-in one draws its product pages), so Part 3
// gives it this one: the built-in layout with the heart off, nothing else changed. Product cards keep their heart (product-card.tsx,
// no setting): that needs code, and Life's only product list, /products, is redirected to /plans.
export const productLayout = () => ({
  ...DEFAULT_PRODUCT_LAYOUT,
  title: "Kaizena Life",
  slug: "kaizena-life",
  rows: DEFAULT_PRODUCT_LAYOUT.rows.map((row) => ({
    ...row,
    columns: row.columns.map((column) => ({
      ...column,
      blocks: column.blocks.map((block) => (block.type === "product" && block.part === "title" ? { ...block, wishlist: false } : block)),
    })),
  })),
});

it("writes a product layout like the built-in one with the wishlist heart off", () => {
  const layout = productLayout();
  const parsed = pageInput.safeParse(layout);
  expect(parsed.success ? [] : parsed.error.issues).toEqual([]);
  const parts = productBlocks(layout);
  expect(parts.map((b) => b.part)).toEqual(productBlocks(DEFAULT_PRODUCT_LAYOUT).map((b) => b.part));
  expect(parts.filter((b) => b.wishlist === false).map((b) => b.part)).toEqual(["title"]);
  mkdirSync(OUT, { recursive: true });
  writeFileSync(path.join(OUT, "life-product-layout.json"), JSON.stringify(layout));
});
