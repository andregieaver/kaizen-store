// Kaizena Life's Integrations (`/integrations`, the store *Kaizena Life*), made in ink on 10 December 2026 from the site map
// (docs/life-pages/site-map.md, *The pages*): a rewrite of the old page as a directory, grouped, of what brings data into the app today,
// each by its name and with the plan it needs. The old page listed eight wearables as coloured letters; six of them bring nothing.
//
// Every entry is read from the app (lifesaver-app), its source beside it below. What connects is `lib/integrations/registry.ts` (with
// `messages/en/settings.json` `integrations.providers.*`); connecting asks for no plan (`app/api/integrations/[provider]/authorize/route.ts`,
// the Settings tab `components/settings/settings-tabs.tsx`, Work's `app/app/work/layout.tsx`: "Not behind a plan"). The catalogue lists an
// `api.integrations` key under Plus, which no server code checks; the page follows the code, and says so in its report.
//
// - Google Calendar: chosen calendars synced every half hour into the app (`lib/integrations/google/calendar-sync.ts`, cron
//   `sync-integrations` every 30 minutes in `vercel.json`); "Which show on your calendar, and which your family sees as busy" (`calendar.json`
//   `google.description`, `google.busyFor`, `google.busyHint`, `sheet.busy`); events the assistant or the Life page add go to Google
//   (`cacheCreatedEvent`); a Google event is in Today's plan (`lib/calendar/today-split.ts`) with a leave-by time when it has an address
//   (`family.json` `commute.synced*`, `calendar.json` `travel.leaveBy`).
// - Gmail: read live on Today's flagged emails and Life's Email tab; the assistant's `gmail_*` tools (app-features.md, *The assistant*).
// - Google Drive: files added to tasks and checklists (`media.json` `driveAttached`), attachments kept in Drive (`attachmentStorage.*`), the
//   assistant's `drive_search` and `drive_read` (`lib/agent/mcp-tools.ts`). Google Photos: the wall album (`family.json` `album.google*`).
// - Strava: runs into the training plan (`lib/training/strava-plan-sync.ts`), Training in Plus (`page.training`).
// - COROS: VO2 max (`lib/integrations/sync/coros-sync.ts`); WHOOP: recovery, resting heart rate, heart rate variability and sleep
//   (`lib/integrations/sync/whoop-sync.ts`); both as readings the Health Score on Today is worked out from (`server/queries/health-score-data.ts`,
//   `app/app/today/page.tsx` `today.health`). WHOOP is not in the site map's list but brings data (app-features.md, *Integrations*).
// - Spotify: `spotify_*` tools, playing needs Spotify Premium (`spotify_play`). YouTube: `youtube_search`, `youtube_update_video` ("Publish or
//   edit one of the user's own YouTube videos", confirmed first). X and LinkedIn: `social_post` ("confirm the exact wording with the user"),
//   LinkedIn once posting is switched on (`integrations.enablePosting`, `w_member_social`).
// - Kaizena Flow: one sign-in both ways, the store's Work on Today when linked (`app/app/today/page.tsx` `work`), the two assistants handing
//   each other tasks (`INTEGRATIONS.md`).
// - Calendar feeds: outside calendars by address, refreshed every half hour (`family.json` `outside.*`), and the family's calendar in Apple
//   Calendar, Google Calendar or Outlook (`feeds.*`).
//
// Left off: Meta (it needs Meta's review before anyone can post, and nobody has connected it), the wearables that connect without bringing
// data (named nowhere here), Health Connect (in the Android app, which is not published), X's auto-reply (Lisa's setting, in the app).
//
// Its one signature touch: one dinner travelling. It is put in Google Calendar, shows on Today's plan with a time to leave, and on the
// family's calendar as busy, nothing more. The three windows come into view one after another, and the dinner lights in each as it arrives.
// (The site map says *to the family wall*; the wall shows the family's own calendar and holidays only, never a Google event or a busy time,
// `server/services/wall.ts`, so the family's calendar takes its place.)
import { expect, it } from "vitest";

import { INDIGO } from "../site-pages/ink";
import { CARDS_CSS, directory, trio } from "./batch-b";
import { inkCss, inkPageDoc, lifeChecks, lifePage, quiet, t, type LifeKit } from "./life";

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero: under Start free, the closest page is Today and calendar, where most of what comes in shows up.
const hero = (k: LifeKit) =>
  k.hero({
    title: t(`Your calendars, mail and runs. ${quiet("In one place.")}`),
    lead: [
      { text: t("Connect Google, Strava, Spotify and the rest, and what they hold shows up where you need it."), bold: true },
      { text: t(" Your dinner on Today, your runs on your training plan, your mail beside your day.") },
    ],
    link: { text: t("See Today and the calendar"), href: "/today" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: the dinner in three windows of the app, each with a caption under it.
const caption = (k: LifeKit, bold: string, rest: string) => k.words([{ text: bold, bold: true }, { text: rest }], { size: 15 });

const googleWin = (k: LifeKit) =>
  k.win({
    bar: t("Calendar"),
    parts: [
      { kind: "title", title: t("Your Google calendars"), aside: "" },
      { kind: "checklist", title: t("On my calendar"), mark: "box", items: [{ text: t("Main"), done: true }, { text: t("Book club"), done: true }] },
      { kind: "checklist", title: t("Busy for The Hansens"), mark: "box", items: [{ text: t("Main"), done: true }] },
      { kind: "rows", icon: "calendar", title: t("Friday 11 December"), items: [{ text: t("19:00 Dinner with Sam"), tone: "accent" }] },
    ],
    alt: t("Kaizena Life's Google calendars: the main calendar and the book club are on your calendar, the main one is shared with the family as busy, and Friday's dinner with Sam has come in from it."),
    settle: false,
  });

const todayWin = (k: LifeKit) =>
  k.win({
    bar: t("Today"),
    parts: [
      { kind: "title", title: t("Today's plan"), aside: t("Fri 11 Dec") },
      {
        kind: "rows",
        title: "",
        items: [
          { text: t("08:15 School run"), tone: "neutral" },
          { text: t("12:00 Lunch with Kim · Google"), tone: "neutral" },
          { text: t("19:00 Dinner with Sam · Google"), tone: "accent" },
        ],
      },
      { kind: "rows", icon: "car", title: t("Leave by 18:35"), items: [{ text: t("Dinner with Sam · 25 min by car"), tone: "accent" }] },
    ],
    alt: t("Today in Kaizena Life: the school run, lunch with Kim and the dinner with Sam from Google Calendar, with a time to leave for the dinner."),
    settle: false,
  });

const familyWin = (k: LifeKit) =>
  k.win({
    bar: t("Calendar"),
    parts: [
      { kind: "title", title: t("The Hansens"), aside: t("Fri 11 Dec") },
      {
        kind: "rows",
        title: "",
        items: [
          { text: t("15:30 Football · Emma"), tone: "neutral" },
          { text: t("17:00 Swimming · Leo"), tone: "neutral" },
          { text: t("19:00 Busy · Anna"), tone: "accent" },
        ],
      },
      { kind: "rows", icon: "lock", title: t("Busy"), items: [{ text: t("What it is stays private to Anna"), tone: "neutral" }] },
    ],
    alt: t("The Hansens' calendar in Kaizena Life: football, swimming, and Anna busy at seven, with what it is kept private to her."),
    settle: false,
  });

const dinner = (k: LifeKit) =>
  trio(
    k,
    [
      [googleWin(k), caption(k, t("In Google Calendar."), t(" Anna puts the dinner where she always does."))],
      [todayWin(k), caption(k, t("On her Today."), t(" With the time to leave, worked out by Google Maps."))],
      [familyWin(k), caption(k, t("On the family's calendar."), t(" As busy, and nothing more."))],
    ],
    { className: "kl-dinner", step: 900 },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. The directory: what connects, grouped, each with what it brings and the plan it needs.
type Entry = { icon: string; title: string; group: string; text: string; badge: string; href?: string; link?: string };

const ENTRIES = (): Entry[] => {
  const every = t("Every plan");
  const plus = t("In Plus");
  const cal = t("Calendar and email");
  const files = t("Files and photos");
  const health = t("Training and health");
  const media = t("Music and video");
  const social = t("Posting");
  const work = t("Your business");
  return [
    {
      icon: "calendar",
      title: t("Google Calendar"),
      group: cal,
      badge: every,
      text: t("Choose which of your Google calendars show on yours, and which the family sees only as busy. Kept in step every half hour; what the assistant adds goes into Google too."),
      href: "/today",
      link: t("See the calendar"),
    },
    {
      icon: "mail",
      title: t("Gmail"),
      group: cal,
      badge: every,
      text: t("Mail from the senders you watch on Today, and your important and flagged mail in one place. The assistant reads, sorts and answers it when you ask."),
    },
    {
      icon: "globe",
      title: t("Calendar feeds"),
      group: cal,
      badge: every,
      text: t("Add the school's or the club's calendar by its address. And see the family's calendar in Apple Calendar, Google Calendar or Outlook."),
    },
    {
      icon: "book",
      title: t("Google Drive"),
      group: files,
      badge: every,
      text: t("Add files from Drive to your tasks and lists, keep attachments in your own Drive, and let the assistant find and read your documents."),
    },
    {
      icon: "camera",
      title: t("Google Photos"),
      group: files,
      badge: every,
      text: t("Choose photos from Google Photos to show on the family's hallway screen."),
      href: "/families",
      link: t("See the hallway screen"),
    },
    {
      icon: "footprints",
      title: t("Strava"),
      group: health,
      badge: plus,
      text: t("Your runs fill in the sessions of your training plan, with their real distance, time and pace."),
      href: "/training",
      link: t("See Training"),
    },
    {
      icon: "activity",
      title: t("COROS"),
      group: health,
      badge: every,
      text: t("Your VO2 max comes in, and counts towards the Health Score on Today."),
    },
    {
      icon: "heart",
      title: t("WHOOP"),
      group: health,
      badge: every,
      text: t("Recovery, resting heart rate, heart rate variability and sleep come in, and count towards the Health Score on Today."),
    },
    {
      icon: "music",
      title: t("Spotify"),
      group: media,
      badge: every,
      text: t("Ask the assistant to play a song, an album or a playlist, queue the next one, or move it to your speaker. Playing needs a paid Spotify subscription."),
    },
    {
      icon: "video",
      title: t("YouTube"),
      group: media,
      badge: every,
      text: t("The assistant searches YouTube for you, and edits or publishes your own videos once you have checked the words."),
    },
    {
      icon: "messageCircle",
      title: t("X"),
      group: social,
      badge: every,
      text: t("The assistant writes a post or a thread and puts it on X when you have checked it."),
    },
    {
      icon: "briefcase",
      title: t("LinkedIn"),
      group: social,
      badge: every,
      text: t("Switch on posting, and the assistant shares a post on LinkedIn when you have checked it."),
    },
    {
      icon: "store",
      title: t("Kaizena Flow"),
      group: work,
      badge: every,
      text: t("One sign-in for both, your store's work on Today, and the two assistants handing each other tasks."),
      href: "/use-cases/the-entrepreneur",
      link: t("See it for founders"),
    },
  ];
};

const connects = (k: LifeKit) =>
  directory(k, {
    htmlId: "directory",
    head: [
      k.headline(t(`Everything that connects. ${quiet("And what it brings.")}`)),
      k.under([
        { text: t("Connect each one in Settings, under Integrations."), bold: true },
        { text: t(" Each says the plan it needs, and you can disconnect it there at any time.") },
      ]),
    ],
    blocks: [
      {
        id: k.id(),
        type: "cards",
        marker: "icon",
        columns: 3,
        look: "boxed",
        filters: true,
        allLabel: t("All"),
        items: ENTRIES().map((e) => ({
          id: k.id(),
          icon: e.icon,
          eyebrow: "",
          title: e.title,
          text: e.text,
          points: [],
          badge: e.badge,
          badgeTone: "neutral",
          group: e.group,
          linkLabel: e.link ?? "",
          href: e.href ?? "",
        })),
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. Works with: Today and calendar (Google's events, Gmail's flagged mail and the family's busy times) and Training (Strava's runs).
const works = (k: LifeKit) =>
  k.worksWith({
    pairs: [
      {
        icon: "calendarDays",
        name: t("Today and calendar"),
        line: t("Your Google events, the mail you watch and the family's busy times, on the same board as everything else."),
        href: "/today",
        link: t("See Today and the calendar"),
      },
      {
        icon: "dumbbell",
        name: t("Training"),
        line: t("Strava's runs tick off the sessions of your plan, so you only do the running."),
        href: "/training",
        link: t("See Training"),
      },
    ],
    assistant: t("It reads and answers your mail, adds events to your Google Calendar and plays your music, when you ask."),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Questions.
const questions = (k: LifeKit) =>
  k.questions({
    items: [
      {
        q: t("Which plan do I need?"),
        a: [
          { text: t("Every plan connects them, Free included."), bold: true },
          { text: t(" Strava's runs fill in Training, which comes with Plus.") },
        ],
      },
      {
        q: t("Can my family see my Google Calendar?"),
        a: [
          { text: t("Only as busy, and only the calendars you choose."), bold: true },
          { text: t(" They see when you are busy, never what it is, where or with whom.") },
        ],
      },
      {
        q: t("Will the assistant post or send without me?"),
        a: [
          { text: t("You decide what it may do on its own."), bold: true },
          { text: t(" When it works without you, or after reading an email or a web page, it asks before it sends, posts, spends or deletes.") },
        ],
      },
      {
        q: t("What about other watches and rings?"),
        a: [
          { text: t("Strava, COROS and WHOOP bring their data in today."), bold: true },
          { text: t(" This page names only what brings something in, and grows as more does.") },
        ],
      },
      {
        q: t("How do I disconnect?"),
        a: [
          { text: t("In Settings, under Integrations."), bold: true },
          { text: t(" Google, YouTube and Strava are also told to withdraw the access at their end.") },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. The end: Start free, and the plan it needs.
const end = (k: LifeKit) =>
  k.end({
    title: t(`Connect your calendar first. ${quiet("The rest can follow.")}`),
    lead: [
      { text: t("Free, with no card."), bold: true },
      { text: t(" Every new account starts with 14 days of everything.") },
    ],
    link: k.plan("free"),
  });

// The page's own CSS: the look (inkCss) and the cards on ink, then the touch. The calendars chosen are switched on, not done: their names
// stay whole, and a ticked box is green to its edge. The dinner's rows are in the assistant's Indigo; with motion, each lights once its
// window has come into view (`[data-fx-in]` on its column), one after another.
const D = ".kl-dinner";
const TICK = "#22a04b";
const LIT = "rgba(166,174,255,.12)";
const ROW = `.kz-app-preview li:has(>span[style*="--accent"])`;
const OWN = [
  ...CARDS_CSS,
  `${D} .kz-app-preview li span.line-through{text-decoration:none;color:var(--foreground)}`,
  `${D} .kz-app-preview li>span.size-4[style*="${TICK}"]{outline:1px solid ${TICK};outline-offset:-1px}`,
  `${D} ${ROW}>span:first-child{color:${INDIGO}}`,
  `${D} ${ROW}{background:${LIT};border-radius:6px;padding-inline:6px;margin-inline:-6px}`,
  // Side by side, the three windows are one height, so their captions line up.
  `@media (min-width:1024px){${D} .kz-app-preview{min-height:340px}}`,
  `@media (prefers-reduced-motion:no-preference){@keyframes kl-arrive{from{background:transparent}to{background:${LIT}}}`,
  `${D} [data-fx-in] ${ROW}{animation:kl-arrive .6s ease .5s both}}`,
];

function build(k: LifeKit) {
  return inkPageDoc({
    title: t("Integrations"),
    slug: "integrations",
    seo: {
      title: t("Integrations: Kaizena Life"),
      description: t("Connect Google Calendar, Gmail, Drive and Photos, Strava, COROS, WHOOP, Spotify, YouTube, X, LinkedIn and Kaizena Flow to Kaizena Life."),
    },
    rows: [hero(k), dinner(k), connects(k), works(k), questions(k), end(k)],
    css: inkCss(...OWN),
  });
}

export const integrationsPage = () => lifePage("integrations", build);

lifeChecks("integrations", integrationsPage);

it("names only what brings data, each with its plan, and plays only in view", () => {
  const page = JSON.stringify(integrationsPage());
  expect(page).toContain("https://kaizenalife.com/sign-up");
  for (const href of ["/today", "/training", "/families", "/assistant", "/features", "/plans"]) expect(page).toContain(`"href":"${href}"`);
  expect(page).not.toContain('"href":"#');
  expect(page).not.toMatch(/\bMeta\b|Facebook|Instagram|Oura|Garmin|Polar|Fitbit|Apple Health|Samsung|Health Connect|iPhone|Android|App Store|offline|\bPro\b|Most popular/);
  expect(page).toContain('"trigger":"view"');
  expect(integrationsPage().css).toContain("prefers-reduced-motion:no-preference");
  // Every card says the plan it needs, and only Strava (whose runs land in Training) needs Plus.
  const entries = ENTRIES();
  expect(entries.every((e) => e.badge === "Every plan" || e.badge === "In Plus")).toBe(true);
  expect(entries.filter((e) => e.badge === "In Plus").map((e) => e.title)).toEqual(["Strava"]);
});
