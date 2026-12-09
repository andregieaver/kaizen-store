// Deals and contracts (`/deals`, *Deals and contracts* in the header's Run column), made again in ink on 9 December 2026 from the site map
// (docs/site-pages/site-map.md, *The pages*): leads, deals on a board, activities, sales reports and contracts signed online.
// `/deals-contracts` (which redirects here at Part 3) joins it.
//
// What changed: the draft of 20 November (standalone-products.test.ts, `DEALS`) was the feature pages' sand template. This page shows a
// deal closing instead. Its one signature touch: on the board, a deal waiting in *Contract sent* slides to *Won* as its contract is signed,
// then the contract unfolds under it, signed by both and sealed (docs/contracts.md 4: sending moves the deal to the contract stage, the last
// signature wins it). It plays once as the window comes into view (the builder's waypoint, `data-fx-in`), never with reduced motion; the
// page reads fully without it, the card already in *Won*.
//
// Its main action is the sign-up for extensions with Deals ticked (`/sign-up/extensions?with=deals`): Deals and contracts is sold on its own
// (docs/extensions.md 7, `commerce.extensions.standalone` true, STANDALONE_SIGNUP_OPEN), and a workspace made there starts with the `sales`
// feature on (migration `20261120072737_workspace_features.sql`). The words stay *Get Started with Flow*, as every page's. Held back: BankID
// and other national IDs (docs/contracts.md 5, level 2, kept as *coming*), Find companies (D893, Kaizena Flow's own store only). In a store
// (not a workspace) Deals is offered to pilot stores while `platform_settings.sales_open` is off (D464, `featureOffered()`): the page claims
// nothing about every store having it.
import { expect, it } from "vitest";

import { INDIGO, SEAM } from "./ink";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet, type Item } from "./ink-rows";

const k = inkSite("deals");
const { L } = k;

/** The sign-up for extensions with Deals ticked (src/components/platform-routes/sign-up-extensions.tsx, `?with=`). */
const SIGN_UP = { href: "/sign-up/extensions?with=deals" };

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero. Deals on a board (D464), leads (D475), contracts signed online with a code by email (docs/contracts.md 5, step 3), the deal won
// by the last signature (4); no store needed (docs/extensions.md 7), 14 days free (EXTENSION_TRIAL_DAYS).
const hero = () =>
  k.hero({
    title: L(`From first talk to signed. ${quiet("On one board.")}`, `Fra første prat til signert. ${quiet("På én tavle.")}`),
    lead: [
      { text: L("Leads, deals and contracts signed online.", "Leads, avtaler og kontrakter signert på nett."), bold: true },
      {
        text: L(
          " Your customer signs with a code sent to their email, and the deal is won the moment they do. No online store needed, and 14 days free.",
          " Kunden signerer med en kode sendt til e-posten sin, og avtalen er vunnet i det øyeblikket. Du trenger ingen nettbutikk, og de første 14 dagene er gratis.",
        ),
      },
    ],
    action: SIGN_UP,
    link: { text: L("Already on Flow? Add it to your account", "Bruker du Flow allerede? Legg den til kontoen din"), href: "/admin/account/extensions" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch. The board (DealBoard) in the first pipeline's words (*Sales*, its starter stages *New* and *Talking*, the
// deals catalogue `stageNames`), a stage marked *Sent contracts go here* (docs/contracts.md step 4) and *Won*; the title's note is the
// catalogue's own *Won when its contract was signed.* The contract under it: sent, the store's signer in the admin, the customer with a
// code from her email, the signed PDF sealed and emailed to every signer (docs/contracts.md step 3). The board's columns are four lists side by
// side (the page's CSS), as the app preview's own board cannot be translated (its cards' keys run past 120 characters, `translations`). The
// names are an illustration (D916).
const stage = () =>
  k.stage(
    [
      k.win({
        bar: L("Deals", "Avtaler"),
        side: [L("Deals", "Avtaler"), L("Contracts", "Kontrakter"), L("Leads", "Leads"), L("Activities", "Aktiviteter"), L("Sales reports", "Salgsrapporter")],
        parts: [
          { kind: "title", title: L("Sales", "Salg"), aside: L("Won when its contract was signed", "Vunnet da kontrakten ble signert"), asideTone: "accent", asidePill: true },
          ...[
            { name: L("New", "Ny"), deals: [L("Café Nord", "Café Nord"), L("Fjord Hotel", "Fjord Hotel")] },
            { name: L("Talking", "I samtale"), deals: [L("Lunde AS", "Lunde AS")] },
            { name: L("Contract sent", "Kontrakt sendt"), deals: [] },
            { name: L("Won", "Vunnet"), deals: [L("Berg Keramikk", "Berg Keramikk")] },
          ].map((c) => ({ kind: "rows", title: c.name, half: true, boxed: true, items: c.deals.map((text) => ({ text, tone: "neutral" })) })),
          {
            kind: "rows",
            icon: "clipboardList",
            title: L("Contract: new website", "Kontrakt: nytt nettsted"),
            items: [
              { text: L("Sent for signing", "Sendt til signering"), tone: "accent" },
              { text: L("Signed by you in the admin", "Signert av deg i administrasjonen"), tone: "accent" },
              { text: L("Signed by Maria Berg with a code from her email", "Signert av Maria Berg med en kode fra e-posten hennes"), tone: "accent" },
              { text: L("Sealed PDF emailed to you both", "Forseglet PDF sendt til dere begge"), tone: "accent" },
            ],
          },
        ],
        alt: L(
          "A deal board in Kaizena Flow: the deal for a new website moves from Contract sent to Won as its contract is signed by both sides and sealed.",
          "En tavle med avtaler i Kaizena Flow: avtalen om et nytt nettsted flyttes fra Kontrakt sendt til Vunnet idet kontrakten signeres av begge parter og forsegles.",
        ),
        extra: { motion: { enter: { effect: "fade", trigger: "view", speed: "fast" }, scroll: { effect: "scale-down", intensity: "subtle" } } },
      }),
    ],
    { className: "kf-deals" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. From a lead to a deal: the leads inbox (D475: quote requests, questions and forms, chats, new subscribers; a deal in one press,
// `makeLeadDeal()`), pipelines (D464: up to 20, MAX_PIPELINES, each with up to 12 stages, a chance of winning per stage, a lost reason; the
// value from what is linked, `dealValue()`), activities (D468: a call, a meeting or a task, *Today*, a notice on their devices when a timed
// one is due), filed email (D476: from a team member's address, onto people the store knows), sales reports (D520: the forecast weighted by
// each stage's chance, how deals move between stages, by person, the time to win).
const FLOW = (): Item[] => [
  {
    icon: "bell",
    name: L("Leads in one list", "Leads i én liste"),
    line: L("Quote requests, questions, chats and new subscribers wait in one place. One press makes a deal.", "Tilbudsforespørsler, spørsmål, chatter og nye abonnenter venter på ett sted. Ett trykk gjør det til en avtale."),
  },
  {
    icon: "briefcase",
    name: L("Deals on a board", "Avtaler på en tavle"),
    line: L(
      "Pipelines with your own stages and each stage's chance of winning. A linked order, quote or assignment gives the deal its value.",
      "Salgsløp med dine egne trinn og sjansen for å vinne i hvert trinn. En koblet bestilling, et tilbud eller et oppdrag gir avtalen verdien.",
    ),
  },
  {
    icon: "calendar",
    name: L("Activities", "Aktiviteter"),
    line: L("Calls, meetings and tasks on a Today list, with a notice on your phone when one is due.", "Samtaler, møter og oppgaver på en liste for i dag, med et varsel på telefonen når noe skal gjøres."),
  },
  {
    icon: "mail",
    name: L("Email filed where it belongs", "E-post arkivert der den hører hjemme"),
    line: L("Copy your sales emails to one address, and they land on the customer's timeline.", "Send en kopi av salgs-e-postene til én adresse, så havner de på kundens tidslinje."),
  },
  {
    icon: "activity",
    name: L("Sales reports", "Salgsrapporter"),
    line: L("A forecast weighted by each stage's chance, how deals move from stage to stage, and the time to win.", "En prognose vektet etter sjansen i hvert trinn, hvordan avtaler flytter seg mellom trinn, og tiden det tar å vinne."),
  },
];

const flow = () =>
  k.list({
    title: L(`Nobody forgotten. ${quiet("Every deal in view.")}`, `Ingen glemt. ${quiet("Hver avtale synlig.")}`),
    under: [
      { text: L("Everyone who asks becomes a lead.", "Alle som spør, blir en lead."), bold: true },
      { text: L(" Every lead can become a deal, and every deal shows its next step.", " Hver lead kan bli en avtale, og hver avtale viser neste steg.") },
    ],
    items: FLOW(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. Contracts (D695, docs/contracts.md): templates in Norwegian bokmål and English filled from the deal, its quote and the business
// details (1, 3); signing with a six-digit code by email, the name typed, *I have read and agree* (5); the signed PDF with its signing record,
// sealed (PAdES) and emailed to every signer (5, step 3); reminders after three days by default, three times at most, and an expiry (step 3).
// A simple electronic signature (eIDAS art. 3(10)); BankID is level 2, not built: *coming*.
const CONTRACTS = (): Item[] => [
  {
    icon: "book",
    name: L("Filled in for you", "Fylt ut for deg"),
    line: L("Start from a template in Norwegian or English. The customer, the quote's lines and your details fill in from the deal.", "Start fra en mal på norsk eller engelsk. Kunden, linjene i tilbudet og dine opplysninger fylles ut fra avtalen."),
  },
  {
    icon: "lock",
    name: L("Signed with a code", "Signert med en kode"),
    line: L("Your customer proves their email with a code, types their name and signs. No account needed.", "Kunden bekrefter e-posten sin med en kode, skriver navnet sitt og signerer. Ingen konto trengs."),
  },
  {
    icon: "shieldCheck",
    name: L("Sealed when done", "Forseglet når den er ferdig"),
    line: L("The signed PDF carries a record of who signed and when, sealed so any change shows.", "Den signerte PDF-en har en oversikt over hvem som signerte og når, forseglet så enhver endring synes."),
  },
  {
    icon: "clock",
    name: L("Reminders for you", "Påminnelser for deg"),
    line: L("A signer who waits is reminded after three days, at most three times, until the contract expires.", "Den som venter med å signere, får en påminnelse etter tre dager, høyst tre ganger, til kontrakten utløper."),
  },
];

const contracts = () =>
  k.band({
    title: L(`Contracts signed online. ${quiet("No printer, no post.")}`, `Kontrakter signert på nett. ${quiet("Ingen skriver, ingen post.")}`),
    under: [
      { text: L("A simple electronic signature, on your own page in your look.", "En enkel elektronisk signatur, på din egen side med ditt utseende."), bold: true },
      { text: L(" Signing with BankID is coming.", " Signering med BankID kommer.") },
    ],
    facts: CONTRACTS(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Works with: Projects (a won deal starts its project with one press, from a template if chosen, P8.3b; next steps are tasks, D910),
// Work and Books (a Work assignment linked to a deal, an issued invoice wins it, D464 `deal_win()`), Customers and CRM (each deal and
// contract on the timeline, D462, docs/contracts.md step 4). The AI manager: `list_deals`, `move_deal`, `log_activity`,
// `make_deal_from_lead`, `draft_contract`, `remind_contract_signer` (the owner's yes); it never sends a contract (step 4).
const works = () =>
  k.worksWith({
    pairs: [
      {
        icon: "listChecks",
        name: L("Projects", "Prosjekter"),
        line: L("Once a deal is won, start its project with one press, from a template if you like.", "Når en avtale er vunnet, starter du prosjektet med ett trykk, fra en mal om du vil."),
        href: "/projects",
        link: L("See Projects", "Se Prosjekter"),
      },
      {
        icon: "clock",
        name: L("Work and Books", "Work og regnskap"),
        line: L("Link an assignment to the deal. The first invoice you issue for it wins the deal.", "Koble et oppdrag til avtalen. Den første fakturaen du utsteder for det, vinner avtalen."),
        href: "/work",
        link: L("See Work and Books", "Se Work og regnskap"),
      },
      {
        icon: "users",
        name: L("Customers and CRM", "Kunder og CRM"),
        line: L("Every deal and contract is on the customer's timeline, beside their orders and chats.", "Hver avtale og kontrakt ligger på kundens tidslinje, ved siden av bestillinger og chatter."),
        href: "/crm",
        link: L("See customers and CRM", "Se kunder og CRM"),
      },
    ],
    ai: L(
      "It moves deals, logs activities, turns leads into deals and drafts contracts. Sending a contract is always yours.",
      "Den flytter avtaler, fører aktiviteter, gjør leads til avtaler og lager utkast til kontrakter. Å sende en kontrakt er alltid ditt.",
    ),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. Questions: no store (docs/extensions.md 7), signing (docs/contracts.md 5; BankID level 2, *coming*), the AI manager (step 4: it drafts
// and reminds, the owner presses *Send for signing*), Pipedrive (D477: companies, people, pipelines, deals, activities and notes, a check
// first, nothing written back), languages (templates in bokmål and English, the signing page in the contract's language, step 1, 3).
const questions = () =>
  k.questions({
    items: [
      {
        q: L("Do I need an online store?", "Trenger jeg en nettbutikk?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          { text: L(" Deals and contracts works on its own. You can add a store later, and its orders link to your deals.", " Avtaler og kontrakter fungerer alene. Du kan legge til en butikk senere, og bestillingene kobles til avtalene dine.") },
        ],
      },
      {
        q: L("How do customers sign?", "Hvordan signerer kundene?"),
        a: [
          { text: L("With a code sent to their email.", "Med en kode sendt til e-posten deres."), bold: true },
          {
            text: L(
              " They type their name and agree. It is a simple electronic signature under EU rules. Signing with BankID is coming.",
              " De skriver navnet sitt og godtar. Det er en enkel elektronisk signatur etter EU-reglene. Signering med BankID kommer.",
            ),
          },
        ],
      },
      {
        q: L("Can the AI send contracts?", "Kan KI-en sende kontrakter?"),
        a: [
          { text: L("No, you press Send for signing.", "Nei, du trykker Send til signering."), bold: true },
          { text: L(" The AI manager can draft a contract and remind a signer once you say yes.", " KI-sjefen kan lage et utkast til kontrakt og minne den som skal signere, når du sier ja.") },
        ],
      },
      {
        q: L("Can I move from Pipedrive?", "Kan jeg flytte fra Pipedrive?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          {
            text: L(
              " Companies, people, pipelines, deals, activities and notes come over, with a check before anything moves. Nothing is written back to Pipedrive.",
              " Bedrifter, personer, salgsløp, avtaler, aktiviteter og notater blir med, med en sjekk før noe flyttes. Ingenting skrives tilbake til Pipedrive.",
            ),
          },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 7. The end: the Deals sign-up, and the plans (the kit's default link).
const end = () =>
  k.end({
    title: L(`Close your next deal. ${quiet("Here.")}`, `Lukk neste avtale. ${quiet("Her.")}`),
    lead: [
      { text: L("Put your first deals on the board today.", "Legg de første avtalene på tavlen i dag."), bold: true },
      { text: L(" Free for 14 days.", " Gratis i 14 dager.") },
    ],
    action: SIGN_UP,
  });

// The page's own CSS: the look (inkCss), then the signature touch. Each column's first card is drawn as the column's name; the won deal's card
// has an Indigo edge. With motion, once the window is in view (`[data-fx-in]`), the card slides from *Contract sent* to *Won*, the note
// comes in, and the contract unfolds under the board.
const B = ".kf-deals .kz-app-preview .content-start";
const OWN = [
  `${B}{grid-template-columns:repeat(2,minmax(0,1fr))}${B}>[class*=col-span]{grid-column:1/-1}@media (min-width:900px){${B}{grid-template-columns:repeat(4,minmax(0,1fr))}}`,
  `${B}>:nth-child(n+2):nth-child(-n+5){padding:12px}${B}>:nth-child(n+2):nth-child(-n+5) ul{margin-top:8px}`,
  `${B}>:nth-child(n+2):nth-child(-n+5) li{border:1px solid ${SEAM};border-radius:8px;padding:8px 10px;margin-top:6px;background:#20222b}`,
  `${B}>:nth-child(5):nth-child(n+5) li{border-color:${INDIGO}}${B}>:nth-child(n+2):nth-child(-n+5) li>span:last-child{display:none}${B}>:nth-child(4){border-style:dashed}`,
  `@keyframes kf-win{0%,25%{transform:translateX(calc(-100% - 38px));border-color:${SEAM}}75%{border-color:${SEAM}}100%{transform:none}}`,
  `@keyframes kf-fold{from{opacity:0;clip-path:inset(0 0 100% 0)}to{opacity:1;clip-path:inset(0)}}@keyframes kf-on{from{opacity:0}}`,
  `@media (prefers-reduced-motion:no-preference){.kf-deals [data-fx-in] ${B.slice(10)}>:nth-child(5) li{animation:kf-win 1.6s cubic-bezier(.6,0,.2,1) .4s both;position:relative;z-index:1}`,
  `.kf-deals [data-fx-in] .content-start>:nth-child(1) .justify-between>:last-child{animation:kf-on .5s 2s both}.kf-deals [data-fx-in] .content-start>:nth-child(6){animation:kf-fold .9s cubic-bezier(.2,.7,.2,1) 2.3s both}}`,
];

function build() {
  return inkPageDoc({
    title: L("Deals and contracts", "Avtaler og kontrakter"),
    slug: "deals",
    seo: {
      title: L("Deals and contracts signed online | Kaizena Flow", "Avtaler og kontrakter signert på nett | Kaizena Flow"),
      description: L(
        "Leads in one list, deals on a board and contracts your customers sign with a code by email. No online store needed. 14 days free.",
        "Leads i én liste, avtaler på en tavle og kontrakter kundene signerer med en kode på e-post. Ingen nettbutikk trengs. 14 dager gratis.",
      ),
    },
    rows: [hero(), stage(), flow(), contracts(), works(), questions(), end()],
    css: inkCss(...OWN),
  });
}

export const dealsPage = () => k.bilingual(build);

// Kaizena Flow (the window's side title), Leads (the admin's word in Norwegian too) and the four companies' names read the same in Norwegian.
inkChecks("deals", dealsPage, { sameInNb: 6 });

it("leads to the Deals sign-up and plays the won deal only in view", () => {
  const page = JSON.stringify(dealsPage());
  expect(page).toContain("/sign-up/extensions?with=deals");
  expect(page).not.toContain('"href":"#');
  expect(page).toContain('"trigger":"view"');
  expect(dealsPage().css).toContain("prefers-reduced-motion:no-preference");
});
