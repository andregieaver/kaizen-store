// The 100 Days Challenge (`/the-100-days-challenge`, *The 100 Days Challenge* in the header's Company menu), made again in ink on
// 9 December 2026 from the site map (docs/site-pages/site-map.md, *The pages*: "Rewrite the top half: the offer, dates, who pays, the rules;
// the FAQ kept. Touch: *You* and *AI* side by side over a grid of 100 days").
//
// What changed: the live page's top half (a headline, *The challenge noone thought possible 6 months ago* with nothing under it, three
// reasons and seven steps) says neither when it runs nor who pays. Its top half is new: what it is, the offer (who takes part, what we do,
// what it costs and who pays for what, what stays yours), and how the 100 days run with the rules set before Day 1, each line from the live
// page's own words (its steps, its reasons and its FAQ, `sitemap/raw/the-100-days-challenge.md`, read 9 December). The signature touch: *You*
// and *AI* side by side, each over a grid of 100 days, the weekly reports and the two checks marked, the days filling together once the grid
// comes into view (never with reduced motion; the grid is whole without it).
//
// Kept as they are: the FAQ (every question and answer, in English and Norwegian, with their ids, drawn in ink's questions look), the apply
// form in its modal (the row with the key `modal`, opened by the buttons' `#modal-modal`), the thumbnail. They are read from the live draft as
// it was (`the-100-days-challenge.json`, its parts' md5 checked against production) in batch F's scratchpad folder, `SOURCE` below, never in
// the repository; without it the tests are skipped.
//
// Held back: dates. The plan (docs/100-day-challenge.md, 14 November 2026) aims for Day 1 on Monday 4 January 2027 if the rehearsal's gate
// passes, and says the date is announced only after the gate (section 13); the page says that, and names no date. That is the owner's to add.
// Who pays: the setup and the copy's sales channel are free for the 100 days
// (*We do all the setup*, *A free sales channel for 100 days*); the ads and the stock the AI buys are the owner's money, within the limits
// the owner sets (the FAQ's limits). The FAQ keeps its own words (*our AI store manager*, *krone*), as the brief asks.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { DISPLAY, GRAPHITE, INDIGO, INK, MIST, PAPER, SEAM, STONE, px } from "./ink";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet, type Item } from "./ink-rows";
import { pad } from "./parts";

/** Where the live draft's FAQ, modal, thumbnail and their Norwegian are kept (the scratchpad of batch F, 9 December 2026). */
const SOURCE = "/tmp/claude-0/s/398783362226/scratchpad/batch-f/source/the-100-days-challenge.json";

type Doc = { type: "doc"; content: unknown[] };
type FaqItem = { id: string; title: string; body: Doc };
type Source = {
  faq: { id: string; type: "faq"; items: FaqItem[] };
  modalRow: { id: string; columns: { id: string; blocks: { id: string; type: string; text?: string; doc?: Doc }[] }[] } & Record<string, unknown>;
  thumbnail: Record<string, unknown>;
  nb: Record<string, unknown>;
};
const readSource = () => JSON.parse(readFileSync(SOURCE, "utf8")) as Source;

const k = inkSite("the-100-days-challenge");
const { L } = k;
const inNb = () => k.lang() === "nb";

/** The apply form's modal: the live page's buttons open it by this address (src/lib/page-modal.ts, `keyFromHash()`). */
const APPLY = () => ({ label: L("Apply to participate", "Søk om å delta"), href: "#modal-modal" });

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero: your store copied onto Kaizena Flow under a new name and run by the AI for 100 days beside the original (the live page and
// its FAQ, *What is the 100-day challenge?*); the winner decided on what each store does with what it has (*Isn't it unfair?*).
const hero = () =>
  k.hero({
    title: L(`Your store against the AI. ${quiet("For 100 days.")}`, `Butikken din mot KI-en. ${quiet("I 100 dager.")}`),
    lead: [
      {
        text: L(
          "We copy your online store onto Kaizena Flow under a new name, and the AI manager runs the copy for 100 days beside yours.",
          "Vi kopierer nettbutikken din til Kaizena Flow under et nytt navn, og KI-sjefen driver kopien i 100 dager ved siden av din.",
        ),
        bold: true,
      },
      { text: L(" Then we see which store did better with what it had.", " Så ser vi hvilken butikk som gjorde det best med det den hadde.") },
    ],
    action: APPLY(),
    link: { text: L("See how the 100 days run", "Se hvordan de 100 dagene foregår"), href: "#how-it-runs" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: *You* and *AI*, each over a grid of 100 days. A weekly report every seventh day (*Weekly we report the last week's
// sales figures*), Day 50 and Day 100 ringed (the accountant's checks, the FAQ's *Who checks the numbers?*). An HTML component, drawn: its
// words are here in both languages (`data-no`, shown on the Norwegian page as on the front page's diagram).
const FONT = "/api/fonts/files";
/** Mona Sans's Latin file, as the site serves it (home.test.ts, `MONA_FILE`). */
const MONA_FILE = "44e710b0717b17343dd52dd731b9d9ef";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Words in the frame: the English, with its Norwegian for the Norwegian page. */
const say = (tag: string, cls: string, en: string, nb: string) => `<${tag} class="${cls}" data-no="${esc(nb)}">${esc(en)}</${tag}>`;

export function hundredDaysHtml(): string {
  const grid = (who: "you" | "ai") =>
    `<div class="grid ${who}" aria-hidden="true">` +
    Array.from({ length: 100 }, (_, i) => {
      const day = i + 1;
      const cls = ["d", day % 7 === 0 ? "w" : "", day === 50 || day === 100 ? "c" : ""].filter(Boolean).join(" ");
      return `<i class="${cls}" style="--n:${i}"></i>`;
    }).join("") +
    `</div>`;
  const side = (who: "you" | "ai", name: [string, string], line: [string, string]) =>
    `<div class="side">${say("p", `name ${who}`, ...name)}${say("p", "line", ...line)}${grid(who)}` +
    `<div class="ends">${say("span", "", "Day 1", "Dag 1")}${say("span", "", "Day 100", "Dag 100")}</div></div>`;
  const css = [
    `@font-face{font-family:"Mona Sans";font-weight:400 700;font-display:swap;src:url(${FONT}/${MONA_FILE}.woff2) format("woff2")}`,
    // The frame's colour scheme is its element's (src/lib/html-frame.ts), or the browser paints the frame opaque.
    ":root{color-scheme:normal}html,body{background:transparent;margin:0}",
    `.vs{display:grid;grid-template-columns:minmax(0,300px) auto minmax(0,300px);justify-content:center;gap:48px;align-items:center}`,
    `.side{display:flex;flex-direction:column;align-items:flex-start;width:100%}`,
    `.name{margin:0;font:600 34px/1 "Mona Sans",system-ui,sans-serif;letter-spacing:-.03em}.name.you{color:${PAPER}}.name.ai{color:${INDIGO}}`,
    `.line{margin:8px 0 20px;font-size:15px;line-height:1.45;color:${MIST};min-height:2.9em}`,
    `.mid{font:500 15px/1 "Mona Sans",system-ui,sans-serif;color:${STONE}}`,
    `.grid{display:grid;grid-template-columns:repeat(10,1fr);gap:5px;width:100%}`,
    `.d{display:block;aspect-ratio:1;border-radius:4px;position:relative;box-sizing:border-box}`,
    `.you .d{background:${STONE}}.ai .d{background:${INDIGO}}`,
    // A weekly report: a dot in the day. The two checks: a ring round the day.
    `.w::after{content:"";position:absolute;inset:34%;border-radius:50%;background:${INK}}`,
    `.c{outline:1.5px solid ${PAPER};outline-offset:2px}`,
    `.ends{display:flex;justify-content:space-between;width:100%;margin-top:10px;font-size:13px;color:${STONE}}`,
    `.key{display:flex;flex-wrap:wrap;justify-content:center;gap:10px 28px;margin:36px 0 0;padding:0;list-style:none;font-size:14px;color:${MIST}}`,
    `.key li{display:flex;align-items:center;gap:10px}.key i{display:block;width:14px;height:14px;border-radius:3px;position:relative;box-sizing:border-box;background:${STONE}}`,
    // A phone keeps the two side by side, smaller.
    "@media (max-width:640px){.vs{grid-template-columns:1fr 1fr;gap:20px;align-items:start}.mid{display:none}.name{font-size:26px}.line{font-size:13px;min-height:4.4em;margin:6px 0 14px}",
    ".grid{gap:3px}.d{border-radius:2px}.c{outline-width:1px;outline-offset:1px}.ends{font-size:11px}.key{flex-direction:column;align-items:flex-start;gap:10px;margin:24px 0 0;font-size:13px}}",
    // The days fill in together, day by day, once the grid is in view; set only where the script is sure to run it.
    "@media (prefers-reduced-motion:no-preference){.ready .grid .d{opacity:.12;transform:scale(.6)}",
    ".go .grid .d{transition:opacity .35s ease calc(var(--n) * 28ms),transform .35s cubic-bezier(.2,.7,.2,1) calc(var(--n) * 28ms);opacity:1;transform:none}}",
  ].join("");
  const key =
    `<ul class="key">` +
    `<li><i></i>${say("span", "", "Each square is a day", "Hver rute er en dag")}</li>` +
    `<li><i class="w"></i>${say("span", "", "A weekly report of sales", "En ukerapport om salget")}</li>` +
    `<li><i class="c"></i>${say("span", "", "Day 50 and Day 100: an accountant checks the numbers", "Dag 50 og dag 100: en revisor kontrollerer tallene")}</li>` +
    `</ul>`;
  const script =
    "<script>(()=>{const r=document.documentElement;" +
    "if(/\\/no(\\/|$)/.test(new URL(document.baseURI).pathname)){r.lang='nb';for(const e of document.querySelectorAll('[data-no]'))e.textContent=e.getAttribute('data-no')}" +
    "if(!matchMedia('(prefers-reduced-motion:no-preference)').matches||!('IntersectionObserver' in window))return;" +
    "r.classList.add('ready');let done=false;const go=()=>{if(done)return;done=true;requestAnimationFrame(()=>r.classList.add('go'))};" +
    "new IntersectionObserver((e)=>{if(e.some((x)=>x.isIntersecting))go()},{threshold:.3}).observe(document.body);setTimeout(go,8000)})()</script>";
  return (
    `<style>${css}</style><div class="vs">` +
    side("you", ["You", "Du"], ["Your store, run the way you always run it", "Butikken din, drevet slik du alltid driver den"]) +
    say("span", "mid", "against", "mot") +
    side("ai", ["AI", "KI"], ["A copy under a new name, run by the AI manager", "En kopi under nytt navn, drevet av KI-sjefen"]) +
    `</div>${key}${script}`
  );
}

const stage = () =>
  k.stage(
    [
      {
        id: k.id(),
        type: "html",
        title: L(
          "Your store and its copy run by the AI, side by side over 100 days, with a weekly report and the checks at Day 50 and Day 100",
          "Butikken din og kopien som KI-en driver, side om side i 100 dager, med en ukerapport og kontrollene dag 50 og dag 100",
        ),
        html: hundredDaysHtml(),
      },
    ],
    { className: "kf-challenge" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. The offer, a raised band: up to 10 businesses (step 1), we do the setup (*We do all the setup*, step 3), free for 100 days and who pays
// for what (*A free sales channel for 100 days*; the FAQ: the owner sets the ad budget and how much stock the AI may buy), the weekly report
// (step 5), and what stays yours (*All sales, acquired customers and business insights are your property*; the FAQ, *After Day 100*).
const OFFER = (): Item[] => [
  {
    icon: "store",
    name: L("We do the setup", "Vi gjør oppsettet"),
    line: L("We copy your store under a new name: the products you choose, your prices, delivery and returns.", "Vi kopierer butikken din under et nytt navn: produktene du velger, prisene dine, frakt og retur."),
  },
  {
    icon: "wallet",
    name: L("Free for 100 days", "Gratis i 100 dager"),
    line: L(
      "The copy's sales channel costs you nothing for the 100 days. Its ads and the stock it buys are paid by you, within limits you set.",
      "Salgskanalen til kopien koster deg ingenting i de 100 dagene. Annonsene og varene den kjøper betaler du, innenfor grenser du setter.",
    ),
  },
  {
    icon: "calendarDays",
    name: L("A report every week", "En rapport hver uke"),
    line: L("Each week you get the last week's sales. Anything that needs you is flagged at once.", "Hver uke får du salget fra uken før. Alt som trenger deg, flagges med en gang."),
  },
  {
    icon: "shieldCheck",
    name: L("Everything stays yours", "Alt forblir ditt"),
    line: L(
      "The sales, the customers and what we learn are yours. After Day 100, so is the copy, with its name, data and content.",
      "Salget, kundene og det vi lærer, er ditt. Etter dag 100 er kopien også din, med navn, data og innhold.",
    ),
  },
];

const offer = () =>
  k.band({
    title: L(`We do the work. ${quiet("You keep everything.")}`, `Vi gjør jobben. ${quiet("Du beholder alt.")}`),
    under: [
      { text: L("Up to 10 businesses take part.", "Opptil 10 virksomheter deltar."), bold: true },
      { text: L(" If the terms are not for you, you can say no before anything starts.", " Passer ikke vilkårene for deg, kan du si nei før noe starter.") },
    ],
    facts: OFFER(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. How the 100 days run, a real sequence: apply and be chosen (step 1), agree the terms and set the limits (step 2; the FAQ's limits),
// the rehearsal with real shoppers before Day 1, whose date is announced only once it passes (docs/100-day-challenge.md, sections 7 and 13:
// "announcing a date the gate may move is a promise the AI has not yet earned"), Day 1 when the AI goes to work, the store owner only for
// refunds and handed-over cases (step 4; the FAQ, *Does a person help?*; the plan's owner decisions of 14 November: the store owner handles them),
// the accountant at Day 50 and Day 100 (the FAQ), the winner on two of three ratios and what comes next (steps 6 and 7; the FAQ). The rules
// published before Day 1 and at least 80 % of the ad budget spent (the FAQ).
const STEPS = (): Item[] => [
  {
    icon: "clipboardList",
    name: L("You apply", "Du søker"),
    line: L("Tell us about your store. We read every application and choose up to 10 businesses.", "Fortell oss om butikken din. Vi leser alle søknadene og velger opptil 10 virksomheter."),
  },
  {
    icon: "users",
    name: L("We agree the terms", "Vi blir enige om vilkårene"),
    line: L(
      "We meet to go through the terms and your limits: the ad budget, the stock it may buy, the largest price change, the deepest discount and the lowest margin.",
      "Vi møtes for å gå gjennom vilkårene og grensene dine: annonsebudsjettet, hvor mye varer den kan kjøpe, den største prisendringen, den dypeste rabatten og den laveste marginen.",
    ),
  },
  {
    icon: "store",
    name: L("A rehearsal first", "Først en generalprøve"),
    line: L("The copy opens to real shoppers for a rehearsal. Day 1 is announced once it passes, never before.", "Kopien åpner for ekte kunder som en generalprøve. Dag 1 kunngjøres når den er bestått, aldri før."),
  },
  {
    icon: "rocket",
    name: L("Day 1", "Dag 1"),
    line: L(
      "The AI manager goes to work inside your limits. You step in only to approve refunds and answer the cases it hands over.",
      "KI-sjefen setter i gang innenfor grensene dine. Du griper bare inn for å godkjenne refusjoner og svare på sakene den gir videre.",
    ),
  },
  {
    icon: "shieldCheck",
    name: L("Day 50 and Day 100", "Dag 50 og dag 100"),
    line: L("An independent accountant both sides accept checks the scoreboard against payouts and bank statements.", "En uavhengig revisor som begge sider godtar, kontrollerer resultattavlen mot utbetalinger og kontoutskrifter."),
  },
  {
    icon: "trophy",
    name: L("The winner", "Vinneren"),
    line: L(
      "The store ahead on two of three wins: margin, return on marketing and revenue per visitor. Then we look at what worked and where to go next.",
      "Butikken som leder på to av tre, vinner: margin, avkastning på markedsføring og omsetning per besøk. Så ser vi på hva som virket og veien videre.",
    ),
  },
];

const steps = () =>
  k.list({
    htmlId: "how-it-runs",
    title: L(`How the 100 days run. ${quiet("The rules come first.")}`, `Slik foregår de 100 dagene. ${quiet("Reglene kommer først.")}`),
    under: [
      { text: L("The rules are published before Day 1 and don't change afterwards.", "Reglene publiseres før dag 1 og endres ikke etterpå."), bold: true },
      { text: L(" Each store spends at least 80 % of its agreed ad budget, so neither wins by holding back.", " Hver butikk bruker minst 80 % av det avtalte annonsebudsjettet, så ingen vinner ved å holde igjen.") },
    ],
    items: STEPS(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. The questions: the live page's FAQ as it is (every question and answer and their Norwegian, by their own ids), in ink's look.
function questions(src: Source) {
  const nb = src.nb;
  const items = src.faq.items.map((item) =>
    inNb()
      ? {
          ...item,
          title: (nb[`block.${src.faq.id}.${item.id}.title`] as string | undefined) ?? item.title,
          body: (nb[`block.${src.faq.id}.${item.id}.body`] as Doc | undefined) ?? item.body,
        }
      : item,
  );
  return {
    id: k.id(),
    type: "row",
    layout: "2",
    htmlId: "questions",
    gap: 96,
    contentMax: 1200,
    style: pad(112, 24, 120),
    background: { type: "color", color: INK },
    at: { md: { gap: 48 }, sm: { gap: 28, contentMax: 440, style: pad(72, 20, 72) } },
    columns: [
      { id: k.id(), width: 36, blocks: [k.headline(L(`Questions. ${quiet("Answered.")}`, `Spørsmål. ${quiet("Besvart.")}`), { size: 40 })] },
      {
        id: k.id(),
        width: 64,
        blocks: [{ ...src.faq, look: "lines", single: true, className: "kf-faq", items, typography: { text: { color: MIST, size: px(17) } } }],
      },
    ],
  };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. The end: apply, and how the AI manager works (`/store-manager`, the closest way to see what runs the copy).
const end = () =>
  k.end({
    title: L(`Take the challenge. ${quiet("Apply today.")}`, `Ta utfordringen. ${quiet("Søk i dag.")}`),
    lead: [
      { text: L("Tell us about your store in the form.", "Fortell oss om butikken din i skjemaet."), bold: true },
      { text: L(" We read every application and choose up to 10 businesses.", " Vi leser alle søknadene og velger opptil 10 virksomheter.") },
    ],
    action: APPLY(),
    link: { text: L("How the AI manager works", "Slik jobber KI-sjefen"), href: "/store-manager" },
  });

// 7. The apply form in its modal, as it is (its heading and words with their Norwegian, the form), its heading in Mona Sans.
function modal(src: Source) {
  const nb = src.nb;
  return {
    ...src.modalRow,
    columns: src.modalRow.columns.map((c) => ({
      ...c,
      blocks: c.blocks.map((b) => {
        if (b.type === "heading") return { ...b, text: inNb() ? ((nb[`block.${b.id}.text`] as string | undefined) ?? b.text) : b.text, typography: { text: { family: DISPLAY, weight: 600 } } };
        if (b.type === "richText") return { ...b, doc: inNb() ? ((nb[`block.${b.id}.doc`] as Doc | undefined) ?? b.doc) : b.doc };
        return b;
      }),
    })),
  };
}

// The page's own CSS: the apply form's modal in Graphite on a hairline, as the windows are.
const OWN = [`.page-modal-panel{background-color:${GRAPHITE}!important;border:1px solid ${SEAM}}`];

function build() {
  const src = readSource();
  return inkPageDoc({
    title: L("The 100 Days Challenge", "100-dagersutfordringen"),
    slug: "the-100-days-challenge",
    seo: {
      title: L("The 100 Days Challenge: you against the AI | Kaizena Flow", "100-dagersutfordringen: du mot KI-en | Kaizena Flow"),
      description: L(
        "Your store is copied onto Kaizena Flow under a new name and run by the AI manager for 100 days beside yours. Up to 10 businesses.",
        "Butikken din kopieres til Kaizena Flow under et nytt navn og drives av KI-sjefen i 100 dager ved siden av din. Opptil 10 virksomheter.",
      ),
    },
    rows: [hero(), stage(), offer(), steps(), questions(src), end(), modal(src)],
    css: inkCss(...OWN),
    thumbnail: src.thumbnail,
  });
}

export const hundredDaysPage = () => k.bilingual(build);

describe.skipIf(!existsSync(SOURCE))(`the-100-days-challenge (needs ${SOURCE})`, () => {
  inkChecks("the-100-days-challenge", hundredDaysPage, { sameInNb: 0 });

  it("keeps the FAQ, the apply modal and their Norwegian as they were", () => {
    const src = readSource();
    const page = hundredDaysPage();
    const blocks = page.rows.flatMap((r) => (r as { columns: { blocks: Record<string, unknown>[] }[] }).columns.flatMap((c) => c.blocks));
    const faq = blocks.find((b) => b.id === src.faq.id) as { items: FaqItem[] } | undefined;
    expect(faq?.items).toEqual(src.faq.items);
    const modalRow = page.rows.find((r) => (r as { id: string }).id === src.modalRow.id) as { modal: unknown; columns: { blocks: Record<string, unknown>[] }[] };
    expect(modalRow.modal).toEqual(src.modalRow.modal);
    const kept = modalRow.columns[0].blocks.map((b) => [b.id, b.type, b.text ?? b.doc ?? b.formId]);
    expect(kept).toEqual(src.modalRow.columns[0].blocks.map((b) => [b.id, b.type, b.text ?? b.doc ?? (b as { formId?: string }).formId]));
    const nb = page.translations["nb-NO"];
    for (const [key, value] of Object.entries(src.nb)) {
      // The live page's button and SEO words are the page's own now; the FAQ's and the modal's are kept.
      if (key.startsWith(`block.${src.faq.id}.`) || key.includes("f81b4726") || key.includes("f25ab0e3")) expect(nb[key], key).toEqual(value);
    }
  });

  it("opens the form from its buttons, names no date and draws the days only in view", () => {
    const json = JSON.stringify(hundredDaysPage());
    expect(json.match(/"href":"#modal-modal"/g)?.length).toBe(2);
    expect(json).not.toMatch(/\b(January|February|March|April|May|June|July|August|September|October|November|December|januar|februar|mars|april|mai|juni|juli|august|september|oktober|november|desember)\b/);
    expect(hundredDaysHtml()).toContain("prefers-reduced-motion:no-preference");
    expect(hundredDaysHtml().match(/class="d/g)?.length).toBe(200);
  });
});
