// KaizenaLabs' own pages (kaizenalabs.com, the store *KaizenaLabs*; docs/labs-pages/site-map.md): the company that builds and keeps Kaizena
// Flow and Kaizena Life, in its siblings' look by daylight (the owner, 10 December 2026: "the same color scheme, style choices and fonts as
// Flow and Life, but with a light theme"). Phase 1 is the look only, with the words the site already had; phase 2 writes them anew.
//
// A page is written in the siblings' terms, with their kit (docs/site-pages/ink.ts and ink-rows.ts: Mona Sans headlines in two halves, the
// product's own windows, hairlines rather than cards), then printed in daylight by `daylight()`: every colour of the ink palette swapped for
// its counterpart on Paper in one pass (Ink and Paper trade places, Graphite becomes a raised white, the hairlines and the words darken,
// Indigo deepens to Iris so it reads on Paper). The product windows are the one thing not swapped: they stay as dark as Flow and Life
// really are, set into the light page (the site's one memorable touch: the lab's bench, with what it has made on it).
import { expect, it } from "vitest";

import { RESERVED_STORE_PAGE_SLUGS, pageSlugProblem, type PageContent } from "../../src/lib/page-content";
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
    if (!o.action) row.columns[1].blocks = row.columns[1].blocks.filter((b) => (b as { type: string }).type !== "dualButton");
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

  return { ...k, hero, bench, lines };
}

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
].join("\n");

// ---------------------------------------------------------------------------------------------------------------------------------
// The checks every page runs (as Life's `lifeChecks`).

type Built = { slug: string; seo: { title: string; description: string }; css?: string };

/** The editor's save, the page checker and the claims filter; the same page from the next build; no ink left outside a window. */
export function labsChecks(name: string, make: () => Built) {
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
}
