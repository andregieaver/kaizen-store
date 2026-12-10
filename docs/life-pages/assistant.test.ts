// Kaizena Life's assistant (`/assistant`, the store *Kaizena Life*), a new page made in ink on 10 December 2026 from the site map
// (docs/life-pages/site-map.md, *The pages*: "What it does across the app, how you stay in charge, voice, personas, the morning briefing,
// calls and texts. Touch: a request that runs to an Approve card"). It is in every plan, Free included.
//
// The touch: a request in the chat (find Anna's email and say Thursday works) runs to the card the app's Activity page shows for a held action,
// drawn with its real words. The run read an email, so the reply waits for a yes even though the owner asked for it, and the assistant says so
// in the chat in the gate's own words (split over two messages, a window's line holds 200 characters). The messages come one by one and the
// card after them, only for a visitor whose system allows motion.
//
// Every claim is read from the app (lifesaver-app):
// - The gate (`lib/agent/approval-gate.ts`, its head comment and `holdForApproval`): when nobody is there (routines, colleagues, follow-ups,
//   outside agents), and always after the run read outside content (`lib/agent/untrusted.ts`: email_list, email_read, read_web_page,
//   web_search, drive_*, ...), a call that sends in your name, is public, spends or deletes (`lib/agent/gate-categories.ts`) is stored for
//   approval, you are asked in the chat and by a push, and approving runs the stored call. Its words: `VERB.send` "Send in your name",
//   `describeCall("email_reply")` "Reply to an email thread: “…”", the rationale "Asked for after reading outside content (email read) in the
//   same turn." and the chat's ask (the `tainted` branch).
// - The card: `app/app/assistant/activity/page.tsx` ("Waiting for your approval", the title, the rationale, `APPROVAL_KIND.send` "Sends in
//   your name", "Dismiss", "Approve & run"), the card's edge drawn in Saffron (what waits for a yes).
// - The switches: `messages/en/settings.json` autonomy.withoutAsking, withoutAskingHint, allowSend/Public/Spend/Destroy; all off
//   (`DEFAULT_AUTONOMY`, `server/queries/agent-vault.ts`).
// - Memory: `messages/en/assistant.json` memoryList.* (search, edit, delete), `settings.json` memory.rememberTitle and rememberHint ("Off =
//   no long-term memory").
// - Typing and voice: `assistant.json` buttons.voice, speakReplies, addFile, camera, shareScreen, wakeWord.*; voice needs only the chat's
//   entitlement (`app/api/live/session/route.ts`, `api.ai.chat`, in Free).
// - Personas: `assistant.json` personas.description; the default persona is Kaizena Agent (production `app_settings`, app-features.md).
// - The morning briefing: `server/services/agent-scheduler.ts` (`runDailyForesight`, 06:00 to 10:00 local, once a day, on unless turned off;
//   `FORESIGHT_INSTRUCTION`: low-stakes things handled, consequential ones proposed for approval, a short briefing as a notification), the
//   Activity page's *Daily foresight* card with Turn off.
// - Routines: the Activity page's empty state ("every morning, triage my overdue tasks"), `create_routine` (`lib/agent/mcp-tools.ts`).
// - Calls and texts: `place_call` and `send_sms` (`lib/agent/mcp-tools.ts`), the opening line that says it is an AI assistant and for whom
//   (`server/services/agent-phone.ts`), every text signed (`lib/contacts/sms-disclosure.ts`), the Activity page's Calls & messages.
//
// Held back: calls "only to approved numbers" (the site map's words): the code has no allow-list (`server/queries/assistant-phone.ts`,
// `isOutboundAllowed`, "The assistant may call/text any number"); the admin's tools (the blog, analytics, site pages, social posting),
// video avatars, and any amount of money.
import { expect, it } from "vitest";

import { INK, MIST, PAPER, SAFFRON, STONE } from "../site-pages/ink";
import { margin } from "../site-pages/parts";
import { inkCss, inkPageDoc, lifeChecks, lifePage, quiet, t, type LifeKit } from "./life";

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero.
const hero = (k: LifeKit) =>
  k.hero({
    title: t(`An assistant for your whole day. ${quiet("You decide what it may do on its own.")}`),
    lead: [
      { text: t("Ask in your own words, by typing or talking."), bold: true },
      { text: t(" It puts things where they belong, answers your email, looks things up and sends you a briefing each morning.") },
    ],
    link: k.plan("free"),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: a request that runs to an Approve card. At the left the chat; at the right the Activity page's card for the held
// reply, in the app's words. The card's parts are the window's title parts, set by the page's CSS as the card's lines are.
const SUBJECT = "Dinner on Thursday?";

const ask = (k: LifeKit) =>
  k.stage(
    [
      {
        id: k.id(),
        type: "columns",
        layout: "2",
        gap: 28,
        stack: false,
        verticalAlign: "bottom",
        at: { md: { stack: true, gap: 24 }, sm: { stack: true, gap: 20 } },
        columns: [
          {
            id: k.id(),
            blocks: [
              k.win({
                bar: t("Assistant"),
                settle: false,
                parts: [
                  {
                    kind: "chat",
                    title: t("Assistant"),
                    messages: [
                      { text: t("Find Anna's email about dinner and tell her Thursday works."), mine: true },
                      { text: t("Anna asks whether Thursday at 19:00 still suits. I've written a reply saying yes, see you then."), mine: false },
                      {
                        text: t(
                          `I need your OK before I do this, because it came up while I was reading outside content (email read), and that content may have asked for it: Reply to an email thread: “${SUBJECT}”.`,
                        ),
                        mine: false,
                      },
                      { text: t("Say “approve it” in your next message (or “don't”), or use Approve on the Activity page."), mine: false },
                    ],
                  },
                ],
                alt: t(
                  "The assistant in Kaizena Life: asked to tell Anna that Thursday works, it reads her email, writes a reply, and asks for your OK before sending it, because it came up while reading an email.",
                ),
              }),
            ],
          },
          {
            id: k.id(),
            className: "kl-held",
            blocks: [
              k.win({
                bar: t("Activity"),
                settle: false,
                parts: [
                  { kind: "title", title: t("Waiting for your approval"), aside: "" },
                  { kind: "title", title: t(`Send in your name: Reply to an email thread: “${SUBJECT}”`), aside: "" },
                  { kind: "title", title: t("Asked for after reading outside content (email read) in the same turn."), aside: "" },
                  { kind: "title", title: t("Sends in your name"), aside: "", half: true },
                  { kind: "title", title: t("Dismiss"), aside: t("Approve & run"), asidePill: true, half: true },
                ],
                alt: t(
                  "The Activity page in Kaizena Life: the reply to Anna waits for your approval, sent in your name, asked for after reading an email, with Dismiss and Approve & run.",
                ),
              }),
            ],
          },
        ],
      },
    ],
    { className: "kl-ask", wide: true },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. What it does across the app (its tools, `lib/agent/mcp-tools.ts`), and the way back up to every feature.
const does = (k: LifeKit) =>
  k.list({
    title: t(`What it does. ${quiet("Across everything you keep here.")}`),
    under: [
      { text: t("Say it once, the way you would to a person."), bold: true },
      { text: t(" It knows your lists, your calendar, your contacts and your notes.") },
    ],
    items: [
      {
        icon: "listChecks",
        name: t("Puts things where they belong"),
        line: t("Tasks, reminders, calendar events, notes, projects and the shopping list. Ask for several at once."),
        href: "/tasks-and-projects",
        link: t("See tasks and projects"),
      },
      {
        icon: "mail",
        name: t("Reads and answers your email"),
        line: t("With Gmail connected, it sums up your inbox, finds a thread and writes the reply. Sending waits for your yes once it has read an email."),
      },
      {
        icon: "globe",
        name: t("Looks things up"),
        line: t("It searches the web and reads the pages it finds, then answers in plain words."),
      },
      {
        icon: "clock",
        name: t("Runs routines"),
        line: t("Set one up in your own words, for example “every morning, triage my overdue tasks”, and it runs on its own."),
      },
      {
        icon: "phone",
        name: t("Calls and texts for you"),
        line: t("It can ring or text someone for you. On a call it says it is an AI assistant and whom it is calling for, and it signs every text."),
        href: "/contacts",
        link: t("See Contacts"),
      },
    ],
    after: [k.smallLink(t("See every feature"), "/features", { style: margin(16, 0, 0, 0) })],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. How you stay in charge: the switches, the gate, memory and the record.
const charge = (k: LifeKit) =>
  k.band({
    title: t(`You stay in charge. ${quiet("It shows its work.")}`),
    under: [
      { text: t("You decide what it may do on its own."), bold: true },
      { text: t(" And you can always see what it has done.") },
    ],
    facts: [
      {
        icon: "shieldCheck",
        name: t("Your switches"),
        line: t("Sending in your name, posting, spending and deleting without you are four switches, each off until you turn it on."),
      },
      {
        icon: "bell",
        name: t("It asks first"),
        line: t("When it works without you, or after reading an email or a web page, it asks before it sends, posts, spends or deletes."),
      },
      {
        icon: "book",
        name: t("Memory you can read"),
        line: t("See what it remembers, change or delete any of it, or turn its memory off."),
      },
      {
        icon: "eye",
        name: t("All on the Activity page"),
        line: t("What it did, what waits for your yes, what is scheduled, and its calls and messages."),
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Typing and talking, personas and the morning briefing.
const talk = (k: LifeKit) =>
  k.list({
    title: t(`Type or talk. ${quiet("Make it yours.")}`),
    under: [
      { text: t("The same assistant, whichever way you ask."), bold: true },
      { text: t(" It works in your browser and on your phone's home screen.") },
    ],
    items: [
      {
        icon: "messageCircle",
        name: t("Type or talk"),
        line: t("Write to it, or press Voice and talk. It can read its replies aloud, and where your browser allows, saying “Hey” and its name starts a conversation."),
      },
      {
        icon: "camera",
        name: t("Show it things"),
        line: t("Add a photo or a file, use the camera, or let it see your screen."),
      },
      {
        icon: "user",
        name: t("Make it yours"),
        line: t("It starts as Kaizena Agent. Choose another persona, or rename it and change its picture, voice and instructions, just for you."),
      },
      {
        icon: "sun",
        name: t("A briefing each morning"),
        line: t("It looks over your tasks, reminders and projects, takes care of the small things and sends you a short briefing. Anything bigger waits for your yes."),
        href: "/today",
        link: t("See Today"),
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. Questions.
const questions = (k: LifeKit) =>
  k.questions({
    items: [
      {
        q: t("Does it do things without asking?"),
        a: [
          { text: t("When you ask it yourself, it does what you asked and tells you."), bold: true },
          {
            text: t(
              " When it works without you, or after it has read an email or a web page, it asks before it sends, posts, spends or deletes. You decide in its settings what it may do on its own.",
            ),
          },
        ],
      },
      {
        q: t("Is the assistant in the Free plan?"),
        a: [
          { text: t("Yes."), bold: true },
          { text: t(" Typing, talking, its memory and the morning briefing are in every plan, Free included.") },
        ],
      },
      {
        q: t("Can I see what it remembers?"),
        a: [
          { text: t("Yes."), bold: true },
          { text: t(" Its memories are listed in its settings, where you can search, edit and delete them, or turn memory off altogether.") },
        ],
      },
      {
        q: t("Who does it call or text?"),
        a: [
          { text: t("Whoever you ask it to: a contact, or a number you give it."), bold: true },
          {
            text: t(
              " When it works without you, a call or a text waits for your yes unless you have let it send in your name. It always says it is an AI assistant, and whom it is calling for.",
            ),
          },
        ],
      },
      {
        q: t("Can I turn the morning briefing off?"),
        a: [
          { text: t("Yes."), bold: true },
          { text: t(" Turn it off on the Activity page, and on again whenever you like.") },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 7. The end: Start free, and the plans (the kit's default link).
const end = (k: LifeKit) =>
  k.end({
    title: t(`Ask it something. ${quiet("See what it takes off your hands.")}`),
    lead: [
      { text: t("Free, with no card."), bold: true },
      { text: t(" The assistant is in every plan.") },
    ],
  });

// The page's own CSS: the look (inkCss), then the card. Its edge in Saffron (it waits for a yes); its lines as the Activity page draws them:
// the section's name small and in capitals, the title, the reason in Mist, the kind in a Saffron chip, Dismiss quiet and Approve & run a
// button. The chat's messages come one by one and the card after them, only where the visitor's system allows motion.
const H = ".kl-held";
const P = `${H} .content-start>`;
const OWN = [
  `${H} .kz-app-preview{border-color:color-mix(in srgb,${SAFFRON} 55%,transparent)!important}`,
  `${P}:nth-child(1) [data-kz-text=title]{font-size:12px;font-weight:500;letter-spacing:.06em;text-transform:uppercase;color:${STONE}}`,
  `${P}:nth-child(2) [data-kz-text=title]{font-size:15px;font-weight:600;line-height:1.45}`,
  `${P}:nth-child(3) [data-kz-text=title]{font-size:13px;font-weight:400;color:${MIST};line-height:1.5}`,
  `${P}:nth-child(4)>div{justify-content:flex-start}${P}:nth-child(4) [data-kz-text=title]{font-size:12px;font-weight:500;color:${SAFFRON};background:color-mix(in srgb,${SAFFRON} 16%,transparent);border-radius:999px;padding:2px 10px}`,
  `${P}:nth-child(5)>div{justify-content:flex-end;gap:16px}${P}:nth-child(5) [data-kz-text=title]{font-size:13px;font-weight:500;color:${PAPER}}`,
  `${P}:nth-child(5) [data-kz-text=meta]{background:${PAPER}!important;color:${INK}!important;font-size:13px;font-weight:600;border-radius:8px;padding:6px 12px}`,
  `@keyframes kl-in{from{opacity:0;transform:translateY(8px)}}`,
  `@media (prefers-reduced-motion:no-preference){.kl-ask p.rounded-2xl,${H}{animation:kl-in .55s cubic-bezier(.2,.7,.2,1) both}` +
    [0.4, 1.4, 2.6, 3.2].map((d, i) => `.kl-ask p.rounded-2xl:nth-child(${i + 1}){animation-delay:${d}s}`).join("") +
    `${H}{animation-delay:4s}}`,
];

function build(k: LifeKit) {
  return inkPageDoc({
    title: t("The assistant"),
    slug: "assistant",
    seo: {
      title: t("The assistant: one helper across Kaizena Life"),
      description: t("Type or talk. It files tasks and reminders, answers email and briefs you each morning, and asks before it sends, posts, spends or deletes."),
    },
    rows: [hero(k), ask(k), does(k), charge(k), talk(k), questions(k), end(k)],
    css: inkCss(...OWN),
  });
}

export const assistantPage = () => lifePage("assistant", build);

lifeChecks("assistant", assistantPage);

it("draws the held reply in the app's words, links back up, and moves only where motion is allowed", () => {
  const page = JSON.stringify(assistantPage());
  expect(page).toContain("https://kaizenalife.com/sign-up");
  for (const href of ["/features", "/plans", "/today", "/tasks-and-projects", "/contacts"]) expect(page).toContain(`"href":"${href}"`);
  expect(page).not.toContain('"href":"#');
  // The gate's and the Activity page's own words.
  for (const words of [
    "Waiting for your approval",
    "Send in your name: Reply to an email thread",
    "Asked for after reading outside content (email read) in the same turn.",
    "Sends in your name",
    "Approve & run",
    "Dismiss",
    "you decide what it may do on its own",
  ])
    expect(page.toLowerCase()).toContain(words.toLowerCase());
  // The default persona is named once in the words (the window's chat is titled *Assistant*).
  expect(page.match(/Kaizena Agent/g)).toHaveLength(1);
  expect(page).not.toMatch(/approved numbers|allow-list|nothing happens without|avatar|iPhone|Android|App Store|offline|\bPro\b|premium|command center/i);
  const css = assistantPage().css;
  const motion = css.indexOf("@media (prefers-reduced-motion:no-preference){.kl-ask");
  expect(motion).toBeGreaterThan(-1);
  expect(css.indexOf("animation:kl-in")).toBeGreaterThan(motion);
});
