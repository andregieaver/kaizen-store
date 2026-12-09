// Custom extensions (`/custom-extensions`), made again in ink on 9 December 2026 from the approved site map (docs/site-pages/site-map.md, *The
// pages*: "Rewrite, trimmed. What a custom build is, how it is made and tested, what it costs. Touch: a request card moving from *Described*
// to *Live in your admin*"). The live page was 783 words with two *Developers* sections, a list of built-in features that repeated Pricing,
// and no word on cost.
//
// Trimmed to the promise (a need built into Flow itself, not added on), how a request goes, what is often a setting away, and the developer
// half in one line to Integrations. The promise is the owner's own, as published (sitemap/raw/custom-extensions.md: "We build it into Flow",
// "We tell you how we would build it and when", "Nothing unlawful or unsafe for your customers"); the rest is checked in the code, its source
// beside each line. Its one moment is an HTML component: a request card moving along its track from *Described* to *Live in your admin*, where
// it ends as a setting (still, at its end, without motion).
//
// Held back: what a custom build costs and how long it takes. Nothing in the code or docs says (no decision, no price on Platform → Plans),
// and the live page never said: an open question for the owner. Also the built-in feature list (Pricing's and the feature pages'), *thousands
// of tests* (a figure the claims filter would ask a source for), and an app directory from other companies (planned, not built).
import { expect, it } from "vitest";

import { INDIGO, PAPER, SEAM, STONE, GRAPHITE, frameHtml, label, say } from "./batch-b-kit";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet } from "./ink-rows";

const k = inkSite("custom-extensions");
const { L, id } = k;

const hero = () =>
  k.hero({
    title: L(`Need something Flow doesn't do? ${quiet("We build it in.")}`, `Trenger du noe Flow ikke gjør? ${quiet("Vi bygger det inn.")}`),
    lead: [
      // The owner's promise (the live page): built into Kaizena Flow itself.
      { text: L("Describe what your store needs, and we build it into Kaizena Flow itself.", "Beskriv hva butikken din trenger, så bygger vi det inn i selve Kaizena Flow."), bold: true },
      // The full checks on every change (docs/ci-migrations.md: `static`, `integration`, `e2e`).
      { text: L(" It works with your orders, stock and customers, and is tested with every change.", " Det virker med ordrene, lageret og kundene dine, og testes ved hver endring.") },
    ],
    link: { text: L("See what connects today", "Se hva som kan kobles til i dag"), href: "/integrations" },
  });

// The request's track. The need is an illustration (gift wrap is not a feature of Flow today); its steps are how a request goes (below).
const STEPS: [string, string][] = [
  ["Described", "Beskrevet"],
  ["Planned", "Planlagt"],
  ["Tests passing", "Testene består"],
  ["Live in your admin", "I bruk i administrasjonen"],
];

export function requestHtml(): string {
  const n = STEPS.length;
  const css = [
    `.req{max-width:620px;margin:0 auto;background:${GRAPHITE};border:1px solid ${SEAM};border-radius:16px;padding:24px 26px;box-shadow:0 40px 80px -24px rgba(5,6,9,.7)}`,
    ".top{display:flex;align-items:center;justify-content:space-between;gap:12px}",
    `.who{font-size:13px;color:${STONE}}`,
    `.pills{position:relative;height:26px;min-width:190px;text-align:right}`,
    `.pill{position:absolute;right:0;top:0;white-space:nowrap;font-size:12px;font-weight:600;padding:5px 11px;border-radius:999px;border:1px solid ${SEAM};color:${PAPER};opacity:0}`,
    `.pill.last{opacity:1;background:${PAPER};color:#0c0d12;border-color:${PAPER}}`,
    `.need{font-size:21px;line-height:1.35;margin:16px 0 22px}`,
    `.track{position:relative;display:grid;grid-template-columns:repeat(${n},1fr);gap:0;margin:0 4px}`,
    `.track:before{content:"";position:absolute;left:12.5%;right:12.5%;top:7px;height:1px;background:${SEAM}}`,
    `.fill{position:absolute;left:12.5%;top:7px;height:1.5px;width:75%;background:${INDIGO};transform-origin:left}`,
    `.st{position:relative;text-align:center;font-size:12.5px;color:${PAPER};line-height:1.3;padding:0 4px}`,
    `.st i{display:block;width:15px;height:15px;border-radius:50%;margin:0 auto 10px;background:${INDIGO};border:1px solid ${INDIGO}}`,
    `.set{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:24px;padding:14px 16px;border:1px solid ${SEAM};border-radius:10px;background:#101117}`,
    `.set b{font-weight:600;font-size:14px;color:${PAPER};display:block}.set small{font-size:12.5px;color:${STONE}}`,
    `.tog{flex:none;width:38px;height:22px;border-radius:999px;background:${PAPER};position:relative}.tog:after{content:"";position:absolute;top:3px;left:19px;width:16px;height:16px;border-radius:50%;background:#0c0d12}`,
    "@media (max-width:520px){.req{padding:18px}.need{font-size:18px}.st{font-size:11px}.pills{min-width:150px}}",
    "@media (prefers-reduced-motion:no-preference){",
    `.ready .fill{transform:scaleX(0)}.ready .st:not(:nth-child(2)) i{background:${GRAPHITE};border-color:#4a4d5c}.ready .st:not(:nth-child(2)){color:${STONE}}`,
    ".ready .pill.last{opacity:0}.ready .pill.p0{opacity:1}.ready .set{opacity:0;transform:translateY(8px)}",
    // Step by step: the line fills, each dot lights, the pill says where the request is, and the setting arrives.
    `.go .fill{transition:transform 4.2s cubic-bezier(.4,0,.3,1) .6s;transform:scaleX(1)}`,
    ...STEPS.slice(1).map(
      (_, i) =>
        `.go .st:nth-child(${i + 3}) i{transition:background .3s ease ${(0.6 + (i + 1) * 1.4).toFixed(1)}s,border-color .3s ease ${(0.6 + (i + 1) * 1.4).toFixed(1)}s;background:${INDIGO};border-color:${INDIGO}}` +
        `.go .st:nth-child(${i + 3}){transition:color .3s ease ${(0.6 + (i + 1) * 1.4).toFixed(1)}s;color:${PAPER}}`,
    ),
    ...STEPS.map((_, i) => {
      const at = 0.6 + i * 1.4;
      return i < n - 1
        ? `.go .pill.p${i}{animation:pill${i} ${(at + 1.4).toFixed(1)}s steps(1) both}@keyframes pill${i}{0%{opacity:${i === 0 ? 1 : 0}}${((at / (at + 1.4)) * 100).toFixed(0)}%{opacity:1}100%{opacity:0}}`
        : `.go .pill.last{transition:opacity .3s ease ${at.toFixed(1)}s;opacity:1}`;
    }),
    `.go .set{transition:opacity .5s ease ${(0.6 + (n - 1) * 1.4 + 0.4).toFixed(1)}s,transform .5s ease ${(0.6 + (n - 1) * 1.4 + 0.4).toFixed(1)}s;opacity:1;transform:none}}`,
  ].join("");
  const pills = STEPS.map(([en, nb], i) => say(en, nb, i === n - 1 ? "pill last" : `pill p${i}`)).join("");
  const steps = STEPS.map(([en, nb]) => `<div class="st"><i></i>${say(en, nb)}</div>`).join("");
  const body =
    `<div class="req" ${label(
      "A request for Kaizena Flow, gift wrap with a card message at checkout, moving from Described to Planned, Tests passing and Live in your admin, where it is a setting switched on.",
      "En forespørsel til Kaizena Flow, gaveinnpakning med kort i kassen, som går fra Beskrevet til Planlagt, Testene består og I bruk i administrasjonen, der den er en innstilling som er slått på.",
    )}>` +
    `<div class="top">${say("Your request", "Forespørselen din", "who")}<div class="pills">${pills}</div></div>` +
    `<div class="need d">${say("“Let customers add gift wrap and a card message at checkout.”", "«La kundene legge til gaveinnpakning og en hilsen på kort i kassen.»")}</div>` +
    `<div class="track"><span class="fill"></span>${steps}</div>` +
    `<div class="set"><div>${say("Gift wrap at checkout", "Gaveinnpakning i kassen", "", "b")}${say("Settings, Checkout", "Innstillinger, Kasse", "", "small")}</div><span class="tog" aria-hidden="true"></span></div></div>`;
  return frameHtml(css, body);
}

const stage = () =>
  k.stage(
    [
      {
        id: id(),
        type: "html",
        title: L("A request moving from Described to Live in your admin", "En forespørsel som går fra Beskrevet til I bruk i administrasjonen"),
        html: requestHtml(),
      },
    ],
    { className: "kf-request" },
  );

const how = () =>
  k.list({
    title: L(`How a request goes. ${quiet("From your words to your admin.")}`, `Slik går en forespørsel. ${quiet("Fra dine ord til administrasjonen.")}`),
    under: [
      { text: L("Built in, not added on.", "Bygget inn, ikke lagt på."), bold: true },
      { text: L(" Nothing to install, nothing extra to sign in to.", " Ingenting å installere, ingenting ekstra å logge inn på.") },
    ],
    items: [
      // `contact_kaizen_support` (src/lib/owner-tools.ts, *Ask Kaizena Flow support*), kept for the owner's yes (NEVER_AUTOMATIC).
      {
        icon: "messageCircle",
        name: L("Described", "Beskrevet"),
        line: L("Tell us in your own words, or ask the AI manager to send it to us when you say yes.", "Fortell oss med dine egne ord, eller be KI-sjefen sende det til oss når du sier ja."),
      },
      // The owner's promise (the live page): how and when, before the work starts.
      {
        icon: "clipboardList",
        name: L("Planned", "Planlagt"),
        line: L("We tell you how we would build it and when, before any work starts.", "Vi forteller deg hvordan vi ville bygget det, og når, før arbeidet starter."),
      },
      // CI on every change (docs/ci-migrations.md: the `static`, `integration` and `e2e` jobs); every screen for Homer and Lisa (CLAUDE.md).
      {
        icon: "shieldCheck",
        name: L("Tests passing", "Testene består"),
        line: L(
          "It is built into Flow's own code, simple by default with every setting one step away, and tested with every change to Flow.",
          "Det bygges inn i Flows egen kode, enkelt som standard med hver innstilling ett steg unna, og testes ved hver endring i Flow.",
        ),
      },
      // The owner's promise (the live page): in the admin like everything else, kept up to date with Flow.
      {
        icon: "circleCheck",
        name: L("Live in your admin", "I bruk i administrasjonen"),
        line: L("It arrives in your admin like everything else, and we keep it up to date with Flow.", "Det kommer i administrasjonen som alt annet, og vi holder det oppdatert med Flow."),
      },
    ],
  });

const already = () =>
  k.band({
    title: L(`Before you ask. ${quiet("It may be a setting away.")}`, `Før du spør. ${quiet("Det kan være en innstilling unna.")}`),
    under: [
      { text: L("Many needs are already there, without code.", "Mye finnes allerede, uten kode."), bold: true },
      // D355, D354, D362 (the APIs and signed events) and D439 (AI assistants): the Integrations page.
      { text: L(" Your developer can also connect your own systems to Flow.", " Utvikleren din kan også koble deres egne systemer til Flow.") },
    ],
    facts: [
      // D356: when something happens or on a schedule; ACTION_KINDS.
      { icon: "activity", name: L("Workflows", "Arbeidsflyter"), line: L("When an order comes in, tag it, tell your team or post to Slack.", "Når en ordre kommer inn: merk den, si fra til teamet eller post i Slack.") },
      // D118: a store's own groups of fields on products, pages and customers.
      { icon: "listChecks", name: L("Your own fields", "Dine egne felt"), line: L("Fields of your own on products, pages and customers.", "Egne felt på produkter, sider og kunder.") },
      // D718: order rules folded into workflows, `hold_order` on a paid order.
      { icon: "lock", name: L("Order rules", "Ordreregler"), line: L("Hold an order you cannot send until someone has looked at it.", "Hold igjen en ordre du ikke kan sende, til noen har sett på den.") },
      // D355, D354, D362: the Admin API, signed events, the storefront API.
      {
        icon: "plug",
        name: L("For developers", "For utviklere"),
        line: L("An Admin API, signed events and a storefront API.", "Et Admin-API, signerte hendelser og et butikk-API."),
        href: "/integrations",
        link: L("See integrations", "Se integrasjoner"),
      },
    ],
  });

const works = () =>
  k.worksWith({
    pairs: [
      // The directory of what connects today (integrations.test.ts).
      {
        icon: "plug",
        name: L("Integrations", "Integrasjoner"),
        line: L("What connects today, and how: built in, through Zapier, or coming.", "Hva som kan kobles til i dag, og hvordan: innebygd, gjennom Zapier eller kommer."),
        href: "/integrations",
        link: L("See integrations", "Se integrasjoner"),
      },
      // D43, D306: pages built by dragging, your own CSS.
      {
        icon: "paintbrush",
        name: L("Page builder", "Sidebygger"),
        line: L("A look of your own needs no build: drag your pages together and add your own CSS.", "Et eget utseende trenger ingen bygging: dra sidene sammen og legg til din egen CSS."),
        href: "/page-builder",
        link: L("See the page builder", "Se sidebyggeren"),
      },
    ],
    // `contact_kaizen_support`: writing to Kaizena Flow support, on the owner's yes.
    ai: L("Describe the need to it, and it writes to us for you when you say yes.", "Beskriv behovet for den, så skriver den til oss for deg når du sier ja."),
  });

const questions = () =>
  k.questions({
    items: [
      {
        q: L("Is there anything you will not build?", "Er det noe dere ikke bygger?"),
        a: [
          { text: L("A few things.", "Noen få ting."), bold: true },
          // The owner's own answer (the live page).
          {
            text: L(" Nothing unlawful or unsafe for your customers, and we tell you when something is better done another way.", " Ingenting ulovlig eller utrygt for kundene dine, og vi sier fra når noe er bedre gjort på en annen måte."),
          },
        ],
      },
      {
        q: L("What happens when Flow is updated?", "Hva skjer når Flow oppdateres?"),
        a: [
          { text: L("Nothing for you to do.", "Ingenting du må gjøre."), bold: true },
          // It is part of Flow's code, so the same checks run on it with every change (docs/ci-migrations.md).
          { text: L(" What we build is part of Flow, so the same tests run on it with every change.", " Det vi bygger, er en del av Flow, så de samme testene kjører på det ved hver endring.") },
        ],
      },
      {
        q: L("Can my developer change Flow's own code?", "Kan utvikleren min endre Flows egen kode?"),
        a: [
          { text: L("No, but they can connect to it.", "Nei, men de kan koble seg til den."), bold: true },
          // D355, D354, D922 and D923 (an app of the owner's own).
          { text: L(" They work through the Admin API, signed events and apps of your own, and we build what needs to be inside Flow.", " De jobber gjennom Admin-API-et, signerte hendelser og egne apper, og vi bygger det som må ligge inne i Flow.") },
        ],
      },
    ],
  });

const end = () =>
  k.end({
    title: L("Tell us what your store needs.", "Fortell oss hva butikken din trenger."),
    lead: [
      { text: L("Start your store, and ask for what it is missing.", "Start butikken, og be om det den mangler."), bold: true },
      // TRIAL_DAYS (D359, D420): 14.
      { text: L(" Flow is free for 14 days.", " Flow er gratis i 14 dager.") },
    ],
  });

export const PAGE_CSS = inkCss();

function build() {
  return inkPageDoc({
    title: L("Custom extensions", "Egne utvidelser"),
    slug: "custom-extensions",
    seo: {
      title: L("Custom extensions: Kaizena Flow", "Egne utvidelser: Kaizena Flow"),
      description: L(
        "Need something Flow does not do yet? Describe it, and we build it into Flow itself, tested with every change and kept up to date.",
        "Trenger du noe Flow ikke gjør ennå? Beskriv det, så bygger vi det inn i selve Flow, testet ved hver endring og holdt oppdatert.",
      ),
    },
    rows: [hero(), stage(), how(), already(), works(), questions(), end()],
    css: PAGE_CSS,
  });
}

export const customExtensionsPage = () => k.bilingual(build);

inkChecks("custom-extensions", customExtensionsPage, { sameInNb: 0 });

it("moves the request to Live in your admin only with motion allowed, and ends there without it", () => {
  const html = requestHtml();
  expect(html).toContain("@media (prefers-reduced-motion:no-preference){");
  expect(html).toContain('class="pill last"');
  expect(html.length).toBeLessThan(50_000);
  expect(JSON.stringify(customExtensionsPage())).toContain("kf-stage kf-request");
});
