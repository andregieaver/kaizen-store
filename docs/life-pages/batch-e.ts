// Batch E's shared part (docs/life-pages/site-map.md, *Part 2*: use cases, founders and freelancers, organisers, about, support): a grid of
// cards under a headline, which the ink kit has no row for. The use cases hub draws one card per life, each with a small window of the app on
// top, and About one card per AI agent. Every card is Graphite on Ink with a hairline round it: its name (Mona Sans, its Indigo icon), a tag
// (the plan it needs, or *AI agent* and the job), its line, and a link where there is a page.
import { GRAPHITE, INDIGO, SEAM, STONE, px } from "../site-pages/ink";
import type { Run } from "../site-pages/ink";
import { margin, pad } from "../site-pages/parts";
import type { LifeKit } from "./life";

/** A card: what it is, a tag under its name (linked when it is a plan), one line, a link, and blocks above it (a small window). */
export type Card = {
  icon: string;
  name: string;
  line: string;
  tag?: { text: string; href?: string; tone?: "indigo" | "stone" };
  link?: { text: string; href: string };
  top?: unknown[];
};

/** The cards' lines of columns: `perLine` to a line, the last line holding what is left. */
const linesOf = (count: number, perLine: number): string[] => {
  const lines: string[] = [];
  for (let left = count; left > 0; left -= perLine) lines.push(String(Math.min(perLine, left)));
  return lines;
};

/**
 * A headline and the words under it, then the cards, `perLine` to a line (three unless given): a row of one column over lines of cards,
 * each card as tall as the others in its line. Stacked on a phone, at most 440 pixels wide as the kit's rows are.
 */
export function cardGrid(k: LifeKit, o: { title: string; under: Run[]; cards: Card[]; perLine?: number; htmlId?: string }) {
  const perLine = o.perLine ?? 3;
  return {
    id: k.id(),
    type: "row",
    layout: "1",
    moreLines: linesOf(o.cards.length, perLine),
    ...(o.htmlId ? { htmlId: o.htmlId } : {}),
    gap: 20,
    contentMax: 1200,
    equalHeight: true,
    style: pad(112, 24, 120),
    background: { type: "color", color: "#0c0d12" },
    at: { md: { gap: 16 }, sm: { gap: 16, contentMax: 440, style: pad(72, 20, 72) } },
    columns: [
      { id: k.id(), style: pad(0, 0, 28), blocks: [k.headline(o.title), k.under(o.under)] },
      ...o.cards.map((c) => ({
        id: k.id(),
        radius: 16,
        border: { style: "solid", color: SEAM, width: { top: 1, left: 1, right: 1, bottom: 1 } },
        background: { type: "color", color: GRAPHITE },
        style: pad(24, 22, 24),
        blocks: [
          ...(c.top ?? []),
          { ...k.named(c.icon, c.name, 18), ...(c.top?.length ? { style: margin(18, 0, 0, 0) } : {}) },
          ...(c.tag
            ? [
                c.tag.href
                  ? k.smallLink(c.tag.text, c.tag.href, { typography: { text: { color: INDIGO, size: px(13), weight: 500 } }, style: margin(-10, 0, 0, 0) })
                  : k.words([{ text: c.tag.text }], {
                      size: 13,
                      extra: {
                        className: "kl-tag",
                        typography: { text: { color: c.tag.tone === "stone" ? STONE : INDIGO, size: px(13), weight: 500 } },
                        style: margin(-10, 0, 0, 0),
                      },
                    }),
              ]
            : []),
          k.words([{ text: c.line }], { size: 15, extra: { style: margin(-4, 0, 0, 0) } }),
          ...(c.link ? [k.smallLink(c.link.text, c.link.href)] : []),
        ],
      })),
    ],
  };
}
