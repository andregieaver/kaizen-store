// The rows every ink page is built from (docs/site-pages/site-map.md, *Part 2*): the front page's hero, its product window on the backdrop,
// a list beside a headline that stays in view, a raised band of facts, questions, *Works with* and the end, so the site's pages share one
// skeleton and each spends its boldness on one signature touch of its own. Made with `inkSite(key)`, which is `inkPage(key)` (ink.ts) and
// these rows; `inkCss(...)` is the look's CSS every page carries until the look moves into the site's theme (Part 3); `inkPageDoc()`
// the page's frame. The front page keeps its own copies of these rows (home.test.ts), so its saved draft stays as it is.
import { BACKDROP, GRAPHITE, INDIGO, INK, INK_CSS, MIST, PAPER, SEAM, STONE, WINDOW_CSS, inkPage, px, quiet, type Run } from "./ink";
import { doc, margin, pad, para } from "./parts";

export { quiet };

/** A line in a window's part, without its id (`win()` gives each one). */
type Line = { text: string } & Record<string, unknown>;
/** A part of a window as `win()` takes it: the app preview's part (src/lib/page-content.ts, `PreviewPart`) without ids. */
export type WinPart = { kind: string; items?: Line[]; messages?: Line[]; columns?: { cards: Line[] }[] } & Record<string, unknown>;
/** A part of Flow named in a list, a band or *Works with*: its icon (src/lib/icons.ts), name, one line, and a link where its page is live. */
export type Item = { icon: string; name: string; line: string; href?: string; link?: string };
type Action = { label?: string; href?: string };

export function inkSite(key: string) {
  const kit = inkPage(key);
  const { L, id, rich, heading, words, headline, under, mainAction, textLink, smallLink } = kit;

  /** A name in Paper and Mona Sans with its Indigo icon (`.kf-name`), as the front page's parts are. */
  const named = (icon: string, text: string, size = 19) => ({
    id: id(),
    type: "iconList",
    className: "kf-name",
    items: [{ id: id(), icon, text, href: "" }],
    iconSize: "md",
    iconColor: INDIGO,
    gap: 12,
    typography: { text: { color: PAPER, size: px(size), weight: 600 }, body: { color: MIST, size: px(16), weight: 400 } },
  });

  /**
   * The hero (the front page's): the headline at the left, a sentence and its quieter half (`quiet()`), coming into focus as the page opens;
   * at the right the lead, the main action and, if given, a text link to the closest way to try or see it.
   */
  const hero = (o: { title: string; lead: Run[]; action?: Action; link?: { text: string; href: string }; size?: number }) => ({
    id: id(),
    type: "row",
    layout: "2",
    align: "bottom",
    gap: 64,
    contentMax: 1200,
    style: pad(104, 24, 48),
    background: { type: "color", color: INK },
    at: { md: { gap: 32 }, sm: { gap: 24, contentMax: 440, style: pad(96, 20, 32) } },
    columns: [
      {
        id: id(),
        width: 60,
        blocks: [
          heading(1, o.title, o.size ?? 64, {
            phone: 40,
            extra: { className: "kf-h1", motion: { enter: { effect: "blur-up", speed: "slow", trigger: "load" } } },
          }),
        ],
      },
      {
        id: id(),
        width: 40,
        motion: { enter: { effect: "fade-up", trigger: "load", delay: 300 } },
        blocks: [
          words(o.lead, { size: 18, phone: 17 }),
          mainAction("left", o.action),
          ...(o.link ? [{ ...textLink(o.link.text, o.link.href, "left"), style: margin(-10, 0, 0, 0) }] : []),
        ],
      },
    ],
  });

  /**
   * The product's own window (D916), drawn from parts as the front page's briefing is: ids are given here, in order, so both languages
   * share them. Its figures are an illustration, never data. `bar` is the window's title; `side` the app's menu, the first chosen.
   */
  const win = (o: { bar: string; side?: string[]; sideTitle?: string; parts: WinPart[]; alt: string; frame?: "window" | "card"; settle?: boolean; extra?: Record<string, unknown> }) => ({
    id: id(),
    type: "appPreview",
    frame: o.frame ?? "window",
    bar: o.bar,
    barTitle: true,
    sideTitle: o.side?.length ? (o.sideTitle ?? "Kaizena Flow") : "",
    side: (o.side ?? []).map((text) => ({ id: id(), text })),
    parts: o.parts.map((part) => ({
      id: id(),
      ...part,
      ...(part.items ? { items: part.items.map((item) => ({ id: id(), ...item })) } : {}),
      ...(part.messages ? { messages: part.messages.map((m) => ({ id: id(), ...m })) } : {}),
      ...(part.columns ? { columns: part.columns.map((c) => ({ id: id(), cards: c.cards.map((card) => ({ id: id(), ...card })) })) } : {}),
    })),
    alt: o.alt,
    radius: 14,
    typography: { text: { color: PAPER } },
    ...(o.settle === false ? {} : { motion: { scroll: { effect: "scale-down", intensity: "subtle" } } }),
    ...o.extra,
  });

  /**
   * The window on its backdrop (the front page's stage): a panel with a hairline round it under the hero. `className` names the page's
   * signature touch for its CSS (always with `kf-stage`); `blocks` is usually one `win()`, or an HTML component for a drawn moment.
   */
  const stage = (blocks: unknown[], o: { className?: string; htmlId?: string; wide?: boolean } = {}) => ({
    id: id(),
    type: "row",
    layout: "1",
    ...(o.htmlId ? { htmlId: o.htmlId } : {}),
    contentMax: 1248,
    style: pad(16, 24, 120),
    background: { type: "color", color: INK },
    at: { sm: { contentMax: 480, style: pad(8, 12, 72) } },
    columns: [
      {
        id: id(),
        className: ["kf-stage", o.className].filter(Boolean).join(" "),
        radius: 20,
        border: { style: "solid", color: SEAM, width: { top: 1, left: 1, right: 1, bottom: 1 } },
        background: BACKDROP,
        style: o.wide ? pad(56, 56, 64) : pad(72, 120, 80),
        at: { md: { style: pad(48, 40, 56) }, sm: { style: pad(24, 12, 24) } },
        blocks,
      },
    ],
  });

  /** An item on a hairline (none over the first): its name, its line, and its link where its page is live. */
  const itemBlocks = (p: Item, first: boolean) => [
    { ...named(p.icon, p.name), border: { style: "solid", color: SEAM, width: { top: first ? 0 : 1, left: 0, right: 0, bottom: 0 } }, style: pad(first ? 0 : 28, 0, 0) },
    words([{ text: p.line }], { size: 16, extra: { style: margin(-6, 0, 0, 0) } }),
    ...(p.href && p.link ? [smallLink(p.link, p.href)] : []),
  ];

  /**
   * A list beside a headline that stays in view while the list scrolls past (the front page's parts): what the part does, one item a
   * line. `blocks` replaces the items with blocks of the page's own (a window, tabs) where a list is not the right picture.
   */
  const list = (o: { title: string; under: Run[]; items?: Item[]; blocks?: unknown[]; htmlId?: string; after?: unknown[] }) => ({
    id: id(),
    type: "row",
    layout: "2",
    ...(o.htmlId ? { htmlId: o.htmlId } : {}),
    gap: 96,
    contentMax: 1200,
    style: pad(112, 24, 120),
    background: { type: "color", color: INK },
    at: { md: { gap: 48 }, sm: { gap: 36, contentMax: 440, style: pad(72, 20, 72) } },
    columns: [
      { id: id(), width: 42, sticky: true, blocks: [headline(o.title), under(o.under), ...(o.after ?? [])] },
      { id: id(), width: 58, style: pad(8, 0, 0), blocks: o.blocks ?? (o.items ?? []).flatMap((p, i) => itemBlocks(p, i === 0)) },
    ],
  });

  /** A raised band of Graphite (the front page's Europe): a headline over three or four facts side by side, a hairline at each one's left. */
  const band = (o: { title: string; under: Run[]; facts: Item[]; htmlId?: string }) => ({
    id: id(),
    type: "row",
    layout: "1",
    moreLines: [String(o.facts.length)],
    ...(o.htmlId ? { htmlId: o.htmlId } : {}),
    gap: 48,
    contentMax: 1200,
    style: pad(104, 24, 112),
    background: { type: "color", color: GRAPHITE },
    border: { style: "solid", color: SEAM, width: { top: 1, left: 0, right: 0, bottom: 1 } },
    at: { md: { gap: 32 }, sm: { gap: 28, contentMax: 440, style: pad(72, 20, 72) } },
    columns: [
      { id: id(), blocks: [headline(o.title), under(o.under)] },
      ...o.facts.map((f) => ({
        id: id(),
        border: { style: "solid", color: SEAM, width: { top: 0, left: 1, right: 0, bottom: 0 } },
        style: { padding: { top: 4, right: 0, bottom: 4, left: 24 } },
        at: { sm: { border: { style: "solid", color: SEAM, width: { top: 1, left: 0, right: 0, bottom: 0 } }, style: pad(24, 0, 0) } },
        blocks: [
          { ...named(f.icon, f.name), iconSize: "lg", gap: 16, typography: { text: { color: PAPER, size: px(22), weight: 600 } } },
          words([{ text: f.line }], { size: 16, extra: { style: margin(-6, 0, 0, 0) } }),
          ...(f.href && f.link ? [smallLink(f.link, f.href)] : []),
        ],
      })),
    ],
  });

  /** Questions on hairlines (the builder's FAQ, *Lines between*): each answer's first sentence in Paper, the rest in Mist. */
  const questions = (o: { title?: string; items: { q: string; a: Run[] }[] }) => ({
    id: id(),
    type: "row",
    layout: "2",
    gap: 96,
    contentMax: 1200,
    style: pad(112, 24, 120),
    background: { type: "color", color: INK },
    at: { md: { gap: 48 }, sm: { gap: 28, contentMax: 440, style: pad(72, 20, 72) } },
    columns: [
      { id: id(), width: 36, blocks: [headline(o.title ?? L(`Questions. ${quiet("Answered.")}`, `Spørsmål. ${quiet("Besvart.")}`), { size: 40 })] },
      {
        id: id(),
        width: 64,
        blocks: [
          {
            id: id(),
            type: "faq",
            look: "lines",
            single: true,
            className: "kf-faq",
            items: o.items.map((f) => ({ id: id(), title: f.q, body: doc(para(...f.a)) })),
            typography: { text: { color: MIST, size: px(17) } },
          },
        ],
      },
    ],
  });

  /**
   * *Works with* (site-map.md, *Links between pages*): the two or three parts this one makes smarter, each linked, what the AI manager does
   * here, linked to `/store-manager`, and the way back up to every part of Flow.
   */
  const worksWith = (o: { title?: string; pairs: Item[]; ai: string; up?: { text: string; href: string } }) => ({
    id: id(),
    type: "row",
    layout: "1",
    moreLines: [String(o.pairs.length + 1)],
    gap: 40,
    contentMax: 1200,
    style: pad(104, 24, 104),
    background: { type: "color", color: INK },
    border: { style: "solid", color: SEAM, width: { top: 1, left: 0, right: 0, bottom: 0 } },
    at: { md: { gap: 32 }, sm: { gap: 28, contentMax: 440, style: pad(72, 20, 72) } },
    columns: [
      {
        id: id(),
        blocks: [
          headline(o.title ?? L(`Works with the rest of Flow. ${quiet("Each part makes the others smarter.")}`, `Virker med resten av Flow. ${quiet("Hver del gjør de andre smartere.")}`), { size: 40 }),
          smallLink(o.up?.text ?? L("See every part of Flow", "Se alle delene av Flow"), o.up?.href ?? "/#what-flow-does", { style: margin(10, 0, 0, 0) }),
        ],
      },
      ...[...o.pairs, { icon: "sparkles", name: L("The AI manager", "KI-sjefen"), line: o.ai, href: "/store-manager", link: L("How the AI manager works", "Slik jobber KI-sjefen") }].map((p) => ({
        id: id(),
        border: { style: "solid", color: SEAM, width: { top: 1, left: 0, right: 0, bottom: 0 } },
        style: pad(24, 0, 0),
        blocks: [named(p.icon, p.name), words([{ text: p.line }], { size: 16, extra: { style: margin(-6, 0, 0, 0) } }), ...(p.href && p.link ? [smallLink(p.link, p.href)] : [])],
      })),
    ],
  });

  /** The end (the front page's): the way in, centred; its link goes to the plans unless the page names another. */
  const end = (o: { title: string; lead: Run[]; action?: Action; link?: { text: string; href: string } }) => ({
    id: id(),
    type: "row",
    htmlId: "get-started",
    layout: "1",
    align: "middle",
    contentMax: 960,
    style: pad(140, 24, 150),
    background: { type: "color", color: INK },
    typography: { text: { align: "center" } },
    at: { sm: { contentMax: 440, style: pad(88, 20, 88) } },
    columns: [
      {
        id: id(),
        blocks: [
          heading(2, o.title, 64, { align: "center", phone: 38, extra: { className: "kf-h2 kf-center" } }),
          words(o.lead, { size: 19, phone: 17, align: "center", extra: { className: "kf-two kf-center kf-measure", style: margin(8, 0, 0, 0) } }),
          mainAction("center", o.action),
          textLink(o.link?.text ?? L("See the plans and prices", "Se planer og priser"), o.link?.href ?? "/pricing", "center"),
        ],
      },
    ],
  });

  return { ...kit, named, hero, win, stage, list, band, questions, worksWith, end, rich };
}

/** The questions' look on ink: hairlines in Seam, the question in Paper and Mona Sans, its marker in Stone. */
export const QUESTIONS_CSS = [
  `.kf-faq details{border-color:${SEAM}!important}.kf-faq summary{color:${PAPER};font-family:"Mona Sans",ui-sans-serif,system-ui,sans-serif;font-size:19px;font-weight:600;letter-spacing:-.01em}`,
  `.kf-faq summary svg{color:${STONE}}.kf-faq strong{color:${PAPER};font-weight:500}`,
];

/** An ink page's own CSS: the look (`INK_CSS`), the windows and the questions, then the page's own lines for its signature touch. */
export const inkCss = (...own: string[]) => [...INK_CSS, ...WINDOW_CSS, ...QUESTIONS_CSS, ...own].join("");

/** An ink page: its title, address, search engine words, rows and CSS, in the shape the editor saves. */
export function inkPageDoc(o: { title: string; slug: string; seo: { title: string; description: string }; rows: unknown[]; css: string; thumbnail?: Record<string, unknown> }) {
  return {
    title: o.title,
    slug: o.slug,
    seo: o.seo,
    rows: o.rows,
    css: o.css,
    tags: [],
    categories: [],
    thumbnail: o.thumbnail ?? null,
    aiAssistants: true,
    searchEngines: true,
  };
}
