// Kaizena Life's features (`/features`, the store *Kaizena Life*), made in ink on 10 December 2026 from the site map
// (docs/life-pages/site-map.md, *The pages*: "Rewrite as the hub. Every part in one tour, each linking down; the plan table moves to Pricing.
// Touch: the app's own menu as a rail; choosing a row redraws the window beside it"). It links down to every feature page and use case, grouped
// as the header's mega menu is (*Your day*, *Home*, *You*, *Made for*), and never shows the plan table, which Pricing has now.
//
// The rail is the builder's own tabs (D91, D208: each tab holds a window), moving on by themselves while in view (`cycle`, never with reduced
// motion, stopped for good when a visitor chooses one), laid out by the page's CSS as the app's sidebar: the tabs one under another at the left,
// the chosen one's window at the right; on a phone the tabs run across the top and scroll. The tab names are the app's own menu
// (`components/app-shell/nav-defs.tsx`, `messages/en/common.json` nav.*: Today, Calendar, Planning, Family, Cash Flow, Training, Contacts,
// Community, Studio, Assistant), with the shopping list's own title (`messages/en/checklists.json`), in the header's order.
//
// Every claim is read from the app (lifesaver-app):
// - What is in every plan and what is Plus: the areas' gates (`requireFeaturePage()` in `app/app/{training,household,analytics,activity}/layout.tsx`,
//   `page.finances` in `app/app/money/page.tsx`) against the plans' entitlements (Plus: finances, training, household, analytics, activity).
//   Family and the shopping list have no gate (`app/app/family/layout.tsx`); Work is "not behind a plan" (`app/app/work/layout.tsx`).
// - The windows' words: Today (`messages/en/today.json` briefing.title, section.tasksDueToday, section.comingUp, section.reminders), the
//   calendar (`calendar.json` week.number, view.week, layers.label, layer.*), projects (`tasks.json` projects.status.active), the packing list
//   (`checklists.json`, the new list's placeholder *Weekend trip packing*), the family (`family.json` overview.weekTitle, overview.listsTitle,
//   overview.groceriesCount), the shopping list (`family.json` defaults.grocerySections, `checklists.json` groceries.suggestions.title), money
//   (`finances.json` forecast.*, tabs.expenses, tabs.savings), training (`training.json` general.currentPlanWeek, snapshot.title,
//   adherence.title), contacts (`contacts.json` followUp.heading, timeline.heading, timeline.kind.*), community (`community.json`
//   groups.title, events.title, events.attendeeCount), the studio (`studio.json` source.heading, brief.outline, takes.title) and the assistant
//   (core tools add_to_groceries and create_reminder, `lib/agent/mcp-tools.ts`).
// - New accounts start with every part off and choose theirs (`supabase/migrations/20261112170955_onboarding_trial_and_quiet_defaults.sql`);
//   invited family members see Today, Family and Profile (same file); children without accounts (`family.json` child.*).
// - The phone: the PWA manifest (home screen); no store apps (they are not published).
//
// Held back: the old page's video avatar, nutrition, longevity and the Running Analyzer (admin-only), the add-ons it priced, "kept perfectly in
// sync", barcode prices (site-map.md, *Still open* 2), any amount of money (a window shows none, which the claims filter would read as a price).
import { expect, it } from "vitest";

import { DISPLAY, INDIGO, INK, MIST, PAPER, SEAM, STONE, px } from "../site-pages/ink";
import { doc, margin, pad, para } from "../site-pages/parts";
import { inkCss, inkPageDoc, lifeChecks, lifePage, quiet, t, type Item, type LifeKit, type WinPart } from "./life";

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero.
const hero = (k: LifeKit) =>
  k.hero({
    title: t(`Everything Kaizena Life does. ${quiet("In one tour.")}`),
    lead: [
      { text: t("Pick a part of the app and see its screen."), bold: true },
      { text: t(" Each part has its own page with the details, and every part works with the others.") },
    ],
    link: { text: t("14 days of everything, no card"), href: "/plans" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: the app's menu as a rail. Each tab is a part of the app: its name in the menu, what it is in a sentence and a link
// to its page, and its window. The windows share a height as nearly as they can, so the rail's panel does not jump.
type Stop = { tab: string; lead: string; line: string; link: string; href: string; bar: string; parts: WinPart[]; alt: string };

const STOPS = (): Stop[] => [
  {
    tab: t("Today"),
    lead: t("Your day on one board."),
    line: t(" What is due, what is coming this week, your reminders and a short briefing at the top."),
    link: t("See Today and the calendar"),
    href: "/today",
    bar: t("Today"),
    parts: [
      { kind: "briefing", icon: "sparkles", title: t("Today's briefing"), lines: 2, boxed: true },
      {
        kind: "checklist",
        title: t("Tasks due today"),
        mark: "tick",
        half: true,
        items: [
          { text: t("Book the car service"), done: true },
          { text: t("Reply to the school"), done: false },
          { text: t("Buy a birthday card"), done: false },
        ],
      },
      {
        kind: "rows",
        icon: "calendarDays",
        title: t("Coming up (7 days)"),
        half: true,
        items: [
          { text: t("Dentist · Tue"), tone: "accent" },
          { text: t("Parents' evening · Thu"), tone: "neutral" },
          { text: t("Football match · Sat"), tone: "neutral" },
        ],
      },
      {
        kind: "rows",
        icon: "bell",
        title: t("Reminders"),
        items: [
          { text: t("Bins out · 20:00"), tone: "neutral" },
          { text: t("Swimming kit · 07:30"), tone: "neutral" },
        ],
      },
    ],
    alt: t("Today in Kaizena Life: today's briefing, the tasks due today, what is coming up in the next seven days, and the day's reminders."),
  },
  {
    tab: t("Calendar"),
    lead: t("Day, week or month."),
    line: t(" Your plans, your family's and your Google Calendar in layers you switch on and off. Plan the week shows who has what, and what nobody has yet."),
    link: t("See Today and the calendar"),
    href: "/today",
    bar: t("Calendar"),
    parts: [
      { kind: "title", title: t("Week 50"), aside: t("Week"), asideTone: "accent", asidePill: true },
      {
        kind: "rows",
        icon: "calendarDays",
        title: t("This week"),
        half: true,
        items: [
          { text: t("Mon · Swimming · 17:00"), tone: "accent" },
          { text: t("Wed · Piano · 16:30"), tone: "success" },
          { text: t("Thu · Parents' evening · 18:00"), tone: "warning" },
          { text: t("Sat · Football match · 10:00"), tone: "accent" },
        ],
      },
      {
        kind: "rows",
        icon: "eye",
        title: t("Show on the calendar"),
        half: true,
        items: [
          { text: t("Mine"), tone: "accent" },
          { text: t("Family"), tone: "success" },
          { text: t("Google"), tone: "warning" },
          { text: t("Training"), tone: "neutral" },
        ],
      },
    ],
    alt: t("The calendar's week in Kaizena Life, each layer in its own colour, with the layers to show beside it: mine, family, Google and training."),
  },
  {
    tab: t("Planning"),
    lead: t("Tasks and projects."),
    line: t(" Projects on a board, a list, a calendar or a timeline, checklists you reset and use again, reminders, and notes you can record."),
    link: t("See tasks and projects"),
    href: "/tasks-and-projects",
    bar: t("Projects"),
    parts: [
      { kind: "title", title: t("Kitchen renovation"), aside: t("Active"), asideTone: "success", asidePill: true },
      {
        kind: "kanban",
        columns: [
          { cards: [{ text: t("Measure the walls") }, { text: t("Choose the tiles") }] },
          { cards: [{ text: t("Order the worktop") }] },
          { cards: [{ text: t("Book the electrician") }] },
        ],
      },
      {
        kind: "checklist",
        title: t("Weekend trip packing"),
        mark: "tick",
        items: [
          { text: t("Passports"), done: true },
          { text: t("Chargers"), done: true },
          { text: t("Swimming things"), done: false },
        ],
      },
    ],
    alt: t("A project in Kaizena Life, a kitchen renovation on a board, with a packing checklist under it, two things ticked."),
  },
  {
    tab: t("Family"),
    lead: t("For families."),
    line: t(" One calendar in everyone's colour, children without phones, a screen for the hallway, challenges and wish lists."),
    link: t("See Kaizena Life for families"),
    href: "/families",
    bar: t("Family"),
    parts: [
      {
        kind: "rows",
        icon: "calendarDays",
        title: t("This week"),
        items: [
          { text: t("Emma · Swimming · Mon 17:00"), tone: "accent" },
          { text: t("Ola · Football training · Tue 17:30"), tone: "success" },
          { text: t("Mum · Book club · Wed 19:00"), tone: "warning" },
          { text: t("Everyone · Grandma's birthday · Sun"), tone: "neutral" },
        ],
      },
      {
        kind: "rows",
        icon: "listChecks",
        title: t("The family's lists"),
        items: [
          { text: t("Shopping list · 12 things to buy"), tone: "neutral" },
          { text: t("Christmas wishes"), tone: "neutral" },
          { text: t("Tidy-room challenge"), tone: "neutral" },
        ],
      },
    ],
    alt: t("The family in Kaizena Life: this week's plans, each person in their own colour, and the family's lists: shopping, Christmas wishes and a challenge."),
  },
  {
    tab: t("Shopping list"),
    lead: t("One live list for the household."),
    line: t(" It suggests what you are probably running out of, keeps a monthly budget and reads your receipts."),
    link: t("See the shopping list"),
    href: "/shopping-list",
    bar: t("Shopping list"),
    parts: [
      {
        kind: "checklist",
        title: t("Fruit and vegetables"),
        mark: "tick",
        half: true,
        items: [
          { text: t("Apples"), done: true },
          { text: t("Carrots"), done: false },
          { text: t("Bananas"), done: false },
        ],
      },
      {
        kind: "checklist",
        title: t("Dairy and eggs"),
        mark: "tick",
        half: true,
        items: [
          { text: t("Milk"), done: true },
          { text: t("Eggs"), done: false },
          { text: t("Butter"), done: false },
        ],
      },
      {
        kind: "rows",
        icon: "sparkles",
        title: t("Probably running out"),
        items: [
          { text: t("Coffee"), tone: "accent" },
          { text: t("Washing-up liquid"), tone: "accent" },
        ],
      },
    ],
    alt: t("The shopping list in Kaizena Life, in the shop's sections with apples and milk in the basket, and what you are probably running out of: coffee and washing-up liquid."),
  },
  {
    tab: t("Cash Flow"),
    lead: t("Money, in Plus."),
    line: t(" Income, spending, savings, debt and a budget, with a forecast for the next three months. You enter what you spend, or scan a receipt."),
    link: t("See Money"),
    href: "/money",
    bar: t("Cash Flow"),
    parts: [
      {
        kind: "pairs",
        title: t("Cash-flow forecast"),
        legendFirst: t("Income"),
        legendSecond: t("Expenses"),
        values: [
          [72, 58],
          [72, 66],
          [74, 55],
        ],
        caption: t("Projected income vs expenses, next 3 months."),
      },
      {
        kind: "rows",
        icon: "wallet",
        title: t("Expenses"),
        half: true,
        items: [
          { text: t("Rent · every month"), tone: "neutral" },
          { text: t("Groceries"), tone: "neutral" },
        ],
      },
      {
        kind: "rows",
        icon: "gift",
        title: t("Savings"),
        half: true,
        items: [
          { text: t("Summer holiday"), tone: "success" },
          { text: t("Rainy-day fund"), tone: "success" },
        ],
      },
    ],
    alt: t("Cash Flow in Kaizena Life: the forecast of income against expenses for the next three months, with repeating expenses and savings."),
  },
  {
    tab: t("Training"),
    lead: t("Training, in Plus."),
    line: t(" A plan built week by week, your Strava runs matched to its sessions, and race predictions from your running."),
    link: t("See Training"),
    href: "/training",
    bar: t("Training"),
    parts: [
      { kind: "title", title: t("Current plan week"), aside: t("Week 6"), asideTone: "accent", asidePill: true },
      {
        kind: "checklist",
        title: t("This week's sessions"),
        mark: "tick",
        half: true,
        items: [
          { text: t("Easy run · 8 km"), done: true },
          { text: t("Intervals · 6 × 800 m"), done: true },
          { text: t("Long run · 16 km"), done: false },
        ],
      },
      {
        kind: "rows",
        icon: "footprints",
        title: t("Running this week"),
        half: true,
        items: [
          { text: t("Strava · Easy run · Tue"), tone: "success" },
          { text: t("Strava · Intervals · Thu"), tone: "success" },
        ],
      },
    ],
    alt: t("Training in Kaizena Life: week 6 of the plan, two of this week's sessions done, matched by runs from Strava."),
  },
  {
    tab: t("Contacts"),
    lead: t("The people in your life."),
    line: t(" Import them from your phone or a spreadsheet, see what you last talked about, and set the next step."),
    link: t("See Contacts"),
    href: "/contacts",
    bar: t("Contacts"),
    parts: [
      { kind: "title", title: t("Anna Berg"), aside: t("Next step: today"), asideTone: "warning", asidePill: true },
      {
        kind: "rows",
        icon: "bell",
        title: t("Next step"),
        items: [{ text: t("Ask how the move went · Today"), tone: "warning" }],
      },
      {
        kind: "rows",
        icon: "clipboardList",
        title: t("History"),
        items: [
          { text: t("Call · you reached out · 2 Dec"), tone: "neutral" },
          { text: t("Meeting · Lunch in town · 14 Nov"), tone: "neutral" },
          { text: t("Email · they reached out · 3 Nov"), tone: "neutral" },
        ],
      },
    ],
    alt: t("A contact in Kaizena Life: Anna Berg, a next step due today, and the history of calls, meetings and emails with her."),
  },
  {
    tab: t("Community"),
    lead: t("Groups, events and messages."),
    line: t(" Join a group, see who is coming to its events and talk to its members. AI personas in it are marked as AI."),
    link: t("See Community"),
    href: "/community",
    bar: t("Community"),
    parts: [
      { kind: "title", title: t("Sunday runners"), aside: t("Group"), asideTone: "accent", asidePill: true },
      {
        kind: "rows",
        icon: "calendarDays",
        title: t("Events"),
        items: [
          { text: t("Christmas run · Sat 10:00 · 14 going"), tone: "accent" },
          { text: t("Hill session · Wed 18:30 · 6 going"), tone: "neutral" },
        ],
      },
      {
        kind: "rows",
        icon: "usersRound",
        title: t("Groups"),
        items: [
          { text: t("Sunday runners"), tone: "accent" },
          { text: t("Parents at the school"), tone: "neutral" },
          { text: t("Book club"), tone: "neutral" },
        ],
      },
    ],
    alt: t("Community in Kaizena Life: a running group with its next events and how many are going, and the groups you are in."),
  },
  {
    tab: t("Studio"),
    lead: t("Podcast Studio, in every plan."),
    line: t(" Add links, files or your own notes, or just a topic. It writes the episode's brief, you record it with an AI co-host, and download the take."),
    link: t("See the Podcast Studio"),
    href: "/studio",
    bar: t("Studio"),
    parts: [
      {
        kind: "rows",
        icon: "book",
        title: t("Sources"),
        half: true,
        items: [
          { text: t("Sleep notes.pdf"), tone: "neutral" },
          { text: t("A link to an article"), tone: "neutral" },
          { text: t("My own notes"), tone: "neutral" },
        ],
      },
      {
        kind: "rows",
        icon: "listChecks",
        title: t("Outline"),
        half: true,
        items: [
          { text: t("Why we need sleep"), tone: "accent" },
          { text: t("What a nap does"), tone: "accent" },
          { text: t("Three habits to try"), tone: "accent" },
        ],
      },
      {
        kind: "bars",
        icon: "radio",
        title: t("Takes"),
        aside: "",
        values: [30, 55, 42, 70, 48, 62, 38, 74, 50, 66, 44, 58],
        soft: 0,
        captionStart: t("Take 1"),
        captionEnd: t("Ready to download"),
      },
    ],
    alt: t("The Podcast Studio in Kaizena Life: three sources, a PDF, a link and notes, the episode's outline made from them, and a recorded take ready to download."),
  },
  {
    tab: t("Assistant"),
    lead: t("An assistant across all of it."),
    line: t(" Ask in your own words, by typing or talking. You decide what it may do on its own."),
    link: t("How the assistant works"),
    href: "/assistant",
    bar: t("Assistant"),
    parts: [
      {
        kind: "chat",
        title: t("Assistant"),
        messages: [
          { text: t("Add milk to the shopping list and remind me to call Mum at six."), mine: true },
          { text: t("Milk is on the shopping list, and you will get a reminder at 18:00 to call Mum."), mine: false },
        ],
      },
      {
        kind: "rows",
        icon: "bell",
        title: t("Reminders"),
        items: [{ text: t("Call Mum · 18:00"), tone: "accent" }],
      },
    ],
    alt: t("The assistant in Kaizena Life: asked to add milk to the shopping list and to remind you to call Mum, it says both are done."),
  },
];

/** One tab of the rail: the part's menu name, its sentence and link, and its window (no motion of its own: the tabs move). */
const stop = (k: LifeKit, s: Stop) => ({
  id: k.id(),
  title: s.tab,
  body: doc(para({ text: s.lead, bold: true }, { text: s.line }), para({ text: s.link, href: s.href })),
  blocks: [k.win({ bar: s.bar, parts: s.parts, alt: s.alt, settle: false })],
});

const rail = (k: LifeKit) =>
  k.stage(
    [
      {
        id: k.id(),
        type: "tabs",
        className: "kl-rail",
        look: "pills",
        tabsAlign: "start",
        cycle: 6,
        items: STOPS().map((s) => stop(k, s)),
        typography: { text: { color: MIST, size: px(17), lineHeight: { unit: "", value: 1.6 } } },
      },
    ],
    { className: "kl-tour", wide: true },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. Every page, grouped as the header's mega menu is (site-map.md, *The header*): each part linked by its name, a line under it.
type Linked = { icon: string; name: string; line: string; href: string };
const GROUPS = (): { name: string; items: Linked[] }[] => [
  {
    name: t("Your day"),
    items: [
      { icon: "calendarDays", name: t("Today and calendar"), line: t("Your day on one board, and a calendar that plans the week with you."), href: "/today" },
      { icon: "listChecks", name: t("Tasks and projects"), line: t("Projects, checklists you use again, reminders and notes."), href: "/tasks-and-projects" },
      { icon: "sparkles", name: t("The assistant"), line: t("Across every part, doing what you ask."), href: "/assistant" },
    ],
  },
  {
    name: t("Home"),
    items: [
      { icon: "users", name: t("For families"), line: t("One calendar in everyone's colour, and a screen for the hallway."), href: "/families" },
      { icon: "shoppingCart", name: t("Shopping list"), line: t("One live list that knows what you are running out of."), href: "/shopping-list" },
      { icon: "wallet", name: t("Money"), line: t("Spending, savings and a budget, with a forecast. In Plus."), href: "/money" },
    ],
  },
  {
    name: t("You"),
    items: [
      { icon: "dumbbell", name: t("Training"), line: t("A plan week by week, with your Strava runs. In Plus."), href: "/training" },
      { icon: "usersRound", name: t("Contacts"), line: t("Your people, what you last talked about, and who to follow up."), href: "/contacts" },
      { icon: "messageCircle", name: t("Community"), line: t("Groups, events and messages."), href: "/community" },
      { icon: "radio", name: t("Podcast Studio"), line: t("Your notes made into an episode with an AI co-host."), href: "/studio" },
    ],
  },
  {
    name: t("Made for"),
    items: [
      { icon: "house", name: t("Families"), line: t("The week, the shopping and the chores, shared."), href: "/families" },
      { icon: "briefcase", name: t("Founders and freelancers"), line: t("Your life beside your business on Kaizena Flow."), href: "/use-cases/the-entrepreneur" },
      { icon: "clipboardList", name: t("Organisers"), line: t("Events run as projects, with checklists to reuse."), href: "/use-cases/the-organiser" },
      { icon: "arrowRight", name: t("All use cases"), line: t("Clubs, runners and more."), href: "/use-cases" },
    ],
  },
];

const groups = (k: LifeKit) => ({
  id: k.id(),
  type: "row",
  layout: "1",
  moreLines: ["4"],
  htmlId: "every-part",
  gap: 48,
  contentMax: 1200,
  style: pad(24, 24, 120),
  background: { type: "color", color: INK },
  at: { md: { gap: 32 }, sm: { gap: 32, contentMax: 440, style: pad(16, 20, 72) } },
  columns: [
    {
      id: k.id(),
      blocks: [
        k.headline(t(`Every part, by where it fits. ${quiet("Each with its own page.")}`)),
        k.under([
          { text: t("Your day, your home and what is yours."), bold: true },
          { text: t(" Use the parts you need, and leave the others off.") },
        ]),
      ],
    },
    ...GROUPS().map((g) => ({
      id: k.id(),
      border: { style: "solid", color: SEAM, width: { top: 1, left: 0, right: 0, bottom: 0 } },
      style: pad(20, 0, 0),
      blocks: [
        k.heading(3, g.name, 15, { extra: { className: "kl-group" } }),
        {
          id: k.id(),
          type: "iconList",
          className: "kl-parts",
          items: g.items.map((p) => ({ id: k.id(), icon: p.icon, text: p.name, href: p.href, description: p.line })),
          iconSize: "md",
          iconColor: INDIGO,
          gap: 20,
          style: margin(4, 0, 0, 0),
          typography: { text: { color: PAPER, size: px(17), weight: 600 }, body: { color: MIST, size: px(16), weight: 400 } },
        },
      ],
    })),
  ],
});

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. What ties the parts together: the assistant, the plans and what it connects to, each linked to its page.
const TIES = (): Item[] => [
  {
    icon: "sparkles",
    name: t("One assistant"),
    line: t("It works across every part, and you decide what it may do on its own."),
    href: "/assistant",
    link: t("How the assistant works"),
  },
  {
    icon: "gift",
    name: t("Mostly free"),
    line: t("Money, Training, Household, Analytics and the activity log are in Plus. The rest is in every plan, Free included."),
    href: "/plans",
    link: t("See the plans"),
  },
  {
    icon: "plug",
    name: t("Your other apps"),
    line: t("Connect Google Calendar, Gmail and Drive, Strava, Spotify and Kaizena Flow, and use them from the app and the assistant."),
    href: "/integrations",
    link: t("See the integrations"),
  },
];

const ties = (k: LifeKit) =>
  k.band({
    title: t(`One app, not ten. ${quiet("Each part knows the others.")}`),
    under: [
      { text: t("Your day comes together on Today,"), bold: true },
      { text: t(" and the assistant can work across all of it.") },
    ],
    facts: TIES(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Questions: the parts a new account switches on (onboarding), what Plus adds (the gates above), the family (invites, children without
// accounts), the phone (the PWA).
const questions = (k: LifeKit) =>
  k.questions({
    items: [
      {
        q: t("Do I have to use every part?"),
        a: [
          { text: t("No."), bold: true },
          { text: t(" A new account starts on Today, and you switch on the parts you want. You can turn parts on or off later, whenever you like.") },
        ],
      },
      {
        q: t("Which parts need Plus?"),
        a: [
          { text: t("Money, Training, Household, Analytics and the activity log."), bold: true },
          { text: t(" Everything else is in every plan, Free included, and every new account starts with 14 days of everything.") },
        ],
      },
      {
        q: t("Can my family use it with me?"),
        a: [
          { text: t("Yes."), bold: true },
          {
            text: t(
              " Invite them with a link. Children can be in the family without an account or a phone, and someone who joins from an invite sees Today, the family and their profile.",
            ),
          },
        ],
      },
      {
        q: t("Does it work on my phone?"),
        a: [
          { text: t("Yes."), bold: true },
          { text: t(" It works in your phone's browser, and you can add it to your home screen like an app.") },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. The end: Start free, and the plans (the kit's default link).
const end = (k: LifeKit) =>
  k.end({
    title: t(`Start with one part. ${quiet("Add the rest when you like.")}`),
    lead: [
      { text: t("Free, with no card."), bold: true },
      { text: t(" Every new account starts with 14 days of everything.") },
    ],
  });

// The page's own CSS: the look (inkCss), then the rail. From 900 pixels the tabs stand one under another at the left as the app's sidebar
// does, the chosen one raised with an Indigo edge, its window at the right; narrower, they run across the top and scroll. The line that fills
// on the chosen tab while the tabs move on by themselves is Indigo. The groups' names are small capitals in Stone, a part's name underlined
// alone on hover.
const R = ".kl-rail";
const OWN = [
  `${R} [role=tab]{font-family:"${DISPLAY}",ui-sans-serif,system-ui,sans-serif;color:${STONE};letter-spacing:-.01em;border-radius:10px}`,
  `${R} [role=tab][aria-selected=true]{background:#20222b;color:${PAPER};font-weight:600;box-shadow:inset 0 0 0 1px ${SEAM}}`,
  `${R} [role=tab]:hover{color:${PAPER}}${R} [data-tab-cycle]{background:${INDIGO}}`,
  `${R} [role=tabpanel] strong{color:${PAPER};font-weight:500}${R} [role=tabpanel] a{color:${INDIGO};font-weight:500;text-decoration:none}${R} [role=tabpanel] a:hover{text-decoration:underline;text-underline-offset:4px}`,
  `${R} [role=tablist]{padding-bottom:4px}`,
  `@media (min-width:900px){${R}>div{display:grid;grid-template-columns:184px minmax(0,1fr);column-gap:48px;align-items:start}`,
  `${R} [role=tablist]{flex-direction:column;overflow:visible;gap:2px;padding:0 24px 0 0;border-right:1px solid ${SEAM}}`,
  `${R} [role=tab]{justify-content:flex-start;text-align:left;font-size:16px;padding-inline:14px}`,
  `${R} [role=tab][aria-selected=true]{box-shadow:inset 2px 0 0 ${INDIGO}}}`,
  `.kl-group{text-transform:uppercase;letter-spacing:.08em!important;color:${STONE}!important;font-size:13px!important}`,
  `.kl-parts a:hover{text-decoration:none}.kl-parts a:hover>span>span:first-child{text-decoration:underline;text-underline-offset:4px}`,
  `.kl-parts li{font-family:"${DISPLAY}",ui-sans-serif,system-ui,sans-serif;letter-spacing:-.01em}.kl-parts [data-kz-text=body]{font-family:Inter,ui-sans-serif,system-ui,sans-serif;letter-spacing:0;line-height:1.5}`,
];

function build(k: LifeKit) {
  return inkPageDoc({
    title: t("Features"),
    slug: "features",
    seo: {
      title: t("Features: everything Kaizena Life does"),
      description: t("Today and the calendar, tasks, your family, the shopping list, money, training, contacts, community, a podcast studio, and an assistant across it all."),
    },
    rows: [hero(k), rail(k), groups(k), ties(k), questions(k), end(k)],
    css: inkCss(...OWN),
  });
}

export const featuresPage = () => lifePage("features", build);

lifeChecks("features", featuresPage);

it("links down to every part's page and every use case, and moves its rail only in view", () => {
  const page = JSON.stringify(featuresPage());
  expect(page).toContain("https://kaizenalife.com/sign-up");
  for (const href of [
    "/today",
    "/tasks-and-projects",
    "/families",
    "/shopping-list",
    "/money",
    "/training",
    "/contacts",
    "/community",
    "/studio",
    "/assistant",
    "/integrations",
    "/use-cases",
    "/use-cases/the-entrepreneur",
    "/use-cases/the-organiser",
    "/plans",
  ])
    expect(page).toContain(`"href":"${href}"`);
  expect(page).not.toContain('"href":"#');
  expect(page).not.toContain('"type":"plans"');
  expect(page).not.toMatch(/avatar|iPhone|Android|App Store|Most popular|\bPro\b|Nutrition|Longevity|Running Analyzer|premium|command center/i);
  // The rail: the builder's tabs, one a part of the app's menu, each holding its window, moving on by themselves.
  const rail = featuresPage().rows[1] as { columns: { blocks: { type: string; cycle?: number; items: { blocks: { type: string }[] }[] }[] }[] };
  const tabs = rail.columns[0].blocks[0];
  expect(tabs.type).toBe("tabs");
  expect(tabs.cycle).toBe(6);
  expect(tabs.items).toHaveLength(11);
  for (const item of tabs.items) expect(item.blocks.map((b) => b.type)).toEqual(["appPreview"]);
});
