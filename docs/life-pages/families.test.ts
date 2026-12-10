// Kaizena Life for families (`/families`, the store *Kaizena Life*), made in ink on 10 December 2026 from the site map
// (docs/life-pages/site-map.md, *The pages*): the shared calendar in everyone's colour, children without phones, invites, the wall
// display, challenges and wish lists, and the shopping list linked down. The old use case *The Family* (`/use-cases/the-family`) joins it:
// its address redirects here (Part 3), and of its claims only what the app does today is kept.
//
// Every claim is read from the app (lifesaver-app): the family is in every plan (`app/app/family/layout.tsx` has no feature gate;
// `create_family` limits a person to ten families, never by plan: supabase/migrations/20261112102018_families.sql); colours
// (`lib/family/colors.ts`), children without a phone and their PIN, invites, sick day, feeds and outside calendars (`messages/en/family.json`
// `children.*`, `child.pin*`, `invite.*`, `sick.*`, `feeds.*`, `outside.*`); what an invited account sees (`lib/auth/family-member.ts`:
// Today, Family and Profile); busy calendars, Plan the week and hand-offs (`messages/en/calendar.json` `google.busyHint`, `plan.*`,
// `handoff.*`); the wall (`app/wall/[token]/page.tsx`, `components/calendar/wall-display.tsx`, `server/services/wall.ts`: a column per
// person, the six days after, refreshed every 30 seconds, the screen kept awake, dimmed from 22:00 to 06:00, the album behind by day, a
// child's four-digit PIN ticking only their own chores, `app/api/wall/[token]/tick/route.ts`); challenge lists and wish lists
// (`family.json` `listType.*`, `challenges.*`, `wishlist.*`); the assistant's tools (`lib/agent/mcp-tools.ts`: `create_event` with `family`
// and `for`, `add_to_groceries`, `create_challenge_list`). Held back: the old page's "on every phone" (the phone apps are not published),
// meal planning and allowances (not in the app for these plans), points per chore (not built), prices.
//
// Its one signature touch: the hallway screen. The Berg family's wall in large type (today in a column per person, each in their colour,
// the week ahead under it) with Ella's PIN pad open beside it; as it comes into view (`data-fx-in`) her four dots fill, her chore is
// ticked and the wall says *Well done, Ella!*, as `wall-display.tsx` does. Never with reduced motion: without it the pad stays two digits
// in.
import { expect, it } from "vitest";

import { MIST, PAPER, STONE } from "../site-pages/ink";
import { partOf } from "./batch-c";
import { inkCss, inkPageDoc, lifeChecks, lifePage, quiet, t, type Item, type LifeKit } from "./life";

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero; its link goes to the closest page, the shopping list the family shares.
const hero = (k: LifeKit) =>
  k.hero({
    title: t(`Your family's week, in one place. ${quiet("And on the hallway wall.")}`),
    lead: [
      { text: t("One calendar in everyone's colour, one shopping list, and lists everyone can tick."), bold: true },
      { text: t(" Invite the others with a link. Children need no phone of their own.") },
    ],
    link: { text: t("See the shopping list the family shares"), href: "/shopping-list" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: the wall display (`wall-display.tsx`), its words the app's (`calendar.json` `wall.*`). The header is the date and
// the clock (the clock is a figure, drawn by the page's CSS so no language has to translate it); a column per person; *The week ahead*;
// (two boards of three days, as a board has at most four columns) and the cheer. The PIN pad is the app's (`PinPad`): the child's name, the chore, four dots and the keypad, whose digits the CSS draws.
// The names, times and plans are an illustration (D916).
const wall = (k: LifeKit) =>
  k.win({
    bar: t("The Berg family"),
    parts: [
      { kind: "title", title: t("Thursday 10 December"), aside: "" },
      {
        kind: "checklist",
        title: t("Anna"),
        half: true,
        items: [
          { text: t("08:30 Dentist"), done: false },
          { text: t("16:30 Pick up Leo"), done: false },
        ],
      },
      {
        kind: "checklist",
        title: t("Jonas"),
        half: true,
        items: [
          { text: t("07:45 School run"), done: false },
          { text: t("17:00 Drive Ella to football"), done: false },
        ],
      },
      {
        kind: "checklist",
        title: t("Ella"),
        half: true,
        items: [
          { text: t("Feed the cat"), done: false },
          { text: t("17:00 Football"), done: false },
        ],
      },
      {
        kind: "checklist",
        title: t("Leo"),
        half: true,
        items: [
          { text: t("Tidy your room"), done: false },
          { text: t("15:00 Swimming"), done: false },
        ],
      },
      { kind: "title", title: t("The week ahead"), aside: "" },
      {
        kind: "kanban",
        columns: [
          { cards: [{ text: t("Fri 11 Dec") }, { text: t("17:00 Football") }, { text: t("19:00 Pizza night") }] },
          { cards: [{ text: t("Sat 12 Dec") }, { text: t("10:00 Swimming") }, { text: t("Grandma's birthday") }] },
          { cards: [{ text: t("Sun 13 Dec") }, { text: t("13:00 Christmas market") }] },
        ],
      },
      {
        kind: "kanban",
        columns: [
          { cards: [{ text: t("Mon 14 Dec") }, { text: t("18:00 Choir") }] },
          { cards: [{ text: t("Tue 15 Dec") }, { text: t("18:00 Parents' evening") }] },
          { cards: [{ text: t("Wed 16 Dec") }, { text: t("17:00 Football") }, { text: t("Library books back") }] },
        ],
      },
      { kind: "title", title: t("Well done, Ella!"), aside: "" },
    ],
    alt: t(
      "The Berg family's wall display on a tablet in the hallway: today in large type in a column for each person, each in their own colour, and the week ahead under it. Ella types her four-digit PIN and her chore, Feed the cat, is ticked off.",
    ),
    extra: {
      className: "kl-wall",
      motion: { enter: { effect: "fade", trigger: "view", speed: "fast" }, scroll: { effect: "scale-down", intensity: "subtle" } },
    },
  });

const pinPad = (k: LifeKit) =>
  k.win({
    bar: "",
    frame: "card",
    parts: [
      { kind: "title", title: t("Ella's PIN"), aside: t("Feed the cat") },
      { kind: "progress", value: 50 },
      {
        kind: "kanban",
        columns: [
          { cards: [{ text: "" }, { text: "" }, { text: "" }] },
          { cards: [{ text: "" }, { text: "" }, { text: "" }] },
          { cards: [{ text: "" }, { text: "" }, { text: "" }] },
          { cards: [{ text: t("Cancel") }, { text: "" }, { text: t("Erase") }] },
        ],
      },
    ],
    alt: t("Ella's PIN pad on the wall display: four dots for her four digits, and the keypad."),
    settle: false,
    extra: { className: "kl-pin", motion: { enter: { effect: "fade", trigger: "view", speed: "fast" } } },
  });

const stage = (k: LifeKit) => k.stage([wall(k), pinPad(k)], { className: "kl-fam", wide: true });

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. The calendar: colours, children, invites, busy calendars, Plan the week, sick day, calendars in and out.
const CALENDAR = (): Item[] => [
  {
    icon: "users",
    name: t("Everyone in their own colour"),
    line: t("Practices, pickups, parents' evenings and birthdays, each in the colour of whoever it is for."),
  },
  {
    icon: "baby",
    name: t("Children without a phone"),
    line: t("Add them by name and birthday. They get a colour, and things can be for them. Link an account of their own when they are older."),
  },
  {
    icon: "mail",
    name: t("Invite with a link"),
    line: t("Send it by text or email. It works once, for 14 days, and they make their account when they open it."),
  },
  {
    icon: "lock",
    name: t("Busy, never what"),
    line: t("Share your Google calendars as busy. The family sees when you are busy, never what it is, where or with whom."),
  },
  {
    icon: "calendarDays",
    name: t("Plan the week"),
    line: t("See the week's clashes and the pickups nobody is in charge of, and ask someone to take one."),
    href: "/today",
    link: t("See Today and the calendar"),
  },
  {
    icon: "heart",
    name: t("Sick day"),
    line: t("One tap skips everything a person is in today and tomorrow, and tells the other adults. One more undoes it."),
  },
  {
    icon: "globe",
    name: t("The school's calendar too"),
    line: t("Add the school's or the club's calendar and it shows as its own layer. Put the family's in Apple Calendar, Google Calendar or Outlook."),
  },
];

const calendar = (k: LifeKit) =>
  k.list({
    title: t(`Everyone's week, in their own colour. ${quiet("Children included.")}`),
    under: [
      { text: t("One family calendar that everyone in it can add to."), bold: true },
      { text: t(" It sits beside your own calendar as a layer, and your own stays yours.") },
    ],
    items: CALENDAR(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. The wall: no sign-in, large type, photos, chores with a PIN.
const WALL = (): Item[] => [
  {
    icon: "eye",
    name: t("Nothing to sign in"),
    line: t("Open the wall link on a spare tablet and leave it there. It keeps itself up to date and the screen awake."),
  },
  {
    icon: "calendarDays",
    name: t("Readable across the hall"),
    line: t("Each person's day in a column, and the six days after it, in large type. At night it dims."),
  },
  {
    icon: "camera",
    name: t("Your photos behind it"),
    line: t("Photos and videos from your phone or Google Photos play behind the calendar by day."),
  },
  {
    icon: "check",
    name: t("Chores with a PIN"),
    line: t("A child taps a chore and types their four-digit PIN to tick it off. Only their own chores, and only with their PIN."),
  },
];

const wallBand = (k: LifeKit) =>
  k.band({
    title: t(`A screen for the hallway. ${quiet("The whole family can read it.")}`),
    under: [
      { text: t("A spare tablet becomes the family's board."), bold: true },
      { text: t(" Only the family's calendar is on it, never anyone's own. Stop the link at any time.") },
    ],
    facts: WALL(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. The lists: the family's lists and who sees them, challenges, wish lists, and the shopping list linked down.
const LISTS = (): Item[] => [
  {
    icon: "listChecks",
    name: t("The family's lists"),
    line: t("To-dos, chores and packing lists for everyone in the family, or only for the people you choose."),
  },
  {
    icon: "trophy",
    name: t("Challenges"),
    line: t("Give each other challenges to accept, think about or decline. A scoreboard and badges in bronze, silver and gold keep count."),
  },
  {
    icon: "gift",
    name: t("Wish lists"),
    line: t("Pictures, links and prices. Share one by link with family outside the app, who can take something without an account."),
  },
  {
    icon: "shoppingCart",
    name: t("The shopping list"),
    line: t("One live list for the household that learns what you buy and suggests what is running out."),
    href: "/shopping-list",
    link: t("See the shopping list"),
  },
];

const lists = (k: LifeKit) =>
  k.list({
    title: t(`Lists everyone can tick. ${quiet("And a few for fun.")}`),
    under: [
      { text: t("Made for the family, shared as you choose."), bold: true },
      { text: t(" Everyone sees a change the moment it is made.") },
    ],
    items: LISTS(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. Works with (site-map.md, *Links between pages*): the shopping list and the calendar, and what the assistant does here.
const works = (k: LifeKit) =>
  k.worksWith({
    pairs: [
      {
        icon: "shoppingCart",
        name: t("Shopping list"),
        line: t("The family shares one list, and the Family page shows what there is to buy. Insights and the Sunday recap come with a family."),
        href: "/shopping-list",
        link: t("See the shopping list"),
      },
      {
        icon: "calendarDays",
        name: t("Today and calendar"),
        line: t("The family's week is a layer of your own calendar, and Plan the week shows who is taking what."),
        href: "/today",
        link: t("See Today and the calendar"),
      },
    ],
    assistant: t("Ask it to put Saturday's match on the family calendar for Ella, or milk on the shopping list, by text or by voice."),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 7. Questions: children, privacy, invited accounts, challenges, wish lists, the plan.
const questions = (k: LifeKit) =>
  k.questions({
    items: [
      {
        q: t("Do children need a phone?"),
        a: [
          { text: t("No."), bold: true },
          {
            text: t(
              " Add them by name and birthday: they get a colour, and things can be for them. With a PIN they tick their own chores on the wall. When they are older, link them to an account of their own.",
            ),
          },
        ],
      },
      {
        q: t("Does the family see my own calendar?"),
        a: [
          { text: t("Only what you put in the family."), bold: true },
          { text: t(" Google calendars you choose to share show as busy, never what it is, where or with whom.") },
        ],
      },
      {
        q: t("What does someone I invite see?"),
        a: [
          { text: t("A simple version made for the family."), bold: true },
          {
            text: t(
              " Someone who makes an account from your invite sees Today, the family's calendar and lists, and their own profile. Someone who already uses Kaizena Life keeps their own lists, notes and calendar to themselves.",
            ),
          },
        ],
      },
      {
        q: t("Who sees a challenge list?"),
        a: [
          { text: t("Only the people you invite to play."), bold: true },
          { text: t(" Fill it with challenges first, and invite the players when you are ready.") },
        ],
      },
      {
        q: t("Can people without the app use a wish list?"),
        a: [
          { text: t("Yes."), bold: true },
          {
            text: t(
              " Share it by link: they see the list and take all of a gift, some of it or an amount, without an account. Keep it a surprise, and you will not see who took what.",
            ),
          },
        ],
      },
      {
        q: t("What does it cost?"),
        a: [
          { text: t("Nothing."), bold: true },
          { text: t(" Families are in every plan, Free included, and the people you invite join for free.") },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 8. The end: Start free, and the plan it needs (`k.plan`).
const end = (k: LifeKit) =>
  k.end({
    title: t(`Give your family one place to look. ${quiet("Start tonight.")}`),
    lead: [
      { text: t("Free, with no card."), bold: true },
      { text: t(" Make a family, invite the others with a link, and add the children by name.") },
    ],
    link: k.plan("free"),
  });

// The page's own CSS: the look (inkCss), then the touch. The wall is black, as the tablet's is: the date in Mona Sans and the clock large at
// its right; four columns of #141414 (two on a phone), each named beside its person's dot (the app's colours, `PERSON_COLOR_BG`); the
// week's six days in cells of their own (three to a line on a phone); a mark only beside a chore a child may tick. The PIN pad is the
// app's: the name and the chore, four dots (two filled), a round keypad numbered by a CSS counter; beside the wall on a wide screen (the
// stage's wide padding), under it otherwise. With motion, once in view: the dots fill, Ella's chore is ticked and the cheer shows.
const p = partOf(".kl-wall");
const q = partOf(".kl-pin");
// The same parts once in view (the runtime sets `data-fx-in` on the block that carries the class).
const pIn = partOf(".kl-wall[data-fx-in]");
const qIn = partOf(".kl-pin[data-fx-in]");
const COLS = ".kl-wall .content-start>div:nth-child(n+2):nth-child(-n+5)";
const WEEK = ".kl-wall .content-start>div:is(:nth-child(7),:nth-child(8))>div";
const KEYS = `${q(3)}>div`;
const CHORES = ".kl-wall .content-start>div:nth-child(n+4):nth-child(-n+5) li:first-child>span:first-child";
const OWN = [
  `.kl-wall .kz-app-preview{background:#000!important;position:relative}.kl-wall .content-start{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}`,
  `@media(min-width:640px){.kl-wall .content-start{grid-template-columns:repeat(4,minmax(0,1fr))}}${p(1)},${p(6)},${p(9)}{grid-column:1/-1}${p(7)},${p(8)}{grid-column:span 2}`,
  `${p(1)} [data-kz-text=title]{font:600 clamp(20px,2.4vw,26px)/1.2 "Mona Sans",sans-serif}${p(1)}>div::after{content:"07:42";font:600 clamp(28px,4vw,44px)/1 "Mona Sans",sans-serif;color:${PAPER}}`,
  `${COLS}{background:#141414;border-radius:16px;padding:14px}`,
  `.kl-wall p[data-kz-text=meta]{display:flex;align-items:center;gap:8px;font:600 17px "Mona Sans",sans-serif;text-transform:none;letter-spacing:0;color:${PAPER}}`,
  `.kl-wall p[data-kz-text=meta]::before{content:"";width:12px;height:12px;border-radius:50%;background:var(--c)}`,
  `${p(2)}{--c:#0a84ff}${p(3)}{--c:#ff9f0a}${p(4)}{--c:#ff375f}${p(5)}{--c:#40c8e0}`,
  `.kl-wall li{align-items:flex-start;padding:5px 0}.kl-wall li>span:last-child{font-size:15px;line-height:1.35;color:${PAPER}}.kl-wall li>span:first-child{display:none}`,
  `${CHORES}{display:flex;width:22px;height:22px;border:2.5px solid var(--b,#a1a1aa)!important}`,
  `${p(6)} [data-kz-text=title]{font-size:12px;font-weight:600;text-transform:uppercase;color:${STONE}}`,
  `${WEEK}{gap:12px}${WEEK}>div{background:#0d0d0d;border-radius:12px;padding:10px 12px;gap:6px}${WEEK} span[aria-hidden]{display:none}${WEEK}>div>div{border:0;padding:0;background:none!important}`,
  `${WEEK} p{margin:0;font-size:13px;line-height:1.35;color:${MIST};white-space:normal}${WEEK}>div>div:nth-child(2) p{font-size:14px;font-weight:600;color:${PAPER}}`,
  `@media(max-width:639px){${WEEK}{grid-template-columns:repeat(3,minmax(0,1fr))!important}}`,
  `${p(9)}{position:absolute;left:0;right:0;bottom:22px;display:flex;justify-content:center;opacity:0}${p(9)} [data-kz-text=title]{background:#30d158;color:#000;border-radius:999px;padding:8px 20px;font-size:16px}`,
  // The PIN pad.
  `.kl-pin .kz-app-preview{background:#141414!important;border-radius:24px;max-width:300px;margin:0 auto}`,
  `${q(1)}>div{flex-direction:column;gap:2px}${q(1)} [data-kz-text=title]{font:600 20px "Mona Sans",sans-serif}`,
  `${q(2)}>div{width:128px;height:20px;margin:6px auto;border-radius:0;background:radial-gradient(circle,transparent 7.5px,${PAPER} 8px 9.5px,transparent 10px) 0 0/32px 20px repeat-x!important}`,
  `${q(2)}>div>div{border-radius:0;background:radial-gradient(circle,${PAPER} 9.5px,transparent 10px) 0 0/32px 20px repeat-x!important}`,
  `${KEYS}{grid-template-columns:repeat(3,56px)!important;justify-content:center;gap:12px 18px;counter-reset:d}${KEYS}>div{display:contents}${KEYS} span[aria-hidden]{display:none}`,
  `${KEYS}>div>div{width:56px;height:56px;border:0;border-radius:50%;padding:0;display:flex;align-items:center;justify-content:center;background:#2a2a2a!important}`,
  `${KEYS} p{margin:0;overflow:visible;font-size:22px;color:${PAPER}}${KEYS}>div:not(:last-child) p::after{counter-increment:d;content:counter(d)}${KEYS}>div:last-child>div:nth-child(3) p::after{content:"0"}`,
  `${KEYS}>div:last-child>div:not(:nth-child(3)){background:none!important}${KEYS}>div:last-child>div:not(:nth-child(3)) p{font-size:13px;color:${STONE}}`,
  `@media(min-width:1200px){.kl-wall{margin-right:280px}.kl-pin{position:absolute;right:40px;bottom:48px;width:264px}}`,
  // The motion.
  `@keyframes kl-dots{from{width:50%}to{width:100%}}`,
  `@keyframes kl-ticked{to{background:#30d158;--b:#30d158}}@keyframes kl-struck{to{color:${STONE};text-decoration-color:${STONE}}}@keyframes kl-cheer{to{opacity:1}}`,
  `@media (prefers-reduced-motion:no-preference){${qIn(2)}>div>div{animation:kl-dots 1.2s steps(2,end) .9s both}`,
  `${pIn(4)} li:first-child>span:first-child{animation:kl-ticked .3s 2.7s forwards}`,
  `${p(4)} li:first-child>span:last-child{text-decoration:line-through transparent}${pIn(4)} li:first-child>span:last-child{animation:kl-struck .3s 2.7s forwards}`,
  `${pIn(9)}{animation:kl-cheer .4s 3s forwards}}`,
];

function build(k: LifeKit) {
  return inkPageDoc({
    title: t("Kaizena Life for families"),
    slug: "families",
    seo: {
      title: t("Kaizena Life for families: calendar, wall and lists"),
      description: t(
        "One family calendar in everyone's colour, a screen for the hallway, a shared shopping list, challenges and wish lists. Free, and children need no phone.",
      ),
    },
    rows: [hero(k), stage(k), calendar(k), wallBand(k), lists(k), works(k), questions(k), end(k)],
    css: inkCss(...OWN),
  });
}

export const familiesPage = () => lifePage("families", build);

lifeChecks("families", familiesPage);

it("starts free, links its parts and the plan, and says nothing it cannot keep", () => {
  const page = JSON.stringify(familiesPage());
  expect(page).toContain("https://kaizenalife.com/sign-up");
  for (const href of ["/shopping-list", "/today", "/assistant", "/features", "/plans"]) expect(page).toContain(`"href":"${href}"`);
  expect(page).not.toContain('"href":"#');
  expect(page).toContain("In every plan, Free included");
  // No phone apps, no avatar, nothing the old page promised that the app lacks, no amount and no "Pro".
  expect(page).not.toMatch(/avatar|iPhone|Android|App Store|offline|Most popular|meal plan|allowance|points|\bPro\b|€|\bkr\b/i);
  expect(page).toContain('"trigger":"view"');
  expect(familiesPage().css).toContain("prefers-reduced-motion:no-preference");
});
