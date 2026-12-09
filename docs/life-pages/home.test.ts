// Kaizena Life's front page (`/`, the store *Kaizena Life*), made in ink on 9 December 2026 from the site map (docs/life-pages/site-map.md,
// *The pages*): what Kaizena Life is in one look, and Start free.
//
// Every claim is read from the app (lifesaver-app): the areas and their plans (`subscription_feature_registry`, `plan_entitlements`), the
// quick add (`components/capture/quick-capture-form.tsx`, `/api/ai/capture` needs `api.ai.chat`, in Free), the approval step
// (`lib/agent/approval-gate.ts`: held when the person is away or after outside content; autonomy settings allow some), memory
// (`memory_opt_out`, editable), the trial (`profiles.trial_ends_at`, 14 days of every base plan, no card), the home screen (the PWA
// manifest), the data in Ireland and the export (`/api/account/export`). Held back: the phone apps (not published), the video avatar and
// the admin-only parts, prices (the plans page shows them per market), anything that cannot be bought.
//
// Its one signature touch: the Today board, where a quick-add line (*call the dentist Tuesday*) is answered, and the task then appears at
// the top of *Coming up*, marked in the assistant's Indigo. It plays once as the window comes into view (`data-fx-in`), never with reduced
// motion; without it the board reads whole.
import { expect, it } from "vitest";

import { INDIGO, MIST } from "../site-pages/ink";
import { inkCss, inkPageDoc, lifeChecks, lifePage, quiet, t, type Item, type LifeKit } from "./life";

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero.
const hero = (k: LifeKit) =>
  k.hero({
    title: t(`Your whole life, in one app. ${quiet("With an assistant that gets things done.")}`),
    lead: [
      { text: t("Your day, your family and your money, kept together."), bold: true },
      {
        text: t(
          " Tell the assistant what you need, and it files it, plans your week and drafts your emails. You decide what it may do on its own.",
        ),
      },
    ],
    link: { text: t("14 days of everything, then Free for as long as you like"), href: "/plans" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: Today, as the app draws it (`app/app/today/page.tsx`, `messages/en/today.json`): the quick add answered, today's
// briefing, the tasks due today, the reminders and the coming week, the new task first. The app's menu is its own (`nav-defs.tsx`: Today,
// Calendar, Planning, Life, Health, Cash Flow). The names are an illustration (D916); a window shows no amount, which the claims filter would read as a price.
const stage = (k: LifeKit) =>
  k.stage(
    [
      k.win({
        bar: t("Today"),
        side: [t("Today"), t("Calendar"), t("Planning"), t("Life"), t("Health"), t("Cash Flow")],
        parts: [
          {
            kind: "chat",
            title: t("Add anything"),
            messages: [
              { text: t("call the dentist Tuesday"), mine: true },
              { text: t("Added to Tuesday: Call the dentist."), mine: false },
            ],
          },
          { kind: "briefing", icon: "sparkles", title: t("Today's briefing"), lines: 3, half: true, boxed: true },
          {
            kind: "checklist",
            title: t("Tasks due today"),
            mark: "circle",
            half: true,
            items: [
              { text: t("Pick up the parcel"), done: true },
              { text: t("Send the school form"), done: false },
              { text: t("Pay the electricity bill"), done: false },
            ],
          },
          {
            kind: "rows",
            icon: "calendarDays",
            title: t("Coming up (7 days)"),
            half: true,
            items: [
              { text: t("Call the dentist · Tue"), tone: "accent" },
              { text: t("Parents' evening · Thu"), tone: "neutral" },
              { text: t("Mum's birthday · Fri"), tone: "neutral" },
            ],
          },
          {
            kind: "rows",
            icon: "bell",
            title: t("Reminders"),
            half: true,
            items: [
              { text: t("Swimming kit · 07:30"), tone: "neutral" },
              { text: t("Water the plants · 18:00"), tone: "neutral" },
            ],
          },
        ],
        alt: t(
          "Today in Kaizena Life: someone types call the dentist Tuesday, the assistant answers that it is added, and the call appears first in the coming week, beside today's briefing, tasks and reminders.",
        ),
        extra: { motion: { enter: { effect: "fade", trigger: "view", speed: "fast" }, scroll: { effect: "scale-down", intensity: "subtle" } } },
      }),
    ],
    { className: "kl-today" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. The parts, each linked to its page (site-map.md, *The header*): what is in every plan and what is in Plus (`plan_entitlements`).
const PARTS = (): Item[] => [
  {
    icon: "calendarDays",
    name: t("Today and calendar"),
    line: t("Your day on one board, and a calendar that helps you plan the week: clashes, pickups and when to leave."),
    href: "/today",
    link: t("See Today and the calendar"),
  },
  {
    icon: "listChecks",
    name: t("Tasks and projects"),
    line: t("Tasks, projects, checklists you can use again, reminders, and notes you can record and have written out."),
    href: "/tasks-and-projects",
    link: t("See tasks and projects"),
  },
  {
    icon: "users",
    name: t("For families"),
    line: t("One calendar in everyone's colour, a screen for the hallway, challenges and wish lists."),
    href: "/families",
    link: t("See Kaizena Life for families"),
  },
  {
    icon: "shoppingCart",
    name: t("Shopping list"),
    line: t("One live list for the household that suggests what you are probably running out of."),
    href: "/shopping-list",
    link: t("See the shopping list"),
  },
  {
    icon: "wallet",
    name: t("Money"),
    line: t("Income, spending, savings and a budget, with a forecast for the next three months. In Plus."),
    href: "/money",
    link: t("See Money"),
  },
  {
    icon: "dumbbell",
    name: t("Training"),
    line: t("A training plan, week by week, with your Strava runs set against it. In Plus."),
    href: "/training",
    link: t("See Training"),
  },
  {
    icon: "usersRound",
    name: t("Contacts"),
    line: t("The people in your life, what you last talked about and who to follow up."),
    href: "/contacts",
    link: t("See Contacts"),
  },
  {
    icon: "radio",
    name: t("Podcast Studio"),
    line: t("Turn your notes into a podcast episode with an AI co-host. In every plan."),
    href: "/studio",
    link: t("See the Podcast Studio"),
  },
];

const parts = (k: LifeKit) =>
  k.list({
    title: t(`Everything that runs your life. ${quiet("In one place.")}`),
    under: [
      { text: t("Use the parts you need and hide the rest."), bold: true },
      { text: t(" Each one knows about the others, so the assistant can work across all of them.") },
    ],
    items: PARTS(),
    after: [k.smallLink(t("See every feature"), "/features", { style: { margin: { top: 12, left: 0, right: 0, bottom: 0 } } })],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. You stay in charge: the approval step, memory, voice, and where the data is (site-map.md, *The words*).
const CHARGE = (): Item[] => [
  {
    icon: "shieldCheck",
    name: t("It asks first"),
    line: t("When it works on its own, or after reading an email or a web page, it asks before it sends, posts, spends or deletes anything."),
  },
  {
    icon: "book",
    name: t("Memory you can read"),
    line: t("It remembers what matters to you. Read, change or delete what it keeps, or turn memory off."),
  },
  {
    icon: "messageCircle",
    name: t("Type or talk"),
    line: t("Write to it, or speak and hear its answers read aloud."),
  },
  {
    icon: "lock",
    name: t("Your data stays yours"),
    line: t("Stored in Ireland, never sold, and yours to download or delete."),
  },
];

const charge = (k: LifeKit) =>
  k.band({
    title: t(`An assistant that acts. ${quiet("On your terms.")}`),
    under: [
      { text: t("You decide what it may do on its own."), bold: true },
      { text: t(" When it works without you, the rest waits for your yes.") },
    ],
    facts: CHARGE(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Questions: the Free plan and the trial, what Plus adds (`plan_entitlements`: finances, training, household, analytics, activity, work),
// phones (the PWA), the app's languages (`messages/`: en, nb, sv, de, es), the data (eu-west-1, RLS, the export, 30 days' grace).
const questions = (k: LifeKit) =>
  k.questions({
    items: [
      {
        q: t("Is it really free?"),
        a: [
          { text: t("Yes."), bold: true },
          {
            text: t(
              " The Free plan has no end date and needs no card. Every new account starts with 14 days of everything, then you choose to stay on Free or move to Plus.",
            ),
          },
        ],
      },
      {
        q: t("What does Plus add?"),
        a: [
          { text: t("Money, Training, Household and Analytics,"), bold: true },
          { text: t(" your activity log, and Work, which shows your Kaizena Flow store. The plans page has the prices.") },
        ],
      },
      {
        q: t("Does it work on my phone?"),
        a: [
          { text: t("Yes."), bold: true },
          { text: t(" It works in your phone's browser, and you can add it to your home screen like an app.") },
        ],
      },
      {
        q: t("Which languages does the app speak?"),
        a: [
          { text: t("English, Norwegian, Swedish, German and Spanish."), bold: true },
          { text: t(" You choose yours when you start, and can change it in Settings.") },
        ],
      },
      {
        q: t("Where is my data kept?"),
        a: [
          { text: t("In Ireland, in the EU."), bold: true },
          {
            text: t(
              " Your data is kept apart from everyone else's. You can download all of it, or delete your account in Settings: it is gone 30 days later.",
            ),
          },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. The end: Start free, and the plans (the kit's default link).
const end = (k: LifeKit) =>
  k.end({
    title: t(`Start with today. ${quiet("The rest can follow.")}`),
    lead: [
      { text: t("Free, with no card."), bold: true },
      { text: t(" Every new account starts with 14 days of everything.") },
    ],
  });

// The page's own CSS: the look (inkCss), then the touch. With motion, once the window is in view (`[data-fx-in]`), the assistant's answer
// arrives after the line is typed, then the new task slides into the coming week; its dot is the assistant's Indigo.
const C = ".kl-today .kz-app-preview";
const OWN = [
  `${C} .grid.min-w-0>div:nth-child(4) li:first-child span{color:${INDIGO}}${C} .grid.min-w-0>div:nth-child(4) li:first-child>span:last-child{background:${INDIGO}!important}`,
  `${C} .grid.min-w-0>div:nth-child(1) p{color:${MIST}}`,
  `@keyframes kl-reply{0%,40%{opacity:0;transform:translateY(6px)}100%{opacity:1;transform:none}}@keyframes kl-arrive{0%,60%{opacity:0;transform:translateX(-10px)}100%{opacity:1;transform:none}}`,
  `@media (prefers-reduced-motion:no-preference){.kl-today [data-fx-in] .grid.min-w-0>div:nth-child(1) p+p{animation:kl-reply 1.6s ease both}`,
  `.kl-today [data-fx-in] .grid.min-w-0>div:nth-child(4) li:first-child{animation:kl-arrive 2.6s ease both}}`,
];

function build(k: LifeKit) {
  return inkPageDoc({
    title: t("Kaizena Life"),
    slug: "home",
    seo: {
      title: t("Kaizena Life: your life in one app, with an assistant"),
      description: t("Your day, your family, your money and your training in one app, with an assistant that gets things done. Free, with 14 days of everything."),
    },
    rows: [hero(k), stage(k), parts(k), charge(k), questions(k), end(k)],
    css: inkCss(...OWN),
  });
}

export const homePage = () => lifePage("home", build);

lifeChecks("home", homePage);

it("starts free, leads to every part's page and plays only in view", () => {
  const page = JSON.stringify(homePage());
  expect(page).toContain("https://kaizenalife.com/sign-up");
  for (const href of ["/today", "/tasks-and-projects", "/families", "/shopping-list", "/money", "/training", "/contacts", "/studio", "/features", "/plans"])
    expect(page).toContain(`"href":"${href}"`);
  expect(page).not.toContain('"href":"#');
  expect(page).not.toMatch(/avatar|iPhone|Android|App Store|Most popular/i);
  expect(page).toContain('"trigger":"view"');
  expect(homePage().css).toContain("prefers-reduced-motion:no-preference");
});
