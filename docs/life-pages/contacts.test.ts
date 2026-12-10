// Kaizena Life's Contacts page (`/contacts`, the store *Kaizena Life*), made in ink on 10 December 2026 from the site map
// (docs/life-pages/site-map.md, *The pages*): your people in one place, imported from your phone or a spreadsheet, a timeline, follow-ups,
// companies, a drafted message and a company brief.
//
// Every claim is read from the app (lifesaver-app): Contacts is in every plan (`page.contacts`, granted to every plan in
// `supabase/migrations/20261030120000_contacts.sql`; Free in app-features.md section 4); the import (`messages/en/contacts.json` import.*:
// a .vcf or .csv file, from the phone, Google, Outlook, Apple or LinkedIn; `lib/contacts/import-parse.ts`; `server/actions/contacts.ts`
// matches by email or phone and fills only what was missing); the person (detail.field.*: context personal, work or both, tags, skills,
// birthday, connections with a relation); the history (timeline.*: call, email, meeting, message, note, task, who reached out); one follow-up a
// person (`server/actions/contact-follow-ups.ts`, followUp.*: a week, a month, snooze a week; due ones on Today, `app/app/today/page.tsx`
// `listDueFollowUps`, today.json sections.label.followUps); the draft (`components/contacts/contact-draft.tsx`,
// `server/services/contact-draft.ts`: the history, open work and who wrote last; `basis` shown as *Based on*; draft.notSent); companies
// (company.*); recent email read live from Gmail (emails.liveNote); linked work (`server/queries/contact-linked-items.ts`: tasks, checklist
// items and notes); the assistant (`lib/agent/mcp-tools.ts` draft_message, which never sends, and company_brief; interactions and follow-ups;
// sending held by `lib/agent/approval-gate.ts`). Held back: prices, any limit on how many people you keep, the Work clients of Kaizena Flow.
//
// Its one signature touch: a contact's history ending in a follow-up due today, its message drafted. Once the window is in view
// (`data-fx-in`), her history comes in line by line, the last one (the next step, due today) in the assistant's Indigo; then the draft
// arrives, with what it was based on. Never with reduced motion; without it the page reads whole.
import { expect, it } from "vitest";

import { INDIGO } from "../site-pages/ink";
import { TURN_KEYS, inTurn, inView, menu, planLink } from "./batch-d";
import { inkCss, inkPageDoc, lifeChecks, lifePage, quiet, t, type Item, type LifeKit } from "./life";

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero, its text link to the assistant (site-map.md pairs Contacts with it).
const hero = (k: LifeKit) =>
  k.hero({
    title: t(`Your people, in one place. ${quiet("And who to call back.")}`),
    lead: [
      { text: t("Everyone you know, personal and work, with what you last talked about."), bold: true },
      { text: t(" Bring them in from your phone or a spreadsheet, set a follow-up so nobody slips, and get a message drafted from your history.") },
    ],
    link: { text: t("See what the assistant does with your contacts"), href: "/assistant" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: a contact's page as the app draws it (`app/app/contacts/[id]/page.tsx`: the history, the next step, linked work,
// the draft; `messages/en/contacts.json`: timeline.heading *History*, timeline.kind.*, followUp.heading *Next step*, draft.heading *Draft a
// message*, draft.basedOn *Based on*, linked.heading *Linked work*, detail.atCompany *At {company}*). The person, her company and the dates
// are an illustration (D916).
const stage = (k: LifeKit) =>
  k.stage(
    [
      k.win({
        bar: t("Contacts"),
        side: menu("Contacts"),
        parts: [
          { kind: "title", title: t("Ingrid Solberg"), aside: t("At Fjord Studio"), asideTone: "neutral" },
          {
            kind: "rows",
            icon: "clipboardList",
            title: t("History"),
            half: true,
            items: [
              { text: t("Meeting · First coffee · 3 Oct"), tone: "neutral" },
              { text: t("Email · Proposal sent · 12 Nov"), tone: "neutral" },
              { text: t("Call · She asked for a new quote · 28 Nov"), tone: "neutral" },
              { text: t("Next step · Send the new quote · Today"), tone: "accent" },
            ],
          },
          {
            kind: "chat",
            title: t("Draft a message"),
            half: true,
            messages: [
              { text: t("Send the new quote and thank her for the call"), mine: true },
              {
                text: t("Hi Ingrid, thanks for the call last week. Here is the new quote, with the second phase moved to spring as you suggested. Shall we go through it on Thursday?"),
                mine: false,
              },
            ],
          },
          {
            kind: "rows",
            icon: "sparkles",
            title: t("Based on"),
            half: true,
            items: [
              { text: t("Follow-up due today"), tone: "accent" },
              { text: t("She called last, on 28 Nov"), tone: "neutral" },
              { text: t("1 open task linked to her"), tone: "neutral" },
            ],
          },
          {
            kind: "rows",
            icon: "listChecks",
            title: t("Linked work"),
            half: true,
            items: [
              { text: t("Write the new quote for Fjord Studio"), tone: "accent" },
              { text: t("Notes from the proposal meeting"), tone: "neutral" },
            ],
          },
        ],
        alt: t(
          "A contact's page in Kaizena Life: Ingrid Solberg's history of a meeting, an email and a call ends in a next step due today, and a message to her is drafted from it, with what it was based on and the work linked to her.",
        ),
        extra: inView,
      }),
    ],
    { className: "kl-people" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. Bringing everyone in, with the plan it needs under the headline (import.*, the import's merge, detail.field.*, company.*).
const IN = (): Item[] => [
  {
    icon: "usersRound",
    name: t("From your phone or a spreadsheet"),
    line: t("Export your contacts from your phone as a vCard file, or from Google, Outlook, Apple or LinkedIn as a spreadsheet, and bring them in."),
  },
  {
    icon: "rotateCcw",
    name: t("Merged, never doubled"),
    line: t("Someone you already have, by email or phone number, is merged: the import fills in what was missing and keeps what you wrote."),
  },
  {
    icon: "user",
    name: t("Personal, work or both"),
    line: t("Mark each person personal, work or both, add tags, skills and a birthday, and note how people are connected."),
  },
  {
    icon: "briefcase",
    name: t("Companies"),
    line: t("People at the same company are grouped, with when you last spoke and how many follow-ups are due."),
  },
];

const bringIn = (k: LifeKit) =>
  k.list({
    title: t(`Everyone, from everywhere. ${quiet("Without the duplicates.")}`),
    under: [
      { text: t("Your people, personal and work, on one list."), bold: true },
      { text: t(" Search by name, filter by tag or skill, and keep favourites at hand.") },
    ],
    items: IN(),
    after: [planLink(k, "free")],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. Keeping in touch (timeline.*, followUp.*, the draft and its basis, draft.notSent, emails.liveNote).
const TOUCH = (): Item[] => [
  {
    icon: "clipboardList",
    name: t("A history for each person"),
    line: t("Log a call, meeting, email, message or note, and who reached out. It stays on their page, newest first."),
  },
  {
    icon: "bell",
    name: t("One next step"),
    line: t("Give each person a follow-up and a date. When it is due, it waits on your Today board; snooze it a week if you need to."),
  },
  {
    icon: "sparkles",
    name: t("A message, drafted"),
    line: t("Say what you want to say, and the draft knows your history. It lists what it used, and nothing is sent from here."),
  },
  {
    icon: "mail",
    name: t("Their email, beside it"),
    line: t("With Google connected, your recent emails with them sit beside the history, read live from Gmail and never stored."),
  },
];

const keepInTouch = (k: LifeKit) =>
  k.band({
    title: t(`Never lose the thread. ${quiet("Or the next step.")}`),
    under: [
      { text: t("Open a person and see where you left off."), bold: true },
      { text: t(" What you talked about, what you owe them, and the work you share.") },
    ],
    facts: TOUCH(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Works with: Today (due follow-ups) and Tasks and projects (linked work). The assistant: draft_message, company_brief, logging and
// follow-ups; sending is held by the approval gate when it works on its own.
const works = (k: LifeKit) =>
  k.worksWith({
    pairs: [
      {
        icon: "calendarDays",
        name: t("Today and calendar"),
        line: t("Follow-ups that are due wait on your Today board, beside the day's tasks."),
        href: "/today",
        link: t("See Today and the calendar"),
      },
      {
        icon: "listChecks",
        name: t("Tasks and projects"),
        line: t("Link a task, a checklist item or a note to someone, and it shows on their page as linked work."),
        href: "/tasks-and-projects",
        link: t("See tasks and projects"),
      },
    ],
    assistant: t(
      "Ask what is happening with a company, log a call or set a follow-up. It drafts from your history, and when it works on its own it asks before it sends.",
    ),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. Questions: the phone (import.sourceVcard, sourceCsv, sourceLinkedin), duplicates (the import's merge), sending (draft.notSent; the
// assistant's email_send behind the approval gate), the plan (`page.contacts` in every plan).
const questions = (k: LifeKit) =>
  k.questions({
    items: [
      {
        q: t("Can I bring my contacts from my phone?"),
        a: [
          { text: t("Yes."), bold: true },
          {
            text: t(" Export them from your phone as a vCard (.vcf) file and import it. Google, Outlook, Apple and LinkedIn give you a spreadsheet (CSV), which works too."),
          },
        ],
      },
      {
        q: t("Will importing make duplicates?"),
        a: [
          { text: t("No."), bold: true },
          {
            text: t(" A person already there, matched by email or phone number, is merged: the import fills in what was missing and changes nothing you wrote."),
          },
        ],
      },
      {
        q: t("Does it send messages for me?"),
        a: [
          { text: t("Not from the contact's page."), bold: true },
          {
            text: t(
              " Copy the draft, or open it in your email app. With Gmail connected, the assistant can send it when you ask; when it works on its own, it asks you first.",
            ),
          },
        ],
      },
      {
        q: t("Which plan is Contacts in?"),
        a: [
          { text: t("Every plan, Free included."), bold: true },
          { text: t(" Drafting a message and the company pages are part of it too.") },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 7. The end: Start free, and the plans (the kit's default link).
const end = (k: LifeKit) =>
  k.end({
    title: t(`Keep in touch. ${quiet("On time.")}`),
    lead: [
      { text: t("Free, with no card."), bold: true },
      { text: t(" Contacts is in every plan, and every new account starts with 14 days of everything.") },
    ],
  });

// The page's own CSS: the look (inkCss), then the touch. With motion, once the window is in view (`[data-fx-in]`), her history comes in line
// by line, the next step last and in Indigo; then the draft's answer, then what it was based on.
const C = ".kl-people [data-fx-in] .grid.min-w-0";
const OWN = [
  `.kl-people .kz-app-preview .grid.min-w-0>div:nth-child(2) li:last-child>span:first-child{color:${INDIGO}}`,
  TURN_KEYS,
  `@media (prefers-reduced-motion:no-preference){${inTurn(".kl-people", { part: 2, lines: [1, 2, 3, 4], from: 0.3, step: 0.55 })}`,
  `${C}>div:nth-child(3) p+p{animation:kl-turn .7s ease 2.8s both}`,
  `${inTurn(".kl-people", { part: 4, lines: [1, 2, 3], from: 3.5, step: 0.3 })}}`,
];

function build(k: LifeKit) {
  return inkPageDoc({
    title: t("Contacts"),
    slug: "contacts",
    seo: {
      title: t("Contacts: your people, follow-ups and drafts"),
      description: t(
        "Bring your contacts in from your phone or a spreadsheet, keep each person's history, set follow-ups and get a message drafted from what you know.",
      ),
    },
    rows: [hero(k), stage(k), bringIn(k), keepInTouch(k), works(k), questions(k), end(k)],
    css: inkCss(...OWN),
  });
}

export const contactsPage = () => lifePage("contacts", build);

lifeChecks("contacts", contactsPage);

it("starts free, names its plan, links the assistant and plays only in view", () => {
  const page = JSON.stringify(contactsPage());
  expect(page).toContain("https://kaizenalife.com/sign-up");
  for (const href of ["/assistant", "/today", "/tasks-and-projects", "/features", "/plans"]) expect(page).toContain(`"href":"${href}"`);
  expect(page).toContain('"text":"In every plan, Free included"');
  expect(page).not.toContain('"href":"#');
  expect(page).not.toMatch(/avatar|iPhone|Android|App Store|Most popular|unlimited|invoice|\bPro\b/i);
  expect(page).toContain('"trigger":"view"');
  expect(contactsPage().css).toContain("prefers-reduced-motion:no-preference");
});
