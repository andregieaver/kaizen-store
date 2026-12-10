// Kaizena Life's Tasks and projects (`/tasks-and-projects`, the store *Kaizena Life*), made in ink on 10 December 2026 from the site map
// (docs/life-pages/site-map.md, *The pages*): tasks, projects (board, list, calendar and Gantt), checklists and routines that reset,
// reminders, and notes with transcription. A new page: the old site had none.
//
// Every claim is read from the app (lifesaver-app), its source beside it below. Tasks are checklist items now (`app/app/tasks/page.tsx`
// redirects to `/app/checklists`); a list's items carry a due date, notes and who they are for, a person or the AI assistant
// (`messages/en/checklists.json` `item.edit.*`, `detail.assign.*`); a list can be reset (`detail.confirmReset.*`), duplicated and shared
// (`share.*`). Projects (`/app/tasks/projects`, `page.tasks.projects`, in Free) have list, board, calendar and Gantt views
// (`messages/en/tasks.json` `project.view.*`), columns of one's own (`statusEditor.*`) and "Waiting on" (`detail.blocked.dependsOn`).
// Routines repeat daily, on chosen days, every few days or monthly, in the morning, at midday or in the evening (`item.routine.*`), rolled
// forward by the hourly `checklist-recurrence` cron, which also unticks a list attached to an event once that time is over (`resetEventLists`,
// `messages/en/calendar.json` `form.listResets*`, `form.bringListHint`). Reminders (`reminders.json`, `checklists.json` `reminders.*`,
// `listReminders.*`) and notes (`notes.json`: notebooks, audio notes, meetings; `app/api/notes/transcribe/route.ts` writes them out with
// OpenAI's `whisper-1`; a meeting stops at 30 minutes and keeps only the text, `meeting.maxReached`, `meeting.consentReminder`). An item
// given to the AI assistant is run by it (`server/services/agent-run.ts`, `assigned_checklist_item`), and held for a yes when it would send,
// post, spend or delete while you are away (`lib/agent/approval-gate.ts`).
//
// The plan: everything here is in Free (`plan_entitlements`), save the Gantt chart, which the catalogue lists under Plus
// (`capability.tasks.gantt`; no server code checks it today, so the page says Plus and promises no more). Held back: the Android alarm
// ("Ring as alarm", the app is not published), tags and statuses on lists (Lisa's detail, in the app).
//
// Its one signature touch: *Weekend trip packing* (the app's own example, `create.placeholder.title`) ticks down item by item as its bar
// fills, then is reset, every tick off at once, ready for the next trip. It plays once as the window comes into view (`data-fx-in`), never
// with reduced motion; without it the list reads whole, four of six packed.
import { expect, it } from "vitest";

import { INDIGO, PAPER, STONE } from "../site-pages/ink";
import { margin } from "../site-pages/parts";
import { APP_MENU, itemBlocks, menuAt } from "./batch-b";
import { inkCss, inkPageDoc, lifeChecks, lifePage, quiet, t, type Item, type LifeKit } from "./life";

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero: the closest page under Start free is Today and calendar, where what has a date goes.
const hero = (k: LifeKit) =>
  k.hero({
    title: t(`Get it done. ${quiet("Then use the list again.")}`),
    lead: [
      { text: t("Tasks, projects, checklists, reminders and notes, in one place."), bold: true },
      { text: t(" Lists you can use again, routines that reset themselves, and notes you can record and have written out.") },
    ],
    link: { text: t("See Today and the calendar"), href: "/today" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: a checklist (`components/checklists`), its title and count ("{count} items"), its progress, its items, and the
// reset ("All checked items will become unchecked so you can use this list again"). The sidebar is on Planning, where Checklists live.
const PACKING = () => [
  { text: t("Passports"), done: true },
  { text: t("Phone chargers"), done: true },
  { text: t("Swimwear"), done: true },
  { text: t("Toothbrushes"), done: true },
  { text: t("Snacks for the car"), done: false },
  { text: t("A book for the train"), done: false },
];

const stage = (k: LifeKit) =>
  k.stage(
    [
      k.win({
        bar: t("Checklists"),
        side: APP_MENU(),
        parts: [
          { kind: "title", title: t("Weekend trip packing"), aside: t("6 items"), asideTone: "neutral" },
          { kind: "progress", value: 67 },
          { kind: "checklist", title: "", mark: "circle", divided: true, items: PACKING() },
          { kind: "rows", icon: "rotateCcw", title: t("Reset"), items: [{ text: t("Every tick comes off, ready for the next trip"), tone: "accent" }] },
        ],
        alt: t(
          "A checklist in Kaizena Life, Weekend trip packing: passports, chargers, swimwear and toothbrushes are ticked as the bar fills, then the list is reset, every tick off, ready for the next trip.",
        ),
        extra: { motion: { enter: { effect: "fade", trigger: "view", speed: "fast" }, scroll: { effect: "scale-down", intensity: "subtle" } } },
      }),
    ],
    { className: "kl-pack" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. Tasks and projects: a project as the app draws it (`project.hero.eyebrow`, its status `projects.status.active`, a board, and a task
// waiting on another), then what it does.
const projectWin = (k: LifeKit) =>
  k.win({
    bar: t("Projects"),
    side: APP_MENU(),
    parts: [
      { kind: "title", title: t("Kitchen renovation"), aside: t("Active"), asideTone: "success", asidePill: true },
      {
        kind: "kanban",
        columns: [
          { cards: [{ text: t("Choose the tiles") }, { text: t("Book the electrician") }] },
          { cards: [{ text: t("Get three quotes") }, { text: t("Measure the walls") }] },
          { cards: [{ text: t("Clear the cupboards") }] },
        ],
      },
      {
        kind: "rows",
        icon: "clock",
        title: t("Blocked"),
        items: [{ text: t("Fit the worktop · Waiting on: Order the worktop"), tone: "warning" }],
      },
    ],
    alt: t("A project in Kaizena Life, Kitchen renovation: its board with tasks to do, in progress and done, and one task waiting on another."),
    settle: false,
  });

const TASKS = (): Item[] => [
  {
    icon: "listChecks",
    name: t("To-dos in lists"),
    line: t("Every to-do sits in a list, with a due date, notes and who it is for. Share a list, and you both tick it off."),
  },
  {
    icon: "briefcase",
    name: t("Projects, your way"),
    line: t("Group tasks into a project and see it as a list, a board or a calendar. The Gantt chart comes with Plus."),
  },
  {
    icon: "clock",
    name: t("Waiting on"),
    line: t("Say what a task waits for, and it shows as blocked until that is done."),
  },
  {
    icon: "clipboardList",
    name: t("Columns of your own"),
    line: t("Name the board's columns yourself, and drag a task from one to the next."),
  },
];

const tasks = (k: LifeKit) =>
  k.list({
    title: t(`Tasks and projects. ${quiet("From one errand to a renovation.")}`),
    under: [
      { text: t("Small things in lists, big things in projects."), bold: true },
      { text: t(" Each with a date, so it turns up on your calendar and on Today when it is due.") },
    ],
    blocks: [{ ...projectWin(k), style: margin(0, 0, 0, 40) }, ...itemBlocks(k, TASKS())],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. Checklists and routines: reset (`detail.confirmReset.description`), a list fresh each time on an event (`form.listResetsHint`,
// `form.bringListHint`), routines (`item.routine.*`, Today's routines), a list copied (`list.menu.duplicateTitleLabel`).
const LISTS = (): Item[] => [
  {
    icon: "rotateCcw",
    name: t("Use it again"),
    line: t("Reset a checklist and every tick comes off, ready for next time. Or copy it to start a new one."),
  },
  {
    icon: "calendar",
    name: t("Packed every time"),
    line: t("Attach a list to an event, such as a swim bag. It is fresh each time, and whoever is in charge is reminded the evening before if it is not all ticked."),
    href: "/today",
    link: t("See the calendar"),
  },
  {
    icon: "sun",
    name: t("Routines that reset"),
    line: t("Habits you repeat: every day, on chosen days or every few days, in the morning, at midday or in the evening. Today shows what is due now."),
  },
];

const lists = (k: LifeKit) =>
  k.list({
    title: t(`Checklists and routines. ${quiet("Done once, ready again.")}`),
    under: [
      { text: t("Write a list once and keep using it."), bold: true },
      { text: t(" Packing, the weekly shop, the morning routine: tick it off, and it is ready for the next time.") },
    ],
    items: LISTS(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Reminders and notes: a push at a time or before the due date, once or on repeat (`checklists.json` `reminders.*`,
// `listReminders.description`); notebooks and links (`notes.json` `notebooks.*`, `checklistLink.*`, `reminderLink.*`,
// `relations.contactsLabel`); audio notes written out (`audio.sectionDescription`); meetings (`meeting.*`).
const NOTES = (): Item[] => [
  {
    icon: "bell",
    name: t("Reminders"),
    line: t("A push at the moment you choose, or before something is due, once or on repeat."),
  },
  {
    icon: "book",
    name: t("Notebooks"),
    line: t("Write notes, keep them in notebooks, and link them to lists, reminders and people."),
  },
  {
    icon: "radio",
    name: t("Audio notes"),
    line: t("Record a note instead of typing it, and have it written out for you."),
  },
  {
    icon: "users",
    name: t("Meetings"),
    line: t("Record a meeting of up to 30 minutes. The audio is written out, then deleted; only the text is kept."),
  },
];

const notes = (k: LifeKit) =>
  k.band({
    title: t(`Reminders and notes. ${quiet("Nothing slips.")}`),
    under: [
      { text: t("A nudge at the right moment, and a place for what you heard."), bold: true },
      { text: t(" Write it, or say it and let the app write it out.") },
    ],
    facts: NOTES(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. Works with: Today and calendar (what has a date), the family (family lists, chores ticked on the wall with a child's PIN,
// `lib/calendar/wall.ts` `tickItemId`); the assistant runs what you give it.
const works = (k: LifeKit) =>
  k.worksWith({
    pairs: [
      {
        icon: "calendarDays",
        name: t("Today and calendar"),
        line: t("A to-do, a list or a reminder with a date shows on the calendar and on Today."),
        href: "/today",
        link: t("See Today and the calendar"),
      },
      {
        icon: "users",
        name: t("For families"),
        line: t("Share lists with the family, hand out chores, and let a child tick theirs on the hallway screen."),
        href: "/families",
        link: t("See Kaizena Life for families"),
      },
    ],
    assistant: t("Give a task to the assistant, and it works on it and tells you what it did. On its own, it asks before it sends, posts, spends or deletes."),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 7. Questions.
const questions = (k: LifeKit) =>
  k.questions({
    items: [
      {
        q: t("What is the difference between a task and a checklist?"),
        a: [
          { text: t("A task is a line in a list."), bold: true },
          { text: t(" A list can be a one-off errand, a packing list you use again, or a routine that resets itself. Projects gather tasks from your lists.") },
        ],
      },
      {
        q: t("Can I share a list?"),
        a: [
          { text: t("Yes."), bold: true },
          { text: t(" Share it with the people you choose, or keep it in your family, where everyone sees it.") },
        ],
      },
      {
        q: t("Is the Gantt chart in every plan?"),
        a: [
          { text: t("It comes with Plus."), bold: true },
          { text: t(" A project's list, board and calendar are in every plan, Free included.") },
        ],
      },
      {
        q: t("Can I record a meeting?"),
        a: [
          { text: t("Yes, into a note."), bold: true },
          { text: t(" Tell everyone present first. The audio is written out and then deleted, so only the text is kept.") },
        ],
      },
      {
        q: t("Will I get the reminder on my phone?"),
        a: [
          { text: t("Yes, as a push."), bold: true },
          { text: t(" In your browser, or from the app on your phone's home screen, once you allow notifications.") },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 8. The end: Start free, and the plan it needs.
const end = (k: LifeKit) =>
  k.end({
    title: t(`Make your first list. ${quiet("Use it again next time.")}`),
    lead: [
      { text: t("Free, with no card."), bold: true },
      { text: t(" Every new account starts with 14 days of everything.") },
    ],
    link: k.plan("free"),
  });

// The page's own CSS: the look (inkCss), the sidebars on Planning, then the touch. With motion, once the window is in view
// (`[data-fx-in]`), the list starts unticked; each item is ticked in turn (its circle filled, its words struck through) as the bar fills;
// then the reset row lights in Indigo and every tick comes off at once, the bar empty, ready for the next trip.
const P = ".kl-pack [data-fx-in] .grid.min-w-0";
const TICK = "#22a04b";
const DELAYS = [0.6, 1.1, 1.6, 2.1, 2.6, 3.1];
const RESET = 4.4;
const OWN = [
  menuAt(".kl-pack", 3),
  menuAt(".kl-projects", 3),
  // A ticked circle is green to its edge (the look rings every circle in Saffron, the colour of what waits).
  `.kl-pack .kz-app-preview li>span.size-4{outline:1px solid transparent;outline-offset:-1px}`,
  `.kl-pack .kz-app-preview li>span.size-4[style*="${TICK}"]{outline-color:${TICK}}`,
  // On a phone a card's words wrap rather than lose their end.
  `.kl-projects .kz-app-preview p.truncate{white-space:normal}`,
  `@keyframes kl-on{from{background:transparent;outline-color:transparent}to{background:${TICK};outline-color:${TICK}}}@keyframes kl-off{from{background:${TICK};outline-color:${TICK}}to{background:transparent;outline-color:transparent}}`,
  `@keyframes kl-strike{from{color:${PAPER};text-decoration-color:transparent}to{color:${STONE};text-decoration-color:${STONE}}}`,
  `@keyframes kl-unstrike{from{color:${STONE};text-decoration-color:${STONE}}to{color:${PAPER};text-decoration-color:transparent}}`,
  `@keyframes kl-fill{from{width:0}to{width:100%}}@keyframes kl-empty{from{width:100%}to{width:0}}@keyframes kl-lit{to{color:${INDIGO}}}`,
  `@media (prefers-reduced-motion:no-preference){`,
  ...DELAYS.map((d, i) => `${P}>div:nth-child(3) li:nth-child(${i + 1}){--d:${d}s}`),
  `${P}>div:nth-child(3) li>span:first-child{animation:kl-on .3s ease var(--d) both,kl-off .4s ease ${RESET}s forwards}`,
  `${P}>div:nth-child(3) li>span:last-child{text-decoration-line:line-through;animation:kl-strike .3s ease var(--d) both,kl-unstrike .4s ease ${RESET}s forwards}`,
  `${P}>div:nth-child(2) [aria-hidden]>div{animation:kl-fill 2.8s linear ${DELAYS[0]}s both,kl-empty .4s ease ${RESET}s forwards}`,
  `${P}>div:nth-child(4) li>span:first-child{animation:kl-lit .4s ease ${RESET - 0.2}s both}}`,
];

function build(k: LifeKit) {
  return inkPageDoc({
    title: t("Tasks and projects"),
    slug: "tasks-and-projects",
    seo: {
      title: t("Tasks, projects and checklists: Kaizena Life"),
      description: t("To-dos in lists, projects as boards, checklists you reset, routines, reminders, and notes you can record and have written out. Free to start."),
    },
    rows: [hero(k), stage(k), { ...tasks(k), className: "kl-projects" }, lists(k), notes(k), works(k), questions(k), end(k)],
    css: inkCss(...OWN),
  });
}

export const tasksAndProjectsPage = () => lifePage("tasks-and-projects", build);

lifeChecks("tasks-and-projects", tasksAndProjectsPage);

it("starts free, links to its neighbours and the plans, and plays only in view", () => {
  const page = JSON.stringify(tasksAndProjectsPage());
  expect(page).toContain("https://kaizenalife.com/sign-up");
  for (const href of ["/today", "/families", "/assistant", "/features", "/plans"]) expect(page).toContain(`"href":"${href}"`);
  expect(page).not.toContain('"href":"#');
  expect(page).not.toMatch(/avatar|iPhone|Android|App Store|Most popular|offline|\bPro\b|alarm/i);
  expect(page).toContain('"trigger":"view"');
  expect(tasksAndProjectsPage().css).toContain("prefers-reduced-motion:no-preference");
  // The packing list reads whole without motion: four of its six items are ticked.
  expect(PACKING().filter((item) => item.done)).toHaveLength(4);
});
