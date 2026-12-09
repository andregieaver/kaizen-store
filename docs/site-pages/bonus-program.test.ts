// Loyalty and referrals (`/bonus-program`), made again in ink on 9 December 2026 from the approved site map (docs/site-pages/site-map.md,
// *The pages*: "Credits, levels, referrals in credits. Touch: a customer's wallet whose level bar fills as the cart does"). Refer a friend,
// which was on the affiliate page, joins here: its reward is bonus credits (D131); the affiliate page keeps creators only.
//
// Every line is built; its source is beside it (D130, D131, D392, D401; docs/rules/admin/marketing.md *The bonus program* and *The
// affiliate program*; src/lib/bonus.ts, src/lib/bonus-levels.ts, src/lib/affiliates.ts, src/lib/referrals.ts; the shopper's words in
// src/lib/messages/{en,nb}.ts `bonus` and `affiliate`). Its one moment: in the customer's account the cart takes three products one after
// another and the level bar fills a step with each (the page's CSS, once, never with reduced motion; without it the bar shows where it ends).
//
// Held back: amounts in credits (money in the store's currency, which the claims filter keeps off a page); the platform's referral rate is
// production's setting on 9 December 2026 (`commerce.referral_settings`: on, 1 000 basis points, 12 months), which the platform admin can change.
import { expect, it } from "vitest";

import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet } from "./ink-rows";

const k = inkSite("bonus-program");
const { L } = k;

// The guide for owners on the docs portal (content/docs/owners/marketing/loyalty-and-referrals.*.md).
const GUIDE = () => L("https://docs.kaizenaflow.com/owners/marketing/loyalty-and-referrals", "https://docs.kaizenaflow.com/no/owners/marketing/loyalty-and-referrals");

const hero = () =>
  k.hero({
    title: L(`Credits that bring customers back. ${quiet("And friends who come with them.")}`, `Bonuskreditt som får kundene tilbake. ${quiet("Og venner som blir med.")}`),
    lead: [
      // D130: credits in the store's money on what signed-in customers pay; used as a price reduction.
      { text: L("Customers earn credits on what they pay and use them on their next order.", "Kundene tjener bonuskreditt på det de betaler, og bruker den på neste bestilling."), bold: true },
      // D131: the friend's welcome discount; the referrer's bonus credits.
      { text: L(" A friend they send gets a welcome discount, and they earn credits too.", " En venn de sender, får en velkomstrabatt, og de tjener bonuskreditt også.") },
    ],
    link: { text: L("Read how loyalty works", "Les hvordan fordelsprogrammet fungerer"), href: GUIDE() },
  });

// My account's bonus credits as a customer sees them (`levelLine`, `willEarn`, `rewardsHeading`): a level (D392) and the bar to the next,
// the cart filling. Level names, percents and products are an illustration (D916).
const stage = () =>
  k.stage(
    [
      k.win({
        bar: L("My account", "Min konto"),
        parts: [
          { kind: "title", title: L("Your level: Silver", "Nivået ditt: Sølv"), aside: L("Gold at 10 % back", "Gull gir 10 % tilbake"), asideTone: "accent", asidePill: true },
          { kind: "progress", value: 82 },
          {
            kind: "rows",
            icon: "shoppingCart",
            title: L("In your cart", "I handlekurven"),
            boxed: true,
            items: [
              { text: L("Wool scarf", "Ullskjerf"), tone: "accent" },
              { text: L("Winter mittens", "Votter"), tone: "accent" },
              { text: L("Fjord blanket", "Fjordpledd"), tone: "accent" },
            ],
          },
          {
            kind: "rows",
            icon: "wallet",
            title: L("This order", "Denne bestillingen"),
            half: true,
            boxed: true,
            items: [
              { text: L("You'll earn 7 % back in credits", "Du tjener 7 % tilbake i bonuskreditt"), tone: "accent" },
              { text: L("Usable 14 days after you pay", "Kan brukes 14 dager etter at du betaler"), tone: "neutral" },
            ],
          },
          {
            kind: "rows",
            icon: "gift",
            title: L("Rewards", "Belønninger"),
            half: true,
            boxed: true,
            items: [
              { text: L("Free shipping", "Gratis frakt"), tone: "success" },
              { text: L("A free product", "Et gratis produkt"), tone: "success" },
            ],
          },
        ],
        alt: L(
          "A customer's bonus credits in their account: their level is Silver, the bar to Gold filling as three products go into the cart, the credits this order earns, and rewards to spend credits on.",
          "En kundes bonuskreditt på kontoen: nivået er Sølv, linjen mot Gull fylles mens tre produkter legges i handlekurven, kreditten denne bestillingen gir, og belønninger å bruke kreditten på.",
        ),
      }),
    ],
    { className: "kf-wallet" },
  );

// The program (src/lib/bonus.ts header, BONUS_DEFAULTS; bonus-levels.ts; D401 rewards and birthday).
const credits = () =>
  k.list({
    title: L(`Credits, levels and rewards. ${quiet("Set once.")}`, `Bonuskreditt, nivåer og belønninger. ${quiet("Satt opp én gang.")}`),
    under: [
      // earnBps 500 by default (5 %), up to BONUS_EARN_BPS_MAX 5000 (50 %).
      { text: L("Choose the percent back, 5 % to start with.", "Velg hvor mange prosent som gis tilbake, 5 % til å begynne med."), bold: true },
      { text: L(" Credits are money in your store's currency, so a customer always knows what they are worth.", " Kreditten er penger i butikkens valuta, så kunden vet alltid hva den er verdt.") },
    ],
    items: [
      // pendingDays 14 by default: a grant is pending until the return period has passed.
      {
        icon: "clock",
        name: L("Usable after the return period", "Kan brukes etter returfristen"),
        line: L("Credits wait 14 days by default, so a returned order never leaves credits behind.", "Kreditten venter 14 dager som standard, så en returnert bestilling aldri etterlater kreditt."),
      },
      // D392: up to BONUS_LEVELS_MAX 4 levels by what a customer paid for goods in the last 12 months, less refunds (`levelsNote`).
      {
        icon: "award",
        name: L("Up to four levels", "Opptil fire nivåer"),
        line: L("The more a customer paid for goods in the last 12 months, the higher their percent back.", "Jo mer en kunde har betalt for varer de siste 12 månedene, jo høyere prosent får de tilbake."),
      },
      // D401: rewards (free shipping, a free product or an amount off) as a code of the customer's own (`rewardsIntro`).
      {
        icon: "gift",
        name: L("Rewards to spend credits on", "Belønninger å bruke kreditten på"),
        line: L("Free shipping, a free product or an amount off, each as a code of the customer's own.", "Gratis frakt, et gratis produkt eller et beløp av, hver som en egen kode for kunden."),
      },
      // signupMinor (the trigger `customers_bonus_signup`, once), birthdayMinor (`bonus_birthday_grants()`, once a year).
      {
        icon: "heart",
        name: L("A welcome and a birthday", "En velkomst og en bursdag"),
        line: L("Credits for opening an account, and on a customer's birthday each year if they give it.", "Kreditt for å opprette en konto, og på kundens bursdag hvert år hvis de oppgir den."),
      },
      // expiresMonths: none by default, oldest first, with a reminder email.
      {
        icon: "calendarDays",
        name: L("An end date if you want one", "En sluttdato om du vil"),
        line: L("Credits can expire after the months you choose, oldest first, with an email before they do.", "Kreditten kan utløpe etter antall måneder du velger, eldste først, med en e-post før det skjer."),
      },
    ],
  });

// Refer a friend (D131, src/lib/affiliates.ts AFFILIATE_DEFAULTS; `affiliate` shopper words).
const friends = () =>
  k.band({
    title: L(`Refer a friend. ${quiet("Paid in credits.")}`, `Tips en venn. ${quiet("Betalt i bonuskreditt.")}`),
    under: [
      // friendPercent 10, rewardBps 500 by default (`friendGets`, `youEarn`).
      { text: L("A friend gets 10 % off their first order, and the customer who sent them earns 5 % of it in credits.", "En venn får 10 % rabatt på første bestilling, og kunden som sendte dem, tjener 5 % av den i bonuskreditt."), bold: true },
      { text: L(" Both percents are yours to change.", " Begge prosentene kan du endre.") },
    ],
    facts: [
      // `linkLabel`, `copy`: My account's Refer a friend; the cookie only after marketing consent (KNOWN_COOKIES).
      { icon: "plug", name: L("A link to share", "En lenke å dele"), line: L("Each customer has their own link in My account.", "Hver kunde har sin egen lenke på Min konto.") },
      // AffiliateRejection: self, not_new, blocked (`rules`).
      { icon: "shieldCheck", name: L("Only new customers", "Bare nye kunder"), line: L("Nobody can refer themselves, and a returning customer doesn't count.", "Ingen kan tipse seg selv, og en kunde som har handlet før, teller ikke.") },
      // `cap`: the referrer's monthly limit (`monthlyLimit`).
      { icon: "wallet", name: L("A monthly limit", "En månedlig grense"), line: L("Set the most a customer can earn this way each month.", "Sett hvor mye en kunde kan tjene på denne måten hver måned.") },
      // Granted and reversed by triggers; "A referrer or an affiliate never sees who a friend is."
      { icon: "lock", name: L("Friends stay private", "Vennene forblir private"), line: L("A customer sees how many friends ordered, never who.", "En kunde ser hvor mange venner som bestilte, aldri hvem.") },
    ],
  });

const works = () =>
  k.worksWith({
    pairs: [
      // D401: a reward owns a hidden discount code, taken off only as the code engine says.
      {
        icon: "percent",
        name: L("Discounts and offers", "Rabatter og tilbud"),
        line: L("Credits come off last, after offers and codes, and never off shipping.", "Kreditten trekkes fra sist, etter tilbud og koder, og aldri fra frakten."),
        href: "/discounts",
        link: L("See discounts and offers", "Se rabatter og tilbud"),
      },
      // Unused credits on the finance report (docs/bonus.md); `bonus_*` ledger.
      {
        icon: "activity",
        name: L("Analytics", "Analyse"),
        line: L("See the credits customers earned, used and still hold.", "Se kreditten kundene har tjent, brukt og fortsatt har."),
        href: "/analytics",
        link: L("See analytics", "Se analyse"),
      },
      // D386: creators are paid commission, not credits; their own page.
      {
        icon: "users",
        name: L("Affiliates", "Affiliateprogram"),
        line: L("Creators who send buyers earn a commission instead, on a page of their own.", "Skapere som sender kjøpere, tjener provisjon i stedet, på en egen side."),
        href: "/affiliate-program",
        link: L("See affiliates", "Se affiliateprogrammet"),
      },
    ],
    // get_bonus_program, set_bonus_program (src/lib/owner-tools.ts), set_bonus_program follows the marketing area's level
    // (src/lib/autopilot-autonomy.ts): "an AI tool changing the program is gated".
    ai: L(
      "Ask it to set up your program in a sentence. Changing it waits for your yes unless you let it.",
      "Be den sette opp programmet ditt i én setning. Endringer venter på ditt ja, med mindre du lar den.",
    ),
  });

const questions = () =>
  k.questions({
    items: [
      // Nothing for guests: only signed-in customers have a balance (`signInToEarn`).
      {
        q: L("Do customers need an account?", "Trenger kundene en konto?"),
        a: [
          { text: L("Yes, to earn and use credits.", "Ja, for å tjene og bruke bonuskreditt."), bold: true },
          { text: L(" The cart asks a guest to sign in to earn their percent back.", " Handlekurven ber en gjest logge inn for å få prosentene tilbake.") },
        ],
      },
      // A refund or cancellation takes back the credits the refunded part earned; credits used come back by refunded share.
      {
        q: L("What happens when an order is returned?", "Hva skjer når en bestilling returneres?"),
        a: [
          { text: L("The credits it earned are taken back.", "Kreditten den ga, trekkes tilbake."), bold: true },
          { text: L(" Credits used on it come back to the customer, for the part refunded.", " Kreditt som ble brukt på den, kommer tilbake til kunden, for den delen som refunderes.") },
        ],
      },
      // maxRedeemPercent (50 by default, up to 90); never so that less than the payment provider's smallest charge is left to pay.
      {
        q: L("Can a customer pay a whole order with credits?", "Kan en kunde betale en hel bestilling med bonuskreditt?"),
        a: [
          { text: L("Up to the share you set, half by default.", "Opptil andelen du setter, halvparten som standard."), bold: true },
          { text: L(" Shipping is always paid in money.", " Frakten betales alltid med penger.") },
        ],
      },
      // D130: "Never reward a review or a consent with credits."
      {
        q: L("Can I give credits for reviews?", "Kan jeg gi bonuskreditt for anmeldelser?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          { text: L(" A review or a yes to emails is never paid for, so both stay honest.", " En anmeldelse eller et ja til e-post betales aldri for, så begge forblir ærlige.") },
        ],
      },
      // The platform level (D131, docs/referrals.md, `/admin/account/referrals`): commission_bps 1000, months 12, on Kaizena Flow's invoices.
      {
        q: L("Can I refer other store owners to Flow?", "Kan jeg tipse andre butikkeiere om Flow?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          {
            text: L(
              " Share your link from your account, and earn 10 % of what their store pays Flow for 12 months, as credit on your own invoices.",
              " Del lenken din fra kontoen din, og tjen 10 % av det butikken deres betaler Flow i 12 måneder, som kreditt på dine egne fakturaer.",
            ),
          },
        ],
      },
    ],
  });

const end = () =>
  k.end({
    title: L("Give customers a reason to come back.", "Gi kundene en grunn til å komme tilbake."),
    lead: [
      { text: L("Turn on credits, choose the percent and add levels when you like.", "Slå på bonuskreditt, velg prosenten og legg til nivåer når du vil."), bold: true },
      { text: L(" Refer a friend uses the same credits.", " Tips en venn bruker den samme kreditten.") },
    ],
  });

// The page's own CSS: as each product goes into the cart the level bar fills a step, once. Without motion the bar rests where it ends.
const BAR = ".kf-wallet .content-start>:nth-child(2)>div>div";
const CART = ".kf-wallet .content-start>:nth-child(3) li";
export const PAGE_CSS = inkCss(
  `@media (prefers-reduced-motion:no-preference){`,
  `@keyframes kf-fill{0%,14%{width:46%}24%,44%{width:58%}54%,74%{width:70%}84%,100%{width:82%}}`,
  `@keyframes kf-in{0%{opacity:0;transform:translateY(6px)}100%{opacity:1;transform:none}}`,
  `${BAR}{animation:kf-fill 4.2s ease-in-out .8s both}`,
  [1.4, 2.65, 3.9].map((delay, i) => `${CART}:nth-child(${i + 1}){animation:kf-in .45s ease-out ${delay}s both}`).join(""),
  `}`,
);

function build() {
  return inkPageDoc({
    title: L("Loyalty and referrals", "Fordelsprogram og verving"),
    slug: "bonus-program",
    seo: {
      title: L("Loyalty and referrals: Kaizena Flow", "Fordelsprogram og verving: Kaizena Flow"),
      description: L(
        "Bonus credits on what customers pay, with levels and rewards, and refer a friend paid in the same credits.",
        "Bonuskreditt på det kundene betaler, med nivåer og belønninger, og tips en venn betalt med den samme kreditten.",
      ),
    },
    rows: [hero(), stage(), credits(), friends(), works(), questions(), end()],
    css: PAGE_CSS,
  });
}

export const bonusProgramPage = () => k.bilingual(build);

inkChecks("bonus-program", bonusProgramPage);

it("fills the level bar as the cart fills, only with motion allowed", () => {
  expect(PAGE_CSS).toContain("@media (prefers-reduced-motion:no-preference){@keyframes kf-fill");
  expect(JSON.stringify(bonusProgramPage())).toContain("kf-stage kf-wallet");
});
