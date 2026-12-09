// Projects (`/projects`, *Projects* in the header's Run column), made again in ink on 9 December 2026 from the site map
// (docs/site-pages/site-map.md, *The pages*): checklists and projects for a team, sold on their own (D904, docs/projects.md P8).
//
// What changed: the draft of 26 November (standalone-products.test.ts, `PROJECTS`) was the feature pages' sand template and left out what
// was built later that day (reminders P4.3, a customer on a task P4.7, the octopus' pairs P8.3, the AI manager's tools P8.3c). This page
// shows a project's checklist at work instead. Its one signature touch: as the window comes into view, two more of the team's tasks tick
// themselves off, each by the person named on it, and the project's bar fills (the light refresh shows a teammate's ticks without
// reloading, P4.10). It plays once (the builder's waypoint, `data-fx-in`), never with reduced motion; the page reads fully without it.
//
// Its main action is the sign-up for extensions with Projects ticked (`/sign-up/extensions?with=projects`, P8.2): Projects is sold on its own
// (docs/extensions.md 7, `commerce.extensions.standalone` true, STANDALONE_SIGNUP_OPEN), and a workspace starts with the `projects` feature
// on (P8.1). The words stay *Get Started with Flow*, as every page's. Held back: attachments (P4.5), tasks the AI manager works on (P5.3),
// Kaizen Life showing projects (P6.4), all *Planned*; prices (the plans page has them).
import { expect, it } from "vitest";

import { INK, MIST, PAPER } from "./ink";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet, type Item } from "./ink-rows";

const k = inkSite("projects");
const { L } = k;

/** The sign-up for extensions with Projects ticked (P8.2, src/components/platform-routes/sign-up-extensions.tsx, `?with=`). */
const SIGN_UP = { href: "/sign-up/extensions?with=projects" };

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero. Checklists and projects (P1 to P3), who does what and by when (Advanced lists, P3), a list, a board, a calendar or a timeline
// (P3, P4.13); no store needed (P8.2), 14 days free (EXTENSION_TRIAL_DAYS).
const hero = () =>
  k.hero({
    title: L(`Your team's work. ${quiet("Ticked off as it happens.")}`, `Teamets arbeid. ${quiet("Krysset av mens det skjer.")}`),
    lead: [
      { text: L("Checklists and projects for your team.", "Sjekklister og prosjekter for teamet ditt."), bold: true },
      {
        text: L(
          " Who does what and by when, as a list, a board, a calendar or a timeline. No online store needed, and 14 days free.",
          " Hvem gjør hva og innen når, som en liste, en tavle, en kalender eller en tidslinje. Du trenger ingen nettbutikk, og de første 14 dagene er gratis.",
        ),
      },
    ],
    action: SIGN_UP,
    link: { text: L("Already on Flow? Add it to your account", "Bruker du Flow allerede? Legg den til kontoen din"), href: "/admin/account/extensions" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: a project (its health *On track*, the catalogue's `health.green`) with its bar and its checklist, each task with its
// person (Advanced lists, P3); a routine (P4.1: every day at a time of day, *3 in a row*); a task made from an order (P8.3a, its title as
// *Make a task* writes it, *Follow up order 1042*, P8.3c). The menu is the admin's (Projects, Checklists, All tasks, Routines, Templates).
// The names and figures are an illustration (D916).
const TASKS = (): { text: string; done: boolean }[] => [
  { text: L("Order the new shelves · Ola", "Bestill de nye hyllene · Ola"), done: true },
  { text: L("Photograph the spring range · Maria", "Fotografer vårkolleksjonen · Maria"), done: true },
  { text: L("Update the opening hours · Jonas", "Oppdater åpningstidene · Jonas"), done: true },
  { text: L("Email the regulars · Maria", "Send e-post til stamkundene · Maria"), done: true },
  { text: L("Dress the shop window · Ola", "Pynt butikkvinduet · Ola"), done: false },
];

const stage = () =>
  k.stage(
    [
      k.win({
        bar: L("Projects", "Prosjekter"),
        side: [L("Projects", "Prosjekter"), L("Checklists", "Sjekklister"), L("All tasks", "Alle oppgaver"), L("Routines", "Rutiner"), L("Templates", "Maler")],
        parts: [
          { kind: "title", title: L("Spring opening", "Våråpning"), aside: L("On track", "I rute"), asideTone: "accent", asidePill: true },
          { kind: "progress", value: 80 },
          { kind: "checklist", title: L("Before we open", "Før vi åpner"), mark: "box", divided: true, items: TASKS() },
          {
            kind: "rows",
            icon: "rotateCcw",
            title: L("Routines", "Rutiner"),
            half: true,
            boxed: true,
            items: [
              { text: L("Open the shop · every morning", "Åpne butikken · hver morgen"), tone: "neutral" },
              { text: L("Count the till · 3 in a row", "Tell opp kassen · 3 på rad"), tone: "neutral" },
            ],
          },
          {
            kind: "rows",
            icon: "shoppingBag",
            title: L("From the shop", "Fra butikken"),
            half: true,
            boxed: true,
            items: [
              { text: L("Follow up order 1042", "Følg opp ordre 1042"), tone: "neutral" },
              { text: L("Answer a review · Jonas", "Svar på en anmeldelse · Jonas"), tone: "neutral" },
            ],
          },
        ],
        alt: L(
          "A project in Kaizena Flow: its checklist ticks off as Jonas and Maria finish their tasks, its bar fills to four of five, beside the routines and tasks made from the shop.",
          "Et prosjekt i Kaizena Flow: sjekklisten krysses av etter hvert som Jonas og Maria gjør oppgavene sine, og linjen fylles til fire av fem, ved siden av rutinene og oppgavene fra butikken.",
        ),
        extra: { motion: { enter: { effect: "fade", trigger: "view", speed: "fast" }, scroll: { effect: "scale-down", intensity: "subtle" } } },
      }),
    ],
    { className: "kf-projects" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. Start simple, grow when needed: a plain checklist (P2: type a line and press Enter, paste many lines, sections, the Done line),
// Advanced lists (P3: statuses, people, dates, priority, cost, subtasks; P4.6 categories and tags; P4.4 comments), projects (P3: a status,
// health, a list and a board; P4.13 calendar and timeline), routines (P4.1: every day, weekdays or days of the month, at times of the day,
// the run), templates (P4.12).
const GROW = (): Item[] => [
  {
    icon: "listChecks",
    name: L("Checklists in seconds", "Sjekklister på sekunder"),
    line: L("Type a line and press Enter, or paste many at once. Done tasks sink below the open ones.", "Skriv en linje og trykk Enter, eller lim inn mange på én gang. Ferdige oppgaver legger seg under de åpne."),
  },
  {
    icon: "clipboardList",
    name: L("Advanced when you want it", "Avansert når du vil"),
    line: L(
      "Switch a list to Advanced for statuses, people, dates, priority, cost, subtasks, tags and comments. A plain list stays plain.",
      "Gjør en liste avansert for statuser, personer, datoer, prioritet, kostnad, deloppgaver, etiketter og kommentarer. En enkel liste forblir enkel.",
    ),
  },
  {
    icon: "calendarDays",
    name: L("Projects four ways", "Prosjekter på fire måter"),
    line: L("Each project has a status and a health, seen as a list, a board, a calendar or a timeline.", "Hvert prosjekt har en status og en helse, vist som liste, tavle, kalender eller tidslinje."),
  },
  {
    icon: "rotateCcw",
    name: L("Routines that come back", "Rutiner som kommer igjen"),
    line: L("A task can return every day, on weekdays or on days of the month, at the times you choose, and counts its run.", "En oppgave kan komme igjen hver dag, på hverdager eller på bestemte datoer, til tidene du velger, og teller hvor mange ganger på rad."),
  },
  {
    icon: "book",
    name: L("Templates", "Maler"),
    line: L("Keep any list as a template, and start the next one with its sections and tasks in place.", "Behold en liste som mal, og start den neste med seksjonene og oppgavene på plass."),
  },
];

const grow = () =>
  k.list({
    title: L(`Start with a list. ${quiet("Grow into projects.")}`, `Start med en liste. ${quiet("Voks til prosjekter.")}`),
    under: [
      { text: L("Every list starts plain.", "Hver liste starter enkel."), bold: true },
      { text: L(" Any list can take on more when your team needs it.", " Hver liste kan få mer når teamet trenger det.") },
    ],
    items: GROW(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. Nothing slips: all tasks (P4.8: every open task across lists, the soonest first, filtered by who, priority, due, category and tags), reminders (P4.3: on
// a task or a list, by email and a notification on the person's devices), a task's person told by email (P8.3d), what is late or due today
// on Home, a member's own, the team's in the morning briefing (P4.9), and a teammate's ticks without reloading (P4.10).
const SLIP = (): Item[] => [
  {
    icon: "eye",
    name: L("Every task in one view", "Alle oppgaver i én visning"),
    line: L("All open tasks across your lists, the soonest first, filtered by person, priority, due date or tag.", "Alle åpne oppgaver på tvers av listene, det nærmeste først, filtrert på person, prioritet, frist eller etikett."),
  },
  {
    icon: "bell",
    name: L("Reminders", "Påminnelser"),
    line: L("On a task or a whole list, by email and a notification on your devices.", "På en oppgave eller en hel liste, på e-post og som varsel på enhetene dine."),
  },
  {
    icon: "mail",
    name: L("Told when it's theirs", "Varslet når den er deres"),
    line: L("When you give someone a task, they get an email with a link to it.", "Når du gir noen en oppgave, får de en e-post med lenke til den."),
  },
  {
    icon: "users",
    name: L("The team, in step", "Teamet i takt"),
    line: L("A teammate's ticks show on your screen without reloading.", "Det en kollega krysser av, vises på skjermen din uten at du laster inn på nytt."),
  },
];

const slip = () =>
  k.band({
    title: L(`Nothing slips. ${quiet("Nobody has to chase.")}`, `Ingenting glipper. ${quiet("Ingen må mase.")}`),
    under: [
      { text: L("What is late or due today shows on Home.", "Det som er forsinket eller skal gjøres i dag, vises på Hjem."), bold: true },
      { text: L(" Each person sees their own, and the morning briefing sums up the team's.", " Hver person ser sitt eget, og morgenbriefen oppsummerer teamets.") },
    ],
    facts: SLIP(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Works with: Deals and contracts (a won deal starts its project with one press, from a template if chosen, P8.3b), the support desk and
// the shop (*Make a task* from a conversation, an order, a return or a review, linked back, P8.3a), Work and Books (a list's time goes to an
// assignment and its tasks log time there, P8.3d). The AI manager: `projects_overview`, `add_task`, `tick_task` (P8.3c).
const works = () =>
  k.worksWith({
    pairs: [
      {
        icon: "briefcase",
        name: L("Deals and contracts", "Avtaler og kontrakter"),
        line: L("A won deal starts its project with one press, from a template if you like.", "En vunnet avtale starter prosjektet sitt med ett trykk, fra en mal om du vil."),
        href: "/deals",
        link: L("See deals and contracts", "Se avtaler og kontrakter"),
      },
      {
        icon: "headphones",
        name: L("Support desk", "Kundestøtte"),
        line: L("Make a task from a conversation, an order, a return or a review. The task links back.", "Lag en oppgave fra en samtale, en bestilling, en retur eller en anmeldelse. Oppgaven lenker tilbake."),
        href: "/support-desk",
        link: L("See the support desk", "Se kundestøtten"),
      },
      {
        icon: "clock",
        name: L("Work and Books", "Work og regnskap"),
        line: L("Send a list's time to a client's assignment, and log time on each task, ready to invoice.", "Send tiden på en liste til et kundeoppdrag, og før timer på hver oppgave, klare til fakturering."),
        href: "/work",
        link: L("See Work and Books", "Se Work og regnskap"),
      },
    ],
    ai: L("Ask what's due this week, or tell it to add a task or tick one off.", "Spør hva som skal være ferdig denne uken, eller be den legge til en oppgave eller krysse av en."),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. Questions: no store (P8.2), people (P8.1: one size *5 people*; a read-only member is free), templates (P4.12), a customer on a task
// (P4.7), languages (the admin in English and Norwegian, each person's own).
const questions = () =>
  k.questions({
    items: [
      {
        q: L("Do I need an online store?", "Trenger jeg en nettbutikk?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          { text: L(" Projects works on its own. Add a store later, and its orders and returns can make tasks.", " Prosjekter fungerer alene. Legg til en butikk senere, så kan bestillinger og returer bli oppgaver.") },
        ],
      },
      {
        q: L("How many people can use it?", "Hvor mange kan bruke det?"),
        a: [
          { text: L("Five people are included.", "Fem personer er inkludert."), bold: true },
          { text: L(" Anyone who only reads your lists is free, and you can add more people as the team grows.", " Den som bare leser listene, er gratis, og du kan legge til flere etter hvert som teamet vokser.") },
        ],
      },
      {
        q: L("Can a task be about a customer?", "Kan en oppgave handle om en kunde?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          { text: L(" Choose the customer on the task, and it links to their page.", " Velg kunden på oppgaven, så lenker den til siden deres.") },
        ],
      },
      {
        q: L("Which languages does it speak?", "Hvilke språk snakker det?"),
        a: [
          { text: L("English and Norwegian.", "Engelsk og norsk."), bold: true },
          { text: L(" Each person works in their own language, and emails reach them in it.", " Hver person jobber på sitt eget språk, og e-postene kommer på det.") },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 7. The end: the Projects sign-up, and the plans (the kit's default link).
const end = () =>
  k.end({
    title: L(`Make the first list. ${quiet("Invite the team later.")}`, `Lag den første listen. ${quiet("Inviter teamet senere.")}`),
    lead: [
      { text: L("Start with what you have to do this week.", "Start med det du må gjøre denne uken."), bold: true },
      { text: L(" Free for 14 days.", " Gratis i 14 dager.") },
    ],
    action: SIGN_UP,
  });

// The page's own CSS: the look (inkCss), then the signature touch. Here an open box is the team's (grey, not the owner's Saffron), a ticked one
// Paper with an Ink tick, the bar Paper. With motion, once the window is in view (`[data-fx-in]`), the third and fourth tasks are still open
// (a cover over their box, the line not struck) and tick in turn while the bar fills from two fifths to four.
const C = ".kf-projects .kz-app-preview";
const TICKS = [1.4, 2.8];
const OWN = [
  `${C} li>span.size-4.border{border-color:#4a4d5c!important;position:relative}${C} li:has(.line-through)>span.size-4{background:${PAPER}!important;border-color:${PAPER}!important;color:${INK}}`,
  `${C} .h-full.rounded-full{background:${PAPER}!important}${C} li>span.size-4::before{content:"";position:absolute;inset:-1px;border-radius:inherit;border:1px solid #4a4d5c;background:#16171e;opacity:0}`,
  `@keyframes kf-cover{0%,99%{opacity:1}}@keyframes kf-strike{0%,99%{color:${PAPER};text-decoration-color:transparent}}@keyframes kf-fill{0%,${Math.round((TICKS[0] / 3.2) * 100)}%{width:40%}${Math.round((TICKS[0] / 3.2) * 100) + 1}%,${Math.round((TICKS[1] / 3.2) * 100)}%{width:60%}}`,
  `@media (prefers-reduced-motion:no-preference){.kf-projects [data-fx-in] .h-full.rounded-full{animation:kf-fill 3.2s ease both}`,
  TICKS.map((t, i) => `.kf-projects [data-fx-in] li:nth-child(${i + 3})>span::before{animation:kf-cover ${t}s both}.kf-projects [data-fx-in] li:nth-child(${i + 3})>span+*{animation:kf-strike ${t}s both}`).join(""),
  `}${C} li .line-through{color:${MIST}}`,
];

function build() {
  return inkPageDoc({
    title: L("Projects", "Prosjekter"),
    slug: "projects",
    seo: {
      title: L("Projects and checklists for your team | Kaizena Flow", "Prosjekter og sjekklister for teamet | Kaizena Flow"),
      description: L(
        "Checklists and projects: who does what and by when, as a list, a board, a calendar or a timeline. No online store needed. 14 days free.",
        "Sjekklister og prosjekter: hvem gjør hva og innen når, som liste, tavle, kalender eller tidslinje. Ingen nettbutikk trengs. 14 dager gratis.",
      ),
    },
    rows: [hero(), stage(), grow(), slip(), works(), questions(), end()],
    css: inkCss(...OWN),
  });
}

export const projectsPage = () => k.bilingual(build);

// Kaizena Flow (the window's side title) reads the same in Norwegian.
inkChecks("projects", projectsPage, { sameInNb: 1 });

it("leads to the Projects sign-up and ticks its tasks only in view", () => {
  const page = JSON.stringify(projectsPage());
  expect(page).toContain("/sign-up/extensions?with=projects");
  expect(page).not.toContain('"href":"#');
  expect(page).toContain('"trigger":"view"');
  expect(projectsPage().css).toContain("prefers-reduced-motion:no-preference");
});
