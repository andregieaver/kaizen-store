// The Investors page (`/investors`, *Investors* in the header's Company menu), made again in ink on 9 December 2026 from the site map
// (docs/site-pages/site-map.md, *The pages*: "Rewrite, trimmed. The pitch and the ask, without repeating About. Touch: one engine, many
// products: Flow, Life and the next"). The first version (7 November 2026, the owner's request: "an elevator pitch to investors in the
// Kaizena Flow project or other projects that come out of KaizenaLabs") was in the old sand look; its words are the source here, trimmed.
//
// Its main action is a mail to KaizenaLabs, not sign-up: an investor has nothing to sign up for. The address is the one the page used and
// the platform's business details hold (`platform_settings.business.contactEmail`, read 9 December); which support address the site uses is
// an open question for the owner (site-map.md), so the page's words never print it. No figure is claimed that the repository or production
// does not show: no revenue, users, round or valuation (the owner shares those in a meeting), and no count of tests, countries or plans.
//
// Left out from the first version, as About now says it: the lab, its team, where the data is kept. Dropped: *private beta* (sign-up is open)
// and *more than 17,000 automated tests* (a count of 7 November). The signature touch: one engine under Flow, Life and the next product,
// the products rising from it in turn once it comes into view (never with reduced motion).
import { expect, it } from "vitest";

import { INDIGO, MIST, PAPER, SEAM, STONE } from "./ink";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet, type Item } from "./ink-rows";
import { margin } from "./parts";

const k = inkSite("investors");
const { L } = k;

/** A mail to KaizenaLabs with the subject filled in (the first version's address; see the top of the file). */
const MAIL = "mailto:support@kaizenalabs.com?subject=Investing%20in%20KaizenaLabs";
const TALK = () => ({ label: L("Talk to us", "Snakk med oss"), href: MAIL });

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero: what the lab builds and on what (About us, *Products and Services*: "two products. Flow and Life. At the core of everything
// sits a custom agentic AI engine"; the first version's hero).
const hero = () =>
  k.hero({
    title: L(`AI that does the work. ${quiet("Invest in what it builds next.")}`, `KI som gjør jobben. ${quiet("Invester i det den bygger videre.")}`),
    lead: [
      { text: L("KaizenaLabs builds products on its own AI engine.", "KaizenaLabs bygger produkter på sin egen KI-motor."), bold: true },
      {
        text: L(
          " Kaizena Flow, online stores run with an AI manager, is the first. Kaizen Life is the second, and more are coming.",
          " Kaizena Flow, nettbutikker drevet med en KI-sjef, er det første. Kaizen Life er det andre, og flere kommer.",
        ),
      },
    ],
    action: TALK(),
    link: { text: L("Read the pitch", "Les presentasjonen"), href: "#pitch" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: one engine, many products. The engine (About us: "a custom agentic AI engine that we use to bring agents and
// automations to life"); Flow, live in production; Life, released (About us: "we have released two products"); the next, in the lab (the
// first version: "Each new product starts from the same agentic AI engine"). Flow's AI manager was modelled on Kaizen Life's assistant (D94).
// An HTML component, drawn: its words are here in both languages (`data-no`).
const FONT = "/api/fonts/files";
/** Mona Sans's Latin file, as the site serves it (home.test.ts, `MONA_FILE`). */
const MONA_FILE = "44e710b0717b17343dd52dd731b9d9ef";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const say = (tag: string, cls: string, en: string, nb: string) => `<${tag} class="${cls}" data-no="${esc(nb)}">${esc(en)}</${tag}>`;

const PRODUCTS: { cls: string; name: [string, string]; line: [string, string]; state: [string, string] }[] = [
  { cls: "flow", name: ["Kaizena Flow", "Kaizena Flow"], line: ["Online stores, run with the AI manager", "Nettbutikker, drevet med KI-sjefen"], state: ["Live", "I drift"] },
  { cls: "life", name: ["Kaizen Life", "Kaizen Life"], line: ["Email, social media and wearables in one place", "E-post, sosiale medier og treningsklokker på ett sted"], state: ["Released", "Lansert"] },
  { cls: "next", name: ["The next", "Det neste"], line: ["Starts from the same engine", "Starter fra den samme motoren"], state: ["In the lab", "I laboratoriet"] },
];

export function oneEngineHtml(): string {
  const GAP = 20;
  const css = [
    `@font-face{font-family:"Mona Sans";font-weight:400 700;font-display:swap;src:url(${FONT}/${MONA_FILE}.woff2) format("woff2")}`,
    // The frame's colour scheme is its element's (src/lib/html-frame.ts), or the browser paints the frame opaque.
    ":root{color-scheme:normal}html,body{background:transparent;margin:0}",
    `.box{max-width:880px;margin:0 auto;font-family:system-ui,sans-serif}`,
    `.prods{position:relative;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:${GAP}px;padding-bottom:40px}`,
    // The lines: a bracket from the outer products' middles, and a stub down from each product and up from the engine.
    `.prods::after{content:"";position:absolute;bottom:0;left:calc((100% - ${2 * GAP}px)/6);right:calc((100% - ${2 * GAP}px)/6);height:20px;border:1px solid ${SEAM};border-top:0;border-radius:0 0 12px 12px}`,
    `.p{position:relative;padding:22px 22px 20px;border:1px solid ${SEAM};border-radius:14px;background:rgba(12,13,18,.55)}`,
    `.p::after{content:"";position:absolute;left:50%;bottom:-21px;height:20px;border-left:1px solid ${SEAM}}`,
    `.p.next{border-style:dashed}`,
    `.nm{margin:0;font:600 21px/1.15 "Mona Sans",system-ui,sans-serif;letter-spacing:-.02em;color:${PAPER}}.next .nm{color:${MIST}}`,
    `.ln{margin:8px 0 16px;font-size:15px;line-height:1.45;color:${MIST}}`,
    `.st{display:inline-block;font-size:13px;color:${STONE};padding:3px 10px;border:1px solid ${SEAM};border-radius:999px}.flow .st{color:${PAPER}}`,
    `.core{position:relative;margin:20px auto 0;max-width:420px;padding:20px 24px;border:1px solid ${INDIGO};border-radius:14px;text-align:center;background:rgba(166,174,255,.07)}`,
    `.core::before{content:"";position:absolute;left:50%;top:-21px;height:20px;border-left:1px solid ${SEAM}}`,
    `.t{margin:0;font:600 21px/1.15 "Mona Sans",system-ui,sans-serif;letter-spacing:-.02em;color:${INDIGO}}`,
    `.s{margin:6px 0 0;font-size:15px;line-height:1.45;color:${MIST}}`,
    // A phone: the products one under another, joined to the engine by one line at their left.
    `@media (max-width:640px){.prods{grid-template-columns:1fr;gap:12px;padding:0 0 0 22px}.prods::after{left:7px;right:auto;top:24px;bottom:-20px;height:auto;width:0;border:0;border-left:1px solid ${SEAM};border-radius:0}`,
    `.p{padding:16px 18px}.p::after{left:-16px;top:24px;bottom:auto;width:15px;height:0;border-left:0;border-top:1px solid ${SEAM}}.nm{font-size:19px}.ln{font-size:14px;margin:6px 0 12px}`,
    `.core{margin:20px 0 0;text-align:left;padding:16px 18px}.core::before{left:7px;top:-21px}.t{font-size:19px}.s{font-size:14px}}`,
    // The products rise from the engine in turn once it is in view; set only where the script is sure to run it.
    "@media (prefers-reduced-motion:no-preference){.ready .p{opacity:0;transform:translateY(14px)}",
    ".go .p{transition:opacity .5s ease calc(var(--n) * 160ms + 150ms),transform .5s cubic-bezier(.2,.7,.2,1) calc(var(--n) * 160ms + 150ms);opacity:1;transform:none}}",
  ].join("");
  const products = PRODUCTS.map(
    (p, i) => `<div class="p ${p.cls}" style="--n:${i}">${say("p", "nm", ...p.name)}${say("p", "ln", ...p.line)}${say("span", "st", ...p.state)}</div>`,
  ).join("");
  const core =
    `<div class="core">${say("p", "t", "One AI engine", "Én KI-motor")}` +
    `${say("p", "s", "Agents and automations, built by KaizenaLabs", "Agenter og automasjoner, bygget av KaizenaLabs")}</div>`;
  const script =
    "<script>(()=>{const r=document.documentElement;" +
    "if(/\\/no(\\/|$)/.test(new URL(document.baseURI).pathname)){r.lang='nb';for(const e of document.querySelectorAll('[data-no]'))e.textContent=e.getAttribute('data-no')}" +
    "if(!matchMedia('(prefers-reduced-motion:no-preference)').matches||!('IntersectionObserver' in window))return;" +
    "r.classList.add('ready');let done=false;const go=()=>{if(done)return;done=true;requestAnimationFrame(()=>r.classList.add('go'))};" +
    "new IntersectionObserver((e)=>{if(e.some((x)=>x.isIntersecting))go()},{threshold:.3}).observe(document.body);setTimeout(go,8000)})()</script>";
  return `<style>${css}</style><div class="box"><div class="prods">${products}</div>${core}</div>${script}`;
}

/** The quiet half on the stage's backdrop: Mist, as Stone is too faint on the backdrop's lightest part (the check asks 4.5:1). */
const hush = (text: string) => `<span class="kf-hush">${text}</span>`;

const stage = () =>
  k.stage(
    [
      k.headline(L(`One engine. ${hush("Many products.")}`, `Én motor. ${hush("Mange produkter.")}`), { align: "center" }),
      k.words(
        [
          { text: L("Every product starts from the same agentic AI engine.", "Hvert produkt starter fra den samme agentiske KI-motoren."), bold: true },
          {
            text: L(
              " Flow's AI manager was modelled on Kaizen Life's assistant, so each product starts further ahead than the last.",
              " KI-sjefen i Flow ble laget etter mønster av assistenten i Kaizen Life, så hvert produkt starter lenger fremme enn det forrige.",
            ),
          },
        ],
        { size: 18, phone: 17, align: "center", extra: { className: "kf-two kf-center kf-measure", style: margin(4, 0, 0, 40) } },
      ),
      {
        id: k.id(),
        type: "html",
        title: L(
          "One AI engine under three products: Kaizena Flow, live; Kaizen Life, released; and the next, in the lab",
          "Én KI-motor under tre produkter: Kaizena Flow, i drift; Kaizen Life, lansert; og det neste, i laboratoriet",
        ),
        html: oneEngineHtml(),
      },
    ],
    { className: "kf-investors" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. The pitch (the first version's three cards, trimmed): the problem, the answer (what Flow does today: the AI manager that asks before
// anything that matters, D94 and D309; the store, website, books, marketing and care in one place, docs/rules/admin), and why now, with
// the 100 Days Challenge as the test of it (its page: the AI manager runs a copy of a store for 100 days beside the original).
const PITCH = (): Item[] => [
  {
    icon: "clipboardList",
    name: L("The problem", "Problemet"),
    line: L(
      "An online store takes many tools, each with its own bill, and the owner still does most of the work.",
      "En nettbutikk krever mange verktøy, hvert med sin egen regning, og eieren gjør likevel det meste av jobben.",
    ),
  },
  {
    icon: "store",
    name: L("Our answer", "Svaret vårt"),
    line: L(
      "Kaizena Flow puts the store, its website, the books, marketing and customer care in one place, with an AI manager that does the work.",
      "Kaizena Flow samler butikken, nettsiden, regnskapet, markedsføringen og kundeservicen på ett sted, med en KI-sjef som gjør jobben.",
    ),
    href: "/store-manager",
    link: L("How the AI manager works", "Slik jobber KI-sjefen"),
  },
  {
    icon: "sparkles",
    name: L("Why now", "Hvorfor nå"),
    line: L(
      "AI agents can now use tools to build pages, answer customers and keep the books. Flow was built around them from the first line.",
      "KI-agenter kan nå bruke verktøy til å bygge sider, svare kunder og føre regnskapet. Flow ble bygget rundt dem fra første linje.",
    ),
    href: "/the-100-days-challenge",
    link: L("See the AI put to the test", "Se KI-en bli satt på prøve"),
  },
];

const pitch = () =>
  k.list({
    htmlId: "pitch",
    title: L(`Why Kaizena Flow. ${quiet("One place, and AI that works.")}`, `Hvorfor Kaizena Flow. ${quiet("Ett sted, og KI som jobber.")}`),
    under: [
      { text: L("Most stores cannot afford the team a large company has.", "De fleste butikker har ikke råd til teamet et stort selskap har."), bold: true },
      { text: L(" Flow gives them one, made of AI, that asks before anything that matters.", " Flow gir dem et, laget av KI, som spør før alt som betyr noe.") },
    ],
    items: PITCH(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. What is built, a raised band (the first version's list, without counts): the AI manager (D94, D308), a whole store from one
// description (the Dream Factory, D409), Europe's VAT rules, invoices and its own books (D157, D159, D161, D478), and moving in from Shopify
// and WooCommerce (the Move pages of the site map; docs/100-day-challenge.md: Shopify Copy and WooCommerce steps 1 to 5).
const BUILT = (): Item[] => [
  {
    icon: "sparkles",
    name: L("The AI manager", "KI-sjefen"),
    line: L("Builds pages, sells and reports, and asks before anything that matters.", "Bygger sider, selger og rapporterer, og spør før alt som betyr noe."),
  },
  {
    icon: "rocket",
    name: L("A store from a description", "En butikk fra en beskrivelse"),
    line: L("A few words become a whole store, ready to open.", "Noen få ord blir en hel butikk, klar til å åpne."),
  },
  {
    icon: "percent",
    name: L("Europe's rules built in", "Europas regler innebygd"),
    line: L("VAT, OSS and IOSS, invoices and its own books, for selling across the EU.", "MVA, OSS og IOSS, fakturaer og eget regnskap, for salg i hele EU."),
  },
  {
    icon: "store",
    name: L("Moving in", "Flytte inn"),
    line: L("Stores move in from Shopify and WooCommerce, with their products and customers.", "Butikker flytter inn fra Shopify og WooCommerce, med produkter og kunder."),
  },
];

const built = () =>
  k.band({
    title: L(`What is built. ${quiet("Live in production.")}`, `Det som er bygget. ${quiet("I drift.")}`),
    under: [
      { text: L("Kaizena Flow is a whole commerce platform, built from scratch.", "Kaizena Flow er en hel handelsplattform, bygget fra bunnen av."), bold: true },
      { text: L(" Stores can sign up today and try it 14 days free.", " Butikker kan registrere seg i dag og prøve den gratis i 14 dager.") },
    ],
    facts: BUILT(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. How Flow makes money (the first version's business model, with extensions now sold): plans from a first store to a large business,
// cheaper by the year (`platform_plan_prices`: every plan's yearly price is below twelve months'); a fee on each sale, lower on the bigger
// plans (`platform_plans.store_fee_bps` falls from Basic to Plus); extensions with a plan or on their own (the extensions on /pricing, the
// plans' grants, `/sign-up/extensions`); premium themes, paid once when the store goes live (D286; `theme_prices` has rows). No amounts:
// /pricing is where the prices live.
const MODEL = (): Item[] => [
  {
    icon: "wallet",
    name: L("Plans", "Planer"),
    line: L("From a first store to a large business, and cheaper by the year.", "Fra en første butikk til en stor virksomhet, og billigere per år."),
    href: "/pricing",
    link: L("See the plans", "Se planene"),
  },
  {
    icon: "percent",
    name: L("A fee on each sale", "Et gebyr per salg"),
    line: L("A small share of each sale, lower on the bigger plans. Flow grows as its stores grow.", "En liten andel av hvert salg, lavere på de større planene. Flow vokser når butikkene vokser."),
  },
  {
    icon: "listChecks",
    name: L("Extensions", "Utvidelser"),
    line: L("Parts such as the support desk and email automation, added to a plan or used on their own.", "Deler som kundesenteret og e-postautomatisering, lagt til en plan eller brukt alene."),
  },
  {
    icon: "sparkles",
    name: L("Premium themes", "Premium-temaer"),
    line: L("A store pays once for a premium theme, when it goes live with it.", "En butikk betaler én gang for et premium-tema, når det tas i bruk."),
  },
];

const model = () =>
  k.list({
    title: L(`How Flow makes money. ${quiet("It grows with every store.")}`, `Slik tjener Flow penger. ${quiet("Den vokser med hver butikk.")}`),
    under: [
      { text: L("Monthly or yearly plans, and a small fee on each sale.", "Månedlige eller årlige planer, og et lite gebyr per salg."), bold: true },
      { text: L(" Extensions and premium themes add to it.", " Utvidelser og premium-temaer kommer i tillegg.") },
    ],
    items: MODEL(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. Questions (the first version's, trimmed): who is behind it (the platform's business details: KaizenaLabs, organisation number
// 915429777), a single project (the owner's request), live (sign-up is open; TRIAL_DAYS, D420), the numbers (shared in a meeting).
const questions = () =>
  k.questions({
    items: [
      {
        q: L("Who is behind Kaizena Flow?", "Hvem står bak Kaizena Flow?"),
        a: [
          { text: L("KaizenaLabs, in Oslo, Norway.", "KaizenaLabs, i Oslo."), bold: true },
          { text: L(" Organisation number 915429777. ", " Organisasjonsnummer 915429777. ") },
          { text: L("Read who we are", "Les hvem vi er"), href: "/about-us" },
          { text: "." },
        ],
      },
      {
        q: L("Can I invest in a single project?", "Kan jeg investere i ett enkelt prosjekt?"),
        a: [
          { text: L("Yes, tell us which one.", "Ja, si hvilket."), bold: true },
          {
            text: L(
              " We talk with investors about KaizenaLabs as a whole, or about Kaizena Flow, Kaizen Life or a project still in the lab.",
              " Vi snakker med investorer om KaizenaLabs som helhet, eller om Kaizena Flow, Kaizen Life eller et prosjekt som fortsatt er i laboratoriet.",
            ),
          },
        ],
      },
      {
        q: L("Is Kaizena Flow live?", "Er Kaizena Flow i drift?"),
        a: [
          { text: L("Yes, it runs in production.", "Ja, den kjører i produksjon."), bold: true },
          { text: L(" Any store can sign up and try it 14 days free.", " Enhver butikk kan registrere seg og prøve den gratis i 14 dager.") },
        ],
      },
      {
        q: L("How do I see the numbers?", "Hvordan får jeg se tallene?"),
        a: [
          { text: L("Ask us.", "Spør oss."), bold: true },
          { text: " " },
          { text: L("Write to us", "Skriv til oss"), href: MAIL },
          { text: L(", and we share our numbers, plans and terms in a meeting.", ", så deler vi tall, planer og vilkår i et møte.") },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 7. The ask, as the end (the first version's *The Ask*): the lab as a whole or one project; numbers, plans and terms in a meeting. Its
// link goes to About, where the lab and its team are.
const end = () =>
  k.end({
    title: L(`Invest in KaizenaLabs. ${quiet("Or in one project.")}`, `Invester i KaizenaLabs. ${quiet("Eller i ett prosjekt.")}`),
    lead: [
      { text: L("We welcome investors in the lab as a whole, or in a single project.", "Vi ønsker investorer velkommen i laboratoriet som helhet, eller i ett enkelt prosjekt."), bold: true },
      { text: L(" Our numbers, plans and terms are shared in a meeting.", " Tall, planer og vilkår deler vi i et møte.") },
    ],
    action: TALK(),
    link: { text: L("Who we are", "Hvem vi er"), href: "/about-us" },
  });

// The page's own CSS: the stage's headline centred over the drawing, its quiet half in Mist.
const OWN = [`.kf-investors .kf-h2{margin-inline:auto}.kf-hush{color:${MIST}}`];

function build() {
  return inkPageDoc({
    title: L("Investors", "Investorer"),
    slug: "investors",
    seo: {
      title: L("Investors: KaizenaLabs and Kaizena Flow", "Investorer: KaizenaLabs og Kaizena Flow"),
      description: L(
        "KaizenaLabs in Oslo builds products on its own AI engine: Kaizena Flow, online stores run with an AI manager, Kaizen Life and what comes next.",
        "KaizenaLabs i Oslo bygger produkter på sin egen KI-motor: Kaizena Flow, nettbutikker drevet med en KI-sjef, Kaizen Life og det som kommer.",
      ),
    },
    rows: [hero(), stage(), pitch(), built(), model(), questions(), end()],
    css: inkCss(...OWN),
  });
}

export const investorsPage = () => k.bilingual(build);

inkChecks("investors", investorsPage, { sameInNb: 0 });

it("mails the lab, claims no figure and links only to the site map's addresses", () => {
  const page = investorsPage();
  const json = JSON.stringify(page);
  // The hero's button, the end's, and the last answer in English and in its Norwegian translation.
  expect(json.match(/"href":"mailto:support@kaizenalabs\.com\?subject=Investing%20in%20KaizenaLabs"/g)?.length).toBe(4);
  expect(json).not.toMatch(/private beta|17,000|\b(?:revenue|valuation) of\b/i);
  const links = [...new Set([...json.matchAll(/"href":"([^"]*)"/g)].map((m) => m[1]).filter((h) => h && !h.startsWith("mailto:")))].sort();
  expect(links).toEqual(["#pitch", "/about-us", "/pricing", "/store-manager", "/the-100-days-challenge"]);
  expect(json).toContain('"htmlId":"pitch"');
  expect(oneEngineHtml()).toContain("prefers-reduced-motion:no-preference");
});
