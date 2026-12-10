// Kaizena Life's support (`/support`, the store *Kaizena Life*), made in ink on 10 December 2026 from the site map (docs/life-pages/site-map.md,
// *The pages*: "Getting started, changing or cancelling a plan bought here, deleting your account, how to reach us and when we answer"; and
// "*Deleting your account* gets a way in, from the footer and Support").
//
// Every claim is read from the app (lifesaver-app) or the store (kaizen-store):
// - Reaching us: support@kaizenalife.com, "We aim to respond within two business days" (the live Support page, scratchpad html/support.txt).
// - Getting started: sign-up with email, Google or Kaizena Flow (`messages/en/auth.json` form.oauthAgreement); the onboarding on Today
//   (`messages/en/today.json` onboarding.*: "Welcome, {name}", "{done} of {total} done", *Complete your profile* "So reminders arrive on time
//   and the app speaks your language", *Choose your features* "Everything starts switched off", its groups, *Connect and get notified*,
//   "Nothing here is final", modulesChangeLater "Settings → Organizing → Modules & features"); the trial (onboarding.trialBody: everything
//   included, no card; 14 days, `profiles.trial_ends_at`) and its end (trial.ended: "the features from it are paused").
// - The plan: "Plans are sold in our store", "Buy with the email you sign in with here, and the plan unlocks in the app by itself", "This plan
//   was bought in our store. Change or cancel it there", *Manage in the store* (`messages/en/billing.json` store.*), in Settings → General,
//   *Subscription*, *Billing & plans* (`messages/en/settings.json` subscription.*, `components/settings/settings-tabs.tsx`); the button goes
//   through the store's hand-off, which takes a person with a running plan to its page (kaizen-store `src/app/s/[store]/[market]/(shop)/from-app/
//   route.ts`), as the order email's button does (`src/server/shopper-emails.ts`). That page: "You can cancel any time. The subscription lasts
//   until the end of the period you have paid for", and a change of plan "takes effect now" (kaizen-store `src/lib/messages/en.ts` cancelHelp,
//   changePlanHelp, D921). When it ends the app takes the plan's features away (`app/api/billing/kaizena-flow/webhook/route.ts`): Free again.
// - Deleting the account: Settings → General → *Privacy and data* (settings-tabs.tsx), *Delete account*, type DELETE, "{days} days to change
//   your mind — just sign back in to cancel. Spaces you share with others are kept and handed to another member" (settings.json
//   account.delete.*; 30 days, `server/services/account-deletion.ts` DELETION_GRACE_DAYS). Billing records are kept, as bookkeeping law asks
//   (account-deletion.ts), and nothing in the deletion cancels a plan in the store, so the page says to cancel it first. *Download your data*:
//   one JSON file, passwords, card numbers and connection tokens left out (settings.json account.export.*).
// - The rest: "Forgot password?" and the reset link (auth.json form.reset.*); the plan follows the account on every device (billing.json
//   native.followsAccount); the app's languages English, Norwegian Bokmål, Swedish, Spanish and German (`lib/i18n/locale-registry.ts`).
// Held back: the live page's app-store billing (iOS and Android: neither app is published), a reply time other than the live page's, prices.
import { expect, it } from "vitest";

import { inkCss, inkPageDoc, lifeChecks, lifePage, quiet, START_HREF, t, type Item, type LifeKit } from "./life";

const SUPPORT = "support@kaizenalife.com";
const MAIL = `mailto:${SUPPORT}`;

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero: where to start, and the email with when we answer.
const hero = (k: LifeKit) =>
  k.hero({
    title: t(`How can we help? ${quiet("Start here.")}`),
    lead: [
      { text: t("Getting started, your plan and your account, on one page."), bold: true },
      { text: t(" Can't find it? Write to {email}, and we aim to answer within two working days.", { email: SUPPORT }) },
    ],
    link: { text: t("Email support"), href: MAIL },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The first thing a new account sees: the welcome on Today (`today.json` onboarding.*), the profile half done, a few features on.
const stage = (k: LifeKit) =>
  k.stage(
    [
      k.win({
        bar: t("Today"),
        side: [t("Today"), t("Calendar"), t("Planning"), t("Life"), t("Health"), t("Settings")],
        parts: [
          { kind: "title", title: t("Welcome, Anna"), aside: t("{done} of {total} done", { done: "2", total: "3" }), asideTone: "accent", asidePill: true },
          {
            kind: "checklist",
            title: t("Complete your profile"),
            mark: "tick",
            half: true,
            boxed: true,
            items: [
              { text: t("Your name"), done: true },
              { text: t("Time zone and language"), done: true },
              { text: t("Profile photo"), done: false },
            ],
          },
          {
            kind: "rows",
            icon: "listChecks",
            title: t("Choose your features"),
            half: true,
            boxed: true,
            items: [
              { text: t("Get organized · 3 on"), tone: "accent" },
              { text: t("Home and life · 1 on"), tone: "accent" },
              { text: t("Health and training"), tone: "neutral" },
            ],
          },
          { kind: "briefing", icon: "bell", title: t("Connect and get notified"), lines: 2 },
          {
            kind: "rows",
            title: "",
            items: [{ text: t("Nothing here is final. You can change all of it later."), tone: "neutral" }],
          },
        ],
        alt: t(
          "The welcome on Today for a new account: the profile two thirds done, a few features switched on, and a card to connect a calendar and email; nothing here is final.",
        ),
        extra: { className: "kl-welcome", motion: { enter: { effect: "fade", trigger: "view", speed: "fast" }, scroll: { effect: "scale-down", intensity: "subtle" } } },
      }),
    ],
    { className: "kl-start" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. Getting started, a step a line.
const START = (): Item[] => [
  {
    icon: "user",
    name: t("Sign up"),
    line: t("Use your email, or continue with Google or Kaizena Flow. Every new account starts with 14 days of everything, and no card is needed."),
    href: START_HREF,
    link: t("Start free"),
  },
  {
    icon: "listChecks",
    name: t("Choose your features"),
    line: t("Everything starts switched off. Turn on what you will use, and change it later in Settings, under Organizing."),
  },
  {
    icon: "clock",
    name: t("Complete your profile"),
    line: t("Your name, time zone and language, so reminders arrive on time and the app speaks your language."),
  },
  {
    icon: "calendarDays",
    name: t("Connect your calendar and email"),
    line: t("Bring them in from the welcome on Today, and choose how you hear about reminders."),
    href: "/integrations",
    link: t("See what connects"),
  },
  {
    icon: "phone",
    name: t("On your phone too"),
    line: t("Kaizena Life works in your browser and on your phone's home screen. Your plan follows your account to every device."),
  },
];

const start = (k: LifeKit) =>
  k.list({
    title: t(`Getting started. ${quiet("One step at a time.")}`),
    under: [
      { text: t("The welcome on Today walks you through it."), bold: true },
      { text: t(" Nothing there is final: you can change all of it later.") },
    ],
    items: START(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. Your plan: bought in our store, changed or cancelled there, and what happens when it ends.
const PLAN = (): Item[] => [
  {
    icon: "creditCard",
    name: t("Buying a plan"),
    line: t("Plans are sold in our store. Buy with the email you sign in with, and the plan unlocks in the app by itself."),
    href: "/plans",
    link: t("See the plans"),
  },
  {
    icon: "rotateCcw",
    name: t("Changing or cancelling"),
    line: t("In the app, open Settings, then Billing & plans, and choose Manage in the store. Or use the button in your order email."),
  },
  {
    icon: "clock",
    name: t("When it ends"),
    line: t("You can cancel any time. The plan lasts until the end of the period you have paid for, and then you are on Free."),
  },
];

const plan = (k: LifeKit) =>
  k.band({
    title: t(`Your plan. ${quiet("Change it or cancel it.")}`),
    under: [
      { text: t("A plan bought here is changed and cancelled in our store."), bold: true },
      { text: t(" A change of plan takes effect at once.") },
    ],
    facts: PLAN(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Deleting your account: where, what to do first, and the days to change your mind.
const DELETE = (): Item[] => [
  {
    icon: "package",
    name: t("Download your data first"),
    line: t("One file with everything you have added, from lists and notes to contacts and conversations. Passwords, card numbers and connection tokens are left out."),
  },
  {
    icon: "creditCard",
    name: t("Cancel a plan first"),
    line: t("Deleting your account does not cancel a plan bought in our store. Cancel it there before you delete."),
  },
  {
    icon: "clock",
    name: t("30 days to change your mind"),
    line: t("Sign back in within 30 days and the deletion is cancelled. After that, your account and personal data are deleted for good."),
    href: "/account-deletion",
    link: t("Read about deleting your account"),
  },
  {
    icon: "shieldCheck",
    name: t("What we keep"),
    line: t("Spaces you share with others, handed to another member, and billing records, which bookkeeping law asks us to keep."),
  },
];

const remove = (k: LifeKit) =>
  k.list({
    title: t(`Deleting your account. ${quiet("Your choice, any time.")}`),
    under: [
      { text: t("In the app, open Settings, General, Privacy and data, and choose Delete account."), bold: true },
      { text: t(" Type DELETE to confirm.") },
    ],
    items: DELETE(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. Questions.
const questions = (k: LifeKit) =>
  k.questions({
    items: [
      {
        q: t("When will you answer?"),
        a: [
          { text: t("We aim to answer within two working days."), bold: true },
          { text: t(" Write to {email} from the email on your account, so we can find it.", { email: SUPPORT }) },
        ],
      },
      {
        q: t("I forgot my password."),
        a: [
          { text: t("Choose Forgot password? when you sign in."), bold: true },
          { text: t(" Enter your account email and we will send you a reset link. Check your spam folder too.") },
        ],
      },
      {
        q: t("What happens when my trial ends?"),
        a: [
          { text: t("The features from it pause."), bold: true },
          { text: t(" Choose a plan to get them back, or carry on with what Free includes.") },
        ],
      },
      {
        q: t("Which languages does the app speak?"),
        a: [
          { text: t("English, Norwegian, Swedish, German and Spanish."), bold: true },
          { text: t(" Choose yours in Settings, under Language.") },
        ],
      },
      {
        q: t("Where are the terms and the privacy policy?"),
        a: [
          { text: t("On pages of their own:"), bold: true },
          { text: t(" the ") },
          { text: t("terms"), href: "/terms" },
          { text: t(" and the ") },
          { text: t("privacy policy"), href: "/privacy" },
          { text: t(".") },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 7. The end: for someone not signed up yet, Start free, and the plans.
const end = (k: LifeKit) =>
  k.end({
    title: t(`Not signed up yet? ${quiet("Start with today.")}`),
    lead: [
      { text: t("Free, with no card."), bold: true },
      { text: t(" Every new account starts with 14 days of everything.") },
    ],
  });

// The page's own CSS: the welcome's last line quiet, in Stone, without a dot; with motion, once in view, the profile's ticks land one by one.
const C = ".kl-start .kz-app-preview";
const P = ".grid.min-w-0>div";
const OWN = [
  `${C} ${P}:nth-child(5) li{justify-content:flex-start}${C} ${P}:nth-child(5) li>span:last-child{display:none}${C} ${P}:nth-child(5) li>span:first-child{color:#8b8e9a}`,
  `@keyframes kl-tick{0%,50%{opacity:0;transform:scale(.6)}100%{opacity:1;transform:none}}`,
  `@media (prefers-reduced-motion:no-preference){.kl-start [data-fx-in] ${P}:nth-child(2) li svg{animation:kl-tick 1.4s ease both}`,
  `.kl-start [data-fx-in] ${P}:nth-child(2) li:nth-child(2) svg{animation-duration:1.9s}}`,
];

function build(k: LifeKit) {
  return inkPageDoc({
    title: t("Support"),
    slug: "support",
    seo: {
      title: t("Kaizena Life support: your account and your plan"),
      description: t(
        "Get started with Kaizena Life, change or cancel your plan, or delete your account. Email {email}; we aim to answer within two working days.",
        { email: SUPPORT },
      ),
    },
    rows: [hero(k), stage(k), start(k), plan(k), remove(k), questions(k), end(k)],
    css: inkCss(...OWN),
  });
}

export const supportPage = () => lifePage("support", build);

lifeChecks("support", supportPage);

it("links to deleting an account, the plans, the terms and the privacy policy, and sells no app-store plan", () => {
  const page = JSON.stringify(supportPage());
  for (const href of ["/account-deletion", "/plans", "/terms", "/privacy", "/integrations", MAIL, START_HREF]) expect(page).toContain(`"href":"${href}"`);
  const outside = [...page.matchAll(/"href":"(https?:[^"]+)"/g)].map((m) => m[1]);
  expect(new Set(outside)).toEqual(new Set([START_HREF]));
  expect(page).not.toContain('"href":"#');
  expect(page).not.toMatch(/iOS|Android|Apple ID|Google Play|App Store|iPhone|calm|premium/);
  expect(page).toContain("two working days");
});
