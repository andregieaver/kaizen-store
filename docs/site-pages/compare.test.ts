// Compare platforms (`/compare`), made again on 9 December 2026 from the approved site map (docs/site-pages/site-map.md, *The pages*:
// "Why Flow, data in the EU, the AI's limits, the method; a card per comparison; one short EU table"). The hub of the four comparisons.
//
// What changed: the live page is 105 words and links to none of the six comparisons (site-map.md, *Thin doors, rich rooms*). The new one
// links down to each of the four that remain (Flow or Shopify, WooCommerce, Wix, Squarespace; BigCommerce and Shopware get no page), puts
// the EU's six rules for every platform in one short table from the same dated evidence as the comparisons (compare-data.ts), and says why
// Flow, where its data is, how far the AI manager goes on its own, and how the comparisons were made. Its one moment: Flow's window of the
// EU's rules, each ticking in turn in the AI manager's Indigo (the page's CSS, never with reduced motion; it reads whole without it).
//
// Held back: BigCommerce and Shopware (no page, site-map.md); any competitor's price (none in the evidence); a line the evidence leaves
// open shows a dash, said as such under the table.
import { expect, it } from "vitest";

import { EU, FIX_URL, FLOW, PLATFORMS, type T } from "./compare-data";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet } from "./ink-rows";
import { INDIGO, INK, MIST, PAPER, px } from "./ink";
import { pad } from "./parts";
import { badLinks, claimsInEveryText, linksOf, sameInNorwegian } from "./switch-parts";

const k = inkSite("compare");
const { L, id } = k;
const t = (pair: T) => L(pair[0], pair[1]);

const hero = () =>
  k.hero({
    title: L(`Kaizena Flow, compared. ${quiet("Where others win too.")}`, `Kaizena Flow, sammenlignet. ${quiet("Også der andre vinner.")}`),
    lead: [
      // compare-data.ts: each platform's own pages, read on 4 and 5 November 2026.
      { text: L("Four platforms, each read on its own help pages, and dated.", "Fire plattformer, hver lest på sine egne hjelpesider, og datert."), bold: true },
      // D157 to D161 (the EU's rules), CLAUDE.md (Dublin), D309 (what always waits).
      {
        text: L(
          " Flow is made for selling in the EU: its rules built in, your data in Dublin, and an AI manager that asks before what matters.",
          " Flow er laget for salg i EU: reglene innebygd, dataene dine i Dublin, og en KI-sjef som spør før det som betyr noe.",
        ),
      },
    ],
    link: { text: L("Try the builder, no account needed", "Prøv sidebyggeren, uten konto"), href: "/admin/try" },
  });

// The six rules, as Flow's checklist (compare-data.ts `FLOW`, each a parity row), and where the store runs. An illustration (D916).
const stage = () =>
  k.stage(
    [
      k.win({
        bar: L("Selling in the EU", "Salg i EU"),
        parts: [
          { kind: "title", title: L("The EU's rules", "EUs regler"), aside: L("Built in", "Innebygd"), asideTone: "accent", asidePill: true },
          {
            kind: "checklist",
            title: L("In every store", "I hver butikk"),
            mark: "box",
            half: true,
            boxed: true,
            divided: true,
            items: [
              { text: L("VAT by the buyer's country, OSS and IOSS", "Mva. etter kjøperens land, OSS og IOSS"), done: true },
              { text: L("Invoices and credit notes in one series", "Fakturaer og kreditnotaer i én serie"), done: true },
              { text: L("The 30-day price on a reduction", "30-dagersprisen ved en reduksjon"), done: true },
              { text: L("A withdrawal button and its 14 days", "En angreknapp og de 14 dagene"), done: true },
              { text: L("Business VAT numbers checked with VIES", "Bedrifters mva.-nummer sjekket med VIES"), done: true },
              { text: L("Product safety details on the page", "Produktsikkerhet på siden"), done: true },
            ],
          },
          {
            kind: "rows",
            icon: "lock",
            title: L("Your store", "Butikken din"),
            half: true,
            boxed: true,
            items: [
              // CLAUDE.md: Supabase eu-west-1 (Ireland) and Vercel dub1 (Dublin).
              { text: L("Database in Dublin, Ireland", "Database i Dublin, Irland"), tone: "success" },
              { text: L("Servers in Dublin, Ireland", "Servere i Dublin, Irland"), tone: "success" },
              // D309, `NEVER_AUTOMATIC` (src/lib/autopilot-autonomy.ts): refund_order, send_broadcast.
              { text: L("Refunds wait for your yes", "Refusjoner venter på ditt ja"), tone: "accent" },
              { text: L("Emails to your whole list wait too", "E-post til hele listen venter også"), tone: "accent" },
            ],
          },
        ],
        alt: L(
          "Kaizena Flow's window of the EU's rules, in every store: VAT with OSS and IOSS, invoices and credit notes, the 30-day price, withdrawal, VIES checks and product safety; the store's database and servers in Dublin.",
          "Kaizena Flows vindu med EUs regler, i hver butikk: mva. med OSS og IOSS, fakturaer og kreditnotaer, 30-dagersprisen, angrerett, VIES-sjekk og produktsikkerhet; butikkens database og servere i Dublin.",
        ),
      }),
    ],
    { className: "kf-eu" },
  );

// A card per comparison (hubs link to every child).
const cards = () =>
  k.band({
    title: L(`Four comparisons. ${quiet("A page each.")}`, `Fire sammenligninger. ${quiet("En side hver.")}`),
    under: [{ text: L("Each with the other platform's wins and ties kept.", "Hver med den andre plattformens seire og uavgjorte beholdt.") }],
    facts: PLATFORMS.map((p) => ({
      icon: "listChecks",
      name: L(`Flow or ${p.name}`, `Flow eller ${p.name}`),
      line: t(p.card),
      href: `/${p.slug}`,
      link: L(`Read Flow or ${p.name}`, `Les Flow eller ${p.name}`),
    })),
  });

// The EU's six rules for every platform, from compare-data.ts (each platform's `short` line, its source with it there).
const euTable = () => ({
  id: id(),
  type: "row",
  layout: "1",
  gap: 28,
  contentMax: 1200,
  style: pad(112, 24, 120),
  background: { type: "color", color: INK },
  at: { sm: { gap: 24, contentMax: 440, style: pad(72, 20, 72) } },
  columns: [
    {
      id: id(),
      blocks: [
        k.headline(L(`The EU's rules, side by side. ${quiet("One short table.")}`, `EUs regler, side om side. ${quiet("Én kort tabell.")}`)),
        k.under([
          { text: L("What each platform's own pages say it takes, read 4 and 5 November 2026.", "Det hver plattforms egne sider sier at det krever, lest 4. og 5. november 2026."), bold: true },
          { text: L(" A dash: its pages said nothing either way, which is not proof it is missing.", " En strek: sidene sa ingenting om det, og det beviser ikke at det mangler.") },
        ]),
        {
          id: id(),
          type: "table",
          rows: [
            [L("What the EU asks", "Det EU krever"), "Kaizena Flow", ...PLATFORMS.map((p) => p.name)],
            ...EU.map((key) => [t(FLOW[key].label), t(FLOW[key].short), ...PLATFORMS.map((p) => (p.cells[key]?.short ? t(p.cells[key]!.short!) : "—"))]),
          ],
          header: true,
          rowHeaders: true,
          mobile: "stack",
          fixedHeader: "never",
          headerColor: PAPER,
          iconColor: INDIGO,
          className: "kf-table",
          typography: { text: { color: MIST, size: px(15), lineHeight: { unit: "", value: 1.5 } } },
        },
      ],
    },
  ],
});

// Why Flow, and how the comparisons were made.
const why = () =>
  k.list({
    title: L(`Why Flow. ${quiet("And how we checked.")}`, `Hvorfor Flow. ${quiet("Og hvordan vi sjekket.")}`),
    under: [{ text: L("What Flow does differently, and what you can hold us to.", "Det Flow gjør annerledes, og det du kan holde oss til.") }],
    items: [
      {
        icon: "lock",
        name: L("Your data in Dublin", "Dataene dine i Dublin"),
        // CLAUDE.md: Supabase eu-west-1 and Vercel dub1.
        line: L("Your store's database and servers are in Dublin, Ireland.", "Butikkens database og servere er i Dublin, Irland."),
        href: "/privacy",
        link: L("Privacy", "Personvern"),
      },
      {
        icon: "sparkles",
        name: L("The AI's limits", "KI-ens grenser"),
        // CLAUDE.md (grounded: never a price or stock it was not given), D309 `NEVER_AUTOMATIC`: refunds, broadcasts, staff, domains, the plan.
        line: L(
          "It works from your store's own figures. Refunds, emails to your whole list, your staff, your domain and your plan always wait for your yes.",
          "Den jobber ut fra butikkens egne tall. Refusjoner, e-post til hele listen, de ansatte, domenet og planen venter alltid på ditt ja.",
        ),
        href: "/store-manager",
        link: L("The AI manager", "KI-sjefen"),
      },
      {
        icon: "listChecks",
        name: L("How we compare", "Slik sammenligner vi"),
        // docs/comparison-pages.md: the other platform's own pages only, dated; no prices; finding nothing is not proof.
        line: L(
          "Only from each platform's own pages, every line dated, its wins and ties kept, and never a price.",
          "Bare fra hver plattforms egne sider, hver linje datert, seire og uavgjorte beholdt, og aldri en pris.",
        ),
        href: FIX_URL,
        link: L("Tell us if a line is out of date", "Si fra hvis en linje er utdatert"),
      },
      {
        icon: "truck",
        name: L("Moving", "Flytting"),
        // D445, D446; the free move by hand from anywhere else (the live Move your store page).
        line: L("Shopify and WooCommerce stores move in three presses. From anywhere else, we move it for you, free.", "Butikker på Shopify og WooCommerce flytter med tre trykk. Fra alle andre steder flytter vi den for deg, gratis."),
        href: "/move-your-store",
        link: L("Move your store", "Flytt nettbutikken"),
      },
    ],
  });

const end = () =>
  k.end({
    title: L(`See for yourself. ${quiet("14 days free.")}`, `Se selv. ${quiet("14 dager gratis.")}`),
    lead: [{ text: L("Set up your store and bring your products. Your old one keeps selling while you do.", "Sett opp butikken og ta med produktene. Den gamle selger videre mens du gjør det.") }],
  });

// The page's own CSS: a rule that is done in Indigo, not the preview's green or struck through, each ticking in turn (never with reduced
// motion); the table's row names in Paper.
const own = [
  `.kf-eu li>span[style*="22a04b"]{background:${INDIGO}!important;border-color:${INDIGO}!important;color:${INK}!important}.kf-eu li .line-through{text-decoration:none;color:${MIST}}`,
  `@keyframes kf-on{from{opacity:.15;transform:scale(.6)}}`,
  `@media (prefers-reduced-motion:no-preference){.kf-eu li>span.size-4{animation:kf-on .45s cubic-bezier(.2,.7,.2,1) both}`,
  [1, 2, 3, 4, 5, 6].map((n) => `.kf-eu li:nth-child(${n})>span.size-4{animation-delay:${(0.5 + (n - 1) * 0.45).toFixed(2)}s}`).join("") + "}",
  `.kf-table th[scope=row]{color:${PAPER};font-weight:500}.kf-table td,.kf-table th{padding-block:14px}.kf-under a{color:${INDIGO}}`,
];

function build() {
  return inkPageDoc({
    title: L("Compare platforms", "Sammenlign plattformer"),
    slug: "compare",
    seo: {
      title: L("Kaizena Flow compared with other platforms", "Kaizena Flow sammenlignet med andre plattformer"),
      description: L(
        "Kaizena Flow beside Shopify, WooCommerce, Wix and Squarespace for selling in the EU, from each platform's own pages, dated, ties included.",
        "Kaizena Flow ved siden av Shopify, WooCommerce, Wix og Squarespace for salg i EU, fra hver plattforms egne sider, datert.",
      ),
    },
    rows: [hero(), stage(), cards(), euTable(), why(), end()],
    css: inkCss(...own),
  });
}

export const comparePage = () => k.bilingual(build);

/** The table's names (Kaizena Flow and the four platforms) and its dashes read the same in Norwegian. */
const SAME = ["Kaizena Flow", "Shopify", "WooCommerce", "Wix", "Squarespace", "—", "—"];

inkChecks("compare", comparePage, { sameInNb: SAME.length });

it("links down to every comparison, and only to final addresses", () => {
  const page = comparePage();
  expect(linksOf(page)).toEqual(expect.arrayContaining(PLATFORMS.map((p) => `/${p.slug}`).concat(["/privacy", "/store-manager", "/move-your-store", "/pricing", "/admin/try"])));
  expect(badLinks(page)).toEqual([]);
  expect(claimsInEveryText(page as never)).toEqual([]);
  expect(sameInNorwegian(page as never)).toEqual(SAME);
});
