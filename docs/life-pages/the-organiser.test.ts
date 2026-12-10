// Kaizena Life for organisers (`/use-cases/the-organiser`, the store *Kaizena Life*), made in ink on 10 December 2026 from the site map
// (docs/life-pages/site-map.md, *The pages*: "Events as projects with Gantt and dependencies, reusable checklists, suppliers in Contacts,
// reminders. Touch: last event's run-of-show copied into the next one"). It links back up to the use cases once.
//
// Every claim is read from the app (lifesaver-app):
// - Projects: views list, board, calendar and Gantt (`messages/en/tasks.json` project.view.*), statuses Planning, Active, Blocked, Done and
//   Archived, with *Next* and *Target* (projects.status.*, projects.nextActionLabel, projects.targetLabel), checklists added to a project
//   (project.checklists.*). Projects are in every plan (`page.tasks.projects`; app-features.md, *Plans*).
// - The Gantt chart: "Drag a bar to move start and due dates" (project.gantt.hint). Its key `capability.tasks.gantt` is on Plus
//   (`lib/billing/feature-keys.ts`); nothing in the app checks it yet, so the page says Plus, which is true either way.
// - What waits on what: an item's `blocked_by_item_id`, shown as *Blocked* and "Waiting on: {task}" (tasks.json task.blockedBadge,
//   detail.blocked.dependsOn). It is set through the assistant (`lib/agent/mcp-tools.ts` `update_checklist_item`, `set_task_blocker`), and in
//   a whole plan with `scaffold_project`'s `depends_on`, built "on approval ... in one go" (`lib/agent/persona.ts`, *Turning an idea into a
//   project*). No form in the app sets it, and the Gantt chart draws no arrows, so the page says "tell the assistant" and draws none.
// - The assistant takes the items assigned to it (`messages/en/checklists.json` detail.assign.assistant; `server/services/agent-scheduler.ts`
//   `runAssignedChecklistItems`) and skips any that still wait on another (`.is("blocked_by_item_id", null)` there).
// - Checklists used again: *Duplicate* (checklists.json list.menu.duplicate, duplicateHint "Every item and step comes across, unticked. Name the
//   copy.", list.menu.duplicated "Checklist duplicated."); the copy keeps who does each item (a person, a contact or the assistant), its tags,
//   and what waits on what, pointed at the copies (`server/services/checklist-duplicate.ts`); dates are not copied. *Reset* unticks a list
//   (detail.confirmReset.*).
// - Item reminders: "Be told about this before it is due, or at a time you choose." (checklists.json reminders.description).
// - Suppliers in Contacts: companies, follow-ups (`messages/en/contacts.json` company.*, "follow up {date}"), a contact named on a checklist
//   item (`assigned_contact_id`, `components/checklists/edit-checklist-item-modal.tsx`), follow-ups on Today (today.json sections.label.followUps).
// - Community events: Duplicate, "Who is going", *Participant limit (optional)*, Join, Full (`messages/en/community.json` events.*), every plan.
// Held back: dependency arrows on the Gantt chart and a form to set what waits (neither exists), costs on items (an amount reads as a price),
// sharing a project (Plus, and not this page's point), any testimonial.
//
// Its one signature touch: last summer's run-of-show beside this winter's copy, every item come across unticked. Once the window is in view
// (`data-fx-in`) the copy's items arrive one by one and the app's "Checklist duplicated." settles last; never with reduced motion, and without
// it the window reads whole.
import { expect, it } from "vitest";

import { inkCss, inkPageDoc, lifeChecks, lifePage, quiet, t, type Item, type LifeKit } from "./life";

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero.
const hero = (k: LifeKit) =>
  k.hero({
    title: t(`Plan the event. ${quiet("Then run it again.")}`),
    lead: [
      { text: t("Every event a project in Kaizena Life."), bold: true },
      { text: t(" The run-of-show as a checklist, suppliers in Contacts, reminders on time, and next time's event copied from this one.") },
    ],
    link: { text: t("See tasks and projects"), href: "/tasks-and-projects" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: Checklists, with the summer party's run-of-show and its copy for the winter (`checklists.json` list.menu.*). The
// names are an illustration (D916).
const SHOW = () => [t("Doors open · 18:00"), t("Welcome speech · 18:30"), t("Dinner served · 19:00"), t("Band on stage · 21:00"), t("Last orders · 23:30")];

const stage = (k: LifeKit) =>
  k.stage(
    [
      k.win({
        bar: t("Checklists"),
        side: [t("Checklists"), t("Projects"), t("Reminders"), t("Contacts"), t("Community")],
        parts: [
          { kind: "title", title: t("Checklists"), aside: t("Checklist duplicated."), asideTone: "success", asidePill: true },
          {
            kind: "checklist",
            title: t("Summer party · run-of-show"),
            mark: "box",
            half: true,
            boxed: true,
            items: SHOW().map((text) => ({ text, done: true })),
          },
          {
            kind: "checklist",
            title: t("Winter party · run-of-show"),
            mark: "box",
            half: true,
            boxed: true,
            items: SHOW().map((text) => ({ text, done: false })),
          },
          {
            kind: "rows",
            icon: "usersRound",
            title: t("Came across with it"),
            items: [
              { text: t("Catering · Ingrid Berg, from your contacts"), tone: "neutral" },
              { text: t("Invitations · AI assistant"), tone: "accent" },
              { text: t("Print the menus · Waiting on: Confirm the caterer"), tone: "warning" },
            ],
          },
        ],
        alt: t(
          "Checklists in Kaizena Life: the summer party's run-of-show, every item ticked, beside its copy for the winter party with the same items unticked; who does each one and what waits on what came across too.",
        ),
        extra: { motion: { enter: { effect: "fade", trigger: "view", speed: "fast" }, scroll: { effect: "scale-down", intensity: "subtle" } } },
      }),
    ],
    { className: "kl-copy" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. Every part an organiser leans on, a part a line.
const PARTS = (k: LifeKit): Item[] => [
  {
    icon: "clipboardList",
    name: t("Each event a project"),
    line: t("Its checklists, a status and a target date in one place, as a list, a board or a calendar."),
    href: "/tasks-and-projects",
    link: t("See tasks and projects"),
  },
  {
    icon: "calendarDays",
    name: t("A timeline you can drag"),
    line: t("On the Gantt chart, drag a bar to move its start and due dates."),
    href: k.plan("plus").href,
    link: k.plan("plus").text,
  },
  {
    icon: "rotateCcw",
    name: t("Checklists you use again"),
    line: t("Duplicate last time's run-of-show: every item and step comes across, unticked. Or reset a list and start again."),
  },
  {
    icon: "usersRound",
    name: t("Suppliers in Contacts"),
    line: t("Each supplier with their company, named on the items they do, and a follow-up date that comes up on Today."),
    href: "/contacts",
    link: t("See Contacts"),
  },
  {
    icon: "bell",
    name: t("Reminders on time"),
    line: t("Be told about an item before it is due, or at a time you choose."),
  },
];

const parts = (k: LifeKit) =>
  k.list({
    title: t(`Every detail, in its place. ${quiet("Ready for next time.")}`),
    under: [
      { text: t("Projects, checklists, Contacts and reminders are in every plan, Free included."), bold: true },
      { text: t(" The Gantt chart is in Plus.") },
    ],
    items: PARTS(k),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. What waits on what, as the app shows it (`tasks.json` detail.blocked.dependsOn), set by telling the assistant (`update_checklist_item`).
const waits = (k: LifeKit) =>
  k.list({
    title: t(`What waits on what. ${quiet("Before it holds you up.")}`),
    under: [
      { text: t("Tell the assistant what has to finish first."), bold: true },
      {
        text: t(
          " The task that waits shows Blocked, and Waiting on names the one before it. Describe a whole event and the assistant lays out a plan; say yes and it builds the project, its checklists and their order in one go.",
        ),
      },
    ],
    blocks: [
      k.win({
        bar: t("Winter party"),
        parts: [
          { kind: "title", title: t("Winter party"), aside: t("Active"), asideTone: "accent", asidePill: true },
          {
            kind: "chat",
            title: t("Assistant"),
            messages: [
              { text: t("The menus can't be printed before the caterer confirms."), mine: true },
              { text: t("Done. Print the menus now waits on Confirm the caterer."), mine: false },
            ],
          },
          {
            kind: "rows",
            icon: "listChecks",
            title: t("Tasks"),
            items: [
              { text: t("Book the venue"), tone: "success" },
              { text: t("Confirm the caterer"), tone: "accent" },
              { text: t("Print the menus · Blocked"), tone: "warning" },
            ],
          },
        ],
        alt: t(
          "A project for a winter party, marked Active: told that the menus cannot be printed before the caterer confirms, the assistant makes Print the menus wait on Confirm the caterer, and the task shows Blocked.",
        ),
        extra: { className: "kl-wait", motion: { enter: { effect: "fade", trigger: "view", speed: "fast" } } },
      }),
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Questions.
const questions = (k: LifeKit) =>
  k.questions({
    items: [
      {
        q: t("Can the assistant take some of the work?"),
        a: [
          { text: t("Yes, the items you give it."), bold: true },
          {
            text: t(
              " Assign an item to the AI assistant and it takes it on, leaving any that still wait on another. When it works on its own, it asks before it sends, posts, spends or deletes.",
            ),
          },
        ],
      },
      {
        q: t("Does a copy keep the dates?"),
        a: [
          { text: t("No, it starts fresh."), bold: true },
          {
            text: t(" Items, steps, who does each one and what waits on what come across, unticked and without dates, so you set them for the new event."),
          },
        ],
      },
      {
        q: t("Can guests sign up?"),
        a: [
          { text: t("Yes, host it as an event in Community."), bold: true },
          {
            text: t(" People join with a tap, you see who is going, and a participant limit closes it when it is full. Duplicate the event for next time."),
          },
        ],
      },
      {
        q: t("Which plan do I need?"),
        a: [
          { text: t("Projects, checklists, Contacts and reminders are in every plan, Free included."), bold: true },
          { text: t(" The Gantt chart is in Plus. Every new account starts with 14 days of everything, and no card is needed.") },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. Works with: the parts this one makes better, the assistant here, and the way back up to the use cases.
const works = (k: LifeKit) =>
  k.worksWith({
    pairs: [
      {
        icon: "listChecks",
        name: t("Tasks and projects"),
        line: t("Events as projects, with checklists, a board and a calendar."),
        href: "/tasks-and-projects",
        link: t("See tasks and projects"),
      },
      {
        icon: "usersRound",
        name: t("Contacts"),
        line: t("Suppliers and helpers, with their company and a date to follow up."),
        href: "/contacts",
        link: t("See Contacts"),
      },
      {
        icon: "users",
        name: t("Community"),
        line: t("Host the event, and see who is going."),
        href: "/community",
        link: t("See Community"),
      },
    ],
    assistant: t("It builds the event from your plan on your yes, takes the items you give it, and keeps track of what waits."),
    up: { text: t("See every use case"), href: "/use-cases" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 7. The end: Start free, and the plans.
const end = (k: LifeKit) =>
  k.end({
    title: t(`Plan it once. ${quiet("Run it every time.")}`),
    lead: [
      { text: t("Free, with no card."), bold: true },
      { text: t(" Every new account starts with 14 days of everything.") },
    ],
  });

// The page's own CSS: the copy in a hairline of the assistant's Indigo; with motion, once the window is in view, the copy's items arrive one
// by one, then what came across, and the app's "Checklist duplicated." settles last. In the project, the assistant's answer follows the ask.
const C = ".kl-copy .kz-app-preview";
const P = ".grid.min-w-0>div";
const OWN = [
  `${C} ${P}:nth-child(3){border-color:rgba(166,174,255,.45)}`,
  `.kl-wait .kz-app-preview ${P}:nth-child(2) p{color:#c5c7d0}.kl-wait .kz-app-preview ${P}:nth-child(2) p.ml-auto{color:#0c0d12}`,
  `@keyframes kl-in{0%,45%{opacity:0;transform:translateX(-10px)}100%{opacity:1;transform:none}}@keyframes kl-settle{0%,82%{opacity:0;transform:scale(.92)}100%{opacity:1;transform:none}}`,
  `@media (prefers-reduced-motion:no-preference){.kl-copy [data-fx-in] ${P}:nth-child(3) li{animation:kl-in 1.5s ease both}`,
  `.kl-copy [data-fx-in] ${P}:nth-child(3) li:nth-child(2){animation-duration:1.8s}.kl-copy [data-fx-in] ${P}:nth-child(3) li:nth-child(3){animation-duration:2.1s}`,
  `.kl-copy [data-fx-in] ${P}:nth-child(3) li:nth-child(4){animation-duration:2.4s}.kl-copy [data-fx-in] ${P}:nth-child(3) li:nth-child(5){animation-duration:2.7s}`,
  `.kl-copy [data-fx-in] ${P}:nth-child(4){animation:kl-in 3.1s ease both}.kl-copy [data-fx-in] ${P}:nth-child(1)>:last-child{animation:kl-settle 3.6s ease both}`,
  `.kl-wait[data-fx-in] p+p,.kl-wait [data-fx-in] p+p{animation:kl-in 1.8s ease both}}`,
];

function build(k: LifeKit) {
  return inkPageDoc({
    title: t("Organisers"),
    slug: "use-cases/the-organiser",
    seo: {
      title: t("Kaizena Life for organisers: plan it, run it again"),
      description: t(
        "Plan each event as a project, with checklists you copy for next time, suppliers in Contacts, reminders on time and an assistant that builds it on your yes.",
      ),
    },
    rows: [hero(k), stage(k), parts(k), waits(k), questions(k), works(k), end(k)],
    css: inkCss(...OWN),
  });
}

export const theOrganiserPage = () => lifePage("the-organiser", build);

lifeChecks("the-organiser", theOrganiserPage);

it("links back up to the use cases, leaves the site only for sign-up and claims no arrows or forms that do not exist", () => {
  const page = JSON.stringify(theOrganiserPage());
  const outside = [...page.matchAll(/"href":"(https?:[^"]+)"/g)].map((m) => m[1]);
  expect(new Set(outside)).toEqual(new Set(["https://kaizenalife.com/sign-up"]));
  for (const href of ["/use-cases", "/tasks-and-projects", "/contacts", "/community", "/assistant", "/plans"]) expect(page).toContain(`"href":"${href}"`);
  expect(page).not.toContain('"href":"#');
  expect(page).not.toMatch(/arrow|drag a line|connect the bars|avatar|iPhone|Android|App Store|Most popular|calm/i);
  expect(theOrganiserPage().css).toContain("prefers-reduced-motion:no-preference");
});
