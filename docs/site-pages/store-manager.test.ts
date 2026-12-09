// The AI manager (`/store-manager`), made again in ink on 9 December 2026 from the approved site map (docs/site-pages/site-map.md, *The
// pages*: "How it works and how the owner stays in charge (the three levels, what always waits, the AI a plan includes). Touch: a side panel
// plays one scripted exchange to an Approve card, with a level switch beside it"). It was the sand page of 5 November (the hero, three cards,
// six feature rows, the levels, three highlighted cards, six questions), about 1,100 words, and linked `/dream-factory`, a 404.
//
// Now about 600 words, and the clearest statement of the three levels (D309: *Ask me first*, *Do it and tell me*, *Just do it*, each area
// its own, `AUTONOMY_AREAS`, `levelNames` in src/lib/admin-messages/assistant.en.ts and .nb.ts) and of what always waits for the owner's yes
// (`NEVER_AUTOMATIC`, src/lib/autopilot-autonomy.ts), in the words of the front page's levels (home.test.ts, `inCharge()`). Every line's
// source is beside it. Its one moment: in the AI manager's panel the owner asks for a sale, the AI manager answers, and the sale and its email
// arrive in a card waiting for the owner's yes, in Saffron, with marketing's level beside it (the page's CSS, never with reduced motion).
//
// Same in Norwegian: the window's *Kaizena Flow* and *Autopilot* (the product's own word in both). Held back: the Dream Factory's own page (none; `/get-started-fast` holds it now), how much AI each plan includes (Pricing's, from the plans'
// limits), research, brand and logo (D329, D330: kept to the list's lines), and the AI wallet (D599).
import { expect, it } from "vitest";

import { GRAPHITE, MIST, PAPER, SAFFRON, SEAM, px } from "./ink";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet } from "./ink-rows";
import { doc, margin, pad, para } from "./parts";

const k = inkSite("store-manager");
const { L, id } = k;

const hero = () =>
  k.hero({
    title: L(`Run your store by asking. ${quiet("You decide how far it goes.")}`, `Driv butikken ved å spørre. ${quiet("Du bestemmer hvor langt den går.")}`),
    lead: [
      // D94, D103 (the AI manager), D104 (answers from the store's own figures), D309 (goals and plans).
      {
        text: L("The AI manager answers from your own figures, does the work you ask for and works toward your goals.", "KI-sjefen svarer ut fra dine egne tall, gjør jobben du ber om og jobber mot målene dine."),
        bold: true,
      },
      // `levelOf()`: every area is *Ask me first* until the owner changes it.
      { text: L(" It asks first, until you tell it otherwise.", " Den spør først, til du sier noe annet.") },
    ],
    // The Dream Factory at sign-up (D409), on the Get started page.
    link: { text: L("Let it build your first version", "La den bygge den første versjonen"), href: "/get-started-fast" },
  });

// The moment: the panel beside any page (D103), a sale asked for in words, made by `create_campaign` and an email to the list drafted by
// `draft_broadcast` (D318); marketing at *Ask me first*, so both wait (`autonomyDecision()`), and `send_broadcast` always does
// (NEVER_AUTOMATIC). The coats and figures are an illustration (D916), the front page's own (home.test.ts, LEVELS).
const stage = () =>
  k.stage(
    [
      k.win({
        bar: L("The AI manager", "KI-sjefen"),
        side: [L("Marketing", "Markedsføring"), L("Orders", "Ordrer"), L("Products", "Produkter"), L("Autopilot", "Autopilot")],
        parts: [
          {
            kind: "chat",
            title: L("AI manager", "KI-sjef"),
            half: true,
            messages: [
              { text: L("Put the winter coats on sale this weekend, 20% off.", "Sett vinterjakkene på salg denne helgen, 20 % avslag."), mine: true },
              {
                text: L(
                  "I made the sale on the 14 winter coats, Friday to Sunday, and drafted an email to your list.",
                  "Jeg har laget salget på de 14 vinterjakkene, fredag til søndag, og skrevet et utkast til e-post til listen din.",
                ),
                mine: false,
              },
              { text: L("Marketing is on Ask me first, so both wait for your yes.", "Markedsføring står på Spør meg først, så begge venter på ditt ja."), mine: false },
            ],
          },
          // The level of one area (AREA_WORDS.marketing), the chosen one marked.
          {
            kind: "rows",
            icon: "shieldCheck",
            title: L("Marketing", "Markedsføring"),
            half: true,
            boxed: true,
            items: [
              { text: L("Ask me first", "Spør meg først"), tone: "accent" },
              { text: L("Do it and tell me", "Gjør det og si fra"), tone: "neutral" },
              { text: L("Just do it", "Bare gjør det"), tone: "neutral" },
            ],
          },
          // The approval card (`keepForApproval()`, Approve or Decline): what waits for the owner, in Saffron (the page's CSS).
          {
            kind: "checklist",
            title: L("Waiting for your yes: approve or decline", "Venter på ditt ja: godkjenn eller avslå"),
            mark: "box",
            divided: true,
            boxed: true,
            items: [
              { text: L("Sale: 20% off 14 winter coats, Friday to Sunday", "Salg: 20 % avslag på 14 vinterjakker, fredag til søndag"), done: false },
              { text: L("Email to your whole list about the sale", "E-post til hele listen din om salget"), done: false },
            ],
          },
        ],
        alt: L(
          "The AI manager's panel in Kaizena Flow: the owner asks for a weekend sale on winter coats; the AI manager makes the sale and drafts an email to the list, and both wait for the owner's yes because marketing is set to Ask me first.",
          "KI-sjefens panel i Kaizena Flow: eieren ber om et helgesalg på vinterjakker, og KI-sjefen lager salget og skriver et utkast til e-post til listen. Begge venter på eierens ja, fordi markedsføring står på Spør meg først.",
        ),
      }),
    ],
    { className: "kf-ask" },
  );

const does = () =>
  k.list({
    title: L(`One assistant. ${quiet("Across your whole admin.")}`, `Én assistent. ${quiet("I hele administrasjonen.")}`),
    under: [
      { text: L("It knows every screen of the admin.", "Den kjenner hver skjerm i administrasjonen."), bold: true },
      { text: L(" Ask in your own words, and it does the work or prepares it for you.", " Spør med dine egne ord, så gjør den jobben eller gjør den klar for deg.") },
    ],
    after: [k.smallLink(L("See every part of Flow", "Se alle delene av Flow"), "/#what-flow-does", { style: margin(20, 0, 0, 0) })],
    items: [
      // D104, D346: sums worked out in code from the store's own orders; save_report and schedule_report.
      {
        icon: "activity",
        name: L("Answers from your figures", "Svar ut fra tallene dine"),
        line: L(
          "Ask how last week went. Sums are worked out in code from your own orders, and any answer can be kept as a report or emailed on a schedule.",
          "Spør hvordan forrige uke gikk. Summene regnes ut i kode fra dine egne ordrer, og ethvert svar kan lagres som rapport eller sendes på e-post etter en plan.",
        ),
      },
      // D308: create_product and write_product_texts (drafts), build_page with its pictures, save_menu, set_header_footer.
      {
        icon: "paintbrush",
        name: L("Builds what you ask for", "Bygger det du ber om"),
        line: L("Products and their texts, whole pages with pictures, menus, header and footer, saved as drafts for you to check.", "Produkter og tekstene deres, hele sider med bilder, menyer, toppfelt og bunnfelt, lagret som utkast du kan sjekke."),
      },
      // D318, D437: tag_orders, mark_order_sent, approve_return, set_draft_prices and send_draft_order, reply_to_support.
      {
        icon: "package",
        name: L("Does the daily work", "Gjør den daglige jobben"),
        line: L("Orders tagged and marked as sent, returns approved, quotes priced and replies to customers drafted.", "Ordrer merket og markert som sendt, returer godkjent, tilbud priset og svar til kunder skrevet."),
      },
      // D318: create_discount, create_campaign, draft_broadcast; send_broadcast never automatic.
      {
        icon: "tag",
        name: L("Prepares your marketing", "Gjør klar markedsføringen"),
        line: L("Discount codes, sales and emails to your list, ready to go out when you say so.", "Rabattkoder, salg og e-post til listen din, klare til å gå ut når du sier det."),
      },
      // D309: goals of up to five targets; D328: plans start on a yes or at once; the weekly report (B3b); D418: what its changes moved.
      {
        icon: "rocket",
        name: L("Works toward your goals", "Jobber mot målene dine"),
        line: L(
          "Give the autopilot a goal of up to five targets. It makes a plan, works through it and tells you every week how it went.",
          "Gi autopiloten et mål med opptil fem delmål. Den lager en plan, jobber seg gjennom den og forteller deg hver uke hvordan det gikk.",
        ),
      },
      // D103 (the panel beside any page, ⌘K), D104 and D105 (voice), D103 and D350 (memory: the Memory tab, change or forget).
      {
        icon: "messageCircle",
        name: L("Beside every page", "Ved siden av hver side"),
        line: L(
          "Open it from any screen or press ⌘K, type or talk, and see and change what it remembers about your business.",
          "Åpne den fra hvilken som helst skjerm eller trykk ⌘K, skriv eller snakk, og se og endre hva den husker om bedriften din.",
        ),
      },
    ],
  });

// The three levels (LEVEL_WORDS, D309), area by area (AREA_WORDS), the limits of *Just do it* (`autonomySettingsSchema.budgets`), and what always
// waits (NEVER_AUTOMATIC: refund_order, change_order, send_broadcast, invite_staff and the staff tools, change_dns and the domain tools,
// change_plan and end_plan, open_store), in the front page's words (home.test.ts), marked in the owner's Saffron.
const LEVELS = () => [
  {
    icon: "circleHelp",
    name: L("Ask me first", "Spør meg først"),
    // `autonomyDecision()`: at `ask` every gated change waits; the card shows what it will do (`approval-summaries`).
    line: L("Every change waits for your yes. A card shows exactly what it will do.", "Hver endring venter på ditt ja. Et kort viser nøyaktig hva den vil gjøre."),
  },
  {
    icon: "bell",
    name: L("Do it and tell me", "Gjør det og si fra"),
    // `tell`: it runs and the owner is told afterwards (D309 7.4, the digest's changes).
    line: L("It makes the change and tells you what it did, so you can look whenever it suits you.", "Den gjør endringen og forteller deg hva den gjorde, så du kan se når det passer deg."),
  },
  {
    icon: "zap",
    name: L("Just do it", "Bare gjør det"),
    // `auto` within `budgets`: discountPercent, priceChangePercent, customerEmailsPerWeek.
    line: L(
      "It gets on with it, within your limits: the deepest discount, the largest price change and how many emails to customers a week.",
      "Den setter i gang, innenfor grensene dine: den største rabatten, den største prisendringen og hvor mange e-poster til kunder i uken.",
    ),
  },
];

const levels = () => ({
  id: id(),
  type: "row",
  layout: "1",
  moreLines: ["3", "1"],
  htmlId: "levels",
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
        k.headline(L(`Three levels. ${quiet("Set area by area.")}`, `Tre nivåer. ${quiet("Satt område for område.")}`)),
        // AREA_WORDS (src/lib/autopilot-autonomy.ts) and `areas` (assistant.nb.ts).
        k.under([
          {
            text: L(
              "Products, website, design, store setup, marketing, messages to customers and money each have their own.",
              "Produkter, nettsted, design, oppsett av butikken, markedsføring, meldinger til kunder og penger har hvert sitt.",
            ),
          },
        ]),
      ],
    },
    ...LEVELS().map((l) => ({
      id: id(),
      border: { style: "solid", color: SEAM, width: { top: 0, left: 1, right: 0, bottom: 0 } },
      style: { padding: { top: 4, right: 0, bottom: 4, left: 24 } },
      at: { sm: { border: { style: "solid", color: SEAM, width: { top: 1, left: 0, right: 0, bottom: 0 } }, style: pad(24, 0, 0) } },
      blocks: [
        { ...k.named(l.icon, l.name), iconSize: "lg", gap: 16, typography: { text: { color: PAPER, size: px(22), weight: 600 } } },
        k.words([{ text: l.line }], { size: 16, extra: { style: margin(-6, 0, 0, 0) } }),
      ],
    })),
    {
      id: id(),
      blocks: [
        {
          id: id(),
          type: "richText",
          className: "kf-two",
          doc: doc(
            para(
              { text: L("Some things always wait for your yes, whatever the level:", "Noe venter alltid på ditt ja, uansett nivå:"), bold: true },
              {
                text: L(
                  " refunds and order changes, emails to your whole list, who works in your store, your domains, your plan and opening your store.",
                  " refusjoner og endringer i ordrer, e-post til hele listen din, hvem som jobber i butikken din, domenene dine, abonnementet ditt og åpningen av butikken.",
                ),
              },
            ),
          ),
          // What waits for the owner is marked in the owner's colour, as on the front page.
          border: { style: "solid", color: SAFFRON, width: { top: 0, left: 2, right: 0, bottom: 0 } },
          style: pad(4, 20, 4),
          typography: { text: { color: MIST, size: px(17), lineHeight: { unit: "", value: 1.6 } } },
        },
      ],
    },
  ],
});

const questions = () =>
  k.questions({
    items: [
      {
        q: L("Does it change things without asking?", "Endrer den ting uten å spørre?"),
        a: [
          { text: L("Only where you let it.", "Bare der du lar den."), bold: true },
          // `levelOf()`: `ask` unless chosen; AUTONOMY_AREAS.
          { text: L(" Every area starts at Ask me first, and you raise an area's level when you trust it there.", " Hvert område starter på Spør meg først, og du hever nivået der du stoler på den.") },
        ],
      },
      {
        q: L("Where do its figures come from?", "Hvor kommer tallene fra?"),
        a: [
          { text: L("From your store's own records.", "Fra butikkens egne data."), bold: true },
          // CLAUDE.md, *AI features must stay grounded*; D94, D104.
          {
            text: L(" Sums are worked out in code, and it never states a price or a stock level it was not given.", " Summer regnes ut i kode, og den oppgir aldri en pris eller et lagertall den ikke har fått."),
          },
        ],
      },
      {
        q: L("Can I see what it did, and stop it?", "Kan jeg se hva den gjorde, og stoppe den?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          // audit_log.acted_by (ai_manager, autopilot); the Autopilot page's Stop (what it did stays) and its on and off.
          {
            text: L(
              " Every change it makes is in the activity log as the AI's. Stop a plan, or switch the autopilot off, at any time.",
              " Hver endring den gjør, står i aktivitetsloggen som KI-ens. Stopp en plan, eller slå av autopiloten, når som helst.",
            ),
          },
        ],
      },
      {
        q: L("Does the AI cost extra?", "Koster KI-en ekstra?"),
        a: [
          // `ai_cost_month_micros` (src/lib/limits.ts: a plan's AI a month, per store), shown on Pricing.
          { text: L("Every plan includes AI each month.", "Hvert abonnement har KI inkludert hver måned."), bold: true },
          // `sendUsageAlerts()` (80 % and reached, D314); the autopilot's own `aiMonthlyUsd` budget.
          {
            text: L(
              " Pricing shows how much. You are told when it is close to running out, and the autopilot has a monthly budget of its own that you set.",
              " Prisene viser hvor mye. Du får beskjed når det nærmer seg slutten, og autopiloten har et eget månedsbudsjett som du setter.",
            ),
          },
        ],
      },
      {
        q: L("Can I use it from Claude or ChatGPT?", "Kan jeg bruke den fra Claude eller ChatGPT?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          // The open owner MCP (D439): an AI assistant connected with the owner's approval, the same gates.
          { text: L(" Connect your own AI assistant to your store, and the same levels apply.", " Koble din egen KI-assistent til butikken, så gjelder de samme nivåene.") },
        ],
      },
    ],
  });

const end = () =>
  k.end({
    title: L("Ask your first question today.", "Still det første spørsmålet i dag."),
    lead: [
      { text: L("The AI manager is on every page of your admin.", "KI-sjefen er på hver side i administrasjonen."), bold: true },
      // TRIAL_DAYS (D359, D420): 14.
      { text: L(" Flow is free for 14 days.", " Flow er gratis i 14 dager.") },
    ],
  });

// The page's CSS: the approval card in the owner's Saffron; the exchange plays once, message by message, then the card arrives.
export const PAGE_CSS = inkCss(
  `.kf-ask .content-start>:nth-child(3){border-color:${SAFFRON}}`,
  `@keyframes kf-in{from{opacity:0;transform:translateY(8px)}}`,
  `@media (prefers-reduced-motion:no-preference){.kf-ask p.rounded-2xl,.kf-ask .content-start>:nth-child(3){animation:kf-in .55s cubic-bezier(.2,.7,.2,1) both}` +
    [0.5, 1.5, 2.5].map((d, i) => `.kf-ask p.rounded-2xl:nth-child(${i + 1}){animation-delay:${d}s}`).join("") +
    `.kf-ask .content-start>:nth-child(3){animation-delay:3.4s}}`,
);

function build() {
  return inkPageDoc({
    title: L("The AI manager", "KI-sjefen"),
    slug: "store-manager",
    seo: {
      title: L("The AI manager: Kaizena Flow", "KI-sjefen: Kaizena Flow"),
      description: L(
        "An AI that answers from your own figures, builds and runs the daily work, and asks first. You choose how far it goes, area by area.",
        "En KI som svarer ut fra dine egne tall, bygger og gjør den daglige jobben, og spør først. Du velger hvor langt den går, område for område.",
      ),
    },
    rows: [hero(), stage(), does(), levels(), questions(), end()],
    css: PAGE_CSS,
  });
}

export const storeManagerPage = () => k.bilingual(build);

inkChecks("store-manager", storeManagerPage, { sameInNb: 2 });

it("never links the missing Dream Factory page, and plays the exchange only with motion allowed", () => {
  const page = JSON.stringify(storeManagerPage());
  expect(page).not.toContain("/dream-factory");
  expect(page).toContain("kf-stage kf-ask");
  expect(PAGE_CSS).toContain("@media (prefers-reduced-motion:no-preference){.kf-ask");
});
