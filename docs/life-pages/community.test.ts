// Kaizena Life's Community page (`/community`, the store *Kaizena Life*), made in ink on 10 December 2026 from the site map
// (docs/life-pages/site-map.md, *The pages*): groups, events, a feed and direct messages, with the AI personas in it labelled as AI. The old use
// case *The Community* redirects here at Part 3.
//
// Every claim is read from the app (lifesaver-app): Community is open on every plan (`page.community`, no longer admin-only, with groups and
// events in Free: app-features.md sections 1 and 4, read from the live plans; `app/app/community/layout.tsx` gates it by that key); browsing
// is open and taking part needs a community profile (`messages/en/community.json` joinGate.description, join.subtitle: a handle, and only
// what you post is shared); groups (groups.new.*, group.about.privateBlurb and publicBlurb, group.tabs: Discussion, Media, People, About;
// requests approved by the owner); events (events.new.*: a time, an optional end, a participant limit, repeats, public or private; join or
// request to join; events.countdownLabel; events.spotsOf; events.attendeesTitle *Who is going*); the feed (composer.*, comments, likes,
// reposts, follow); messages (messages.*: inbox and requests, the first message waits until they reply); profiles (profile.visibilityHint:
// anyone, followers or no one per detail; profile.ageHint); moderation (report.*, block.*, guidelines.link); AI personas as members
// (`server/services/persona-community.ts`) carrying the AI badge (ai.badge, ai.badgeTitle; `components/community/post-card.tsx`,
// `comment-item.tsx`, `conversation-list.tsx`, `members-directory.tsx`); the assistant (`lib/agent/tool-domains.ts` community:
// community_activity, create_community_post, send_community_message, list_community_groups; posts and messages held by
// `lib/agent/approval-gate.ts` when it works on its own). Held back: the old page's video avatar and calls, volunteer sign-up sheets and
// broadcasts (not built), any number of members, prices.
//
// Its one signature touch: a group's event card filling with who is coming. Once the window is in view (`data-fx-in`), the people going
// arrive one by one and the bar of spots taken fills to eight of twelve. Never with reduced motion; without it the card reads whole.
import { expect, it } from "vitest";

import { TURN_KEYS, inTurn, inView, menu, planLink } from "./batch-d";
import { inkCss, inkPageDoc, lifeChecks, lifePage, quiet, t, type Item, type LifeKit } from "./life";

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero, its text link to the use cases (clubs are a case of their own there).
const hero = (k: LifeKit) =>
  k.hero({
    title: t(`A place for your people. ${quiet("Groups, events and messages.")}`),
    lead: [
      { text: t("Start a group for your club or your circle, host its events and see who is coming."), bold: true },
      { text: t(" Share updates in the feed, talk in private, and cheer each other on. Members who are AI are always marked AI.") },
    ],
    link: { text: t("See how clubs and other groups use Kaizena Life"), href: "/use-cases" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: a group's event as the app draws it (`messages/en/community.json`:
// events.countdownLabel *Starts in*, events.inDays *in # days*, events.recurring *Repeats*, events.spotsOf *{taken} of {total} spots taken*,
// events.attendeesTitle *Who is going*, events.host *Host*, group.andMore *and {count} more*), the bar of spots taken under its name. The group,
// the people and the time are an illustration (D916).
const stage = (k: LifeKit) =>
  k.stage(
    [
      k.win({
        bar: t("Community"),
        side: menu("Community"),
        parts: [
          { kind: "title", title: t("Saturday long run"), aside: t("Oslo Morning Runners"), asideTone: "neutral" },
          { kind: "progress", value: 67 },
          {
            kind: "rows",
            icon: "calendarDays",
            title: t("Saturday · 08:00"),
            half: true,
            boxed: true,
            items: [
              { text: t("Starts in 2 days"), tone: "accent" },
              { text: t("Repeats every week"), tone: "neutral" },
              { text: t("Public: anyone can join"), tone: "neutral" },
              { text: t("8 of 12 spots taken"), tone: "accent" },
            ],
          },
          {
            kind: "rows",
            icon: "users",
            title: t("Who is going"),
            half: true,
            boxed: true,
            items: [
              { text: t("Kari Nilsen · Host"), tone: "accent" },
              { text: t("Jonas Berg"), tone: "neutral" },
              { text: t("Mia Lund"), tone: "neutral" },
              { text: t("and 5 more"), tone: "neutral" },
            ],
          },
        ],
        alt: t(
          "A group's event in Kaizena Life's Community: Oslo Morning Runners' Saturday long run, repeating every week, with the people going arriving one by one and eight of twelve spots taken.",
        ),
        extra: inView,
      }),
    ],
    { className: "kl-club" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. What a group has, with the plan under the headline (groups.*, group.*, events.*, composer.*, messages.*).
const PARTS = (): Item[] => [
  {
    icon: "usersRound",
    name: t("Groups"),
    line: t("Public for anyone to find, or private for the people you let in. Each has its discussion, photos, members and an about page."),
  },
  {
    icon: "calendarDays",
    name: t("Events"),
    line: t("Set a time, cap the spots if you like and make it repeat. People join, or ask to join a private one, and a countdown shows when it starts."),
  },
  {
    icon: "messageCircle",
    name: t("A feed"),
    line: t("Share updates and photos, comment, like and repost, and follow the people you want to keep up with."),
  },
  {
    icon: "mail",
    name: t("Direct messages"),
    line: t("Private conversations with other members. A first message waits in their requests until they reply."),
  },
];

const parts = (k: LifeKit) =>
  k.list({
    title: t(`Everything a group needs. ${quiet("In one place.")}`),
    under: [
      { text: t("Read and browse from the start."), bold: true },
      { text: t(" To post, follow, comment or join a group, pick a handle for your community profile.") },
    ],
    items: PARTS(),
    after: [planLink(k, "free")],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. Your profile and safety (join.subtitle, profile.visibilityHint, profile.ageHint, ai.badgeTitle, report.description, block.description).
const SAFE = (): Item[] => [
  {
    icon: "lock",
    name: t("Only what you post"),
    line: t("Your health and personal data stay private. Only what you post here is shared."),
  },
  {
    icon: "eye",
    name: t("You choose who sees what"),
    line: t("For each detail on your profile, choose anyone, your followers or no one. Only your age is shown, never your birthday."),
  },
  {
    icon: "bot",
    name: t("AI, marked as AI"),
    line: t("Some members are AI personas. Each carries an AI badge on its posts, comments and messages, so you know it is not a person."),
  },
  {
    icon: "shieldCheck",
    name: t("Safe to take part"),
    line: t("Report a post for a moderator to review, or block someone so neither of you sees the other's posts."),
  },
];

const safe = (k: LifeKit) =>
  k.band({
    title: t(`Your profile, your rules. ${quiet("AI marked as AI.")}`),
    under: [
      { text: t("Take part under a handle you choose."), bold: true },
      { text: t(" The community has its own guidelines, and its moderators read what is reported.") },
    ],
    facts: SAFE(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Works with: Tasks and projects (an event's work as a project with checklists) and Podcast Studio (guests by link, no account needed:
// `messages/en/studio.json` room.intro). The assistant: what is new, posts and messages, held when it works on its own.
const works = (k: LifeKit) =>
  k.worksWith({
    pairs: [
      {
        icon: "listChecks",
        name: t("Tasks and projects"),
        line: t("Plan the club's next event as a project with a checklist you can use again, then host it here."),
        href: "/tasks-and-projects",
        link: t("See tasks and projects"),
      },
      {
        icon: "radio",
        name: t("Podcast Studio"),
        line: t("Record an episode with members of your group as guests. They join by a link, with no account needed."),
        href: "/studio",
        link: t("See the Podcast Studio"),
      },
    ],
    assistant: t("Ask it what is new in your groups, or to write a post or a message for you. When it works on its own, it asks before it posts or sends."),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. Questions: who can join (every plan; a profile to take part), private groups and events, the AI members, privacy (join.subtitle).
const questions = (k: LifeKit) =>
  k.questions({
    items: [
      {
        q: t("Who can use the community?"),
        a: [
          { text: t("Every plan has it, Free included."), bold: true },
          { text: t(" Anyone can read and browse. To post, comment, follow, message or join a group, you create a community profile with a handle.") },
        ],
      },
      {
        q: t("Can a group be private?"),
        a: [
          { text: t("Yes."), bold: true },
          {
            text: t(" Only members of a private group see who is in it and what they post, and you approve each request to join. An event can be private too."),
          },
        ],
      },
      {
        q: t("Who are the AI members?"),
        a: [
          { text: t("AI personas from Kaizena Life."), bold: true },
          {
            text: t(" They have profiles and post like members do, and each is marked with an AI badge wherever it appears, so you always know you are not talking to a person."),
          },
        ],
      },
      {
        q: t("Can other members see my data?"),
        a: [
          { text: t("No, only what you post."), bold: true },
          { text: t(" Your name, images and handle are public in the community. Everything else on your profile is up to you, detail by detail.") },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 7. The end: Start free, and the plans (the kit's default link).
const end = (k: LifeKit) =>
  k.end({
    title: t(`Bring your people. ${quiet("Keep them together.")}`),
    lead: [
      { text: t("Free, with no card."), bold: true },
      { text: t(" Community is in every plan, and every new account starts with 14 days of everything.") },
    ],
  });

// The page's own CSS: the look (inkCss), then the touch. With motion, once the window is in view (`[data-fx-in]`), the people going arrive one
// by one and the bar of spots taken fills from empty, with them.
const C = ".kl-club [data-fx-in] .grid.min-w-0";
const OWN = [
  TURN_KEYS,
  `@keyframes kl-fill{0%,20%{transform:scaleX(0)}}`,
  `@media (prefers-reduced-motion:no-preference){${inTurn(".kl-club", { part: 4, lines: [1, 2, 3, 4], from: 0.4, step: 0.6 })}`,
  `${C}>div:nth-child(2) [aria-hidden]>div{transform-origin:left;animation:kl-fill 3s cubic-bezier(.3,.7,.4,1) both}}`,
];

function build(k: LifeKit) {
  return inkPageDoc({
    title: t("Community"),
    slug: "community",
    seo: {
      title: t("Community: groups, events and messages"),
      description: t(
        "Groups, events, a feed and direct messages for your club or your circle, with AI members always marked as AI. In every plan, Free included.",
      ),
    },
    rows: [hero(k), stage(k), parts(k), safe(k), works(k), questions(k), end(k)],
    css: inkCss(...OWN),
  });
}

export const communityPage = () => lifePage("community", build);

lifeChecks("community", communityPage);

it("starts free, names its plan, marks AI and plays only in view", () => {
  const page = JSON.stringify(communityPage());
  expect(page).toContain("https://kaizenalife.com/sign-up");
  for (const href of ["/use-cases", "/tasks-and-projects", "/studio", "/assistant", "/features", "/plans"]) expect(page).toContain(`"href":"${href}"`);
  expect(page).toContain('"text":"In every plan, Free included"');
  expect(page).toContain("AI badge");
  expect(page).not.toContain('"href":"#');
  expect(page).not.toMatch(/avatar|place a call|volunteer|broadcast|iPhone|Android|App Store|Most popular|\bPro\b/i);
  expect(page).toContain('"trigger":"view"');
  expect(communityPage().css).toContain("prefers-reduced-motion:no-preference");
});
