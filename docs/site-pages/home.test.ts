// The front page (`/`, the page `home`), made again on 8 December 2026 at the owner's request: "take a look at the copy and layout of the
// front page of Kaizena Flow. I see some issues with the choice/use of colors and the way it represents Kaizena Flow. Redesign the front
// page to better fit the product, ecosystem and vision, and save it as a draft."
//
// What was wrong (docs/site-pages/README.md, *Front page*): the live page presents Flow as a shop builder (*Create - Scale - Succeed*, a
// shopping bag) and never shows the ecosystem (the support desk, email automation, Work, deals and contracts, projects, the social media
// manager) or the octopus that ties it together (D904); its sand gradients, navy, green, purple icons and blue gradient text pull five
// ways; and some lines claim what is not built (*any language*, *any currency*, *any system*).
//
// The new page tells one story, top to bottom: what Flow is (one platform and an AI manager that runs it, shown at work in the hero), the
// parts it is made of, the octopus (each part works alone and makes the others smarter, D904, docs/extensions.md 3.1), how far the AI
// manager goes (the three levels, D309), Europe, and the way in. Every line is built; its source is beside it. Checked by `checkPage()`
// (parts.ts).
//
// Its look, made a third time the same day. The owner first found the light page "a bit dull and corporate" and asked for something dark,
// "engaging and unique, yet trustworthy and professional"; then found the dark one (navy, cyan glows, a glowing orb) to look like "how we
// in the nineties pictured how beyond 2000 would be", and asked for research into how modern pages are made in 2026
// (docs/site-pages/README.md, *Ink*). So: ink. The page is a deep, nearly neutral black with no glow anywhere; its headlines are large and
// tight in Mona Sans, each a sentence and a quieter continuation; and it has one crafted thing, a panel of floating ink (suminagashi, the
// Japanese marbling of ink on water: Kaizen, the octopus's ink, Flow) under the product's own window. Two colours carry meaning and do
// nothing else: indigo, the owner's own lux-purple lifted for the night, is the AI manager's (its marks, its arms, links), and saffron is
// the owner's yes (what waits for it). The page's own CSS (D100) darkens the shared header and footer on this page only, and the theme's
// colours under the app previews.
import { createHash } from "node:crypto";

import { expect, it } from "vitest";

import type { PageContent } from "../../src/lib/page-content";
import { findClaims } from "../../src/lib/claims";
import { cleanTranslations, translationOf, translationProgress } from "../../src/lib/page-translation";
import { checkPage, doc, margin, pad, para } from "./parts";

// Norwegian (the live page has it, `/no`): the page is built twice, in English and in Norwegian, with the same ids, and the Norwegian becomes
// its `nb-NO` translation as the builder's translation view would save it (`translationOf`, src/lib/page-translation.ts). Every line's
// Norwegian is beside its English. The product's own Norwegian words: KI (the site), Kundestøtte, Avtaler og kontrakter, Sosiale medier,
// Work (src/lib/admin-messages/common.nb.ts) and the three levels (assistant.nb.ts). The AI manager is *KI-sjefen*, short for the site's own
// *KI-butikksjefen* (store-manager's Norwegian), since it runs more than the shop.
let lang: "en" | "nb" = "en";
const L = (en: string, nb: string) => (lang === "nb" ? nb : en);
// The ids: the nth id of a build is the same every time (a version-4 form of a hash of its place), so both builds share them and the next
// save of the page changes only what changed.
let count = 0;
const id = () => {
  const h = createHash("sha256").update(`kaizena-flow/home/${count++}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${((parseInt(h[16], 16) & 3) | 8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const rich = (content: unknown[], extra: Record<string, unknown> = {}) => ({ id: id(), type: "richText", doc: doc(...content), ...extra });

// The palette (docs/site-design.md 3.1, *The front page's palette*). Contrast on Ink: Paper 17.3:1, Mist 11.5:1, Stone 5.9:1, Indigo 9.4:1,
// Saffron 12.2:1; on Graphite each stays above 5.4:1; Ink on Paper 17.3:1.
/** The page: a black with a breath of the owner's indigo in it, never navy. Every row is Ink, so the rows meet without a seam. */
const INK = "#0c0d12";
/** Raised: the app previews' windows. */
const GRAPHITE = "#16171e";
/** Hairlines: over the parts and the facts, round the previews. */
const SEAM = "#272933";
/** Headlines, the bold lead of a paragraph, and the main button. */
const PAPER = "#f3f2ee";
/** Words. */
const MIST = "#c5c7d0";
/** The quiet half of a headline, and small print. */
const STONE = "#8b8e9a";
/** The AI manager's: the owner's lux-purple (#242a60) lifted for the night. Its marks and arms, the icons, and links. */
const INDIGO = "#a6aeff";
/** The owner's own: what waits for their yes. Never a link, never a heading. */
const SAFFRON = "#ffc35c";
/** The headlines' family (installed for the platform, D59); words stay in the theme's Inter. */
const DISPLAY = "Mona Sans";

const px = (value: number) => ({ unit: "px", value });
/** The quiet half of a headline: `Headline. <quiet>More of it.</quiet>`, drawn in Stone by the page's CSS (`.kf-quiet`). */
const quiet = (text: string) => `<span class="kf-quiet">${text}</span>`;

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

type Run = { text: string; bold?: boolean; href?: string };
/** A paragraph of words: its lead sentence in Paper (bold in the text, drawn at a medium weight by `.kf-two strong`), the rest in Mist. */
const words = (runs: Run[], o: { size?: number; align?: "left" | "center"; phone?: number; extra?: Record<string, unknown> } = {}) =>
  rich([para(...runs)], {
    className: "kf-two",
    typography: { text: { color: MIST, size: px(o.size ?? 18), lineHeight: { unit: "", value: 1.6 }, ...(o.align ? { align: o.align } : {}) } },
    ...(o.phone ? { at: { sm: { typography: { text: { size: px(o.phone) } } } } } : {}),
    ...o.extra,
  });

/**
 * The main action (5.3): Get Started with Flow, to sign-up. Paper on Ink (the page's CSS), a pill. The white text is the owner's
 * (8 December, in the builder): the builder's canvas keeps the page's CSS inside `@scope`, where `body .kz-btn` does not match, so
 * there the button shows the theme's own look and needed it to be read; on the site the page's rule (`!important`) still wins.
 */
const getStarted = (align: "left" | "center") => ({
  id: id(),
  type: "dualButton",
  first: { label: L("Get Started with Flow", "Kom i gang med Flow"), href: "/sign-up" },
  second: { label: "", href: "", variant: "outline" },
  size: "lg",
  shape: "pill",
  gap: 30,
  align,
  typography: { text: { color: "#ffffff" } },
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

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero: what Flow is, a sentence and its quieter half, beside the lead and the way in, so the product's window shows on the first
// screen. Its one moment: the headline comes into focus as the page opens (the builder's *Blur and rise*, CSS alone on the first row),
// the lead follows, and then the window's briefing arrives line by line (the page's CSS).
const hero = () => ({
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
        heading(1, L(`One platform for your whole business. ${quiet("And an AI manager to run it.")}`, `Én plattform for hele virksomheten. ${quiet("Og en KI-sjef som driver den.")}`), 64, {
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
        words(
          [
            { text: L("Sell online, answer customers, send invoices and win deals in one place.", "Selg på nett, svar kundene, send fakturaer og vinn avtaler på ett sted."), bold: true },
            { text: L(" Your AI manager works across all of it, and asks before anything that matters.", " KI-sjefen din jobber på tvers av alt sammen, og spør før alt som betyr noe.") },
          ],
          { size: 18, phone: 17 },
        ),
        getStarted("left"),
      ],
    },
  ],
});

// The briefing's lines are things Flow does today: the support desk's AI answers (D216), repeating Work invoices (E3, docs/extensions.md 13),
// a won deal starting a project (docs/projects.md P8.3b), and the two that always wait for the owner's yes: a refund and an email to the whole
// list (NEVER_AUTOMATIC, src/lib/autopilot-autonomy.ts, D309). The figures are an illustration, as an app preview's always are (D916).
/**
 * The window's backdrop (the builder's *Radial blur*, still): a faint lift of the AI manager's indigo behind the window's top, falling away
 * to the page's ink at the panel's corners. Simple, and never a glow. (The owner, 9 December: the marbled lines were too much behind it.)
 */
const BACKDROP = { type: "gradient", style: "radial", colors: ["#252950", "#15162a", "#0e0f15"], focus: { x: 50, y: 18 }, flow: "still" };

/** The product's window on its backdrop; it settles into place as it comes into view (the builder's *Settle with scroll*). */
const stage = () => ({
  id: id(),
  type: "row",
  layout: "1",
  contentMax: 1248,
  style: pad(16, 24, 120),
  background: { type: "color", color: INK },
  at: { sm: { contentMax: 480, style: pad(8, 12, 72) } },
  columns: [
    {
      id: id(),
      className: "kf-stage",
      radius: 20,
      border: { style: "solid", color: SEAM, width: { top: 1, left: 1, right: 1, bottom: 1 } },
      background: BACKDROP,
      style: pad(72, 120, 80),
      at: { md: { style: pad(48, 40, 56) }, sm: { style: pad(24, 12, 24) } },
      blocks: [
        {
          id: id(),
          type: "appPreview",
          frame: "window",
          bar: L("Home", "Hjem"),
          barTitle: true,
          sideTitle: "Kaizena Flow",
          side: [L("Home", "Hjem"), L("Orders", "Ordrer"), L("Customers", "Kunder"), L("Support", "Kundestøtte"), L("Deals", "Avtaler"), L("Projects", "Prosjekter"), "Work"].map((text) => ({ id: id(), text })),
          parts: [
            { id: id(), kind: "title", title: L("Good morning, Eva", "God morgen, Eva"), aside: L("Your briefing", "Morgenrapporten"), asideTone: "accent", asidePill: true },
            {
              id: id(),
              kind: "rows",
              icon: "sparkles",
              title: L("Done while you were away", "Gjort mens du var borte"),
              half: true,
              boxed: true,
              items: [
                { id: id(), text: L("6 customer questions answered", "6 kundespørsmål besvart"), tone: "accent" },
                { id: id(), text: L("3 monthly invoices sent", "3 månedlige fakturaer sendt"), tone: "accent" },
                { id: id(), text: L("A project started for the deal you won", "Et prosjekt startet for avtalen du vant"), tone: "accent" },
              ],
            },
            {
              id: id(),
              kind: "checklist",
              title: L("Waiting for your yes", "Venter på ditt ja"),
              mark: "box",
              half: true,
              boxed: true,
              divided: true,
              items: [
                { id: id(), text: L("Refund order 1042", "Refunder ordre 1042"), done: false },
                { id: id(), text: L("Send the winter newsletter to your list", "Send vinternyhetsbrevet til listen din"), done: false },
              ],
            },
            // The week's orders, today still filling: a drawing, as the preview's figures always are (D916), with no number on it.
            {
              id: id(),
              kind: "bars",
              icon: "activity",
              title: L("Orders this week", "Ordrer denne uken"),
              aside: "",
              values: [46, 58, 52, 71, 64, 86, 38],
              soft: 1,
              captionStart: L("Monday", "Mandag"),
              captionEnd: L("Sunday", "Søndag"),
              boxed: true,
            },
          ],
          alt: L(
            "Kaizena Flow's Home with the AI manager's morning briefing: customer questions answered, invoices sent and a project started overnight, a refund and a newsletter waiting for the owner's yes, and the week's orders.",
            "Hjem i Kaizena Flow med KI-sjefens morgenrapport: kundespørsmål besvart, fakturaer sendt og et prosjekt startet i løpet av natten, en refusjon og et nyhetsbrev som venter på eierens ja, og ukens ordrer.",
          ),
          radius: 14,
          typography: { text: { color: PAPER } },
          motion: { scroll: { effect: "scale-down", intensity: "subtle" } },
        },
      ],
    },
  ],
});

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The parts: each works on its own (D904). Links go only to pages that are live on 8 December 2026; the product pages of the standalone
// extensions (`/support-desk`, `/email-automation`, `/work`, `/deals`, `/projects`) are drafts, so their cards link to the live feature pages
// or to nothing until they are published.
type Part = { icon: string; name: string; line: string; href?: string; link?: string };
const PARTS = (): Part[] => [
  // Products, digital, subscriptions, bookings and appointments; checkout, shipping and VAT (the selling pages, D25, D65 to D71, D153 to D161).
  {
    icon: "store",
    name: L("Online store", "Nettbutikk"),
    line: L("Products, subscriptions, bookings and appointments, with checkout, shipping and VAT taken care of.", "Produkter, abonnementer, bookinger og timeavtaler, med kasse, frakt og mva. ordnet for deg."),
    href: "/selling-products",
    link: L("How selling works", "Slik fungerer salg"),
  },
  // The page builder and the theme store (D91, D175).
  {
    icon: "paintbrush",
    name: L("Website", "Nettside"),
    line: L("Pages you build by dragging, on a theme you pick in one click.", "Sider du bygger ved å dra og slippe, på et tema du velger med ett klikk."),
    href: "/page-builder",
    link: L("See the builder", "Se sidebyggeren"),
  },
  // The support desk (D216, D382): email and the chat in one inbox, the AI answering from the store's own facts, a person taking over.
  {
    icon: "headphones",
    name: L("Support desk", "Kundestøtte"),
    line: L("Email and chat in one inbox. AI answers from what your business knows, and hands over to you.", "E-post og chat i én innboks. KI svarer ut fra det virksomheten din vet, og gir saken videre til deg."),
    href: "/customer-care",
    link: L("See customer care", "Se kundeservice"),
  },
  // Email automation (D295 to D299, D352): broadcasts and flows, written from the store's own products and customers.
  {
    icon: "mail",
    name: L("Email automation", "E-postautomatisering"),
    line: L("Newsletters and flows that send themselves, written from your own products and customers.", "Nyhetsbrev og flyter som sender seg selv, skrevet ut fra dine egne produkter og kunder."),
    href: "/campaigns",
    link: L("See campaigns", "Se kampanjer"),
  },
  // The social media manager (docs/social-manager.md C1, C2, S3.1 to S3.6): posts and pictures from the products, published on approval.
  {
    icon: "camera",
    name: L("Social media", "Sosiale medier"),
    line: L("Posts and pictures made from your products, published to Instagram, Facebook and more on your yes.", "Innlegg og bilder laget av produktene dine, publisert på Instagram, Facebook og mer når du sier ja."),
  },
  // Deals and contracts (D464, D695): pipelines, contracts signed online.
  {
    icon: "briefcase",
    name: L("Deals and contracts", "Avtaler og kontrakter"),
    line: L("A pipeline for every sale, and contracts your customers sign online.", "En salgstrakt for hvert salg, og kontrakter kundene dine signerer på nett."),
    href: "/deals-contracts",
    link: L("See deals and contracts", "Se avtaler og kontrakter"),
  },
  // Projects (D903, D904, docs/projects.md P8): checklists, projects and routines for a team.
  { icon: "listChecks", name: L("Projects", "Prosjekter"), line: L("Checklists, projects and routines that keep your team on track.", "Sjekklister, prosjekter og rutiner som holder teamet ditt på sporet.") },
  // Work (D748, docs/extensions.md 3): clients, time and timers, invoices.
  { icon: "clock", name: "Work", line: L("Track time for your clients and send their invoices.", "Før timer for kundene dine og send dem fakturaene.") },
];

/** A part's name: Paper, in Mona Sans (the page's CSS sets the family on `.kf-name`; an icon list has no family of its own per line). */
const named = (icon: string, text: string, description?: string) => ({
  id: id(),
  type: "iconList",
  className: "kf-name",
  items: [{ id: id(), icon, text, ...(description ? { description } : {}), href: "" }],
  iconSize: "md",
  iconColor: INDIGO,
  gap: 12,
  typography: { text: { color: PAPER, size: px(19), weight: 600 }, body: { color: MIST, size: px(16), weight: 400 } },
});

/** A part in the list: its name with a hairline over it (none over the first), its line, and a link where its page is live. */
const partBlocks = (p: Part, first: boolean) => [
  {
    ...named(p.icon, p.name),
    border: { style: "solid", color: SEAM, width: { top: first ? 0 : 1, left: 0, right: 0, bottom: 0 } },
    style: pad(first ? 0 : 28, 0, 0),
  },
  words([{ text: p.line }], { size: 16, extra: { style: margin(-6, 0, 0, 0) } }),
  ...(p.href && p.link
    ? [rich([para({ text: p.link, href: p.href })], { className: "kf-link", typography: { text: { color: INDIGO, size: px(15), weight: 500 } }, style: margin(-8, 0, 0, 0) })]
    : []),
];

/** A section's headline: the sentence and its quieter half, short. */
const headline = (text: string, o: { align?: "left" | "center"; size?: number } = {}) =>
  heading(2, text, o.size ?? 48, { phone: 32, align: o.align, extra: { className: "kf-h2" } });

/** The paragraph under a headline. */
const under = (runs: Run[]) => words(runs, { size: 18, phone: 17, extra: { className: "kf-two kf-under", style: margin(4, 0, 0, 0) } });

// The headline stays in view (the builder's *Stays in view while the row scrolls*) while the eight parts pass beside it.
const parts = () => ({
  id: id(),
  type: "row",
  htmlId: "what-flow-does",
  layout: "2",
  gap: 96,
  contentMax: 1200,
  style: pad(112, 24, 120),
  background: { type: "color", color: INK },
  at: { md: { gap: 48 }, sm: { gap: 36, contentMax: 440, style: pad(72, 20, 72) } },
  columns: [
    {
      id: id(),
      width: 42,
      sticky: true,
      blocks: [
        headline(L(`Everything your business runs on. ${quiet("One part at a time.")}`, `Alt virksomheten din går på. ${quiet("Én del om gangen.")}`)),
        // Standalone sign-up (STANDALONE_SIGNUP_OPEN, D748 E7) and Add to your account, one press to start a trial (docs/extensions.md 7).
        under([
          { text: L("Start with the part you need.", "Start med den delen du trenger."), bold: true },
          {
            text: L(" Each one works on its own, and you add the next with one press when you're ready.", " Hver del fungerer alene, og du legger til den neste med ett trykk når du er klar."),
          },
        ]),
      ],
    },
    { id: id(), width: 58, style: pad(8, 0, 0), blocks: PARTS().flatMap((p, i) => partBlocks(p, i === 0)) },
  ],
});

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. The octopus (D904, docs/platform.md P9): one AI manager, eight arms, each working alone and smarter together. Drawn as a precise line
// drawing, never lit: fine arms in the dark, each part's name at its tip. Its one movement: as the band comes into view the arms draw out
// and a mark of Indigo runs down each to its part; then, while it is in view, now and then down one arm (never with reduced motion). It is
// drawn in an HTML component (D91: a sandboxed frame of its own) with Mona Sans and the site's Inter. Their files are named by a relative
// address, which a frame made from `srcdoc` reads against the page's own (`/api/fonts/files/…` on kaizenaflow.com, served with
// `Access-Control-Allow-Origin: *`), so the diagram loads nothing from another site.
const ARMS = ["Online store", "Website", "Support desk", "Email automation", "Social media", "Deals and contracts", "Projects", "Work"];
// The same in Norwegian: the diagram's script shows these on `/no` (a frame made from `srcdoc` has the page's address as its base).
const ARMS_NB = ["Nettbutikk", "Nettside", "Kundestøtte", "E-postautomatisering", "Sosiale medier", "Avtaler og kontrakter", "Prosjekter", "Work"];
const FONT = "/api/fonts/files";
/** Mona Sans's Latin file (every upright weight, `commerce.fonts`) and Inter's, as the site serves them. */
const MONA_FILE = "44e710b0717b17343dd52dd731b9d9ef";
const INTER_FILE = "c940764593d0fe5d596be327ca755885";

type Pt = { x: number; y: number };
const round = (n: number) => Math.round(n * 10) / 10;
/** One arm: from the head's edge, facing its part, to the part's dot, in a long easy curve. */
const arm = (c: Pt, r: number, e: Pt, side: 1 | -1, delay: number, i: number) => {
  const angle = Math.atan2(e.y - c.y, e.x - c.x);
  const s = { x: c.x + r * Math.cos(angle), y: c.y + r * Math.sin(angle) };
  const reach = Math.abs(e.x - s.x);
  const c1 = { x: s.x + side * reach * 0.45, y: s.y };
  const c2 = { x: e.x - side * reach * 0.55, y: e.y };
  const d = `M${round(s.x)} ${round(s.y)} C${round(c1.x)} ${round(c1.y)}, ${round(c2.x)} ${round(c2.y)}, ${round(e.x)} ${round(e.y)}`;
  const style = `style="--d:${delay.toFixed(2)}s"`;
  return `<path class="arm" pathLength="1" d="${d}" ${style}/><path class="pulse" data-arm="${i}" pathLength="1" d="${d}" ${style}/>`;
};
/** A part at an arm's tip: its dot, and its name beside it, outward. */
const tip = (e: Pt, name: string, no: string, side: 1 | -1, size: number, delay: number) =>
  `<g class="part" style="--d:${delay.toFixed(2)}s"><circle class="dot" cx="${round(e.x)}" cy="${round(e.y)}" r="4"/>` +
  `<text x="${round(e.x + side * 16)}" y="${round(e.y + size * 0.35)}" font-size="${size}" text-anchor="${side === 1 ? "start" : "end"}" data-no="${no}">${name}</text></g>`;
const head = (c: Pt, r: number, big: number, small: number) =>
  `<g class="head"><circle cx="${c.x}" cy="${c.y}" r="${r}" class="core"/>` +
  `<text x="${c.x}" y="${round(c.y + big * 0.1)}" font-size="${big}" class="title" data-no="KI-sjef">AI manager</text>` +
  `<text x="${c.x}" y="${round(c.y + big * 0.1 + small * 1.7)}" font-size="${small}" class="sub" data-no="når hver arm">reaches every arm</text></g>`;

export function octopusHtml(): string {
  // Wide: the head in the middle, four arms to each side, the names outward from their dots.
  const wc = { x: 500, y: 200 };
  const wide = ARMS.map((name, i) => {
    const left = i < 4;
    const side: 1 | -1 = left ? -1 : 1;
    const e = { x: left ? 316 : 684, y: 50 + (i % 4) * 100 };
    const delay = 0.05 + (i % 4) * 0.09;
    return { a: arm(wc, 66, e, side, delay, i), t: tip(e, name, ARMS_NB[i], side, 19, delay) };
  });
  // A phone: the head at the left, the eight parts in one column to its right.
  const nc = { x: 52, y: 248 };
  const narrow = ARMS.map((name, i) => {
    const e = { x: 150, y: 28 + i * 63 };
    const delay = 0.05 + i * 0.05;
    return { a: arm(nc, 44, e, 1, delay, i), t: tip(e, name, ARMS_NB[i], 1, 16, delay) };
  });

  const css = [
    `@font-face{font-family:"Mona Sans";font-weight:400 700;font-display:swap;src:url(${FONT}/${MONA_FILE}.woff2) format("woff2")}`,
    `@font-face{font-family:Inter;font-weight:400 700;font-display:swap;src:url(${FONT}/${INTER_FILE}.woff2) format("woff2")}`,
    // The frame's colour scheme is its element's (`color-scheme: normal`, src/lib/html-frame.ts), or the browser paints the frame opaque.
    ":root{color-scheme:normal}html,body{background:transparent;margin:0}",
    "svg{display:block;width:100%;height:auto;overflow:visible}",
    // The arms are fine lines a little lighter than the hairlines; what runs down them is the AI manager's Indigo.
    `.arm{fill:none;stroke:#4a4d5c;stroke-width:1.25;stroke-linecap:round;stroke-dasharray:1;stroke-dashoffset:0}`,
    `.pulse{fill:none;stroke:${INDIGO};stroke-width:2.25;stroke-linecap:round;stroke-dasharray:.16 2;stroke-dashoffset:.16;opacity:0}`,
    `.dot{fill:${INDIGO}}`,
    `.part text{fill:${PAPER};font-family:"Mona Sans",Inter,system-ui,sans-serif;font-weight:500;letter-spacing:-.01em}`,
    `.core{fill:${GRAPHITE};stroke:#4a4d5c;stroke-width:1.25}`,
    `.head text{text-anchor:middle}`,
    `.title{fill:${PAPER};font-weight:600;font-family:"Mona Sans",Inter,system-ui,sans-serif;letter-spacing:-.01em}.sub{fill:${STONE};font-weight:500;font-family:Inter,system-ui,sans-serif}`,
    ".narrow{display:none}@media (max-width:620px){.wide{display:none}.narrow{display:block;max-width:400px;margin:0 auto}}",
    "@media (prefers-reduced-motion:no-preference){",
    ".ready .arm{stroke-dashoffset:1}.ready .part{opacity:0}",
    ".go .arm{transition:stroke-dashoffset 1s cubic-bezier(.3,.7,.2,1) var(--d);stroke-dashoffset:0}",
    ".go .part{transition:opacity .5s ease calc(var(--d) + 1.1s);opacity:1}",
    ".go .pulse{animation:run 1.2s cubic-bezier(.45,0,.2,1) calc(var(--d) + .45s) both}.go .pulse.again{animation:run2 1.4s cubic-bezier(.45,0,.2,1) both}",
    "@keyframes run{0%{opacity:1;stroke-dashoffset:.16}88%{opacity:1}100%{opacity:0;stroke-dashoffset:-1}}",
    "@keyframes run2{0%{opacity:1;stroke-dashoffset:.16}88%{opacity:1}100%{opacity:0;stroke-dashoffset:-1}}}",
  ].join("");

  const label = `aria-label="The AI manager, with an arm reaching each part of Kaizena Flow: ${ARMS.join(", ")}." data-no-label="KI-sjefen, med en arm til hver del av Kaizena Flow: ${ARMS_NB.join(", ")}."`;
  const wideSvg =
    `<svg class="wide" viewBox="0 0 1000 400" role="img" ${label}>` + wide.map((w) => w.a).join("") + wide.map((w) => w.t).join("") + head(wc, 66, 19, 12) + "</svg>";
  const narrowSvg =
    `<svg class="narrow" viewBox="0 0 360 500" role="img" ${label}>` + narrow.map((w) => w.a).join("") + narrow.map((w) => w.t).join("") + head(nc, 44, 13, 9) + "</svg>";
  // Norwegian on the Norwegian front page (`/no`). Then the movement: hidden only once it is sure to run, with motion allowed and a way to see
  // the diagram come into view; shown after nine seconds anyway. After it, while the diagram is in view, a mark runs down one arm every few
  // seconds: the AI manager at work.
  const script =
    "<script>(()=>{const r=document.documentElement;" +
    "if(/\\/no\\/?$/.test(new URL(document.baseURI).pathname)){r.lang='nb';" +
    "for(const e of document.querySelectorAll('[data-no]'))e.textContent=e.getAttribute('data-no');" +
    "for(const e of document.querySelectorAll('[data-no-label]'))e.setAttribute('aria-label',e.getAttribute('data-no-label'))}" +
    "if(!matchMedia('(prefers-reduced-motion:no-preference)').matches||!('IntersectionObserver' in window))return;" +
    "r.classList.add('ready');let done=false,seen=false,last=-1;" +
    "const beat=()=>{if(!seen)return;let i;do{i=Math.floor(Math.random()*8)}while(i===last);last=i;" +
    "for(const p of document.querySelectorAll('.pulse[data-arm=\"'+i+'\"]')){p.classList.remove('again');void p.getBoundingClientRect();p.classList.add('again')}};" +
    "const go=()=>{if(done)return;done=true;requestAnimationFrame(()=>r.classList.add('go'));setTimeout(()=>setInterval(beat,3200),2600)};" +
    "const o=new IntersectionObserver((e)=>{seen=e.some((x)=>x.isIntersecting);if(seen)go()},{threshold:.35});o.observe(document.body);setTimeout(go,9000)})()</script>";
  return `<style>${css}</style>${wideSvg}${narrowSvg}${script}`;
}

// The pairs that light up when both arms are there (docs/extensions.md 3.1), each built: a won deal starts a project (docs/projects.md
// P8.3b), a conversation becomes a task (P8.3a), a project's time goes to Work (P8.3d).
const PAIRS = () => [
  {
    title: L("Deals and Projects", "Avtaler og Prosjekter"),
    line: L("A won deal starts its project from your template, and each links to the other.", "En vunnet avtale starter prosjektet sitt fra malen din, og de lenker til hverandre."),
  },
  {
    title: L("Support desk and Projects", "Kundestøtte og Prosjekter"),
    line: L("A customer's question becomes a task, linked back to the conversation.", "Et spørsmål fra en kunde blir en oppgave, med lenke tilbake til samtalen."),
  },
  {
    title: L("Projects and Work", "Prosjekter og Work"),
    line: L("Hours logged on a project go straight to the client's assignment in Work.", "Timer ført på et prosjekt går rett til kundens oppdrag i Work."),
  },
];

const octopus = () => ({
  id: id(),
  type: "row",
  htmlId: "one-mind-many-arms",
  layout: "1",
  moreLines: ["1", "3"],
  gap: 40,
  contentMax: 1200,
  style: pad(120, 24, 120),
  background: { type: "color", color: INK },
  at: { sm: { gap: 28, contentMax: 440, style: pad(72, 20, 72) } },
  columns: [
    {
      id: id(),
      blocks: [
        headline(L(`Each part makes the others smarter. ${quiet("Like an octopus.")}`, `Hver del gjør de andre smartere. ${quiet("Som en blekksprut.")}`)),
        under([
          { text: L("Every arm works on its own, and they think together.", "Hver arm fungerer alene, og de tenker sammen."), bold: true },
          { text: L(" Your AI manager reaches every arm you have, and only those.", " KI-sjefen din når alle armene du har, og bare dem.") },
        ]),
      ],
    },
    {
      id: id(),
      style: pad(24, 0, 24),
      blocks: [
        {
          id: id(),
          type: "html",
          title: L("Kaizena Flow's AI manager in the middle, reaching each of its eight parts", "KI-sjefen i Kaizena Flow i midten, med en arm til hver av de åtte delene"),
          html: octopusHtml(),
        },
      ],
    },
    // Two arms together: a hairline over each, as over the parts.
    ...PAIRS().map((p) => ({
      id: id(),
      border: { style: "solid", color: SEAM, width: { top: 1, left: 0, right: 0, bottom: 0 } },
      style: pad(24, 0, 8),
      blocks: [heading(3, p.title, 19), words([{ text: p.line }], { size: 16, extra: { style: margin(-8, 0, 0, 0) } })],
    })),
  ],
});

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. How far the AI manager goes: the three levels (LEVEL_WORDS, src/lib/autopilot-autonomy.ts, D309), area by area (AUTONOMY_AREAS), and
// what always waits (NEVER_AUTOMATIC), in the words of the Store Manager page (store-manager.test.ts). Each level is a tab holding a chat
// that shows it at work (the tabs hold components, D208), and the tabs move on by themselves until a visitor picks one. The chats are
// illustrations, each of something the AI manager does at that level: a sale prepared and started on the owner's yes (D114 to D116),
// product texts written from each product's facts and saved as drafts (write_product_texts, D308), and a sale started within the deepest
// discount the owner allows (create_campaign within the limits, D309).
type Message = { text: string; mine: boolean };
const LEVELS = (): { title: string; line: string; messages: Message[]; alt: string }[] => [
  {
    title: L("Ask me first", "Spør meg først"),
    line: L("Every change waits for your yes. A card shows exactly what it will do.", "Hver endring venter på ditt ja. Et kort viser nøyaktig hva den vil gjøre."),
    messages: [
      { text: L("Put the winter coats on sale from Friday.", "Sett vinterjakkene på salg fra fredag."), mine: true },
      { text: L("I've prepared a sale on the 14 winter coats, Friday to Sunday. Shall I start it?", "Jeg har gjort klar et salg på de 14 vinterjakkene, fredag til søndag. Skal jeg starte det?"), mine: false },
      { text: L("Yes, go ahead.", "Ja, sett i gang."), mine: true },
    ],
    alt: L(
      "The owner asks for a sale on winter coats; the AI manager prepares it and asks before starting it.",
      "Eieren ber om et salg på vinterjakker, og KI-sjefen gjør det klart og spør før den starter det.",
    ),
  },
  {
    title: L("Do it and tell me", "Gjør det og si fra"),
    line: L("It makes the change and tells you what it did, so you can look whenever it suits you.", "Den gjør endringen og forteller deg hva den gjorde, så du kan se når det passer deg."),
    messages: [
      { text: L("Write texts for the new scarves.", "Skriv tekster til de nye skjerfene."), mine: true },
      {
        text: L(
          "Done. I wrote texts for the 6 new scarves from each one's own facts, and saved them as drafts for you to look at.",
          "Gjort. Jeg skrev tekster til de 6 nye skjerfene ut fra hvert skjerfs egne fakta, og lagret dem som utkast du kan se på.",
        ),
        mine: false,
      },
    ],
    alt: L(
      "The owner asks for product texts; the AI manager writes them and says they are saved as drafts.",
      "Eieren ber om produkttekster, og KI-sjefen skriver dem og sier fra at de er lagret som utkast.",
    ),
  },
  {
    title: L("Just do it", "Bare gjør det"),
    line: L(
      "It gets on with it, within the limits you set: the deepest discount, the largest price change and how many emails a week.",
      "Den setter i gang, innenfor grensene du setter: den største rabatten, den største prisendringen og hvor mange e-poster i uken.",
    ),
    messages: [
      { text: L("Keep things moving while I'm away this week.", "Hold det gående mens jeg er borte denne uken."), mine: true },
      {
        text: L(
          "The scarves are selling slowly, so I've started a 15% weekend sale on them, within your 20% limit. I'll tell you how it went.",
          "Skjerfene selger sakte, så jeg har startet et helgesalg med 15 % på dem, innenfor grensen din på 20 %. Jeg sier fra hvordan det gikk.",
        ),
        mine: false,
      },
    ],
    alt: L(
      "While the owner is away, the AI manager starts a weekend sale within the owner's discount limit and says it will report back.",
      "Mens eieren er borte, starter KI-sjefen et helgesalg innenfor eierens rabattgrense og sier at den skal si fra.",
    ),
  },
];

/** A level's chat, in a card the tab holds. */
const chat = (level: ReturnType<typeof LEVELS>[number]) => ({
  id: id(),
  type: "appPreview",
  frame: "card",
  bar: "",
  sideTitle: "",
  side: [],
  parts: [{ id: id(), kind: "chat", title: L("AI manager", "KI-sjef"), messages: level.messages.map((m) => ({ id: id(), ...m })) }],
  alt: level.alt,
  radius: 14,
  typography: { text: { color: PAPER } },
});

const inCharge = () => ({
  id: id(),
  type: "row",
  layout: "2",
  gap: 80,
  contentMax: 1200,
  style: pad(120, 24, 120),
  background: { type: "color", color: INK },
  at: { md: { gap: 48 }, sm: { gap: 32, contentMax: 440, style: pad(72, 20, 72) } },
  columns: [
    {
      id: id(),
      width: 42,
      blocks: [
        headline(L(`You decide how much it does. ${quiet("Area by area.")}`, `Du bestemmer hvor mye den gjør. ${quiet("Område for område.")}`)),
        under([
          {
            text: L(
              "Products, your website, marketing, messages to customers and money each have their own setting.",
              "Produkter, nettsiden, markedsføring, meldinger til kunder og penger har hver sin innstilling.",
            ),
          },
        ]),
        {
          id: id(),
          type: "richText",
          className: "kf-two",
          doc: doc(
            para(
              { text: L("Some things always wait for your yes:", "Noe venter alltid på ditt ja:"), bold: true },
              {
                text: L(
                  " refunds and order changes, emails to your whole list, who works in your store, your domains and your plan.",
                  " refusjoner og endringer i ordrer, e-post til hele listen din, hvem som jobber i butikken din, domenene dine og abonnementet ditt.",
                ),
              },
            ),
          ),
          // What waits for the owner is marked in the owner's colour (a text block takes no background of its own).
          border: { style: "solid", color: SAFFRON, width: { top: 0, left: 2, right: 0, bottom: 0 } },
          style: { ...pad(4, 20, 4), ...margin(28, 0, 0, 0) },
          typography: { text: { color: MIST, size: px(16), lineHeight: { unit: "", value: 1.6 } } },
        },
        rich([para({ text: L("Meet the AI manager", "Møt KI-sjefen"), href: "/store-manager" })], {
          className: "kf-link",
          typography: { text: { color: INDIGO, size: px(17), weight: 500 } },
          style: margin(24, 0, 0, 0),
        }),
      ],
    },
    {
      id: id(),
      width: 58,
      blocks: [
        {
          id: id(),
          type: "tabs",
          className: "kf-levels",
          look: "underline",
          tabsAlign: "stretch",
          cycle: 7,
          items: LEVELS().map((level) => ({ id: id(), title: level.title, body: doc(para({ text: level.line })), blocks: [chat(level)] })),
          typography: { text: { color: MIST, size: px(17), lineHeight: { unit: "", value: 1.6 } } },
        },
      ],
    },
  ],
});

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Europe: data in Dublin (Supabase eu-west-1 and Vercel dub1, CLAUDE.md), the EU's 27 and Norway in `commerce.countries`, 27 languages of
// the owner's own words (languages-and-currencies.test.ts: products, pages, menus and articles), VAT with OSS and IOSS figures (D153 to D161),
// cookie consent (docs/rules/storefront.md, Consent) and the 30-day lowest price before a reduction (`prior_30d_minor`, the Omnibus rule).
// Drawn unlike the parts: a raised band of Graphite with the four facts side by side.
const FACTS = () => [
  {
    icon: "globe",
    name: L("28 countries", "28 land"),
    line: L("Every EU country and Norway, each with its own currency, prices and VAT.", "Alle EU-land og Norge, hvert med egen valuta, egne priser og egen mva."),
  },
  {
    icon: "percent",
    name: L("VAT done for you", "Mva. ordnet for deg"),
    line: L("The right VAT on every order, and the VAT, OSS and IOSS figures for your accountant.", "Riktig mva. på hver ordre, og tallene for mva., OSS og IOSS til regnskapsføreren din."),
  },
  {
    icon: "messageCircle",
    name: L("27 languages", "27 språk"),
    line: L(
      "Your products, pages and menus in your customers' language, translated with AI and checked by you.",
      "Produktene, sidene og menyene dine på kundenes språk, oversatt med KI og sjekket av deg.",
    ),
  },
  {
    icon: "shieldCheck",
    name: L("The rules built in", "Reglene innebygd"),
    line: L("Cookie consent, and the 30-day reference price the EU asks for beside every sale.", "Samtykke til informasjonskapsler, og 30-dagers referanseprisen EU krever ved hvert salg."),
  },
];

const europe = () => ({
  id: id(),
  type: "row",
  layout: "1",
  moreLines: ["4"],
  gap: 48,
  contentMax: 1200,
  style: pad(104, 24, 112),
  background: { type: "color", color: GRAPHITE },
  border: { style: "solid", color: SEAM, width: { top: 1, left: 0, right: 0, bottom: 1 } },
  at: { md: { gap: 32 }, sm: { gap: 28, contentMax: 440, style: pad(72, 20, 72) } },
  columns: [
    {
      id: id(),
      blocks: [
        headline(L(`Made in Europe, ${quiet("for selling across it.")}`, `Laget i Europa, ${quiet("for salg i hele Europa.")}`)),
        under([
          { text: L("Your data stays in the EU, on servers in Dublin.", "Dataene dine blir i EU, på servere i Dublin."), bold: true },
          { text: L(" Flow knows the rules, country by country, so you don't have to.", " Flow kjenner reglene, land for land, så du slipper.") },
        ]),
      ],
    },
    // Side by side, a hairline at each one's left; stacked on a phone, a hairline over each.
    ...FACTS().map((f) => ({
      id: id(),
      border: { style: "solid", color: SEAM, width: { top: 0, left: 1, right: 0, bottom: 0 } },
      style: { padding: { top: 4, right: 0, bottom: 4, left: 24 } },
      at: { sm: { border: { style: "solid", color: SEAM, width: { top: 1, left: 0, right: 0, bottom: 0 } }, style: pad(24, 0, 0) } },
      blocks: [
        { ...named(f.icon, f.name), iconSize: "lg", gap: 16, typography: { text: { color: PAPER, size: px(22), weight: 600 } } },
        words([{ text: f.line }], { size: 16, extra: { style: margin(-6, 0, 0, 0) } }),
      ],
    })),
  ],
});

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. The way in (6.7): the Dream Factory (D409, docs/dream-factory.md: ticked at sign-up, it builds the first version of the store), a theme
// (D175), the free move (*Move your store*), then the main action and the comparisons.
const end = () => ({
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
        heading(2, L("Try Flow with your own business.", "Prøv Flow med din egen virksomhet."), 64, { align: "center", phone: 38, extra: { className: "kf-h2 kf-center" } }),
        words(
          [
            { text: L("Describe it, and Flow builds the first version for you.", "Beskriv den, så bygger Flow den første versjonen for deg."), bold: true },
            {
              text: L(
                " Or pick a theme and make it your own. Moving from another platform? We move your store for free.",
                " Eller velg et tema og gjør det til ditt eget. Kommer du fra en annen plattform? Vi flytter nettbutikken din gratis.",
              ),
            },
          ],
          { size: 19, phone: 17, align: "center", extra: { className: "kf-two kf-center kf-measure", style: margin(8, 0, 0, 0) } },
        ),
        getStarted("center"),
        textLink(L("Compare us to Shopify and others", "Sammenlign oss med Shopify og andre"), "/compare", "center"),
      ],
    },
  ],
});

// The page's own CSS (D100, `content.css`): drawn on this page only, after the site's. The theme's colours are turned to ink (the app
// previews, the header, the bottom bar and the menu are drawn in them); the buttons, which the site CSS paints with `!important`, are
// Paper; the shared footer's sand and brown are hidden under a deeper ink; the quiet halves of the headlines are Stone; the hero's window
// sits on the floating ink, and its briefing arrives line by line, once (never with reduced motion).
export const PAGE_CSS = [
  // As specific as the theme's own rules (`html:root[data-store-theme]`, and its `.kz-on-dark` and `.kz-on-light` rows), and after them.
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
  // The levels' tabs: their names in Mona Sans, Stone until chosen; the chosen one's text under its name in Mist, its chat a step below.
  `.kf-levels [role=tab]{font-family:"${DISPLAY}",ui-sans-serif,system-ui,sans-serif;font-size:17px;color:${STONE};padding-block:14px;letter-spacing:-.01em}`,
  `.kf-levels [role=tab][aria-selected=true]{color:${PAPER};font-weight:600}.kf-levels [role=tablist]{border-color:${SEAM}}.kf-levels [role=tabpanel]{padding-top:24px}`,
  // On a phone the three names share the width, a long one on two lines (the Norwegian are longer), rather than running off the edge.
  `@media (max-width:639px){.kf-levels [role=tab]{font-size:14px;padding-inline:6px;white-space:normal;line-height:1.25}}`,
  // The window on its backdrop: no glow, a soft shadow under it.
  `.kz-app-preview{box-shadow:0 1px 0 rgba(255,255,255,.05) inset,0 40px 80px -24px rgba(5,6,9,.7),0 16px 32px -16px rgba(5,6,9,.6)!important}`,
  // The window's three dots in grey, not a traffic light.
  `.kz-app-preview>div:first-child>span[aria-hidden]{background:#3a3c47!important;opacity:1!important}`,
  // In a chat, the owner's messages are Paper, the AI manager's a step above the window.
  `.kz-app-preview .ml-auto.bg-accent{background:${PAPER}!important;color:${INK}!important}.kz-app-preview .mr-auto{background:#20222b}`,
  // What waits for the owner's yes: its boxes in Saffron.
  `.kz-app-preview li>span.size-4.border{border-color:${SAFFRON}!important}`,
  // The briefing arrives: what was done, one line after another, then what waits.
  `@keyframes kf-in{from{opacity:0;transform:translateY(6px)}}`,
  `@media (prefers-reduced-motion:no-preference){.kf-stage .kz-app-preview li{animation:kf-in .6s cubic-bezier(.2,.7,.2,1) both}`,
  `.kf-stage .kz-app-preview .content-start>:nth-child(2) li:nth-child(1){animation-delay:.9s}.kf-stage .kz-app-preview .content-start>:nth-child(2) li:nth-child(2){animation-delay:1.2s}`,
  `.kf-stage .kz-app-preview .content-start>:nth-child(2) li:nth-child(3){animation-delay:1.5s}.kf-stage .kz-app-preview .content-start>:nth-child(3) li:nth-child(1){animation-delay:2s}`,
  `.kf-stage .kz-app-preview .content-start>:nth-child(3) li:nth-child(2){animation-delay:2.3s}`,
  // Then the week's orders rise, day by day.
  `.kf-stage .kz-app-preview .rounded-t-sm{transform-origin:50% 100%;animation:kf-grow .7s cubic-bezier(.2,.7,.2,1) 2.5s both}`,
  [2, 3, 4, 5, 6, 7].map((n) => `.kf-stage .kz-app-preview .rounded-t-sm:nth-child(${n}){animation-delay:${(2.5 + (n - 1) * 0.06).toFixed(2)}s}`).join("") + "}",
  `@keyframes kf-grow{from{transform:scaleY(0)}}`,
].join("");

function build() {
  return {
    title: L("Home", "Hjem"),
    slug: "home",
    seo: {
      title: L("Kaizena Flow: your whole business, run with AI", "Kaizena Flow: hele virksomheten din, drevet med KI"),
      description: L(
        "Sell online, answer customers, send invoices and win deals in one place, with an AI manager that does the work and asks before what matters.",
        "Selg på nett, svar kundene, send fakturaer og vinn avtaler på ett sted, med en KI-sjef som gjør jobben og spør før det som betyr noe.",
      ),
    },
    rows: [hero(), stage(), parts(), octopus(), inCharge(), europe(), end()],
    css: PAGE_CSS,
    tags: [],
    categories: [],
    thumbnail: {
      alt: "",
      url: "https://ybsozesfuxuitoacntfo.supabase.co/storage/v1/object/public/product-media/316da88c-73eb-40c6-990e-792997cf21fe/49299d00-3375-4b22-9d18-1180cc8bd452.webp",
      width: 1200,
      height: 669,
    },
    aiAssistants: true,
    searchEngines: true,
  };
}

/** The page in English with its Norwegian translation, both builds sharing every id. */
export function homePage() {
  lang = "en";
  count = 0;
  const en = build();
  const made = count;
  lang = "nb";
  count = 0;
  const nb = build();
  const same = count === made;
  lang = "en";
  if (!same) throw new Error("The Norwegian build made a different number of ids from the English one.");
  return { ...en, translations: { "nb-NO": translationOf(en as unknown as PageContent, nb as unknown as PageContent) } };
}

it("builds the front page as the editor would save it", () => {
  const checked = checkPage("home", homePage());
  expect(checked.errors).toEqual([]);
  expect(checked.slugProblem).toBeNull();
  expect(checked.blocking).toBe(0);
  expect(checked.claims).toEqual([]);
  expect(checked.seo[0]).toBeLessThan(60);
  expect(checked.seo[1]).toBeLessThan(160);
  // The page's CSS is kept as written, and the next build makes the same page, ids and all.
  expect((checked.page as PageContent).css).toBe(PAGE_CSS);
  expect(JSON.stringify(homePage())).toBe(JSON.stringify(homePage()));
});

it("draws the window's backdrop with the builder's own gradient, and keeps the page's CSS small", () => {
  expect(PAGE_CSS).not.toContain("<");
  expect(PAGE_CSS).not.toContain("data:image");
  expect(PAGE_CSS.length).toBeLessThan(8_000);
  const page = homePage();
  expect(JSON.stringify(page)).toContain('"style":"radial"');
  // The headline that stays in view, and the levels that move on by themselves, each holding its chat.
  expect(JSON.stringify(page)).toContain('"sticky":true');
  const tabs = JSON.stringify(page).match(/"type":"tabs"[^]*?"cycle":7/);
  expect(tabs).not.toBeNull();
});

it("has every text in Norwegian, save the names that stay the same", () => {
  const page = checkPage("home", homePage()).page as PageContent;
  const progress = translationProgress(page, "nb-NO");
  // Kaizena Flow (the preview's side title) and Work (a part's name, twice) read the same in Norwegian; nothing else is left in English.
  expect(progress.of - progress.done).toBe(3);
  const nb = page.translations?.["nb-NO"] ?? {};
  expect(String(nb["seo.title"]).length).toBeLessThan(60);
  expect(String(nb["seo.description"]).length).toBeLessThan(160);
  // The save keeps every Norwegian text as it is (`cleanTranslations`, savePage(): lengths and rich text), and the claims filter finds none.
  const cleaned = cleanTranslations(page, [{ locale: "nb-NO", name: "Norwegian" }]);
  expect(cleaned.ok && cleaned.content.translations?.["nb-NO"]).toEqual(nb);
  expect(findClaims(JSON.stringify(nb))).toEqual([]);
});
