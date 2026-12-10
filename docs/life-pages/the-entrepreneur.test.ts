// Kaizena Life for founders and freelancers (`/use-cases/the-entrepreneur`, the store *Kaizena Life*), made in ink on 10 December 2026 from
// the site map (docs/life-pages/site-map.md, *The pages*: "Your life and your business side by side with Kaizena Flow: one sign-in, the
// store's work on your Today, the two assistants handing each other tasks. Touch: a Work card on Today with the store's orders waiting").
// It links back up to the use cases once, and to kaizenaflow.com once: the only link that leaves the site besides the app.
//
// Every claim is read from the app (lifesaver-app):
// - One sign-in: each app is the other's sign-in provider (`lib/auth/kaizen-store.ts`, *Sign in with Kaizen Life* on Flow's
//   `src/app/admin/sign-in/kaizen-life/route.ts`); "Accounts with the same email link by themselves. Unlink any time in Settings"
//   (`messages/en/work.json` flow.invite.note, flow.notice.body: "Settings → Connected apps").
// - Work on Today: `app/app/today/work-section.tsx`, shown once the accounts are linked (`app/app/today/page.tsx`, `flowLink.state ===
//   "linked"`): overdue invoices, a running timer, time ready to invoice, repeating invoices and drafts (`lib/kaizena-flow/summary.ts`
//   `WorkSummaryNeedKind`; words `flow.need.*`), each opening in Kaizena Flow (`flow.settings.linked`).
// - The store in words: the assistant's store tools (`lib/agent/mcp-tools.ts`: `list_store_orders` with `to_send`, "paid, waiting to be
//   sent"; `get_store_sales`, `list_store_low_stock`, `list_store_bookings`), only once the person lets the assistants work together
//   (`server/services/agent-kaizen-store.ts` `assistantsOnFor`), switched on in Kaizena Flow (Flow's D517).
// - The two assistants: "Your AI manager can then ask about your day, tasks and calendar, and add a task or reminder here. Your assistant
//   here can read your stores and ask your AI manager, and store changes wait for your yes in Kaizena Flow" (`flow.settings.assistants.off`);
//   hand-offs with a report back into the chat (`hand_to_kaizena_flow`; `server/services/kaizena-flow-handoffs.ts` `tellUser`, words
//   `flow.handoff.waiting`: "Kaizena Flow waits for your yes: {task}"); off in either app (Flow's D517, `flow.settings.assistants.stop`).
// - Clients, time and invoices moved to Kaizena Flow (`flow.page.moved.body`; `next.config.ts` `/app/views` → `/app/work?moved=1`).
// - The plan: none of it is behind one. `app/app/work/layout.tsx` ("Not behind a plan"), `lib/billing/feature-keys.ts` ("/app/work itself
//   is not behind a plan"), no plan check in Today's Work card, `server/services/kaizena-flow.ts` or the store tools. (app-features.md and the
//   Home page's questions put Work in Plus; the code wins.)
// - Life's approval step (`lib/agent/approval-gate.ts`), as Home says it.
// Held back: invoices and clients in Life (moved), the video avatar, deep-work blocks, any testimonial, Kaizena Flow's prices.
//
// Its one signature touch: Today with the Work card from Kaizena Flow, the assistant answering what waits in the shop (three orders paid and
// waiting to be sent). Once the window is in view (`data-fx-in`) the answer arrives, then the Work card's rows, one by one; never with reduced
// motion, and without it the board reads whole. Orders reach Today through the assistant: the Work card itself lists Work's needs, never orders.
import { expect, it } from "vitest";

import { MIST, SAFFRON } from "../site-pages/ink";
import { inkCss, inkPageDoc, lifeChecks, lifePage, quiet, t, type Item, type LifeKit } from "./life";

const FLOW = "https://kaizenaflow.com";

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero.
const hero = (k: LifeKit) =>
  k.hero({
    title: t(`Your life and your business. ${quiet("Side by side.")}`),
    lead: [
      { text: t("Kaizena Life for your days, Kaizena Flow for your business."), bold: true },
      { text: t(" One sign-in for both, the work that needs you on your Today, and two assistants that hand each other tasks.") },
    ],
    link: { text: t("See what the assistant can do"), href: "/assistant" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: Today (`messages/en/today.json`), the assistant's answer from the store tools, and the Work card (`work.json`
// flow.card.from, flow.need.*). The names and figures are an illustration (D916); no amount, which the claims filter reads as a price.
const stage = (k: LifeKit) =>
  k.stage(
    [
      k.win({
        bar: t("Today"),
        side: [t("Today"), t("Calendar"), t("Planning"), t("Life"), t("Health"), t("Cash Flow")],
        parts: [
          {
            kind: "chat",
            title: t("Assistant"),
            messages: [
              { text: t("What's waiting in the shop today?"), mine: true },
              { text: t("Three orders are paid and waiting to be sent, and two products are running low."), mine: false },
            ],
          },
          {
            kind: "rows",
            icon: "briefcase",
            title: t("Work · from Kaizena Flow"),
            half: true,
            boxed: true,
            items: [
              { text: t("2 invoices overdue · oldest 9 days"), tone: "warning" },
              { text: t("Timer running · 1 h 12 min"), tone: "accent" },
              { text: t("3 h 30 min ready to invoice"), tone: "neutral" },
            ],
          },
          {
            kind: "checklist",
            title: t("Tasks due today"),
            mark: "circle",
            half: true,
            items: [
              { text: t("Send the school form"), done: true },
              { text: t("Call the accountant"), done: false },
              { text: t("Book the car service"), done: false },
            ],
          },
          {
            kind: "rows",
            icon: "calendarDays",
            title: t("Coming up (7 days)"),
            half: true,
            items: [
              { text: t("Supplier call · Tue"), tone: "neutral" },
              { text: t("Parents' evening · Thu"), tone: "neutral" },
              { text: t("Market stall · Sat"), tone: "neutral" },
            ],
          },
          {
            kind: "rows",
            icon: "bell",
            title: t("Reminders"),
            half: true,
            items: [
              { text: t("Swimming kit · 07:30"), tone: "neutral" },
              { text: t("Post the parcels · 15:00"), tone: "neutral" },
            ],
          },
        ],
        alt: t(
          "Today in Kaizena Life for someone who runs a business: the assistant answers that three orders are paid and waiting to be sent, and the Work card from Kaizena Flow lists two overdue invoices, a running timer and time ready to invoice, beside the day's tasks and reminders.",
        ),
        extra: { motion: { enter: { effect: "fade", trigger: "view", speed: "fast" }, scroll: { effect: "scale-down", intensity: "subtle" } } },
      }),
    ],
    { className: "kl-founder" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. Side by side: what each app does (Flow: `flow.invite.description`), and where each yes is given.
const SIDES = (): Item[] => [
  {
    icon: "house",
    name: t("Kaizena Life"),
    line: t("Your day, your home and the people in it, with an assistant that works across all of them."),
  },
  {
    icon: "store",
    name: t("Kaizena Flow"),
    line: t("Clients, time and invoices for your business, and an online store if you want one."),
    href: FLOW,
    link: t("Visit kaizenaflow.com"),
  },
  {
    icon: "shieldCheck",
    name: t("Your yes, in each"),
    line: t("Store changes wait for your yes in Kaizena Flow. Here, when the assistant works on its own, it asks before it sends, posts, spends or deletes."),
  },
];

const sides = (k: LifeKit) =>
  k.band({
    title: t(`Two apps, one you. ${quiet("Each does its part.")}`),
    under: [
      { text: t("Kaizena Flow is our app for running a business."), bold: true },
      { text: t(" Link it to Kaizena Life and the two work as one.") },
    ],
    facts: SIDES(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. What linking brings, a part a line.
const LINKED = (): Item[] => [
  {
    icon: "lock",
    name: t("One sign-in"),
    line: t("Sign in to Kaizena Flow with your Kaizena Life account, or the other way round. Accounts with the same email link by themselves."),
  },
  {
    icon: "briefcase",
    name: t("Your work on Today"),
    line: t("Overdue invoices, a running timer and time ready to invoice show on Today, beside the school run. A tap opens it in Kaizena Flow."),
    href: "/today",
    link: t("See Today and the calendar"),
  },
  {
    icon: "store",
    name: t("Your shop, in words"),
    line: t("Ask the assistant what is waiting: orders to send, the week's sales, products running low, the day's bookings."),
  },
  {
    icon: "sparkles",
    name: t("Two assistants, working together"),
    line: t("Your AI manager in Kaizena Flow can ask about your day and add a task or a reminder here. You switch it on in Kaizena Flow, and stop it in either app."),
  },
];

const linked = (k: LifeKit) =>
  k.list({
    title: t(`Link them once. ${quiet("Useful every day.")}`),
    under: [
      { text: t("In every plan, Free included."), bold: true },
      { text: t(" Unlink any time in Settings, under Connected apps.") },
    ],
    items: LINKED(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. A hand-off, as the chat shows it: the task passed on, Kaizena Flow's report back marked as its own, and what waits for a yes (Saffron).
// The default persona is named once (site-map.md, *The words*: Kaizena Agent).
const handoff = (k: LifeKit) =>
  k.list({
    title: t(`Hand it over. ${quiet("It reports back.")}`),
    under: [
      { text: t("Ask the assistant to pass a task to Kaizena Flow."), bold: true },
      { text: t(" Your AI manager there takes it at once, and its report comes back into your chat. Anything it changes waits for your yes in Kaizena Flow.") },
    ],
    blocks: [
      k.win({
        bar: t("Assistant"),
        parts: [
          {
            kind: "chat",
            title: t("Kaizena Agent"),
            messages: [
              { text: t("Ask Kaizena Flow to send the three paid orders."), mine: true },
              { text: t("Handed over to your AI manager in Kaizena Flow. It will report back here."), mine: false },
              { text: t("Kaizena Flow waits for your yes: send the three paid orders."), mine: false },
            ],
          },
        ],
        alt: t(
          "The assistant's chat: asked to have Kaizena Flow send three paid orders, it hands the task over, and Kaizena Flow's report comes back that the change waits for your yes.",
        ),
        extra: { className: "kl-handoff", motion: { enter: { effect: "fade", trigger: "view", speed: "fast" } } },
      }),
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. Questions.
const questions = (k: LifeKit) =>
  k.questions({
    items: [
      {
        q: t("Do I need Kaizena Flow?"),
        a: [
          { text: t("No."), bold: true },
          { text: t(" Kaizena Life works on its own. Link the two when you run a business, and your work shows up on Today.") },
        ],
      },
      {
        q: t("Which plan do I need?"),
        a: [
          { text: t("Linking works in every plan, Free included."), bold: true },
          { text: t(" Kaizena Flow has plans of its own.") },
        ],
      },
      {
        q: t("What can my AI manager see of my life?"),
        a: [
          { text: t("Only what you let it."), bold: true },
          {
            text: t(
              " Once you let your assistants work together, your AI manager can ask about your day, tasks and calendar, and add a task or a reminder. You stop it in either app.",
            ),
          },
        ],
      },
      {
        q: t("Where are my invoices and clients?"),
        a: [
          { text: t("In Kaizena Flow."), bold: true },
          { text: t(" Clients, time and invoices moved there. Kaizena Life shows what needs you, and opens Kaizena Flow when you tap.") },
        ],
      },
      {
        q: t("How do I link the two?"),
        a: [
          { text: t("Sign in to Kaizena Flow with your Kaizena Life account."), bold: true },
          { text: t(" Accounts with the same email link by themselves, and Work in the app shows the way in.") },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 7. Works with: the parts this one makes better, the assistant here, and the way back up to the use cases.
const works = (k: LifeKit) =>
  k.worksWith({
    pairs: [
      {
        icon: "calendarDays",
        name: t("Today and calendar"),
        line: t("Your business's work sits on your day, beside the family's plans."),
        href: "/today",
        link: t("See Today and the calendar"),
      },
      {
        icon: "listChecks",
        name: t("Tasks and projects"),
        line: t("Plan a launch as a project, with checklists you can use again."),
        href: "/tasks-and-projects",
        link: t("See tasks and projects"),
      },
      {
        icon: "usersRound",
        name: t("Contacts"),
        line: t("Clients and suppliers as people, with follow-ups and a drafted message."),
        href: "/contacts",
        link: t("See Contacts"),
      },
    ],
    assistant: t("It reads your shop, says what is waiting, and hands Kaizena Flow a task when you ask."),
    up: { text: t("See every use case"), href: "/use-cases" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 8. The end: Start free, and the plans.
const end = (k: LifeKit) =>
  k.end({
    title: t(`Run both from one day. ${quiet("Start with today.")}`),
    lead: [
      { text: t("Free, with no card."), bold: true },
      { text: t(" Every new account starts with 14 days of everything.") },
    ],
  });

// The page's own CSS: the look, then the touch. The Work card on Today in a hairline of the assistant's Indigo; with motion, once the
// window is in view, the answer arrives after the question, then the Work card's rows one by one. In the hand-off, Kaizena Flow's report
// is what waits for your yes: its edge in Saffron; the hand-over and the report arrive in turn.
const C = ".kl-founder .kz-app-preview";
const W = ".grid.min-w-0>div:nth-child(2)";
const H = ".kl-handoff .kz-app-preview .mr-auto";
const OWN = [
  `${C} ${W}{border-color:rgba(166,174,255,.45)}${C} ${W} li:first-child>span:last-child{box-shadow:0 0 0 3px rgba(224,123,0,.18)}`,
  `${C} .grid.min-w-0>div:nth-child(1) p{color:${MIST}}${C} .grid.min-w-0>div:nth-child(1) p.ml-auto{color:#0c0d12}`,
  `${H}:last-child{box-shadow:inset 3px 0 0 ${SAFFRON};color:#f3f2ee}`,
  `@keyframes kl-reply{0%,40%{opacity:0;transform:translateY(6px)}100%{opacity:1;transform:none}}@keyframes kl-row{0%,55%{opacity:0;transform:translateX(-10px)}100%{opacity:1;transform:none}}`,
  `@media (prefers-reduced-motion:no-preference){.kl-founder [data-fx-in] .grid.min-w-0>div:nth-child(1) p+p{animation:kl-reply 1.6s ease both}`,
  `.kl-founder [data-fx-in] ${W} li{animation:kl-row 2.4s ease both}.kl-founder [data-fx-in] ${W} li:nth-child(2){animation-duration:2.9s}.kl-founder [data-fx-in] ${W} li:nth-child(3){animation-duration:3.4s}`,
  `.kl-handoff[data-fx-in] .mr-auto,.kl-handoff [data-fx-in] .mr-auto{animation:kl-reply 1.8s ease both}.kl-handoff[data-fx-in] .mr-auto:last-child,.kl-handoff [data-fx-in] .mr-auto:last-child{animation-duration:3.2s}}`,
];

function build(k: LifeKit) {
  return inkPageDoc({
    title: t("Founders and freelancers"),
    slug: "use-cases/the-entrepreneur",
    seo: {
      title: t("Kaizena Life for founders and freelancers"),
      description: t("Your life in Kaizena Life, your business in Kaizena Flow: one sign-in, your work on Today, and two assistants that hand each other tasks."),
    },
    rows: [hero(k), stage(k), sides(k), linked(k), handoff(k), questions(k), works(k), end(k)],
    css: inkCss(...OWN),
  });
}

export const theEntrepreneurPage = () => lifePage("the-entrepreneur", build);

lifeChecks("the-entrepreneur", theEntrepreneurPage);

it("leaves the site once, for Kaizena Flow, links back up to the use cases and sells nothing that moved", () => {
  const page = JSON.stringify(theEntrepreneurPage());
  expect(page).toContain("https://kaizenalife.com/sign-up");
  const outside = [...page.matchAll(/"href":"(https?:[^"]+)"/g)].map((m) => m[1]).filter((href) => !href.startsWith("https://kaizenalife.com/"));
  expect(outside).toEqual([FLOW]);
  for (const href of ["/use-cases", "/today", "/tasks-and-projects", "/contacts", "/assistant", "/plans"]) expect(page).toContain(`"href":"${href}"`);
  expect(page).not.toContain('"href":"#');
  expect(page).not.toMatch(/avatar|iPhone|Android|App Store|Most popular|command cent|create invoices|send invoices/i);
  expect(theEntrepreneurPage().css).toContain("prefers-reduced-motion:no-preference");
});
