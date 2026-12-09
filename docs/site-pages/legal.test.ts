// The legal pages (`/terms`, `/privacy`, `/data-processing-agreement` and the unpublished `/imprint`), made again in ink on 9 December 2026
// from the site map (docs/site-pages/site-map.md, *The pages*: "Design only. Wording unchanged; a contents rail with numbered sections. The
// agreement's sub-processors on a map of the EU"; the imprint "Draft, design only").
//
// What changed is the look alone. Every word, heading and link stays exactly as the owner left it, in English and in Norwegian: each
// heading and text block is carried over whole, with its own id, from the page as it was in production on 9 December (its draft, the same
// as the published page), and its Norwegian translation with it. Around them: the ink page (Mona Sans headings in Paper, words in Mist, links
// in Indigo), the page's title over a hairline, and beside the sections a contents rail that stays in view, listing the sections' own
// numbered headings as links to them (the rail repeats the headings' words and adds none). The imprint, short and without numbered
// sections, is a fact sheet instead: each heading beside its text, on hairlines. The agreement's sub-processors, as section 6 lists them, are
// drawn on a dot map of the EU under that section: the two the text places in Ireland lit in Indigo on Ireland, the two it gives no place
// beside them with an open mark. The map's words are the list's own (`data-no` carries the Norwegian, as on the front page).
//
// THE SOURCE IS NOT IN THE REPOSITORY. The pages as they were (`<slug>.json`, each a copy of `commerce.pages.draft` for the house store, its
// `md5(draft::text)` checked against production) are in the batch's scratchpad folder, `SOURCE` below, as the brief asked: the generator reads
// them from there, and without them its tests are skipped. To make a page again later, copy its draft from production into that folder first.
// The tests prove the wording did not change: every text and every translation of the new page equals the source's, in the page as built and
// as the editor's save parses it.
//
// Each page's claims check (`inkChecks`) runs as on every ink page; the imprint keeps the owner's open placeholder for its phone number
// (`[[Add: phone number]]`, site-map.md *Open for the owner*) and its one heading without Norwegian (*Register*), so it has one text that
// reads the same in Norwegian. Ink's checks allow no blocking issue, and that placeholder is one (the rule `placeholder`), so the imprint
// runs `imprintChecks()` below: the same checks, allowing exactly that one placeholder and nothing else.
import { existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import type { PageContent } from "../../src/lib/page-content";
import { findClaims } from "../../src/lib/claims";
import { cleanTranslations, translationProgress } from "../../src/lib/page-translation";

import { DISPLAY, INDIGO, INK, MIST, PAPER, SEAM, STONE, px } from "./ink";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite } from "./ink-rows";
import { checkPage, margin, pad } from "./parts";

/** Where the pages as they were are kept (the scratchpad of batch F, 9 December 2026), never in the repository. */
const SOURCE = "/tmp/claude-0/s/398783362226/scratchpad/batch-f/source";

type Doc = { type: "doc"; content: Node[] };
type Node = { type: string; text?: string; content?: Node[]; marks?: { type: string; attrs?: Record<string, unknown> }[] };
type SourceBlock = { id: string; type: "heading" | "richText"; text?: string; level?: number; htmlId?: string; doc?: Doc };
type Source = {
  title: string;
  slug: string;
  seo: { title: string; description: string };
  rows: { columns: { blocks: SourceBlock[] }[] }[];
  thumbnail: unknown;
  translations: { "nb-NO": Record<string, unknown> };
};
type Built = { title: string; seo: { title: string; description: string }; rows: { columns: { blocks: Record<string, unknown>[] }[] }[]; translations: Record<string, Record<string, unknown>> };

const sourcePath = (slug: string) => `${SOURCE}/${slug}.json`;
const readSource = (slug: string) => JSON.parse(readFileSync(sourcePath(slug), "utf8")) as Source;
const sourceBlocks = (src: Source) => src.rows.flatMap((r) => r.columns.flatMap((c) => c.blocks));
const keyOf = (b: SourceBlock) => `block.${b.id}.${b.type === "heading" ? "text" : "doc"}`;

/** A section: its heading (h2, with its anchor) and the blocks under it. */
type Section = { head: SourceBlock; body: SourceBlock[] };
function sectionsOf(src: Source) {
  const blocks = sourceBlocks(src);
  const h1 = blocks[0];
  const sections: Section[] = [];
  const intro: SourceBlock[] = [];
  for (const b of blocks.slice(1)) {
    if (b.type === "heading" && b.level === 2) sections.push({ head: b, body: [] });
    else (sections.at(-1)?.body ?? intro).push(b);
  }
  return { h1, intro, sections };
}

// The type of the legal pages: a heading in Mona Sans and Paper, words in Mist at a reading size, links in Indigo (the page's CSS).
const H1 = { text: { family: DISPLAY, color: PAPER, size: px(56), weight: 600, lineHeight: { unit: "", value: 1.05 }, letterSpacing: { unit: "em", value: -0.03 } } };
const H2 = { text: { family: DISPLAY, color: PAPER, size: px(24), weight: 600, lineHeight: { unit: "", value: 1.25 }, letterSpacing: { unit: "em", value: -0.015 } } };
const LABEL = { text: { family: DISPLAY, color: PAPER, size: px(18), weight: 600, lineHeight: { unit: "", value: 1.35 }, letterSpacing: { unit: "em", value: -0.01 } } };
const BODY = { text: { color: MIST, size: px(17), lineHeight: { unit: "", value: 1.7 } } };

/**
 * A legal page in ink. `layout`: `rail`, the sections beside a contents rail (terms, privacy, the agreement); `facts`, each heading beside
 * its text (the imprint). `map`: the agreement's sub-processors on the EU under the section with that anchor.
 */
function legalPage(slug: string, o: { layout: "rail" | "facts"; map?: string }) {
  const k = inkSite(slug);
  const inNb = () => k.lang() === "nb";

  function build() {
    const src = readSource(slug);
    const nb = src.translations["nb-NO"];
    // A text in the language being built: the source's own, or its Norwegian where the source has one (where it has none, the English stays,
    // as on the live page).
    const textOf = (b: SourceBlock) => (inNb() ? ((nb[keyOf(b)] as string | undefined) ?? b.text ?? "") : (b.text ?? ""));
    const docOf = (b: SourceBlock) => (inNb() ? ((nb[keyOf(b)] as Doc | undefined) ?? b.doc) : b.doc);
    const { h1, intro, sections } = sectionsOf(src);

    // Each source block as it was (id, type, level, anchor, words), with the look added.
    const heading = (b: SourceBlock, typography: unknown, extra: Record<string, unknown> = {}) => ({ ...b, text: textOf(b), typography, ...extra });
    const text = (b: SourceBlock, extra: Record<string, unknown> = {}) => ({ ...b, doc: docOf(b), className: "kf-legal-text", typography: BODY, ...extra });

    // The title over a hairline, and the date it was last updated (the intro) in Stone.
    const header = {
      id: k.id(),
      type: "row",
      layout: "1",
      contentMax: 1100,
      style: pad(112, 24, 0),
      background: { type: "color", color: INK },
      at: { sm: { contentMax: 440, style: pad(96, 20, 0) } },
      columns: [
        {
          id: k.id(),
          // A hairline under the title over the rail; the imprint's facts have their own.
          ...(o.layout === "rail" ? { border: { style: "solid", color: SEAM, width: { top: 0, left: 0, right: 0, bottom: 1 } } } : {}),
          style: pad(0, 0, o.layout === "rail" ? 40 : 16),
          at: { sm: { style: pad(0, 0, o.layout === "rail" ? 28 : 8) } },
          blocks: [
            heading(h1, H1, { className: "kf-h1", at: { sm: { typography: { text: { size: px(40) } } } } }),
            ...intro.map((b) => text(b, { className: "kf-legal-text kf-updated", typography: { text: { color: STONE, size: px(15) } }, style: margin(14, 0, 0, 0) })),
          ],
        },
      ],
    };

    // The agreement's sub-processors on the EU (an HTML frame: its words are the section's own list, in both languages).
    const mapAfter = (s: Section) =>
      o.map && s.head.htmlId === o.map ? [{ id: k.id(), type: "html", title: textOf(s.head), html: subProcessorMap(s, src), style: margin(32, 0, 0, 0) }] : [];

    const rail = () => ({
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
          className: "kf-rail",
          blocks: [
            {
              id: k.id(),
              type: "richText",
              doc: {
                type: "doc",
                content: [
                  {
                    type: "bulletList",
                    content: sections.map((s) => ({
                      type: "listItem",
                      content: [{ type: "paragraph", content: [{ type: "text", text: textOf(s.head), marks: [{ type: "link", attrs: { href: `#${s.head.htmlId}` } }] }] }],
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
          className: "kf-legal",
          blocks: sections.flatMap((s, i) => [
            heading(s.head, H2, { style: margin(i === 0 ? 0 : 40, 0, 0, 0) }),
            ...s.body.map((b) => text(b, { style: margin(-6, 0, 0, 0) })),
            ...mapAfter(s),
          ]),
        },
      ],
    });

    // The imprint: each heading beside its text, a hairline over both.
    const facts = () =>
      sections.map((s, i) => ({
        id: k.id(),
        type: "row",
        layout: "2",
        gap: 48,
        contentMax: 1100,
        style: pad(i === 0 ? 24 : 0, 24, i === sections.length - 1 ? 140 : 0),
        background: { type: "color", color: INK },
        at: { md: { gap: 32 }, sm: { gap: 4, contentMax: 440, style: pad(i === 0 ? 16 : 0, 20, i === sections.length - 1 ? 88 : 0) } },
        columns: [
          {
            id: k.id(),
            width: 32,
            border: { style: "solid", color: SEAM, width: { top: 1, left: 0, right: 0, bottom: 0 } },
            style: pad(24, 0, 28),
            at: { sm: { style: pad(24, 0, 0) } },
            blocks: [heading(s.head, LABEL)],
          },
          {
            id: k.id(),
            width: 68,
            className: "kf-fact",
            border: { style: "solid", color: SEAM, width: { top: 1, left: 0, right: 0, bottom: 0 } },
            style: pad(24, 0, 28),
            at: { sm: { border: { style: "solid", color: SEAM, width: { top: 0, left: 0, right: 0, bottom: 0 } }, style: pad(0, 0, 24) } },
            blocks: s.body.map((b) => text(b)),
          },
        ],
      }));

    return inkPageDoc({
      title: inNb() ? ((nb.title as string | undefined) ?? src.title) : src.title,
      slug: src.slug,
      seo: {
        title: inNb() ? ((nb["seo.title"] as string | undefined) ?? src.seo.title) : src.seo.title,
        description: inNb() ? ((nb["seo.description"] as string | undefined) ?? src.seo.description) : src.seo.description,
      },
      rows: [header, ...(o.layout === "rail" ? [rail()] : facts())],
      css: inkCss(...LEGAL_CSS),
      ...(src.thumbnail ? { thumbnail: src.thumbnail as Record<string, unknown> } : {}),
    });
  }

  return { make: () => k.bilingual(build), slug };
}

// The page's own CSS: links in Indigo, bold in Paper, the list markers in Stone; the rail a hairline with its links on it, the one hovered
// marked in Indigo; a section's heading lands below the frosted header when its link is followed; the imprint's value (the second paragraph)
// in Paper.
const LEGAL_CSS = [
  `.kf-legal-text a{color:${INDIGO};text-decoration:underline;text-decoration-color:rgba(166,174,255,.4);text-underline-offset:3px}.kf-legal-text a:hover{text-decoration-color:${INDIGO}}`,
  `.kf-legal-text strong{color:${PAPER};font-weight:600}.kf-legal-text li::marker{color:${STONE}}.kf-legal-text li+li{margin-top:6px}`,
  `[id^="t-"]{scroll-margin-top:7.5rem}`,
  `.kf-rail ul{list-style:none;margin:0;padding:0;border-left:1px solid ${SEAM}}.kf-rail li{margin:0;padding:0}`,
  `.kf-rail li::marker{content:none}.kf-rail a{display:block;margin-left:-1px;padding:5px 0 5px 16px;border-left:1px solid transparent;color:${MIST};text-decoration:none}`,
  `.kf-rail a:hover,.kf-rail a:focus-visible{color:${PAPER};border-left-color:${INDIGO}}`,
  `@media (max-width:767px){.kf-rail{border-bottom:1px solid ${SEAM};padding-bottom:24px}}`,
  `.kf-fact p+p{color:${PAPER};font-family:"${DISPLAY}",ui-sans-serif,system-ui,sans-serif;font-size:19px;font-weight:500;margin-top:6px}`,
];

// ---------------------------------------------------------------------------------------------------------------------------------
// The agreement's sub-processors on the EU. A dot map (each dot about 0.6 degrees of latitude) drawn from Natural Earth's 1:50m countries
// (public domain; the `world-atlas` package's `countries-50m.json`), at 52 degrees north, the EU's 27 members in Stone, Ireland in Indigo,
// the rest of Europe in Seam. `i` Ireland, `e` the EU, `o` the rest of Europe, `.` sea. From 11 degrees west to 35 east, 70.6 north to 34.6.
const EU_DOTS = [
  "..................................o..oo.ooo.....",
  "...............................o..ooooooeo......",
  "..............................oo.oooooeeeeo.....",
  "...........................oo.oooeeoooeee.......",
  "..........................o.ooeeeeeeeeeee.......",
  "...........................ooeeeeeeeeeeeeee.....",
  "..........................oooeeeeeeeeeeeee......",
  ".........................oooeeeeeeeeeeeeee......",
  ".........................ooeeeeeeeeeeeeeeee.....",
  "........................oooeeeeeee....eeee......",
  ".......................oooeeeeeeee...eeeeee.....",
  "......................o.oeeeeeeee...eeeeeee.....",
  ".....................oooeeeeeeee...eeeeeeee.....",
  "...................oooooeeeeee....eeeeeeeeee....",
  "....o............oooooooeeeeee....eeeeeeeee.....",
  ".................ooooooooeeee.....eeeeeeee......",
  ".................oooooooeeeee.....eeeeeee.......",
  "..........o......o.ooooooeeeee.....eee..........",
  "..................ooooooeeeeeee.................",
  "..................oooo.oeeeeeee.....eeee........",
  "........o.........ooo..eeeeee......eeeee........",
  "......oo................eeeee.....e..eee........",
  "......oooo............e.eeeee.e...e..eee........",
  "......ooo...........ee...eeee....eeeeeee........",
  "......ooo...........ee...eee.....eeeeeeee.......",
  "......oooo..........ee.e.e........eeeeeoooo.....",
  "...ioo.ooo...........e..e.........oeeeeooooo....",
  "...ooo..ooo..........ee..e...ee.eooeeeoooooo....",
  "..iii....ooo.........eeeee.eeeeeeeeeoooooooo....",
  "...iii..oooo.....eeeeeeeeeeeeeeeeeeeooooooooo...",
  "..iii...oooooo...eeeeeeeeeeeeeeeeeeeoooooooo....",
  ".iii...oooooo...eeeeeeeeeeeeeeeeeeeeooooooooooo.",
  ".........ooo....eeeeeeeeeeeeeeeeeeeeooooooooooo.",
  ".......ooo...eeeeeeeeeeeeeeeeeeeeeeeoooooooooooo",
  "......o......eeeeeeeeeeeeeeeeeeeeeeeoooooooooooo",
  "............eeeeeeeeeeeeeeeeeeeeeeeooooooooooooo",
  "..........eeeeeeeeeeeeeeeeeeeeeeeeeooooooooooooo",
  ".......eeeeeeeeeeeeeeeeeeeeeeeeeeeeooooooooooooo",
  "........eeeeeeeeeeeeeeeeeeeeeeeeeeeeeoeeoooooooo",
  "..........eeeeeeeeeoooeeeeeeeeeeeeeeeeeeoooooooo",
  "..........eeeeeeeeooooeeeeeeeeeeeeeeeeeeeooo.ooo",
  "...........eeeeeeeeoeeeeeeeeeeeeoeeeeeeeeoo...oo",
  "...........eeeeeeeeeeeee..eeeeeooeeeeeeeeo...ooo",
  "...........eeeeeeeeeeeee...eooooooeeeeeee.....o.",
  "..........eeeeeeeeee..eee..eoooooooeeeeee.......",
  "...e......eeeeeeeee...eeee..eooooooeeeeee.......",
  "..eeeeeeeeeeeee........eee...eoooooeeeee........",
  "...eeeeeeeeeeee......e.eee.....ooooeeeee........",
  "...eeeeeeeeeeee.........eeee....oooeeeeoo....ooo",
  "...eeeeeeeeee.............eee...oooeeeeooo..oooo",
  "...eeeeeeeee........ee.....eee..oeee...o.ooooooo",
  "...eeeeeeeee........ee......e.e.oee....ooooooooo",
  "..eeeeeeeee.........ee......e....eee...ooooooooo",
  "...eeeeeeeee................e....ee....ooooooooo",
  "...eeeeeeee................e......ee..eooooooooo",
  "...eeeeeeee..............ee.......ee....oooooooo",
  ".....eeeee................e.......e....e.ooooooo",
  ".....e....................................o..oo.",
  "................................................",
  ".....................................ee.......o.",
];
/** Dublin (53.35 N, 6.26 W) on the grid: columns of 0.975 degrees of longitude from 11 W, rows of 0.6 degrees from 70.6 N. */
const DUBLIN = { x: (11 - 6.26) / 0.9746, y: (70.6 - 53.35) / 0.6 };

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const plain = (nodes: Node[] = []): string => nodes.map((n) => n.text ?? plain(n.content)).join("");

/** The section's list (the bullet list in its text), each sub-processor's name (its bold) and the words after it, in both languages. */
function listOf(doc: Doc | undefined) {
  const list = doc?.content.find((n) => n.type === "bulletList");
  return (list?.content ?? []).map((item) => {
    const runs = item.content?.[0]?.content ?? [];
    const name = runs.filter((r) => r.marks?.some((m) => m.type === "bold")).map((r) => r.text).join("");
    const rest = plain(runs.filter((r) => !r.marks?.some((m) => m.type === "bold")));
    return { name, rest };
  });
}

function subProcessorMap(s: Section, src: Source) {
  const text = s.body.find((b) => b.type === "richText");
  const en = listOf(text?.doc);
  const nb = listOf(text ? (src.translations["nb-NO"][keyOf(text)] as Doc | undefined) : undefined);
  // Placed where the agreement's own words place it: in Ireland.
  const items = en.map((p, i) => ({ ...p, nb: nb[i]?.rest ?? p.rest, ireland: /\bIreland\b/.test(p.rest) }));

  const path = (ch: string) =>
    EU_DOTS.flatMap((row, y) => [...row].map((c, x) => (c === ch ? `M${x + 0.5} ${y + 0.5}h0` : ""))).join("");
  const svg =
    `<svg viewBox="0 0 48 60" aria-hidden="true" focusable="false">` +
    `<path d="${path("o")}" stroke="${SEAM}" stroke-width=".6" stroke-linecap="round"/>` +
    `<path d="${path("e")}" stroke="${STONE}" stroke-opacity=".75" stroke-width=".6" stroke-linecap="round"/>` +
    `<path d="${path("i")}" stroke="${INDIGO}" stroke-width=".72" stroke-linecap="round"/>` +
    `<circle cx="${(DUBLIN.x + 0.5).toFixed(2)}" cy="${(DUBLIN.y + 0.5).toFixed(2)}" r="1.9" fill="none" stroke="${INDIGO}" stroke-width=".3"/>` +
    `</svg>`;
  const list =
    "<ul>" +
    items
      .map((p) => `<li><i class="${p.ireland ? "on" : "off"}"></i><span><b>${escapeHtml(p.name)}</b><span data-no="${escapeHtml(p.nb)}">${escapeHtml(p.rest)}</span></span></li>`)
      .join("") +
    "</ul>";
  const css = [
    // The frame's colour scheme is its element's (src/lib/html-frame.ts), or the browser paints the frame opaque.
    ":root{color-scheme:normal}html,body{background:transparent;margin:0}",
    `.m{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:32px;align-items:center;padding:28px;border:1px solid ${SEAM};border-radius:16px}`,
    "svg{display:block;width:100%;max-width:300px;height:auto;margin:0 auto}",
    `ul{list-style:none;margin:0;padding:0;font-size:15px;line-height:1.5;color:${MIST}}`,
    `li{display:grid;grid-template-columns:12px 1fr;gap:12px;padding:12px 0;border-top:1px solid ${SEAM}}li:first-child{border-top:0}`,
    `b{color:${PAPER};font-weight:600}`,
    `i{display:block;width:10px;height:10px;margin-top:6px;border-radius:50%;box-sizing:border-box}i.on{background:${INDIGO}}i.off{border:1.5px solid ${STONE}}`,
    "@media (max-width:560px){.m{grid-template-columns:1fr;gap:16px;padding:20px}svg{max-width:220px}}",
  ].join("");
  // Norwegian on the Norwegian page (an address with `/no/` in it, as `/no/data-processing-agreement`), as the front page's diagram does.
  const script =
    "<script>if(/\\/no(\\/|$)/.test(new URL(document.baseURI).pathname)){document.documentElement.lang='nb';" +
    "for(const e of document.querySelectorAll('[data-no]'))e.textContent=e.getAttribute('data-no')}</script>";
  return `<style>${css}</style><div class="m">${svg}${list}</div>${script}`;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The four pages.
const TERMS = legalPage("terms", { layout: "rail" });
const PRIVACY = legalPage("privacy", { layout: "rail" });
const AGREEMENT = legalPage("data-processing-agreement", { layout: "rail", map: "t-subprocessors" });
const IMPRINT = legalPage("imprint", { layout: "facts" });

export const termsPage = TERMS.make;
export const privacyPage = PRIVACY.make;
export const dataProcessingAgreementPage = AGREEMENT.make;
export const imprintPage = IMPRINT.make;

/**
 * The imprint's checks: `inkChecks` (ink-check.ts), save that the page checker's one blocking finding is allowed, and only it: the owner's
 * placeholder for the phone number (`[[Add: phone number]]`, rule `placeholder`), which stays until the owner fills it in (site-map.md,
 * *Open for the owner*). The editor saves it as a draft and will not publish it until then, as with the draft today.
 */
function imprintChecks(name: string, make: () => { slug: string; seo: { title: string; description: string }; css?: string }, o: { sameInNb: number }) {
  it(`builds ${name} as the editor would save it, its phone number still to fill in`, () => {
    const page = make();
    const checked = checkPage(name, page);
    expect(checked.errors).toEqual([]);
    expect(checked.slugProblem).toBeNull();
    const found = JSON.parse(readFileSync(path.join(tmpdir(), "kaizena-site-pages", `${name}.check.json`), "utf8")) as { issues: string[][] };
    expect(found.issues.filter((i) => i[1] === "blocking").map((i) => i[0])).toEqual(["placeholder"]);
    expect(checked.blocking).toBe(1);
    expect(checked.claims).toEqual([]);
    expect((checked.page as PageContent).css).toBe(page.css);
    expect(JSON.stringify(make())).toBe(JSON.stringify(page));
    expect((page.css ?? "").length).toBeLessThan(8_000);
  });
  it(`has every text of ${name} in Norwegian that the owner's draft has`, () => {
    const page = checkPage(name, make()).page as PageContent;
    const progress = translationProgress(page, "nb-NO");
    expect(progress.of - progress.done).toBe(o.sameInNb);
    const nb = page.translations?.["nb-NO"] ?? {};
    const cleaned = cleanTranslations(page, [{ locale: "nb-NO", name: "Norwegian" }]);
    expect(cleaned.ok && cleaned.content.translations?.["nb-NO"]).toEqual(nb);
    expect(findClaims(JSON.stringify(nb))).toEqual([]);
  });
}

/** The wording of the page as built (and as the editor's save parses it) is the source's, every text and every translation. */
function sameWording(make: () => unknown, slug: string) {
  const src = readSource(slug);
  const built = make() as Built;
  const saved = checkPage(`${slug}-wording`, built as never).page as unknown as Built;
  for (const page of [built, saved]) {
    const blocks = new Map(page.rows.flatMap((r) => r.columns.flatMap((c) => c.blocks)).map((b) => [b.id as string, b]));
    for (const b of sourceBlocks(src)) {
      const now = blocks.get(b.id);
      expect(now, `${slug}: ${b.id} is on the page`).toBeDefined();
      expect(now?.type).toBe(b.type);
      if (b.type === "heading") expect([now?.text, now?.level, now?.htmlId]).toEqual([b.text, b.level, b.htmlId]);
      else expect(now?.doc).toEqual(b.doc);
    }
    expect([page.title, page.seo]).toEqual([src.title, src.seo]);
    const nb = page.translations["nb-NO"];
    const was = src.translations["nb-NO"];
    for (const [key, value] of Object.entries(was)) expect(nb[key], `${slug}: ${key}`).toEqual(value);
    // The only Norwegian the source has not: the rail's links and the map's title, each in the words of the sections' Norwegian headings.
    const headings = new Set(sectionsOf(src).sections.map((s) => (was[keyOf(s.head)] as string | undefined) ?? s.head.text));
    for (const key of Object.keys(nb).filter((key) => !(key in was))) {
      const value = nb[key];
      const words = typeof value === "string" ? [value] : listTexts(value as Doc);
      for (const w of words) expect(headings.has(w), `${slug}: ${key} says "${w}"`).toBe(true);
    }
  }
}
const listTexts = (doc: Doc): string[] => doc.content.flatMap((n) => (n.text !== undefined ? [n.text] : listTexts({ type: "doc", content: n.content ?? [] })));

for (const [page, name, make, sameInNb] of [
  [TERMS, "terms", termsPage, 0],
  [PRIVACY, "privacy", privacyPage, 0],
  [AGREEMENT, "data-processing-agreement", dataProcessingAgreementPage, 0],
  // *Register* has no Norwegian on the live draft (nor in the imprint's rows); it stays so.
  [IMPRINT, "imprint", imprintPage, 1],
] as const) {
  describe.skipIf(!existsSync(sourcePath(page.slug)))(`${name} (needs ${sourcePath(page.slug)})`, () => {
    if (name === "imprint") imprintChecks(name, make as () => never, { sameInNb });
    else inkChecks(name, make as () => never, { sameInNb });
    it(`keeps every word of ${name}, in English and Norwegian`, () => sameWording(make, page.slug));
    it(`links ${name}'s rail and map only to its own sections`, () => {
      const json = JSON.stringify(make());
      for (const [, anchor] of json.matchAll(/"href":"#([^"]*)"/g)) expect(json).toContain(`"htmlId":"${anchor}"`);
    });
  });
}
