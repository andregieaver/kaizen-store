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
// Its colours, made again the same day at the owner's word ("a bit dull and corporate. Maybe something a bit more engaging and unique, yet
// trustworthy and professional? Maybe dark-themed as well for a bit of flare?"): deep water at night. The page is the owner's lux-purple
// taken down to a deep indigo, lit in two colours that mean something: the aqua of the library's blue-green and blue is the AI manager's
// light (the octopus, its arms, what it has done), and a warm amber is the owner's own (the button, the yes it waits for). The page's own
// CSS (D100) darkens the shared header and footer on this page only, and the theme's colours under the app previews.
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

// The palette (docs/site-design.md 3.1, *The front page's palette*). Contrast on Abyss: Moon 17:1, Haze 11.4:1, Dusk 7.5:1, Lagoon 7.7:1,
// Amber 11.4:1; on Reef each stays above 6.5:1; Abyss on Amber 11.4:1.
/** The page: lux-purple (#242a60) taken down to deep indigo, the same hue. Every row ends on it, so the rows meet without a seam. */
const ABYSS = "#0b1030";
/** Raised: the cards of Europe and the app previews' windows. */
const REEF = "#151c4a";
/** Hairlines between the parts, and the borders of the previews. */
const LINE = "#29326b";
/** blue-green: the AI manager's light. Its arms, icons, links and what it has done. */
const LAGOON = "#00b9be";
/** blue: the octopus's head, and the titles of what lights up together. */
const FOAM = "#adfeff";
/** The owner's own: the main button, the yes the AI manager waits for. Never a second accent in a heading. */
const AMBER = "#ffbf5a";
/** Headings. */
const MOON = "#f3f5ff";
/** Words. */
const HAZE = "#c3c9ea";
/** Small print beside an icon. */
const DUSK = "#9aa2d2";

const px = (value: number) => ({ unit: "px", value });
/** A section's words keep their colours in a visitor's dark mode too: every row here has a background of its own (site-design 8). */
const ink = (size: number, extra: Record<string, unknown> = {}) => ({ color: MOON, size: px(size), weight: 600, ...extra });

/** A heading in one part, sentence case, in Moon unless told. */
const heading = (level: 1 | 2 | 3, text: string, size: number, o: { color?: string; align?: "left" | "center"; phone?: number; extra?: Record<string, unknown> } = {}) => ({
  id: id(),
  type: "heading",
  level,
  text,
  typography: {
    text: {
      ...ink(size, { lineHeight: { unit: "", value: level === 3 ? 1.3 : 1.12 }, letterSpacing: { unit: "em", value: level === 3 ? 0 : -0.02 } }),
      ...(o.color ? { color: o.color } : {}),
      ...(o.align ? { align: o.align } : {}),
    },
  },
  ...(o.phone ? { at: { sm: { typography: { text: { size: px(o.phone) } } } } } : {}),
  ...o.extra,
});

type Run = { text: string; bold?: boolean; href?: string };
/** A paragraph of words, a bold lead sentence then plain words (site-design 2), in a colour and size of its own. */
const words = (runs: Run[], o: { color?: string; size?: number; align?: "left" | "center"; phone?: number; extra?: Record<string, unknown> } = {}) =>
  rich([para(...runs)], {
    typography: { text: { color: o.color ?? HAZE, size: px(o.size ?? 18), lineHeight: { unit: "", value: 1.6 }, ...(o.align ? { align: o.align } : {}) } },
    ...(o.phone ? { at: { sm: { typography: { text: { size: px(o.phone) } } } } } : {}),
    ...o.extra,
  });

/** The main action (5.3): Get Started with Flow, to sign-up. */
const getStarted = (align: "left" | "center") => ({
  id: id(),
  type: "dualButton",
  first: { label: L("Get Started with Flow", "Kom i gang med Flow"), href: "/sign-up" },
  second: { label: "", href: "", variant: "outline" },
  size: "lg",
  shape: "pill",
  gap: 30,
  align,
  motion: { enter: { effect: "blur-up" } },
  style: margin(28, 0, 0, 24),
  at: { sm: { stack: true, align: "center", style: margin(20, 0, 0, 20) } },
});

/** The second action: a text link under the button, never a second button (5.3), in Lagoon. */
const textLink = (text: string, href: string, align: "left" | "center") =>
  rich([para({ text, href })], {
    typography: { text: { color: LAGOON, size: px(17), weight: 600, align } },
    style: margin(-14, 0, 0, 0),
    at: { sm: { typography: { text: { align: "center" } } } },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero: what Flow is, and the AI manager at work across the parts.
// The briefing's lines are things Flow does today: the support desk's AI answers (D216), repeating Work invoices (E3, docs/extensions.md 13),
// a won deal starting a project (docs/projects.md P8.3b), and the two that always wait for the owner's yes: a refund and an email to the whole
// list (NEVER_AUTOMATIC, src/lib/autopilot-autonomy.ts, D309). The figures are an illustration, as an app preview's always are (D916).
const hero = () => ({
  id: id(),
  type: "row",
  layout: "2",
  align: "middle",
  gap: 64,
  contentMax: 1200,
  style: pad(150, 24, 110),
  // The AI manager's light behind its window, back to Abyss a third of the way out, so the row's foot meets the next without a seam.
  background: { type: "gradient", style: "radial", flow: "still", colors: ["#043a62", ABYSS, ABYSS, ABYSS], focus: { x: 76, y: 42 } },
  at: { sm: { gap: 40, contentMax: 420, style: pad(110, 20, 72) } },
  columns: [
    {
      id: id(),
      width: 58,
      blocks: [
        heading(1, L("One platform for your whole business, and an AI manager to run it", "Én plattform for hele virksomheten, og en KI-sjef som driver den"), 56, { phone: 36 }),
        words(
          [
            { text: L("Sell online, answer customers, send invoices and win deals in one place.", "Selg på nett, svar kundene, send fakturaer og vinn avtaler på ett sted."), bold: true },
            { text: L(" Your AI manager works across all of it, and asks before anything that matters.", " KI-sjefen din jobber på tvers av alt sammen, og spør før alt som betyr noe.") },
          ],
          { size: 21, phone: 19, extra: { style: margin(8, 0, 0, 0) } },
        ),
        getStarted("left"),
        textLink(L("See what Flow does", "Se hva Flow gjør"), "#what-flow-does", "left"),
        {
          id: id(),
          type: "iconList",
          // Data in eu-west-1, Dublin (CLAUDE.md, Supabase and Vercel's dub1); the free move (*Move your store*).
          items: [
            { id: id(), icon: "shieldCheck", text: L("Your data stays in the EU", "Dataene dine blir i EU"), href: "" },
            { id: id(), icon: "rotateCcw", text: L("We move your store for free", "Vi flytter nettbutikken din gratis"), href: "" },
          ],
          layout: "row",
          iconSize: "md",
          iconColor: LAGOON,
          gap: 22,
          style: margin(22, 0, 0, 0),
          typography: { text: { color: DUSK, size: px(15), weight: 500 } },
          at: { sm: { layout: "column", gap: 12, style: margin(28, 0, 0, 0) } },
        },
      ],
    },
    {
      id: id(),
      width: 42,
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
              boxed: true,
              items: [
                { id: id(), text: L("Refund order 1042", "Refunder ordre 1042"), done: false },
                { id: id(), text: L("Send the winter newsletter to your list", "Send vinternyhetsbrevet til listen din"), done: false },
              ],
            },
          ],
          alt: L(
            "Kaizena Flow's Home with the AI manager's morning briefing: customer questions answered, invoices sent and a project started overnight, and a refund and a newsletter waiting for the owner's yes.",
            "Hjem i Kaizena Flow med KI-sjefens morgenrapport: kundespørsmål besvart, fakturaer sendt og et prosjekt startet i løpet av natten, og en refusjon og et nyhetsbrev som venter på eierens ja.",
          ),
          shadow: "xl",
          shadowOpacity: 60,
          radius: 12,
          typography: { text: { color: MOON } },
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

const partColumn = (p: Part) => ({
  id: id(),
  // A hairline over each part, not a card: they are one list, eight items long.
  border: { style: "solid", color: LINE, width: { top: 1, left: 0, right: 0, bottom: 0 } },
  style: pad(26, 0, 12),
  blocks: [
    {
      id: id(),
      type: "iconList",
      items: [{ id: id(), icon: p.icon, text: p.name, href: "" }],
      iconSize: "lg",
      iconColor: LAGOON,
      gap: 12,
      typography: { text: { color: MOON, size: px(20), weight: 600 } },
    },
    words([{ text: p.line }], { size: 16, extra: { style: margin(-6, 0, 0, 0) } }),
    ...(p.href && p.link
      ? [rich([para({ text: p.link, href: p.href })], { typography: { text: { color: LAGOON, size: px(15), weight: 600 } }, style: margin(-8, 0, 0, 0) })]
      : []),
  ],
});

const parts = () => ({
  id: id(),
  type: "row",
  htmlId: "what-flow-does",
  layout: "1",
  moreLines: ["4", "4"],
  gap: 40,
  contentMax: 1200,
  style: pad(110, 24, 110),
  background: { type: "color", color: ABYSS },
  at: { sm: { gap: 28, contentMax: 420, style: pad(72, 20, 72) } },
  columns: [
    {
      id: id(),
      style: pad(0, 0, 20),
      blocks: [
        heading(2, L("Everything your business runs on, in one place", "Alt virksomheten din går på, samlet på ett sted"), 42, { phone: 30, extra: { style: margin(0, 0, 0, 0) } }),
        // Standalone sign-up (STANDALONE_SIGNUP_OPEN, D748 E7) and Add to your account, one press to start a trial (docs/extensions.md 7).
        words(
          [
            { text: L("Start with the part you need.", "Start med den delen du trenger."), bold: true },
            { text: L(" Each one works on its own, and you add the next with one press when you're ready.", " Hver del fungerer alene, og du legger til den neste med ett trykk når du er klar.") },
          ],
          { size: 19, phone: 18, extra: { style: margin(4, 0, 0, 0) } },
        ),
      ],
      typography: { text: { align: "left" } },
    },
    ...PARTS().map(partColumn),
  ],
});

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. The octopus (D904, docs/platform.md P9): one AI manager, eight arms, each working alone and smarter together. The diagram is the
// page's one bold moment and its one movement: the arms draw out once as the band comes into view (never with reduced motion). It is
// drawn in an HTML component (D91: a sandboxed frame of its own) with the site's own Montserrat and Inter. Their files are named by a
// relative address, which a frame made from `srcdoc` reads against the page's own (`/api/fonts/files/…` on kaizenaflow.com, served with
// `Access-Control-Allow-Origin: *`), so the diagram loads nothing from another site.
const ARMS = ["Online store", "Website", "Support desk", "Email automation", "Social media", "Deals and contracts", "Projects", "Work"];
// The same in Norwegian: the diagram's script shows these on `/no` (a frame made from `srcdoc` has the page's address as its base).
const ARMS_NB = ["Nettbutikk", "Nettside", "Kundestøtte", "E-postautomatisering", "Sosiale medier", "Avtaler og kontrakter", "Prosjekter", "Work"];
const FONT = "/api/fonts/files";

type Pt = { x: number; y: number };
const round = (n: number) => Math.round(n * 10) / 10;
/** One arm: from the head's edge, facing its part, to the part's near side, in a gentle S (a tentacle, not a wire). */
const arm = (c: Pt, r: number, e: Pt, dir: { x: number; y: number }, wave: number, delay: number) => {
  const angle = Math.atan2(e.y - c.y, e.x - c.x);
  const s = { x: c.x + (r + 4) * Math.cos(angle), y: c.y + (r + 4) * Math.sin(angle) };
  const c1 = { x: s.x + dir.x * 70 + wave * dir.y, y: s.y + dir.y * 70 + wave * dir.x };
  const c2 = { x: e.x - dir.x * 120, y: e.y - dir.y * 120 };
  const d = `M${round(s.x)} ${round(s.y)} C${round(c1.x)} ${round(c1.y)}, ${round(c2.x)} ${round(c2.y)}, ${round(e.x)} ${round(e.y)}`;
  const style = `style="--d:${delay.toFixed(2)}s"`;
  return `<path class="glow" pathLength="1" d="${d}" ${style}/><path class="arm" pathLength="1" d="${d}" ${style}/><circle class="tip" cx="${round(e.x)}" cy="${round(e.y)}" r="3.5" ${style}/>`;
};
const pill = (n: Pt & { name: string; no: string }, w: number, h: number, size: number, delay: number) =>
  `<g class="node" style="--d:${delay.toFixed(2)}s"><rect x="${n.x - w / 2}" y="${n.y - h / 2}" width="${w}" height="${h}" rx="${h / 2}"/>` +
  `<text x="${n.x}" y="${round(n.y + size * 0.36)}" font-size="${size}" data-no="${n.no}">${n.name}</text></g>`;
const head = (c: Pt, r: number, big: number, small: number) =>
  `<g class="head"><circle cx="${c.x}" cy="${c.y}" r="${r + 16}" class="halo"/><circle cx="${c.x}" cy="${c.y}" r="${r}" class="core"/>` +
  `<text x="${c.x}" y="${round(c.y + big * 0.12)}" font-size="${big}" class="title" data-no="KI-sjef">AI manager</text>` +
  `<text x="${c.x}" y="${round(c.y + big * 0.12 + small * 1.6)}" font-size="${small}" class="sub" data-no="når hver arm">reaches every arm</text></g>`;

export function octopusHtml(): string {
  // Wide: the head in the middle, four arms to each side.
  const wc = { x: 500, y: 236 };
  const wideNodes = ARMS.map((name, i) => ({ name, no: ARMS_NB[i], left: i < 4, x: i < 4 ? 150 : 850, y: 56 + (i % 4) * 120 }));
  const wideArms = wideNodes.map((n, i) => {
    const dir = { x: n.left ? -1 : 1, y: 0 };
    return arm(wc, 78, { x: n.left ? n.x + 106 : n.x - 106, y: n.y }, dir, (i % 2 ? 1 : -1) * 22, 0.1 + (i % 4) * 0.08);
  });
  // A phone: the head at the left, the eight parts in one column to its right.
  const nc = { x: 66, y: 252 };
  const narrowNodes = ARMS.map((name, i) => ({ name, no: ARMS_NB[i], x: 262, y: 30 + i * 63 }));
  const narrowArms = narrowNodes.map((n, i) => arm(nc, 52, { x: n.x - 92, y: n.y }, { x: 1, y: 0 }, 0, 0.1 + i * 0.05));

  const css = [
    `@font-face{font-family:Montserrat;font-weight:400 700;font-display:swap;src:url(${FONT}/6438d7b8ea9c7c3992d5e2fd2afdb1ff.woff2) format("woff2")}`,
    `@font-face{font-family:Inter;font-weight:400 700;font-display:swap;src:url(${FONT}/c940764593d0fe5d596be327ca755885.woff2) format("woff2")}`,
    // The frame's colour scheme is its element's (`color-scheme: normal`, src/lib/html-frame.ts), or the browser paints the frame opaque.
    ":root{color-scheme:normal}html,body{background:transparent;margin:0}",
    "svg{display:block;width:100%;height:auto;overflow:visible}",
    `.arm{fill:none;stroke:${LAGOON};stroke-width:2.5;stroke-linecap:round;stroke-dasharray:1;stroke-dashoffset:0}`,
    `.glow{fill:none;stroke:${LAGOON};stroke-opacity:.18;stroke-width:12;stroke-linecap:round;stroke-dasharray:1;stroke-dashoffset:0}`,
    `.tip{fill:${FOAM}}`,
    `.node rect{fill:rgba(21,28,74,.88);stroke:rgba(173,254,255,.42);stroke-width:1.5}`,
    `.node text{fill:${MOON};font-family:Inter,system-ui,sans-serif;font-weight:500;text-anchor:middle}`,
    `.halo{fill:rgba(0,185,190,.14);stroke:rgba(173,254,255,.32);stroke-width:1.5}`,
    // The head is the brightest thing on the page: Foam, glowing.
    `.core{fill:${FOAM};filter:drop-shadow(0 0 22px rgba(0,185,190,.75))}`,
    `.head text{text-anchor:middle}`,
    `.title{fill:${ABYSS};font-weight:700;font-family:Montserrat,system-ui,sans-serif}.sub{fill:#0d4d63;font-weight:500;font-family:Inter,system-ui,sans-serif}`,
    ".narrow{display:none}@media (max-width:620px){.wide{display:none}.narrow{display:block;max-width:400px;margin:0 auto}}",
    // The one movement: the arms reach out and the parts appear, once, when the diagram is first seen.
    "@media (prefers-reduced-motion:no-preference){",
    ".ready :is(.arm,.glow){stroke-dashoffset:1}.ready :is(.node,.tip){opacity:0}",
    ".go :is(.arm,.glow){transition:stroke-dashoffset 1.1s cubic-bezier(.3,.7,.2,1) var(--d);stroke-dashoffset:0}",
    ".go .tip{transition:opacity .3s ease calc(var(--d) + .9s);opacity:1}.go .node{transition:opacity .5s ease calc(var(--d) + .7s);opacity:1}}",
  ].join("");

  const label = `aria-label="The AI manager, with an arm reaching each part of Kaizena Flow: ${ARMS.join(", ")}." data-no-label="KI-sjefen, med en arm til hver del av Kaizena Flow: ${ARMS_NB.join(", ")}."`;
  // On a wide screen, a lens of light under the arms, fading to nothing well inside the frame's edges.
  const lens =
    `<defs><radialGradient id="lens"><stop offset="0" stop-color="${LAGOON}" stop-opacity=".26"/><stop offset=".45" stop-color="${LAGOON}" stop-opacity=".09"/>` +
    `<stop offset="1" stop-color="${LAGOON}" stop-opacity="0"/></radialGradient></defs><ellipse cx="500" cy="236" rx="490" ry="232" fill="url(#lens)"/>`;
  const wide =
    `<svg class="wide" viewBox="0 0 1000 472" role="img" ${label}>` +
    lens +
    wideArms.join("") +
    wideNodes.map((n, i) => pill(n, 212, 46, 17, 0.1 + (i % 4) * 0.08)).join("") +
    head(wc, 78, 19, 12.5) +
    "</svg>";
  const narrow =
    `<svg class="narrow" viewBox="0 0 360 504" role="img" ${label}>` +
    narrowArms.join("") +
    narrowNodes.map((n, i) => pill(n, 184, 42, 14.5, 0.1 + i * 0.05)).join("") +
    head(nc, 52, 14, 9.5) +
    "</svg>";
  // Norwegian on the Norwegian front page (`/no`). Then the reveal: hidden only once it is sure to run, with motion allowed and a way to see
  // the diagram come into view; shown after nine seconds anyway.
  const script =
    "<script>(()=>{const r=document.documentElement;" +
    "if(/\\/no\\/?$/.test(new URL(document.baseURI).pathname)){r.lang='nb';" +
    "for(const e of document.querySelectorAll('[data-no]'))e.textContent=e.getAttribute('data-no');" +
    "for(const e of document.querySelectorAll('[data-no-label]'))e.setAttribute('aria-label',e.getAttribute('data-no-label'))}" +
    "if(!matchMedia('(prefers-reduced-motion:no-preference)').matches||!('IntersectionObserver' in window))return;" +
    "r.classList.add('ready');let done=false;const go=()=>{if(done)return;done=true;requestAnimationFrame(()=>r.classList.add('go'))};" +
    "const o=new IntersectionObserver((e)=>{if(e.some((x)=>x.isIntersecting)){o.disconnect();go()}},{threshold:.35});o.observe(document.body);setTimeout(go,9000)})()</script>";
  return `<style>${css}</style>${wide}${narrow}${script}`;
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
  gap: 36,
  contentMax: 1100,
  style: pad(120, 24, 120),
  // The page's one lit place: a pool of the AI manager's light behind the diagram, all but Abyss at the row's top and foot (the diagram
  // carries the light out along the arms).
  background: { type: "gradient", style: "radial", flow: "still", colors: ["#0d4a66", "#0c163e", ABYSS, ABYSS], focus: { x: 50, y: 50 } },
  at: { sm: { gap: 28, contentMax: 420, style: pad(80, 20, 80) } },
  columns: [
    {
      id: id(),
      typography: { text: { align: "center" } },
      blocks: [
        heading(2, L("Each part you add makes the others smarter", "Hver del du legger til, gjør de andre smartere"), 42, { align: "center", phone: 30 }),
        words(
          [
            { text: L("Flow is built like an octopus.", "Flow er bygget som en blekksprut."), bold: true },
            {
              text: L(
                " Every arm works on its own, and they think together. Your AI manager reaches every arm you have, and only those.",
                " Hver arm fungerer alene, og de tenker sammen. KI-sjefen din når alle armene du har, og bare dem.",
              ),
            },
          ],
          { size: 20, phone: 18, align: "center", extra: { style: margin(4, 0, 0, 0) } },
        ),
      ],
      style: pad(0, 40, 0),
      at: { sm: { style: pad(0, 0, 0) } },
    },
    {
      id: id(),
      blocks: [
        {
          id: id(),
          type: "html",
          title: L("Kaizena Flow's AI manager in the middle, reaching each of its eight parts", "KI-sjefen i Kaizena Flow i midten, med en arm til hver av de åtte delene"),
          html: octopusHtml(),
        },
      ],
    },
    // Two arms lit together: a line of Lagoon over each, on glass.
    ...PAIRS().map((p) => ({
      id: id(),
      radius: 10,
      border: { style: "solid", color: LAGOON, width: { top: 2, left: 0, right: 0, bottom: 0 } },
      background: { type: "color", color: ABYSS, opacity: 55 },
      style: pad(24, 24, 26),
      blocks: [heading(3, p.title, 18, { color: FOAM }), words([{ text: p.line }], { size: 16, extra: { style: margin(-8, 0, 0, 0) } })],
    })),
  ],
});

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. How far the AI manager goes: the three levels (LEVEL_WORDS, src/lib/autopilot-autonomy.ts, D309), area by area (AUTONOMY_AREAS), and
// what always waits (NEVER_AUTOMATIC), in the words of the Store Manager page (store-manager.test.ts). The chat is an illustration of asking
// for a sale (D114 to D116, campaigns prepared and started on the owner's yes).
const levels = () => ({
  id: id(),
  type: "iconList",
  items: [
    {
      id: id(),
      icon: "circleHelp",
      text: L("Ask me first", "Spør meg først"),
      description: L("Every change waits for your yes. A card shows exactly what it will do.", "Hver endring venter på ditt ja. Et kort viser nøyaktig hva den vil gjøre."),
      href: "",
    },
    {
      id: id(),
      icon: "messageCircle",
      text: L("Do it and tell me", "Gjør det og si fra"),
      description: L("It makes the change and tells you what it did.", "Den gjør endringen og forteller deg hva den gjorde."),
      href: "",
    },
    { id: id(), icon: "zap", text: L("Just do it", "Bare gjør det"), description: L("It gets on with it, within the limits you set.", "Den setter i gang, innenfor grensene du har satt."), href: "" },
  ],
  iconSize: "lg",
  iconColor: LAGOON,
  gap: 20,
  style: margin(12, 0, 0, 0),
  typography: { text: { color: MOON, size: px(19), weight: 600 }, body: { color: HAZE, size: px(16), weight: 400 } },
});

const inCharge = () => ({
  id: id(),
  type: "row",
  layout: "2",
  align: "middle",
  gap: 72,
  contentMax: 1160,
  style: pad(120, 24, 120),
  background: { type: "color", color: ABYSS },
  at: { sm: { gap: 40, contentMax: 420, reverse: true, style: pad(72, 20, 72) } },
  columns: [
    {
      id: id(),
      width: 46,
      blocks: [
        {
          id: id(),
          type: "appPreview",
          frame: "card",
          bar: "",
          sideTitle: "",
          side: [],
          parts: [
            {
              id: id(),
              kind: "chat",
              title: L("AI manager", "KI-sjef"),
              messages: [
                { id: id(), text: L("Put the winter coats on sale from Friday.", "Sett vinterjakkene på salg fra fredag."), mine: true },
                {
                  id: id(),
                  text: L("I've prepared a sale on the 14 winter coats, Friday to Sunday. Shall I start it?", "Jeg har gjort klar et salg på de 14 vinterjakkene, fredag til søndag. Skal jeg starte det?"),
                  mine: false,
                },
                { id: id(), text: L("Yes, go ahead.", "Ja, sett i gang."), mine: true },
                { id: id(), text: L("Done. It starts on Friday morning, and I'll tell you how it went.", "Gjort. Det starter fredag morgen, og jeg sier fra hvordan det gikk."), mine: false },
              ],
            },
          ],
          alt: L(
            "A conversation with the AI manager: the owner asks for a sale on winter coats, the AI manager prepares it and starts it once the owner says yes.",
            "En samtale med KI-sjefen: eieren ber om et salg på vinterjakker, og KI-sjefen gjør det klart og starter det når eieren sier ja.",
          ),
          shadow: "lg",
          shadowOpacity: 50,
          radius: 12,
          typography: { text: { color: MOON } },
        },
      ],
    },
    {
      id: id(),
      width: 54,
      blocks: [
        heading(2, L("You decide how much it does", "Du bestemmer hvor mye den gjør"), 42, { phone: 30 }),
        words(
          [
            { text: L("Choose how far it goes, area by area:", "Velg hvor langt den går, område for område:"), bold: true },
            {
              text: L(
                " products, your website, marketing, messages to customers and money each have their own setting.",
                " produkter, nettsiden, markedsføring, meldinger til kunder og penger har hver sin innstilling.",
              ),
            },
          ],
          { size: 19, phone: 18, extra: { style: margin(4, 0, 0, 0) } },
        ),
        levels(),
        {
          id: id(),
          type: "richText",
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
          border: { style: "solid", color: AMBER, width: { top: 0, left: 3, right: 0, bottom: 0 } },
          radius: 6,
          style: { ...pad(16, 20, 16), ...margin(20, 0, 0, 0) },
          typography: { text: { color: MOON, size: px(16), lineHeight: { unit: "", value: 1.6 } } },
        },
        rich([para({ text: L("Meet the AI manager", "Møt KI-sjefen"), href: "/store-manager" })], {
          typography: { text: { color: LAGOON, size: px(17), weight: 600 } },
          style: margin(16, 0, 0, 0),
        }),
      ],
    },
  ],
});

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Europe: data in Dublin (Supabase eu-west-1 and Vercel dub1, CLAUDE.md), the EU's 27 and Norway in `commerce.countries`, 27 languages of
// the owner's own words (languages-and-currencies.test.ts: products, pages, menus and articles), VAT with OSS and IOSS figures (D153 to D161),
// cookie consent (docs/rules/storefront.md, Consent) and the 30-day lowest price before a reduction (`prior_30d_minor`, the Omnibus rule).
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
  moreLines: ["2", "2"],
  gap: 40,
  contentMax: 1100,
  style: pad(110, 24, 110),
  background: { type: "color", color: ABYSS },
  at: { sm: { gap: 28, contentMax: 420, style: pad(72, 20, 72) } },
  columns: [
    {
      id: id(),
      style: pad(0, 0, 16),
      blocks: [
        heading(2, L("Made in Europe, for selling across it", "Laget i Europa, for salg i hele Europa"), 42, { phone: 30 }),
        words(
          [
            { text: L("Your data stays in the EU, on servers in Dublin.", "Dataene dine blir i EU, på servere i Dublin."), bold: true },
            { text: L(" Flow knows the rules your business runs on, country by country, so you don't have to.", " Flow kjenner reglene virksomheten din må følge, land for land, så du slipper.") },
          ],
          { size: 19, phone: 18, extra: { style: margin(4, 0, 0, 0) } },
        ),
      ],
    },
    ...FACTS().map((f) => ({
      id: id(),
      radius: 12,
      border: { style: "solid", color: LINE, width: { top: 1, left: 1, right: 1, bottom: 1 } },
      background: { type: "color", color: REEF },
      style: pad(26, 26, 26),
      blocks: [
        {
          id: id(),
          type: "iconList",
          items: [{ id: id(), icon: f.icon, text: f.name, description: f.line, href: "" }],
          iconSize: "lg",
          iconColor: LAGOON,
          gap: 14,
          typography: { text: { color: MOON, size: px(20), weight: 600 }, body: { color: HAZE, size: px(16), weight: 400 } },
        },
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
  contentMax: 820,
  style: pad(120, 24, 120),
  // A warm horizon under the way in: the owner's colour, low and faint, rising into Abyss.
  background: { type: "gradient", style: "radial", flow: "still", colors: ["#553020", "#1d1d4a", ABYSS, ABYSS], focus: { x: 50, y: 100 } },
  typography: { text: { align: "center" } },
  at: { sm: { contentMax: 420, style: pad(80, 20, 80) } },
  columns: [
    {
      id: id(),
      blocks: [
        heading(2, L("Try Flow with your own business", "Prøv Flow med din egen virksomhet"), 46, { align: "center", phone: 32 }),
        words(
          [
            { text: L("Describe your business and Flow builds the first version for you,", "Beskriv virksomheten din, så bygger Flow den første versjonen for deg,"), bold: true },
            {
              text: L(
                " or pick a theme and make it your own. Moving from another platform? We move your store for free.",
                " eller velg et tema og gjør det til ditt eget. Kommer du fra en annen plattform? Vi flytter nettbutikken din gratis.",
              ),
            },
          ],
          { size: 19, phone: 18, align: "center", extra: { style: margin(4, 0, 0, 0) } },
        ),
        getStarted("center"),
        textLink(L("Compare us to Shopify and others", "Sammenlign oss med Shopify og andre"), "/compare", "center"),
      ],
    },
  ],
});

// The page's own CSS (D100, `content.css`): drawn on this page only, after the site's. The theme's colours are turned to the night (the app
// previews, the header, the bottom bar and the menu are drawn in them); the buttons, which the site CSS paints Ink with `!important`, are
// the owner's Amber; the shared footer's sand and brown are hidden under Abyss; the owner's own messages in a preview are Amber too, and the
// previews glow.
export const PAGE_CSS = [
  // As specific as the theme's own rules (`html:root[data-store-theme]`, and its `.kz-on-dark` and `.kz-on-light` rows), and after them.
  `html:root[data-store-theme],html:root[data-store-theme] :is(.kz-on-dark,.kz-on-light){--background:${ABYSS};--foreground:${MOON};--muted:${DUSK};--surface:${REEF};--border:${LINE};--accent:${LAGOON};--accent-foreground:${ABYSS};`,
  `--canvas:${ABYSS};--card:${REEF};--sunken:#0e1438;--line:${LINE};--edge:${LINE};--ink:${MOON};--ink-2:${DUSK};`,
  `--inverse:${MOON};--inverse-ink:${ABYSS};--brand:${MOON};--brand-ink:${ABYSS};color-scheme:dark}`,
  `body{background-color:${ABYSS}}`,
  `body .kz-btn{background-color:${AMBER}!important;--kz-btn-fill:${AMBER}!important;border-color:${AMBER}!important;color:${ABYSS}!important}`,
  `header.site-header .kz-on-light{background:transparent!important;color:${MOON}!important}`,
  // The header's button on one line (its Norwegian, *Start nettbutikken din*, broke in two).
  `header.site-header a.bg-foreground{white-space:nowrap}`,
  `footer.site-footer [data-fx-bgroot]{display:none}`,
  `footer.site-footer :is(.kz-on-dark,.kz-on-light){background:#080c26!important;color:${HAZE}!important}`,
  `footer.site-footer .kz-on-dark{border-top:1px solid ${LINE}}`,
  `.kz-app-preview .ml-auto.bg-accent{background:${AMBER}!important;color:${ABYSS}!important}`,
  // The previews sit in the AI manager's light: a glow of Lagoon under each window in place of the theme's grey shadow.
  `.kz-app-preview{box-shadow:0 0 0 1px rgba(173,254,255,.08),0 30px 120px -8px rgba(0,185,190,.55),0 0 80px rgba(0,185,190,.2)!important}`,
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
    rows: [hero(), parts(), octopus(), inCharge(), europe(), end()],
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
