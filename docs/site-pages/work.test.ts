// Work and Books (`/work`, *Work and Books* in the header's Run column), made again in ink on 9 December 2026 from the site map
// (docs/site-pages/site-map.md, *The pages*): clients, time and timers, invoices and EHF (Work, D122, D123), and the Norwegian books
// (B2 to B6 of docs/own-books-and-sales.md), which join this page.
//
// What changed: the draft of 20 November (standalone-products.test.ts, `WORK`) was the feature pages' sand template and said nothing of the
// books. This page shows time becoming money instead. Its one signature touch: the timer on a task runs, stops, and its time lands as a
// line on the client's draft invoice (tasks and time keep their draft line in step, `work-draft-sync.ts`). It plays once as the window comes
// into view (the builder's waypoint, `data-fx-in`), never with reduced motion; the page reads fully without it.
//
// Its main action is the sign-up for extensions with Work ticked (`/sign-up/extensions?with=work`): Work is sold on its own (docs/extensions.md
// 7, `commerce.extensions.standalone` true, STANDALONE_SIGNUP_OPEN), and a workspace starts with the module `work` on (migration
// `20261120072737_workspace_features.sql`). The words stay *Get Started with Flow*, as every page's. Held back: sending EHF through the
// Peppol network (no access point is connected, `configuredAccessPoint()`, kept as *coming*; the invoices go by email and the EHF file
// downloads), filing the VAT return (D496: nothing is filed), card payment of Work invoices (not built), and the books outside Norway
// (`PACKS`, src/server/ledger.ts: Norway only, said so).
import { expect, it } from "vitest";

import { INDIGO } from "./ink";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet, type Item } from "./ink-rows";

const k = inkSite("work");
const { L } = k;

/** The sign-up for extensions with Work ticked (src/components/platform-routes/sign-up-extensions.tsx, `?with=`). */
const SIGN_UP = { href: "/sign-up/extensions?with=work" };

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero. Clients, time, invoices (D122), the books in Norway (D478); no store needed (docs/extensions.md 7), 14 days free.
const hero = () =>
  k.hero({
    title: L(`Your hours, invoiced. ${quiet("Your books, kept.")}`, `Timene dine, fakturert. ${quiet("Regnskapet ditt, ført.")}`),
    lead: [
      { text: L("Clients, time and invoices in one place.", "Kunder, timer og fakturaer på ett sted."), bold: true },
      {
        text: L(
          " Every minute you log lands on the client's draft invoice, and in Norway your books keep themselves as you issue. No online store needed, and 14 days free.",
          " Hvert minutt du fører, havner på kundens fakturautkast, og i Norge fører regnskapet seg selv etter hvert som du utsteder. Du trenger ingen nettbutikk, og de første 14 dagene er gratis.",
        ),
      },
    ],
    action: SIGN_UP,
    link: { text: L("Already on Flow? Add it to your account", "Bruker du Flow allerede? Legg den til kontoen din"), href: "/admin/account/extensions" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: an hourly assignment (D122), today's time with the timer that just stopped (one running timer a person, *Stops the
// running timer and logs its time*, the work catalogue), the draft invoice with a line per task kept in step (`work-draft-sync.ts`), and
// issued invoices numbered without gaps (`issue_work_invoice()`), one paid, one with a payment reminder sent (`sendPaymentReminderEmail()`).
// The menu is Work's own (Clients, Time, Invoices, Reports). Names and figures are an illustration (D916): 2:00 + 3:15 + 1:30 = 6:45.
const stage = () =>
  k.stage(
    [
      k.win({
        bar: L("Work", "Work"),
        side: [L("Clients", "Kunder"), L("Time", "Tid"), L("Invoices", "Fakturaer"), L("Reports", "Rapporter")],
        parts: [
          { kind: "title", title: L("Berg Keramikk: new website", "Berg Keramikk: nytt nettsted"), aside: L("Unbilled time 6:45", "Ufakturert tid 6:45"), asideTone: "accent", asidePill: true },
          {
            kind: "rows",
            icon: "clock",
            title: L("Time today", "Tid i dag"),
            half: true,
            boxed: true,
            items: [
              { text: L("Product pages · 1:30", "Produktsider · 1:30"), tone: "accent" },
              { text: L("Homepage layout · 0:45", "Forsideoppsett · 0:45"), tone: "neutral" },
            ],
          },
          {
            kind: "rows",
            icon: "clipboardList",
            title: L("Draft invoice", "Fakturautkast"),
            half: true,
            boxed: true,
            items: [
              { text: L("Design meeting · 2:00", "Designmøte · 2:00"), tone: "neutral" },
              { text: L("Homepage layout · 3:15", "Forsideoppsett · 3:15"), tone: "neutral" },
              { text: L("Product pages · 1:30", "Produktsider · 1:30"), tone: "accent" },
            ],
          },
          {
            kind: "rows",
            icon: "mail",
            title: L("Invoices", "Fakturaer"),
            items: [
              { text: L("Invoice 1015 · Lunde AS · Payment reminder sent", "Faktura 1015 · Lunde AS · Betalingspåminnelse sendt"), tone: "neutral" },
              { text: L("Invoice 1014 · Café Nord · Paid", "Faktura 1014 · Café Nord · Betalt"), tone: "neutral" },
            ],
          },
        ],
        alt: L(
          "Work in Kaizena Flow: the timer on Product pages stops at an hour and a half, and the time appears as a line on Berg Keramikk's draft invoice, above the invoices already sent.",
          "Work i Kaizena Flow: tidtakeren på Produktsider stopper på halvannen time, og tiden kommer som en linje på fakturautkastet til Berg Keramikk, over fakturaene som allerede er sendt.",
        ),
        extra: { motion: { enter: { effect: "fade", trigger: "view", speed: "fast" }, scroll: { effect: "scale-down", intensity: "subtle" } } },
      }),
    ],
    { className: "kf-work" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. Work (D122, docs/rules/admin/commerce.md *Work*): clients and assignments, hourly or a fixed fee, a Norwegian client filled in from
// Brønnøysundregistrene (D124); one running timer a person across stores; invoices issued with gap-free numbers, never changed after,
// corrected by a credit note, emailed with a link to a page of their own; a payment reminder by email; recurring invoices drafted ahead,
// issued automatically only if chosen (off by default); EHF (Peppol BIS Billing 3.0) to download (D463), sending through the network
// *coming*; reports per client and period.
const WORK = (): Item[] => [
  {
    icon: "users",
    name: L("Clients and assignments", "Kunder og oppdrag"),
    line: L("Paid by the hour or a fixed fee. A Norwegian client fills in from the Brønnøysund register.", "Betalt per time eller fast pris. En norsk kunde fylles ut fra Brønnøysundregistrene."),
  },
  {
    icon: "clock",
    name: L("Time and timers", "Timer og tidtakere"),
    line: L("Start a timer on a task, or type the time. One timer runs for you, whichever business you work for.", "Start en tidtaker på en oppgave, eller skriv inn tiden. Én tidtaker går for deg, uansett hvilken virksomhet du jobber for."),
  },
  {
    icon: "mail",
    name: L("Invoices that stay as sent", "Fakturaer som blir som sendt"),
    line: L(
      "Numbered without gaps and never changed once issued: a credit note puts a mistake right. The client gets an email with a link to read it.",
      "Nummerert uten hull og aldri endret når den er utstedt: en kreditnota retter en feil. Kunden får en e-post med lenke for å lese den.",
    ),
  },
  {
    icon: "rotateCcw",
    name: L("Recurring and reminders", "Faste fakturaer og påminnelser"),
    line: L("Recurring invoices are drafted ahead for you to issue, and a payment reminder goes with one press.", "Faste fakturaer lages som utkast på forhånd, så du kan utstede dem, og en betalingspåminnelse sendes med ett trykk."),
  },
  {
    icon: "globe",
    name: L("EHF", "EHF"),
    line: L("Download any invoice as an EHF file for a business. Sending it through the Peppol network is coming.", "Last ned enhver faktura som EHF-fil til en bedrift. Sending gjennom Peppol-nettverket kommer."),
  },
];

const work = () =>
  k.list({
    title: L(`Log it once. ${quiet("Invoice it right.")}`, `Før det én gang. ${quiet("Fakturer det riktig.")}`),
    under: [
      { text: L("Time goes straight onto the draft invoice.", "Tiden går rett på fakturautkastet."), bold: true },
      { text: L(" Nothing to copy, nothing forgotten at the end of the month.", " Ingenting å kopiere, ingenting glemt i slutten av måneden.") },
    ],
    items: WORK(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. Books (docs/rules/admin/integrations.md, *Our own ledger* and after; Norway only, `PACKS`): entries posted from invoices, credit notes,
// payments, a shop's payments and payouts, numbered, balanced and never changed (D478); the VAT return worked out with its XML, nothing filed
// (D496); SAF-T (D497); bank statements as camt.053 or CSV (D486) and receipts by email (D504); the accountant's own role (D512); on the same
// accounts as Tripletex, so the two compare (books catalogue, `open.text`).
const BOOKS = (): Item[] => [
  {
    icon: "book",
    name: L("Posted as you go", "Ført mens du jobber"),
    line: L("Invoices, credit notes, payments and payouts post themselves. Every entry is numbered, balanced and never changed.", "Fakturaer, kreditnotaer, innbetalinger og utbetalinger fører seg selv. Hvert bilag er nummerert, i balanse og aldri endret."),
  },
  {
    icon: "percent",
    name: L("VAT return and SAF-T", "Mva-melding og SAF-T"),
    line: L("Worked out from your books as Skatteetaten's files, ready to download. Nothing is filed for you.", "Regnet ut fra regnskapet som Skatteetatens filer, klare til nedlasting. Ingenting sendes inn for deg."),
  },
  {
    icon: "wallet",
    name: L("Bank and receipts", "Bank og kvitteringer"),
    line: L("Upload the bank statement to match its lines, and email receipts to your books address.", "Last opp kontoutskriften for å avstemme linjene, og send kvitteringer på e-post til regnskapsadressen din."),
  },
  {
    icon: "user",
    name: L("Your accountant", "Regnskapsføreren din"),
    line: L("Give your accountant a role of their own to read and post in your books.", "Gi regnskapsføreren en egen rolle for å lese og føre i regnskapet ditt."),
  },
];

const books = () =>
  k.band({
    title: L(`Books that keep themselves. ${quiet("In Norway.")}`, `Regnskap som fører seg selv. ${quiet("I Norge.")}`),
    under: [
      { text: L("For businesses in Norway, on Norway's chart of accounts.", "For virksomheter i Norge, med norsk kontoplan."), bold: true },
      { text: L(" On the same accounts as Tripletex, so you can compare the two.", " På de samme kontoene som Tripletex, så du kan sammenligne de to.") },
    ],
    facts: BOOKS(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Works with: Projects (a list's time goes to an assignment, *Log time* on its tasks, P8.3d), Deals and contracts (an assignment linked to
// a deal, its first issued invoice wins it, D464), Orders, payments and shipping (a shop's payments, refunds and payouts post to the books,
// `entryOfPayment()`, `entryOfPayout()`). The AI manager: `work_overview`, `log_time`, `issue_work_invoice` (in the messages area, waiting
// for a yes at the default level, `levelOf()`).
const works = () =>
  k.worksWith({
    pairs: [
      {
        icon: "listChecks",
        name: L("Projects", "Prosjekter"),
        line: L("Send a list's time to a client's assignment, and log time on each task.", "Send tiden på en liste til et kundeoppdrag, og før timer på hver oppgave."),
        href: "/projects",
        link: L("See Projects", "Se Prosjekter"),
      },
      {
        icon: "briefcase",
        name: L("Deals and contracts", "Avtaler og kontrakter"),
        line: L("Link an assignment to a deal. Its first invoice wins the deal.", "Koble et oppdrag til en avtale. Den første fakturaen vinner avtalen."),
        href: "/deals",
        link: L("See deals and contracts", "Se avtaler og kontrakter"),
      },
      {
        icon: "package",
        name: L("Orders, payments and shipping", "Bestillinger, betaling og frakt"),
        line: L("With an online store, its payments, refunds and payouts post to the same books.", "Med en nettbutikk føres betalingene, refusjonene og utbetalingene i det samme regnskapet."),
        href: "/orders-and-shipping",
        link: L("See orders and shipping", "Se bestillinger og frakt"),
      },
    ],
    ai: L(
      "Tell it what you worked on, and it logs the time. Ask what's unbilled, or have it issue an invoice once you say yes.",
      "Fortell hva du har jobbet med, så fører den timene. Spør hva som ikke er fakturert, eller la den utstede en faktura når du sier ja.",
    ),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. Questions: no store (docs/extensions.md 7), outside Norway (Work everywhere, the books `PACKS` Norway only), Tripletex (D494: invoices
// brought in with their lines, clients and payments after a look at what comes; D499: an invoice issued elsewhere recorded), the VAT return
// (D496: worked out and compared, nothing filed; sending waits for the store's own sign-in with Skatteetaten).
const questions = () =>
  k.questions({
    items: [
      {
        q: L("Do I need an online store?", "Trenger jeg en nettbutikk?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          { text: L(" Work stands on its own, for consultants, freelancers and agencies. You can add a store later.", " Work står på egne ben, for konsulenter, frilansere og byråer. Du kan legge til en butikk senere.") },
        ],
      },
      {
        q: L("Does it work outside Norway?", "Fungerer det utenfor Norge?"),
        a: [
          { text: L("Work does, Books not yet.", "Work gjør det, regnskapet ikke ennå."), bold: true },
          { text: L(" Clients, time and invoices work anywhere. The books open for businesses in Norway.", " Kunder, timer og fakturaer fungerer overalt. Regnskapet åpnes for virksomheter i Norge.") },
        ],
      },
      {
        q: L("Can I bring my invoices from Tripletex?", "Kan jeg ta med fakturaene fra Tripletex?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          {
            text: L(
              " Connect Tripletex, see what would come in, and bring your invoices over with their lines, clients and payments. Each client's history is then in one place.",
              " Koble til Tripletex, se hva som kommer inn, og hent fakturaene med linjer, kunder og innbetalinger. Da har hver kunde hele historikken på ett sted.",
            ),
          },
        ],
      },
      {
        q: L("Does it file my VAT return?", "Sender det inn mva-meldingen min?"),
        a: [
          { text: L("No, you file it.", "Nei, du sender den inn."), bold: true },
          { text: L(" Flow works out the return from your books and gives you Skatteetaten's file to send.", " Flow regner ut meldingen fra regnskapet og gir deg Skatteetatens fil å sende inn.") },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 7. The end: the Work sign-up, and the plans (the kit's default link).
const end = () =>
  k.end({
    title: L(`Start the timer. ${quiet("Send the invoice.")}`, `Start tidtakeren. ${quiet("Send fakturaen.")}`),
    lead: [
      { text: L("Add your first client and log today's hours.", "Legg inn den første kunden og før dagens timer."), bold: true },
      { text: L(" Free for 14 days.", " Gratis i 14 dager.") },
    ],
    action: SIGN_UP,
  });

// The page's own CSS: the look (inkCss), then the signature touch. With motion, once the window is in view (`[data-fx-in]`), the timer's dot
// beats while it runs, stops, and the task's line slides onto the draft invoice; the unbilled total comes in last.
const W = ".kf-work [data-fx-in] .content-start";
const OWN = [
  `@keyframes kf-beat{50%{opacity:.25;transform:scale(1.6)}}@keyframes kf-land{from{opacity:0;transform:translateX(-28px)}}@keyframes kf-on{from{opacity:0}}`,
  `@media (prefers-reduced-motion:no-preference){${W}>:nth-child(2) li:first-child>span:last-child{animation:kf-beat .8s ease-in-out .3s 3}`,
  `${W}>:nth-child(3) li:last-child{animation:kf-land .7s cubic-bezier(.2,.7,.2,1) 2.8s both}${W}>:nth-child(1) .justify-between>:last-child{animation:kf-on .5s 3.3s both}}`,
  `.kf-work .content-start>:nth-child(3) li:last-child{color:${INDIGO}}`,
];

function build() {
  return inkPageDoc({
    title: L("Work and Books", "Work og regnskap"),
    slug: "work",
    seo: {
      title: L("Work and Books: time, invoices and books | Kaizena Flow", "Work og regnskap: timer, fakturaer, regnskap | Kaizena Flow"),
      description: L(
        "Clients, timers and invoices that stay as sent, with EHF files and, in Norway, books that keep themselves. No online store needed. 14 days free.",
        "Kunder, tidtakere og fakturaer som blir som sendt, med EHF-filer og, i Norge, regnskap som fører seg selv. Ingen nettbutikk trengs. 14 dager gratis.",
      ),
    },
    rows: [hero(), stage(), work(), books(), works(), questions(), end()],
    css: inkCss(...OWN),
  });
}

export const workPage = () => k.bilingual(build);

// Kaizena Flow (the window's side title), Work (the extension's name in Norwegian too, src/lib/extension-words.nb.ts) and EHF read the same.
inkChecks("work", workPage, { sameInNb: 3 });

it("leads to the Work sign-up and lands the timer's line only in view", () => {
  const page = JSON.stringify(workPage());
  expect(page).toContain("/sign-up/extensions?with=work");
  expect(page).not.toContain('"href":"#');
  expect(page).toContain('"trigger":"view"');
  expect(workPage().css).toContain("prefers-reduced-motion:no-preference");
});
