// Get started (`/get-started-fast`), made again in ink on 9 December 2026 from the approved site map (docs/site-pages/site-map.md, *The
// pages*: "Rewrite; Domains and the Dream Factory join. Three ways in: build it yourself, let the AI build the first version, or have it
// moved; your own domain; 14 days free. Touch: three roads that end in one *Your store is ready* screen"). `/domains` redirects to
// `#domains` here and `/dream-factory` to this page (site-map.md, *Redirects*), so the domains row carries `htmlId: "domains"`.
//
// The live page (706 words) said "Kaizena Flow is in a private beta: you ask, and we set up your store" twice. That is no longer true:
// self-serve sign-up is on in production (`platform_settings.self_serve_signup`, read 9 December 2026; D359) and makes the store at once,
// free for 14 days and private until it is opened (`selfServe.intro`, src/lib/messages/platform-en.ts; `TRIAL_DAYS`, D420). Its twelve-line
// *Step by step* list mixed the beta with the Dream Factory; here each thing is said once. Its one moment is an HTML component: three roads
// (a look picked, a description typed, a move filling) that meet in one drawn *Your store is ready* screen (still, at its end, without motion).
//
// Held back: a setup guide as its own thing (Home's path to the first sale is the guide now, D937, D939), how many own domains a plan has
// (Pricing says it), and the endings that cannot be bought here (.no, .se, .de and the other country endings: docs/domains.md 1; the search
// only offers what it can sell).
import { expect, it } from "vitest";

import { GRAPHITE, INDIGO, PAPER, SAFFRON, SEAM, STONE, frameHtml, label, say, wideRow } from "./batch-b-kit";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet } from "./ink-rows";

const k = inkSite("get-started-fast");
const { L, id } = k;

/** The try (src/app/admin/try, D43 step 7): the builder on a private store, no account. */
const TRY = "/admin/try";

const hero = () =>
  k.hero({
    title: L(`Get started. ${quiet("Three ways in, one store.")}`, `Kom i gang. ${quiet("Tre veier inn, én butikk.")}`),
    lead: [
      // The three ways: the look step (D456), the Dream Factory (D409), moving in (D445, D384).
      { text: L("Build it yourself, let the AI build the first version, or have your old shop moved.", "Bygg den selv, la KI-en bygge første versjon, eller få den gamle butikken flyttet."), bold: true },
      // `selfServe.intro` (src/lib/messages/platform-en.ts), `TRIAL_DAYS` 14 (D420).
      { text: L(" Free for 14 days, and private until you open it.", " Gratis i 14 dager, og privat til du åpner den.") },
    ],
    // site-map.md, *The header*: "Try the builder, no account needed" (`/admin/try`).
    link: { text: L("Try the builder, no account needed", "Prøv byggeren, uten konto"), href: TRY },
  });

// The looks in the first road are three real presets, in their own light colours (commerce.design_presets, read 9 December 2026).
const LOOKS = [
  { name: "Calm", bg: "#ffffff", text: "#171717", accent: "#171717", border: "#e5e5e5", r: "999px", serif: false },
  { name: "Hearth", bg: "#faf6ef", text: "#2b2118", accent: "#a84a26", border: "#e2d5c1", r: "6px", serif: true },
  { name: "Fjord", bg: "#f7fafc", text: "#0f1f2e", accent: "#0f5c8c", border: "#cfdbe6", r: "6px", serif: false },
];

export function roadsHtml(): string {
  const css = [
    ".roads{max-width:1040px;margin:0 auto}",
    ".lanes{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}",
    `.lane{background:${GRAPHITE};border:1px solid ${SEAM};border-radius:14px;padding:18px 18px 20px;display:flex;flex-direction:column;gap:12px}`,
    `.tag{font-size:12.5px;font-weight:600;color:${STONE}}.ttl{font-size:19px;font-weight:600;line-height:1.2}`,
    // The first road: three looks, one picked.
    ".looks{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}",
    ".lk{border-radius:8px;padding:8px 8px 9px;border:1px solid;position:relative;outline:2px solid transparent;outline-offset:2px}",
    ".lk i{display:block;height:5px;width:60%;border-radius:3px;margin-bottom:6px;opacity:.85}.lk b{display:block;height:9px;width:40%;margin-top:6px}",
    ".lk small{font-size:11px;font-weight:600}",
    `.lk.on{outline-color:${PAPER}}`,
    // The second road: a description typed, its Indigo button.
    `.box{border:1px solid ${SEAM};border-radius:10px;padding:10px 12px;background:#101117;font-size:14.5px;color:${PAPER};min-height:42px;white-space:nowrap;overflow:hidden}`,
    ".typed{display:inline-block;vertical-align:bottom;white-space:nowrap;overflow:hidden;max-width:22em}",
    `.caret{display:inline-block;width:1.5px;height:1.05em;background:${INDIGO};vertical-align:-2px;margin-left:1px}`,
    `.ai{align-self:flex-start;font-size:12.5px;font-weight:600;color:#0c0d12;background:${INDIGO};border-radius:999px;padding:5px 11px}`,
    // The third road: a move filling.
    `.bar{height:6px;border-radius:999px;background:${SEAM};overflow:hidden}.fill{display:block;height:100%;width:100%;background:${PAPER};transform-origin:left}`,
    ".moved{font-size:13px;line-height:1.5}",
    `.keep{align-self:flex-start;font-size:12.5px;color:${PAPER};border:1px solid ${SEAM};border-radius:999px;padding:4px 10px}`,
    // Where they meet.
    ".join{position:relative;height:72px}svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}",
    `.wire{fill:none;stroke:#4a4d5c;stroke-width:1.25;vector-effect:non-scaling-stroke}`,
    `.run{fill:none;stroke:${INDIGO};stroke-width:2.5;stroke-linecap:round;vector-effect:non-scaling-stroke;stroke-dasharray:.2 2;stroke-dashoffset:.2;opacity:0}`,
    `.store{max-width:520px;margin:0 auto;background:${GRAPHITE};border:1px solid ${SEAM};border-radius:16px;padding:24px 26px;text-align:center;box-shadow:0 40px 80px -24px rgba(5,6,9,.7)}`,
    `.big{font-size:28px;font-weight:600;line-height:1.15;margin:6px 0 10px}`,
    ".chips{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-bottom:18px}",
    `.chip{font-size:13px;color:${PAPER};border:1px solid ${SEAM};border-radius:999px;padding:4px 11px}`,
    `.open{display:inline-block;font-size:14px;font-weight:600;color:${SAFFRON};border:1.5px solid ${SAFFRON};border-radius:999px;padding:8px 18px}`,
    `.rail{display:none;width:1px;height:28px;background:${SEAM};margin:0 auto}`,
    "@media (max-width:760px){.lanes{grid-template-columns:1fr;max-width:420px;margin:0 auto;gap:12px}.join{display:none}.rail{display:block}.big{font-size:24px}.store{padding:20px}}",
    "@media (prefers-reduced-motion:no-preference){",
    ".ready .lk.on{outline-color:transparent}.ready .typed{max-width:0}.ready .fill{transform:scaleX(0)}.ready .ai{opacity:0}",
    ".ready .store{opacity:.25;transform:translateY(10px)}.ready .open{box-shadow:none}",
    // The look picked, the words typed, the move filled; then the three runs meet and the store is ready.
    ".go .lk.on{transition:outline-color .3s ease 1s;outline-color:#f3f2ee}",
    ".go .typed{transition:max-width 2s steps(28) .5s;max-width:22em}.go .caret{animation:blink .9s steps(1) 4}",
    "@keyframes blink{50%{opacity:0}}",
    ".go .ai{transition:opacity .4s ease 2.6s;opacity:1}",
    ".go .fill{transition:transform 2.4s cubic-bezier(.4,0,.3,1) .5s;transform:scaleX(1)}",
    ".go .run{animation:run 1s cubic-bezier(.45,0,.2,1) var(--r) both}",
    "@keyframes run{0%{opacity:1;stroke-dashoffset:.2}85%{opacity:1}100%{opacity:0;stroke-dashoffset:-1}}",
    ".go .store{transition:opacity .6s ease 3.7s,transform .6s cubic-bezier(.2,.7,.2,1) 3.7s;opacity:1;transform:none}",
    `.go .open{transition:box-shadow .6s ease 4.3s;box-shadow:0 0 0 6px rgba(255,195,92,.12)}}`,
  ].join("");
  const looks = LOOKS.map(
    (l, i) =>
      `<div class="lk${i === 1 ? " on" : ""}" style="background:${l.bg};border-color:${l.border};color:${l.text}">` +
      `<i style="background:${l.text}"></i><small style="font-family:${l.serif ? "Georgia,serif" : "inherit"}">${l.name}</small>` +
      `<b style="background:${l.accent};border-radius:${l.r}"></b></div>`,
  ).join("");
  const wires = [100, 300, 500]
    .map((x, i) => {
      const d = x === 300 ? "M300 0 L300 100" : `M${x} 0 C${x} 60, 300 40, 300 100`;
      return `<path class="wire" pathLength="1" d="${d}"/><path class="run" pathLength="1" d="${d}" style="--r:${(3 + i * 0.12).toFixed(2)}s"/>`;
    })
    .join("");
  const body =
    `<div class="roads" ${label(
      "Three ways to a store on Kaizena Flow: picking a look, describing the store for the AI to build, and moving a shop from Shopify. All three end on the same screen: your store is ready, private until you open it and free for 14 days.",
      "Tre veier til en butikk på Kaizena Flow: velge et utseende, beskrive butikken så KI-en bygger den, og flytte en butikk fra Shopify. Alle tre ender på samme skjerm: butikken din er klar, privat til du åpner den og gratis i 14 dager.",
    )}>` +
    `<div class="lanes">` +
    `<div class="lane">${say("Build it yourself", "Bygg den selv", "tag")}${say("Pick a look", "Velg et utseende", "d ttl", "div")}<div class="looks">${looks}</div></div>` +
    `<div class="lane">${say("Let the AI build it", "La KI-en bygge den", "tag")}${say("Describe your store", "Beskriv butikken din", "d ttl", "div")}` +
    `<div class="box"><span class="typed">${say("Handmade candles from Bergen", "Håndlagde lys fra Bergen")}</span><span class="caret"></span></div>` +
    `${say("Building your first version", "Bygger første versjon", "ai")}</div>` +
    `<div class="lane">${say("Have it moved", "Få den flyttet", "tag")}${say("From Shopify", "Fra Shopify", "d ttl", "div")}` +
    `<div class="bar"><span class="fill"></span></div>${say("Products, customers, past orders and old links", "Produkter, kunder, tidligere ordrer og gamle lenker", "moved", "div")}` +
    `${say("Your old shop keeps selling", "Den gamle butikken selger videre", "keep")}</div>` +
    `</div>` +
    `<div class="join"><svg viewBox="0 0 600 100" preserveAspectRatio="none" aria-hidden="true">${wires}</svg></div><div class="rail"></div>` +
    `<div class="store">${say("All three end here", "Alle tre ender her", "tag")}${say("Your store is ready", "Butikken din er klar", "d big", "div")}` +
    `<div class="chips">${say("Private until you open it", "Privat til du åpner den", "chip")}${say("Free for 14 days", "Gratis i 14 dager", "chip")}</div>` +
    `${say("Open my store", "Åpne butikken min", "open")}</div></div>`;
  return frameHtml(css, body);
}

const stage = () =>
  k.stage(
    [
      {
        id: id(),
        type: "html",
        title: L("Three ways in that end on one screen: your store is ready", "Tre veier inn som ender på én skjerm: butikken din er klar"),
        html: roadsHtml(),
      },
    ],
    { className: "kf-roads", wide: true },
  );

const ways = () =>
  k.list({
    title: L(`Three ways in. ${quiet("Each ends in the same place.")}`, `Tre veier inn. ${quiet("Alle ender på samme sted.")}`),
    under: [
      { text: L("A store that is yours, ready to open when you are.", "En butikk som er din, klar til å åpne når du er."), bold: true },
      // `/sign-up` asks for the store, its look and you (D456); the Dream Factory is a tick on the same form (D409).
      { text: L(" Each starts on the same short sign-up.", " Alle starter med den samme korte registreringen.") },
    ],
    items: [
      // D456 (sign-up's look step: a theme and its presets); demo content and *Remove demo content* on Home (`removeDemoContent()`).
      {
        icon: "paintbrush",
        name: L("Build it yourself", "Bygg den selv"),
        line: L(
          "Pick a look when you sign up. Your store comes with demo products and pages to try, removed in one press when yours are in.",
          "Velg et utseende når du registrerer deg. Butikken kommer med demoprodukter og sider å prøve, fjernet med ett trykk når dine er på plass.",
        ),
        href: "/themes",
        link: L("See the themes", "Se temaene"),
      },
      // D409 and D422: *Build my store with AI* at sign-up (`selfServe.dream`, `dreamHint`); stage 1 ends on the owner's yes to the look,
      // business details are asked in stage 2, and `open_store` is never a step's tool.
      {
        icon: "sparkles",
        name: L("Let the AI build it", "La KI-en bygge den"),
        line: L(
          "Describe what you sell. It sets up your products, pages, brand and legal pages while the store is private. You say yes to its look, and you open the store yourself.",
          "Beskriv hva du selger. Den setter opp produktene, sidene, merkevaren og de juridiske sidene mens butikken er privat. Du sier ja til utseendet, og du åpner butikken selv.",
        ),
        href: "/store-manager",
        link: L("How the AI manager works", "Slik jobber KI-sjefen"),
      },
      // D445 (Shopify: connect, copy, then move; it sells as before until then) and D384 (WooCommerce: products, customers, past orders,
      // old links as redirects).
      {
        icon: "truck",
        name: L("Have it moved", "Få den flyttet"),
        line: L(
          "From Shopify or WooCommerce, with your products, customers, past orders and old links. Your old shop keeps selling until you move.",
          "Fra Shopify eller WooCommerce, med produktene, kundene, de tidligere ordrene og de gamle lenkene. Den gamle butikken selger videre til du flytter.",
        ),
        href: "/move-your-store",
        link: L("Move your store", "Flytt butikken din"),
      },
    ],
  });

const next = () =>
  k.band({
    title: L(`Then, at your pace. ${quiet("Nothing opens without you.")}`, `Deretter, i ditt tempo. ${quiet("Ingenting åpner uten deg.")}`),
    under: [{ text: L("The same steps follow whichever way you came in.", "De samme stegene følger, uansett hvilken vei du kom inn.") }],
    facts: [
      // `selfServe.intro` (private until opened); test payments while checkout is on in test mode (D941).
      { icon: "lock", name: L("Private first", "Privat først"), line: L("Try everything with demo products and test payments. Shoppers see nothing yet.", "Prøv alt med demoprodukter og testbetalinger. Kundene ser ingenting ennå.") },
      // D937, D939: Home shows the way to opening; `setupPath()`: the wizard's steps, opening, delivery prices, real payments, the plan.
      {
        icon: "listChecks",
        name: L("One step at a time", "Ett steg om gangen"),
        line: L("Home shows the next step: your details, opening, delivery prices, real payments and your plan.", "Hjem viser neste steg: opplysningene dine, åpning, fraktpriser, ekte betalinger og planen din."),
      },
      // D308 (`src/lib/setup-tools.ts`: `set_countries`, `set_languages`, `set_currencies`, `set_flat_shipping`; `setupStatus()`).
      {
        icon: "messageCircle",
        name: L("Set up by asking", "Sett opp ved å spørre"),
        line: L("Ask the AI manager to add your countries, languages and shipping, or what is left before you open.", "Be KI-sjefen legge til land, språk og frakt, eller spør hva som gjenstår før du åpner."),
      },
      // `open_store`: opening always waits for the owner's yes (setup-tools.ts); D420: a plan chosen during the trial is free until it ends.
      {
        icon: "rocket",
        name: L("You open it", "Du åpner den"),
        line: L("Opening always waits for your yes. A plan chosen during the 14 days is free until they end.", "Åpningen venter alltid på ditt ja. En plan du velger i løpet av de 14 dagene, er gratis til de er over."),
      },
    ],
  });

const domains = () =>
  wideRow(id, {
    htmlId: "domains",
    graphite: false,
    head: [
      k.headline(L(`Your own address. ${quiet("Find it here.")}`, `Din egen adresse. ${quiet("Finn den her.")}`)),
      k.under([
        // docs/domains.md 17: buying (generic endings), connecting a domain you have (P8), DNS changed by the AI manager only on the owner's
        // yes (`change_dns`, `buy_domain` in `NEVER_AUTOMATIC`), and moving away made easy (phase 4).
        { text: L("Buy a name with your store, or bring one you have.", "Kjøp et navn sammen med butikken, eller ta med et du har."), bold: true },
        {
          text: L(
            " The AI manager sets up its records when you say yes, and you can take your domain with you whenever you like.",
            " KI-sjefen setter opp oppføringene når du sier ja, og du kan ta med deg domenet når du vil.",
          ),
        },
      ]),
    ],
    blocks: [
      // The domain search (D315, docs/domains.md 16): the admin's own search and prices, in NOK on the Norwegian page and EUR otherwise; each
      // free name goes to sign-up with the name kept (`?domain=`).
      {
        id: id(),
        type: "domainSearch",
        placeholder: L("yourstore", "dinbutikk"),
        buttonLabel: L("Search", "Søk"),
        ctaLabel: L("Start with this name", "Start med dette navnet"),
        ctaHref: "/sign-up",
      },
    ],
  });

const questions = () =>
  k.questions({
    items: [
      {
        q: L("How do I get a store?", "Hvordan får jeg en butikk?"),
        a: [
          { text: L("Sign up, and it is made at once.", "Registrer deg, så lages den med en gang."), bold: true },
          // D359: self-serve sign-up, on in production; the store is made when the owner presses the button in the email.
          { text: L(" Confirm your email address, and your store is ready to try.", " Bekreft e-postadressen din, så er butikken klar til å prøves.") },
        ],
      },
      {
        q: L("What happens after the 14 days?", "Hva skjer etter de 14 dagene?"),
        a: [
          { text: L("Choose a plan to keep selling.", "Velg en plan for å fortsette å selge."), bold: true },
          // D420: a store open without a plan when the trial ends is made private, and public again once a plan starts.
          { text: L(" Without one, an open store goes private until you choose; nothing in it is lost.", " Uten en plan blir en åpen butikk privat til du velger; ingenting i den går tapt.") },
        ],
      },
      {
        q: L("Do I need to know how to build websites?", "Må jeg kunne lage nettsider?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          // D43: the page builder shows the page as shoppers see it; the Dream Factory drafts the pages (D409).
          { text: L(" Start from a look, or let the AI draft your pages, and change anything as your customers will see it.", " Start fra et utseende, eller la KI-en lage utkast til sidene, og endre hva som helst slik kundene vil se det.") },
        ],
      },
      {
        q: L("Can I use a domain I already have?", "Kan jeg bruke et domene jeg allerede har?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          // P8 (Settings → Domains, `store_domains`), D313 (a domain per language or country), docs/domains.md 6 (*Bring a domain here*).
          { text: L(" Connect it under Settings, Domains, or give each language or country a domain of its own.", " Koble det til under Innstillinger, Domener, eller gi hvert språk eller land sitt eget domene.") },
        ],
      },
    ],
  });

const end = () =>
  k.end({
    title: L("Start your store today.", "Start butikken din i dag."),
    lead: [
      { text: L("Pick a way in. You can change your mind later.", "Velg en vei inn. Du kan ombestemme deg senere."), bold: true },
      // TRIAL_DAYS (D420), `selfServe.intro`.
      { text: L(" Free for 14 days, private until you open it.", " Gratis i 14 dager, privat til du åpner den.") },
    ],
  });

export const PAGE_CSS = inkCss();

function build() {
  return inkPageDoc({
    title: L("Get started", "Kom i gang"),
    slug: "get-started-fast",
    seo: {
      title: L("Get started with Kaizena Flow", "Kom i gang med Kaizena Flow"),
      description: L(
        "Build your store yourself, let the AI build the first version, or move from Shopify or WooCommerce. Free for 14 days.",
        "Bygg butikken selv, la KI-en bygge første versjon, eller flytt fra Shopify eller WooCommerce. Gratis i 14 dager.",
      ),
    },
    rows: [hero(), stage(), ways(), next(), domains(), questions(), end()],
    css: PAGE_CSS,
  });
}

export const getStartedFastPage = () => k.bilingual(build);

inkChecks("get-started-fast", getStartedFastPage, { sameInNb: 0 });

it("keeps the domains row's anchor and says the trial, never a private beta", () => {
  const page = JSON.stringify(getStartedFastPage());
  expect(page).toContain('"htmlId":"domains"');
  expect(page).toContain('"type":"domainSearch"');
  expect(page.toLowerCase()).not.toMatch(/private beta|\bbeta\b/);
  expect(page).not.toContain("/dream-factory");
  expect(page).not.toContain("/theme-store");
});

it("meets on Your store is ready only with motion allowed, and ends there without it", () => {
  const html = roadsHtml();
  expect(html).toContain("@media (prefers-reduced-motion:no-preference){");
  expect(html).toContain("Your store is ready");
  expect(html.length).toBeLessThan(50_000);
});
