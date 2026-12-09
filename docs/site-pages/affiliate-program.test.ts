// Affiliates (`/affiliate-program`), made again in ink on 9 December 2026 from the approved site map (docs/site-pages/site-map.md, *The
// pages*: "Rewrite, creators only. Creators' links, their dashboard, payouts; the buyer stays private. Touch: a creator's dashboard with the
// buyer column empty by design"). Refer a friend moved to *Loyalty and referrals* (`/bonus-program`), whose reward is bonus credits.
//
// Every line is built; its source is beside it (D386; docs/rules/admin/marketing.md *Creators*; src/lib/creators.ts; the baseline's
// `creator_order_paid()`; the shopper's words in src/lib/messages/{en,nb}.ts `creator`, the owner's in src/lib/admin-messages/loyalty.en.ts).
// Its one moment: on the creator's own page the counts of what their code did come in one by one, each beside an empty place where a buyer
// would be, which stays empty: the page never names a buyer (the page's CSS draws the empty places; the rows come in once, never with
// reduced motion).
//
// Held back: Kaizena Flow's own referral programme for store owners (credit on Flow's invoices) is told on `/bonus-program`, not here; the
// creator's earnings are money per currency, which the claims filter keeps off a page, so the window shows counts only.
import { expect, it } from "vitest";

import { STONE } from "./ink";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet } from "./ink-rows";

const k = inkSite("affiliate-program");
const { L } = k;

// The guide for owners on the docs portal (content/docs/owners/marketing/loyalty-and-referrals.*.md, its section *Creators*).
const GUIDE = () => L("https://docs.kaizenaflow.com/owners/marketing/loyalty-and-referrals", "https://docs.kaizenaflow.com/no/owners/marketing/loyalty-and-referrals");

const hero = () =>
  k.hero({
    title: L(`Creators who sell for you. ${quiet("Paid only for what they sell.")}`, `Skapere som selger for deg. ${quiet("Betalt bare for det de selger.")}`),
    lead: [
      // D386: apply from My account, the store approves, a code and a link each, a percentage of goods without VAT.
      { text: L("People with a channel apply, you approve, and each gets a code and a link of their own.", "Folk med en kanal søker, du godkjenner, og hver får sin egen kode og lenke."), bold: true },
      // `description`: in each order's own currency; a refund or a cancellation takes it back.
      { text: L(" They earn a share of the goods their orders pay for, and a refund takes it back.", " De tjener en andel av varene ordrene deres betaler for, og en refusjon tar den tilbake.") },
    ],
    link: { text: L("Read how creators work", "Les hvordan skapere fungerer"), href: GUIDE() },
  });

// The creator's own page in My account (CreatorDashboard: status, code, visits in 30 days, orders by state; `statsHeading`, `codeLabel`,
// `status.approved`, `ordersEarned`, `ordersWaiting`, `ordersReversed`). The code and counts are an illustration (D916).
const stage = () =>
  k.stage(
    [
      k.win({
        bar: L("Creator programme", "Skaperprogram"),
        parts: [
          { kind: "title", title: L("What your code has done", "Hva koden din har ført til"), aside: L("Approved", "Godkjent"), asideTone: "success", asidePill: true },
          { kind: "title", title: L("Your code", "Koden din"), aside: "MARIT10", asideTone: "accent", asidePill: true, half: true, boxed: true },
          { kind: "title", title: L("Visits in the last 30 days", "Besøk de siste 30 dagene"), aside: "412", asideTone: "neutral", half: true, boxed: true },
          { kind: "title", title: L("Orders from your code", "Bestillinger fra koden din"), aside: L("Who bought: never shown", "Hvem som kjøpte: vises aldri"), asideTone: "neutral" },
          {
            kind: "rows",
            title: "",
            boxed: true,
            items: [
              { text: L("Earned · 37", "Opptjent · 37"), tone: "success" },
              { text: L("Waiting for payment · 4", "Venter på betaling · 4"), tone: "neutral" },
              { text: L("Taken back · 2", "Trukket tilbake · 2"), tone: "warning" },
            ],
          },
        ],
        alt: L(
          "A creator's own page in a store on Kaizena Flow: approved, their code, 412 visits to their link in 30 days, and their orders counted as earned, waiting for payment and taken back, each with an empty place where a buyer is never shown.",
          "En skapers egen side i en butikk på Kaizena Flow: godkjent, koden deres, 412 besøk via lenken på 30 dager, og bestillingene telt som opptjent, venter på betaling og trukket tilbake, hver med en tom plass der en kjøper aldri vises.",
        ),
      }),
    ],
    { className: "kf-creator" },
  );

// The programme (CreatorSettings, CREATOR_MAX_BPS; `creator_order_paid()`; loyalty.en.ts `description`, `cookieHint`).
const programme = () =>
  k.list({
    title: L(`A commission you set. ${quiet("Counted by the database.")}`, `En provisjon du setter. ${quiet("Telt av databasen.")}`),
    under: [
      // commissionBps 1000 by default; CREATOR_MAX_BPS 5000: half of what was paid for the goods.
      { text: L("A percent of the goods without VAT, up to half.", "En prosent av varene uten mva., opptil halvparten."), bold: true },
      { text: L(" Each order counts once it is paid, in its own currency.", " Hver bestilling teller når den er betalt, i sin egen valuta.") },
    ],
    items: [
      // `/account/creator`: name, a link to the channel, the consent's words kept (`consent`).
      {
        icon: "user",
        name: L("They apply from your store", "De søker fra butikken din"),
        line: L("A signed-in customer gives their name and channel and agrees to the terms. You approve or decline.", "En innlogget kunde oppgir navn og kanal og godtar vilkårene. Du godkjenner eller avslår."),
      },
      // categoryBps (the highest applies), a creator's own commissionBps (`ownRate`).
      {
        icon: "tag",
        name: L("Rates by category or creator", "Satser per kategori eller skaper"),
        line: L("Give a category or one creator a commission of its own, and the highest applies.", "Gi en kategori eller én skaper en egen provisjon, og den høyeste gjelder."),
      },
      // `creator_order_paid()`: delivery physical or digital, never a gift card; creator_is_self(); creator_settle_refunds().
      {
        icon: "shieldCheck",
        name: L("Only real sales count", "Bare ekte salg teller"),
        line: L("Goods only, never gift cards or services, never a creator's own orders, and a refund takes it back.", "Bare varer, aldri gavekort eller tjenester, aldri en skapers egne bestillinger, og en refusjon tar det tilbake."),
      },
      // cookieDays 30 by default, kept only for visitors who allow marketing cookies (`cookieHint`).
      {
        icon: "clock",
        name: L("A link remembered with consent", "En lenke som huskes med samtykke"),
        line: L("A visit through a creator's link counts for the days you set, only for visitors who allow marketing cookies.", "Et besøk via en skapers lenke teller i dagene du setter, bare for besøkende som tillater markedsføringskapsler."),
      },
      // record_creator_payout (never more than owed), creatorPayoutsCsv() (/admin/{store}/creators/csv); `description`: Flow moves no money.
      {
        icon: "wallet",
        name: L("Payouts you record", "Utbetalinger du fører"),
        line: L("You pay creators yourself, record each payment and download them for your books. Flow moves no money.", "Du betaler skaperne selv, fører hver betaling og laster dem ned til regnskapet. Flow flytter ingen penger."),
      },
    ],
  });

// The creator's side (CreatorDashboard, `creator` shopper words) and privacy (D386: "The creator's page never names a buyer").
const privacy = () =>
  k.band({
    title: L(`The creator sees their numbers. ${quiet("Never your customers.")}`, `Skaperen ser tallene sine. ${quiet("Aldri kundene dine.")}`),
    under: [
      { text: L("Their page counts visits, orders and money, and never names a buyer.", "Siden deres teller besøk, bestillinger og penger, og navngir aldri en kjøper."), bold: true },
      { text: L(" So a creator can follow their work without seeing who bought.", " Så en skaper kan følge arbeidet sitt uten å se hvem som kjøpte.") },
    ],
    facts: [
      // `visits`: "Visits to your link in the last 30 days".
      { icon: "eye", name: L("Visits", "Besøk"), line: L("Visits to their link in the last 30 days.", "Besøk via lenken de siste 30 dagene.") },
      // orders: pending, earned, reversed.
      { icon: "shoppingBag", name: L("Orders", "Bestillinger"), line: L("Waiting for payment, earned and taken back.", "Venter på betaling, opptjent og trukket tilbake.") },
      // balances per currency: earned, taken back, paid, owed; never converted.
      { icon: "wallet", name: L("Money", "Penger"), line: L("Earned, paid and still owed, in each currency.", "Opptjent, utbetalt og til gode, i hver valuta.") },
      // `stopped`: what was earned before is still theirs.
      { icon: "lock", name: L("Kept if stopped", "Beholdes ved stopp"), line: L("Stop a creator any time. What they earned stays theirs.", "Stopp en skaper når som helst. Det de har tjent, er fortsatt deres.") },
    ],
  });

const works = () =>
  k.worksWith({
    pairs: [
      // A creator's code is the referral program's link, visit count and consented cookie (D386, D131), unique across both.
      {
        icon: "award",
        name: L("Loyalty and referrals", "Fordelsprogram og verving"),
        line: L("Customers refer friends for credits, creators for a commission, with codes that never clash.", "Kunder tipser venner for bonuskreditt, skapere for provisjon, med koder som aldri kolliderer."),
        href: "/bonus-program",
        link: L("See loyalty and referrals", "Se fordelsprogram og verving"),
      },
      // A creator is a signed-in customer (`/account/creator`); creatorExport() in the customer's data export (src/server/privacy-export.ts),
      // and forgetCreator() in erasure (src/server/privacy-erasure.ts: name, channel and tie cleared, the row kept for the books).
      {
        icon: "users",
        name: L("Customers and CRM", "Kunder og CRM"),
        line: L("A creator is one of your customers, and their place in the programme goes with their record when it is exported or erased.", "En skaper er en av kundene dine, og plassen i programmet følger kundeoppføringen når den eksporteres eller slettes."),
        href: "/crm",
        link: L("See customers and CRM", "Se kunder og CRM"),
      },
    ],
    // list_creators reads; decide_creator, set_creator_rate and record_creator_payout are NEVER_AUTOMATIC (src/lib/autopilot-autonomy.ts:
    // "A creator is a person judged by a person, and what they are paid is money").
    ai: L(
      "Ask it who applied and how each creator is doing. Approving a creator, a rate or a payout always waits for your yes.",
      "Spør den hvem som har søkt og hvordan det går med hver skaper. Godkjenning av en skaper, en sats eller en utbetaling venter alltid på ditt ja.",
    ),
  });

const questions = () =>
  k.questions({
    items: [
      // `creator_program_on()`: on while the shop is; settings enabled.
      {
        q: L("Who can apply?", "Hvem kan søke?"),
        a: [
          { text: L("Anyone with an account in your store and a channel of their own.", "Alle med en konto i butikken din og en egen kanal."), bold: true },
          { text: L(" A profile, a channel or a website is enough.", " En profil, en kanal eller et nettsted er nok.") },
        ],
      },
      // `description`: "Kaizena Flow moves no money: you pay creators yourself and record it here."
      {
        q: L("Does Flow pay the creators?", "Betaler Flow skaperne?"),
        a: [
          { text: L("No, you do.", "Nei, det gjør du."), bold: true },
          { text: L(" Flow keeps count of what is owed and records each payment you make.", " Flow holder oversikt over hva som er til gode og fører hver betaling du gjør.") },
        ],
      },
      // Per currency, never converted (CreatorBalance).
      {
        q: L("What if orders come in several currencies?", "Hva om bestillingene kommer i flere valutaer?"),
        a: [
          { text: L("Each currency is counted on its own.", "Hver valuta telles for seg."), bold: true },
          { text: L(" Nothing is converted, so what you owe is exactly what was sold.", " Ingenting veksles, så det du skylder, er nøyaktig det som ble solgt.") },
        ],
      },
      // `ownerNote`: only an owner changes the programme, a creator's own commission and payouts.
      {
        q: L("Who in my team can change a commission?", "Hvem i teamet mitt kan endre en provisjon?"),
        a: [
          { text: L("Only an owner.", "Bare en eier."), bold: true },
          { text: L(" The same goes for the programme and the payouts.", " Det samme gjelder programmet og utbetalingene.") },
        ],
      },
    ],
  });

const end = () =>
  k.end({
    title: L("Open your store to creators.", "Åpne butikken for skapere."),
    lead: [
      { text: L("Set the commission and switch it on.", "Sett provisjonen og slå det på."), bold: true },
      { text: L(" Applications come to you from My account.", " Søknadene kommer til deg fra Min konto.") },
    ],
  });

// The page's own CSS: each count on the creator's page has an empty, dashed place where a buyer would be, which stays empty; with motion
// the counts come in one by one, once.
const COUNTS = ".kf-creator .content-start>:nth-child(5) li";
export const PAGE_CSS = inkCss(
  `${COUNTS}>span:last-child{display:none}.kf-creator .content-start>:nth-child(5) ul{margin-top:0}`,
  `${COUNTS}::after{content:"";flex:0 0 38%;height:14px;border:1px dashed ${STONE};border-radius:4px;opacity:.6}`,
  `@media (prefers-reduced-motion:no-preference){@keyframes kf-in{0%{opacity:0;transform:translateY(6px)}100%{opacity:1;transform:none}}`,
  [1, 2, 3].map((n) => `${COUNTS}:nth-child(${n}){animation:kf-in .5s ease-out ${(0.8 + n * 0.6).toFixed(1)}s both}`).join(""),
  `}`,
);

function build() {
  return inkPageDoc({
    title: L("Affiliates", "Affiliateprogram"),
    slug: "affiliate-program",
    seo: {
      title: L("Affiliates and creators: Kaizena Flow", "Affiliateprogram og skapere: Kaizena Flow"),
      description: L(
        "Creators sell your goods with a code and a link of their own, and earn a commission you set. Their page never names a buyer.",
        "Skapere selger varene dine med egen kode og lenke, og tjener en provisjon du setter. Siden deres navngir aldri en kjøper.",
      ),
    },
    rows: [hero(), stage(), programme(), privacy(), works(), questions(), end()],
    css: PAGE_CSS,
  });
}

export const affiliateProgramPage = () => k.bilingual(build);

inkChecks("affiliate-program", affiliateProgramPage, { sameInNb: 2 });

it("leaves the buyer's place empty, and brings the counts in only with motion allowed", () => {
  expect(PAGE_CSS).toContain(`${COUNTS}::after{content:""`);
  expect(PAGE_CSS).toContain("@media (prefers-reduced-motion:no-preference){@keyframes kf-in");
  expect(JSON.stringify(affiliateProgramPage())).toContain("kf-stage kf-creator");
});
