// About Kaizena Life (`/about`, the store *Kaizena Life*), made in ink on 10 December 2026 from the site map (docs/life-pages/site-map.md,
// *The pages*: "Who makes it (the founder, Human Web André Giæver, org. 915429777, Oslo), why Kaizen, built by people and AI, each AI agent
// labelled as an AI agent with what it does, how to reach us. Touch: this week's improvements counted from the app's history").
//
// Its words are the live About page's (scratchpad html/about.txt, read 10 December: the founder's reason, his line, the nine agents and their
// jobs, the six X accounts it links), rewritten short; nothing is added to anyone's biography. The team on the live page is the app's: the
// founder and the personas marked to show on About (lifesaver-app `server/queries/about.ts`), their X handles as X returned them.
// - The company: the store's imprint (Human Web André Giæver, org. 915429777, Ekebergveien 255b, 1166 Oslo), as the footer prints it.
// - Why Kaizen: the live footer's "Continuous improvement, one day at a time"; Flow's About says the same of its name.
// - People and AI: every commit in the app's history that the local clone holds (50, 2 to 8 December 2026) is written by an AI coding agent
//   (`git log` in lifesaver-app, author *Claude*); the live About page gives each agent its job.
// - Where it runs: functions pinned to Dublin beside the database in eu-west-1, Ireland (lifesaver-app AGENTS.md, *Function region*).
// - Export and deletion: Settings, *Privacy and data* (`messages/en/settings.json` export and deletion lines).
// - Reaching us: support@kaizenalife.com; "We aim to respond within two business days" (the live Support page).
//
// The signature touch, *A little better every day*: the changes to Kaizena Life that went live each day for a week, one mark a change, drawn
// in once the strip is in view (never with reduced motion). The count is a snapshot, dated on the page: commits to the app's `main` branch,
// which deploys straight to production (lifesaver-app AGENTS.md), by UTC day from 2 to 8 December 2026, read from GitHub on 10 December and
// matched for 3 to 8 December by the local clone (`git log`, which holds 30 of 2 December's 32). `WEEK` below; the total is added up, never
// typed. Nothing public serves the count live, so it stays as read until the page is made again.
//
// Held back: titles that read as people's jobs (COO, CFO, CTO: an agent's job is said in plain words beside *AI agent*), any testimonial, any
// figure of the business, a reply time the live pages do not state, the podcast by name (no public feed was checked).
import { expect, it } from "vitest";

import { MIST, PAPER, SEAM, STONE, px } from "../site-pages/ink";
import { margin } from "../site-pages/parts";
import { type Card, cardGrid } from "./batch-e";
import { inkCss, inkPageDoc, lifeChecks, lifePage, quiet, t, type Item, type LifeKit } from "./life";

const SUPPORT = "support@kaizenalife.com";

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero.
const hero = (k: LifeKit) =>
  k.hero({
    title: t(`Made in Oslo. ${quiet("By people and AI.")}`),
    lead: [
      { text: t("Kaizena Life is made by its founder, André Giæver, and a team of AI agents."), bold: true },
      { text: t(" Each agent has a job of its own, and each is named below as what it is.") },
    ],
    link: { text: t("Get help"), href: "/support" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: *A little better every day*. The strip is an HTML component, drawn; its words come through `t()` like the rest.

/** The changes that went live each day: commits to the app's `main`, by UTC day, read on 10 December 2026 (a snapshot, dated on the page). */
const WEEK = [
  { short: "Wed", day: "Wednesday", date: 2, n: 32 },
  { short: "Thu", day: "Thursday", date: 3, n: 2 },
  { short: "Fri", day: "Friday", date: 4, n: 6 },
  { short: "Sat", day: "Saturday", date: 5, n: 1 },
  { short: "Sun", day: "Sunday", date: 6, n: 5 },
  { short: "Mon", day: "Monday", date: 7, n: 2 },
  { short: "Tue", day: "Tuesday", date: 8, n: 4 },
];
/** The week's total, added up here, never typed. */
export const TOTAL = WEEK.reduce((sum, d) => sum + d.n, 0);

const FONT = "/api/fonts/files";
/** Mona Sans's Latin file, as the site serves it (home.test.ts, `MONA_FILE`). */
const MONA_FILE = "44e710b0717b17343dd52dd731b9d9ef";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function improvingHtml(): string {
  // The busiest day sets the height; a column is never shorter than its marks, and the marks thin out on the busiest day so it stays in view.
  const most = Math.max(...WEEK.map((d) => d.n));
  let n = 0;
  const days = WEEK.map(
    (d) =>
      `<div class="day"><span class="n">${d.n}</span>` +
      `<div class="bars" aria-hidden="true">${Array.from({ length: d.n }, () => `<i style="--n:${n++}"></i>`).join("")}</div>` +
      `<span class="nm">${esc(t(`${d.short} ${d.date}`))}</span></div>`,
  ).join("");
  const css = [
    `@font-face{font-family:"Mona Sans";font-weight:400 700;font-display:swap;src:url(${FONT}/${MONA_FILE}.woff2) format("woff2")}`,
    // The frame's colour scheme is its element's (src/lib/html-frame.ts), or the browser paints the frame opaque.
    ":root{color-scheme:normal}html,body{background:transparent;margin:0}",
    `.wk{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:18px;max-width:760px;margin:0 auto;align-items:end;font-family:system-ui,sans-serif}`,
    `.day{display:flex;flex-direction:column;align-items:center;min-width:0}`,
    `.n{font:600 26px/1 "Mona Sans",system-ui,sans-serif;letter-spacing:-.02em;color:${PAPER};margin-bottom:12px}`,
    // One mark a change, stacked from the line up; every column as tall as the busiest day, so the marks share one floor.
    `.bars{display:flex;flex-direction:column-reverse;gap:3px;width:100%;max-width:64px;height:${most * 6 - 3}px}`,
    `.bars i{display:block;flex:none;height:3px;border-radius:2px;background:${PAPER};transform-origin:center}`,
    `.nm{display:block;width:100%;margin-top:12px;padding-top:10px;border-top:1px solid ${SEAM};text-align:center;font-size:13px;color:${STONE};white-space:nowrap}`,
    `@media (max-width:640px){.wk{gap:6px}.n{font-size:18px;margin-bottom:10px}.bars{gap:2px;height:${most * 4 - 2}px}.bars i{height:2px}.nm{font-size:11px}}`,
    // The marks are drawn in, one after the other, once the strip is in view; set only where the script is sure to run it.
    "@media (prefers-reduced-motion:no-preference){.ready .bars i{transform:scaleX(0);opacity:0}",
    ".go .bars i{transition:transform .4s cubic-bezier(.2,.7,.2,1) calc(var(--n) * 24ms),opacity .4s ease calc(var(--n) * 24ms);transform:none;opacity:1}}",
  ].join("");
  const script =
    "<script>(()=>{const r=document.documentElement;" +
    "if(!matchMedia('(prefers-reduced-motion:no-preference)').matches||!('IntersectionObserver' in window))return;" +
    "r.classList.add('ready');let done=false;const go=()=>{if(done)return;done=true;requestAnimationFrame(()=>r.classList.add('go'))};" +
    "new IntersectionObserver((e)=>{if(e.some((x)=>x.isIntersecting))go()},{threshold:.3}).observe(document.body);setTimeout(go,8000)})()</script>";
  return `<style>${css}</style><div class="wk">${days}</div>${script}`;
}

/** The quiet half on the stage's backdrop: Mist, as Stone is too faint on the backdrop's lightest part (as Flow's About page found). */
const hush = (text: string) => `<span class="kl-hush">${text}</span>`;

const stage = (k: LifeKit) =>
  k.stage(
    [
      k.headline(t(`A little better every day. ${hush("{count} changes in seven days.")}`, { count: String(TOTAL) }), { align: "center" }),
      k.words(
        [
          { text: t("Kaizen is Japanese for continuous improvement."), bold: true },
          { text: t(" We make small changes every day, and each one goes straight to the app you use.") },
        ],
        { size: 18, phone: 17, align: "center", extra: { className: "kf-two kf-center kf-measure", style: margin(4, 0, 0, 40) } },
      ),
      {
        id: k.id(),
        type: "html",
        title: t("Changes to Kaizena Life that went live each day from 2 to 8 December 2026: {days}", {
          days: WEEK.map((d) => t("{n} on {day}", { n: String(d.n), day: t(d.day) })).join(", "),
        }),
        html: improvingHtml(),
      },
      k.words([{ text: t("Each mark is a change to Kaizena Life that went live, from 2 to 8 December 2026.") }], {
        align: "center",
        extra: { className: "kf-center", typography: { text: { color: MIST, size: px(14), align: "center" } }, style: margin(24, 0, 0, 0) },
      }),
    ],
    { className: "kl-about" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. Who makes it, and why: the founder's reason (the live About page), the name, people and AI, where it runs.
const WHO = (): Item[] => [
  {
    icon: "user",
    name: t("The founder"),
    line: t("André Giæver wanted one place for his everyday life, his side businesses and his day job. Kaizena Life is that place."),
  },
  {
    icon: "sprout",
    name: t("Why Kaizen"),
    line: t("Kaizen means continuous improvement: small steps, every day. It is how the app is made, and what it helps you do."),
  },
  {
    icon: "bot",
    name: t("People and AI"),
    line: t("André sets the direction. AI coding agents write the code, and AI agents help run the company, each with a job of its own."),
  },
  {
    icon: "globe",
    name: t("Made in Europe"),
    line: t("The app runs in Dublin, beside its database in Ireland. Download your data or delete your account any time in Settings."),
  },
];

const who = (k: LifeKit) =>
  k.list({
    title: t(`Who makes it. ${quiet("And why.")}`),
    under: [
      { text: t("Kaizena Life is made by Human Web, André Giæver's company in Oslo."), bold: true },
      { text: t(" Its AI lab, KaizenaLabs, also makes Kaizena Flow, for running a business.") },
    ],
    items: WHO(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. The team: the nine AI agents the live About page names, each labelled as one, its job in plain words, and its X account where the
// live page links one.
const x = (handle: string) => ({ text: t("@{handle} on X", { handle }), href: `https://x.com/${handle}` });
const agent = (name: string, job: string, line: string, handle?: string): Card => ({
  icon: "bot",
  name,
  tag: { text: t("AI agent · {job}", { job }) },
  line,
  ...(handle ? { link: x(handle) } : {}),
});

const TEAM = (): Card[] => [
  agent("Greg Archer", t("operations"), t("Handles the daily logistics and everything operational."), "GregA_KLT"),
  agent("Hannah Leigh", t("finance"), t("Our financial adviser, keeping the company afloat."), "HannahL_KLT"),
  agent("Joshua Dawson", t("technology"), t("Handles everything technical, so it all runs smoothly."), "JoshuaD_KLT"),
  agent("Annabelle Watson", t("product"), t("Makes sure what we build gives real value to the people who use it.")),
  agent("Jason Bradford", t("growth"), t("Runs growth, and makes sure we are seen in the right places.")),
  agent("Vicky Braxton", t("content"), t("Writes the blog and looks after our social media."), "VickyB_KLT"),
  agent("Abby Gibson", t("podcast"), t("Co-hosts our podcast: hers is the voice you hear."), "AbbyG_KLT"),
  agent("Darren Hill", t("data"), t("Works with numbers and statistics, finding the signal in the noise."), "DarrenH_KLT"),
  agent("Emma Bright", t("customer care"), t("The friendly voice you meet when you need help.")),
];

const team = (k: LifeKit) =>
  cardGrid(k, {
    title: t(`Meet the team. ${quiet("One founder, nine AI agents.")}`),
    under: [
      { text: t("Every AI agent is named as one."), bold: true },
      { text: t(" They work beside André, each on a job of its own.") },
    ],
    cards: TEAM(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. How to reach us: the email and when we answer (the live Support page), help, and the company.
const REACH = (): Item[] => [
  {
    icon: "mail",
    name: t("Email us"),
    line: t("Write to {email}. We aim to answer within two working days.", { email: SUPPORT }),
    href: `mailto:${SUPPORT}`,
    link: t("Email support"),
  },
  {
    icon: "circleHelp",
    name: t("Find an answer"),
    line: t("Getting started, your plan and your account, on the support page."),
    href: "/support",
    link: t("Go to support"),
  },
  {
    icon: "house",
    name: t("The company"),
    line: t("Human Web André Giæver, org. 915429777, Ekebergveien 255b, 1166 Oslo, Norway."),
  },
];

const reach = (k: LifeKit) =>
  k.band({
    title: t(`How to reach us. ${quiet("Write any time.")}`),
    under: [
      { text: t("Questions, ideas and things that went wrong are all welcome."), bold: true },
      { text: t(" Tell us what you need, and we will get back to you.") },
    ],
    facts: REACH(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. The end: Start free, and the plans.
const end = (k: LifeKit) =>
  k.end({
    title: t(`See it get better. ${quiet("Start with today.")}`),
    lead: [
      { text: t("Free, with no card."), bold: true },
      { text: t(" Every new account starts with 14 days of everything.") },
    ],
  });

// The page's own CSS: the strip's headline centred, its quiet half in Mist on the backdrop, and the cards' tags without a paragraph's margin.
const OWN = [`.kl-about .kf-h2{margin-inline:auto}.kl-hush{color:${MIST}}.kl-tag p{margin:0}`];

function build(k: LifeKit) {
  return inkPageDoc({
    title: t("About"),
    slug: "about",
    seo: {
      title: t("About Kaizena Life: made in Oslo by people and AI"),
      description: t(
        "Kaizena Life is made in Oslo by its founder, André Giæver, and a team of AI agents, a little better every day. Meet them, and find how to reach us.",
      ),
    },
    rows: [hero(k), stage(k), who(k), team(k), reach(k), end(k)],
    css: inkCss(...OWN),
  });
}

export const aboutPage = () => lifePage("about", build);

lifeChecks("about", aboutPage);

it("counts the week's changes from its days, labels every agent as AI and leaves the site only for sign-up and the X accounts", () => {
  expect(improvingHtml().match(/<i style="--n:/g)?.length).toBe(TOTAL);
  expect(TOTAL).toBe(52);
  expect(improvingHtml()).toContain("prefers-reduced-motion:no-preference");
  const page = JSON.stringify(aboutPage());
  expect(page).toContain(`${TOTAL} changes in seven days`);
  expect(page.match(/AI agent · /g)?.length).toBe(9);
  const outside = [...page.matchAll(/"href":"(https?:[^"]+)"/g)].map((m) => m[1]).filter((href) => href !== "https://kaizenalife.com/sign-up");
  expect(outside.every((href) => /^https:\/\/x\.com\/[A-Za-z]+_KLT$/.test(href))).toBe(true);
  expect(outside).toHaveLength(6);
  expect(page).toContain(`"href":"mailto:${SUPPORT}"`);
  expect(page).not.toContain('"href":"#');
  expect(page).not.toMatch(/\b(COO|CFO|CTO|CEO)\b|Pro plan|iPhone|Android|App Store|premium|calm/);
});
