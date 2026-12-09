// About Kaizena Flow (`/about-us`, *About Kaizena Flow* in the header's Company menu), made again in ink on 9 December 2026 from the site
// map (docs/site-pages/site-map.md, *The pages*: "Rewrite; Mission Statement joins. KaizenaLabs, why Kaizen, the three beliefs, the team of
// people and AI. Touch: an *Always improving* strip counting this week's changes").
//
// Its words are the live About us page's (`sitemap/raw/about-us.md`, read 9 December: KaizenaLabs, who we are, what we do, why we exist,
// the two products) and the Mission Statement's (mission-statement.test.ts, removed with this page, in git history: the mission, the three beliefs, *Always improving*), which this
// page replaces: `/mission-statement` is sent here (site-map.md, *Redirects*). Every line has its source beside it.
//
// The signature touch, *Always improving*: the new versions of Kaizena Flow that went live each day for a week, one mark a version, the
// marks drawn in once the strip comes into view (never with reduced motion). The count is a snapshot, dated on the page: Vercel's production
// deployments of the project `kaizen-store` in the state READY, 2 to 8 December 2026 by UTC day, read on 9 December (`WEEK` below). Nothing
// public serves the count live (no feed or block reads deployments), so it stays as read until the page is made again.
//
// Held back: *Where we are headed* ("a global voice and solutions provider by the end of this year": dated, and a promise), the street address
// (an open question for the owner, with the imprint's), any figure of the business (the Investors page says what is shared and how).
import { expect, it } from "vitest";

import { MIST, PAPER, SEAM, STONE, px } from "./ink";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet, type Item } from "./ink-rows";
import { margin } from "./parts";

const k = inkSite("about-us");
const { L } = k;

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero: who makes Flow (About us: "Kaizena Flow is developed and maintained by KaizenaLabs"; *Who we are*: "an AI lab and development
// agency based in Oslo, Norway", "our team is a hybrid of humans and AI agents alike"), and Kaizen in the title (the stage below).
const hero = () =>
  k.hero({
    title: L(`Made by people and AI. ${quiet("Better every day.")}`, `Laget av mennesker og KI. ${quiet("Bedre for hver dag.")}`),
    lead: [
      { text: L("Kaizena Flow is made by KaizenaLabs, an AI lab in Oslo, Norway.", "Kaizena Flow lages av KaizenaLabs, et KI-laboratorium i Oslo."), bold: true },
      { text: L(" Our team is people and AI agents, working side by side.", " Teamet vårt er mennesker og KI-agenter som jobber side om side.") },
    ],
    link: { text: L("Invest in KaizenaLabs", "Invester i KaizenaLabs"), href: "/investors" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: *Always improving* (the Mission Statement's *Our Name*: "Kaizen means continuous improvement. We ship small steps
// every day, and test each one before the next"). Each change passes its checks before it goes live: CI's quick gate before every deploy
// (D526, CLAUDE.md *Workflow*). The strip is an HTML component, drawn: its words are here in both languages (`data-no`).

/**
 * The new versions that went live each day: Vercel's production deployments of `kaizen-store` in the state READY, by UTC day, read on
 * 9 December 2026 (63 in all). A snapshot, dated on the page.
 */
const WEEK = [
  { en: "Wed", nb: "ons", day: "Wednesday", dag: "onsdag", date: 2, n: 3 },
  { en: "Thu", nb: "tor", day: "Thursday", dag: "torsdag", date: 3, n: 11 },
  { en: "Fri", nb: "fre", day: "Friday", dag: "fredag", date: 4, n: 13 },
  { en: "Sat", nb: "lør", day: "Saturday", dag: "lørdag", date: 5, n: 10 },
  { en: "Sun", nb: "søn", day: "Sunday", dag: "søndag", date: 6, n: 9 },
  { en: "Mon", nb: "man", day: "Monday", dag: "mandag", date: 7, n: 12 },
  { en: "Tue", nb: "tir", day: "Tuesday", dag: "tirsdag", date: 8, n: 5 },
];
/** The week's total, added up here, never typed. */
const TOTAL = WEEK.reduce((sum, d) => sum + d.n, 0);

const FONT = "/api/fonts/files";
/** Mona Sans's Latin file, as the site serves it (home.test.ts, `MONA_FILE`). */
const MONA_FILE = "44e710b0717b17343dd52dd731b9d9ef";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const say = (tag: string, cls: string, en: string, nb: string) => `<${tag} class="${cls}" data-no="${esc(nb)}">${esc(en)}</${tag}>`;

export function alwaysImprovingHtml(): string {
  const most = Math.max(...WEEK.map((d) => d.n));
  let n = 0;
  const days = WEEK.map(
    (d) =>
      `<div class="day"><span class="n">${d.n}</span>` +
      `<div class="bars" aria-hidden="true">${Array.from({ length: d.n }, () => `<i style="--n:${n++}"></i>`).join("")}</div>` +
      say("span", "nm", `${d.en} ${d.date}`, `${d.nb} ${d.date}.`) +
      `</div>`,
  ).join("");
  const css = [
    `@font-face{font-family:"Mona Sans";font-weight:400 700;font-display:swap;src:url(${FONT}/${MONA_FILE}.woff2) format("woff2")}`,
    // The frame's colour scheme is its element's (src/lib/html-frame.ts), or the browser paints the frame opaque.
    ":root{color-scheme:normal}html,body{background:transparent;margin:0}",
    `.wk{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:18px;max-width:760px;margin:0 auto;align-items:end;font-family:system-ui,sans-serif}`,
    `.day{display:flex;flex-direction:column;align-items:center;min-width:0}`,
    `.n{font:600 26px/1 "Mona Sans",system-ui,sans-serif;letter-spacing:-.02em;color:${PAPER};margin-bottom:12px}`,
    // One mark a version, stacked from the line up; every column as tall as the busiest day, so the marks share one floor.
    `.bars{display:flex;flex-direction:column-reverse;gap:5px;width:100%;max-width:64px;height:${most * 9 - 5}px}`,
    `.bars i{display:block;flex:none;height:4px;border-radius:2px;background:${PAPER};transform-origin:center}`,
    `.nm{display:block;width:100%;margin-top:12px;padding-top:10px;border-top:1px solid ${SEAM};text-align:center;font-size:13px;color:${STONE};white-space:nowrap}`,
    `@media (max-width:640px){.wk{gap:6px}.n{font-size:18px;margin-bottom:10px}.bars{gap:4px;height:${most * 7 - 4}px}.bars i{height:3px}.nm{font-size:11px}}`,
    // The marks are drawn in, day by day, once the strip is in view; set only where the script is sure to run it.
    "@media (prefers-reduced-motion:no-preference){.ready .bars i{transform:scaleX(0);opacity:0}",
    ".go .bars i{transition:transform .4s cubic-bezier(.2,.7,.2,1) calc(var(--n) * 18ms),opacity .4s ease calc(var(--n) * 18ms);transform:none;opacity:1}}",
  ].join("");
  const script =
    "<script>(()=>{const r=document.documentElement;" +
    "if(/\\/no(\\/|$)/.test(new URL(document.baseURI).pathname)){r.lang='nb';for(const e of document.querySelectorAll('[data-no]'))e.textContent=e.getAttribute('data-no')}" +
    "if(!matchMedia('(prefers-reduced-motion:no-preference)').matches||!('IntersectionObserver' in window))return;" +
    "r.classList.add('ready');let done=false;const go=()=>{if(done)return;done=true;requestAnimationFrame(()=>r.classList.add('go'))};" +
    "new IntersectionObserver((e)=>{if(e.some((x)=>x.isIntersecting))go()},{threshold:.3}).observe(document.body);setTimeout(go,8000)})()</script>";
  return `<style>${css}</style><div class="wk">${days}</div>${script}`;
}

/** The quiet half on the stage's backdrop: Mist, as Stone is too faint on the backdrop's lightest part (4.3:1; the check asks 4.5:1). */
const hush = (text: string) => `<span class="kf-hush">${text}</span>`;

const stage = () =>
  k.stage(
    [
      k.headline(L(`Always improving. ${hush(`${TOTAL} new versions in seven days.`)}`, `Alltid bedre. ${hush(`${TOTAL} nye versjoner på sju dager.`)}`), {
        align: "center",
      }),
      k.words(
        [
          { text: L("Kaizen is Japanese for continuous improvement.", "Kaizen er japansk for kontinuerlig forbedring."), bold: true },
          {
            text: L(
              " We ship small steps every day, and each one passes its checks before it goes live.",
              " Vi leverer små steg hver dag, og hvert av dem består kontrollene sine før det tas i bruk.",
            ),
          },
        ],
        { size: 18, phone: 17, align: "center", extra: { className: "kf-two kf-center kf-measure", style: margin(4, 0, 0, 40) } },
      ),
      {
        id: k.id(),
        type: "html",
        title: L(
          `New versions of Kaizena Flow that went live each day from 2 to 8 December 2026: ${WEEK.map((d) => `${d.n} on ${d.day}`).join(", ")}`,
          `Nye versjoner av Kaizena Flow som ble tatt i bruk hver dag fra 2. til 8. desember 2026: ${WEEK.map((d) => `${d.n} på ${d.dag}`).join(", ")}`,
        ),
        html: alwaysImprovingHtml(),
      },
      k.words(
        [
          {
            text: L(
              "Each mark is a new version of Kaizena Flow that went live, from 2 to 8 December 2026.",
              "Hvert merke er en ny versjon av Kaizena Flow som ble tatt i bruk, fra 2. til 8. desember 2026.",
            ),
          },
        ],
        { align: "center", extra: { className: "kf-center", typography: { text: { color: MIST, size: px(14), align: "center" } }, style: margin(24, 0, 0, 0) } },
      ),
    ],
    { className: "kf-about" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. The three beliefs (the Mission Statement's, from About us, *Why we exist*: "bullish on the great opportunities and power AI brings to both
// companies and individuals alike. Our mission is to leverage this to enhance the capabilities and livelihood for everyone"; *What we do*:
// "custom, simplified and automated solutions"). People in charge: the AI manager asks before anything that matters, and its changes are in
// the activity log as the AI's (D94, D309).
const BELIEFS = (): Item[] => [
  {
    icon: "users",
    name: L("Power for everyone", "Kraft til alle"),
    line: L(
      "A store of one should have the help a large company has: a team of AI that works for it.",
      "En butikk med én person bak skal ha hjelpen et stort selskap har: et lag av KI som jobber for den.",
    ),
  },
  {
    icon: "sparkles",
    name: L("Simple by design", "Enkelt med vilje"),
    line: L(
      "Custom, simplified and automated. We take the hard parts away, so you spend your time on what you love doing.",
      "Tilpasset, forenklet og automatisert. Vi tar bort det vanskelige, så du bruker tiden på det du liker å gjøre.",
    ),
  },
  {
    icon: "shieldCheck",
    name: L("People in charge", "Mennesker bestemmer"),
    line: L(
      "AI does the work, you decide. The AI manager asks before anything that matters, and every change it makes is written down.",
      "KI gjør jobben, du bestemmer. KI-sjefen spør før alt som betyr noe, og hver endring den gjør, skrives ned.",
    ),
  },
];

const beliefs = () =>
  k.list({
    htmlId: "believe",
    title: L(`Three things we believe. ${quiet("They shape what we build.")}`, `Tre ting vi tror på. ${quiet("De former det vi bygger.")}`),
    under: [
      {
        text: L("Our mission is to use AI to enhance the capabilities and livelihood of everyone.", "Vårt oppdrag er å bruke KI til å styrke evnene og levebrødet til alle."),
        bold: true,
      },
      { text: L(" AI brings great chances to companies and people alike, not only to the largest.", " KI gir store muligheter for både bedrifter og folk, ikke bare for de største.") },
    ],
    items: BELIEFS(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. KaizenaLabs, a raised band (About us, *Who we are* and *What we do*: an AI lab and development agency in Oslo; custom solutions for
// companies; an advisory partner for selected clients). The team: humans and AI agents (*Who we are*). We use what we build: kaizenaflow.com is
// served from its own store on Kaizena Flow (D466, D484; `platform_settings.site_from_store` on since 7 November 2026). The engine and the two
// products (*Products and Services*: "a custom agentic AI engine"; Flow and Life; *The Flow/Life Connection*). Data in the EU: the functions in
// Dublin beside the database in Ireland, and every vendor's data processing kept in the EU (CLAUDE.md, *Stack*; vercel.json `dub1`).
const LAB = (): Item[] => [
  {
    icon: "users",
    name: L("People and AI agents", "Mennesker og KI-agenter"),
    line: L("Our team is a mix of people and AI agents, working side by side every day.", "Teamet vårt er en blanding av mennesker og KI-agenter som jobber side om side hver dag."),
  },
  {
    icon: "store",
    name: L("We use what we build", "Vi bruker det vi lager"),
    line: L("This site runs on Kaizena Flow, the way any store's site does.", "Denne nettsiden kjører på Kaizena Flow, slik nettsiden til enhver butikk gjør."),
  },
  {
    icon: "bot",
    name: L("One engine, two products", "Én motor, to produkter"),
    line: L(
      "Kaizena Flow for stores and Kaizen Life for everyday life share our own agentic AI engine.",
      "Kaizena Flow for butikker og Kaizen Life for hverdagen deler vår egen agentiske KI-motor.",
    ),
  },
  {
    icon: "globe",
    name: L("Data in the EU", "Data i EU"),
    line: L("Flow runs in Dublin, beside its database in Ireland, and keeps data processing in the EU.", "Flow kjører i Dublin, ved siden av databasen i Irland, og holder databehandlingen i EU."),
  },
];

const lab = () =>
  k.band({
    title: L(`KaizenaLabs. ${quiet("The lab behind Flow.")}`, `KaizenaLabs. ${quiet("Laboratoriet bak Flow.")}`),
    under: [
      { text: L("An AI lab and development agency in Oslo, Norway.", "Et KI-laboratorium og utviklingsbyrå i Oslo."), bold: true },
      {
        text: L(
          " We build our own products, make custom solutions for companies and advise selected clients.",
          " Vi bygger egne produkter, lager skreddersydde løsninger for bedrifter og er rådgiver for utvalgte kunder.",
        ),
      },
    ],
    facts: LAB(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Questions: Kaizen (the name's own meaning, as the Mission Statement had it), Kaizen Life (About us, *Kaizen Life* and *The Flow/Life
// Connection*), investing (the Investors page, which says what is shared and how to reach the lab).
const questions = () =>
  k.questions({
    items: [
      {
        q: L("What does Kaizen mean?", "Hva betyr kaizen?"),
        a: [
          { text: L("Continuous improvement, in Japanese.", "Kontinuerlig forbedring, på japansk."), bold: true },
          {
            text: L(
              " Small steps, often, each one checked before the next. It is how we build Kaizena Flow, and where its name comes from.",
              " Små steg, ofte, og hvert av dem kontrollert før det neste. Slik bygger vi Kaizena Flow, og det er der navnet kommer fra.",
            ),
          },
        ],
      },
      {
        q: L("What is Kaizen Life?", "Hva er Kaizen Life?"),
        a: [
          { text: L("Our second product, for everyday life.", "Vårt andre produkt, for hverdagen."), bold: true },
          {
            text: L(
              " It brings your email, social media and wearables together, with AI to organise and automate your days. A bridge joins it to Flow for those who use both.",
              " Det samler e-post, sosiale medier og treningsklokker, med KI som organiserer og automatiserer dagene dine. En bro kobler det til Flow for dem som bruker begge.",
            ),
          },
        ],
      },
      {
        q: L("Can I invest in KaizenaLabs?", "Kan jeg investere i KaizenaLabs?"),
        a: [
          { text: L("Read the pitch on the investors page", "Les presentasjonen på investorsiden"), href: "/investors" },
          { text: L(", and write to us from there.", ", og skriv til oss derfra.") },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. The end: the main action and the plans (the default link). Every plan includes a store, its website and AI each month (the plans'
// limits: one store owned or more, and a monthly AI allowance on every plan); 14 days free (TRIAL_DAYS, D420).
const end = () =>
  k.end({
    title: L(`Start your store. ${quiet("We'll keep improving it.")}`, `Start butikken din. ${quiet("Vi fortsetter å gjøre den bedre.")}`),
    lead: [
      { text: L("Try Kaizena Flow 14 days free.", "Prøv Kaizena Flow gratis i 14 dager."), bold: true },
      { text: L(" Every plan includes a store, its website and AI each month.", " Hver plan har en butikk, nettsiden og KI hver måned.") },
    ],
  });

// The page's own CSS: the stage's headline centred over the strip (ink's headline keeps its measure at the left).
const OWN = [`.kf-about .kf-h2{margin-inline:auto}.kf-hush{color:${MIST}}`];

function build() {
  return inkPageDoc({
    title: L("About Kaizena Flow", "Om Kaizena Flow"),
    slug: "about-us",
    seo: {
      title: L("About Kaizena Flow: people and AI, in Oslo", "Om Kaizena Flow: mennesker og KI, i Oslo"),
      description: L(
        "Kaizena Flow is made by KaizenaLabs, an AI lab in Oslo where people and AI agents work side by side, improving it every day.",
        "Kaizena Flow lages av KaizenaLabs, et KI-laboratorium i Oslo der mennesker og KI-agenter jobber side om side og gjør den bedre hver dag.",
      ),
    },
    rows: [hero(), stage(), beliefs(), lab(), questions(), end()],
    css: inkCss(...OWN),
  });
}

export const aboutUsPage = () => k.bilingual(build);

inkChecks("about-us", aboutUsPage, { sameInNb: 0 });

it("counts the week's versions from its own data and links only to the site map's addresses", () => {
  const json = JSON.stringify(aboutUsPage());
  expect(TOTAL).toBe(63);
  expect(json).toContain(`${TOTAL} new versions in seven days.`);
  expect(alwaysImprovingHtml().match(/<i style="--n:/g)?.length).toBe(TOTAL);
  expect(alwaysImprovingHtml()).toContain("prefers-reduced-motion:no-preference");
  const links = [...new Set([...json.matchAll(/"href":"([^"]*)"/g)].map((m) => m[1]).filter(Boolean))].sort();
  expect(links).toEqual(["/investors", "/pricing", "/sign-up"]);
});
