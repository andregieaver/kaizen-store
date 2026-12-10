// Kaizena Life's Today and calendar (`/today`, the store *Kaizena Life*), made in ink on 10 December 2026 from the site map
// (docs/life-pages/site-map.md, *The pages*): the Today board and its briefing; the calendar's day, week and month with its layers; planning
// the week (clashes, pickups nobody has taken), the sick day, leave-by times and calendar feeds. A new page: the old site had none.
//
// Every claim is read from the app (lifesaver-app), its source beside it below: Today's sections (`app/app/today/page.tsx`,
// `messages/en/today.json`), the calendar and its layers (`components/calendar/calendar-screen.tsx`, `messages/en/calendar.json`: Mine,
// Work, each family, the subscribed calendars, Google, Training with `page.training`, holidays), Plan the week and what it counts
// (`lib/calendar/conflicts.ts`: a clash, someone away, a child nobody is taking, a family to-do with nobody in charge), the sick day
// (`server/actions/calendar-handoffs.ts` `sickDay`, `messages/en/family.json` `sick.*`), asking someone to take it and pausing between dates
// (`calendar.json` `handoff.*`, `pause.*`), leave-by times (`components/calendar/entry-travel.tsx`, `lib/integrations/google/routes.ts`,
// shown once the Maps key is set), the feeds in and out (`family.json` `feeds.*` and `outside.*`, refreshed by the half-hourly
// `sync-integrations` cron), the school plan read from a photo (`server/actions/school-plan.ts`) and the briefing (`/api/ai/daily-briefing`,
// `api.ai.chat`, in Free). Today, the calendar and the family have no plan gate (their `layout.tsx` has none); only training on the
// calendar and on Today needs Plus (`page.training`). Held back: the Space layer (a room added by hand, which no plan grants), meals (they
// come from the admin-only nutrition planner), the Android alarm and widget (the app is not published), the briefing's money forecast
// (Plus, Money's page says it), and the wall display (the families page's touch).
//
// Its one signature touch: a week in Plan the week, where Anna's football pickup and parents' evening at the same hour, and Leo's swimming
// with nobody to take him, light up in the days and arrive under *Needs you*, in Saffron, what waits for you. It plays once as the window
// comes into view (`data-fx-in`), never with reduced motion; without it the week reads whole, already lit.
import { expect, it } from "vitest";

import { SAFFRON } from "../site-pages/ink";
import { margin } from "../site-pages/parts";
import { APP_MENU, itemBlocks, menuAt } from "./batch-b";
import { inkCss, inkPageDoc, lifeChecks, lifePage, quiet, t, type Item, type LifeKit } from "./life";

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero: the closest page under Start free is the families page (the calendar's octopus pair, site-map.md *Links between pages*).
const hero = (k: LifeKit) =>
  k.hero({
    title: t(`Your day and your week. ${quiet("Planned before they start.")}`),
    lead: [
      { text: t("Today puts your day on one board, and the calendar holds everything with a date."), bold: true },
      { text: t(" Plan the week shows who is in two places at once and what nobody has taken, in time to fix it.") },
    ],
    link: { text: t("See how a family shares the calendar"), href: "/families" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: Plan the week (`components/calendar/plan-week-view.tsx`; `calendar.json` `plan.*`). *Needs you* lists each need
// as its entry and its reason, in the app's own words: "{name} also has {other} ({time})" (a clash: one adult in charge of two things at
// once in two places) and "Nobody is taking {name}" (a child's entry with nobody in charge). The days are the week's lanes, read the
// app's way: a time, what it is, and who is in charge. The names are an illustration (D916).
const stage = (k: LifeKit) =>
  k.stage(
    [
      k.win({
        bar: t("Plan the week"),
        side: APP_MENU(),
        parts: [
          { kind: "title", title: t("Plan the week"), aside: t("Week 51"), asideTone: "neutral" },
          {
            kind: "rows",
            icon: "circleAlert",
            title: t("Needs you"),
            items: [
              { text: t("Football pickup · Anna also has Parents' evening (18:00)"), tone: "warning" },
              { text: t("Swimming · Nobody is taking Leo"), tone: "warning" },
            ],
          },
          {
            kind: "rows",
            icon: "calendarDays",
            title: t("Wednesday"),
            half: true,
            items: [
              { text: t("08:15 School run · Jonas"), tone: "neutral" },
              { text: t("17:00 Football · Emma"), tone: "neutral" },
              { text: t("18:00 Football pickup · Anna"), tone: "warning" },
              { text: t("18:00 Parents' evening · Anna"), tone: "warning" },
            ],
          },
          {
            kind: "rows",
            icon: "calendarDays",
            title: t("Thursday"),
            half: true,
            items: [
              { text: t("08:15 School run · Anna"), tone: "neutral" },
              { text: t("16:00 Dentist · Emma"), tone: "neutral" },
              { text: t("17:00 Swimming · Leo"), tone: "warning" },
              { text: t("19:30 Book club · Jonas"), tone: "neutral" },
            ],
          },
        ],
        alt: t(
          "Plan the week in Kaizena Life: on Wednesday Anna has the football pickup and parents' evening at the same time, and on Thursday nobody is taking Leo to swimming. Both light up in the week and are listed under Needs you.",
        ),
        extra: { motion: { enter: { effect: "fade", trigger: "view", speed: "fast" }, scroll: { effect: "scale-down", intensity: "subtle" } } },
      }),
    ],
    { className: "kl-plan" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. Today (`app/app/today/page.tsx`): the briefing (`today-briefing-card.tsx`, written from the day's board, once a day), the quick add
// (`common.json`, "Add anything", `/api/ai/capture`), what is due (overdue, due today, reminders, routines, checklists due), Today's plan
// and the week ahead (`calendar.json` `today.*`, the family's things included), flagged emails (watched senders, read live from Gmail),
// and the layout (`today.json` `sections.editHint`, the day arrows).
const TODAY = (): Item[] => [
  {
    icon: "sparkles",
    name: t("Today's briefing"),
    line: t("A few lines at the top of the day, written by the assistant from what is on your board."),
  },
  {
    icon: "messageCircle",
    name: t("Add anything"),
    line: t("Write it as you would say it, such as call the dentist Tuesday, and it is filed in the right place."),
  },
  {
    icon: "listChecks",
    name: t("What is due"),
    line: t("Overdue tasks, today's tasks and reminders, your routines and the checklists due, each ticked off where it stands."),
  },
  {
    icon: "calendarDays",
    name: t("Today's plan and the week ahead"),
    line: t("What is on today and the seven days after it, your family's plans included."),
  },
  {
    icon: "mail",
    name: t("Flagged emails"),
    line: t("Mail from the senders you watch, read straight from Gmail once Google is connected."),
    href: "/integrations",
    link: t("See what connects"),
  },
  {
    icon: "clock",
    name: t("Your order"),
    line: t("Drag the sections into the order you like and hide the ones you do not need. The arrows step to another day."),
  },
];

const today = (k: LifeKit) =>
  k.list({
    title: t(`Today. ${quiet("Your day on one board.")}`),
    under: [
      { text: t("Everything due and everything on, in one place."), bold: true },
      { text: t(" With a few words from the assistant on top, so the day makes sense at a glance.") },
    ],
    items: TODAY(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. The calendar (`components/calendar/calendar-screen.tsx`), drawn as the app draws it: its week, "Show on the calendar" with the layers a
// family with Google and a school calendar has, and a day's entries with a leave-by time ("Leave by {time}", `entry-travel.tsx`).
const calendarWin = (k: LifeKit) =>
  k.win({
    bar: t("Calendar"),
    side: APP_MENU(),
    parts: [
      { kind: "title", title: t("Calendar"), aside: t("Week 50"), asideTone: "neutral" },
      {
        kind: "checklist",
        title: t("Show on the calendar"),
        mark: "box",
        half: true,
        items: [
          { text: t("Mine"), done: true },
          { text: t("Work"), done: true },
          { text: t("The Hansens"), done: true },
          { text: t("Google"), done: true },
          { text: t("School holidays"), done: true },
        ],
      },
      { kind: "heatmap", weeks: 5, on: [2, 4, 8, 9, 11, 15, 16, 18, 22, 23, 25, 29, 30], half: true },
      {
        kind: "rows",
        icon: "calendarDays",
        title: t("Thursday 10 December"),
        items: [
          { text: t("08:15 School run"), tone: "neutral" },
          { text: t("12:00 Lunch with Kim · Google"), tone: "neutral" },
          { text: t("17:00 Football · Leave by 16:42"), tone: "accent" },
        ],
      },
    ],
    alt: t(
      "The calendar in Kaizena Life: the week's layers switched on (Mine, Work, the family, Google and the school holidays), the month, and Thursday's entries with a time to leave for football.",
    ),
    settle: false,
  });

// Each line's source: the views and what has a date (`calendar.json` `page.description`, `view.*`); the layers (calendar-screen.tsx);
// calendars from outside (`family.json` `outside.description`); the feeds out (`feeds.description`); the school plan
// (`calendar.json` `schoolPlan.intro`, offered with a family); leave-by (`travel.hint`).
const CALENDAR = (): Item[] => [
  {
    icon: "calendar",
    name: t("Day, week and month"),
    line: t("Everything with a date in one place: events, to-dos, lists, reminders and your other calendars."),
  },
  {
    icon: "eye",
    name: t("Layers you switch on and off"),
    line: t("Mine, Work, your family, Google and the calendars you subscribe to, each shown or hidden in a tap. Your training sessions join them in Plus."),
  },
  {
    icon: "globe",
    name: t("Calendars from outside"),
    line: t("Add the school's or the club's calendar address, and it shows as a layer of its own, refreshed every half hour."),
  },
  {
    icon: "rotateCcw",
    name: t("In your other calendars"),
    line: t("See the family's calendar in Apple Calendar, Google Calendar or Outlook, with a private link you can stop at any time."),
  },
  {
    icon: "camera",
    name: t("A school plan from a photo"),
    line: t("Take a photo of the weekly plan. The assistant finds the dates, and you choose what goes on the family calendar."),
  },
  {
    icon: "car",
    name: t("Leave-by times"),
    line: t("Give an event a place, and whoever is in charge is told when to leave, with the trip worked out by Google Maps."),
  },
];

const calendar = (k: LifeKit) =>
  k.list({
    title: t(`The calendar. ${quiet("Everyone's, in one.")}`),
    under: [
      { text: t("Your plans, your family's and the ones from outside."), bold: true },
      { text: t(" Shown together, so you see the whole week before you say yes to something.") },
    ],
    blocks: [{ ...calendarWin(k), style: margin(0, 0, 0, 40) }, ...itemBlocks(k, CALENDAR(), { firstLine: false })],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. When plans break (`docs/plans/family-calendar.md` step 3.6, built and live): the sick day (`family.json` `sick.confirmBody`), asking
// someone to take it (`calendar.json` `handoff.*`: the one asked answers in a tap, the asker hears), pausing between dates
// (`pause.description`), and copying last week (`plan.copy.description`).
const BREAK = (): Item[] => [
  {
    icon: "heart",
    name: t("A sick day"),
    line: t("One tap skips everything someone is in today and tomorrow, and the other adults are told. One more tap undoes it."),
  },
  {
    icon: "users",
    name: t("Hand it over"),
    line: t("Ask another adult to take a pickup. They answer with a tap, and you hear back."),
  },
  {
    icon: "clock",
    name: t("Pause it all"),
    line: t("No practice in the autumn break? Pause what repeats, and bring it all back in one tap."),
  },
  {
    icon: "listChecks",
    name: t("Copy last week"),
    line: t("Pick last week's one-off plans to have again. The ones that repeat are already there."),
  },
];

const plansBreak = (k: LifeKit) =>
  k.band({
    title: t(`Plans change. ${quiet("The calendar keeps up.")}`),
    under: [
      { text: t("Fix what changed in a tap."), bold: true },
      { text: t(" The rest of the family hears about it, so nobody is left waiting at the pool.") },
    ],
    facts: BREAK(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. Works with: the family (the calendar's pair) and tasks (what has a date is on the calendar and Today); the assistant writes the
// briefing (`completeDailyBriefingTurn`), reads a school plan, and adds or moves events (`create_event`, `update_item`, core tools).
const works = (k: LifeKit) =>
  k.worksWith({
    pairs: [
      {
        icon: "users",
        name: t("For families"),
        line: t("Everyone on one calendar in their own colour, children without phones included, and a screen for the hallway."),
        href: "/families",
        link: t("See Kaizena Life for families"),
      },
      {
        icon: "listChecks",
        name: t("Tasks and projects"),
        line: t("Give a to-do, a list or a reminder a date, and it is on the calendar and on Today."),
        href: "/tasks-and-projects",
        link: t("See tasks and projects"),
      },
    ],
    assistant: t("It writes your briefing, reads a school plan from a photo, and adds or moves events when you ask."),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 7. Questions: Plan the week without a family (`plan.noFamily.*`), Google shown as busy (`google.busyHint`), the feeds, the pushes
// (`plan.reminder.label`, `plan.digest.*`), and the plan (no gate; training with Plus).
const questions = (k: LifeKit) =>
  k.questions({
    items: [
      {
        q: t("Do I need a family to use the calendar?"),
        a: [
          { text: t("No."), bold: true },
          {
            text: t(
              " The calendar is yours on its own. Plan the week works best with a family: with your partner in it, you both see who has what, and who is free.",
            ),
          },
        ],
      },
      {
        q: t("Can my family see what is in my Google Calendar?"),
        a: [
          { text: t("Only that you are busy, if you choose."), bold: true },
          { text: t(" You pick which Google calendars your family sees as busy. They never see what it is, where or with whom.") },
        ],
      },
      {
        q: t("Can I see the family's calendar in Apple Calendar or Outlook?"),
        a: [
          { text: t("Yes."), bold: true },
          { text: t(" Make a private link on the Family page and add it to Apple Calendar, Google Calendar or Outlook. Stop the link whenever you like.") },
        ],
      },
      {
        q: t("Will it remind me?"),
        a: [
          { text: t("Yes, with a push."), bold: true },
          { text: t(" For what is due, and if you like, a nudge to plan the week on Sunday evening, today's plan at 07:00 and tomorrow's at 20:00.") },
        ],
      },
      {
        q: t("Which plan do I need?"),
        a: [
          { text: t("Today and the calendar are in every plan, Free included."), bold: true },
          { text: t(" Your training sessions on the calendar come with Plus.") },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 8. The end: Start free, and the plan it needs.
const end = (k: LifeKit) =>
  k.end({
    title: t(`See your week. ${quiet("Before it starts.")}`),
    lead: [
      { text: t("Free, with no card."), bold: true },
      { text: t(" Every new account starts with 14 days of everything.") },
    ],
    link: k.plan("free"),
  });

// The page's own CSS: the look (inkCss), the sidebar on Calendar, then the touch. What needs you is Saffron: the rows' dots, *Needs you*,
// and a soft Saffron light under the two entries in the days. With motion, once the window is in view (`[data-fx-in]`), the days' two
// entries light up, then the needs arrive one after the other.
const S = ".kl-plan .kz-app-preview";
const NEED = `li:has(>span[style*="#e07b00"])`;
const OWN = [
  menuAt(".kl-plan", 2),
  // On a phone the clash wraps onto a second line rather than losing its end.
  `.kl-plan .kz-app-preview li>span.truncate{white-space:normal}`,
  menuAt(".kl-calendar", 2),
  `${S} ${NEED}>span:last-child{background:${SAFFRON}!important}`,
  `${S} .grid.min-w-0>div:nth-child(2) [data-kz-text=title],${S} .grid.min-w-0>div:nth-child(2) svg{color:${SAFFRON}}`,
  `${S} .grid.min-w-0>div:nth-child(n+3) ${NEED}{background:rgba(255,195,92,.10);border-radius:6px;padding-inline:6px;margin-inline:-6px}`,
  `.kl-calendar .kz-app-preview li:has(>span[style*="--accent"])>span:first-child{color:var(--accent)}`,
  // The layers are switched on, not done: their names stay whole.
  `.kl-calendar .kz-app-preview li span.line-through{text-decoration:none;color:var(--foreground)}`,
  `@keyframes kl-light{0%,35%{background:transparent}100%{background:rgba(255,195,92,.10)}}@keyframes kl-need{0%,55%{opacity:0;transform:translateX(-10px)}100%{opacity:1;transform:none}}`,
  `@media (prefers-reduced-motion:no-preference){.kl-plan [data-fx-in] .grid.min-w-0>div:nth-child(n+3) ${NEED}{animation:kl-light 1.8s ease both}`,
  `.kl-plan [data-fx-in] .grid.min-w-0>div:nth-child(2) li{animation:kl-need 2.6s ease both}.kl-plan [data-fx-in] .grid.min-w-0>div:nth-child(2) li+li{animation-duration:3.2s}}`,
];

function build(k: LifeKit) {
  return inkPageDoc({
    title: t("Today and calendar"),
    slug: "today",
    seo: {
      title: t("Today and calendar: Kaizena Life"),
      description: t("Your day on one board and a calendar the family shares. Plan the week spots clashes and pickups nobody has taken. In every plan, Free included."),
    },
    rows: [hero(k), stage(k), today(k), { ...calendar(k), className: "kl-calendar" }, plansBreak(k), works(k), questions(k), end(k)],
    css: inkCss(...OWN),
  });
}

export const todayPage = () => lifePage("today", build);

lifeChecks("today", todayPage);

it("starts free, links to its neighbours and the plans, and plays only in view", () => {
  const page = JSON.stringify(todayPage());
  expect(page).toContain("https://kaizenalife.com/sign-up");
  for (const href of ["/families", "/tasks-and-projects", "/assistant", "/features", "/plans", "/integrations"]) expect(page).toContain(`"href":"${href}"`);
  expect(page).not.toContain('"href":"#');
  expect(page).not.toMatch(/avatar|iPhone|Android|App Store|Most popular|offline|\bPro\b|meal|Space layer/i);
  expect(page).toContain('"trigger":"view"');
  expect(todayPage().css).toContain("prefers-reduced-motion:no-preference");
});
