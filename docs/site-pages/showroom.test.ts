// The showroom (`/showroom`, a new page for the header's Sell column), made in ink on 19 December 2026 for S3 (docs/showroom.md, D1063): a
// store's products hung as works in a 3D gallery room on its site (D1047), each with a label that sells it, the size of a work (D1050), a
// sticker on a work that is sold (D1052), dates it can be bought between (D1053) and auctions (D1055 to D1062). Its one signature touch is
// the product itself: the stage holds a live showroom of the Flow Demo store's works (`dev-store-2`, its first market), which visitors walk
// into from the page, as the phase-1 answer proposed. Kaizena Flow's own pages may hold a showroom of any store's works (`from`), and the
// room opens there because the platform has every extension. Without 3D, or with reduced motion, the same works are a list under the room.
//
// Its main action is the sign-up (*Get Started with Flow*): the showroom needs a store's site (`store_only`), so it has no sign-up of its
// own; an account already on Flow adds it at Account → Extensions. Held back: prices (the plans page and the extensions table have them),
// objects on plinths, seeing a work on one's own wall, room styles and sound (*Later* in docs/showroom.md), and the AI manager's tool (S4).
import { expect, it } from "vitest";

import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet, type Item } from "./ink-rows";

const k = inkSite("showroom");
const { L, id } = k;

/** The Flow Demo store (`dev-store-2`) in production, whose works hang in the page's own room, priced in its first market. */
export const DEMO_WORKS = { storeId: "798341eb-7421-4327-b4f6-1eb2d41d4732", market: "NO" } as const;

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero. A room on the store's site (D1047), walked through from work to work, a label with the price and Add to cart beside each,
// 14 days free (EXTENSION_TRIAL_DAYS).
const hero = () =>
  k.hero({
    title: L(`Hang your work. ${quiet("Let them walk the room.")}`, `Heng opp verkene dine. ${quiet("La dem gå gjennom rommet.")}`),
    lead: [
      { text: L("A 3D gallery room on your own site.", "Et gallerirom i 3D på ditt eget nettsted."), bold: true },
      {
        text: L(
          " Visitors walk from work to work, read the label beside each one, and buy from the wall. 14 days free.",
          " Besøkende går fra verk til verk, leser etiketten ved hvert av dem og kjøper rett fra veggen. 14 dager gratis.",
        ),
      },
    ],
    link: { text: L("Already on Flow? Add it to your account", "Bruker du Flow allerede? Legg den til kontoen din"), href: "/admin/account/extensions" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: a live showroom, the Gallery room with the demo store's works, its heading and words its own in each language.
const room = () =>
  k.stage(
    [
      {
        id: id(),
        type: "showroom",
        categories: [],
        tags: [],
        sort: "newest",
        limit: 12,
        title: L("Step into the room", "Gå inn i rommet"),
        text: L("These are a demo store's works. Walk in, and buy from the label as a visitor would.", "Dette er verkene til en demobutikk. Gå inn, og kjøp fra etiketten slik en besøkende ville gjort."),
        from: DEMO_WORKS,
      },
    ],
    { className: "kf-showroom", wide: true },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. Hanging a room: which works (a category or a tag, D1047), three rooms and Customise (the light, walls, ceiling and floor with colour,
// shine and grain, frames, glass or canvas, the three lamps, a second room through a passage), each work in its own shape and size (D1050).
const HANG = (): Item[] => [
  {
    icon: "camera",
    name: L("Your products, as works", "Produktene dine, som verk"),
    line: L(
      "Choose a category or a tag, and every product in it with a picture hangs, each in its picture's own shape.",
      "Velg en kategori eller et stikkord, så henger alle produktene i den med bilde, hvert i bildets egen form.",
    ),
  },
  {
    icon: "star",
    name: L("Their real size", "I riktig størrelse"),
    line: L(
      "Give a work its width and height, framed or not, and it hangs that size, with the size on its label.",
      "Gi et verk bredde og høyde, med eller uten ramme, så henger det i den størrelsen, med målene på etiketten.",
    ),
  },
  {
    icon: "paintbrush",
    name: L("A room that fits", "Et rom som passer"),
    line: L(
      "Start from Gallery, Evening or Dark. Then choose the walls, the floor, the ceiling, the frames and the light, down to each lamp's colour.",
      "Start med Galleri, Kveld eller Mørkt. Velg så vegger, gulv, tak, rammer og lys, helt ned til fargen på hver lampe.",
    ),
  },
  {
    icon: "house",
    name: L("A second room", "Et rom til"),
    line: L("More works than one room holds open a second, through a passage.", "Flere verk enn ett rom rommer, åpner et rom til gjennom en passasje."),
  },
];

const hang = () =>
  k.list({
    title: L(`Choose the works. ${quiet("The room hangs them.")}`, `Velg verkene. ${quiet("Rommet henger dem opp.")}`),
    under: [
      { text: L("A showroom is a component of your pages.", "Et visningsrom er en komponent på sidene dine."), bold: true },
      { text: L(" Drag it onto a page in the page builder, and publish.", " Dra det inn på en side i sidebyggeren, og publiser.") },
    ],
    items: HANG(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. Selling from the wall: the label (D1047), the sticker on a sold work in the owner's words and the stock as the number of a work
// (D1052), the dates (D1053), and the list under the room for search engines, screen readers and phones without 3D (D1047).
const SELL = (): Item[] => [
  {
    icon: "tag",
    name: L("A label that sells", "En etikett som selger"),
    line: L("Title, size and price beside each work, and Add to cart.", "Tittel, mål og pris ved hvert verk, og Legg i handlekurv."),
  },
  {
    icon: "circleCheck",
    name: L("A sticker when it is sold", "En rød lapp når det er solgt"),
    line: L(
      "A sold work keeps hanging, with a red sticker in your own words, such as Acquired. Stock 1 makes a one-off.",
      "Et solgt verk blir hengende, med en rød lapp med dine egne ord, som Ervervet. Lager 1 gjør det til et unikt verk.",
    ),
  },
  {
    icon: "calendar",
    name: L("Opening and closing dates", "Åpnings- og sluttdato"),
    line: L(
      "Set when the works can be bought. Outside those dates the room stays open to look at.",
      "Velg når verkene kan kjøpes. Utenfor datoene er rommet fortsatt åpent for å se.",
    ),
  },
  {
    icon: "globe",
    name: L("Seen without 3D too", "Synlig uten 3D også"),
    line: L(
      "The same works are listed under the room, for search engines, screen readers and phones without 3D.",
      "De samme verkene står i en liste under rommet, for søkemotorer, skjermlesere og telefoner uten 3D.",
    ),
  },
];

const sell = () =>
  k.band({
    title: L(`Sell from the wall. ${quiet("Keep the sold ones hanging.")}`, `Selg fra veggen. ${quiet("La de solgte bli hengende.")}`),
    under: [
      { text: L("Every work is a product in your store.", "Hvert verk er et produkt i butikken din."), bold: true },
      { text: L(" Its stock, price and orders are the ones you already have.", " Lageret, prisen og ordrene er de du allerede har.") },
    ],
    facts: SELL(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Auctions (D1055 to D1062): signed-in bidders with a card kept (D1058, D1059), hidden limits or open bidding (D1062), the outbid email
// (D1060), three more minutes after a late bid (D1055), the winner's order and charge, or a link to pay (D1061), the owner's Auctions screen
// (D1062).
const AUCTION = (): Item[] => [
  {
    icon: "trophy",
    name: L("Bids beside the work", "Bud ved siden av verket"),
    line: L(
      "Turn a room into an auction. The highest bid stands on each work's label until bidding ends.",
      "Gjør et rom om til en auksjon. Høyeste bud står på etiketten til hvert verk til budgivningen slutter.",
    ),
  },
  {
    icon: "eye",
    name: L("Open or hidden", "Åpen eller skjult"),
    line: L(
      "Show every bid, bidders numbered and never named, or let each bidder give the most they would pay and bid for them a step at a time.",
      "Vis alle bud, med budgiverne nummerert og aldri navngitt, eller la hver budgiver oppgi det meste de vil betale og by for dem ett steg om gangen.",
    ),
  },
  {
    icon: "creditCard",
    name: L("The winner is charged", "Vinneren belastes"),
    line: L(
      "Bidders sign in and keep a card. When bidding ends, the winner gets an order and the card is charged.",
      "Budgivere logger inn og lagrer et kort. Når budgivningen slutter, får vinneren en ordre, og kortet belastes.",
    ),
  },
  {
    icon: "clock",
    name: L("No last-second sniping", "Ingen bud i siste sekund"),
    line: L("A bid in the last three minutes gives the others three more.", "Et bud de siste tre minuttene gir de andre tre minutter til."),
  },
  {
    icon: "listChecks",
    name: L("Every lot in one place", "Alle verkene på ett sted"),
    line: L(
      "Follow each work's bids, take one out, or start a work's bidding again.",
      "Følg budene på hvert verk, ta ut et bud, eller start budgivningen på et verk på nytt.",
    ),
  },
];

const auction = () =>
  k.list({
    title: L(`Or let them bid. ${quiet("The highest bid takes it home.")}`, `Eller la dem by. ${quiet("Høyeste bud tar det med hjem.")}`),
    under: [
      { text: L("A real auction, in the same room.", "En ekte auksjon, i det samme rommet."), bold: true },
      { text: L(" Choose the works and when bidding ends. Bidding starts at the work's price.", " Velg verkene og når budgivningen slutter. Budgivningen starter på verkets pris.") },
    ],
    items: AUCTION(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. Questions: what a visitor needs (a browser; the list without 3D, D1047), where it goes (a page or an article of a store with its
// shop, D1047), what happens when the extension ends (the grid, D1047), who can bid (D1058, D1059), and the trial (D748 E5).
const questions = () =>
  k.questions({
    items: [
      {
        q: L("Do visitors need an app?", "Trenger besøkende en app?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          {
            text: L(
              " The room opens in the browser, on a computer or a phone. Where 3D is not available, they see the same works as a list.",
              " Rommet åpner i nettleseren, på datamaskin eller mobil. Der 3D ikke er tilgjengelig, ser de de samme verkene som en liste.",
            ),
          },
        ],
      },
      {
        q: L("Where can I put a showroom?", "Hvor kan jeg legge et visningsrom?"),
        a: [
          { text: L("On any page or article of your store.", "På hvilken som helst side eller artikkel i butikken din."), bold: true },
          { text: L(" Several pages can each have a room of their own works.", " Flere sider kan ha hvert sitt rom med egne verk.") },
        ],
      },
      {
        q: L("Who can bid in an auction?", "Hvem kan by på en auksjon?"),
        a: [
          { text: L("Signed-in visitors with a card kept.", "Innloggede besøkende med et lagret kort."), bold: true },
          { text: L(" Nothing is charged until they win.", " Ingenting belastes før de vinner.") },
        ],
      },
      {
        q: L("What if I stop the extension?", "Hva skjer hvis jeg avslutter utvidelsen?"),
        a: [
          { text: L("Nothing disappears.", "Ingenting forsvinner."), bold: true },
          {
            text: L(
              " The page shows the same works as a product grid, and the room comes back when you add the extension again.",
              " Siden viser de samme verkene som et produktrutenett, og rommet kommer tilbake når du legger til utvidelsen igjen.",
            ),
          },
        ],
      },
      {
        q: L("Can I try it first?", "Kan jeg prøve det først?"),
        a: [
          { text: L("Yes, free for 14 days.", "Ja, gratis i 14 dager."), bold: true },
          {
            text: L(
              " Start the trial from the page builder, where the showroom would be, or from Extensions in your account.",
              " Start prøveperioden fra sidebyggeren, der visningsrommet ville vært, eller fra Utvidelser i kontoen din.",
            ),
          },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 7. The end: the sign-up, and the plans (the kit's default link).
const end = () =>
  k.end({
    title: L(`Open your showroom. ${quiet("Hang the first work today.")}`, `Åpne visningsrommet ditt. ${quiet("Heng opp det første verket i dag.")}`),
    lead: [
      { text: L("Your products are already the works.", "Produktene dine er allerede verkene."), bold: true },
      { text: L(" Free for 14 days.", " Gratis i 14 dager.") },
    ],
  });

// The page's own CSS: the look (inkCss), and room for the showroom on the stage (its still picture and door take the stage's width).
const OWN = [`.kf-showroom{overflow:hidden}`];

function build() {
  return inkPageDoc({
    title: L("Showroom", "Visningsrom"),
    slug: "showroom",
    seo: {
      title: L("A 3D gallery room for your store | Kaizena Flow", "Et gallerirom i 3D for butikken din | Kaizena Flow"),
      description: L(
        "Hang your products as works in a 3D gallery room on your site. Visitors buy from the label, or bid in an auction. 14 days free.",
        "Heng opp produktene dine som verk i et gallerirom i 3D på nettstedet ditt. Besøkende kjøper fra etiketten eller byr på auksjon. 14 dager gratis.",
      ),
    },
    rows: [hero(), room(), hang(), sell(), auction(), questions(), end()],
    css: inkCss(...OWN),
  });
}

export const showroomPage = () => k.bilingual(build);

inkChecks("showroom", showroomPage);

it("holds a live showroom of the demo store's works, and leads to the sign-up and the account's extensions", () => {
  const page = JSON.stringify(showroomPage());
  expect(page).toContain('"type":"showroom"');
  expect(page).toContain(DEMO_WORKS.storeId);
  expect(page).toContain("/admin/account/extensions");
  expect(page).not.toContain('"href":"#');
});
