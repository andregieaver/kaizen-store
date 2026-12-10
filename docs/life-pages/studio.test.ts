// Kaizena Life's Podcast Studio page (`/studio`, the store *Kaizena Life*), made in ink on 10 December 2026 from the site map
// (docs/life-pages/site-map.md, *The pages*): from your notes, PDFs or a topic to an episode with an AI co-host, guests in a room, recorded and
// ready to download, in every plan.
//
// Every claim is read from the app (lifesaver-app): the Studio is in every plan (`addon.podcast_studio`, granted to every plan that had
// `page.studio`, `supabase/migrations/20270712090000_podcast_studio_addon.sql`, which every plan had, `20261206120000_page_studio_entitlement.sql`;
// Free in app-features.md section 4; the episode page checks it, `app/app/studio/[id]/page.tsx`); sources (`messages/en/studio.json`
// source.tab.*: a link, text, a file; source.fileHint: PDF, Word, text); the brief (`server/services/podcast-brief.ts`: a dossier of the key
// facts, angles, debates and open questions, and an outline of 5 to 9 talking points, from the sources or, with none, from the title and
// theme, brief.empty; brief.outlinePlaceholder *One talking point per line*); the co-host (host.hint: a persona from the assistant library,
// what is personalised on it applies; persona.*: its own name, voice, avatar and style for podcasts; live.hint: it knows the brief); guests
// (room.intro: a link each, no account; join.intro and join.consent: a name and consent to be recorded, the AI co-host's seat marked AI;
// cohost.invite); the tracks (recorder.status, takes.kind.*, takes.composite); recordings (recordings.download, recordings.transcript, an
// audio file each). Held back: publishing to YouTube and podcast apps (upsell.bullet.publish, not built), live web research while recording
// (podcast-brief.ts: a later phase), post-production and show notes (a separate worker, not checked here), prices.
//
// Its one signature touch: three sources becoming an outline, then a waveform. Once the window is in view (`data-fx-in`), the sources arrive
// one by one, the outline's talking points follow, and the recording's waveform draws from left to right. Never with reduced motion; without
// it the episode reads whole.
import { expect, it } from "vitest";

import { INDIGO } from "../site-pages/ink";
import { TURN_KEYS, inTurn, inView, menu, planLink } from "./batch-d";
import { inkCss, inkPageDoc, lifeChecks, lifePage, quiet, t, type Item, type LifeKit } from "./life";

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero, its text link to the assistant (the co-host is one of its personas).
const hero = (k: LifeKit) =>
  k.hero({
    title: t(`Make a podcast episode. ${quiet("With an AI co-host.")}`),
    lead: [
      { text: t("From your notes, a PDF or just a topic to a recorded episode."), bold: true },
      {
        text: t(" Studio writes the brief and the outline, your co-host talks it through with you, guests join by a link, and the recording is ready to download."),
      },
    ],
    link: { text: t("Meet the assistant behind your co-host"), href: "/assistant" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: an episode as the app draws it (`messages/en/studio.json`: source.heading *Sources*, source.tab.*, brief.outline
// *Outline*, recordings.heading *Recordings*, takes.take *Take {number}*, takes.kind.*, recordings.download *Download*, status.recorded
// *Recorded*). The episode, its sources and the waveform are an illustration (D916).
// A bar chart has at most 12 bars: the page's CSS centres them and draws each as thin lines, so twelve read as a waveform.
const WAVE = [30, 56, 42, 78, 60, 94, 70, 48, 84, 58, 38, 22];

const stage = (k: LifeKit) =>
  k.stage(
    [
      k.win({
        bar: t("Studio"),
        side: menu("Studio"),
        parts: [
          { kind: "title", title: t("Sleeping through the light nights"), aside: t("Recorded"), asideTone: "accent", asidePill: true },
          {
            kind: "rows",
            icon: "book",
            title: t("Sources"),
            half: true,
            items: [
              { text: t("Light and sleep · PDF"), tone: "neutral" },
              { text: t("My notes from the sleep clinic · Text"), tone: "neutral" },
              { text: t("The summer sleep gap · Link"), tone: "neutral" },
            ],
          },
          {
            kind: "rows",
            icon: "listChecks",
            title: t("Outline"),
            half: true,
            items: [
              { text: t("Why light keeps us awake"), tone: "accent" },
              { text: t("What the research says"), tone: "accent" },
              { text: t("Blackout blinds and other fixes"), tone: "accent" },
            ],
          },
          {
            kind: "bars",
            icon: "radio",
            title: t("Recordings"),
            aside: t("24:18"),
            values: WAVE,
            soft: 0,
            captionStart: t("Take 1 · Host and AI co-host"),
            captionEnd: t("Download"),
          },
        ],
        alt: t(
          "An episode in Kaizena Life's Podcast Studio: three sources, a PDF, notes and a link, become an outline of talking points, then the recording of the episode with the AI co-host, ready to download.",
        ),
        extra: inView,
      }),
    ],
    { className: "kl-studio" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. Preparing, with the plan under the headline (source.*, the brief's dossier and outline, brief.empty).
const PREP = (): Item[] => [
  {
    icon: "book",
    name: t("Your sources"),
    line: t("Paste your notes, add a link to an article, or upload a PDF, Word or text file."),
  },
  {
    icon: "sparkles",
    name: t("A brief, written for you"),
    line: t("Studio reads your sources and writes a dossier: the key facts, the angles worth a debate and the open questions."),
  },
  {
    icon: "listChecks",
    name: t("An outline to talk from"),
    line: t("Five to nine talking points, one a line, for you to change as you like."),
  },
  {
    icon: "clipboardList",
    name: t("Or just a topic"),
    line: t("No sources? Give the episode a title and an angle, and the brief is written from that."),
  },
];

const prep = (k: LifeKit) =>
  k.list({
    title: t(`Start from what you have. ${quiet("Or just a topic.")}`),
    under: [
      { text: t("Each episode has a page of its own."), bold: true },
      { text: t(" Prepare it, record it, and keep its recordings together.") },
    ],
    items: PREP(),
    after: [planLink(k, "free")],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. Recording (host.hint, persona.*, live.hint, room.intro, join.*, takes.*, recordings.*).
const RECORD = (): Item[] => [
  {
    icon: "radio",
    name: t("An AI co-host"),
    line: t("One of your assistant's personas, with its own name, voice and style for the show if you like. It has read the brief."),
  },
  {
    icon: "users",
    name: t("Guests by link"),
    line: t("Send each guest a link. They need no account: they give a name, agree to be recorded and join you."),
  },
  {
    icon: "headphones",
    name: t("Every voice kept"),
    line: t("Each voice is recorded on a track of its own, beside a recording of the whole room."),
  },
  {
    icon: "circleCheck",
    name: t("Ready to download"),
    line: t("Recordings stay with the episode, each with a transcript, ready to download."),
  },
];

const record = (k: LifeKit) =>
  k.band({
    title: t(`Record it your way. ${quiet("Then take it with you.")}`),
    under: [
      { text: t("Talk it through with your co-host, on your own or with guests."), bold: true },
      { text: t(" Seat the co-host at the table, and everyone hears it.") },
    ],
    facts: RECORD(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Works with: Tasks and projects (notes, written or recorded and written out, pasted in as a source) and Community (guests by link). The
// assistant: the co-host is one of its personas (host.hint).
const works = (k: LifeKit) =>
  k.worksWith({
    pairs: [
      {
        icon: "listChecks",
        name: t("Tasks and projects"),
        line: t("Write your notes there, or record them and have them written out, then paste them in as a source."),
        href: "/tasks-and-projects",
        link: t("See tasks and projects"),
      },
      {
        icon: "usersRound",
        name: t("Community"),
        line: t("Invite members of your group as guests. They join by a link, with no account needed."),
        href: "/community",
        link: t("See Community"),
      },
    ],
    assistant: t("Your co-host is one of the assistant's personas, so the name, voice and manner you gave it come along to the show."),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. Questions: the plan (every plan), guests (join.intro), what you get (recordings and takes), publishing (not built: download instead).
const questions = (k: LifeKit) =>
  k.questions({
    items: [
      {
        q: t("Is Podcast Studio really free?"),
        a: [
          { text: t("Yes."), bold: true },
          { text: t(" It is in every plan, Free included.") },
        ],
      },
      {
        q: t("Do my guests need Kaizena Life?"),
        a: [
          { text: t("No."), bold: true },
          { text: t(" They open your link, give a name and agree to be recorded. If your AI co-host is at the table, its seat is marked AI.") },
        ],
      },
      {
        q: t("What do I get at the end?"),
        a: [
          { text: t("A recording you can download."), bold: true },
          { text: t(" Each one comes with a transcript. With guests, each take keeps every voice's own track and the recording of the whole room.") },
        ],
      },
      {
        q: t("Can it publish my episode?"),
        a: [
          { text: t("Not by itself."), bold: true },
          { text: t(" Download the recording and upload it wherever you host your show.") },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 7. The end: Start free, and the plans (the kit's default link).
const end = (k: LifeKit) =>
  k.end({
    title: t(`Your first episode. ${quiet("From what you know.")}`),
    lead: [
      { text: t("Free, with no card."), bold: true },
      { text: t(" Podcast Studio is in every plan, and every new account starts with 14 days of everything.") },
    ],
  });

// The page's own CSS: the look (inkCss), the recording's bars drawn as a waveform (centred, each a run of thin lines), then the touch. With motion, once the window is in
// view (`[data-fx-in]`), the sources arrive one by one, then the outline's talking points, then the waveform draws from left to right.
const W = ".kl-studio .kz-app-preview .grid.min-w-0>div:nth-child(4) .items-end";
const OWN = [
  `${W}{gap:3px;align-items:center}${W}>span{border-radius:1px;background:repeating-linear-gradient(90deg,${INDIGO} 0 2px,transparent 2px 5px)!important}`,
  TURN_KEYS,
  `@keyframes kl-wave{0%,58%{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0)}}`,
  `@media (prefers-reduced-motion:no-preference){${inTurn(".kl-studio", { part: 2, lines: [1, 2, 3], from: 0.3, step: 0.45 })}`,
  `${inTurn(".kl-studio", { part: 3, lines: [1, 2, 3], from: 1.9, step: 0.45 })}`,
  `.kl-studio [data-fx-in] .grid.min-w-0>div:nth-child(4) .items-end{animation:kl-wave 5.4s linear both}}`,
];

function build(k: LifeKit) {
  return inkPageDoc({
    title: t("Podcast Studio"),
    slug: "studio",
    seo: {
      title: t("Podcast Studio: an episode with an AI co-host"),
      description: t(
        "Turn your notes, a PDF or a topic into a podcast episode: a brief and an outline, an AI co-host, guests by link, and a recording to download.",
      ),
    },
    rows: [hero(k), stage(k), prep(k), record(k), works(k), questions(k), end(k)],
    css: inkCss(...OWN),
  });
}

export const studioPage = () => lifePage("studio", build);

lifeChecks("studio", studioPage);

it("starts free, names its plan, links the assistant and plays only in view", () => {
  const page = JSON.stringify(studioPage());
  expect(page).toContain("https://kaizenalife.com/sign-up");
  for (const href of ["/assistant", "/tasks-and-projects", "/community", "/features", "/plans"]) expect(page).toContain(`"href":"${href}"`);
  expect(page).toContain('"text":"In every plan, Free included"');
  expect(page).not.toContain('"href":"#');
  expect(page).not.toMatch(/avatar|youtube|spotify|show notes|iPhone|Android|App Store|Most popular|\bPro\b/i);
  expect(page).toContain('"trigger":"view"');
  expect(studioPage().css).toContain("prefers-reduced-motion:no-preference");
});
