// KaizenaLabs' pages by daylight (docs/labs-pages/site-map.md). Phase 1 (10 December 2026) gave the five pages the siblings' look with the
// words they had; phase 2 (the same day, the owner's answers: "keep the copy focused on the opportunities and possibilities", no customers
// yet) writes them anew and adds Investors, News (the store's blog page, at `/blog`), Contact and the first story on the news.
//
// Every statement is one Kaizena Flow's or Kaizena Life's own site already makes, or one the code shows (site-map.md, *What the words
// rest on*): no figures of money, users or customers, and no date the copy would outlive. The one number, 63 releases, is dated.
//
// The front page's one memorable touch is still the bench (`bench()`): Kaizena Flow and Kaizena Life side by side, each in its own dark
// window, and a dashed panel for what is still in the lab.
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { expect, it } from "vitest";

import { formDraftSchema } from "../../src/lib/form-records-schema";
import { GRAPHITE, INK, PAPER, SEAM, px } from "../site-pages/ink";
import { margin, pad } from "../site-pages/parts";
import {
  FLOW_BRIEFING,
  FLOW_SITE,
  LIFE_SITE,
  LIFE_TODAY,
  NEWSLETTER,
  RELEASES,
  RELEASE_WEEK,
  inLanguage,
  labsChecks,
  labsPage,
  labsSite,
  linesLooked,
  quiet,
  tableOf,
  translated,
  type Exhibit,
  type Item,
  type LabsKit,
  type Run,
} from "./labs";

/** The store's first blog (`/blog`), named News at the publish, and the contact form the publish makes (its id chosen here). */
export const BLOG = "bb8bfa71-d26a-4b64-8461-ecc30bf47eb0";
export const CONTACT_FORM = "c5383ee4-531e-4cb6-91b2-b0428890547e";
export const EMAIL = "support@kaizenalabs.com";
const INVEST_MAIL = `mailto:${EMAIL}?subject=Investing%20in%20KaizenaLabs`;

// ---------------------------------------------------------------------------------------------------------------------------------
// What the pages share.

const EXHIBITS = (): Exhibit[] => [
  {
    icon: "shoppingBag",
    name: "Kaizena Flow",
    line: "Online sales and brand awareness made easy with AI.",
    href: "/projects/flow",
    link: "Explore Kaizena Flow",
    window: FLOW_BRIEFING({ side: false }),
  },
  {
    icon: "calendarDays",
    name: "Kaizena Life",
    line: "One place for all your stuff, made effortless by your personal AI assistant.",
    href: "/projects/life",
    link: "Explore Kaizena Life",
    window: LIFE_TODAY({ side: false }),
  },
];
const NEXT = { name: "More to come", line: "Each new product starts from the same engine. The next one is brewing in the lab.", href: "/the-lab", link: "How we build" };

/** What both products share: the engine, the yes, the one sign-in and Europe. */
const SHARED: Item[] = [
  {
    icon: "sparkles",
    name: "One engine under both",
    line: "Kaizena Flow and Kaizena Life run on the same agentic AI engine of our own. Each new product starts from it, so it begins where the last one left off.",
  },
  {
    icon: "shieldCheck",
    name: "AI that asks first",
    line: "The assistants do the work and ask before anything that matters: before they send, post, spend or delete. What they may do is yours to decide.",
  },
  {
    icon: "users",
    name: "Better together",
    line: "One sign-in opens both products, and their assistants hand tasks to each other.",
  },
  {
    icon: "globe",
    name: "Made in Europe",
    line: "Built in Oslo and run in Dublin, beside the data on servers in Ireland. Data processing stays in the EU.",
  },
];

/** How the lab works: kaizen, the team, using what it builds, and care. */
const HOW: Item[] = [
  {
    icon: "rotateCcw",
    name: "Small steps, every day",
    line: "Kaizen is Japanese for continuous improvement. We ship small improvements often rather than big ones rarely: in one week of December 2026, Kaizena Flow went to production 63 times.",
  },
  {
    icon: "bot",
    name: "People and AI agents",
    line: "AI agents write, test and release much of our software, around the clock. People choose what we build, and why.",
  },
  {
    icon: "store",
    name: "We use what we build",
    line: "Our own sites run on Kaizena Flow, this one included, so we meet every rough edge before anyone else does.",
  },
  {
    icon: "shieldCheck",
    name: "Care before speed",
    line: "Our assistants ask before anything that matters, and your data is processed in the EU. Moving fast never means cutting that corner.",
  },
];

/** The lab's week in releases, a dark window under a headline (`RELEASES`). */
const week = (k: LabsKit) => k.win({ ...RELEASES(), frame: "window", settle: false, extra: { radius: 12, style: margin(36, 0, 0, 0) } });

// ---------------------------------------------------------------------------------------------------------------------------------
// The front page.

function home(k: LabsKit) {
  return labsPage({
    title: "Home",
    slug: "home",
    seo: {
      title: "KaizenaLabs: the AI lab behind Kaizena Flow and Life",
      description: "KaizenaLabs is an AI lab in Oslo, Norway, where people and AI agents build Kaizena Flow and Kaizena Life on one engine of our own.",
    },
    rows: [
      k.hero({
        title: `Brewing the future. ${quiet("With AI.")}`,
        lead: [{ text: "KaizenaLabs is an AI lab in Oslo, Norway.", bold: true }, { text: " People and AI agents build products together, on one engine of our own." }],
        action: { label: "See our projects", href: "/projects" },
        link: { text: "For investors", href: "/investors" },
      }),
      k.bench({ title: `What we've made. ${quiet("And more to come.")}`, items: EXHIBITS(), next: NEXT }),
      k.list({
        title: `One engine. ${quiet("Every product.")}`,
        under: [{ text: "Two products are live, and they share more than a name.", bold: true }, { text: " What one learns, the next one starts with." }],
        items: SHARED,
      }),
      k.band({
        title: `The lab. ${quiet("At a glance.")}`,
        under: [{ text: "An independent AI lab, building products of its own." }],
        facts: [
          { icon: "mapPin", name: "Oslo, Norway", line: "Where the lab is" },
          { icon: "rocket", name: "Two products live", line: "Kaizena Flow and Kaizena Life" },
          { icon: "bot", name: "People and AI agents", line: "One team, side by side" },
          { icon: "lock", name: "Data kept in the EU", line: "On servers in Ireland" },
        ],
      }),
      k.questions({
        title: `Questions. ${quiet("Answered.")}`,
        items: [
          {
            q: "How do your products handle sensitive data?",
            a: [
              { text: "We take the privacy of your data seriously.", bold: true },
              { text: " All data is encrypted and kept on servers in Ireland, and our products run beside it in Dublin, so data processing stays in the EU." },
            ],
          },
          {
            q: "Do they work with the tools I already use?",
            a: [
              { text: "Yes.", bold: true },
              { text: " Kaizena Life connects with Google, Strava, Spotify and more, and Kaizena Flow reaches thousands of other apps through Zapier and Make." },
            ],
          },
          {
            q: "How do you make sure AI is used safely?",
            a: [
              { text: "The AI works only with your own data, and asks before anything that matters.", bold: true },
              {
                text: " What it may see and do is yours to decide. Using it means sending information to an AI provider, which does not use it to train its models, and in Kaizena Flow you can choose your own provider instead.",
              },
            ],
          },
          {
            q: "Can I invest in KaizenaLabs?",
            a: [
              { text: "We're always glad to talk.", bold: true },
              { text: " Read about the opportunity on our " },
              { text: "page for investors", href: "/investors" },
              { text: ", or " },
              { text: "send us a message", href: "/contact" },
              { text: "." },
            ],
          },
        ],
      }),
      k.end({
        title: `Building what comes next. ${quiet("Come along.")}`,
        lead: [{ text: "We'd love to hear from people who share our view of what AI can do for everyone." }],
        action: { label: "Contact us", href: "/contact" },
        link: { text: "For investors", href: "/investors" },
      }),
    ],
  });
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Projects.

function projects(k: LabsKit) {
  return labsPage({
    title: "Projects",
    slug: "projects",
    seo: { title: "Our projects: Kaizena Flow and Kaizena Life", description: "Two products, one engine: Kaizena Flow runs a business and Kaizena Life runs everyday life. Both are made by KaizenaLabs." },
    rows: [
      k.hero({
        title: `Our projects. ${quiet("Made in the lab.")}`,
        lead: [
          { text: "Two products, one engine.", bold: true },
          { text: " Kaizena Flow runs a business, Kaizena Life runs everyday life. Both are live, and more are brewing." },
        ],
        action: null,
      }),
      k.bench({ items: EXHIBITS(), next: NEXT }),
      k.list({
        title: `What they share. ${quiet("And why it matters.")}`,
        under: [{ text: "Every product we make starts from the same engine,", bold: true }, { text: " so each one makes the next one better." }],
        items: SHARED,
      }),
      k.end({
        title: `Want to build with us? ${quiet("Let's talk.")}`,
        lead: [{ text: "Partners, investors and curious minds are all welcome." }],
        action: { label: "Contact us", href: "/contact" },
        link: { text: "For investors", href: "/investors" },
      }),
    ],
  });
}

// ---------------------------------------------------------------------------------------------------------------------------------
// A project's page: the same rows for each, its words from its own site.

type Project = {
  slug: string;
  name: string;
  tagline: string;
  what: Run[];
  introTitle: string;
  intro: Run[];
  features: Item[];
  facts: Item[];
  highlights: string[];
  highlightsUnder: string;
  site: string;
  visit: string;
  window: ReturnType<typeof FLOW_BRIEFING>;
  questions: { q: string; a: Run[] }[];
  seo: { title: string; description: string };
};

function project(k: LabsKit, p: Project) {
  return labsPage({
    title: p.name,
    slug: p.slug,
    seo: p.seo,
    rows: [
      k.hero({
        title: `${p.name}. ${quiet(p.tagline)}`,
        lead: p.what,
        action: { label: p.visit, href: p.site },
        link: { text: "All our projects", href: "/projects" },
      }),
      k.stage([k.win({ ...p.window, frame: "window" })], { className: "kl-peek" }),
      k.list({ title: p.introTitle, under: p.intro, items: p.features }),
      k.band({ title: `Quick facts. ${quiet(`${p.name} at a glance.`)}`, under: [{ text: "Everything in one place, with AI working across it." }], facts: p.facts }),
      k.list({
        title: `Feature highlights. ${quiet("A few of many.")}`,
        under: [{ text: p.highlightsUnder }],
        blocks: [k.lines(p.highlights.map((text) => ({ icon: "check", text })))],
      }),
      k.questions({ title: `Questions. ${quiet("Answered.")}`, items: p.questions }),
      k.end({
        title: `${p.name} is live. ${quiet("Have a look.")}`,
        lead: [{ text: `${p.tagline}.` }],
        action: { label: p.visit, href: p.site },
        link: { text: "All our projects", href: "/projects" },
      }),
    ],
  });
}

const FLOW: Project = {
  slug: "projects/flow",
  name: "Kaizena Flow",
  tagline: "Online sales and brand awareness made easy with AI",
  what: [
    { text: "Sell online, answer customers, send invoices and win deals in one place.", bold: true },
    { text: " An AI manager works across all of it, and asks before anything that matters." },
  ],
  introTitle: `Why we built Flow. ${quiet("AI-native from the start.")}`,
  intro: [
    { text: "Kaizena Flow came out of KaizenaLabs as an AI-native alternative to platforms like Shopify and WooCommerce:", bold: true },
    { text: " built around an AI manager from day one, rather than adding one later." },
  ],
  features: [
    {
      icon: "bot",
      name: "An AI manager",
      line: "It answers customers, sends invoices and follows up deals while you're away, then gives you a morning briefing and waits for your yes on what matters.",
    },
    {
      icon: "store",
      name: "Everything in one place",
      line: "Products, subscriptions, bookings and appointments, with checkout, shipping and VAT; a support desk for email and chat; email marketing and social media; deals, contracts and projects.",
    },
    {
      icon: "globe",
      name: "Made for Europe",
      line: "Every EU country and Norway, each with its own currency, prices and VAT, with OSS and IOSS taken care of.",
    },
  ],
  facts: [
    { icon: "store", name: "Online store and business platform", line: "What it is" },
    { icon: "globe", name: "The EU and Norway", line: "Where it sells" },
    { icon: "briefcase", name: "Startups and businesses", line: "Made for" },
    { icon: "wallet", name: "14 days free", line: "To try it" },
  ],
  highlights: [
    "A store made from a description",
    "Products, subscriptions, bookings and appointments",
    "A support desk for email and chat, with AI",
    "Email automation and social media",
    "Deals, contracts and projects",
    "VAT, OSS and IOSS across Europe",
  ],
  highlightsUnder: "Every part works on its own, and each one makes the others smarter.",
  site: FLOW_SITE,
  visit: "Visit Kaizena Flow",
  window: FLOW_BRIEFING({ side: true }),
  questions: [
    {
      q: "What does it cost?",
      a: [{ text: "The plans and their prices are on Kaizena Flow's site.", bold: true }, { text: " See " }, { text: "Kaizena Flow's plans", href: `${FLOW_SITE}/pricing` }, { text: "." }],
    },
    {
      q: "Where can I try it?",
      a: [{ text: "On Kaizena Flow's site, free for 14 days.", bold: true }, { text: " " }, { text: "Get started with Kaizena Flow", href: `${FLOW_SITE}/sign-up` }, { text: "." }],
    },
    {
      q: "Who makes Kaizena Flow?",
      a: [{ text: "KaizenaLabs, in Oslo, Norway.", bold: true }, { text: " We run our own sites on it, this one included." }],
    },
  ],
  seo: {
    title: "Kaizena Flow: online sales and branding made easy with AI",
    description: "Sell online, answer customers, send invoices and win deals in one place, with an AI manager that asks before anything that matters.",
  },
};

const LIFE: Project = {
  slug: "projects/life",
  name: "Kaizena Life",
  tagline: "One place for all your stuff",
  what: [
    { text: "One place for all your stuff, made effortless by your personal AI assistant.", bold: true },
    { text: " Today and the calendar, tasks, the family, shopping, money and training, in one app in your browser on any device." },
  ],
  introTitle: `How Life was born. ${quiet("Out of necessity.")}`,
  intro: [
    { text: "The Life project started out of necessity for the founder of KaizenaLabs, André Giaever.", bold: true },
    {
      text: " Juggling several lines of work, a large training volume, everyday logistics and many email and social media accounts, he badly needed something to structure, simplify and automate large parts of his life. The Life project was born.",
    },
  ],
  features: [
    {
      icon: "bot",
      name: "Your own AI assistant",
      line: "It plans your day with a morning briefing and asks before it sends, posts, spends or deletes. You can read what it remembers, and turn its memory off.",
    },
    {
      icon: "plug",
      name: "Connect what you use",
      line: "Google, Strava, COROS, Spotify, YouTube, X, LinkedIn and Meta, gathered in one place, with the boring parts automated.",
    },
    {
      icon: "usersRound",
      name: "Made for families",
      line: "Share the calendar and the shopping list, put Today on a wall display, and give children a PIN of their own.",
    },
  ],
  facts: [
    { icon: "globe", name: "Any device", line: "In your browser" },
    { icon: "calendarDays", name: "Everyday life", line: "Category" },
    { icon: "users", name: "People and families", line: "Made for" },
    { icon: "wallet", name: "Free and Plus", line: "Plans" },
  ],
  highlights: [
    "Today and the calendar, with a morning briefing",
    "Tasks, projects and a shared shopping list",
    "Money, without connecting your bank (Plus)",
    "Training, with Strava (Plus)",
    "A family wall display, and PINs for children",
    "A community to share with others",
  ],
  highlightsUnder: "Use the parts you need and hide the rest.",
  site: LIFE_SITE,
  visit: "Try Kaizena Life",
  window: LIFE_TODAY({ side: true }),
  questions: [
    {
      q: "What does it cost, and is there a free option?",
      a: [
        { text: "You can start for free.", bold: true },
        { text: " Plus adds money and training, and you get 14 days of everything with no card. See " },
        { text: "Kaizena Life's plans", href: `${LIFE_SITE}/plans` },
        { text: "." },
      ],
    },
    {
      q: "Where can I try the app?",
      a: [{ text: "In your browser, on any device.", bold: true }, { text: " " }, { text: "Start with Kaizena Life", href: `${LIFE_SITE}/sign-up` }, { text: "." }],
    },
  ],
  seo: {
    title: "Kaizena Life: one place for all your stuff, with AI",
    description: "One place for all your stuff, made effortless by your personal AI assistant: calendar, tasks, family, money and training. By KaizenaLabs.",
  },
};

// ---------------------------------------------------------------------------------------------------------------------------------
// About the lab, with the team.

function theLab(k: LabsKit) {
  return labsPage({
    title: "About the lab",
    slug: "the-lab",
    seo: { title: "About KaizenaLabs: an AI lab in Oslo, Norway", description: "KaizenaLabs is an independent AI lab in Oslo, Norway: people and AI agents building products of their own, one small step at a time." },
    rows: [
      k.hero({
        title: `About the lab. ${quiet("Independent and Norwegian-based.")}`,
        lead: [{ text: "KaizenaLabs is an AI lab in Oslo, Norway,", bold: true }, { text: " where people and AI agents build products side by side." }],
        action: { label: "See our projects", href: "/projects" },
        link: { text: "For investors", href: "/investors" },
      }),
      k.list({
        title: `KaizenaLabs. ${quiet("A lab of people and AI agents.")}`,
        under: [{ text: "Who we are, why we exist, what we do and where we're headed." }],
        items: [
          {
            icon: "users",
            name: "Who we are",
            line: "An independent AI lab in Oslo, Norway. By \"we\" we mean a team of people and AI agents alike, working side by side.",
          },
          {
            icon: "heart",
            name: "Why we exist",
            line: "We're bullish on what AI can do for companies and people alike. Our mission is to use AI to enhance the capabilities and livelihood of everyone.",
          },
          {
            icon: "wrench",
            name: "What we do",
            line: "We build products of our own on one agentic AI engine: Kaizena Flow for businesses, Kaizena Life for everyday life. And we keep experimenting in the lab to find the next one.",
          },
          {
            icon: "rocket",
            name: "Where we're headed",
            line: "Towards a world where AI takes care of the busywork and people get on with what matters to them. Every product we make is a step there, and each one makes the next one better.",
          },
        ],
      }),
      k.band({
        htmlId: "team",
        title: `The team. ${quiet("People and AI agents.")}`,
        under: [{ text: "A small team that does the work of a large one." }],
        facts: [
          { icon: "user", name: "André Giaever", line: "Founder. He started Kaizena Life to bring order to his own busy life, and KaizenaLabs to build what comes next." },
          { icon: "bot", name: "Our AI agents", line: "They write, test and release much of our software, and keep it running around the clock." },
          { icon: "messageCircle", name: "You?", line: "We're always glad to hear from people who want to build with us.", href: "/contact", link: "Get in touch" },
        ],
      }),
      k.list({
        title: `How we work. ${quiet("Kaizen, every day.")}`,
        under: [{ text: "Kaizen is Japanese for continuous improvement.", bold: true }, { text: " It's in our name, and it's how we work." }],
        items: HOW,
        after: [week(k)],
      }),
      k.end({
        title: `Building what comes next. ${quiet("Come along.")}`,
        lead: [{ text: "Investors, partners and curious minds: we'd love to hear from you." }],
        action: { label: "Contact us", href: "/contact" },
        link: { text: "For investors", href: "/investors" },
      }),
    ],
  });
}

// ---------------------------------------------------------------------------------------------------------------------------------
// For investors: the opportunity, what is built, how it is built (the owner: no customers yet, so the possibilities, not traction).

function investors(k: LabsKit) {
  return labsPage({
    title: "Investors",
    slug: "investors",
    seo: {
      title: "Invest in KaizenaLabs: AI that does the work",
      description: "KaizenaLabs builds products on its own agentic AI engine. Kaizena Flow and Kaizena Life are live, and each new product starts where they left off.",
    },
    rows: [
      k.hero({
        title: `AI that does the work. ${quiet("Invest in what we build next.")}`,
        lead: [
          { text: "KaizenaLabs builds products on its own agentic AI engine.", bold: true },
          { text: " Two are live, and each new one starts where they left off." },
        ],
        action: { label: "Talk to us", href: "/contact" },
        link: { text: "Email us about investing", href: INVEST_MAIL },
      }),
      k.stack({
        title: `One engine. ${quiet("Many products.")}`,
        products: [
          { icon: "shoppingBag", name: "Kaizena Flow", line: "For businesses: sell, support, market and invoice, with an AI manager.", href: "/projects/flow", link: "About Kaizena Flow" },
          { icon: "calendarDays", name: "Kaizena Life", line: "For people and families: plan, share and keep track, with a personal assistant.", href: "/projects/life", link: "About Kaizena Life" },
          { icon: "sparkles", name: "What comes next", line: "The next product starts from the same engine, where these two left off.", next: true },
        ],
        engine: {
          name: "Our agentic AI engine",
          line: "One way of working, shared by every product: the assistant works through the product's own tools, does the work, and asks before anything that matters.",
        },
      }),
      k.list({
        title: `The opportunity. ${quiet("Why now.")}`,
        under: [
          { text: "Software is moving from tools people operate to assistants that do the work.", bold: true },
          { text: " We build for that shift from the ground up." },
        ],
        items: [
          {
            icon: "bot",
            name: "AI that does the work",
            line: "Our products don't add AI to old screens. An assistant does the work across everything, and asks before anything that matters.",
          },
          {
            icon: "sparkles",
            name: "One engine, many products",
            line: "Each new product starts from the same agentic AI engine. Kaizena Flow's AI manager was modelled on Kaizena Life's assistant: what one learns, the next one starts with.",
          },
          {
            icon: "briefcase",
            name: "Two big everyday markets",
            line: "Kaizena Flow is for businesses that sell online; Kaizena Life is for people and families. Between them they cover work and life.",
          },
          {
            icon: "globe",
            name: "Built in Europe, for Europe",
            line: "Every EU country and Norway, each with its own currency, prices and VAT, and data processing kept in the EU from the first line of code.",
          },
        ],
      }),
      k.band({
        title: `What's built. ${quiet("Live today.")}`,
        under: [{ text: "Not a plan on paper: products anyone can sign up to and use now." }],
        facts: [
          { icon: "shoppingBag", name: "Kaizena Flow", line: "Store, support desk, marketing, deals, projects and invoicing, with an AI manager.", href: "/projects/flow", link: "About Kaizena Flow" },
          { icon: "calendarDays", name: "Kaizena Life", line: "Calendar, tasks, family, money and training, with a personal AI assistant.", href: "/projects/life", link: "About Kaizena Life" },
          { icon: "rotateCcw", name: "63 releases", line: "Kaizena Flow went to production 63 times in one week, 2 to 8 December 2026." },
          { icon: "users", name: "One sign-in", line: "Flow and Life work together, and their assistants hand tasks to each other." },
        ],
      }),
      k.list({
        title: `How we build. ${quiet("Fast, and with care.")}`,
        under: [{ text: "A small team of people and AI agents,", bold: true }, { text: " shipping small improvements every day." }],
        items: HOW,
        after: [week(k)],
      }),
      k.questions({
        title: `Questions. ${quiet("Answered.")}`,
        items: [
          {
            q: "How do I start a conversation?",
            a: [
              { text: "Send us a message.", bold: true },
              { text: " Choose Investing on our " },
              { text: "contact page", href: "/contact" },
              { text: ", or write to " },
              { text: EMAIL, href: INVEST_MAIL },
              { text: "." },
            ],
          },
          {
            q: "Where is the company based?",
            a: [{ text: "In Oslo, Norway.", bold: true }, { text: " Our products run in Dublin, beside their data on servers in Ireland." }],
          },
          {
            q: "Can I try the products?",
            a: [
              { text: "Yes, both are open to everyone.", bold: true },
              { text: " " },
              { text: "Kaizena Flow", href: `${FLOW_SITE}/sign-up` },
              { text: " is free for 14 days, and " },
              { text: "Kaizena Life", href: `${LIFE_SITE}/sign-up` },
              { text: " starts free." },
            ],
          },
          {
            q: "What comes next?",
            a: [
              { text: "More products from the same engine.", bold: true },
              { text: " We share what we build on our " },
              { text: "news", href: "/blog" },
              { text: " as it happens." },
            ],
          },
        ],
      }),
      k.end({
        title: `Let's talk. ${quiet("About what comes next.")}`,
        lead: [{ text: "We'd love to hear from investors who share our view of what AI can do for everyone." }],
        action: { label: "Talk to us", href: "/contact" },
        link: { text: "Read our news", href: "/blog" },
      }),
    ],
  });
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The news: the store's blog page (the `blog` role, drawn at `/blog`), the blog's stories under a short hero.

function news(k: LabsKit) {
  return labsPage({
    title: "News",
    slug: "news",
    seo: { title: "News from KaizenaLabs", description: "What we're building at KaizenaLabs, what we've released and what we've learned along the way." },
    rows: [
      k.hero({
        title: `News. ${quiet("From the lab.")}`,
        lead: [{ text: "What we're building, what we've released", bold: true }, { text: " and what we've learned along the way." }],
        action: null,
        link: { text: "Get the news by email", href: NEWSLETTER },
      }),
      k.news({ blog: BLOG, empty: "The first story is on its way." }),
    ],
  });
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Contact: the message form beside the other ways to reach the lab.

/** The contact form (commerce.forms, kind message), as the admin's form editor would save it (`formDraftSchema`). */
export const contactForm = () => {
  const w = (text: string) => ({ text, byLocale: { "nb-NO": inLanguage("nb-NO", "pages", text) } });
  return {
    kind: "message" as const,
    name: "Contact",
    questions: [
      { id: "name", kind: "name" as const, label: w("Your name"), required: true, width: "half" as const },
      { id: "email", kind: "email" as const, label: w("Your email"), required: true, width: "half" as const },
      {
        id: "topic",
        kind: "select" as const,
        label: w("What is it about?"),
        required: true,
        options: [w("Investing"), w("Partnering"), w("Press"), w("Our products"), w("Something else")],
      },
      { id: "message", kind: "textarea" as const, label: w("Your message"), required: true },
    ],
    words: { submit: w("Send message"), success: w("Thank you. Your message is on its way to us.") },
    delivery: { recipients: [EMAIL], subject: "A message from kaizenalabs.com" },
    signup: null,
    keepMonths: 24,
  };
};

function contact(k: LabsKit) {
  const { id, named, words, smallLink, headline } = k;
  const way = (icon: string, name: string, line: string, link?: { text: string; href: string }, first = false) => [
    { ...named(icon, name), border: { style: "solid", color: SEAM, width: { top: first ? 0 : 1, left: 0, right: 0, bottom: 0 } }, style: pad(first ? 0 : 24, 0, 0) },
    words([{ text: line }], { size: 16, extra: { style: margin(-6, 0, 0, 0) } }),
    ...(link ? [smallLink(link.text, link.href)] : []),
  ];
  return labsPage({
    title: "Contact",
    slug: "contact",
    seo: { title: "Contact KaizenaLabs", description: "Investing, partnering, press or a question about our products: send KaizenaLabs a message, or write to us by email." },
    rows: [
      k.hero({
        title: `Contact us. ${quiet("We'd love to hear from you.")}`,
        lead: [{ text: "Investing, partnering, press or a question:", bold: true }, { text: " send us a message here, or write to us by email." }],
        action: null,
      }),
      {
        id: id(),
        type: "row",
        layout: "2",
        gap: 64,
        contentMax: 1200,
        style: pad(16, 24, 120),
        background: { type: "color", color: INK },
        at: { md: { gap: 40 }, sm: { gap: 48, contentMax: 440, style: pad(8, 20, 72) } },
        columns: [
          {
            id: id(),
            width: 58,
            className: "kl-form",
            radius: 20,
            background: { type: "color", color: GRAPHITE },
            border: { style: "solid", color: SEAM, width: { top: 1, left: 1, right: 1, bottom: 1 } },
            style: pad(40, 40, 40),
            at: { sm: { style: pad(24, 20, 24) } },
            blocks: [
              headline(`Send a message. ${quiet("It comes straight to us.")}`, { size: 30 }),
              {
                id: id(),
                type: "form",
                formId: CONTACT_FORM,
                button: { variant: "filled", size: "lg", shape: "pill" },
                style: margin(16, 0, 0, 0),
                typography: { label: { color: PAPER, size: px(15), weight: 500 }, input: { size: px(16) }, message: { color: PAPER, size: px(17) } },
              },
            ],
          },
          {
            id: id(),
            width: 42,
            style: pad(8, 0, 0),
            blocks: [
              ...way("mail", "By email", `Write to ${EMAIL}, about anything.`, { text: `Email ${EMAIL}`, href: `mailto:${EMAIL}` }, true),
              ...way("mapPin", "Where we are", "Ekebergveien 255b, 1166 Oslo, Norway."),
              ...way("circleHelp", "Using Flow or Life?", "Each product has its own help and support, inside the app and on its site.", { text: "Kaizena Flow", href: FLOW_SITE }),
              smallLink("Kaizena Life", LIFE_SITE),
            ],
          },
        ],
      },
    ],
  });
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The first story on the news (an article of the store's first blog, at /blog/{slug}; its date is the day it is published).

function firstStory(k: LabsKit) {
  const page = labsPage({
    title: "Two products, one engine: what we've made so far",
    slug: "two-products-one-engine",
    seo: {
      title: "Two products, one engine: what we've made so far",
      description: "Kaizena Flow and Kaizena Life are live. How we build them, why both run on one engine of our own, and what comes next at KaizenaLabs.",
    },
    rows: [
      k.prose([
        {
          p: [
            { text: "KaizenaLabs has a new site, and it's a good moment to say what we have made so far,", bold: true },
            { text: " how we make it, and where we're going." },
          ],
        },
        { h: "Two products, live" },
        {
          p: [
            {
              text: "Kaizena Flow is for businesses. It puts an online store, a support desk, email marketing, social media, deals, projects and invoicing in one place, with an AI manager that works across all of it and asks before anything that matters. It sells in every EU country and Norway, each with its own currency, prices and VAT.",
            },
          ],
        },
        {
          p: [
            {
              text: "Kaizena Life is for everyday life. Today and the calendar, tasks, the family, the shopping list, money and training share one app, with a personal assistant that plans the day and asks before it sends, posts, spends or deletes. Life started as our founder's own answer to a busy life; now anyone can start for free.",
            },
          ],
        },
        { h: "One engine under both" },
        {
          p: [
            {
              text: "Both products run on the same agentic AI engine of our own. Kaizena Flow's AI manager was modelled on the assistant in Kaizena Life, and the two now share one sign-in, with assistants that hand tasks to each other. Each new product starts from the same engine, so it begins where the last one left off.",
            },
          ],
        },
        { h: "People and AI agents, side by side" },
        {
          p: [
            {
              text: "Our team is people and AI agents. The agents write, test and release much of our software; people choose what we build, and why. Kaizen is Japanese for continuous improvement, and it's how we work: in one week of December 2026, Kaizena Flow went to production 63 times.",
            },
          ],
        },
        { h: "What comes next" },
        {
          p: [
            {
              text: "More products from the same engine, made with the same care for privacy: our products run in Dublin, beside their data on servers in Ireland, and keep data processing in the EU. We'll share what we build here as it happens. If you'd like to talk, about investing, partnering or anything else, ",
            },
            { text: "send us a message", href: "/contact" },
            { text: "." },
          ],
        },
      ]),
    ],
  });
  return { ...page, excerpt: "Kaizena Flow and Kaizena Life are live. How we build them, why both run on one engine of our own, and what comes next.", blogId: BLOG };
}

// ---------------------------------------------------------------------------------------------------------------------------------

// Each page in English with its Norwegian (labs.ts, *The site in Norwegian*).
export const homePage = () => translated(home(labsSite("home")), "pages");
export const projectsPage = () => translated(projects(labsSite("projects")), "pages");
export const flowPage = () => translated(project(labsSite("projects/flow"), FLOW), "pages");
export const lifePage = () => translated(project(labsSite("projects/life"), LIFE), "pages");
export const theLabPage = () => translated(theLab(labsSite("the-lab")), "pages");
export const investorsPage = () => translated(investors(labsSite("investors")), "pages");
export const newsPage = () => translated(news(labsSite("news")), "pages");
export const contactPage = () => translated(contact(labsSite("contact")), "pages");
export const firstStoryPage = () => translated(firstStory(labsSite("article-two-products-one-engine")), "pages");

labsChecks("home", homePage, { same: ["Kaizena Flow", "Kaizena Life"] });
labsChecks("projects", projectsPage, { same: ["Kaizena Flow", "Kaizena Life"] });
labsChecks("projects-flow", flowPage, { same: ["Kaizena Flow"] });
labsChecks("projects-life", lifePage, { same: ["Kaizena Life"] });
labsChecks("the-lab", theLabPage, { same: ["André Giaever"] });
labsChecks("investors", investorsPage, { same: ["Kaizena Flow", "Kaizena Life"] });
labsChecks("news", newsPage);
labsChecks("contact", contactPage);
labsChecks("article-two-products-one-engine", firstStoryPage);

const ALL = () => [homePage(), projectsPage(), flowPage(), lifePage(), theLabPage(), investorsPage(), newsPage(), contactPage(), firstStoryPage()];
const links = (page: unknown) => JSON.stringify(page).match(/"href":"[^"]*"/g)?.map((h) => h.slice(8, -1)) ?? [];

it("links only to the site's own pages, the two projects' sites and the lab's email", () => {
  const pages = ["/", "/projects", "/projects/flow", "/projects/life", "/the-lab", "/investors", "/blog", "/contact", NEWSLETTER];
  for (const page of ALL())
    for (const href of links(page).filter(Boolean)) {
      if (href.startsWith("/") || href.startsWith("#")) expect(pages, href).toContain(href);
      else if (href.startsWith("mailto:")) expect([`mailto:${EMAIL}`, INVEST_MAIL]).toContain(href);
      else expect(href, href).toMatch(/^https:\/\/kaizena(flow|life)\.com(\/(pricing|plans|sign-up))?$/);
    }
});

it("keeps Kaizena Flow's page to Flow: its own site, window and plans, nothing of Kaizena Life", () => {
  const flow = JSON.stringify(flowPage());
  expect(flow).not.toMatch(/kaizenalife\.com|Kaizena Life/);
  expect(flow).toContain('"sideTitle":"Kaizena Flow"');
  const life = JSON.stringify(lifePage());
  expect(life).not.toMatch(/kaizenaflow\.com|Kaizena Flow/);
  expect(life).toContain('"sideTitle":"Kaizena Life"');
});

it("sets both projects' windows on the bench, dark, and the next one as a dashed panel", () => {
  const page = JSON.stringify(homePage());
  expect(page.match(/"type":"appPreview"/g)).toHaveLength(2);
  expect(page).toContain('"style":"dashed"');
  expect(page).not.toMatch(/end-to-end/i);
});

it("claims nothing the products' own sites and code do not: no customers, money or dates the copy would outlive", () => {
  const words = JSON.stringify(ALL());
  // Phase 1's "a global voice by the end of this year", the "9,000 services" no site of ours states, and "your own local models", which
  // Kaizena Flow refuses (only a provider's public address is taken, src/lib/ai-provider.ts).
  expect(words).not.toMatch(/end of this year|9,000|local models|customers love|trusted by|revenue|valuation/i);
  // The one number is dated wherever it stands, and is the week the release chart draws.
  expect(RELEASE_WEEK.reduce((a, b) => a + b)).toBe(63);
  for (const page of ALL()) {
    const text = JSON.stringify(page);
    if (/\b63\b/.test(text)) expect(text, page.slug).toMatch(/December 2026/);
  }
});

it("makes the contact form the form editor would save, sent to the lab's address", () => {
  const parsed = formDraftSchema.safeParse(contactForm());
  expect(parsed.success ? [] : parsed.error.issues).toEqual([]);
  expect(JSON.stringify(contactPage())).toContain(`"formId":"${CONTACT_FORM}"`);
  // For the publish, which makes the form with this id (publish.py).
  const out = path.join(tmpdir(), "kaizena-site-pages");
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, "labs-contact-form.json"), JSON.stringify({ id: CONTACT_FORM, ...contactForm() }));
});

it("lists the blog's stories on the news, and files the first story under it", () => {
  expect(JSON.stringify(newsPage())).toContain(`"source":{"type":"articles","blog":"${BLOG}"}`);
  expect(firstStoryPage()).toMatchObject({ blogId: BLOG, slug: "two-products-one-engine" });
});

it("holds in its Norwegian table only what the pages and the contact form say", () => {
  for (const page of ALL()) expect(page.translations["nb-NO"]).toBeTruthy();
  contactForm();
  const said = linesLooked();
  expect(Object.keys(tableOf("nb-NO", "pages")).filter((line) => !said.has(line))).toEqual([]);
});
