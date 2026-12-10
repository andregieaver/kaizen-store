// KaizenaLabs' chrome by daylight (phase 1, 10 December 2026): the header, the footer, the two menus, the site's CSS and its theme, which
// make daylight the whole site's look, so the pages the platform draws (the blog, the legal pages, cookies) are light too. It writes them to
// the system's temporary folder (`kaizena-site-pages`, `labs-*`), and the SQL that publishes them is written from those files (site-map.md).
//
// What it replaces, read from production on 10 December 2026: the header `custom-header` (`5108ab8f`, md5 2990c3c9df587cbc7e542257ae15e953:
// the logo, the main menu in bold blue, the markets, the menu button and the account), the footer `custom-footer` (`8b38d9d3`, md5
// 846201c7a50eb658256a3ff5ba03d5ea: the logo, the business and cookies over a blurred picture; *Our Projects* with two links that led
// nowhere, `/projects/laizena-life` and `/projects/kaizena-flow`; *Stay in the loop* and its newsletter window), the menus *Main menu*
// (`895fc750`, items md5 f72b1b11894cc78eb5c5e532a9c5136b) and *Footer menu* (`f36c6fbc`, items md5 11903e69d57c2fbd4ada7712c76de6db, two
// pages that do not exist, `flow` and `life`), the theme (`THEME_NOW`) and the site CSS (803 characters: the gradient words and eyebrows).
//
// The header: the logo, the menu (Projects, its two projects under it, and The lab), the account as before, and one action, *Stay in the
// loop*, which opens the newsletter's window. The footer: the logo and the lab in a line, the projects, the newsletter, then the seller (the
// store's business details), cookies, withdrawal (the law asks for it in every footer, site-layout.ts `footerRequired`) and the markets,
// moved down from the header; the newsletter's window is the footer's row as it was, its id and form kept.
//
// Phase 2 (the owner's answers, 10 December 2026): the menu adds Investors and News (the store's blog, `/blog`), the header's action is
// *Contact us*, and the footer gains a column for the lab's own pages (About, Investors, News, Contact).
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { expect, it } from "vitest";

import { cssProblem } from "../../src/lib/custom-css";
import { menuInput } from "../../src/lib/navigation-schema";
import { storeThemeInput } from "../../src/lib/theme-schema";
import { DISPLAY, INK, MIST, PAPER, SEAM, STONE, px } from "../site-pages/ink";
import { checkPage, para } from "../site-pages/parts";
import {
  CANVAS,
  IRIS,
  LINE,
  LOCALES,
  NEWSLETTER,
  QUIET,
  RAISED,
  SHADE,
  SITE_CSS,
  WORDS,
  contrast,
  daylight,
  inLanguage,
  labsSite,
  linesLooked,
  tableOf,
  translated,
  translationChecks,
  wide,
  type LabsKit,
} from "./labs";

const OUT = path.join(tmpdir(), "kaizena-site-pages");

/** The store *KaizenaLabs* and the rows and menus the switch writes over (production, 10 December 2026). */
export const STORE = "0501787f-f8bc-476b-bfe0-c7467b443f05";
export const HEADER_ROW = "5108ab8f-d432-4cf3-887a-f68a6ebf094d";
export const FOOTER_ROW = "8b38d9d3-6bc8-4f58-8b53-bc9021d82ca0";
export const MAIN_MENU_ID = "895fc750-a2eb-4ff7-8b2e-54ba0759eb86";
export const FOOTER_MENU_ID = "f36c6fbc-fade-487f-8e71-da9456319c04";
/** The footer's newsletter window as it is live: kept whole (its id, its key and the form it holds). */
export const NEWSLETTER_ROW = {
  id: "9d9c174b-0efd-44e8-9bc6-c8da76ca6eae",
  type: "row",
  modal: { key: "newsletter", name: "Newsletter", size: "md", triggers: { className: "open-newsletter" }, frequency: "always" },
  layout: "1",
  columns: [{ id: "120d8042-af15-4c50-ac2a-8f8fe2fdff6d", blocks: [{ id: "639b3dc5-98a5-4cb0-ae4c-281f3160f96f", type: "form", formId: "783a8276-c5b7-4dc3-84ba-2faeae21a147" }] }],
};

// ---------------------------------------------------------------------------------------------------------------------------------
// The menus.

type Entry = { label: Record<string, string>; link: { kind: "page"; slug: string } | { kind: "blog" }; depth: number };
/** A label in English and each of the store's other languages (labs.ts, *The site in Norwegian*). */
const label = (en: string) => ({ "en-GB": en, ...Object.fromEntries(LOCALES.map((l) => [l, inLanguage(l, "chrome", en)])) });
const page = (slug: string, en: string, depth: number): Entry => ({ label: label(en), link: { kind: "page", slug }, depth });
/** The news: the store's first blog, at `/blog`, drawn by the News page (its `blog` role). */
const news = (depth: number): Entry => ({ label: label("News"), link: { kind: "blog" }, depth });

export const mainMenu = () => ({
  name: "Main menu",
  items: [
    page("projects", "Projects", 0),
    page("projects/flow", "Kaizena Flow", 1),
    page("projects/life", "Kaizena Life", 1),
    page("the-lab", "The lab", 0),
    page("investors", "Investors", 0),
    news(0),
  ],
});
export const footerMenu = () => ({
  name: "Footer menu",
  items: [
    page("projects/flow", "Kaizena Flow", 0),
    page("projects/life", "Kaizena Life", 0),
    page("the-lab", "About the lab", 0),
    page("investors", "Investors", 0),
    news(0),
    page("contact", "Contact", 0),
  ],
});

// ---------------------------------------------------------------------------------------------------------------------------------
// The header and the footer, written in ink terms and printed by daylight.

const shell = (slug: string, title: string) => ({ seo: { title: "", description: "" }, slug, title, tags: [], categories: [], thumbnail: null, aiAssistants: true, searchEngines: true });
const hidden = (...at: ("xl" | "lg" | "md" | "sm")[]) => ({ visibility: { hideAt: at } });
const small = (color: string, size = 14) => ({ text: { color, size: px(size), weight: 500 } });

function header(k: LabsKit) {
  const { id } = k;
  return daylight({
    ...shell("custom-header", "Custom Header"),
    // Over a page whose first row has its own background (every hero), as the siblings' headers: the hero's padding leaves room for it.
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
        background: { type: "color", color: INK },
        style: { padding: { top: 12, left: 20, right: 20, bottom: 12 } },
        at: { sm: { gap: 8, style: { padding: { top: 8, left: 16, right: 16, bottom: 8 } } } },
        columns: [
          {
            id: id(),
            width: 24,
            inline: true,
            at: { md: { width: 26 }, sm: { width: 50 } },
            blocks: [
              { id: id(), type: "site", part: "menuButton" },
              { id: id(), type: "site", part: "logo", height: 30 },
            ],
          },
          {
            id: id(),
            width: 52,
            at: { md: { width: 44 }, sm: { width: 3 } },
            blocks: [
              {
                id: id(),
                type: "menu",
                menuId: MAIN_MENU_ID,
                align: "center",
                typography: small(MIST, 16),
                itemHover: { kind: "background", color: SHADE, radius: 30, travel: "slide" },
                ...hidden("sm"),
              },
            ],
          },
          {
            id: id(),
            width: 24,
            inline: true,
            justify: "end",
            at: { md: { width: 30 }, sm: { width: 47 } },
            blocks: [
              { id: id(), type: "site", part: "account", typography: small(MIST), ...hidden("sm") },
              { id: id(), type: "button", label: "Contact us", href: "/contact", variant: "filled", size: "sm", shape: "pill" },
            ],
          },
        ],
      },
    ],
  });
}

const hairline = { border: { style: "solid", color: SEAM, width: { top: 1, left: 0, right: 0, bottom: 0 } } };
/** A group's name in the footer: Stone in Mona Sans (Quiet by daylight). */
const footHead = (k: LabsKit, text: string) => ({
  id: k.id(),
  type: "heading",
  level: 2,
  text,
  typography: { text: { family: DISPLAY, color: STONE, size: px(14), weight: 600, letterSpacing: { unit: "em", value: -0.005 } } },
  style: { margin: { top: 0, left: 0, right: 0, bottom: -6 } },
});

function footer(k: LabsKit) {
  const { id, rich } = k;
  // The footer's ground is Shade, a step under the page (the siblings' footer is a step under Ink): written as it is, not swapped.
  const ground = { type: "color", color: SHADE };
  return daylight({
    ...shell("custom-footer", "Custom Footer"),
    rows: [
      {
        id: id(),
        type: "row",
        layout: "4",
        contentMax: 1200,
        gap: 48,
        background: ground,
        ...hairline,
        style: { padding: { top: 64, left: 24, right: 24, bottom: 48 } },
        at: { sm: { gap: 32, style: { padding: { top: 48, left: 20, right: 20, bottom: 32 } } } },
        columns: [
          {
            id: id(),
            blocks: [
              { id: id(), type: "site", part: "logo", height: 30 },
              rich([para({ text: "We use AI to fast-forward development in creative and meaningful ways." })], {
                typography: { text: { color: MIST, size: px(16), lineHeight: { unit: "", value: 1.6 } } },
                style: { margin: { top: 4, left: 0, right: 0, bottom: 0 } },
              }),
            ],
          },
          {
            id: id(),
            blocks: [
              footHead(k, "Our projects"),
              rich([para({ text: "Kaizena Flow", href: "/projects/flow" }), para({ text: "Kaizena Life", href: "/projects/life" })], {
                className: "kl-foot",
                typography: { text: { color: MIST, size: px(15), lineHeight: { unit: "", value: 2 } } },
              }),
            ],
          },
          {
            id: id(),
            blocks: [
              footHead(k, "The lab"),
              rich(
                [
                  para({ text: "About the lab", href: "/the-lab" }),
                  para({ text: "Investors", href: "/investors" }),
                  para({ text: "News", href: "/blog" }),
                  para({ text: "Contact", href: "/contact" }),
                ],
                { className: "kl-foot", typography: { text: { color: MIST, size: px(15), lineHeight: { unit: "", value: 2 } } } },
              ),
            ],
          },
          {
            id: id(),
            blocks: [
              footHead(k, "Stay in the loop"),
              { id: id(), type: "button", label: "Join our newsletter", href: NEWSLETTER, className: "open-newsletter", variant: "filled", size: "md", shape: "pill" },
            ],
          },
        ],
      },
      {
        id: id(),
        type: "row",
        layout: "2",
        align: "middle",
        contentMax: 1200,
        background: ground,
        ...hairline,
        style: { padding: { top: 24, left: 24, right: 24, bottom: 32 } },
        at: { sm: { gap: 16, style: { padding: { top: 24, left: 20, right: 20, bottom: 32 } } } },
        columns: [
          { id: id(), blocks: [{ id: id(), type: "site", part: "business", className: "kl-seller", typography: { text: { color: STONE, size: px(14) } } }] },
          {
            id: id(),
            inline: true,
            justify: "end",
            className: "kl-foot-parts",
            blocks: [
              { id: id(), type: "site", part: "cookies", typography: { text: { color: STONE, size: px(14) } } },
              { id: id(), type: "site", part: "withdrawal", typography: { text: { color: STONE, size: px(14) } } },
              { id: id(), type: "site", part: "markets", typography: { text: { color: STONE, size: px(14) } } },
            ],
          },
        ],
      },
      NEWSLETTER_ROW,
    ].map((row) => (row === NEWSLETTER_ROW ? row : wide(row))),
  });
}

// Each in English with its Norwegian.
export const headerPage = () => translated(header(labsSite("chrome-header")), "chrome");
export const footerPage = () => translated(footer(labsSite("chrome-footer")), "chrome");

// ---------------------------------------------------------------------------------------------------------------------------------
// The theme.

/** The store's theme as read on 10 December 2026 (commerce.stores.theme, md5 d9765b1bd64a71a55fe744d239b7097d as Postgres works it out). */
export const THEME_NOW = {
  base: "minimal",
  savedId: null,
  settings: {
    dark: { text: "#ededed", muted: "#a3a3a3", accent: "#ededed", border: "#2e2e2e", surface: "#1c1c1c", accentText: "#0a0a0a", background: "#0a0a0a" },
    mode: "light",
    fonts: { body: "Nunito", heading: "Poppins" },
    light: { text: "#171717", muted: "#525252", accent: "#171717", border: "#e5e5e5", surface: "#f5f5f4", accentText: "#ffffff", background: "#ffffff" },
    layout: { width: "normal", maxWidth: 1600, headerAlign: "left", headerBackground: "page" },
    buttons: { style: "filled", corners: "pill" },
    corners: { cards: "medium", fields: "small" },
    elements: { p: { typography: { text: { size: { unit: "px", value: 18 } } } }, button: { radius: 99, shadow: "md", typography: { text: { color: "#ffffff" } } } },
    headings: { case: "normal", weight: "semibold" },
    breakpoints: { lg: 1024, md: 768, xl: 1280 },
    productCards: { align: "left", image: "square", style: "raised" },
    visitorSwitch: false,
  },
};

type Theme = { base: string; savedId: string | null; settings: Record<string, unknown> };

/**
 * The theme by daylight: the siblings' (docs/life-pages/chrome.test.ts, `lifeInkTheme()`) with the light palette in both colour sets (the
 * site is light by design), light, no visitor switch, headings in Mona Sans and words in Inter, as wide as theirs (1,440); the main button
 * Ink with Paper words (the theme's accent), so the white words the owner set on every button go. The rest is kept.
 */
export function labsTheme(current: Theme): Theme {
  const day = { text: INK, muted: QUIET, accent: INK, border: LINE, surface: RAISED, accentText: PAPER, background: CANVAS };
  const s = current.settings;
  const elements = (s.elements ?? {}) as Record<string, Record<string, unknown>>;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the key is left out on purpose
  const { typography: _white, ...button } = elements.button ?? {};
  return {
    ...current,
    settings: {
      ...s,
      mode: "light",
      visitorSwitch: false,
      light: day,
      dark: day,
      fonts: { ...(s.fonts as Record<string, unknown>), heading: DISPLAY, body: "Inter" },
      headings: { ...(s.headings as Record<string, unknown>), weight: "semibold" },
      layout: { ...(s.layout as Record<string, unknown>), maxWidth: 1440 },
      // A new row as wide as the page, as the siblings' (their theme's `elements.row`; labs.ts `wide()` makes the generated rows so).
      elements: { ...elements, button, row: { ...(elements.row ?? {}), width: "full" } },
      productCards: { ...(s.productCards as Record<string, unknown>), style: "plain" },
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------------------------

const hrefs = (value: unknown): string[] => JSON.stringify(value).match(/"href":"[^"]*"/g)?.map((h) => h.slice(8, -1)) ?? [];
const partsOf = (p: unknown) => (JSON.stringify(p).match(/"part":"\w+"/g) ?? []).map((x) => x.slice(8, -1));
const PAGES = ["/projects", "/projects/flow", "/projects/life", "/the-lab", "/investors", "/blog", "/contact"];

it("keeps every colour pair of the daylight palette readable", () => {
  for (const [fore, back] of [
    [INK, CANVAS],
    [WORDS, CANVAS],
    [QUIET, CANVAS],
    [IRIS, CANVAS],
    [WORDS, RAISED],
    [QUIET, RAISED],
    [IRIS, RAISED],
    [WORDS, SHADE],
    [QUIET, SHADE],
    [IRIS, "#dfe2fb"],
    [WORDS, "#dfe2fb"],
    [PAPER, INK],
  ])
    expect(contrast(fore, back), `${fore} on ${back}`).toBeGreaterThanOrEqual(4.5);
});

it("makes both menus the menu editor would save, every link a page of the site", () => {
  for (const menu of [mainMenu(), footerMenu()]) {
    const parsed = menuInput.safeParse(menu);
    expect(parsed.success ? [] : parsed.error.issues).toEqual([]);
    for (const e of menu.items) expect(PAGES).toContain(e.link.kind === "blog" ? "/blog" : `/${e.link.slug}`);
  }
  expect(mainMenu().items.filter((e) => e.depth === 0).map((e) => e.label["en-GB"])).toEqual(["Projects", "The lab", "Investors", "News"]);
  mkdirSync(OUT, { recursive: true });
  writeFileSync(path.join(OUT, "labs-main-menu.json"), JSON.stringify(mainMenu()));
  writeFileSync(path.join(OUT, "labs-footer-menu.json"), JSON.stringify(footerMenu()));
});

it("builds the header: the logo, the menu, the account and Contact us", () => {
  const p = headerPage();
  const checked = checkPage("labs-chrome-header", p);
  expect(checked.errors).toEqual([]);
  expect(checked.blocking).toBe(0);
  expect(checked.claims).toEqual([]);
  expect(JSON.stringify(headerPage())).toBe(JSON.stringify(p));
  expect(JSON.stringify(p)).toContain(`"menuId":"${MAIN_MENU_ID}"`);
  expect(partsOf(p)).toEqual(["menuButton", "logo", "account"]);
  expect(hrefs(p)).toEqual(["/contact"]);
  expect(JSON.stringify(p)).not.toMatch(/white-text|#435aa2|#405aaa/);
});

it("builds the footer: the projects' links mended, the newsletter, the seller, cookies, withdrawal and the markets, and the window kept whole", () => {
  const p = footerPage();
  const checked = checkPage("labs-chrome-footer", p);
  expect(checked.errors).toEqual([]);
  expect(checked.blocking).toBe(0);
  expect(checked.claims).toEqual([]);
  expect(JSON.stringify(footerPage())).toBe(JSON.stringify(p));
  for (const href of hrefs(p)) expect([...PAGES, NEWSLETTER]).toContain(href);
  expect(hrefs(p)).not.toContain("/projects/laizena-life");
  expect(partsOf(p)).toEqual(["logo", "business", "cookies", "withdrawal", "markets"]);
  expect(p.rows.at(-1)).toEqual(NEWSLETTER_ROW);
  expect(JSON.stringify(p)).not.toMatch(/andre@|Kaizen Life/);
});

it("writes the site's CSS and a daylight theme the theme editor accepts", () => {
  expect(SITE_CSS).not.toContain("<");
  expect(SITE_CSS.length).toBeLessThan(4_000);
  expect(cssProblem(SITE_CSS)).toBeNull();
  const theme = labsTheme(THEME_NOW);
  const parsed = storeThemeInput.safeParse(theme);
  expect(parsed.success ? [] : parsed.error.issues).toEqual([]);
  expect(theme.settings).toMatchObject({
    mode: "light",
    light: { background: CANVAS, text: INK, accent: INK, accentText: PAPER },
    dark: { background: CANVAS },
    fonts: { heading: DISPLAY, body: "Inter" },
    breakpoints: THEME_NOW.settings.breakpoints,
    elements: { row: { width: "full" }, button: { radius: 99, shadow: "md" } },
  });
  expect(JSON.stringify(theme)).not.toContain("#ffffff");
  mkdirSync(OUT, { recursive: true });
  writeFileSync(path.join(OUT, "labs-site.css"), SITE_CSS);
  writeFileSync(path.join(OUT, "labs-theme.json"), JSON.stringify(theme));
  // The theme as read, for publish.py's check of it against production's md5.
  writeFileSync(path.join(OUT, "labs-theme-now.json"), JSON.stringify(THEME_NOW));
});

it("has the header, the footer and the menus in Norwegian, and its table only what they say", () => {
  translationChecks(checkPage("labs-chrome-header", headerPage()).page as never, ["Custom Header"]);
  translationChecks(checkPage("labs-chrome-footer", footerPage()).page as never, ["Custom Footer"]);
  for (const menu of [mainMenu(), footerMenu()]) for (const e of menu.items) expect(e.label["nb-NO"], e.label["en-GB"]).toBeTruthy();
  expect(mainMenu().items.filter((e) => e.depth === 0).map((e) => e.label["nb-NO"])).toEqual(["Prosjekter", "Laben", "Investorer", "Nyheter"]);
  const said = linesLooked();
  expect(Object.keys(tableOf("nb-NO", "chrome")).filter((line) => !said.has(line))).toEqual([]);
});
