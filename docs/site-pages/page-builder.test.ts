// Page builder (`/page-builder`), made again in ink on 9 December 2026 from the approved site map (docs/site-pages/site-map.md, *The pages*:
// "Building by dragging, every screen size, blog and forms, AI that builds, and the free try as its main action. Touch: a drawn editor that
// drops a block and flips phone and computer, then *Open the real one*"). *Try the page builder* joins it (`/try-the-page-builder` redirects
// here): its free try is now the page's main action (`/admin/try`, the sandbox, D457) and its facts are the questions. The live page was 181
// words in the old voice ("World-class", "keys to the kingdom") with no button and no link.
//
// Every line's source is beside it (docs/rules/admin/website.md: *Responsive editing* D179, *Templates* D125, *Page layouts* D127, *Undo, redo
// and versions* D305 and D306, *Dual page* D412, *Remove background* D413, forms D93, headers and footers D80; docs/rules/admin/ai.md: *AI in
// the builder* D351, *Pictures by prompt* D283, the AI manager's website tools D308; the sandbox's words in
// src/lib/admin-messages/sandbox.en.ts and .nb.ts and `SANDBOX_DAYS`/`SANDBOX_MAX_DAYS` in src/lib/sandbox.ts). Its one moment is an HTML
// component: a drawn editor where a block is dragged onto the page, the page flips to a phone and back, and *Open the real one* starts the
// try (still, and whole, without motion).
//
// Held back: the size of the try's AI allowance (`sandbox_ai_micros`, a platform setting), the marketplace (not built as a page), and the
// Multilingual section (the Selling across Europe page's).
import { expect, it } from "vitest";

import { INDIGO, PAPER, SEAM, STONE, GRAPHITE, frameHtml, label, say } from "./batch-b-kit";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet } from "./ink-rows";

const k = inkSite("page-builder");
const { L, id } = k;

/** The free try: `/admin/try`, a store of the visitor's own with no account (D457; sandbox_on in production). */
const TRY = "/admin/try";

const hero = () =>
  k.hero({
    title: L(`Build pages as they will look. ${quiet("On every screen.")}`, `Bygg sider slik de vil se ut. ${quiet("På hver skjerm.")}`),
    lead: [
      // D43, D44: the canvas draws the page as the site draws it; D179: four screen sizes, each with its own settings.
      {
        text: L("Drag blocks onto the page as your customers will see it, and set each one for every screen size.", "Dra blokker inn på siden slik kundene vil se den, og still inn hver av dem for hver skjermstørrelse."),
        bold: true,
      },
      // sandbox.en.ts `start.lead` and `start.private`: the real builder, a store of your own, no sign-up.
      { text: L(" Try it now on a store of your own, with no account.", " Prøv den nå i en egen butikk, uten konto.") },
    ],
    // sandbox.en.ts: *Try the page builder*.
    action: { label: L("Try the page builder", "Prøv sidebyggeren"), href: TRY },
    link: { text: L("Or get started with Flow", "Eller kom i gang med Flow"), href: "/sign-up" },
  });

// The drawn editor: blocks at the left (the block names of src/lib/admin-messages/blocks.en.ts and .nb.ts), a page drawn as the site draws
// it, the screen size switch (D179), and the way to the real one. The store and its words are an illustration.
const BLOCKS: [string, string][] = [
  ["Heading", "Overskrift"],
  ["Text", "Tekst"],
  ["Picture", "Bilde"],
  ["Button", "Knapp"],
  ["Product grid", "Produktrutenett"],
  ["Form", "Skjema"],
];

export function editorHtml(): string {
  const css = [
    `.ed{position:relative;max-width:1000px;margin:0 auto;background:${GRAPHITE};border:1px solid ${SEAM};border-radius:14px;overflow:hidden;box-shadow:0 40px 80px -24px rgba(5,6,9,.7)}`,
    `.bar{display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid ${SEAM}}`,
    ".bar .dot{width:9px;height:9px;border-radius:50%;background:#3a3c47}",
    `.bar .t{font-size:13px;font-weight:600;margin-left:6px}.sp{flex:1}`,
    `.dev{display:flex;gap:4px;border:1px solid ${SEAM};border-radius:8px;padding:3px}`,
    `.dev span{font-size:12px;padding:3px 9px;border-radius:6px;color:${STONE}}.dev .pc{background:#262833;color:${PAPER}}`,
    ".body{display:grid;grid-template-columns:170px 1fr;min-height:380px}",
    `.rail{border-right:1px solid ${SEAM};padding:14px 12px;display:flex;flex-direction:column;gap:6px}`,
    `.rail .h{font-size:11px;font-weight:600;color:${STONE};letter-spacing:.04em;margin-bottom:4px}`,
    `.chip{font-size:13px;padding:7px 10px;border:1px solid ${SEAM};border-radius:8px;color:#c5c7d0}`,
    `.chip.pick{border-color:${INDIGO};color:${PAPER}}`,
    `.desk{padding:22px;background:#101117;display:flex;justify-content:center}`,
    `.page{width:100%;background:#f4efe6;border-radius:8px;padding:22px;color:#2b2118;overflow:hidden}`,
    `.page .h1{font-family:Georgia,serif;font-size:26px;line-height:1.15;color:#2b2118}`,
    `.page .p{font-size:13px;line-height:1.5;color:#6b5a4a;margin:8px 0 12px}`,
    `.page .btn{display:inline-block;font-size:12px;background:#2b2118;color:#faf6ef;border-radius:999px;padding:6px 14px}`,
    `.slot{margin-top:18px;border:1.5px dashed transparent;border-radius:8px;padding:6px}`,
    ".grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:10px}",
    `.prod .img{aspect-ratio:4/5;border-radius:6px;background:#e2d5c1}.prod:nth-child(2) .img{background:#d8c6ad}.prod:nth-child(3) .img{background:#cbb595}`,
    `.prod .n{font-size:12px;margin-top:6px;color:#2b2118}.prod .pr{font-size:11px;color:#6b5a4a}`,
    `.ghost{display:none}`,
    `.foot{display:flex;justify-content:center;padding:26px 0 4px}`,
    `.cta{font-family:Inter,system-ui,sans-serif;font-size:16px;font-weight:600;text-decoration:none;background:${PAPER};color:#0c0d12;border-radius:999px;padding:12px 26px}`,
    `.cta:focus-visible{outline:2px solid ${INDIGO};outline-offset:3px}`,
    // A phone: the page alone, the blocks folded away.
    "@media (max-width:640px){.body{grid-template-columns:1fr}.rail{display:none}.desk{padding:12px}.page{padding:16px}.page .h1{font-size:21px}}",
    "@media (prefers-reduced-motion:no-preference){",
    `.ready .ghost{display:block;position:absolute;left:24px;top:258px;font-size:13px;padding:7px 10px;border:1px solid ${INDIGO};border-radius:8px;background:#20222b;color:${PAPER};opacity:0;pointer-events:none}`,
    ".ready .slot .grid{opacity:0}",
    ".go .ghost{animation:drag 1.3s cubic-bezier(.5,0,.2,1) .4s both}",
    `@keyframes drag{0%{opacity:0;transform:none}12%{opacity:1;transform:translate(0,-4px) rotate(-2deg)}80%{opacity:1;transform:translate(330px,92px) rotate(1deg)}100%{opacity:0;transform:translate(330px,100px)}}`,
    `.go .slot{animation:slot 1.6s ease .5s both}@keyframes slot{0%,100%{border-color:transparent}20%,85%{border-color:${INDIGO}}}`,
    ".go .slot .grid{transition:opacity .5s ease 1.7s;opacity:1}",
    ".go .page{animation:flip 4s cubic-bezier(.6,0,.3,1) 2.7s both}@keyframes flip{0%{width:100%}22%,72%{width:300px}94%,100%{width:100%}}",
    ".go .dev .pc{animation:pc 4s steps(1) 2.7s both}.go .dev .ph{animation:ph 4s steps(1) 2.7s both}",
    `@keyframes pc{0%{background:#262833;color:${PAPER}}10%{background:transparent;color:${STONE}}80%,100%{background:#262833;color:${PAPER}}}`,
    `@keyframes ph{0%{background:transparent;color:${STONE}}10%{background:#262833;color:${PAPER}}80%,100%{background:transparent;color:${STONE}}}`,
    "@media (max-width:640px){.ready .ghost{display:none}@keyframes flip{0%{width:100%}22%,72%{width:62%}94%,100%{width:100%}}}}",
  ].join("");
  const rail = BLOCKS.map(([en, nb], i) => say(en, nb, i === 4 ? "chip pick" : "chip", "div")).join("");
  const product = (en: string, nb: string, price: string) =>
    `<div class="prod"><div class="img"></div>${say(en, nb, "n", "div")}<div class="pr">${price}</div></div>`;
  const body =
    `<div class="ed" ${label(
      "Kaizena Flow's page builder: a Product grid block is dragged from the blocks onto the page, the page is shown at a phone's width and back at a computer's, and a button opens the real builder.",
      "Sidebyggeren i Kaizena Flow: en produktrutenett-blokk dras fra blokkene inn på siden, siden vises i en telefons bredde og tilbake i en datamaskins, og en knapp åpner den ekte sidebyggeren.",
    )}>` +
    `<div class="bar"><span class="dot"></span><span class="dot"></span><span class="dot"></span>${say("Page builder", "Sidebygger", "t d")}<span class="sp"></span>` +
    `<div class="dev">${say("Computer", "Datamaskin", "pc")}${say("Phone", "Telefon", "ph")}</div></div>` +
    `<div class="body"><div class="rail">${say("Blocks", "Blokker", "h", "div")}${rail}</div>` +
    `<div class="desk"><div class="page">${say("Wool from the fjords", "Ull fra fjordene", "h1", "div")}` +
    `${say("Scarves and blankets, knitted in small batches.", "Skjerf og pledd, strikket i små serier.", "p", "div")}${say("Shop the collection", "Se kolleksjonen", "btn")}` +
    `<div class="slot"><div class="grid">${product("Wool scarf", "Ullskjerf", "€ 59")}${product("Fjord blanket", "Fjordpledd", "€ 129")}${product("Mittens", "Votter", "€ 35")}</div></div></div></div></div>` +
    `${say("Product grid", "Produktrutenett", "ghost", "div")}</div>` +
    `<div class="foot"><a class="cta" href="${TRY}" target="_top">${say("Open the real one", "Åpne den ekte")}</a></div>`;
  return frameHtml(css, body);
}

const stage = () =>
  k.stage(
    [
      {
        id: id(),
        type: "html",
        title: L("A drawn page builder: a block dropped on the page, the page on a phone and a computer", "En tegnet sidebygger: en blokk sluppet på siden, siden på telefon og datamaskin"),
        html: editorHtml(),
      },
    ],
    { className: "kf-editor", wide: true },
  );

const can = () =>
  k.list({
    title: L(`Everything you need. ${quiet("Nothing to code.")}`, `Alt du trenger. ${quiet("Ingenting å kode.")}`),
    under: [
      { text: L("The page you edit is the page your customers see.", "Siden du redigerer, er siden kundene ser."), bold: true },
      { text: L(" Save it as a draft, look at it, and publish when it is ready.", " Lagre den som utkast, se på den, og publiser når den er klar.") },
    ],
    items: [
      // D43, D44: rows, columns and blocks dragged on a canvas drawn as the site draws it.
      {
        icon: "paintbrush",
        name: L("Drag and drop on the page itself", "Dra og slipp på selve siden"),
        line: L("Rows, columns and blocks, dragged onto the page as your customers will see it.", "Rader, kolonner og blokker, dratt inn på siden slik kundene vil se den."),
      },
      // D179: Small, Medium, Large and Extra large, a part's settings per size (`PartBase.at`).
      {
        icon: "eye",
        name: L("Every screen size", "Hver skjermstørrelse"),
        line: L("Four screen sizes, from a phone to a wide screen, each with its own settings where you want them.", "Fire skjermstørrelser, fra telefon til bred skjerm, hver med egne innstillinger der du vil ha dem."),
      },
      // D127 (page layouts with a preview), D46 and D125 (saved parts shared with the account's other stores).
      {
        icon: "clipboardList",
        name: L("Templates and saved parts", "Maler og lagrede deler"),
        line: L("Start from a page layout, and save a part to use again, in this store or your others.", "Start fra en sidemal, og lagre en del for å bruke den igjen, i denne butikken eller de andre."),
      },
      // D412: two documents side by side, one drag between them.
      {
        icon: "listChecks",
        name: L("Two pages side by side", "To sider ved siden av hverandre"),
        line: L("Open a second page beside the first, and drag content from one to the other.", "Åpne en side til ved siden av den første, og dra innhold fra den ene til den andre."),
      },
      // D341 (articles, comments shown once a person has read them), D93 (forms and their responses), D80 (headers and footers).
      {
        icon: "book",
        name: L("Blog, forms, header and footer", "Blogg, skjemaer, toppfelt og bunnfelt"),
        line: L(
          "Articles with comments you approve, forms with their answers kept for you, and a header and footer of your own.",
          "Artikler med kommentarer du godkjenner, skjemaer der svarene tas vare på for deg, og et eget toppfelt og bunnfelt.",
        ),
      },
      // D305 (undo, redo, versions), D306 (the page's own CSS).
      {
        icon: "rotateCcw",
        name: L("Versions and your own CSS", "Versjoner og din egen CSS"),
        line: L("Undo, redo and every saved version to go back to, and your own CSS when the look needs one more touch.", "Angre, gjør om og hver lagrede versjon å gå tilbake til, og din egen CSS når utseendet trenger litt til."),
      },
    ],
  });

const ai = () =>
  k.band({
    title: L(`Describe it. ${quiet("It is drafted for you.")}`, `Beskriv det. ${quiet("Det lages som utkast.")}`),
    under: [
      { text: L("AI works on your draft, and you decide what is kept.", "KI jobber på utkastet ditt, og du bestemmer hva som blir."), bold: true },
      { text: L(" Nothing it does is published until you publish it.", " Ingenting den gjør, publiseres før du publiserer det.") },
    ],
    facts: [
      // D351: *Change with AI*, made on the editor's copy and taken as one Undo step.
      { icon: "sparkles", name: L("Change with AI", "Endre med KI"), line: L("Say what to change in words, and it is one step you can undo.", "Si hva som skal endres med ord, så er det ett steg du kan angre.") },
      // D283: pictures made from a prompt for a picture field.
      { icon: "camera", name: L("Pictures by prompt", "Bilder fra en beskrivelse"), line: L("Describe a picture, and it is made for your page.", "Beskriv et bilde, så lages det til siden din.") },
      // D413: *Remove background* on every picture field.
      { icon: "scissors", name: L("Remove the background", "Fjern bakgrunnen"), line: L("One press on any picture, and its background is gone.", "Ett trykk på et bilde, så er bakgrunnen borte.") },
      // D308: build_page, a draft from a few words; D310: it looks at the page on a phone and a computer.
      { icon: "bot", name: L("Pages by the AI manager", "Sider fra KI-sjefen"), line: L("Ask for a whole page from a few words, and it is saved as a draft.", "Be om en hel side ut fra noen få ord, så lagres den som utkast.") },
    ],
  });

const works = () =>
  k.worksWith({
    pairs: [
      // The themes' own words (the platform's `themes` row): switching never changes words, pictures, products or menus.
      {
        icon: "paintbrush",
        name: L("Themes", "Temaer"),
        line: L("A theme dresses every page you build, and switching never changes your words.", "Et tema kler hver side du bygger, og når du bytter, endres aldri tekstene dine."),
        href: "/themes",
        link: L("See the themes", "Se temaene"),
      },
      // Languages per market with AI translation of the store (docs/rules/storefront.md, languages; the page translations, src/lib/page-translation.ts).
      {
        icon: "globe",
        name: L("Selling across Europe", "Salg i hele Europa"),
        line: L("Every page in each of your store's languages, translated with AI and checked by you.", "Hver side på hvert av butikkens språk, oversatt med KI og sjekket av deg."),
        href: "/languages-and-currencies",
        link: L("See selling across Europe", "Se salg i hele Europa"),
      },
    ],
    // D308 build_page, D310 look_at_page at a phone's and a computer's width.
    ai: L(
      "Ask for a page in a few words. It builds it as a draft with pictures, then looks at it on a phone and a computer.",
      "Be om en side med noen få ord. Den bygger den som utkast med bilder, og ser på den på telefon og datamaskin.",
    ),
  });

const questions = () =>
  k.questions({
    items: [
      {
        q: L("Do I need an account to try it?", "Trenger jeg en konto for å prøve?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          // sandbox.en.ts `start`: no sign-up; the email only when keeping it (`keep.lead`).
          {
            text: L(
              " Press Start building and you get a store of your own, with no card and no account. We ask for your email only if you keep it.",
              " Trykk Begynn å bygge, så får du en egen butikk, uten kort og uten konto. Vi spør om e-posten din bare hvis du beholder den.",
            ),
          },
        ],
      },
      {
        q: L("Who can see my try?", "Hvem kan se prøvebutikken min?"),
        a: [
          { text: L("Only you.", "Bare du."), bold: true },
          // sandbox.en.ts `privateNote`, `storefrontNote` (only this browser), SANDBOX_DAYS 7 and SANDBOX_MAX_DAYS 30 (src/lib/sandbox.ts).
          {
            text: L(
              " It opens only in the browser that started it, and lasts 7 days after your last visit, 30 at most. Then it is deleted.",
              " Den åpnes bare i nettleseren som startet den, og varer i 7 dager etter siste besøk, høyst 30. Deretter slettes den.",
            ),
          },
        ],
      },
      {
        q: L("Can I keep what I made?", "Kan jeg beholde det jeg har laget?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          // sandbox.en.ts `keep.lead`: everything made there, free for 14 days, private until opened.
          {
            text: L(
              " Press Keep this store, and it is yours with everything in it, free for 14 days and private until you open it.",
              " Trykk Behold butikken, så er den din med alt i den, gratis i 14 dager og privat til du åpner den.",
            ),
          },
        ],
      },
      {
        q: L("Is the try cut down?", "Er prøveversjonen begrenset?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          // The sandbox is a real store in the real builder (D457); its AI runs on a small allowance (`sandboxAi()`, docs/rules/admin/website.md).
          {
            text: L(
              " It is the builder store owners use, with themes, versions, every screen size and your own CSS. The AI has a small allowance.",
              " Det er sidebyggeren butikkeierne bruker, med temaer, versjoner, hver skjermstørrelse og din egen CSS. KI-en har en liten kvote.",
            ),
          },
        ],
      },
    ],
  });

const end = () =>
  k.end({
    title: L("Build your first page now.", "Bygg den første siden din nå."),
    lead: [
      { text: L("No card and no account.", "Uten kort og uten konto."), bold: true },
      { text: L(" Keep the store when you like it, free for 14 days.", " Behold butikken når du liker den, gratis i 14 dager.") },
    ],
    // sandbox.en.ts `start.button`.
    action: { label: L("Start building", "Begynn å bygge"), href: TRY },
  });

export const PAGE_CSS = inkCss();

function build() {
  return inkPageDoc({
    title: L("Page builder", "Sidebygger"),
    slug: "page-builder",
    seo: {
      title: L("Page builder: Kaizena Flow", "Sidebygger: Kaizena Flow"),
      description: L(
        "Drag blocks onto the page as customers see it, on every screen size, with AI that drafts for you. Try it free, with no account.",
        "Dra blokker inn på siden slik kundene ser den, på hver skjermstørrelse, med KI som lager utkast. Prøv gratis, uten konto.",
      ),
    },
    rows: [hero(), stage(), can(), ai(), works(), questions(), end()],
    css: PAGE_CSS,
  });
}

export const pageBuilderPage = () => k.bilingual(build);

inkChecks("page-builder", pageBuilderPage, { sameInNb: 0 });

it("leads to the free try, and drags and flips only with motion allowed", () => {
  const page = JSON.stringify(pageBuilderPage());
  expect(page).toContain(`"href":"${TRY}"`);
  expect(page).not.toContain("/try-the-page-builder");
  const html = editorHtml();
  expect(html).toContain(`href="${TRY}" target="_top"`);
  expect(html).toContain("@media (prefers-reduced-motion:no-preference){");
  expect(html.length).toBeLessThan(50_000);
});
