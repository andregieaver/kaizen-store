// Themes (`/themes`), made again in ink on 9 December 2026 from the approved site map (docs/site-pages/site-map.md, *The pages*: "Rewrite
// around the Themes component. Themes in one click, your content kept. Touch: one storefront re-dressed theme by theme, its words
// unchanged"). `/themes` draws the PLATFORM's own page (store_id null) bound to the place `themes` in `commerce.platform_page_roles`
// (row 4756504e-5297-4858-a38c-d9267b66e0db, slug `theme-store`, read 9 December 2026), not the house store's stray copy. Built from that
// row's words and its `themeStore` list (the same block id), and NOT saved: the lead decides where it goes (the page.json is left in the
// temporary folder). Its thumbnail is the platform row's.
//
// Its one moment is an HTML component: one storefront, the same words and products, re-dressed in five real themes in their own light
// colours (commerce.design_presets, read 9 December 2026: Calm, Hearth, Signal, Fjord, Botanica), moving on by itself and stopping on the one
// a visitor picks (radio buttons, no script: it works with reduced motion too, where it starts on Hearth and moves only when picked). The
// fonts are stand-ins (the frame loads only the site's Mona Sans and Inter; serif themes draw in the system serif).
//
// Held back: how many themes there are (it changes as themes are published; the list counts them), the premium theme's price (its card
// shows it, D286), and the separate `themes.kaizenaflow.com` the live page linked to (the list's cards now open `/themes/{theme}`).
import { expect, it } from "vitest";

import { INK, MIST, PAPER, SEAM, STONE, frameHtml, label, say, wideRow } from "./batch-b-kit";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet } from "./ink-rows";

const k = inkSite("themes");
const { L, id } = k;

const hero = () =>
  k.hero({
    title: L(`Themes. ${quiet("A new look, your words kept.")}`, `Temaer. ${quiet("Nytt utseende, tekstene beholdt.")}`),
    lead: [
      // The platform row's own words (`themes`, 4756504e…), split in two.
      {
        text: L(
          "A theme is how your store looks: colours, fonts, buttons, sections and, for some, a header, footer and product page of their own.",
          "Et tema er hvordan nettbutikken din ser ut: farger, skrifttyper, knapper, seksjoner og, for noen, et eget toppfelt, bunnfelt og en egen produktside.",
        ),
        bold: true,
      },
      { text: L(" Switching never changes your words, pictures, products or menus.", " Når du bytter tema, endres aldri tekstene, bildene, produktene eller menyene dine.") },
    ],
    // The try (src/app/admin/try, D43 step 7): the builder on a private store, no account.
    link: { text: L("Try the builder, no account needed", "Prøv byggeren, uten konto"), href: "/admin/try" },
  });

/** Five published themes in their light colours and shapes, as their presets hold them (commerce.design_presets.snapshot->theme). */
const LOOKS = [
  // Calm: minimal, pill buttons, medium cards.
  { key: "calm", name: "Calm", bg: "#ffffff", tx: "#171717", mu: "#525252", ac: "#171717", at: "#ffffff", sf: "#f5f5f4", bd: "#e5e5e5", btn: "999px", card: "10px", pic: "8px", head: "Inter,system-ui,sans-serif", up: false, bar: "#ffffff", barTx: "#171717", center: false },
  // Hearth: warm, Playfair Display and Lora, rounded buttons, small cards, the header centred.
  { key: "hearth", name: "Hearth", bg: "#faf6ef", tx: "#2b2118", mu: "#6b5a4a", ac: "#a84a26", at: "#fffaf3", sf: "#f1e8da", bd: "#e2d5c1", btn: "6px", card: "4px", pic: "3px", head: "Georgia,'Times New Roman',serif", up: false, bar: "#faf6ef", barTx: "#2b2118", center: true },
  // Signal: bold, square, capital headings, the header inverse.
  { key: "signal", name: "Signal", bg: "#ffffff", tx: "#0a0a0a", mu: "#525252", ac: "#ff4f00", at: "#0a0a0a", sf: "#f0f0f0", bd: "#0a0a0a", btn: "0", card: "0", pic: "0", head: "Inter,system-ui,sans-serif", up: true, bar: "#0a0a0a", barTx: "#ffffff", center: false },
  // Fjord: cool and clear, Inter, rounded.
  { key: "fjord", name: "Fjord", bg: "#f7fafc", tx: "#0f1f2e", mu: "#46596b", ac: "#0f5c8c", at: "#ffffff", sf: "#e8eff5", bd: "#cfdbe6", btn: "6px", card: "10px", pic: "8px", head: "Inter,system-ui,sans-serif", up: false, bar: "#f7fafc", barTx: "#0f1f2e", center: false },
  // Botanica: Fraunces and DM Sans, pill buttons, large cards and arched pictures.
  { key: "botanica", name: "Botanica", bg: "#f4efe3", tx: "#1f2a1f", mu: "#5c6655", ac: "#2f5e3d", at: "#f4efe3", sf: "#ebe3d2", bd: "#d8cfbb", btn: "999px", card: "16px", pic: "999px 999px 10px 10px", head: "Georgia,'Times New Roman',serif", up: false, bar: "#f4efe3", barTx: "#1f2a1f", center: false },
];

/** Seconds each theme shows while they move on by themselves. */
const EACH = 2.6;

export function storefrontHtml(): string {
  const n = LOOKS.length;
  const cycle = EACH * n;
  /** A moment of the cycle, in seconds, as a keyframe's percentage. */
  const pct = (seconds: number) => `${((seconds / cycle) * 100).toFixed(2)}%`;
  const css = [
    ".sr{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}",
    ".pick{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;margin:0 0 18px}",
    `.pick .lead{font-size:13px;color:${STONE};margin-right:4px}`,
    `.pick label{cursor:pointer;font-size:13.5px;font-weight:600;color:${MIST};border:1px solid ${SEAM};border-radius:999px;padding:6px 13px;user-select:none}`,
    `.pick label:hover{color:${PAPER};border-color:#4a4d5c}`,
    ".shop{position:relative;max-width:880px;margin:0 auto;aspect-ratio:880/500;border-radius:14px;overflow:hidden;box-shadow:0 40px 80px -24px rgba(5,6,9,.75);border:1px solid #272933}",
    ".s{position:absolute;inset:0;opacity:0;background:var(--bg);color:var(--tx);font-family:Inter,system-ui,sans-serif;display:flex;flex-direction:column}",
    ".bar{display:flex;align-items:center;gap:24px;padding:16px 26px;background:var(--bar);color:var(--barTx);border-bottom:1px solid var(--bd)}",
    ".brand{font-family:var(--head);font-weight:700;font-size:18px;text-transform:var(--up);letter-spacing:var(--ls)}",
    ".nav{display:flex;gap:18px;font-size:13px;opacity:.85}.cart{margin-left:auto;font-size:13px}",
    ".center .bar{justify-content:center}.center .cart{position:absolute;right:26px}",
    ".hero{padding:30px 26px 22px}",
    ".h{font-family:var(--head);font-weight:700;font-size:34px;line-height:1.08;margin:0 0 8px;text-transform:var(--up);letter-spacing:var(--ls)}",
    ".p{font-size:14.5px;color:var(--mu);margin:0 0 16px}",
    ".btn{display:inline-block;font-size:13.5px;font-weight:600;background:var(--ac);color:var(--at);padding:10px 18px;border-radius:var(--btn)}",
    ".grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;padding:0 26px 26px;flex:1}",
    ".c{background:var(--sf);border:1px solid var(--bd);border-radius:var(--card);padding:10px 10px 12px;display:flex;flex-direction:column}",
    ".pic{flex:1;min-height:60px;border-radius:var(--pic);background:var(--bg);position:relative;overflow:hidden}",
    // A candle drawn in the theme's own colours.
    ".pic:before{content:'';position:absolute;left:50%;bottom:16%;width:22%;height:46%;transform:translateX(-50%);background:var(--tx);opacity:.14;border-radius:6px 6px 3px 3px}",
    ".pic:after{content:'';position:absolute;left:50%;bottom:64%;width:7%;height:12%;transform:translateX(-50%);background:var(--ac);border-radius:50% 50% 50% 50%/60% 60% 40% 40%}",
    ".nm{display:flex;justify-content:space-between;font-size:13px;font-weight:600;margin-top:9px}.nm span:last-child{color:var(--mu);font-weight:500}",
    ...LOOKS.map(
      (l) =>
        `.${l.key}{--bg:${l.bg};--tx:${l.tx};--mu:${l.mu};--ac:${l.ac};--at:${l.at};--sf:${l.sf};--bd:${l.bd};--btn:${l.btn};--card:${l.card};--pic:${l.pic};--head:${l.head};--up:${l.up ? "uppercase" : "none"};--ls:${l.up ? ".02em" : "-.01em"};--bar:${l.bar};--barTx:${l.barTx}}`,
    ),
    // Still: Hearth until one is picked; the one picked after that.
    `.s1{opacity:1}.pick label[for=t1]{background:${PAPER};color:${INK};border-color:${PAPER}}`,
    `.wrap:has(.sr:checked) .s1{opacity:0}.wrap:has(.sr:checked) .pick label[for=t1]{background:none;color:${MIST};border-color:${SEAM}}`,
    ...LOOKS.map(
      (_, i) =>
        `#t${i}:checked~.shop .s${i}{opacity:1}#t${i}:checked~.pick label[for=t${i}]{background:${PAPER};color:${INK};border-color:${PAPER}}` +
        `#t${i}:focus-visible~.pick label[for=t${i}]{outline:2px solid ${PAPER};outline-offset:2px}`,
    ),
    ".s{transition:opacity .45s ease}",
    // Moving on by itself, from Hearth, until a visitor picks one.
    "@media (prefers-reduced-motion:no-preference){",
    // Each theme fades in over the one before (which stays whole beneath it), holds its turn, then gives way to the next.
    `@keyframes on{0%{opacity:0;z-index:2}${pct(0.4)}{opacity:1;z-index:2}${pct(EACH)}{opacity:1;z-index:1}${pct(EACH + 0.45)}{opacity:1;z-index:1}${pct(EACH + 0.46)}{opacity:0;z-index:1}100%{opacity:0;z-index:1}}`,
    `@keyframes lit{0%,${pct(EACH)}{background:${PAPER};color:${INK};border-color:${PAPER}}${pct(EACH + 0.01)},100%{background:transparent;color:${MIST};border-color:${SEAM}}}`,
    ...LOOKS.map((_, i) => {
      // From Hearth, already whole when the motion starts.
      const delay = ((i - 1 + n) % n) * EACH - 0.4;
      return `.go .s${i}{animation:on ${cycle}s linear ${delay.toFixed(1)}s infinite}.go .pick label[for=t${i}]{animation:lit ${cycle}s linear ${delay.toFixed(1)}s infinite}`;
    }),
    ".go .wrap:has(.sr:checked) .s,.go .wrap:has(.sr:checked) .pick label{animation:none}}",
    // A phone: the menu and the third product folded away.
    "@media (max-width:600px){.shop{aspect-ratio:4/5}.nav{display:none}.h{font-size:26px}.grid{grid-template-columns:1fr 1fr;padding:0 16px 16px;gap:10px}.c:nth-child(3){display:none}.bar,.hero{padding-left:16px;padding-right:16px}.center .cart{right:16px}}",
  ].join("");
  const radios = LOOKS.map((l, i) => `<input class="sr" type="radio" name="theme" id="t${i}" aria-label="${l.name}">`).join("");
  const labels = LOOKS.map((l, i) => `<label for="t${i}">${l.name}</label>`).join("");
  const products: [string, string, string][] = [
    ["Fjord", "Fjord", "€24"],
    ["Birch", "Bjørk", "€28"],
    ["Ember", "Glød", "€32"],
  ];
  const store = (l: (typeof LOOKS)[number], i: number) =>
    `<div class="s s${i} ${l.key}${l.center ? " center" : ""}">` +
    `<div class="bar"><span class="brand">Ember &amp; Oak</span><span class="nav">${say("Shop", "Butikk")}${say("About", "Om oss")}${say("Journal", "Journal")}</span>${say("Cart (0)", "Kurv (0)", "cart")}</div>` +
    `<div class="hero">${say("Candles poured by hand", "Lys støpt for hånd", "h", "div")}${say("Small batches of natural wax, made in Bergen.", "Små serier med naturlig voks, laget i Bergen.", "p", "div")}${say("Shop the collection", "Se kolleksjonen", "btn")}</div>` +
    `<div class="grid">${products.map(([en, nb, price]) => `<div class="c"><div class="pic"></div><div class="nm">${say(en, nb)}<span>${price}</span></div></div>`).join("")}</div></div>`;
  const body =
    `<div class="wrap">${radios}` +
    `<div class="pick">${say("See it in", "Se den i", "lead")}${labels}</div>` +
    `<div class="shop" ${label(
      "One storefront, a candle shop, with the same words and products in five themes in turn: Calm, Hearth, Signal, Fjord and Botanica. Only its colours, fonts, buttons and corners change.",
      "Én nettbutikk, en lysbutikk, med de samme tekstene og produktene i fem temaer etter tur: Calm, Hearth, Signal, Fjord og Botanica. Bare farger, skrifttyper, knapper og hjørner endres.",
    )}>${LOOKS.map(store).join("")}</div></div>`;
  return frameHtml(css, body);
}

const stage = () =>
  k.stage(
    [
      {
        id: id(),
        type: "html",
        title: L("One storefront re-dressed theme by theme, its words unchanged", "Én nettbutikk kledd om tema for tema, med de samme tekstene"),
        html: storefrontHtml(),
      },
    ],
    { className: "kf-reskin", wide: true },
  );

const list = () =>
  wideRow(id, {
    htmlId: "themes",
    head: [
      k.headline(L(`Every theme. ${quiet("Filter by your kind of store.")}`, `Alle temaene. ${quiet("Filtrer etter typen butikk.")}`)),
      k.under([
        // D286 and commerce.theme_prices (read 9 December 2026: one theme with prices, the rest free); stores not open are never charged.
        { text: L("Most are free.", "De fleste er gratis."), bold: true },
        {
          text: L(" A premium theme is paid once, when your store opens, and stays yours. Try any of them before then.", " Et premiumtema betales én gang, når butikken åpner, og er ditt for godt. Prøv hvilket som helst av dem før det."),
        },
      ]),
    ],
    // The platform row's list (D285, `themeStore` part `list`): every published theme as a card, with its filters; its own block id kept.
    blocks: [{ id: "f163c339-1843-46a7-aaeb-bd8b5ed8130e", type: "themeStore", part: "list" }],
  });

const changes = () =>
  k.band({
    title: L(`What a theme changes. ${quiet("And what it never touches.")}`, `Hva et tema endrer. ${quiet("Og hva det aldri rører.")}`),
    under: [{ text: L("Switch as often as you like.", "Bytt så ofte du vil.") }],
    facts: [
      // The platform row's words; `make_theme_live`: colours, fonts, header, footer and product page.
      { icon: "paintbrush", name: L("The look", "Utseendet"), line: L("Colours, fonts, buttons and sections, all at once.", "Farger, skrifttyper, knapper og seksjoner, alt på en gang.") },
      // `themeFeatures()` of its published version (D247): its own header, footer, product page.
      { icon: "store", name: L("Parts of its own", "Egne deler"), line: L("Some bring their own header, footer and product page.", "Noen har eget toppfelt, bunnfelt og egen produktside.") },
      // D276: presets as swatches in each look's colours; the sign-up's look step offers them too (D456).
      { icon: "sparkles", name: L("Presets", "Forhåndsvalg"), line: L("Each theme has looks to pick from, shown in their own colours.", "Hvert tema har utseender å velge mellom, vist i sine egne farger.") },
      // The platform row's words; `make_theme_live`: "the store's words, pages and products stay".
      { icon: "lock", name: L("Never your content", "Aldri innholdet ditt"), line: L("Your words, pictures, products and menus stay as they are.", "Tekstene, bildene, produktene og menyene blir som de er.") },
    ],
  });

const works = () =>
  k.worksWith({
    pairs: [
      // D43 (the page builder), Design settings (`design_look`'s named choices), D100 (a page's own CSS).
      {
        icon: "paintbrush",
        name: L("Page builder", "Sidebygger"),
        line: L("Change a theme's colours and fonts in Design settings, and any page by dragging.", "Endre et temas farger og skrifttyper i Designinnstillinger, og hvilken som helst side ved å dra."),
        href: "/page-builder",
        link: L("See the page builder", "Se sidebyggeren"),
      },
      // D456: the look is chosen at sign-up, with demo products.
      {
        icon: "rocket",
        name: L("Get started", "Kom i gang"),
        line: L("Pick a theme when you sign up, and your store starts dressed in it.", "Velg et tema når du registrerer deg, så starter butikken kledd i det."),
        href: "/get-started-fast",
        link: L("How to get started", "Slik kommer du i gang"),
      },
    ],
    // `design_look` (a look made from the brand, added to the library, not live) and `make_theme_live` (needs the owner's approval).
    ai: L("Ask it for a look made from your brand. Visitors see nothing until you say yes.", "Be den om et utseende laget ut fra merkevaren din. Besøkende ser ingenting før du sier ja."),
  });

const questions = () =>
  k.questions({
    items: [
      {
        q: L("Do I lose anything when I switch?", "Mister jeg noe når jeg bytter?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          // `make_theme_live`: the theme it replaces is kept in the library.
          { text: L(" Your words, pictures, products and menus stay, and the theme you had stays in your library.", " Tekstene, bildene, produktene og menyene blir, og temaet du hadde, blir liggende i biblioteket.") },
        ],
      },
      {
        q: L("What does a premium theme cost?", "Hva koster et premiumtema?"),
        a: [
          { text: L("Its card shows the price.", "Prisen står på kortet."), bold: true },
          // D286: paid once and kept; charged when the store opens; stores not open are never charged.
          { text: L(" You pay once, when your store opens, and keep it. Before that, trying it costs nothing.", " Du betaler én gang, når butikken åpner, og beholder det. Før det koster det ingenting å prøve det.") },
        ],
      },
      {
        q: L("Can I see a theme on my own store first?", "Kan jeg se et tema på min egen butikk først?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          // `try_theme`: an installed theme seen on the store's own pages before it goes live, and customised there.
          { text: L(" Try it on your own pages and change it before anyone sees it.", " Prøv det på dine egne sider og endre det før noen ser det.") },
        ],
      },
    ],
  });

const end = () =>
  k.end({
    title: L("Find your look.", "Finn ditt utseende."),
    lead: [
      { text: L("Pick a theme when you sign up.", "Velg et tema når du registrerer deg."), bold: true },
      // TRIAL_DAYS (D420), `selfServe.intro`.
      { text: L(" Change it whenever you like. Flow is free for 14 days.", " Bytt når du vil. Flow er gratis i 14 dager.") },
    ],
  });

export const PAGE_CSS = inkCss();

function build() {
  return inkPageDoc({
    title: L("Themes", "Temaer"),
    // The platform row's address (`theme-store`), which leads to its place, `/themes`.
    slug: "theme-store",
    seo: {
      title: L("Themes: Kaizena Flow", "Temaer: Kaizena Flow"),
      description: L(
        "Store themes for Kaizena Flow. Change your store's look in one press: your words, pictures and products stay as they are.",
        "Temaer for Kaizena Flow. Endre utseendet på butikken med ett trykk: tekstene, bildene og produktene blir som de er.",
      ),
    },
    rows: [hero(), stage(), list(), changes(), works(), questions(), end()],
    css: PAGE_CSS,
    // The platform row's picture and its words.
    thumbnail: {
      url: "https://ybsozesfuxuitoacntfo.supabase.co/storage/v1/object/public/product-media/platform/9bb151bb-86ec-4940-ae4e-1b0f77a83f93.webp",
      width: 942,
      height: 628,
      alt: L(
        "Screenshot of a Themes page showing filter buttons and three theme preview cards labeled Calm, Hearth, and Signal.",
        "Skjermbilde av Temaer-siden med filterknapper og tre forhåndsvisningskort for temaene Calm, Hearth og Signal.",
      ),
    },
  });
}

export const themesPage = () => k.bilingual(build);

inkChecks("themes", themesPage, { sameInNb: 0 });

it("keeps the platform row's theme list and links only to final addresses", () => {
  const page = JSON.stringify(themesPage());
  expect(page).toContain('"id":"f163c339-1843-46a7-aaeb-bd8b5ed8130e","type":"themeStore","part":"list"');
  expect(page).not.toContain("/theme-store\"");
  expect(page).not.toContain("themes.kaizenaflow.com");
});

it("re-dresses the storefront only with motion allowed, and lets a visitor pick a theme without it", () => {
  const html = storefrontHtml();
  expect(html).toContain("@media (prefers-reduced-motion:no-preference){");
  expect(html.match(/type="radio"/g)).toHaveLength(LOOKS.length);
  expect(html.length).toBeLessThan(50_000);
});
