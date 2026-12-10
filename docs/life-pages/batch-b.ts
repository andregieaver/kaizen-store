// Batch B's helpers for three of Kaizena Life's pages (docs/life-pages/site-map.md, *Part 2*): Today and calendar (`today.test.ts`),
// Tasks and projects (`tasks-and-projects.test.ts`) and Integrations (`integrations.test.ts`). What the kit (life.ts, ink-rows.ts) does not
// have yet, kept here so the kit's own files stay untouched while the batches are made side by side:
//
// - `APP_MENU()`: the app's own menu, as the windows' sidebar shows it (lifesaver-app `components/app-shell/nav-defs.tsx`, the labels in
//   `messages/en/common.json`), and `menuAt()`, the CSS that moves the sidebar's highlight to the screen a window shows (the app preview
//   always chooses the first item; Calendar and Planning are the second and third).
// - `itemBlocks()`: a list's items as blocks (the kit's own are private to `list()`), so a list row can show a window above its items.
// - `trio()`: a stage of windows side by side, each coming into view after the one before it (Integrations' dinner).
// - `directory()`: a row of one column with a headline over a full-width block (Integrations' cards), and `CARDS_CSS`, the cards on ink.
import { INDIGO, MIST, PAPER, SEAM } from "../site-pages/ink";
import { margin, pad } from "../site-pages/parts";
import { t, type Item, type LifeKit } from "./life";

/** The app's own menu (lifesaver-app `components/app-shell/nav-defs.tsx`: Today, Calendar, Planning, Life, Health, Cash Flow). */
export const APP_MENU = () => [t("Today"), t("Calendar"), t("Planning"), t("Life"), t("Health"), t("Cash Flow")];

/**
 * The sidebar's highlight on the `n`th item (from 1) instead of the first, in the windows under `scope` (a stage's or a column's class):
 * the first item loses the app preview's tint (an inline style, hence `!important`) and the chosen one takes it.
 */
export const menuAt = (scope: string, n: number) =>
  `${scope} .kz-app-preview .w-32>span:nth-of-type(1){background:transparent!important;color:var(--muted);font-weight:400}` +
  `${scope} .kz-app-preview .w-32>span:nth-of-type(${n}){background:color-mix(in srgb,var(--accent) 16%,transparent);color:var(--accent);font-weight:500}`;

/** Items on hairlines, as the kit's `list()` draws them: the name and its icon, the line, and the link where the page is live. */
export const itemBlocks = (k: LifeKit, items: Item[], o: { firstLine?: boolean } = {}) =>
  items.flatMap((p, i) => {
    const lined = i > 0 || o.firstLine === true;
    return [
      { ...k.named(p.icon, p.name), border: { style: "solid", color: SEAM, width: { top: lined ? 1 : 0, left: 0, right: 0, bottom: 0 } }, style: pad(lined ? 28 : 0, 0, 0) },
      k.words([{ text: p.line }], { size: 16, extra: { style: margin(-6, 0, 0, 0) } }),
      ...(p.href && p.link ? [k.smallLink(p.link, p.href)] : []),
    ];
  });

/**
 * A stage of windows side by side (three on a wide screen, one under another below it), each column (a window and its caption) coming
 * into view after the one before it, so what the windows share seems to travel from the first to the last. `className` names the page's
 * touch for its CSS; the first column is `kl-from`, the others `kl-hop`.
 */
export const trio = (k: LifeKit, windows: unknown[][], o: { className: string; step?: number }) =>
  k.stage(
    [
      {
        id: k.id(),
        type: "columns",
        layout: String(windows.length),
        gap: 28,
        stack: false,
        at: { md: { stack: true, gap: 24 }, sm: { stack: true, gap: 20 } },
        columns: windows.map((w, i) => ({
          id: k.id(),
          className: i > 0 ? "kl-hop" : "kl-from",
          motion: { enter: { effect: "fade-left", trigger: "view", speed: "normal", delay: i * (o.step ?? 700) } },
          blocks: w,
        })),
      },
    ],
    { className: o.className, wide: true },
  );

/** A row of one column on ink: a headline and its paragraph, then a block across the page's width (Integrations' directory). */
export const directory = (k: LifeKit, o: { head: unknown[]; blocks: unknown[]; htmlId?: string }) => ({
  id: k.id(),
  type: "row",
  layout: "1",
  moreLines: ["1"],
  ...(o.htmlId ? { htmlId: o.htmlId } : {}),
  gap: 40,
  contentMax: 1200,
  style: pad(112, 24, 120),
  background: { type: "color", color: "#0c0d12" },
  at: { md: { gap: 32 }, sm: { gap: 28, contentMax: 440, style: pad(72, 20, 72) } },
  columns: [
    { id: k.id(), blocks: o.head },
    { id: k.id(), blocks: o.blocks },
  ],
});

/** Cards on ink: the title in Paper and Mona Sans, the words in Mist, the filter chips on hairlines. */
export const CARDS_CSS = [
  `.kz-cards [data-kz-text=title]{font-family:"Mona Sans",ui-sans-serif,system-ui,sans-serif;color:${PAPER};letter-spacing:-.01em}`,
  `.kz-cards [data-kz-text=body]{color:${MIST}}`,
];

/** The line a window marks as the one that matters (a row whose dot is the accent): its words in the assistant's Indigo. */
export const accentRow = (scope: string) => `${scope} .kz-app-preview li:has(>span[style*="--accent"])>span:first-child{color:${INDIGO}}`;
