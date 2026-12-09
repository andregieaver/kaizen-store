// The support desk (`/support-desk`, *Support desk* in the header's Run column), made again in ink on 9 December 2026 from the site map
// (docs/site-pages/site-map.md, *The pages*): email and chat in one inbox, AI answers from your facts, a person takes over. Customer Care
// (`/customer-care`, which redirects here at Part 3) joins it: its chat, inbox, who answers, privacy and questions are this page's now.
//
// What changed: the draft of 20 November (standalone-products.test.ts, `SUPPORT_DESK`) was the feature pages' sand template (hero, three
// cards, two feature rows); the live Customer Care page said the same in 821 words with no picture. This page shows the desk at work instead.
// Its one signature touch: a conversation in the inbox where the AI answers a parcel question from the order's own facts, then, on *refund*,
// hands over to the team as a request waiting for a person (Saffron: what waits for a yes), each message arriving in turn as the window
// comes into view (never with reduced motion; the page reads fully without it).
//
// Its main action is the sign-up for extensions with the desk ticked (`/sign-up/extensions?with=support_desk`): the desk is sold on its own
// (docs/extensions.md 7, `commerce.extensions.standalone` true in production on 9 December, STANDALONE_SIGNUP_OPEN), and that sign-up makes
// the account and starts the desk's trial, with an online store one tick away. The words stay *Get Started with Flow*, as every page's.
// Every line is built today; its source is beside it. Held back: WhatsApp, Messenger, text messages and phone (docs/support.md 1.6), and the
// email-automation pair of docs/extensions.md 3.1 (a solved chat starting a flow), not found in the code.
import { expect, it } from "vitest";

import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet, type Item } from "./ink-rows";

const k = inkSite("support-desk");
const { L } = k;

/** The sign-up for extensions with the desk ticked (src/components/platform-routes/sign-up-extensions.tsx, `?with=`). */
const SIGN_UP = { href: "/sign-up/extensions?with=support_desk" };
/** Where an owner already on Flow starts the desk's trial with one press (docs/extensions.md 5, *The extensions page*). */
const ADD_IT = () => ({ text: L("Already on Flow? Add it to your account", "Bruker du Flow allerede? Legg den til kontoen din"), href: "/admin/account/extensions" });

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero. Email and chat in one inbox (D216, email in D332, the chat on your own sites D582), the AI answering from what the business
// knows (its knowledge base and pages, D81, D583) and handing over (docs/support.md 2.3); no store needed (docs/extensions.md 7); 14 days
// free (EXTENSION_TRIAL_DAYS, src/lib/extensions.ts).
const hero = () =>
  k.hero({
    title: L(`Every customer answered. ${quiet("The AI first, then you.")}`, `Hver kunde får svar. ${quiet("KI-en først, så deg.")}`),
    lead: [
      { text: L("Email and chat in one inbox.", "E-post og chat i én innboks."), bold: true },
      {
        text: L(
          " The AI answers from what your business knows and hands over to a person when it should. No online store needed, and 14 days free.",
          " KI-en svarer ut fra det virksomheten din vet, og gir saken til en person når den bør. Du trenger ingen nettbutikk, og de første 14 dagene er gratis.",
        ),
      },
    ],
    action: SIGN_UP,
    link: ADD_IT(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: one conversation in the inbox. The AI answers a signed-in customer's parcel question from the order (its read-only
// tools for orders, parcels and tracking, docs/support.md 2.2; links the tools give are buttons, src/lib/chat.ts), and on a refund it calls
// `request_staff_action` and says a person will answer (chat.ts: "For anything a person must decide (a refund, …), use request_staff_action
// and say a person will answer"); the request waits in *Requests to your team* (docs/support.md 2.4, the support catalogue's words). The
// inbox's menu and the context column are the desk's own (2.4). The figures are an illustration (D916).
const stage = () =>
  k.stage(
    [
      k.win({
        bar: L("Support", "Kundestøtte"),
        side: [L("Inbox", "Innboks"), L("Requests", "Forespørsler"), L("Saved replies", "Lagrede svar"), L("Reports", "Rapporter"), L("Settings", "Innstillinger")],
        parts: [
          { kind: "title", title: L("Maria, order 1042", "Maria, bestilling 1042"), aside: L("Handed to a person", "Sendt til en person"), asideTone: "accent", asidePill: true },
          {
            kind: "chat",
            title: L("AI assistant", "KI-assistent"),
            messages: [
              { text: L("Hi! Where is my order 1042?", "Hei! Hvor er bestillingen min, 1042?"), mine: false },
              { text: L("It left us yesterday with Bring. You'll find its tracking below.", "Den ble sendt med Bring i går. Sporingen finner du under."), mine: true },
              { text: L("One of the mugs arrived broken. Can I get my money back?", "En av koppene kom knust. Kan jeg få pengene tilbake?"), mine: false },
              {
                text: L(
                  "I'm sorry. A refund is for a person to decide, so I've passed it to the team. Someone will answer you here.",
                  "Så leit. En tilbakebetaling avgjøres av en person, så jeg har sendt saken til teamet. Noen svarer deg her.",
                ),
                mine: true,
              },
            ],
          },
          {
            kind: "checklist",
            title: L("Requests to your team", "Forespørsler til teamet ditt"),
            mark: "box",
            half: true,
            boxed: true,
            items: [{ text: L("Refund for order 1042: a mug arrived broken", "Tilbakebetaling for bestilling 1042: en kopp kom knust"), done: false }],
          },
          {
            kind: "rows",
            icon: "user",
            title: L("Maria", "Maria"),
            half: true,
            boxed: true,
            items: [
              { text: L("Signed in", "Logget inn"), tone: "accent" },
              { text: L("Looked up order 1042", "Slo opp bestilling 1042"), tone: "accent" },
              { text: L("Asked for a refund", "Ba om tilbakebetaling"), tone: "neutral" },
            ],
          },
        ],
        alt: L(
          "Kaizena Flow's support inbox: the AI assistant tells a customer where her order is, then passes her refund to the team as a request waiting for a person.",
          "Innboksen for kundestøtte i Kaizena Flow: KI-assistenten forteller en kunde hvor bestillingen er, og sender så tilbakebetalingen hennes til teamet som en forespørsel som venter på en person.",
        ),
        // The conversation plays when the window comes into view (the builder's waypoint marks it `data-fx-in`, src/app/motion.css).
        extra: { motion: { enter: { effect: "fade", trigger: "view", speed: "fast" }, scroll: { effect: "scale-down", intensity: "subtle" } } },
      }),
    ],
    { className: "kf-desk" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. Every way customers write, in one inbox.
const CHANNELS = (): Item[] => [
  // D332: the desk's own address to forward the mailbox to; answers go back as email replies, threaded.
  {
    icon: "mail",
    name: L("Email", "E-post"),
    line: L("Forward your support mailbox. Each email becomes a conversation, and your answers go back as replies.", "Videresend e-posten for kundestøtte. Hver e-post blir en samtale, og svarene dine går tilbake som svar på e-posten."),
  },
  // D582, D583: a widget per site with a look of its own, on one tag; it reads that site's pages to answer.
  {
    icon: "messageCircle",
    name: L("Chat on your websites", "Chat på nettstedene dine"),
    line: L("Paste one tag on any site you own. The chat takes that site's look and answers from its pages.", "Lim inn én tagg på et nettsted du eier. Chatten får nettstedets utseende og svarer ut fra sidene der."),
  },
  // D382: a form's message on a Flow page arrives as a conversation; answers go back by email.
  {
    icon: "clipboardList",
    name: L("Contact forms", "Kontaktskjemaer"),
    line: L("Messages from the forms on your Flow pages arrive in the same inbox.", "Meldinger fra skjemaene på Flow-sidene dine kommer i den samme innboksen."),
  },
  // docs/support.md 2.3 and 2.4: Waiting, Mine and With the AI; Take over and Hand back to the AI; opening hours and the email follow-up.
  {
    icon: "users",
    name: L("Your team", "Teamet ditt"),
    line: L(
      "See who is waiting, take over any conversation and hand it back to the AI when you're done. Outside your hours, customers get the answer by email.",
      "Se hvem som venter, ta over en samtale og gi den tilbake til KI-en når du er ferdig. Utenfor åpningstiden får kunden svaret på e-post.",
    ),
  },
];

const channels = () =>
  k.list({
    title: L(`One inbox. ${quiet("Every way customers write.")}`, `Én innboks. ${quiet("Uansett hvordan kundene skriver.")}`),
    under: [
      { text: L("Nothing is lost between mailboxes and chat windows.", "Ingenting blir borte mellom e-postkasser og chatvinduer."), bold: true },
      { text: L(" Each conversation is in one place, with its customer beside it.", " Hver samtale er på ett sted, med kunden ved siden av.") },
    ],
    items: CHANNELS(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. The AI helps your team: the silent partner (2.5), tone (2.6), summaries (2.7), and transcripts kept 30, 60 or 90 days
// (TRANSCRIPT_DAYS, src/lib/support-rules.ts). A raised band, as the front page's Europe.
const CARE = (): Item[] => [
  {
    icon: "sparkles",
    name: L("A silent partner", "En stille partner"),
    line: L("Beside each conversation the AI finds the facts and drafts a reply. Only your team sees it.", "Ved siden av hver samtale finner KI-en fakta og skriver et utkast til svar. Bare teamet ditt ser det."),
  },
  {
    icon: "activity",
    name: L("Tone you can see", "Tonen synlig"),
    line: L("A customer turning unhappy is marked at once, and can go straight to a person.", "En kunde som blir misfornøyd, markeres med en gang og kan gå rett til en person."),
  },
  {
    icon: "quote",
    name: L("A summary of each chat", "Et sammendrag av hver samtale"),
    line: L("When a conversation ends, the AI writes what happened and what to follow up.", "Når en samtale er over, skriver KI-en hva som skjedde og hva som må følges opp."),
  },
  {
    icon: "shieldCheck",
    name: L("Kept no longer than needed", "Ikke lagret lenger enn nødvendig"),
    line: L("Transcripts are deleted after 30, 60 or 90 days, as you choose.", "Samtalene slettes etter 30, 60 eller 90 dager, slik du velger."),
  },
];

const care = () =>
  k.band({
    title: L(`Your team decides. ${quiet("The AI does the legwork.")}`, `Teamet ditt bestemmer. ${quiet("KI-en gjør grovarbeidet.")}`),
    under: [
      { text: L("The AI never promises a refund, a discount or an exception.", "KI-en lover aldri en tilbakebetaling, en rabatt eller et unntak."), bold: true },
      { text: L(" What a person must decide comes to your team as a request.", " Det en person må avgjøre, kommer til teamet ditt som en forespørsel.") },
    ],
    facts: CARE(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Works with: the octopus's pairs (docs/extensions.md 3.1, docs/projects.md P8.3), each built: a conversation becomes a task (P8.3a), a
// chat from someone who is not a customer yet is a lead (D475: leads are read from chats too), each conversation on the customer's timeline
// (D462, `conversation_started`). The AI manager: `support_overview`, and `reply_to_support` in the messages area, which waits for a yes at
// the default level (src/lib/autopilot-autonomy.ts, `levelOf()` falls back to *Ask me first*).
const works = () =>
  k.worksWith({
    pairs: [
      {
        icon: "listChecks",
        name: L("Projects", "Prosjekter"),
        line: L("A conversation becomes a task with one press, linked back to the chat.", "En samtale blir en oppgave med ett trykk, med lenke tilbake til chatten."),
        href: "/projects",
        link: L("See Projects", "Se Prosjekter"),
      },
      {
        icon: "briefcase",
        name: L("Deals and contracts", "Avtaler og kontrakter"),
        line: L("A chat from someone who isn't a customer yet waits in Leads, ready to become a deal.", "En chat fra noen som ikke er kunde ennå, venter under Leads, klar til å bli en avtale."),
        href: "/deals",
        link: L("See deals and contracts", "Se avtaler og kontrakter"),
      },
      {
        icon: "users",
        name: L("Customers and CRM", "Kunder og CRM"),
        line: L("Every conversation is on the customer's timeline, beside their orders.", "Hver samtale ligger på kundens tidslinje, ved siden av bestillingene."),
        href: "/crm",
        link: L("See customers and CRM", "Se kunder og CRM"),
      },
    ],
    ai: L(
      "Ask how many are waiting or how the AI did this month. A reply it writes for you waits for your yes unless you choose otherwise.",
      "Spør hvor mange som venter, eller hvordan det gikk med KI-en denne måneden. Et svar den skriver for deg, venter på ditt ja om du ikke velger noe annet.",
    ),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. Questions: no store (docs/extensions.md 7), people only (2.10, the partner in both modes), refunds (4.4), the AI's notice (the chat's
// `notice`, src/lib/messages/en.ts: "You're chatting with …, an AI assistant. You can ask for a person at any time."), nobody in (2.3), and
// after the trial (docs/extensions.md 2 and 4.3: grace, then read-only with everything kept to read and export).
const questions = () =>
  k.questions({
    items: [
      {
        q: L("Do I need an online store?", "Trenger jeg en nettbutikk?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          { text: L(" The desk works on its own, with your email and the chat on your own websites. You can add a store later.", " Kundestøtten fungerer alene, med e-posten din og chatten på dine egne nettsteder. Du kan legge til en butikk senere.") },
        ],
      },
      {
        q: L("Do I have to let the AI answer?", "Må jeg la KI-en svare?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          { text: L(" Choose your team only, and the AI never writes to your customers. It can still help your team quietly.", " Velg bare teamet ditt, så skriver KI-en aldri til kundene. Den kan likevel hjelpe teamet i det stille.") },
        ],
      },
      {
        q: L("Can the AI give refunds?", "Kan KI-en gi tilbakebetalinger?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          {
            text: L(
              " Refunds, cancelled orders and new addresses go to your team as a request. The AI can pause a subscription or start a return once the customer presses Confirm.",
              " Tilbakebetalinger, kansellerte bestillinger og nye adresser går til teamet ditt som en forespørsel. KI-en kan sette et abonnement på pause eller starte en retur når kunden trykker Bekreft.",
            ),
          },
        ],
      },
      {
        q: L("Do customers know they're talking to an AI?", "Vet kundene at de snakker med en KI?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          { text: L(" The chat says so before the first message, and they can ask for a person at any time.", " Chatten sier det før den første meldingen, og de kan be om en person når som helst.") },
        ],
      },
      {
        q: L("What happens after the 14 days?", "Hva skjer etter de 14 dagene?"),
        a: [
          { text: L("You choose whether to keep it.", "Du velger om du vil beholde den."), bold: true },
          { text: L(" If you don't, everything is kept for you to read and export.", " Gjør du ikke det, blir alt tatt vare på, så du kan lese og eksportere det.") },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 7. The end: the desk's sign-up, and the plans (the kit's default link).
const end = () =>
  k.end({
    title: L(`Answer everyone. ${quiet("Start today.")}`, `Svar alle. ${quiet("Start i dag.")}`),
    lead: [
      { text: L("Forward your mailbox, paste the chat's tag, and your first conversations arrive.", "Videresend e-posten, lim inn chattens tagg, og de første samtalene kommer."), bold: true },
      { text: L(" Free for 14 days.", " Gratis i 14 dager.") },
    ],
    action: SIGN_UP,
  });

// The page's own CSS: the look (inkCss), then the signature touch. The conversation arrives message by message, and then the request for
// the team and what the AI did, once the window is in view (`[data-fx-in]` on the window's own row), never with reduced motion.
const OWN = [
  `@keyframes kf-say{from{opacity:0;transform:translateY(8px)}}`,
  `@media (prefers-reduced-motion:no-preference){.kf-desk [data-fx-in] .mt-4>p,.kf-desk [data-fx-in] li{animation:kf-say .5s cubic-bezier(.2,.7,.2,1) .5s both}`,
  [2, 3, 4].map((n) => `.kf-desk [data-fx-in] .mt-4>p:nth-child(${n}){animation-delay:${(0.5 + (n - 1) * 1.3).toFixed(1)}s}`).join(""),
  `.kf-desk [data-fx-in] li{animation-delay:4.8s}.kf-desk [data-fx-in] li:nth-child(2){animation-delay:5s}.kf-desk [data-fx-in] li:nth-child(3){animation-delay:5.2s}}`,
];

function build() {
  return inkPageDoc({
    title: L("Support desk", "Kundestøtte"),
    slug: "support-desk",
    seo: {
      title: L("Support desk: email and chat answered by AI | Kaizena Flow", "Kundestøtte: e-post og chat besvart av KI | Kaizena Flow"),
      description: L(
        "Email and chat in one inbox. The AI answers from what your business knows and hands over to your team. No online store needed. 14 days free.",
        "E-post og chat i én innboks. KI-en svarer ut fra det virksomheten vet, og gir saken til teamet ditt. Ingen nettbutikk trengs. 14 dager gratis.",
      ),
    },
    rows: [hero(), stage(), channels(), care(), works(), questions(), end()],
    css: inkCss(...OWN),
  });
}

export const supportDeskPage = () => k.bilingual(build);

// Kaizena Flow (the window's side title) and Maria (a name) read the same in Norwegian.
inkChecks("support-desk", supportDeskPage, { sameInNb: 2 });

it("leads to the desk's own sign-up and plays its conversation only in view", () => {
  const page = JSON.stringify(supportDeskPage());
  expect(page).toContain("/sign-up/extensions?with=support_desk");
  expect(page).not.toContain('"href":"#');
  expect(page).toContain('"trigger":"view"');
  expect(supportDeskPage().css).toContain("prefers-reduced-motion:no-preference");
});
