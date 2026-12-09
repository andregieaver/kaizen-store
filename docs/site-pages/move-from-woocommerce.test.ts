// Move from WooCommerce (`/move-your-store/move-from-woocommerce`), made again on 9 December 2026 from the approved site map
// (docs/site-pages/site-map.md, *The pages*: "Keep WordPress or move everything. Touch: a switch that redraws the site: blog stays, shop
// moves, or all moves"). Trimmed, and linked back up to *Move your store* once (*Links between pages*).
//
// What changed: the live guide is long and in the old look; the new one starts from the one question the mover asks first (*What moves to
// Kaizena Flow?*: Everything, or Only the shop), then the three presses, what comes with and without our plugin, and questions. Its one
// moment: the product's two answers as tabs that move on by themselves, each redrawing the site after the move: with *Only the shop*
// WordPress keeps the pages and blog at the domain while the store moves to `shop.` the domain; with *Everything* it all moves. The tabs
// stop for good when a visitor picks one, and never move for a visitor who asks for less motion (`TabsView`).
//
// Every line is built (D446, docs/moving-from-woocommerce.md, *As built*: steps 1 to 5 and the 14 days after; the plugin 1.3.0 to 1.3.6).
// Held back: lowering a gift card here by what was spent on the old shop is built for WooCommerce too (*The 14 days after*), but the move
// card's own words for it are said once, not promised here; categories with their parents and a check report (*Here's your shop*) for
// WooCommerce are the doc's last open lines, so the page claims neither. The mover has not yet moved a real shop on production
// (`commerce.shop_moves`, read 9 December 2026); it is built and tested end to end against a stand-in site.
import { expect, it } from "vitest";

import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet } from "./ink-rows";
import { DISPLAY, GRAPHITE, INDIGO, MIST, PAPER, SEAM, STONE, px } from "./ink";
import { doc, margin, para } from "./parts";
import { badLinks, claimsInEveryText, linksOf, sameInNorwegian } from "./switch-parts";

const k = inkSite("move-from-woocommerce");
const { L, id } = k;

const hero = () =>
  k.hero({
    title: L(`Move from WooCommerce. ${quiet("Keep WordPress if you like.")}`, `Flytt fra WooCommerce. ${quiet("Behold WordPress om du vil.")}`),
    lead: [
      // *The one question*: Everything, or Only the shop; Step 4b: WordPress shows the new store's products (D169).
      { text: L("Move everything to Kaizena Flow, or only the store.", "Flytt alt til Kaizena Flow, eller bare butikken."), bold: true },
      { text: L(" Your pages and blog can stay on WordPress, showing products from your new store.", " Sidene og bloggen kan bli på WordPress og vise produkter fra den nye butikken.") },
    ],
    link: { text: L("Every way to move your store", "Alle måter å flytte butikken på"), href: "/move-your-store" },
  });

/** A window of the site after the move: what stays on WordPress and what moves to Kaizena Flow, for one of the two answers. */
const site = (o: { answer: string; left: { title: string; items: { text: string; tone: string }[] }; right: { title: string; items: { text: string; tone: string }[] }; alt: string }) =>
  k.win({
    bar: L("What moves to Kaizena Flow?", "Hva flytter til Kaizena Flow?"),
    parts: [
      { kind: "title", title: L("Your site after the move", "Nettstedet ditt etter flyttingen"), aside: o.answer, asideTone: "accent", asidePill: true },
      { kind: "rows", icon: "book", title: o.left.title, half: true, boxed: true, items: o.left.items },
      { kind: "rows", icon: "store", title: o.right.title, half: true, boxed: true, items: o.right.items },
    ],
    alt: o.alt,
    settle: false,
  });

// The touch (moving.en.ts `woo.choice`: *Everything*, *Only the shop*). Only the shop: `shop.{domain}` alone moves here (Step 4b,
// `namesToMove()`); WordPress keeps its pages and blog and shows the new store's products (D169's views). Everything: the domain and its
// `www.` move (Step 4b), with the pages, posts and menus (Step 3), and the hosting can be cancelled after (*The 14 days after*).
const choice = () =>
  k.stage(
    [
      {
        id: id(),
        type: "tabs",
        look: "pills",
        tabsAlign: "center",
        cycle: 6,
        items: [
          {
            id: id(),
            title: L("Only the shop", "Bare butikken"),
            body: doc(para({ text: L("Your store moves. WordPress keeps your pages and blog, and shows your products from the new store.", "Butikken flytter. WordPress beholder sidene og bloggen, og viser produktene fra den nye butikken.") })),
            blocks: [
              site({
                answer: L("Only the shop", "Bare butikken"),
                left: {
                  title: L("WordPress · yourdomain.com", "WordPress · dittdomene.no"),
                  items: [
                    { text: L("Your pages", "Sidene dine"), tone: "neutral" },
                    { text: L("Your blog", "Bloggen din"), tone: "neutral" },
                    { text: L("Your menus", "Menyene dine"), tone: "neutral" },
                    { text: L("Products, shown from the new store", "Produkter, vist fra den nye butikken"), tone: "accent" },
                  ],
                },
                right: {
                  title: L("Kaizena Flow · shop.yourdomain.com", "Kaizena Flow · shop.dittdomene.no"),
                  items: [
                    { text: L("Products and categories", "Produkter og kategorier"), tone: "accent" },
                    { text: L("Customers", "Kunder"), tone: "accent" },
                    { text: L("Past orders", "Tidligere ordrer"), tone: "accent" },
                    { text: L("Reviews and coupons", "Anmeldelser og kuponger"), tone: "accent" },
                  ],
                },
                alt: L(
                  "With Only the shop, WordPress keeps the pages, blog and menus at the domain and shows products from the new store, while the store moves to Kaizena Flow at the shop address.",
                  "Med Bare butikken beholder WordPress sidene, bloggen og menyene på domenet og viser produkter fra den nye butikken, mens butikken flytter til Kaizena Flow på butikkadressen.",
                ),
              }),
            ],
          },
          {
            id: id(),
            title: L("Everything", "Alt"),
            body: doc(para({ text: L("Your store and your site's pages, blog posts and menus move. After the move you can switch WordPress off.", "Butikken og nettstedets sider, blogginnlegg og menyer flytter. Etter flyttingen kan du slå av WordPress.") })),
            blocks: [
              site({
                answer: L("Everything", "Alt"),
                left: {
                  title: L("Kaizena Flow · yourdomain.com", "Kaizena Flow · dittdomene.no"),
                  items: [
                    { text: L("Your pages", "Sidene dine"), tone: "accent" },
                    { text: L("Your blog", "Bloggen din"), tone: "accent" },
                    { text: L("Your menus", "Menyene dine"), tone: "accent" },
                    { text: L("WordPress switched off", "WordPress slått av"), tone: "neutral" },
                  ],
                },
                right: {
                  title: L("Kaizena Flow · yourdomain.com", "Kaizena Flow · dittdomene.no"),
                  items: [
                    { text: L("Products and categories", "Produkter og kategorier"), tone: "accent" },
                    { text: L("Customers", "Kunder"), tone: "accent" },
                    { text: L("Past orders", "Tidligere ordrer"), tone: "accent" },
                    { text: L("Reviews and coupons", "Anmeldelser og kuponger"), tone: "accent" },
                  ],
                },
                alt: L(
                  "With Everything, the pages, blog, menus and the store all move to Kaizena Flow at the domain, and WordPress can be switched off.",
                  "Med Alt flytter sidene, bloggen, menyene og butikken til Kaizena Flow på domenet, og WordPress kan slås av.",
                ),
              }),
            ],
          },
        ],
        className: "kf-choice",
        typography: { text: { color: MIST, size: px(17), lineHeight: { unit: "", value: 1.6 }, align: "center" } },
      },
    ],
    { className: "kf-woo" },
  );

// The three presses, a real sequence, so numbered (the brief's one exception).
const presses = () =>
  k.band({
    title: L(`Three presses. ${quiet("And one question first.")}`, `Tre trykk. ${quiet("Og ett spørsmål først.")}`),
    under: [{ text: L("WooCommerce sells as before until move day.", "WooCommerce selger som før til flyttedagen.") }],
    facts: [
      {
        icon: "plug",
        name: L("1. Connect WooCommerce", "1. Koble til WooCommerce"),
        // Step 1: any address of the site, then a read-only key approved on WooCommerce's own page on the owner's site (`wc-auth`).
        line: L("Type your site's address and approve on WooCommerce's own page. Flow only reads.", "Skriv adressen til nettstedet og godkjenn på WooCommerces egen side. Flow bare leser."),
      },
      {
        icon: "package",
        name: L("2. Copy my shop", "2. Kopier butikken min"),
        // *The one question, asked first*: no copy starts without the answer; the new store behind a password until it opens.
        line: L("Say what moves, everything or only the store. It's copied into your new store, behind a password.", "Si hva som flytter, alt eller bare butikken. Det kopieres inn i den nye butikken, bak et passord."),
      },
      {
        icon: "truck",
        name: L("3. Move my shop", "3. Flytt butikken min"),
        // Step 4a (*Pause buying*, the plugin's switch) and Step 5 (the catch-up of what changed, gift cards, open).
        line: L("Press Pause buying in WordPress, then Move. What changed since the copy comes over, and your store opens.", "Trykk Pause kjøp i WordPress, så Flytt. Det som er endret siden kopien, kommer over, og butikken åpner."),
      },
    ],
  });

/** A short list of what comes, each line with an Indigo tick. */
const ticks = (lines: string[]) => ({
  id: id(),
  type: "iconList",
  items: lines.map((text) => ({ id: id(), icon: "check", text, href: "" })),
  iconSize: "sm",
  iconColor: INDIGO,
  gap: 10,
  typography: { text: { color: MIST, size: px(16) } },
});

// What comes over, through WooCommerce's own key (Step 1, 1b) and through our plugin (Step 2a, 2b, 3), docs/moving-from-woocommerce.md 5.
const comes = () =>
  k.list({
    title: L(`What comes with you. ${quiet("Most of it with no plugin.")}`, `Det som blir med. ${quiet("Det meste uten utvidelse.")}`),
    under: [
      { text: L("Your store comes through WooCommerce's own read-only key.", "Butikken kommer gjennom WooCommerces egen lesenøkkel."), bold: true },
      // Step 2a: the mover is our WordPress plugin, its routes only read; *Stop Kaizena Flow reading* forgets the secret.
      { text: L(" Our free WordPress plugin reads the rest, and only reads.", " Den gratis WordPress-utvidelsen vår leser resten, og bare leser.") },
    ],
    blocks: [
      k.heading(3, L("Straight from WooCommerce", "Rett fra WooCommerce"), 22),
      ticks([
        // Step 1: products with variations, pictures and categories; registered customers; orders by their status; coupons switched off.
        L("Products, with variations and pictures", "Produkter, med varianter og bilder"),
        L("Categories", "Kategorier"),
        L("Customers with an account", "Kunder med konto"),
        L("Past orders", "Tidligere ordrer"),
        L("Coupons, as discount codes switched off", "Kuponger, som rabattkoder slått av"),
        // Step 1b: approved and held reviews with their stars; verified only for buyers here (D301).
        L("Reviews, with their stars", "Anmeldelser, med stjernene"),
      ]),
      k.heading(3, L("With our WordPress plugin", "Med WordPress-utvidelsen vår"), 22, { extra: { style: margin(24, 0, 0, 0) } }),
      ticks([
        // Step 2b: WooCommerce Gift Cards, PW Gift Cards and YITH; new codes on move day.
        L("Gift cards, with their balance", "Gavekort, med saldoen"),
        // Step 2a: MailPoet's subscribed only, with the date.
        L("Your MailPoet list, only people who said yes", "MailPoet-listen, bare de som sa ja"),
        // Step 2a, *Every Yoast and Rank Math field, preserved*.
        L("Every Yoast and Rank Math field", "Alle Yoast- og Rank Math-feltene"),
        L("Redirects from Redirection, Yoast or Rank Math", "Videresendinger fra Redirection, Yoast eller Rank Math"),
        // Step 3: pages, posts and menus with their pictures, with *Everything*.
        L("Pages, blog posts and menus, with pictures", "Sider, blogginnlegg og menyer, med bilder"),
        // Step 2a, `plugins`: the active plugins listed with what becomes of the ones we know.
        L("A list of your plugins, with what Flow has instead", "En liste over utvidelsene dine, med det Flow har i stedet"),
      ]),
    ],
  });

const questions = () =>
  k.questions({
    items: [
      {
        q: L("What happens to WordPress if I keep it?", "Hva skjer med WordPress hvis jeg beholder det?"),
        a: [
          // Step 4b: views of the new store's products with a shortcode each; only `shop.{domain}` points here. Step 4a: *Send shoppers to the new shop*.
          { text: L("It stays as it is, with your products shown from the new store.", "Det blir som det er, med produktene vist fra den nye butikken."), bold: true },
          {
            text: L(
              " Your store moves to shop.yourdomain.com, and one switch in WordPress sends shoppers from your old product pages to the new ones.",
              " Butikken flytter til shop.dittdomene.no, og én bryter i WordPress sender kundene fra de gamle produktsidene til de nye.",
            ),
          },
        ],
      },
      {
        q: L("What if my email list is in Mailchimp or Klaviyo?", "Hva om e-postlisten min er i Mailchimp eller Klaviyo?"),
        a: [
          // Step 2b: their export, read only with a subscription and its date; nobody is emailed.
          { text: L("Bring its export.", "Ta med eksporten."), bold: true },
          { text: L(" Only the people with a subscription and its date come over, and nobody is emailed.", " Bare de med abonnement og dato blir med, og ingen får e-post.") },
        ],
      },
      {
        q: L("When do I switch WooCommerce off?", "Når slår jeg av WooCommerce?"),
        a: [
          // *The 14 days after, for WooCommerce*: the daily catch-up, then the closing steps by the owner's choice.
          { text: L("After 14 days of catch-up, Flow shows you how.", "Etter 14 dager med oppfølging viser Flow deg hvordan."), bold: true },
          {
            text: L(
              " With only the store moved, you deactivate WooCommerce and keep your pages. With everything moved, you keep a copy of the old site and cancel your hosting.",
              " Har bare butikken flyttet, deaktiverer du WooCommerce og beholder sidene. Har alt flyttet, tar du en kopi av det gamle nettstedet og sier opp webhotellet.",
            ),
          },
        ],
      },
      {
        q: L("Can I undo it?", "Kan jeg angre?"),
        a: [
          // D445 step 9a, carried over to WooCommerce (Step 1: *Details* holds *Undo this copy*).
          { text: L("Yes, until your first real order.", "Ja, frem til den første ekte ordren."), bold: true },
          { text: L(" Undo this copy takes back what the move made and leaves what you made yourself.", " Angre denne kopien tar tilbake det flyttingen laget, og lar det du har laget selv bli værende.") },
        ],
      },
      {
        q: L("How does Flow compare with WooCommerce?", "Hvordan er Flow sammenlignet med WooCommerce?"),
        a: [
          { text: L("Line by line, from WooCommerce's own pages.", "Linje for linje, fra WooCommerces egne sider."), bold: true },
          { text: " " },
          { text: L("Flow or WooCommerce", "Flow eller WooCommerce"), href: "/compare/woocommerce" },
        ],
      },
    ],
  });

const end = () =>
  k.end({
    title: L(`Bring your store over. ${quiet("Keep what works.")}`, `Ta med butikken. ${quiet("Behold det som virker.")}`),
    lead: [{ text: L("14 days free, and WooCommerce keeps selling while you set up.", "14 dager gratis, og WooCommerce selger videre mens du setter opp.") }],
  });

// The page's own CSS: the two answers as quiet pills (Paper stays the main button's), the chosen one raised in Graphite; their words
// centred under them. The tabs' own clock is the page's one motion.
const own = [
  `.kf-choice [role=tablist]{margin-bottom:8px}.kf-choice [role=tab]{font-family:"${DISPLAY}",ui-sans-serif,system-ui,sans-serif;font-size:16px;color:${STONE};border:1px solid ${SEAM};padding-block:10px;letter-spacing:-.01em}`,
  `.kf-choice [role=tab][aria-selected=true]{background:${GRAPHITE}!important;color:${PAPER}!important;border-color:#3a3c47;font-weight:600}`,
  `.kf-choice [role=tabpanel] p{max-width:600px;margin-inline:auto}.kf-choice .kz-app-preview{margin-top:12px}`,
];

function build() {
  return inkPageDoc({
    title: L("Move from WooCommerce", "Flytt fra WooCommerce"),
    slug: "move-your-store/move-from-woocommerce",
    seo: {
      title: L("Move from WooCommerce to Kaizena Flow", "Flytt fra WooCommerce til Kaizena Flow"),
      description: L(
        "Move your whole site, or only the store and keep WordPress for your pages and blog. Products, customers, orders, reviews and coupons come over.",
        "Flytt hele nettstedet, eller bare butikken og behold WordPress for sidene og bloggen. Produkter, kunder, ordrer, anmeldelser og kuponger blir med.",
      ),
    },
    rows: [hero(), choice(), presses(), comes(), questions(), end()],
    css: inkCss(...own),
  });
}

export const moveFromWooCommercePage = () => k.bilingual(build);

inkChecks("move-from-woocommerce", moveFromWooCommercePage, { sameInNb: 0 });

it("links up to Move your store once, and to the comparison", () => {
  const page = moveFromWooCommercePage();
  expect(linksOf(page)).toEqual(["/sign-up", "/move-your-store", "/compare/woocommerce", "/pricing"]);
  expect(badLinks(page)).toEqual([]);
  expect(claimsInEveryText(page as never)).toEqual([]);
  expect(sameInNorwegian(page as never)).toEqual([]);
  expect(JSON.stringify(page)).toMatch(/"type":"tabs"[^]*?"cycle":6/);
});
