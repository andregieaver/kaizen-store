// Kaizena Life's legal pages (`/privacy`, `/terms`, `/accessibility`), new wording of 10 December 2026, saved as DRAFTS over the live rows
// for the owner to read (site-map.md, *Answered by the owner*: "1. Yes", the legal wording as separate drafts). The live pages are not
// touched: they change only when the owner publishes.
//
// The words are in `legal/{privacy,terms,accessibility}.md`, and every claim in them is backed by a file and line or a production query in
// `legal/evidence.md`, which ends with the owner's list. What the evidence could not settle is a `[[Check: …]]` part of the text, and the
// opening quote of each file is the draft notice: here the notice is the page's first row (class `legal-review-notice`) and each
// `[[Check: …]]` stays as written, so the builder's checker blocks publishing over both (`page-a11y.ts`, the rules `legal_notice` and
// `placeholder`, as on the legal starters) until the owner has dealt with them.
//
// The look is Flow's legal pages' (docs/site-pages/legal.test.ts): the title over a hairline with the date and the lead under it, then the
// numbered sections beside a contents rail that stays in view, listing the sections' own headings as links to them. Headings in Mona Sans
// and Paper, words in Mist, links in Indigo; the notice framed in Saffron, the colour of what waits for the owner's yes.
//
// The markdown read is the small part these files use: `#` the title, `##` a section, a paragraph, a numbered list (an indented line goes
// on with its item; a list inside an item is indented three spaces), a line that is only `**bold**` (a heading inside a section), a `>`
// quote (the withdrawal form), `**bold**`, `[a link](address)`, and `\` at a line's end for a line break (the address). English only for
// now: the live pages' Norwegian and Swedish translations hold the old texts, and these drafts carry none (evidence.md, owner item 5).
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { RESERVED_STORE_PAGE_SLUGS, pageSlugProblem, type PageContent } from "../../src/lib/page-content";
import { DISPLAY, INDIGO, INK, MIST, PAPER, SAFFRON, SEAM, STONE, px } from "../site-pages/ink";
import { checkPage, margin, pad } from "../site-pages/parts";
import { inkCss, inkPageDoc, lifePage, t, type LifeKit } from "./life";

type Mark = { type: "bold" } | { type: "link"; attrs: { href: string } } | { type: "textStyle"; attrs: { color: string } };
type Inline = { type: "text"; text: string; marks?: Mark[] } | { type: "hardBreak" };
type Node = { type: string; attrs?: Record<string, unknown>; content?: (Node | Inline)[] };

const SITE = "https://kaizenalife.com";
/** A link to the site itself stays on whichever address the page is read at. */
const local = (href: string) => (href.startsWith(`${SITE}/`) ? href.slice(SITE.length) : href);

const text = (s: string, marks?: Mark[]): Inline => ({ type: "text", text: t(s), ...(marks ? { marks } : {}) });

/** Plain words, each `[[Check: …]]` among them in Saffron so the owner finds it at a glance (deleting it takes the colour with it). */
function runs(s: string, marks: Mark[]): Inline[] {
  return s
    .split(/(\[\[Check: [^\]]*\]\])/)
    .filter((part) => part !== "")
    .map((part) => {
      const own: Mark[] = part.startsWith("[[Check: ") ? [...marks, { type: "textStyle", attrs: { color: SAFFRON } }] : marks;
      return text(part, own.length ? own : undefined);
    });
}

/** A paragraph's words: `**bold**`, `[a link](address)`, `code` as plain words, and `\` before a line's end for a line break. */
function inline(src: string, marks: Mark[] = []): Inline[] {
  const out: Inline[] = [];
  src.split("\\\n").forEach((piece, i) => {
    if (i > 0) out.push({ type: "hardBreak" });
    const words = piece.replace(/\n\s*/g, " ");
    const re = /\*\*(.+?)\*\*|\[([^[\]]+)\]\(([^)\s]+)\)|`([^`]+)`/g;
    let at = 0;
    for (let m = re.exec(words); m; m = re.exec(words)) {
      if (m.index > at) out.push(...runs(words.slice(at, m.index), marks));
      if (m[1] !== undefined) out.push(...inline(m[1], [...marks, { type: "bold" }]));
      else if (m[2] !== undefined) out.push(text(m[2], [...marks, { type: "link", attrs: { href: local(m[3]) } }]));
      else out.push(...runs(m[4], marks));
      at = re.lastIndex;
    }
    if (at < words.length) out.push(...runs(words.slice(at), marks));
  });
  return out;
}

const ITEM = /^(\d+)\. (.*)$/;

/** The blocks of a part of the file (a section, a list item, the quote), its lines already without the indent around them. */
function blocks(lines: string[]): Node[] {
  const out: Node[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === "") {
      i++;
    } else if (line.startsWith(">")) {
      const inner: string[] = [];
      while (i < lines.length && lines[i].startsWith(">")) inner.push(lines[i++].replace(/^> ?/, ""));
      out.push({ type: "blockquote", content: blocks(inner) });
    } else if (ITEM.test(line)) {
      const start = Number(ITEM.exec(line)![1]);
      const items: Node[] = [];
      for (let m = ITEM.exec(lines[i] ?? ""); m; m = ITEM.exec(lines[i] ?? "")) {
        const body = [m[2]];
        i++;
        for (;;) {
          if (lines[i]?.startsWith("   ")) body.push(lines[i++].slice(3));
          else if (lines[i]?.trim() === "" && lines[i + 1]?.startsWith("   ")) body.push(lines[i++]);
          else break;
        }
        items.push({ type: "listItem", content: blocks(body) });
      }
      out.push(start === 1 ? { type: "orderedList", content: items } : { type: "orderedList", attrs: { start }, content: items });
    } else {
      const para = [line];
      i++;
      while (i < lines.length && lines[i].trim() !== "" && !ITEM.test(lines[i]) && !lines[i].startsWith(">")) para.push(lines[i++]);
      const words = para.join("\n");
      const head = /^\*\*([^*]+)\*\*$/.exec(words);
      out.push(head ? { type: "heading", attrs: { level: 3 }, content: inline(head[1]) } : { type: "paragraph", content: inline(words) });
    }
  }
  return out;
}

type Section = { heading: string; anchor: string; body: string[] };

/** The file in its parts: the notice (the opening quote), the title, the date and lead under it, and the numbered sections. */
export function readLegal(name: string) {
  const lines = readFileSync(path.join(__dirname, "legal", `${name}.md`), "utf8").split("\n");
  const notice: string[] = [];
  let i = 0;
  while (lines[i]?.startsWith(">")) notice.push(lines[i++]);
  while (lines[i]?.trim() === "") i++;
  const title = /^# (.+)$/.exec(lines[i++] ?? "")?.[1];
  if (!title || notice.length === 0) throw new Error(`${name}.md: the notice, then the title`);
  const intro: string[] = [];
  const sections: Section[] = [];
  for (; i < lines.length; i++) {
    const head = /^## (.+)$/.exec(lines[i]);
    if (head) {
      const anchor = `t-${head[1].toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`.slice(0, 64).replace(/-$/, "");
      sections.push({ heading: head[1], anchor, body: [] });
    } else (sections.at(-1)?.body ?? intro).push(lines[i]);
  }
  // The intro: the date it was last updated, then the lead.
  const paras = intro.join("\n").trim().split(/\n\s*\n/);
  return { notice: notice.map((l) => l.replace(/^> ?/, "")), title, updated: paras[0], lead: paras.slice(1), sections };
}

// The type of the legal pages, as Flow's: a heading in Mona Sans and Paper, words in Mist at a reading size, links in Indigo (the CSS).
const H1 = { text: { family: DISPLAY, color: PAPER, size: px(56), weight: 600, lineHeight: { unit: "", value: 1.05 }, letterSpacing: { unit: "em", value: -0.03 } } };
const H2 = { text: { family: DISPLAY, color: PAPER, size: px(24), weight: 600, lineHeight: { unit: "", value: 1.25 }, letterSpacing: { unit: "em", value: -0.015 } } };
const BODY = { text: { color: MIST, size: px(17), lineHeight: { unit: "", value: 1.7 } } };

// Links in Indigo, bold and the sub-headings in Paper, list markers in Stone, the withdrawal form on a hairline; the rail a hairline with
// its links on it, the one hovered marked in Indigo; a section lands below the frosted header when its link is followed; the notice in a
// Saffron frame.
const LEGAL_CSS = [
  `.kl-legal-text a{color:${INDIGO};text-decoration:underline;text-decoration-color:rgba(166,174,255,.4);text-underline-offset:3px}.kl-legal-text a:hover{text-decoration-color:${INDIGO}}`,
  `.kl-legal-text strong{color:${PAPER};font-weight:600}.kl-legal-text li::marker{color:${STONE}}.kl-legal-text li+li{margin-top:6px}`,
  `.kl-legal-text h3{color:${PAPER};font-family:"${DISPLAY}",ui-sans-serif,system-ui,sans-serif;font-size:18px;font-weight:600;margin:28px 0 8px}`,
  `.kl-legal-text blockquote{border-left:1px solid ${SEAM};margin:16px 0;padding:2px 0 2px 20px;color:${PAPER}}`,
  `[id^="t-"]{scroll-margin-top:7.5rem}`,
  `.kl-rail ul{list-style:none;margin:0;padding:0;border-left:1px solid ${SEAM}}.kl-rail li{margin:0;padding:0}`,
  `.kl-rail li::marker{content:none}.kl-rail a{display:block;margin-left:-1px;padding:5px 0 5px 16px;border-left:1px solid transparent;color:${MIST};text-decoration:none}`,
  `.kl-rail a:hover,.kl-rail a:focus-visible{color:${PAPER};border-left-color:${INDIGO}}`,
  `@media (max-width:767px){.kl-rail{border-bottom:1px solid ${SEAM};padding-bottom:24px}}`,
  `.kl-notice{border:1px solid ${SAFFRON};border-radius:14px;padding:16px 20px}.kl-notice strong{color:${SAFFRON}}`,
];

const SEO: Record<string, { title: string; description: string }> = {
  privacy: {
    title: "Privacy policy | Kaizena Life",
    description: "What personal data Kaizena Life collects and why, who helps us process it, how long we keep it, and your rights.",
  },
  terms: {
    title: "Terms of service | Kaizena Life",
    description: "The terms for using Kaizena Life and buying a plan: the free trial, renewal and cancelling, your right of withdrawal, and disputes.",
  },
  accessibility: {
    title: "Accessibility statement | Kaizena Life",
    description: "How accessible kaizenalife.com and the Kaizena Life app are, the problems we know about, and how to tell us about one.",
  },
};

/** One legal page, in ink, from its file. */
function legalPage(name: string) {
  return lifePage(`legal-${name}`, (k: LifeKit) => {
    const src = readLegal(name);
    const doc = (lines: string[]) => ({ type: "doc", content: blocks(lines) });

    // The draft notice: a row of its own, first, so the checker names it before anything else.
    const notice = {
      id: k.id(),
      type: "row",
      layout: "1",
      contentMax: 1100,
      style: pad(40, 24, 0),
      background: { type: "color", color: INK },
      at: { sm: { contentMax: 440, style: pad(32, 20, 0) } },
      columns: [
        {
          id: k.id(),
          blocks: [
            {
              id: k.id(),
              type: "richText",
              className: "legal-review-notice kl-notice kl-legal-text",
              doc: doc(src.notice),
              typography: { text: { color: PAPER, size: px(15), lineHeight: { unit: "", value: 1.6 } } },
            },
          ],
        },
      ],
    };

    // The title over a hairline, the date in Stone and the lead in Mist under it.
    const header = {
      id: k.id(),
      type: "row",
      layout: "1",
      contentMax: 1100,
      style: pad(56, 24, 0),
      background: { type: "color", color: INK },
      at: { sm: { contentMax: 440, style: pad(40, 20, 0) } },
      columns: [
        {
          id: k.id(),
          border: { style: "solid", color: SEAM, width: { top: 0, left: 0, right: 0, bottom: 1 } },
          style: pad(0, 0, 40),
          at: { sm: { style: pad(0, 0, 28) } },
          blocks: [
            { id: k.id(), type: "heading", level: 1, text: t(src.title), className: "kf-h1", typography: H1, at: { sm: { typography: { text: { size: px(40) } } } } },
            { id: k.id(), type: "richText", className: "kl-legal-text", doc: doc([src.updated]), typography: { text: { color: STONE, size: px(15) } }, style: margin(14, 0, 0, 0) },
            ...(src.lead.length > 0
              ? [{ id: k.id(), type: "richText", className: "kl-legal-text", doc: doc(src.lead.join("\n\n").split("\n")), typography: { text: { color: MIST, size: px(19), lineHeight: { unit: "", value: 1.6 } } }, style: margin(18, 0, 0, 0) }]
              : []),
          ],
        },
      ],
    };

    // The sections beside the contents rail.
    const rail = {
      id: k.id(),
      type: "row",
      layout: "2",
      gap: 96,
      contentMax: 1100,
      style: pad(56, 24, 140),
      background: { type: "color", color: INK },
      at: { md: { gap: 48 }, sm: { gap: 32, contentMax: 440, style: pad(32, 20, 88) } },
      columns: [
        {
          id: k.id(),
          width: 30,
          sticky: true,
          className: "kl-rail",
          blocks: [
            {
              id: k.id(),
              type: "richText",
              doc: {
                type: "doc",
                content: [
                  {
                    type: "bulletList",
                    content: src.sections.map((s) => ({
                      type: "listItem",
                      content: [{ type: "paragraph", content: [text(s.heading, [{ type: "link", attrs: { href: `#${s.anchor}` } }])] }],
                    })),
                  },
                ],
              },
              typography: { text: { color: MIST, size: px(14), lineHeight: { unit: "", value: 1.45 } } },
            },
          ],
        },
        {
          id: k.id(),
          width: 70,
          blocks: src.sections.flatMap((s, i) => [
            { id: k.id(), type: "heading", level: 2, text: t(s.heading), htmlId: s.anchor, typography: H2, style: margin(i === 0 ? 0 : 40, 0, 0, 0) },
            { id: k.id(), type: "richText", className: "kl-legal-text", doc: doc(s.body), typography: BODY, style: margin(-6, 0, 0, 0) },
          ]),
        },
      ],
    };

    return inkPageDoc({ title: t(src.title), slug: name, seo: { title: t(SEO[name].title), description: t(SEO[name].description) }, rows: [notice, header, rail], css: inkCss(...LEGAL_CSS) });
  });
}

const words = (v: unknown): string => (typeof v === "string" ? v : Array.isArray(v) ? v.map(words).join(" ") : v && typeof v === "object" ? Object.values(v).map(words).join(" ") : "");

// What each file must hold: its numbered sections, and how many open parts the owner has (the count falls as they are settled).
const PAGES = [
  { name: "privacy", sections: 15, checks: 22 },
  { name: "terms", sections: 19, checks: 14 },
  { name: "accessibility", sections: 9, checks: 6 },
];

describe.each(PAGES)("Kaizena Life's $name draft", ({ name, sections, checks }) => {
  const make = () => legalPage(name);

  it("reads every section of its file, in order, numbered from 1", () => {
    const src = readLegal(name);
    expect(src.sections.map((s) => Number(s.heading.split(".")[0]))).toEqual(Array.from({ length: sections }, (_, i) => i + 1));
    expect(src.updated).toMatch(/^Last updated \d+ \w+ 2026$/);
    expect(new Set(src.sections.map((s) => s.anchor)).size).toBe(sections);
  });

  it("builds as the editor would save it, held back from publishing only by the notice and the open parts", () => {
    const page = make();
    const checked = checkPage(`life-legal-${name}`, page);
    expect(checked.errors).toEqual([]);
    expect(pageSlugProblem(page.slug, RESERVED_STORE_PAGE_SLUGS)).toBeNull();
    expect(checked.claims).toEqual([]);
    expect(checked.seo[0]).toBeLessThan(60);
    expect(checked.seo[1]).toBeLessThan(160);
    const issues = (JSON.parse(readFileSync(path.join(tmpdir(), "kaizena-site-pages", `life-legal-${name}.check.json`), "utf8")) as { issues: [string, string][] }).issues;
    const blocking = issues.filter(([, severity]) => severity === "blocking").map(([rule]) => rule);
    expect(blocking.filter((r) => r === "legal_notice")).toHaveLength(1);
    expect(blocking.filter((r) => r !== "legal_notice" && r !== "placeholder")).toEqual([]);
    expect(checked.blocking).toBe(blocking.length);
    // Every open part reaches the page as it was written, none lost to the markdown.
    const said = words((checked.page as PageContent).rows);
    expect(said.match(/\[\[Check: /g) ?? []).toHaveLength(checks + 1);
    expect(said).not.toMatch(/\*\*|\]\(|(?<!\[)\[(?!\[)[^\]]*\](?!\])/);
    expect(JSON.stringify(make())).toBe(JSON.stringify(page));
    expect(page.css.length).toBeLessThan(8_000);
  });

  it("names the seller, links only its own pages and real places, and says nothing the evidence dropped", () => {
    const page = make();
    const json = JSON.stringify(page);
    expect(json).toContain("Human Web André Giæver");
    expect(json).not.toMatch(/HumanWeb AS|RevenueCat|HeyGen|Fish Audio|In-App Purchase|without warranties/);
    const hrefs = [...json.matchAll(/"href":"([^"]+)"/g)].map((m) => m[1]);
    for (const href of hrefs) expect(href, href).toMatch(/^(#t-[a-z0-9-]+|\/(privacy|terms|plans|cookies|account-deletion)|https:\/\/www\.uutilsynet\.no)$/);
  });
});
