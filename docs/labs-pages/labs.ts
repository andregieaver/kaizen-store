// KaizenaLabs' own pages (kaizenalabs.com, the store *KaizenaLabs*; docs/labs-pages/site-map.md): the company that builds and keeps Kaizena
// Flow and Kaizena Life, in its siblings' look by daylight (the owner, 10 December 2026: "the same color scheme, style choices and fonts as
// Flow and Life, but with a light theme"). Phase 1 is the look only, with the words the site already had; phase 2 writes them anew.
//
// A page is written in the siblings' terms, with their kit (docs/site-pages/ink.ts and ink-rows.ts: Mona Sans headlines in two halves, the
// product's own windows, hairlines rather than cards), then printed in daylight by `daylight()`: every colour of the ink palette swapped for
// its counterpart on Paper in one pass (Ink and Paper trade places, Graphite becomes a raised white, the hairlines and the words darken,
// Indigo deepens to Iris so it reads on Paper). The product windows are the one thing not swapped: they stay as dark as Flow and Life
// really are, set into the light page (the site's one memorable touch: the lab's bench, with what it has made on it).
import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, it } from "vitest";

import { findClaims } from "../../src/lib/claims";
import { RESERVED_STORE_PAGE_SLUGS, pageSlugProblem, type PageContent, type PageText } from "../../src/lib/page-content";
import { cleanTranslations, mapTexts, translationOf } from "../../src/lib/page-translation";
import { BACKDROP, DISPLAY, GRAPHITE, INDIGO, INK, MIST, PAPER, SAFFRON, SEAM, STONE, px, quiet, type Run } from "../site-pages/ink";
import { inkPageDoc, inkSite, type Item, type WinPart } from "../site-pages/ink-rows";
import { checkPage, margin, pad } from "../site-pages/parts";

export { quiet, type Item, type Run, type WinPart };

// ---------------------------------------------------------------------------------------------------------------------------------
// The palette by daylight. Contrast (`contrast()`, checked in chrome.test.ts): on Canvas, Ink 17.3:1, Words 8.1:1, Quiet 5.2:1, Iris 5.7:1; on
// Raised and on the footer's Shade each stays above 4.7:1; Paper on Ink (the main button) 17.3:1.

/** The page: the siblings' Paper, a warm white. */
export const CANVAS = PAPER;
/** Raised: a band that stands apart (the siblings' Graphite). */
export const RAISED = "#fbfaf7";
/** The footer's ground: a step under the page, as the siblings' footer is a step under Ink. */
export const SHADE = "#ebe9e3";
/** Hairlines. */
export const LINE = "#dcdad3";
/** Words (the siblings' Mist). */
export const WORDS = "#464854";
/** The quiet half of a headline and small print (the siblings' Stone). */
export const QUIET = "#62656f";
/** The siblings' Indigo deepened for daylight: the AI's marks, the icons, and links. */
export const IRIS = "#444cc0";
/** A window's backdrop by daylight: a morning haze of Iris behind the window's top, falling away to the page. */
export const MORNING = ["#dfe2fb", "#e9e8f3", "#f0efeb"] as const;

const DAY: Record<string, string> = {
  [INK]: CANVAS,
  [PAPER]: INK,
  [GRAPHITE]: RAISED,
  [SEAM]: LINE,
  [MIST]: WORDS,
  [STONE]: QUIET,
  [INDIGO]: IRIS,
  [BACKDROP.colors[0]]: MORNING[0],
  [BACKDROP.colors[1]]: MORNING[1],
  [BACKDROP.colors[2]]: MORNING[2],
};

/** A page, a row or a block in the siblings' colours, printed by daylight: each ink colour swapped once, every product window left dark. */
export function daylight<T>(value: T): T {
  if (typeof value === "string") return (DAY[value.toLowerCase()] ?? value) as T;
  if (Array.isArray(value)) return value.map((v) => daylight(v)) as T;
  if (value && typeof value === "object") {
    if ((value as { type?: unknown }).type === "appPreview") return value;
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, daylight(v)])) as T;
  }
  return value;
}

/** WCAG's contrast ratio between two colours written `#rrggbb`. */
export function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The site's addresses.

export const FLOW_SITE = "https://kaizenaflow.com";
export const LIFE_SITE = "https://kaizenalife.com";
/** The newsletter's window, a row of the footer: a link to it opens it on any page (src/lib/page-modal.ts). */
export const NEWSLETTER = "#modal-newsletter";

// ---------------------------------------------------------------------------------------------------------------------------------
// The products' windows (D916: drawn from parts, an illustration, never data), as the siblings' own front pages draw them.

/** Kaizena Flow's Home with the AI manager's morning briefing (docs/site-pages/home.test.ts), short enough for a window half a page wide. */
export const FLOW_BRIEFING = (o: { side: boolean }): { bar: string; side?: string[]; sideTitle?: string; parts: WinPart[]; alt: string } => ({
  bar: "Home",
  ...(o.side ? { side: ["Home", "Orders", "Customers", "Support", "Deals", "Projects"], sideTitle: "Kaizena Flow" } : {}),
  parts: [
    { kind: "title", title: "Good morning, Eva", aside: "Your briefing", asideTone: "accent", asidePill: true },
    {
      kind: "rows",
      icon: "sparkles",
      title: "Done while you were away",
      ...(o.side ? { half: true } : {}),
      boxed: true,
      items: [
        { text: "6 customer questions answered", tone: "accent" },
        { text: "3 monthly invoices sent", tone: "accent" },
        { text: "A project started for the deal you won", tone: "accent" },
      ],
    },
    {
      kind: "checklist",
      title: "Waiting for your yes",
      mark: "box",
      ...(o.side ? { half: true } : {}),
      boxed: true,
      divided: true,
      items: [
        { text: "Refund order 1042", done: false },
        { text: "Send the winter newsletter to your list", done: false },
      ],
    },
    ...(o.side
      ? [{ kind: "bars", icon: "activity", title: "Orders this week", aside: "", values: [46, 58, 52, 71, 64, 86, 38], soft: 1, captionStart: "Monday", captionEnd: "Sunday", boxed: true }]
      : []),
  ],
  alt: "Kaizena Flow's Home with the AI manager's morning briefing: customer questions answered, invoices sent and a project started overnight, and a refund and a newsletter waiting for the owner's yes.",
});

/** Kaizena Life's Today (docs/life-pages/home.test.ts): a quick-add line answered, and the coming week. */
export const LIFE_TODAY = (o: { side: boolean }): { bar: string; side?: string[]; sideTitle?: string; parts: WinPart[]; alt: string } => ({
  bar: "Today",
  ...(o.side ? { side: ["Today", "Calendar", "Planning", "Life", "Health", "Cash Flow"], sideTitle: "Kaizena Life" } : {}),
  parts: [
    {
      kind: "chat",
      title: "Add anything",
      messages: [
        { text: "call the dentist Tuesday", mine: true },
        { text: "Added to Tuesday: Call the dentist.", mine: false },
      ],
    },
    ...(o.side
      ? [
          {
            kind: "checklist",
            title: "Tasks due today",
            mark: "circle",
            half: true,
            items: [
              { text: "Pick up the parcel", done: true },
              { text: "Send the school form", done: false },
              { text: "Pay the electricity bill", done: false },
            ],
          },
        ]
      : []),
    {
      kind: "rows",
      icon: "calendarDays",
      title: "Coming up (7 days)",
      ...(o.side ? { half: true } : {}),
      items: [
        { text: "Call the dentist · Tue", tone: "accent" },
        { text: "Parents' evening · Thu", tone: "neutral" },
        { text: "Mum's birthday · Fri", tone: "neutral" },
      ],
    },
  ],
  alt: "Today in Kaizena Life: someone types call the dentist Tuesday, the assistant answers that it is added, and the call appears first in the coming week.",
});

/**
 * The lab's week in releases: Kaizena Flow's production deployments from Wednesday 2 to Tuesday 8 December 2026, read from its deploys on
 * 9 December (3, 11, 13, 10, 9, 12 and 5: 63 in all, the dated figure the pages give), and how each one goes out (CLAUDE.md, *Workflow*).
 */
export const RELEASE_WEEK = [3, 11, 13, 10, 9, 12, 5];
export const RELEASES = (): { bar: string; parts: WinPart[]; alt: string } => ({
  bar: "Releases",
  parts: [
    { kind: "title", title: "Releases to production", aside: "63 in one week", asideTone: "accent", asidePill: true },
    { kind: "bars", icon: "activity", title: "Kaizena Flow, 2 to 8 December 2026", aside: "", values: RELEASE_WEEK.map((n) => Math.round((n * 100) / Math.max(...RELEASE_WEEK))), soft: 0, tall: true, captionStart: "Wednesday", captionEnd: "Tuesday", boxed: true },
    {
      kind: "rows",
      icon: "sparkles",
      title: "How each one goes out",
      boxed: true,
      items: [
        { text: "Written and tested by AI agents", tone: "accent" },
        { text: "Checked by lint, types and tests", tone: "neutral" },
        { text: "Released once every check passes", tone: "neutral" },
      ],
    },
  ],
  alt: "Kaizena Flow's releases to production from 2 to 8 December 2026: 3, 11, 13, 10, 9, 12 and 5 a day, 63 in all, each written and tested by AI agents and released once every check passes.",
});

// ---------------------------------------------------------------------------------------------------------------------------------
// The kit: the siblings' rows with KaizenaLabs' defaults and its own rows, all in ink terms (`daylight()` prints the page).

type Action = { label: string; href: string };
/** A project on the bench: its window, name, line and page. */
export type Exhibit = { icon: string; name: string; line: string; href: string; link: string; window: ReturnType<typeof FLOW_BRIEFING> };

export function labsSite(key: string) {
  const ink = inkSite(`labs/${key}`);
  const { id, named, words, headline, smallLink } = ink;
  /**
   * A product window, its words' colour left to the site CSS (`.kz-app-preview`, Paper on its own Graphite): the editor's checker reads a
   * window's colours against what is behind it, and behind it here is the morning haze, not the window's own dark.
   */
  const win = (o: Parameters<typeof ink.win>[0]) => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the key is left out on purpose
    const { typography: _light, ...rest } = ink.win(o);
    return rest;
  };
  const k = { ...ink, win };

  /** The hero, with an action or, where the page has none to offer, without one. */
  const hero = (o: { title: string; lead: Run[]; action: Action | null; link?: { text: string; href: string } }) => {
    const row = k.hero({ title: o.title, lead: o.lead, action: o.action ?? { label: "-", href: "/" }, link: o.link });
    const columns = row.columns as { blocks: unknown[] }[];
    if (!o.action) columns[1].blocks = columns[1].blocks.filter((b) => (b as { type: string }).type !== "dualButton");
    return row;
  };

  /**
   * The bench (the site's signature): what the lab has made, each project a panel of the morning haze with its own dark window on it and
   * its name, line and page under it, two side by side; under them, a panel drawn only by a dashed hairline for what is still in the lab.
   */
  const bench = (o: { title?: string; items: Exhibit[]; next: { name: string; line: string; href: string; link: string } }) => ({
    id: id(),
    type: "row",
    layout: o.title ? "1" : "2",
    moreLines: o.title ? ["2", "1"] : ["1"],
    equalHeight: true,
    gap: 24,
    contentMax: 1248,
    style: pad(o.title ? 96 : 16, 24, 112),
    background: { type: "color", color: INK },
    at: { md: { gap: 20 }, sm: { gap: 16, contentMax: 480, style: pad(o.title ? 64 : 8, 12, 72) } },
    columns: [
      // The headline in line with the hero's, the panels standing out past it as the siblings' stage does.
      ...(o.title ? [{ id: id(), style: pad(0, 24, 16), at: { sm: { style: pad(0, 8, 8) } }, blocks: [headline(o.title)] }] : []),
      ...o.items.map((p) => ({
        id: id(),
        className: "kl-exhibit",
        radius: 20,
        border: { style: "solid", color: SEAM, width: { top: 1, left: 1, right: 1, bottom: 1 } },
        background: BACKDROP,
        style: pad(40, 40, 36),
        at: { md: { style: pad(28, 24, 28) }, sm: { style: pad(16, 12, 24) } },
        blocks: [
          k.win({ ...p.window, settle: false, extra: { radius: 12 } }),
          { ...named(p.icon, p.name, 24), style: margin(28, 0, 0, 0), at: { sm: { style: margin(20, 8, 8, 0) } } },
          words([{ text: p.line }], { size: 17, extra: { style: margin(-8, 0, 0, 0), at: { sm: { style: margin(-8, 8, 8, 0) } } } }),
          smallLink(p.link, p.href, { at: { sm: { style: margin(-8, 8, 8, 0) } } }),
        ],
      })),
      {
        id: id(),
        className: "kl-next",
        radius: 20,
        border: { style: "dashed", color: STONE, width: { top: 1, left: 1, right: 1, bottom: 1 } },
        style: pad(28, 40, 28),
        at: { sm: { style: pad(20, 20, 20) } },
        blocks: [
          named("sparkles", o.next.name, 22),
          words([{ text: o.next.line }], { size: 17, extra: { style: margin(-8, 0, 0, 0) } }),
          smallLink(o.next.link, o.next.href),
        ],
      },
    ],
  });

  /** A list of short lines on hairlines (`.kl-lines`), each with its Iris icon: a project's highlights. */
  const lines = (items: { icon: string; text: string }[]) => ({
    id: id(),
    type: "iconList",
    className: "kf-name kl-lines",
    items: items.map((i) => ({ id: id(), icon: i.icon, text: i.text, href: "" })),
    iconSize: "md",
    iconColor: INDIGO,
    gap: 0,
    typography: { text: { color: PAPER, size: px(19), weight: 600 } },
  });

  /**
   * The news (the store's blog page, at `/blog`): the blog's articles newest first, each a tile on Raised with a hairline, its title, date,
   * excerpt and a link to read it; no pictures, so a tile without one never stands out. `empty` shows until the first article is published.
   */
  const news = (o: { blog: string; empty: string }) => ({
    id: id(),
    type: "row",
    layout: "1",
    contentMax: 1200,
    style: pad(8, 24, 120),
    background: { type: "color", color: INK },
    at: { sm: { contentMax: 440, style: pad(8, 20, 72) } },
    columns: [
      {
        id: id(),
        blocks: [
          {
            id: id(),
            type: "contentGrid",
            source: { type: "articles", blog: o.blog },
            categories: [],
            tags: [],
            sort: "newest",
            limit: 24,
            columns: 3,
            at: { md: { columns: 2 }, sm: { columns: 1 } },
            show: { image: false, heading: true, excerpt: true, price: false, button: true },
            buttonLabel: "Read the story",
            emptyText: o.empty,
            headingLevel: 2,
            excerptLines: 4,
            gap: 24,
            button: { variant: "text" },
            tile: { background: GRAPHITE, color: PAPER, padding: 32, radius: 20, border: { style: "solid", color: SEAM, width: { top: 1, left: 1, right: 1, bottom: 1 } } },
            typography: {
              title: { family: DISPLAY, color: PAPER, size: px(24), weight: 600, lineHeight: { unit: "", value: 1.2 }, letterSpacing: { unit: "em", value: -0.015 } },
              excerpt: { color: MIST, size: px(16), lineHeight: { unit: "", value: 1.6 } },
              meta: { color: STONE, size: px(14) },
              button: { color: INDIGO, size: px(15), weight: 500 },
              text: { color: MIST, size: px(18) },
            },
          },
        ],
      },
    ],
  });

  /** An article's words (a story on the news): a measure of 720, its paragraphs and headings in the siblings' type, under the article's own title. */
  const prose = (parts: ({ h: string } | { p: Run[] })[]) => ({
    id: id(),
    type: "row",
    layout: "1",
    contentMax: 720,
    style: pad(8, 24, 112),
    background: { type: "color", color: INK },
    at: { sm: { contentMax: 440, style: pad(8, 20, 72) } },
    columns: [
      {
        id: id(),
        blocks: parts.map((part) =>
          "h" in part
            ? ink.heading(2, part.h, 30, { phone: 26, extra: { style: margin(24, 0, 0, 0) } })
            : words(part.p, { size: 18, phone: 17, extra: { className: "kf-two kl-prose" } }),
        ),
      },
    ],
  });

  /**
   * The stack (Investors): the products side by side, the next one a dashed panel, and under all three the engine they are built on, a slab
   * as dark as the products' own windows. Its colours are daylight's own (`SLAB`), so `daylight()` leaves them dark.
   */
  const stack = (o: { title: string; products: { icon: string; name: string; line: string; href?: string; link?: string; next?: boolean }[]; engine: { name: string; line: string } }) => ({
    id: id(),
    type: "row",
    layout: "1",
    moreLines: [String(o.products.length), "1"],
    equalHeight: true,
    gap: 16,
    contentMax: 1248,
    style: pad(72, 24, 16),
    background: { type: "color", color: INK },
    at: { md: { gap: 16 }, sm: { gap: 12, contentMax: 480, style: pad(48, 12, 8) } },
    columns: [
      { id: id(), style: pad(0, 24, 24), at: { sm: { style: pad(0, 8, 12) } }, blocks: [headline(o.title)] },
      ...o.products.map((p) => ({
        id: id(),
        className: p.next ? "kl-next" : "kl-layer",
        radius: 20,
        border: { style: p.next ? "dashed" : "solid", color: p.next ? STONE : SEAM, width: { top: 1, left: 1, right: 1, bottom: 1 } },
        ...(p.next ? {} : { background: { type: "color", color: GRAPHITE } }),
        style: pad(28, 28, 28),
        at: { sm: { style: pad(20, 20, 20) } },
        blocks: [
          named(p.icon, p.name, 22),
          words([{ text: p.line }], { size: 16, extra: { style: margin(-8, 0, 0, 0) } }),
          ...(p.href && p.link ? [smallLink(p.link, p.href)] : []),
        ],
      })),
      {
        id: id(),
        className: "kl-engine",
        radius: 20,
        background: { type: "color", color: SLAB.ground },
        style: pad(32, 36, 32),
        at: { sm: { style: pad(24, 20, 24) } },
        blocks: [
          { ...named("bot", o.engine.name, 24), iconColor: SLAB.mark, typography: { text: { color: SLAB.words, size: px(24), weight: 600 } } },
          words([{ text: o.engine.line }], { size: 17, extra: { className: "kf-measure", style: margin(-6, 0, 0, 0), typography: { text: { color: SLAB.quiet, size: px(17), lineHeight: { unit: "", value: 1.6 } } } } }),
        ],
      },
    ],
  });

  return { ...k, hero, bench, lines, news, prose, stack };
}

/** The engine's slab by daylight: as dark as the products' windows (Paper on it 17:1, the quiet words 9.6:1, the mark 8.8:1). */
export const SLAB = { ground: "#14151c", words: "#f6f5f1", quiet: "#b9bcc6", mark: "#aab1ff" } as const;

export type LabsKit = ReturnType<typeof labsSite>;

/** A page of KaizenaLabs: its title, address, search words, rows printed by daylight, and its own CSS (none: the look is the site's). */
export function labsPage(o: { title: string; slug: string; seo: { title: string; description: string }; rows: unknown[] }) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the key is left out on purpose
  const { css: _none, ...page } = inkPageDoc({ title: o.title, slug: o.slug, seo: o.seo, rows: daylight(o.rows).map(wide), css: "" });
  return page;
}

/**
 * A row as wide as the page (its content still kept to its `contentMax`), so a band's ground and the footer's reach both edges: the siblings'
 * rows are full width by their theme's default for a new row (`elements.row`), which the builder writes into each row it adds.
 */
export const wide = (row: unknown) => ({ ...(row as Record<string, unknown>), width: "full" });

// ---------------------------------------------------------------------------------------------------------------------------------
// The site's CSS (commerce.stores.custom_css): the theme carries the palette and the fonts (labs.test.ts, `labsTheme()`); this carries
// what a theme cannot say: the dark windows, the frosted header, the menu's panel, the headlines' halves, the bench and the footer.

const W = ".kz-app-preview";
const P = ".kz-menu [data-menu-panel]";
export const SITE_CSS = [
  // The product windows stay dark, as Flow and Life are: the theme's colours turned back to ink inside each one.
  `${W}{--background:${INK};--foreground:${PAPER};--muted:${STONE};--surface:${GRAPHITE};--border:${SEAM};--accent:${INDIGO};--accent-foreground:${INK};color-scheme:dark;color:${PAPER}}`,
  `${W}{box-shadow:0 1px 0 rgba(255,255,255,.05) inset,0 32px 64px -28px rgba(12,13,18,.45),0 12px 24px -16px rgba(12,13,18,.3)!important}`,
  `${W}>div:first-child>span[aria-hidden]{background:#3a3c47!important;opacity:1!important}`,
  `${W} .ml-auto.bg-accent{background:${PAPER}!important;color:${INK}!important}${W} .mr-auto{background:#20222b}`,
  `${W} li>span.size-4.border{border-color:${SAFFRON}!important}`,
  // The header: Paper, a little see-through over what scrolls under it, with a hairline under it; its buttons on one line.
  `header.site-header :is(.kz-on-light,.kz-on-dark){background:rgba(243,242,238,.82)!important;-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);border-bottom:1px solid ${LINE}}`,
  `[data-header-wrap]:has(>p){position:sticky!important}header.site-header .kz-btn{white-space:nowrap}`,
  // The menu's panel under Projects: Paper with a hairline and a soft shadow, its pages in Words, Ink on hover.
  `${P}>div,${P}>ul{background:${CANVAS};border:1px solid ${LINE};border-radius:14px;box-shadow:0 24px 48px -24px rgba(12,13,18,.25)}`,
  `${P} a{color:${WORDS}!important}${P} a:hover{color:${INK}!important}`,
  // The headlines: the quiet half, and the measure each keeps to; a paragraph's lead sentence in Ink at a medium weight.
  `.kf-quiet{color:${QUIET}}.kf-h1{max-width:760px}.kf-h2{max-width:720px}.kf-center{margin-inline:auto}.kf-under{max-width:560px}.kf-measure{max-width:640px}`,
  `.kf-two strong{color:${INK};font-weight:500}`,
  `.kf-name li{font-family:"${DISPLAY}",ui-sans-serif,system-ui,sans-serif;letter-spacing:-.01em}`,
  `.kf-link a{text-decoration:none}.kf-link a:hover{text-decoration:underline;text-underline-offset:4px}`,
  // The questions on hairlines, the question in Ink and Mona Sans.
  `.kf-faq details{border-color:${LINE}!important}.kf-faq summary{color:${INK};font-family:"${DISPLAY}",ui-sans-serif,system-ui,sans-serif;font-size:19px;font-weight:600;letter-spacing:-.01em}`,
  `.kf-faq summary svg{color:${QUIET}}.kf-faq strong{color:${INK};font-weight:500}.kf-faq a{color:${IRIS};text-underline-offset:4px}`,
  // The bench's two panels the same height, whichever window is taller.
  `.kl-exhibit{height:100%}`,
  // A project's highlights, each on a hairline.
  `.kl-lines li{border-top:1px solid ${LINE};padding:16px 0}.kl-lines li:first-child{border-top:0;padding-top:0}`,
  // The footer: its links in Words, Ink and underlined on hover; the seller and the legal parts each in a line.
  `.kl-foot a{color:inherit;text-decoration:none}.kl-foot a:hover{color:${INK};text-decoration:underline;text-underline-offset:4px}`,
  `.kl-seller address{flex-direction:row;flex-wrap:wrap;column-gap:20px;row-gap:2px}.kl-foot-parts{column-gap:20px;row-gap:8px;flex-wrap:wrap}`,
  `@media (max-width:767px){.kl-foot-parts{justify-content:flex-start!important}}`,
  // Phase 2. The stack's panels the same height; a story's title, date and comments on the story's own measure, the title in Mona Sans.
  `.kl-layer,.kl-next{height:100%}.kl-prose a{color:${IRIS};text-underline-offset:4px}`,
  `.store-page article>header,[data-blog-comments],[data-blog-author]{max-width:752px}.store-page article>header{padding-top:40px}`,
  `.store-page article>header h1{font-family:"${DISPLAY}",ui-sans-serif,system-ui,sans-serif;font-size:clamp(34px,5vw,52px);font-weight:600;line-height:1.08;letter-spacing:-.03em}`,
  // The contact form's list as its fields are (the platform gives a list the buttons' pill).
  `.kl-form .kf-drop{border-radius:6px;min-height:44px}`,
].join("\n");

// ---------------------------------------------------------------------------------------------------------------------------------
// The checks every page runs (as Life's `lifeChecks`).

type Built = { slug: string; seo: { title: string; description: string }; css?: string; translations?: Record<string, Record<string, unknown>> };

// ---------------------------------------------------------------------------------------------------------------------------------
// The site in Norwegian (phase 2b, the owner, 10 December 2026: Norwegian once the English is settled). The pages are written in English
// and translated after, line by line, from one table beside this file (`nb-NO.json`): from each English line to its Norwegian, in two parts,
// the chrome's (the header, the footer and the menus, checked by chrome.test.ts) and the pages' (with the contact form, pages.test.ts), each
// part checked whole by its own file: every line the site says has its Norwegian, and the part holds no line the site no longer says.

/** The store's languages after its English (commerce.stores.locales: en-GB, nb-NO). */
export const LOCALES = ["nb-NO"] as const;
export type Locale = (typeof LOCALES)[number];
type Table = Record<string, string>;
const TABLES = new Map<Locale, Record<"chrome" | "pages", Table>>();

/** A language's table for the chrome or the pages. */
export function tableOf(locale: Locale, part: "chrome" | "pages"): Table {
  if (!TABLES.has(locale)) TABLES.set(locale, JSON.parse(readFileSync(path.join(__dirname, `${locale}.json`), "utf8")) as Record<"chrome" | "pages", Table>);
  return TABLES.get(locale)![part];
}

const looked = new Set<string>();
/** Every English line looked up since this file was loaded: what the site says, for the check that a table holds nothing else. */
export const linesLooked = () => new Set(looked);

/** One line in a language from its table, the spaces around it kept as written; a line the table lacks is added to `missing`. */
function say(text: string, table: Table, missing: Set<string>): string {
  const line = text.trim();
  if (!line) return text;
  looked.add(line);
  const said = table[line];
  if (said === undefined) {
    missing.add(line);
    return text;
  }
  const at = text.indexOf(line);
  return text.slice(0, at) + said + text.slice(at + line.length);
}

/** One line in a language, for words the page does not hold (a menu's label, a form's question); one the table lacks fails the build. */
export function inLanguage(locale: Locale, part: "chrome" | "pages", text: string): string {
  const missing = new Set<string>();
  const said = say(text, tableOf(locale, part), missing);
  if (missing.size > 0) throw new Error(`${locale} has no translation for: ${text}`);
  return said;
}

/** A node of a rich text doc as stored (TipTap's JSON): a text node or one holding others. */
type DocNode = { type?: string; text?: string; content?: DocNode[] };

/**
 * The page with its translation in each language, as the editor's translation view saves one (D55: each text that differs, by its place):
 * every text looked up in the language's table, and a rich text run by run, its bold and its links kept. A line the table lacks fails.
 */
export function translated<P extends object>(page: P, part: "chrome" | "pages"): P & { translations: Record<string, Record<string, unknown>> } {
  const translations: Record<string, Record<string, unknown>> = {};
  for (const locale of LOCALES) {
    const table = tableOf(locale, part);
    const missing = new Set<string>();
    const run = (n: DocNode): DocNode => (n.type === "text" && typeof n.text === "string" ? { ...n, text: say(n.text, table, missing) } : n.content ? { ...n, content: n.content.map(run) } : n);
    const other = mapTexts(page as unknown as PageContent, (_place, value) => (typeof value === "string" ? say(value, table, missing) : (run(value as DocNode) as PageText)));
    if (missing.size > 0) throw new Error(`${locale} has no translation for ${missing.size} lines, the first: ${[...missing][0]}`);
    translations[locale] = translationOf(page as unknown as PageContent, other);
  }
  return { ...page, translations };
}

/**
 * The checks a translated page adds: every text in each language save the names it keeps (`same`, the texts written alike in both), its
 * search words within their lengths, the translation kept whole by the editor's save, and no claim in it.
 */
export function translationChecks(page: PageContent, same: readonly string[]) {
  const table = tableOf("nb-NO", "pages");
  const keptAlike = new Set(Object.entries({ ...table, ...tableOf("nb-NO", "chrome") }).filter(([en, nb]) => en === nb).map(([en]) => en));
  for (const locale of LOCALES) {
    const done = page.translations?.[locale] ?? {};
    // A text left as written is one the table keeps alike on purpose (a name, an address), and the page lists it.
    const left = [...mapTextsLeft(page, done)];
    for (const text of left) expect(keptAlike.has(text.trim()) || text === "", `${locale}: left in English: ${text}`).toBe(true);
    expect(left.filter(Boolean).sort()).toEqual([...same].sort());
    if (page.seo.title) expect(String(done["seo.title"]).length, `${locale}: search title`).toBeLessThan(60);
    if (page.seo.description) expect(String(done["seo.description"]).length, `${locale}: search description`).toBeLessThan(160);
    const cleaned = cleanTranslations(page, [{ locale, name: "Norwegian" }]);
    expect(cleaned.ok && cleaned.content.translations?.[locale]).toEqual(done);
    expect(findClaims(JSON.stringify(done))).toEqual([]);
  }
}

/** The page's texts that have no translation (the plain ones, by their words). */
function mapTextsLeft(page: PageContent, done: Record<string, unknown>): Set<string> {
  const left = new Set<string>();
  mapTexts(page, (place, value) => {
    if (!(place in done) && typeof value === "string" && value.trim()) left.add(value);
    return value;
  });
  return left;
}

/** The editor's save, the page checker and the claims filter; the same page from the next build; no ink left outside a window. */
export function labsChecks(name: string, make: () => Built, o: { same?: readonly string[] } = {}) {
  it(`builds ${name} as the editor would save it, by daylight`, () => {
    const page = make();
    const checked = checkPage(`labs-${name}`, page);
    expect(checked.errors).toEqual([]);
    expect(pageSlugProblem(page.slug, RESERVED_STORE_PAGE_SLUGS)).toBeNull();
    expect(checked.blocking).toBe(0);
    expect(checked.claims).toEqual([]);
    expect(checked.seo[0]).toBeLessThan(60);
    expect(checked.seo[1]).toBeLessThan(160);
    expect((checked.page as PageContent).css).toBeUndefined();
    expect(JSON.stringify(make())).toBe(JSON.stringify(page));
    // Nothing is left in the siblings' night colours (Ink is the daylight's headlines; a window's own colours are its CSS's, SITE_CSS).
    for (const night of [GRAPHITE, SEAM, MIST, STONE, INDIGO]) expect(JSON.stringify(page).toLowerCase(), `${night} left in the page`).not.toContain(`"${night}"`);
    expect(JSON.stringify(page)).not.toMatch(/gradient-text|super-heading|white-text/);
  });

  it(`has ${name} in Norwegian, every text but the names it keeps`, () => {
    const page = checkPage(`labs-${name}`, make()).page as PageContent;
    expect(Object.keys(page.translations ?? {})).toEqual([...LOCALES]);
    translationChecks(page, o.same ?? []);
  });
}
