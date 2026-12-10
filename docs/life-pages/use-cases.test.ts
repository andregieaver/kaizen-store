// Kaizena Life's use cases (`/use-cases`, the store *Kaizena Life*), made in ink on 10 December 2026 from the site map
// (docs/life-pages/site-map.md, *The pages*: "Rewrite as the hub. Families, founders and freelancers, organisers, clubs (Community), runners
// (Training): a card each, linked"). The hub links down to every case, and each case links back up once (*Links between pages*).
//
// Every card is read from the app (lifesaver-app), and each carries a small window of the screen that case leans on, in the app's own words:
// - Families: the family overview's *This week* (`messages/en/family.json` overview.weekTitle); Family has no plan gate
//   (`app/app/family/layout.tsx`), so it is in every plan.
// - Founders and freelancers: Today's *Work* card from Kaizena Flow (`app/app/today/work-section.tsx`, `messages/en/work.json` flow.card.from,
//   flow.need.*); not behind a plan (`app/app/work/layout.tsx`: "Not behind a plan"; `lib/billing/feature-keys.ts`: "/app/work itself is not
//   behind a plan"; Today shows the card whenever the accounts are linked, `app/app/today/page.tsx` `flowLink.state === "linked"`).
// - Organisers: a checklist (`messages/en/checklists.json`), in every plan (`page.checklists`).
// - Clubs: Community's events, "{count} going" (`messages/en/community.json` events.attendeeCount), in every plan (`page.community`).
// - Runners: Training's *This week's sessions* (`messages/en/training.json` snapshot.title), in Plus (`page.training`, `plan_entitlements`).
// The questions: one account for every case (the onboarding's features, `messages/en/today.json` onboarding.featuresCardDescription), and the
// plans (Money and Training in Plus; the trial: `profiles.trial_ends_at`, 14 days of every base plan, no card).
//
// Held back: the old page's video avatar ("by voice, video, or text"), the Biohacker (its page goes to /training), any testimonial, prices.
// The windows show no amount, which the claims filter would read as a price.
import { expect, it } from "vitest";

import { type Card, cardGrid } from "./batch-e";
import { inkCss, inkPageDoc, lifeChecks, lifePage, quiet, t, type LifeKit } from "./life";

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero.
const hero = (k: LifeKit) =>
  k.hero({
    title: t(`One app, many lives. ${quiet("Find the one like yours.")}`),
    lead: [
      { text: t("Kaizena Life fits around the way you live."), bold: true },
      { text: t(" Here is how families, founders, organisers, clubs and runners use it, and the parts each one leans on.") },
    ],
    link: { text: t("See every feature"), href: "/features" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. A card each, with a small window of the screen that life leans on (a card frame: no bar, no menu, no motion of its own).
const mini = (k: LifeKit, part: Record<string, unknown>, alt: string) =>
  k.win({ frame: "card", bar: "", parts: [part as never], alt, settle: false, extra: { className: "kl-mini" } });

const CARDS = (k: LifeKit): Card[] => [
  {
    top: [
      mini(
        k,
        {
          kind: "rows",
          icon: "users",
          title: t("This week"),
          items: [
            { text: t("Football · Tue 17:30"), tone: "accent" },
            { text: t("Dentist · Thu 08:15"), tone: "success" },
            { text: t("Mum's birthday · Sat"), tone: "warning" },
          ],
        },
        t("The family's week in Kaizena Life: football on Tuesday, the dentist on Thursday and Mum's birthday on Saturday, each in its person's colour."),
      ),
    ],
    icon: "users",
    name: t("Families"),
    tag: k.plan("free"),
    line: t("One calendar in everyone's colour, a screen for the hallway, and lists the whole family shares."),
    link: { text: t("See Kaizena Life for families"), href: "/families" },
  },
  {
    top: [
      mini(
        k,
        {
          kind: "rows",
          icon: "briefcase",
          title: t("Work · from Kaizena Flow"),
          items: [
            { text: t("2 invoices overdue"), tone: "warning" },
            { text: t("Timer running · 1 h 12 min"), tone: "accent" },
            { text: t("3 h 30 min ready to invoice"), tone: "neutral" },
          ],
        },
        t("The Work card on Today, from Kaizena Flow: two invoices overdue, a timer running and time ready to invoice."),
      ),
    ],
    icon: "briefcase",
    name: t("Founders and freelancers"),
    tag: k.plan("free"),
    line: t("Your life in Kaizena Life, your business in Kaizena Flow: one sign-in, and the work that needs you on your Today."),
    link: { text: t("See it for founders and freelancers"), href: "/use-cases/the-entrepreneur" },
  },
  {
    top: [
      mini(
        k,
        {
          kind: "checklist",
          title: t("Winter party · run-of-show"),
          mark: "box",
          items: [
            { text: t("Doors open · 18:00"), done: true },
            { text: t("Welcome speech · 18:30"), done: true },
            { text: t("Band on stage · 21:00"), done: false },
          ],
        },
        t("A run-of-show checklist for a winter party, the doors and the welcome speech ticked off, the band still to come."),
      ),
    ],
    icon: "clipboardList",
    name: t("Organisers"),
    tag: k.plan("free"),
    line: t("Every event a project, with checklists you copy for next time, suppliers in Contacts and reminders on time."),
    link: { text: t("See it for organisers"), href: "/use-cases/the-organiser" },
  },
  {
    top: [
      mini(
        k,
        {
          kind: "rows",
          icon: "calendarDays",
          title: t("Events"),
          items: [
            { text: t("Saturday run · 14 going"), tone: "accent" },
            { text: t("Quiz night · 22 going"), tone: "neutral" },
            { text: t("Beach clean-up · 9 going"), tone: "neutral" },
          ],
        },
        t("A club's events in Kaizena Life's Community, each with how many are going."),
      ),
    ],
    icon: "usersRound",
    name: t("Clubs and groups"),
    tag: k.plan("free"),
    line: t("Groups, events and a feed for your club, with direct messages and a list of who is coming."),
    link: { text: t("See Community"), href: "/community" },
  },
  {
    top: [
      mini(
        k,
        {
          kind: "checklist",
          title: t("This week's sessions"),
          mark: "tick",
          items: [
            { text: t("Easy run · 6 km"), done: true },
            { text: t("Intervals · 6 × 800 m"), done: true },
            { text: t("Long run · 16 km"), done: false },
          ],
        },
        t("A training week in Kaizena Life: an easy run and intervals done, the long run still to come."),
      ),
    ],
    icon: "footprints",
    name: t("Runners"),
    tag: k.plan("plus"),
    line: t("A training plan week by week, your Strava runs set against it, and race predictions."),
    link: { text: t("See Training"), href: "/training" },
  },
];

const cases = (k: LifeKit) =>
  cardGrid(k, {
    title: t(`Five ways to use it. ${quiet("Pick yours, or several.")}`),
    under: [
      { text: t("Each card shows the screen that life leans on."), bold: true },
      { text: t(" Follow it to the whole story.") },
    ],
    cards: CARDS(k),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. Questions: several lives in one account (the onboarding: every feature starts off, you switch on what you use), and the plans.
const questions = (k: LifeKit) =>
  k.questions({
    items: [
      {
        q: t("Can I use it for more than one of these?"),
        a: [
          { text: t("Yes, with one account."), bold: true },
          { text: t(" Switch on the parts you use and leave the rest off. You can change it any time in Settings.") },
        ],
      },
      {
        q: t("Which plan do I need?"),
        a: [
          { text: t("Most of it is in every plan, Free included."), bold: true },
          { text: t(" Money and Training are in Plus. Every new account starts with 14 days of everything, and no card is needed.") },
        ],
      },
      {
        q: t("Is my life not on this page?"),
        a: [
          { text: t("Probably it is, in parts."), bold: true },
          { text: t(" Every feature has its own page, and the assistant works across all of them.") },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. The end: Start free, and the plans (the kit's default link).
const end = (k: LifeKit) =>
  k.end({
    title: t(`Your life, your way. ${quiet("Start with today.")}`),
    lead: [
      { text: t("Free, with no card."), bold: true },
      { text: t(" Every new account starts with 14 days of everything.") },
    ],
  });

// The page's own CSS: the small windows sit quietly in their cards, a step darker than the card, without the big windows' shadow, their
// corners as round as the block's (whose frame clips them); the tags keep their line.
// Side by side, every small window is as tall as the tallest, so the cards' names share a line.
const OWN = [
  `.kl-mini .kz-app-preview{box-shadow:none!important;background:#101117;border-radius:14px}.kl-mini .p-5{padding:14px 16px}.kl-tag p{margin:0}`,
  `@media (min-width:768px){.kl-mini .kz-app-preview{min-height:168px}}`,
];

function build(k: LifeKit) {
  return inkPageDoc({
    title: t("Use cases"),
    slug: "use-cases",
    seo: {
      title: t("Kaizena Life for families, founders, organisers and more"),
      description: t("See how families, founders and freelancers, organisers, clubs and runners use Kaizena Life, and the parts each one leans on."),
    },
    rows: [hero(k), cases(k), questions(k), end(k)],
    css: inkCss(...OWN),
  });
}

export const useCasesPage = () => lifePage("use-cases", build);

lifeChecks("use-cases", useCasesPage);

it("links down to every case and to nothing that is not live", () => {
  const page = JSON.stringify(useCasesPage());
  for (const href of ["/families", "/use-cases/the-entrepreneur", "/use-cases/the-organiser", "/community", "/training", "/features", "/plans"])
    expect(page).toContain(`"href":"${href}"`);
  expect(page).toContain("https://kaizenalife.com/sign-up");
  expect(page).not.toContain('"href":"#');
  expect(page).not.toMatch(/biohacker|the-family|the-community|avatar|iPhone|Android|App Store|Most popular|calm/i);
  const links = [...new Set([...page.matchAll(/"href":"([^"]+)"/g)].map((m) => m[1]))];
  expect(links.filter((href) => href.startsWith("http"))).toEqual(["https://kaizenalife.com/sign-up"]);
});
