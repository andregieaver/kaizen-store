// Kaizena Life's Training page (`/training`, the store *Kaizena Life*), made in ink on 10 December 2026 from the site map
// (docs/life-pages/site-map.md, *The pages*): the plan builder, Strava's runs against the plan, race predictions, momentum and missed sessions
// skipped. The old use case *The Biohacker* and the Running Analyzer's page redirect here at Part 3.
//
// Every claim is read from the app (lifesaver-app): Training is a Plus part (`page.training`, `app/app/training/layout.tsx`
// `requireFeaturePage`; Plus in `plan_entitlements`, app-features.md section 4) behind the health consent (`HealthConsentGate`,
// `messages/en/settings.json` healthConsent.*); the plan (`messages/en/training.json` plan.*, block.form.*, runningTags.*: weeks and a start date,
// running, strength and rest blocks, copy a week, month and year, drag a block); Strava's runs (`lib/training/strava-plan-sync.ts`
// `applyStravaRunsToPlan`: a run on a planned day completes the first open running session that day and writes its real distance, time and
// pace; a race-tagged session marks the run a race finish), synced when Training opens (`components/training/strava-auto-sync.tsx`) and every
// 30 minutes (`sync-integrations`); missed sessions (`autoSkipPastSessions`, hourly `training-autoskip`: still open once the person's day has
// ended, marked skipped); race predictions (`lib/training/race-predictions.ts`: 5K, 10K, half, marathon from the last 30 days of Strava runs,
// predictions.disclaimer); momentum (`server/actions/momentum.ts` `getTrainingStreak`: rest days neither extend nor break it, a skipped session
// ends it); Today and the calendar (`app/app/today/page.tsx` the training block and today's session, `messages/en/calendar.json`
// layer.training); the assistant (`lib/agent/tool-domains.ts` training: get_training_plan, save_training_block, move_training_block,
// set_training_session, get_training_load). Held back: the Running Analyzer, Nutrition, Longevity and the video avatar (admin-only), any
// wearable but Strava (only Strava's runs reach the plan), prices.
//
// Its one signature touch: a plan week whose sessions tick as Strava's runs arrive. Once the window is in view (`data-fx-in`), Monday's run and
// then Wednesday's tick done, and each day's bar in *Running this week* rises as its run comes in; Tuesday's strength was ticked by hand. Never
// with reduced motion; without it the week reads whole.
import { expect, it } from "vitest";

import { PAPER } from "../site-pages/ink";
import { inView, menu, planLink } from "./batch-d";
import { inkCss, inkPageDoc, lifeChecks, lifePage, quiet, t, type Item, type LifeKit } from "./life";

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero, its text link to the integrations (Strava is how runs come in).
const hero = (k: LifeKit) =>
  k.hero({
    title: t(`Train to a plan. ${quiet("Your runs tick it off.")}`),
    lead: [
      { text: t("A training plan, week by week, with your Strava runs set against it."), bold: true },
      {
        text: t(
          " Each run fills in its session, race predictions follow your form, and a session you missed is marked skipped.",
        ),
      },
    ],
    link: { text: t("See Strava and the other integrations"), href: "/integrations" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: Training's General tab as the app draws it (`messages/en/training.json`: snapshot.title *This week's sessions*,
// adherence.title *Running this week* with *of {planned} km planned*, predictions.title, general.goalsNotes; `messages/en/today.json`
// momentum.label *{days}-day streak*, in the warning tint the app gives it). The week is an illustration (D916): 6.2 and 8.4 km done of 40
// planned; the bars are each day's km against the longest, the days still to come lighter.
const stage = (k: LifeKit) =>
  k.stage(
    [
      k.win({
        bar: t("Training"),
        side: menu("Health"),
        parts: [
          { kind: "title", title: t("Week 6 of 12"), aside: t("6-day streak"), asideTone: "warning", asidePill: true },
          {
            kind: "checklist",
            title: t("This week's sessions"),
            mark: "tick",
            divided: true,
            half: true,
            items: [
              { text: t("Mon · Easy run · 6.2 km"), done: true },
              { text: t("Tue · Strength · 5 exercises"), done: true },
              { text: t("Wed · Intervals · 8.4 km"), done: true },
              { text: t("Fri · Threshold · 10 km"), done: false },
              { text: t("Sun · Long run · 16 km"), done: false },
            ],
          },
          {
            kind: "bars",
            icon: "activity",
            title: t("Running this week"),
            aside: t("14.6 of 40 km planned"),
            asideTone: "accent",
            values: [39, 0, 53, 0, 62, 0, 100],
            soft: 3,
            tall: true,
            captionStart: t("Mon"),
            captionEnd: t("Sun"),
            half: true,
          },
          {
            kind: "rows",
            icon: "trophy",
            title: t("Race predictions"),
            half: true,
            items: [
              { text: t("5K · 24:40"), tone: "neutral" },
              { text: t("10K · 51:30"), tone: "neutral" },
              { text: t("Half · 1:55:10"), tone: "accent" },
            ],
          },
          {
            kind: "rows",
            icon: "clipboardList",
            title: t("Goals & notes"),
            half: true,
            items: [
              { text: t("Half marathon in May"), tone: "accent" },
              { text: t("Strength twice a week"), tone: "neutral" },
              { text: t("Left knee: keep the hills easy"), tone: "neutral" },
            ],
          },
        ],
        alt: t(
          "A training week in Kaizena Life: Monday's easy run and Wednesday's intervals tick done as the runs arrive from Strava, Tuesday's strength is done, the threshold run and the long run are still to come, beside the week's kilometres, race predictions and goals.",
        ),
        extra: inView,
      }),
    ],
    { className: "kl-train" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. The plan builder, with the plan it needs under its headline (`messages/en/training.json`: plan.weekCount, plan.startDate *Week 1 begins
// on this date.*, block.type.*, block.form.* distance, duration, target pace, sets, reps, weight, rest; runningTags.*; plan.calendar.copyWeek,
// view.month and view.year, the drag handles).
const BUILD = (): Item[] => [
  {
    icon: "calendarDays",
    name: t("Weeks, days and sessions"),
    line: t("Choose how many weeks and the day week 1 begins, then give each day a run, a strength session or rest."),
  },
  {
    icon: "footprints",
    name: t("Runs with a purpose"),
    line: t("Give a run its distance, time and target pace, and tag it Zone 2, interval, threshold, hill sprints or race."),
  },
  {
    icon: "dumbbell",
    name: t("Strength, exercise by exercise"),
    line: t("List the exercises with their sets, reps, weight and rest, in the order you do them."),
  },
  {
    icon: "rotateCcw",
    name: t("Copy a good week"),
    line: t("Copy one week onto another, drag a session to a new day, and see the plan by month or by year."),
  },
];

const build_ = (k: LifeKit) =>
  k.list({
    title: t(`Build your plan. ${quiet("Week by week.")}`),
    under: [
      { text: t("Your plan, made the way you train."), bold: true },
      { text: t(" Write down your goals and notes beside it: the race you are aiming for, an old injury, the kit you use.") },
    ],
    items: BUILD(),
    after: [planLink(k, "plus")],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. What happens on its own (`applyStravaRunsToPlan`, `getRacePredictions`, `getTrainingStreak`, `autoSkipPastSessions`).
const ITSELF = (): Item[] => [
  {
    icon: "activity",
    name: t("Runs fill in their sessions"),
    line: t("A Strava run on a planned day marks that session done, with its real distance, time and pace."),
  },
  {
    icon: "trophy",
    name: t("Race predictions"),
    line: t("Your likely 5K, 10K, half marathon and marathon times, worked out from your runs of the last 30 days."),
  },
  {
    icon: "flame",
    name: t("Momentum"),
    line: t("A streak of days you trained. Rest days keep it going; a skipped session starts it again."),
  },
  {
    icon: "clock",
    name: t("Missed means skipped"),
    line: t("A session not done by the end of its day is marked skipped. Mark one done yourself, with a note on how it went."),
  },
];

const itself = (k: LifeKit) =>
  k.band({
    title: t(`Strava does the ticking. ${quiet("You do the running.")}`),
    under: [
      { text: t("Connect Strava once."), bold: true },
      { text: t(" Your runs come in when you open Training and through the day, and the plan keeps up with them.") },
    ],
    facts: ITSELF(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Works with: Today (today's session, the week's kilometres and run streak on the board; the calendar's Training layer) and Tasks and
// projects (checklists that repeat, for a routine beside the plan). The assistant reads and edits the plan (the training tools above).
const works = (k: LifeKit) =>
  k.worksWith({
    pairs: [
      {
        icon: "calendarDays",
        name: t("Today and calendar"),
        line: t("Today's session and the week's kilometres wait on your Today board, and the plan is a layer on your calendar."),
        href: "/today",
        link: t("See Today and the calendar"),
      },
      {
        icon: "listChecks",
        name: t("Tasks and projects"),
        line: t("Keep a stretching routine or a race-day packing list as a checklist that resets when you need it again."),
        href: "/tasks-and-projects",
        link: t("See tasks and projects"),
      },
    ],
    assistant: t("Ask it to move Friday's run, add a strength session or tell you how the week is going, and it changes the plan for you."),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. Questions: Strava (the only source the plan reads; sessions marked by hand without it), strength (marked by hand or by the assistant),
// the plan (Plus; the trial: `profiles.trial_ends_at`, 14 days of every base plan, no card), the predictions (predictions.disclaimer; a
// race-tagged session's run counts as a race, `race_override`), health data (healthConsent.*).
const questions = (k: LifeKit) =>
  k.questions({
    items: [
      {
        q: t("Do I need Strava?"),
        a: [
          { text: t("No, but it does the ticking for you."), bold: true },
          {
            text: t(
              " With Strava connected, your runs fill in their sessions on their own. Without it, mark each session done or skipped yourself.",
            ),
          },
        ],
      },
      {
        q: t("Is it only for runners?"),
        a: [
          { text: t("No."), bold: true },
          {
            text: t(
              " A strength session lists its exercises, sets, reps and weight, and you tick it done yourself or ask the assistant to. Runs are the part Strava fills in.",
            ),
          },
        ],
      },
      {
        q: t("How are the race predictions made?"),
        a: [
          { text: t("From your own runs."), bold: true },
          {
            text: t(
              " They are estimated from your runs, best efforts and races of the last 30 days, not Strava's official prediction. A run on a session tagged race counts as a race finish.",
            ),
          },
        ],
      },
      {
        q: t("Which plan is Training in?"),
        a: [
          { text: t("Plus."), bold: true },
          {
            text: t(" Every new account starts with 14 days of everything, Training included, and no card is needed. After that, Training needs Plus."),
          },
        ],
      },
      {
        q: t("What happens to my health data?"),
        a: [
          { text: t("Nothing until you say yes."), bold: true },
          {
            text: t(
              " Training opens once you agree to how your health data is used: only to run these parts for you, never sold or used for advertising. You can withdraw your consent in Settings.",
            ),
          },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 7. The end: Start free, and the plans (the kit's default link).
const end = (k: LifeKit) =>
  k.end({
    title: t(`Plan the week. ${quiet("Then run it.")}`),
    lead: [
      { text: t("Free, with no card."), bold: true },
      { text: t(" Training is in Plus, and every new account starts with 14 days of everything.") },
    ],
  });

// The page's own CSS: the look (inkCss), then the touch. With motion, once the window is in view (`[data-fx-in]`), Monday's run ticks done and
// its bar rises, then Wednesday's; each line starts open (its tick grey, its words in Paper, not struck through) and ends as the app draws a
// done session.
const C = ".kl-train [data-fx-in] .grid.min-w-0";
const run = (line: number, seconds: number) =>
  `${C}>div:nth-child(2) li:nth-child(${line}) svg{animation:kl-tick ${seconds}s ease both}${C}>div:nth-child(2) li:nth-child(${line}) span{animation:kl-struck ${seconds}s ease both}` +
  `${C}>div:nth-child(3) .items-end>span:nth-child(${line}){transform-origin:bottom;animation:kl-rise ${seconds}s ease both}`;
const OWN = [
  `@keyframes kl-tick{0%,62%{color:#3a3c47}}@keyframes kl-struck{0%,62%{color:${PAPER};text-decoration-color:transparent}}@keyframes kl-rise{0%,55%{transform:scaleY(0)}}`,
  `@media (prefers-reduced-motion:no-preference){${run(1, 1.8)}${run(3, 3.6)}}`,
];

function build(k: LifeKit) {
  return inkPageDoc({
    title: t("Training"),
    slug: "training",
    seo: {
      title: t("Training: a plan your Strava runs tick off"),
      description: t(
        "Build a training plan week by week. Your Strava runs fill in their sessions, race predictions follow your form, and missed sessions are marked skipped.",
      ),
    },
    rows: [hero(k), stage(k), build_(k), itself(k), works(k), questions(k), end(k)],
    css: inkCss(...OWN),
  });
}

export const trainingPage = () => lifePage("training", build);

lifeChecks("training", trainingPage);

it("starts free, names its plan, links Today and plays only in view", () => {
  const page = JSON.stringify(trainingPage());
  expect(page).toContain("https://kaizenalife.com/sign-up");
  for (const href of ["/integrations", "/today", "/tasks-and-projects", "/assistant", "/features", "/plans"]) expect(page).toContain(`"href":"${href}"`);
  expect(page).toContain('"text":"In Plus"');
  expect(page).not.toContain('"href":"#');
  expect(page).not.toMatch(/analy[sz]er|avatar|nutrition|longevity|garmin|oura|polar|fitbit|apple health|iPhone|Android|App Store|Most popular|\bPro\b/i);
  expect(page).toContain('"trigger":"view"');
  expect(trainingPage().css).toContain("prefers-reduced-motion:no-preference");
});
