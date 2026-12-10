// KaizenaLabs' five pages by daylight (phase 1, 10 December 2026; docs/labs-pages/site-map.md): the front page, Projects, a page for each
// project and About the lab, in the siblings' rows (labs.ts) and with the words the live pages had, read from production that day. Only
// what was wrong is mended: spelling, the Flow page's links and pictures that were Kaizena Life's, a question whose answer was cut off
// or empty (both left out until phase 2), and "end-to-end encrypted", which the data is not (it is encrypted and kept in Ireland).
//
// The front page's one memorable touch is the bench (`bench()`): Kaizena Flow and Kaizena Life side by side, each in its own dark window,
// and a dashed panel for what is still in the lab.
import { expect, it } from "vitest";

import {
  FLOW_BRIEFING,
  FLOW_SITE,
  LIFE_SITE,
  LIFE_TODAY,
  labsChecks,
  labsPage,
  labsSite,
  quiet,
  type Exhibit,
  type LabsKit,
  type Run,
} from "./labs";

// ---------------------------------------------------------------------------------------------------------------------------------
// What every page shares.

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
const NEXT = { name: "More to come", line: "New projects are brewing in the lab.", href: "/the-lab", link: "About the lab" };

/** Who, why, what and where: the front page's four parts as they were. */
const about = (k: LabsKit) =>
  k.list({
    title: `KaizenaLabs. ${quiet("A lab of humans and AI agents.")}`,
    under: [{ text: "An AI lab and development agency in Oslo, Norway.", bold: true }],
    items: [
      {
        icon: "users",
        name: "Who we are",
        line: "We're a fast-expanding AI lab and development agency based in Oslo, Norway. By \"we\" we mean a team that is a hybrid of humans and AI agents alike.",
      },
      {
        icon: "heart",
        name: "Why we exist",
        line: "We are bullish on the great opportunities and power AI brings to companies and individuals alike. Our mission is to use it to enhance everyone's capabilities and livelihood.",
      },
      {
        icon: "wrench",
        name: "What we do",
        line: "We create custom, simplified and automated solutions for companies, and act as an advisory partner for selected clients. We also run experiments and test ways to lift everyone's quality of life.",
      },
      {
        icon: "rocket",
        name: "Where we are headed",
        line: "Although a startup, we aim to become a global voice and solutions provider by the end of this year. What the future with AI brings is largely unknown, but we will be an integral part of it.",
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// The front page.

function home(k: LabsKit) {
  return labsPage({
    title: "Home",
    slug: "home",
    seo: {
      title: "KaizenaLabs: the AI lab that makes Flow and Life",
      description: "KaizenaLabs is an AI lab and development agency in Oslo, Norway, and the makers of Kaizena Flow and Kaizena Life.",
    },
    rows: [
      k.hero({
        title: `Brewing the future. ${quiet("With AI.")}`,
        lead: [{ text: "We use AI to fast-forward development", bold: true }, { text: " in creative and meaningful ways." }],
        action: { label: "See our projects", href: "/projects" },
        link: { text: "About the lab", href: "/the-lab" },
      }),
      k.bench({ title: `What we've made. ${quiet("And more to come.")}`, items: EXHIBITS(), next: NEXT }),
      about(k),
      k.questions({
        title: `Questions. ${quiet("Answered.")}`,
        items: [
          {
            q: "How is intellectual property and sensitive data handled in your solutions?",
            a: [{ text: "We take the privacy of your data seriously.", bold: true }, { text: " All data is encrypted and kept on servers in Ireland, in the EU." }],
          },
          {
            q: "Are you able to integrate with other existing systems?",
            a: [
              { text: "Yes, of course.", bold: true },
              { text: " We provide several native integrations, and our integrations with Zapier and Make connect you with more than 9,000 other services." },
            ],
          },
          {
            q: "How do you ensure safe use of AI in your solutions?",
            a: [
              { text: "AI agents in your account are restricted to your data only, and you decide what they may access.", bold: true },
              {
                text: " Using them does mean sending information to the AI provider's servers, but it is not used to train their models, and you can use your own local models instead. The agents share or gather no data with any third party unless you explicitly allow them to.",
              },
            ],
          },
        ],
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
    seo: { title: "Our projects: Kaizena Flow and Kaizena Life", description: "We bring simplicity and automation to your life and workplace: Kaizena Flow and Kaizena Life, made by KaizenaLabs." },
    rows: [
      k.hero({
        title: `Our projects. ${quiet("Made in the lab.")}`,
        lead: [{ text: "We bring simplicity and automation", bold: true }, { text: " to your life and workplace." }],
        action: null,
      }),
      k.bench({ items: EXHIBITS(), next: NEXT }),
    ],
  });
}

// ---------------------------------------------------------------------------------------------------------------------------------
// A project's page: the same rows for each, its words from its live page.

type Project = {
  slug: string;
  name: string;
  tagline: string;
  what: Run[];
  introTitle: string;
  intro: Run[];
  assistant: string;
  facts: { icon: string; name: string; line: string }[];
  highlights: string[];
  highlightsUnder: string;
  site: string;
  visit: string;
  window: ReturnType<typeof FLOW_BRIEFING>;
  questions: { q: string; a: Run[] }[];
  seo: { title: string; description: string };
};

const FEATURES = (assistant: string) => [
  {
    icon: "bot",
    name: assistant,
    line: "The AI assistant is truly your own customisable assistant. It sees everything, can act on your behalf if allowed, and learns your preferences over time.",
  },
  { icon: "plug", name: "Integrate and automate", line: "Email, social media, documents, you name it. Connect it all effortlessly, and automate the boring stuff." },
  {
    icon: "paintbrush",
    name: "Make it personal",
    line: "This app is a tool box. Use what you need and hide the rest. Paint it in your colours and shape your assistant after your preferences.",
  },
];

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
      k.list({ title: p.introTitle, under: p.intro, items: FEATURES(p.assistant) }),
      k.band({ title: `Quick facts. ${quiet(`${p.name} at a glance.`)}`, under: [{ text: "Everything in one place, governed by AI." }], facts: p.facts }),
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
    { text: "An online platform for selling goods and services.", bold: true },
    { text: " A collection of everything an entrepreneur or a business needs to grow and thrive." },
  ],
  introTitle: `Introduction. ${quiet("Why we built Flow.")}`,
  intro: [
    { text: "The Flow project came out of KaizenaLabs as an AI-native alternative to online sales platforms like Shopify and WooCommerce:", bold: true },
    { text: " matching them feature by feature, with no fluff." },
  ],
  assistant: "AI store manager",
  facts: [
    { icon: "store", name: "Online store platform", line: "App type" },
    { icon: "tag", name: "Online store, subscriptions", line: "Category" },
    { icon: "briefcase", name: "Startups and businesses", line: "Made for" },
    { icon: "wallet", name: "Premium", line: "Price" },
  ],
  highlights: ["Multi-site and multi-store support", "Speed and performance", "Built-in customer support with AI", "Deep analytics and tracking", "Full integration with third-party systems"],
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
      a: [{ text: "On Kaizena Flow's site.", bold: true }, { text: " " }, { text: "Get started with Kaizena Flow", href: `${FLOW_SITE}/sign-up` }, { text: "." }],
    },
  ],
  seo: {
    title: "Kaizena Flow: online sales and branding made easy with AI",
    description: "Kaizena Flow is an online platform for selling goods and services: everything an entrepreneur or a business needs to grow and thrive.",
  },
};

const LIFE: Project = {
  slug: "projects/life",
  name: "Kaizena Life",
  tagline: "One place for all your stuff",
  what: [
    { text: "One place for all your stuff, made effortless by your personal AI assistant.", bold: true },
    { text: " An app on any device that gathers your email, contacts, training, nutrition and much more." },
  ],
  introTitle: `Introduction. ${quiet("How Life was born.")}`,
  intro: [
    { text: "The Life project started out of necessity for the founder of KaizenaLabs, André Giaever.", bold: true },
    {
      text: " Juggling several lines of work, a large training volume, everyday logistics and many email and social media accounts, he badly needed something to structure, simplify and automate large parts of his life. The Life project was born.",
    },
  ],
  assistant: "Your own AI assistant",
  facts: [
    { icon: "globe", name: "Web, mobile, desktop", line: "App type" },
    { icon: "tag", name: "Productivity", line: "Category" },
    { icon: "users", name: "Personal and work", line: "Made for" },
    { icon: "wallet", name: "Free and Premium", line: "Price" },
  ],
  highlights: [
    "Integrate all your accounts in one place",
    "Manage your checklists, notes and training",
    "Let your assistant organise and manage your life",
    "Track and improve your habits",
    "Connect with others through the community",
  ],
  highlightsUnder: "Use the parts you need and hide the rest.",
  site: LIFE_SITE,
  visit: "Try Kaizena Life",
  window: LIFE_TODAY({ side: true }),
  questions: [
    {
      q: "What does it cost, and is there a free option?",
      a: [{ text: "There are both free and paid plans.", bold: true }, { text: " See " }, { text: "Kaizena Life's plans", href: `${LIFE_SITE}/plans` }, { text: "." }],
    },
    {
      q: "Where can I try the app?",
      a: [{ text: "In your browser, on any device.", bold: true }, { text: " " }, { text: "Start with Kaizena Life", href: `${LIFE_SITE}/sign-up` }, { text: "." }],
    },
  ],
  seo: {
    title: "Kaizena Life: one place for all your stuff, with AI",
    description: "One place for all your stuff, made effortless by your personal AI assistant. An app by KaizenaLabs.",
  },
};

// ---------------------------------------------------------------------------------------------------------------------------------
// About the lab.

function theLab(k: LabsKit) {
  return labsPage({
    title: "About the lab",
    slug: "the-lab",
    seo: { title: "About KaizenaLabs: an AI lab in Oslo, Norway", description: "KaizenaLabs is an independent AI lab and development agency in Oslo, Norway: a team of humans and AI agents." },
    rows: [
      k.hero({
        title: `About the lab. ${quiet("Independent and Norwegian-based.")}`,
        lead: [{ text: "An AI lab and development agency in Oslo, Norway,", bold: true }, { text: " where the team is a hybrid of humans and AI agents." }],
        action: { label: "See our projects", href: "/projects" },
      }),
      about(k),
    ],
  });
}

// ---------------------------------------------------------------------------------------------------------------------------------

export const homePage = () => home(labsSite("home"));
export const projectsPage = () => projects(labsSite("projects"));
export const flowPage = () => project(labsSite("projects/flow"), FLOW);
export const lifePage = () => project(labsSite("projects/life"), LIFE);
export const theLabPage = () => theLab(labsSite("the-lab"));

labsChecks("home", homePage);
labsChecks("projects", projectsPage);
labsChecks("projects-flow", flowPage);
labsChecks("projects-life", lifePage);
labsChecks("the-lab", theLabPage);

const links = (page: unknown) => JSON.stringify(page).match(/"href":"[^"]*"/g)?.map((h) => h.slice(8, -1)) ?? [];

it("links only to the site's own pages and the two projects' sites", () => {
  const pages = ["/", "/projects", "/projects/flow", "/projects/life", "/the-lab"];
  for (const page of [homePage(), projectsPage(), flowPage(), lifePage(), theLabPage()])
    for (const href of links(page).filter(Boolean)) {
      if (href.startsWith("/")) expect(pages, href).toContain(href);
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
