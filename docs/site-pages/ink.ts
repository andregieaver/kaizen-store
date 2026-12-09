// Ink: the look of Kaizena Flow's own pages since the front page of 8 December 2026 (docs/site-design.md 3.1, *The front page's palette*;
// docs/site-pages/README.md, *Front page*), as parts every page's generator shares. A page is a deep, nearly neutral black with no glow;
// its headlines are large and tight in Mona Sans, each a sentence and a quieter continuation; the product is shown in its own windows
// (`appPreview`), crisp and unlit; hairlines rather than cards; one crafted, memorable thing per page. Two colours carry meaning and do
// nothing else: Indigo is the AI manager's (its marks, links), Saffron the owner's yes (what waits for it).
//
// A page's generator makes its builder with `inkPage(key)`: the language switch (`L`, every line's Norwegian beside its English), ids
// that are the same every build (a hash of the key and the place), and the blocks of the look. `bilingual(build)` builds the page twice
// and returns the English with its `nb-NO` translation, as the builder's translation view would save it.
import { createHash } from "node:crypto";

import type { PageContent } from "../../src/lib/page-content";
import { translationOf } from "../../src/lib/page-translation";
import { doc, margin, para } from "./parts";

// The palette. Contrast on Ink: Paper 17.3:1, Mist 11.5:1, Stone 5.9:1, Indigo 9.4:1, Saffron 12.2:1; on Graphite each stays above 5.4:1;
// Ink on Paper 17.3:1.
/** The page: a black with a breath of the owner's indigo in it, never navy. Every row is Ink, so the rows meet without a seam. */
export const INK = "#0c0d12";
/** Raised: the app previews' windows, a band that stands apart. */
export const GRAPHITE = "#16171e";
/** Hairlines: over the parts and the facts, round the previews. */
export const SEAM = "#272933";
/** Headlines, the bold lead of a paragraph, and the main button. */
export const PAPER = "#f3f2ee";
/** Words. */
export const MIST = "#c5c7d0";
/** The quiet half of a headline, and small print. */
export const STONE = "#8b8e9a";
/** The AI manager's: the owner's lux-purple (#242a60) lifted for the night. Its marks and arms, the icons, and links. */
export const INDIGO = "#a6aeff";
/** The owner's own: what waits for their yes. Never a link, never a heading. */
export const SAFFRON = "#ffc35c";
/** The headlines' family (installed for the platform, D59); words stay in the theme's Inter. */
export const DISPLAY = "Mona Sans";
/**
 * A window's backdrop (the builder's *Radial blur*, still): a faint lift of the AI manager's indigo behind the window's top, falling away
 * to the page's ink at the panel's corners. Simple, and never a glow. (The owner, 9 December: the marbled lines were too much behind it.)
 */
export const BACKDROP = { type: "gradient", style: "radial", colors: ["#252950", "#15162a", "#0e0f15"], focus: { x: 50, y: 18 }, flow: "still" };

export const px = (value: number) => ({ unit: "px", value });
/** The quiet half of a headline: `Headline. <quiet>More of it.</quiet>`, drawn in Stone by the page's CSS (`.kf-quiet`). */
export const quiet = (text: string) => `<span class="kf-quiet">${text}</span>`;

export type Run = { text: string; bold?: boolean; href?: string };
export type Lang = "en" | "nb";

/** A page's builder: its language, its ids and the blocks of the look. */
export function inkPage(key: string) {
  let lang: Lang = "en";
  let count = 0;
  const L = (en: string, nb: string) => (lang === "nb" ? nb : en);
  // The nth id of a build is the same every time (a version-4 form of a hash of its place), so both builds share them and the next save
  // of the page changes only what changed.
  const id = () => {
    const h = createHash("sha256").update(`kaizena-flow/${key}/${count++}`).digest("hex");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${((parseInt(h[16], 16) & 3) | 8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
  };
  const rich = (content: unknown[], extra: Record<string, unknown> = {}) => ({ id: id(), type: "richText", doc: doc(...content), ...extra });

  /** A heading in one part, sentence case, in Paper, set in Mona Sans: large and tight, and tighter the larger it is. */
  const heading = (level: 1 | 2 | 3, text: string, size: number, o: { align?: "left" | "center"; phone?: number; extra?: Record<string, unknown> } = {}) => ({
    id: id(),
    type: "heading",
    level,
    text,
    typography: {
      text: {
        family: DISPLAY,
        color: PAPER,
        size: px(size),
        weight: 600,
        lineHeight: { unit: "", value: level === 1 ? 1.02 : level === 2 ? 1.1 : 1.3 },
        letterSpacing: { unit: "em", value: level === 1 ? -0.035 : level === 2 ? -0.025 : -0.01 },
        ...(o.align ? { align: o.align } : {}),
      },
    },
    ...(o.phone ? { at: { sm: { typography: { text: { size: px(o.phone) } } } } } : {}),
    ...o.extra,
  });

  /** A paragraph of words: its lead sentence in Paper (bold in the text, drawn at a medium weight by `.kf-two strong`), the rest in Mist. */
  const words = (runs: Run[], o: { size?: number; align?: "left" | "center"; phone?: number; extra?: Record<string, unknown> } = {}) =>
    rich([para(...runs)], {
      className: "kf-two",
      typography: { text: { color: MIST, size: px(o.size ?? 18), lineHeight: { unit: "", value: 1.6 }, ...(o.align ? { align: o.align } : {}) } },
      ...(o.phone ? { at: { sm: { typography: { text: { size: px(o.phone) } } } } } : {}),
      ...o.extra,
    });

  /** A section's headline: the sentence and its quieter half, short. */
  const headline = (text: string, o: { align?: "left" | "center"; size?: number } = {}) =>
    heading(2, text, o.size ?? 48, { phone: 32, align: o.align, extra: { className: "kf-h2" } });

  /** The paragraph under a headline. */
  const under = (runs: Run[]) => words(runs, { size: 18, phone: 17, extra: { className: "kf-two kf-under", style: margin(4, 0, 0, 0) } });

  /**
   * The main action (5.3): a pill, Paper on Ink (the page's CSS). Get Started with Flow, to sign-up, unless the page names its own. The
   * front page's buttons carry the owner's white text (`white`, 8 December, set in the builder before its canvas drew the page's
   * `body .kz-btn`); the page's rule wins over it everywhere, so a new page leaves it out.
   */
  const mainAction = (align: "left" | "center", o: { label?: string; href?: string; white?: boolean } = {}) => ({
    id: id(),
    type: "dualButton",
    first: { label: o.label ?? L("Get Started with Flow", "Kom i gang med Flow"), href: o.href ?? "/sign-up" },
    second: { label: "", href: "", variant: "outline" },
    size: "lg",
    shape: "pill",
    gap: 30,
    align,
    ...(o.white ? { typography: { text: { color: "#ffffff" } } } : {}),
    style: margin(28, 0, 0, 12),
    at: { sm: { stack: true, align: "center", style: margin(20, 0, 0, 20) } },
  });

  /** The second action: a text link under the button, never a second button (5.3), in Indigo. */
  const textLink = (text: string, href: string, align: "left" | "center") =>
    rich([para({ text, href })], {
      className: "kf-link",
      typography: { text: { color: INDIGO, size: px(17), weight: 500, align } },
      style: margin(-14, 0, 0, 0),
      at: { sm: { typography: { text: { align: "center" } } } },
    });

  /** A link in a list or under a part: Indigo, a little smaller than the words. */
  const smallLink = (text: string, href: string, extra: Record<string, unknown> = {}) =>
    rich([para({ text, href })], { className: "kf-link", typography: { text: { color: INDIGO, size: px(15), weight: 500 } }, style: margin(-8, 0, 0, 0), ...extra });

  /** The page in English with its Norwegian translation, both builds sharing every id. */
  function bilingual<P extends object>(build: () => P): P & { translations: Record<string, Record<string, unknown>> } {
    lang = "en";
    count = 0;
    const en = build();
    const made = count;
    lang = "nb";
    count = 0;
    const nb = build();
    const same = count === made;
    lang = "en";
    if (!same) throw new Error(`${key}: the Norwegian build made a different number of ids from the English one.`);
    return { ...en, translations: { "nb-NO": translationOf(en as unknown as PageContent, nb as unknown as PageContent) } };
  }

  return { L, id, rich, heading, words, headline, under, mainAction, textLink, smallLink, bilingual, lang: () => lang };
}

/**
 * The look's CSS that every ink page carries in its own CSS (D100, `content.css`) while the site's other pages keep their sand: the theme's
 * colours turned to ink (the app previews, the header, the bottom bar and the menu are drawn in them; as specific as the theme's own rules,
 * `html:root[data-store-theme]` and its `.kz-on-dark` and `.kz-on-light` rows, and after them); the buttons, which the site CSS paints
 * with `!important`, in Paper; the header frosted; the shared footer's sand and brown under a deeper ink; the headlines' quiet halves and
 * measures; the parts' names in Mona Sans. When every page is ink, this belongs in the site's CSS and theme instead.
 */
export const INK_CSS = [
  `html:root[data-store-theme],html:root[data-store-theme] :is(.kz-on-dark,.kz-on-light){--background:${INK};--foreground:${PAPER};--muted:${STONE};--surface:${GRAPHITE};--border:${SEAM};--accent:${INDIGO};--accent-foreground:${INK};`,
  `--canvas:${INK};--card:${GRAPHITE};--sunken:#101117;--line:${SEAM};--edge:${SEAM};--ink:${PAPER};--ink-2:${STONE};`,
  `--inverse:${PAPER};--inverse-ink:${INK};--brand:${PAPER};--brand-ink:${INK};color-scheme:dark}`,
  `body{background-color:${INK}}`,
  `body .kz-btn{background-color:${PAPER}!important;--kz-btn-fill:${PAPER}!important;border-color:${PAPER}!important;color:${INK}!important;font-weight:600}`,
  // The header: Ink, a little see-through over what scrolls under it; a column that stays in view sits under it.
  `header.site-header .kz-on-light{background:rgba(12,13,18,.78)!important;-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);color:${PAPER}!important}`,
  `html:root{--kz-sticky-top:7rem}`,
  // The header's button on one line (its Norwegian, *Start nettbutikken din*, broke in two).
  `header.site-header a.bg-foreground{white-space:nowrap}`,
  `footer.site-footer [data-fx-bgroot]{display:none}`,
  `footer.site-footer :is(.kz-on-dark,.kz-on-light){background:#08090c!important;color:${MIST}!important}`,
  `footer.site-footer .kz-on-dark{border-top:1px solid ${SEAM}}`,
  // The headlines: the quiet half, and a measure each keeps to (centred where the headline is); the paragraph under one, as narrow.
  `.kf-quiet{color:${STONE}}.kf-h1{max-width:760px}.kf-h2{max-width:720px}.kf-center{margin-inline:auto}.kf-under{max-width:560px}.kf-measure{max-width:640px}`,
  // A paragraph's lead sentence in Paper at a medium weight, the rest in Mist.
  `.kf-two strong{color:${PAPER};font-weight:500}`,
  // A part's name, a level and a fact in Mona Sans, as the headlines are.
  `.kf-name li{font-family:"${DISPLAY}",ui-sans-serif,system-ui,sans-serif;letter-spacing:-.01em}.kf-name [data-kz-text=body]{font-family:Inter,ui-sans-serif,system-ui,sans-serif;letter-spacing:0}`,
  `.kf-link a{text-decoration:none}.kf-link a:hover{text-decoration:underline;text-underline-offset:4px}`,
];

/** The product's windows on ink: no glow, a soft shadow, grey dots, the owner's messages in Paper, what waits for a yes in Saffron. */
export const WINDOW_CSS = [
  // The window on its backdrop: no glow, a soft shadow under it.
  `.kz-app-preview{box-shadow:0 1px 0 rgba(255,255,255,.05) inset,0 40px 80px -24px rgba(5,6,9,.7),0 16px 32px -16px rgba(5,6,9,.6)!important}`,
  // The window's three dots in grey, not a traffic light.
  `.kz-app-preview>div:first-child>span[aria-hidden]{background:#3a3c47!important;opacity:1!important}`,
  // In a chat, the owner's messages are Paper, the AI manager's a step above the window.
  `.kz-app-preview .ml-auto.bg-accent{background:${PAPER}!important;color:${INK}!important}.kz-app-preview .mr-auto{background:#20222b}`,
  // What waits for the owner's yes: its boxes in Saffron.
  `.kz-app-preview li>span.size-4.border{border-color:${SAFFRON}!important}`,
];
