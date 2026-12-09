// Flow or Shopify, WooCommerce, Wix, Squarespace (`/compare/{name}`): four new pages of 9 December 2026 on one template, from the
// approved site map (docs/site-pages/site-map.md, *The pages*: "*Choose Flow if*, *choose X if*; three differences; 8 to 10 rows from the
// competitor's own docs, ties and wins included, dated; moving; Flow's price. Touch: a receipt torn into the ink: what you would add to X
// for the EU rules, and *With Kaizena Flow: included*"). They replace the `kaizen-vs-*` pages (redirected at Part 3; those rows are left
// as they are), and BigCommerce and Shopware get no page.
//
// What changed: the old pages (docs/comparison-evidence/pages/compare.test.ts, left alone) were 23 lines each in four sections, a page
// apiece of near-identical copy; these keep to 450 to 600 words: the choice in the hero, the receipt, three differences each linked to
// the feature page it names, ten dated lines with the other platform's wins and ties kept, where it fits better, moving and the price.
// The facts are in compare-data.ts with their sources: the other platform's from its own pages as read on 4 and 5 November 2026, every
// address listed under the table, and Flow's from the parity rows. Its one moment: the receipt, Paper with torn edges on the ink, rising
// as it comes into view (the builder's own *Fade up*, which a visitor who asks for less motion never sees).
//
// Flow's price: the monthly prices in production's `commerce.plan_prices` are amounts the claims filter refuses, so the page gives the fee
// per sale (`commerce.plans.sale_fee_bps`, read 9 December 2026) and links to Pricing for the rest.
import { expect, it } from "vitest";

import { FEES, FIX_URL, FLOW, PLATFORMS, type Platform, type T } from "./compare-data";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet } from "./ink-rows";
import { DISPLAY, GRAPHITE, INDIGO, INK, MIST, PAPER, px } from "./ink";
import { doc, margin, pad, para } from "./parts";
import { SUPPORT, badLinks, claimsInEveryText, linksOf, sameInNorwegian, textsOf, wordsOf } from "./switch-parts";

const GUIDE: Partial<Record<Platform["key"], string>> = {
  shopify: "/move-your-store/move-from-shopify",
  woocommerce: "/move-your-store/move-from-woocommerce",
};
const TRY = "/admin/try";

function comparison(p: Platform) {
  const k = inkSite(`compare-${p.key}`);
  const { L, id } = k;
  const t = (pair: T) => L(pair[0], pair[1]);
  const guide = GUIDE[p.key];

  const hero = () =>
    k.hero({
      title: L(`Kaizena Flow or ${p.name}? ${quiet("Line by line.")}`, `Kaizena Flow eller ${p.name}? ${quiet("Linje for linje.")}`),
      lead: [
        { text: t(p.chooseFlow), bold: true },
        { text: ` ${t(p.chooseThem)}` },
      ],
      // site-map.md, *Links between pages*: Shopify and WooCommerce to their move guide, Wix and Squarespace to the builder's try.
      link: guide ? { text: L(`Move from ${p.name}`, `Flytt fra ${p.name}`), href: guide } : { text: L("Try the builder, no account needed", "Prøv sidebyggeren, uten konto"), href: TRY },
    });

  // The touch: the receipt, Paper on the ink with torn edges (the page's CSS), its words in Ink.
  const receipt = () => ({
    id: id(),
    type: "row",
    layout: "2",
    align: "middle",
    gap: 96,
    contentMax: 1200,
    style: pad(24, 24, 120),
    background: { type: "color", color: INK },
    at: { md: { gap: 48 }, sm: { gap: 32, contentMax: 440, style: pad(8, 20, 72) } },
    columns: [
      {
        id: id(),
        width: 45,
        blocks: [
          k.headline(L(`What you would add to ${p.name}. ${quiet("Flow has it built in.")}`, `Det du må legge til ${p.name}. ${quiet("Flow har det innebygd.")}`)),
          k.under([{ text: L(`Each line is what ${p.name}'s own pages say it takes.`, `Hver linje er det ${p.name}s egne sider sier at det krever.`) }]),
        ],
      },
      {
        id: id(),
        width: 55,
        className: "kf-receipt",
        background: { type: "color", color: PAPER },
        style: pad(48, 44, 48),
        at: { sm: { style: pad(40, 24, 40) } },
        motion: { enter: { effect: "fade-up", trigger: "view", once: true } },
        blocks: [
          { ...k.heading(3, t(p.receiptTitle), 22), typography: { text: { family: DISPLAY, color: INK, size: px(22), weight: 600, letterSpacing: { unit: "em", value: -0.01 } } } },
          {
            id: id(),
            type: "table",
            rows: p.receipt.map((r) => [t(r.item), t(r.takes)]),
            mobile: "stack",
            fixedHeader: "never",
            className: "kf-lines",
            typography: { text: { color: INK, size: px(16) } },
          },
          k.rich([para({ text: L("With Kaizena Flow: included", "Med Kaizena Flow: inkludert"), bold: true })], {
            className: "kf-total",
            typography: { text: { family: DISPLAY, color: INK, size: px(22), weight: 600 } },
          }),
          k.rich([para({ text: L(`From ${t(p.pages)}, read ${t(p.readOn)}.`, `Fra ${t(p.pages)}, lest ${t(p.readOn)}.`) })], {
            typography: { text: { color: GRAPHITE, size: px(14) } },
            style: margin(-8, 0, 0, 0),
          }),
        ],
      },
    ],
  });

  const differences = () =>
    k.band({
      title: L(`Three differences. ${quiet("Each with its page.")}`, `Tre forskjeller. ${quiet("Hver med sin side.")}`),
      under: [{ text: L(`Where Flow and ${p.name} part ways.`, `Der Flow og ${p.name} skiller lag.`) }],
      facts: p.differences.map((d) => ({ icon: d.icon, name: t(d.name), line: t(d.line), href: d.href, link: t(d.link) })),
    });

  // Every address the page's lines rest on, by the line it is for: the table's, then the receipt's, the differences' and the fits'.
  const sources = () => {
    const seen = new Set<string>();
    const lines: { label: string; url: string }[] = [];
    const add = (label: string, url?: string) => {
      if (!url || seen.has(url)) return;
      seen.add(url);
      lines.push({ label, url });
    };
    for (const key of p.rows) add(t(FLOW[key].label), p.cells[key]?.url);
    for (const r of p.receipt) add(t(r.item), r.url);
    for (const d of p.differences) add(t(d.name), d.url);
    for (const f of p.fits) add(t(f.name), f.url);
    return lines;
  };

  const table = () => ({
    id: id(),
    type: "row",
    layout: "1",
    gap: 28,
    contentMax: 1000,
    style: pad(112, 24, 120),
    background: { type: "color", color: INK },
    at: { sm: { gap: 24, contentMax: 440, style: pad(72, 20, 72) } },
    columns: [
      {
        id: id(),
        blocks: [
          k.headline(L(`Line by line. ${quiet(`Where ${p.name} wins too.`)}`, `Linje for linje. ${quiet(`Også der ${p.name} vinner.`)}`)),
          k.under([
            { text: L(`From ${t(p.pages)}, read ${t(p.readOn)}.`, `Fra ${t(p.pages)}, lest ${t(p.readOn)}.`), bold: true },
            { text: L(" Finding nothing on a page is not proof it is missing. A line out of date? ", " At vi ikke fant noe, beviser ikke at det mangler. Er en linje utdatert? ") },
            { text: L("Tell us", "Si fra"), href: FIX_URL },
          ]),
          {
            id: id(),
            type: "table",
            rows: [[L("What you need", "Det du trenger"), "Kaizena Flow", p.name], ...p.rows.map((key) => [t(FLOW[key].label), t(FLOW[key].flow), t(p.cells[key]!.text)])],
            header: true,
            rowHeaders: true,
            mobile: "stack",
            fixedHeader: "never",
            headerColor: PAPER,
            iconColor: INDIGO,
            className: "kf-table",
            typography: { text: { color: MIST, size: px(16), lineHeight: { unit: "", value: 1.5 } } },
          },
          {
            id: id(),
            type: "faq",
            look: "lines",
            single: true,
            className: "kf-faq kf-sources",
            items: [
              {
                id: id(),
                title: L(`Where each line comes from`, `Hvor hver linje kommer fra`),
                body: doc(...sources().map((s) => para({ text: s.label, href: s.url }))),
              },
            ],
            typography: { text: { color: MIST, size: px(15) } },
          },
        ],
      },
    ],
  });

  const fits = () =>
    k.list({
      title: L(`When ${p.name} fits better. ${quiet("It sometimes does.")}`, `Når ${p.name} passer bedre. ${quiet("Det hender.")}`),
      under: [{ text: L("Choose it if one of these matters most to you.", "Velg den hvis noe av dette betyr mest for deg.") }],
      items: p.fits.map((f) => ({ icon: f.icon, name: t(f.name), line: t(f.line) })),
    });

  const movingAndPrice = () =>
    k.band({
      title: L(`Moving is free. ${quiet("Flow is 14 days free.")}`, `Flyttingen er gratis. ${quiet("Flow er gratis i 14 dager.")}`),
      under: [{ text: L("What it takes to switch, and what Flow costs after.", "Hva det krever å bytte, og hva Flow koster etterpå.") }],
      facts: [
        guide
          ? {
              icon: "truck",
              name: L(`Moving from ${p.name}`, `Flytte fra ${p.name}`),
              // D445 and D446: Connect, Copy my shop, Move my shop; the old shop is only read until the owner closes it.
              line:
                p.key === "shopify"
                  ? L("Connect, copy and move in three presses, while Shopify keeps selling.", "Koble til, kopier og flytt med tre trykk, mens Shopify selger videre.")
                  : L("Move everything, or only the store and keep WordPress for your pages.", "Flytt alt, eller bare butikken og behold WordPress for sidene."),
              href: guide,
              link: L(`Move from ${p.name}`, `Flytt fra ${p.name}`),
            }
          : {
              icon: "truck",
              name: L(`Moving from ${p.name}`, `Flytte fra ${p.name}`),
              // The free move by hand (the live Move your store page); Wix and Squarespace movers are a plan (D447 to D451).
              line: L("We move your store for you, free: products, customers, past orders and old links.", "Vi flytter butikken for deg, gratis: produkter, kunder, tidligere ordrer og gamle lenker."),
              href: SUPPORT,
              link: L("Ask us to move it", "Be oss flytte den"),
            },
        {
          icon: "wallet",
          name: L("What Flow costs", "Hva Flow koster"),
          // commerce.plans.sale_fee_bps (read 9 December 2026): Basic 199, Plus 159. The monthly prices are on Pricing.
          line: L(
            `A monthly plan and a fee per sale, from ${FEES.highest} on Basic to ${FEES.lowest} on Plus. Nothing in Flow's column needs an app.`,
            `En månedlig plan og et gebyr per salg, fra ${FEES.highestNb} på Basic til ${FEES.lowestNb} på Plus. Ingenting i Flows kolonne krever en app.`,
          ),
          href: "/pricing",
          link: L("See the plans and prices", "Se planer og priser"),
        },
      ],
    });

  const end = () =>
    k.end({
      title: L(`Try Flow for 14 days. ${quiet("Then decide.")}`, `Prøv Flow i 14 dager. ${quiet("Bestem deg etterpå.")}`),
      lead: [{ text: L("Set up your store, bring a few products, and see how it fits.", "Sett opp butikken, ta med noen produkter, og se hvordan det passer.") }],
      // Every child links back up once (site-map.md, *Links between pages*); Pricing is linked beside the price.
      link: { text: L("Compare other platforms", "Sammenlign andre plattformer"), href: "/compare" },
    });

  // The page's own CSS: the receipt's torn edges (a zigzag mask at its top and bottom) and its lines on dashed rules, the total under a
  // dashed line; the table's first column in Paper. No motion of its own.
  const own = [
    `.kf-receipt{--kf-tear:conic-gradient(from -45deg at bottom,#0000,#000 1deg 89deg,#0000 90deg) bottom/18px 51% repeat-x,conic-gradient(from 135deg at top,#0000,#000 1deg 89deg,#0000 90deg) top/18px 51% repeat-x;-webkit-mask:var(--kf-tear);mask:var(--kf-tear)}`,
    `.kf-receipt :is(td,th,p,h3,span){color:${INK}}.kf-receipt tr{border-bottom:1px dashed rgba(12,13,18,.28)!important}.kf-receipt td{padding:12px 0}`,
    `.kf-receipt td:last-child{text-align:right;font-weight:600;padding-left:16px}@media (max-width:767px){.kf-receipt tr{display:flex!important;justify-content:space-between}}`,
    `.kf-total{border-top:2px dashed ${INK};padding-top:18px}`,
    `.kf-table th[scope=row]{color:${PAPER};font-weight:500}.kf-table td,.kf-table th{padding-block:14px}.kf-sources a,.kf-under a{color:${INDIGO}}`,
  ];

  function build() {
    return inkPageDoc({
      title: L(`Flow or ${p.name}`, `Flow eller ${p.name}`),
      slug: p.slug,
      seo: {
        title: L(`Kaizena Flow or ${p.name}: compared for the EU`, `Kaizena Flow eller ${p.name}: sammenlignet for EU`),
        description: L(
          `Kaizena Flow and ${p.name} for selling in the EU: the rules, ways to sell and AI, line by line from ${p.name}'s own pages, ties included.`,
          `Kaizena Flow og ${p.name} for salg i EU: reglene, måter å selge på og KI, linje for linje fra ${p.name}s egne sider.`,
        ),
      },
      rows: [hero(), receipt(), differences(), table(), fits(), movingAndPrice(), end()],
      css: inkCss(...own),
    });
  }

  return () => k.bilingual(build);
}

export const compareShopifyPage = comparison(PLATFORMS[0]);
export const compareWooCommercePage = comparison(PLATFORMS[1]);
export const compareWixPage = comparison(PLATFORMS[2]);
export const compareSquarespacePage = comparison(PLATFORMS[3]);

const PAGES = [
  { name: "compare-shopify", make: compareShopifyPage, same: ["Kaizena Flow", "Shopify", "Shop Pay"] },
  { name: "compare-woocommerce", make: compareWooCommercePage, same: ["Kaizena Flow", "WooCommerce"] },
  { name: "compare-wix", make: compareWixPage, same: ["Kaizena Flow", "Wix"] },
  { name: "compare-squarespace", make: compareSquarespacePage, same: ["Kaizena Flow", "Squarespace", "Acuity Scheduling"] },
];

for (const { name, make, same } of PAGES) {
  inkChecks(name, make, { sameInNb: same.length });

  it(`keeps ${name} to 450 to 600 words, its facts sourced and its links final`, () => {
    const page = make();
    const sources = JSON.stringify(page).match(/"className":"kf-faq kf-sources"/);
    expect(sources).not.toBeNull();
    // The words a visitor reads on the page: not its title and search engine words, nor the list of sources (their names repeat the table's).
    const sourceBlock = (page.rows as { columns: { blocks: { id: string; className?: string }[] }[] }[])
      .flatMap((r) => r.columns.flatMap((c) => c.blocks))
      .find((b) => b.className === "kf-faq kf-sources")!.id;
    const words = wordsOf(page as never, (key) => key === "title" || key === "excerpt" || key.startsWith("seo.") || key.includes(sourceBlock));
    expect(words).toBeGreaterThanOrEqual(450);
    expect(words).toBeLessThanOrEqual(600);
    expect(claimsInEveryText(page as never)).toEqual([]);
    expect(sameInNorwegian(page as never)).toEqual(same);
    expect(badLinks(page)).toEqual([]);
    expect(linksOf(page)).toEqual(expect.arrayContaining(["/sign-up", "/pricing", "/compare"]));
    // Nothing from the evidence that the page must not say.
    expect(textsOf(page as never).map((x) => x.text).join(" ")).not.toMatch(/private beta|privat beta/i);
  });
}
