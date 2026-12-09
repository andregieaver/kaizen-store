// Social media (`/social-media`), a new page of 9 December 2026 from the approved site map (docs/site-pages/site-map.md, *The pages*: "Posts
// and pictures made from the products, published on the owner's yes. Touch: a week of posts drafted from three products, waiting for a
// yes"). The social media manager (D870, docs/social-manager.md) was sold with no page: a price card and one line on `/crm`.
//
// Every line is built; its source is beside it (docs/rules/admin/marketing.md, *The social post creator* to *The social media adviser's
// weekly review*; docs/social-manager.md, the *as built* notes of S1.2 to S3.6). Its one moment: in the product's window the week's posts
// are written one after another from three products, each waiting in the owner's Saffron box for a yes (the page's CSS, never with
// reduced motion).
//
// Held back: public posts on TikTok (private until TikTok has audited the app, S3.5), A/B tests of captions and pictures (a later step,
// docs/social-manager.md 6), and the price (`/pricing` holds it). Posting to other businesses' Instagram and Facebook accounts needs Meta's
// App Review (docs/social-manager.md S3.1), which is outside the code: the page says what the product does, not when Meta allows it.
import { expect, it } from "vitest";

import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet } from "./ink-rows";

const k = inkSite("social-media");
const { L } = k;

const hero = () =>
  k.hero({
    title: L(`Posts made from your products. ${quiet("Out on your yes.")}`, `Innlegg laget av produktene dine. ${quiet("Ute når du sier ja.")}`),
    lead: [
      // POST_CHANNELS (C1): Instagram, Facebook, Pinterest, TikTok and LinkedIn, in the store's voice (`brandGuide()`).
      {
        text: L("A week of posts for Instagram, Facebook, Pinterest, TikTok and LinkedIn, in your brand.", "En uke med innlegg for Instagram, Facebook, Pinterest, TikTok og LinkedIn, i din stil."),
        bold: true,
      },
      // S2.4 (*Approve the week*), S3.2 (an approved post goes out on its planned day).
      { text: L(" You read them, say yes, and each goes out on its day.", " Du leser dem, sier ja, og hvert innlegg går ut på sin dag.") },
    ],
    // No owner article on social posts in the docs portal (content/docs/owners has none): the closest way to see it is the AI manager's
    // page, whose social media adviser plans the week (docs/rules/admin/marketing.md, *The social media adviser*).
    link: { text: L("See how the AI manager plans your posts", "Se hvordan KI-sjefen planlegger innleggene"), href: "/store-manager" },
  });

// *Your posting plan* (S2.4, `socialCalendar()`): the adviser's slots this week with a draft each, written from products (C1) and
// waiting for a yes; the pictures' check (S2.3). The figures are an illustration (D916).
const stage = () =>
  k.stage(
    [
      k.win({
        bar: L("Social posts", "Innlegg i sosiale medier"),
        side: [L("Social posts", "Innlegg i sosiale medier"), L("Broadcasts", "Nyhetsbrev"), L("Product feeds", "Produktfeeder"), L("Creators", "Skapere")],
        parts: [
          { kind: "title", title: L("Your posting plan", "Planen for innleggene dine"), aside: L("This week", "Denne uka"), asideTone: "accent", asidePill: true },
          {
            kind: "checklist",
            title: L("Waiting for your yes", "Venter på ditt ja"),
            mark: "box",
            divided: true,
            boxed: true,
            items: [
              { text: L("Monday, Instagram: the wool scarf, as a carousel", "Mandag, Instagram: ullskjerfet, som karusell"), done: false },
              { text: L("Tuesday, Facebook: winter mittens for the cold days", "Tirsdag, Facebook: votter til de kalde dagene"), done: false },
              { text: L("Wednesday, Pinterest: the fjord blanket on a sofa", "Onsdag, Pinterest: fjordpleddet på en sofa"), done: false },
              { text: L("Thursday, TikTok: the scarf in a short video", "Torsdag, TikTok: skjerfet i en kort video"), done: false },
              { text: L("Friday, LinkedIn: how the blanket is made", "Fredag, LinkedIn: slik lages pleddet"), done: false },
            ],
          },
          {
            kind: "rows",
            icon: "tag",
            title: L("From three products", "Fra tre produkter"),
            half: true,
            boxed: true,
            items: [
              { text: L("Wool scarf", "Ullskjerf"), tone: "accent" },
              { text: L("Winter mittens", "Votter"), tone: "accent" },
              { text: L("Fjord blanket", "Fjordpledd"), tone: "accent" },
            ],
          },
          {
            kind: "rows",
            icon: "eye",
            title: L("Pictures checked", "Bildene sjekket"),
            half: true,
            boxed: true,
            items: [
              { text: L("5 of 5 look right", "5 av 5 ser riktige ut"), tone: "success" },
              { text: L("Prices from your store", "Priser fra butikken"), tone: "success" },
            ],
          },
        ],
        alt: L(
          "The social media manager's posting plan in Kaizena Flow: five posts for the week, one a day on Instagram, Facebook, Pinterest, TikTok and LinkedIn, written from three products and waiting for the owner's yes, their pictures checked.",
          "Publiseringsplanen i Kaizena Flows sosiale medier: fem innlegg denne uka, ett om dagen på Instagram, Facebook, Pinterest, TikTok og LinkedIn, skrevet fra tre produkter og ventende på eierens ja, med bildene sjekket.",
        ),
      }),
    ],
    { className: "kf-week" },
  );

// How a week goes, in its order: plan, write, draw, check, approve, review.
const week = () =>
  k.list({
    title: L(`A week of posts. ${quiet("Ready on Monday.")}`, `En uke med innlegg. ${quiet("Klar på mandag.")}`),
    under: [
      // S2.4: Homer's one button a week writes the slots, then approves the week.
      { text: L("One press writes the week, and one more says yes to it.", "Ett trykk skriver uka, og ett til sier ja til den."), bold: true },
      { text: L(" Every post can still be read, changed or held back on its own.", " Hvert innlegg kan fortsatt leses, endres eller holdes tilbake hver for seg.") },
    ],
    items: [
      // S1.3 (`socialFacts()`: 28 days' sales, margins, stock, channels, posts), S1.4 (two weeks; a product low on stock never pushed).
      {
        icon: "activity",
        name: L("A plan from your figures", "En plan ut fra tallene dine"),
        line: L(
          "The adviser reads your sales, margins, stock and how your posts did, and plans the next two weeks. A product running low is never pushed.",
          "Rådgiveren leser salget, marginene, lageret og hvordan innleggene gikk, og planlegger de neste to ukene. Et produkt som snart er tomt, blir aldri presset.",
        ),
      },
      // C1: words per channel in the brand's voice; the price line is the store's (`priceLines()`), the link `postLink()`'s (S1.1).
      {
        icon: "sparkles",
        name: L("Words in your voice", "Ord i din stil"),
        line: L(
          "Each channel gets its own words in your brand's voice, the price as your store shows it, and a link that counts the visits and orders it brings.",
          "Hver kanal får egne ord i merkevarens stil, prisen slik butikken viser den, og en lenke som teller besøkene og bestillingene den gir.",
        ),
      },
      // C2 (`socialPicture()`: the product photo, title, price, theme colours, fonts and logo), S2.1 (a scene), S2.1b (carousel, Story), S2.5 (video).
      {
        icon: "camera",
        name: L("Pictures from your own photos", "Bilder av dine egne foto"),
        line: L(
          "A post's picture is your product photo with its name and price, in your theme's colours and fonts. Make it a scene, a carousel, a Story or a short video.",
          "Bildet i et innlegg er produktbildet ditt med navn og pris, i temaets farger og skrifter. Gjør det til en scene, en karusell, en historie eller en kort video.",
        ),
      },
      // S2.3: each picture looked at as it will be posted; a failed post is left out of *Approve the week*.
      {
        icon: "eye",
        name: L("Checked before you see it", "Sjekket før du ser det"),
        line: L("AI looks at every picture as it will be posted, and a post that fails waits for you on its own.", "KI ser på hvert bilde slik det blir postet, og et innlegg som ikke består, venter på deg for seg selv."),
      },
      // S3.1 to S3.6: published to the connected channels; S3.2: queued for its planned day.
      {
        icon: "calendar",
        name: L("Out on its day", "Ute på sin dag"),
        line: L("Say yes to the week or to one post. Each goes out on its day to the channels you connected, or you copy it in yourself.", "Si ja til uka eller til ett innlegg. Hvert går ut på sin dag til kanalene du har koblet til, eller du limer det inn selv."),
      },
      // S1.5: Monday's email: posts written and copied, tagged posts' visits, orders and sales against the week before, the plan ahead.
      {
        icon: "mail",
        name: L("A review every Monday", "En gjennomgang hver mandag"),
        line: L("An email with what your posts brought in against the week before, and the plan for the week ahead.", "En e-post med hva innleggene ga mot uka før, og planen for uka som kommer."),
      },
    ],
  });

// The owner's rules and the channels' own figures.
const rules = () =>
  k.band({
    title: L(`Let it post on its own. ${quiet("Within your rules.")}`, `La den poste selv. ${quiet("Innenfor reglene dine.")}`),
    under: [
      // S3.3: the owner's switch, off by default.
      { text: L("Off until you switch it on.", "Av til du slår den på."), bold: true },
      { text: L(" Then a post whose picture passed the check goes out on its day without asking.", " Da går et innlegg der bildet besto sjekken ut på sin dag uten å spørre.") },
    ],
    facts: [
      // S3.3: posts a day per channel (1) and quiet hours (21:00 to 08:00), set under Customise.
      { icon: "clock", name: L("Your limits", "Dine grenser"), line: L("How many posts a day on each channel, and the quiet hours when nothing goes out.", "Hvor mange innlegg om dagen på hver kanal, og de stille timene da ingenting går ut.") },
      // S3.3: never a post about a product unpublished or out when it is due (read again at posting).
      { icon: "shieldCheck", name: L("Checked again", "Sjekket på nytt"), line: L("A post about a product that has run out or left the store waits for you instead.", "Et innlegg om et produkt som er tomt eller tatt ut av butikken, venter på deg i stedet.") },
      // D898 C3: a post's picture edited in the owner's own Canva.
      { icon: "paintbrush", name: L("Edit in Canva", "Rediger i Canva"), line: L("Open a post's picture in your own Canva, and the post uses your copy.", "Åpne bildet i et innlegg i din egen Canva, så bruker innlegget din versjon.") },
      // S1.2, S1.2b: the store's own Instagram and Facebook posts' figures, never who saw or liked them.
      { icon: "users", name: L("How posts did", "Hvordan innleggene gikk"), line: L("Reach and reactions of your own Instagram and Facebook posts, never who saw them.", "Rekkevidde og reaksjoner på dine egne innlegg på Instagram og Facebook, aldri hvem som så dem.") },
    ],
  });

const works = () =>
  k.worksWith({
    pairs: [
      // C1 (posts from a product's facts in the main market), S1.4 (a product low on stock never pushed).
      {
        icon: "store",
        name: L("Online store", "Nettbutikk"),
        line: L("Posts are written from your products and pages, with each price as your store shows it.", "Innleggene skrives ut fra produktene og sidene dine, med hver pris slik butikken viser den."),
        href: "/selling-products",
        link: L("See the online store", "Se nettbutikken"),
      },
      // S1.1, D870: a post's tagged link; `postReport()` follows it to each post's orders and profit (docs/analytics.md "Post").
      {
        icon: "activity",
        name: L("Analytics", "Analyse"),
        line: L("Each post's link is followed to the visits, orders and profit it brought.", "Lenken i hvert innlegg følges til besøkene, bestillingene og fortjenesten den ga."),
        href: "/analytics",
        link: L("See analytics", "Se analyse"),
      },
    ],
    // social_plan, write_social_posts, publish_social_post (src/lib/owner-tools.ts); publishing on a yes or the owner's rules (S3.3).
    ai: L(
      "Ask it to plan or write posts in a sentence. Posting waits for your yes, unless you switched on posting within your rules.",
      "Be den planlegge eller skrive innlegg i én setning. Postingen venter på ditt ja, med mindre du har slått på posting innenfor reglene dine.",
    ),
  });

const questions = () =>
  k.questions({
    items: [
      // S3.1 to S3.6; S3.5: TikTok posts private (`SELF_ONLY`) until TikTok audits the app.
      {
        q: L("Which channels can it post to?", "Hvilke kanaler kan den poste til?"),
        a: [
          { text: L("Instagram, Facebook Pages, Pinterest, LinkedIn and TikTok.", "Instagram, Facebook-sider, Pinterest, LinkedIn og TikTok."), bold: true },
          { text: L(" Posts to TikTok stay private until TikTok has reviewed our app.", " Innlegg på TikTok er private til TikTok har godkjent appen vår.") },
        ],
      },
      // C1: the model never writes a price, a stock level or a link; every caption passes `postClaims()`.
      {
        q: L("Can the AI get a price wrong?", "Kan KI-en ta feil av en pris?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          { text: L(" The price and the link come from your store. The AI writes only the words, and they are checked before they are kept.", " Prisen og lenken kommer fra butikken. KI-en skriver bare ordene, og de sjekkes før de lagres.") },
        ],
      },
      // C2 (drawn by code from the product's own photo, never by a picture model), S2.1 (a scene made only on request, kept as AI-made).
      {
        q: L("Are the pictures made by AI?", "Er bildene laget av KI?"),
        a: [
          { text: L("Only if you ask.", "Bare hvis du ber om det."), bold: true },
          { text: L(" A post's picture is drawn from your own photo. A scene is made by AI when you press for one, and kept in your library marked as AI-made.", " Bildet i et innlegg tegnes av ditt eget foto. En scene lages av KI når du trykker for det, og lagres i biblioteket merket som KI-laget.") },
        ],
      },
      // C1: posts to copy by hand (`copyText()`), the link apart for a channel that opens none in a post.
      {
        q: L("Can I post by hand instead?", "Kan jeg poste for hånd i stedet?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          { text: L(" Copy a post's words and picture into the channel yourself, and its link still counts what it brings.", " Kopier ordene og bildet inn i kanalen selv, så teller lenken fortsatt det den gir.") },
        ],
      },
      // STORE_ONLY_EXTENSIONS (src/lib/extensions.ts): it writes from a store's products and figures.
      {
        q: L("Do I need an online store?", "Trenger jeg en nettbutikk?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          { text: L(" The social media manager writes from your store's products, pages and figures, so it comes with a store.", " Sosiale medier skriver ut fra butikkens produkter, sider og tall, så den hører til en butikk.") },
        ],
      },
    ],
  });

const end = () =>
  k.end({
    title: L("Plan next week's posts today.", "Planlegg neste ukes innlegg i dag."),
    lead: [
      { text: L("Read them, then say yes to the week in one press.", "Les dem, og si ja til uka med ett trykk."), bold: true },
      // EXTENSION_TRIAL_DAYS (src/lib/extensions.ts): 14.
      { text: L(" The social media manager is free for 14 days.", " Sosiale medier er gratis i 14 dager.") },
    ],
  });

// The page's own CSS: the week's posts are written one after another (each line comes in), the owner's boxes waiting beside them.
export const PAGE_CSS = inkCss(
  `@keyframes kf-in{from{opacity:0;transform:translateY(6px)}}`,
  `@media (prefers-reduced-motion:no-preference){.kf-week .content-start>:nth-child(2) li{animation:kf-in .6s cubic-bezier(.2,.7,.2,1) both}`,
  [1, 2, 3, 4, 5].map((n) => `.kf-week .content-start>:nth-child(2) li:nth-child(${n}){animation-delay:${(0.8 + n * 0.45).toFixed(2)}s}`).join("") + "}",
);

function build() {
  return inkPageDoc({
    title: L("Social media", "Sosiale medier"),
    slug: "social-media",
    seo: {
      title: L("Social media manager: Kaizena Flow", "Sosiale medier: Kaizena Flow"),
      description: L(
        "A week of posts for Instagram, Facebook, Pinterest, TikTok and LinkedIn, made from your products and posted on your yes.",
        "En uke med innlegg for Instagram, Facebook, Pinterest, TikTok og LinkedIn, laget av produktene dine og postet når du sier ja.",
      ),
    },
    rows: [hero(), stage(), week(), rules(), works(), questions(), end()],
    css: PAGE_CSS,
  });
}

export const socialMediaPage = () => k.bilingual(build);

inkChecks("social-media", socialMediaPage, { sameInNb: 1 });

it("writes the week's posts in one by one, only with motion allowed", () => {
  expect(PAGE_CSS).toContain("@media (prefers-reduced-motion:no-preference){.kf-week");
  expect(JSON.stringify(socialMediaPage())).toContain("kf-stage kf-week");
});
