// Online courses (`/online-courses`, a new page for the header's Sell column), made in ink on 15 December 2026 for C4.3 (docs/courses.md
// section 4, D1005 and D1008): courses of lessons, sold on their own, on a course site of the owner's own with no store (C4.1), paid on
// Stripe's own page and refunded from *Course sales* (C4.2). Its one signature touch: as the window comes into view, the three students'
// rings fill one after the other to how far each is in the course (the course's *Students* tab, D998). It plays once (the builder's
// waypoint, `data-fx-in`), never with reduced motion; without it the rings stand at their values and the page reads fully.
//
// Its main action is the sign-up for extensions with Courses ticked (`/sign-up/extensions?with=courses`): Courses is sold on its own
// (C4.1, `commerce.extensions.standalone`, STANDALONE_SIGNUP_OPEN), and every workspace has the `courses` feature. The words stay *Get
// Started with Flow*, as every page's. Read aloud, slides and the presenter (C3b, D1001, D1002, D1004) work once the owner's Azure Speech key
// is in production's settings: the owner publishes this page after that. Held back: members-only courses in a workspace (it sells no plans),
// the course site's own domain and look, moving a workspace's courses into a store (both *Later*), the sitemap and search (C3, a store's
// site), and prices (the plans page has them). On 16 December 2026 the shape of a course came in (C5, D1015 to D1019): its own row, a
// question on certificates and the search description.
import { expect, it } from "vitest";

import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet, type Item } from "./ink-rows";

const k = inkSite("online-courses");
const { L } = k;

/** The sign-up for extensions with Courses ticked (src/components/platform-routes/sign-up-extensions.tsx, `?with=`). */
const SIGN_UP = { href: "/sign-up/extensions?with=courses" };

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero. Lessons with a video and text (C1), a free preview, a price paid once (C2: a pass, for good or for some days), a course site of
// one's own with no store (C4.1), 14 days free (EXTENSION_TRIAL_DAYS).
const hero = () =>
  k.hero({
    title: L(`Teach what you know. ${quiet("Sell it as a course.")}`, `Lær bort det du kan. ${quiet("Selg det som et kurs.")}`),
    lead: [
      { text: L("Online courses on a course site of your own.", "Nettkurs på en egen kursside."), bold: true },
      {
        text: L(
          " Lessons with video and text, a free first lesson, and one price, paid once. No online store needed, and 14 days free.",
          " Leksjoner med video og tekst, en gratis første leksjon og én pris, betalt én gang. Du trenger ingen nettbutikk, og de første 14 dagene er gratis.",
        ),
      },
    ],
    action: SIGN_UP,
    link: { text: L("Already on Flow? Add it to your account", "Bruker du Flow allerede? Legg den til kontoen din"), href: "/admin/account/extensions" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: a published course (C1) with its students and how far each is (*Students*, D998: who started or bought, how far,
// the last lesson), its lessons with their minutes and the free preview (C1), and its sales (*Course sales*, D1008). The menu is the
// workspace's (Courses, Course sales, Settings). The names and figures are an illustration (D916); a sale shows no price (the claims filter).
/** How far each student is, in per cent: the rings' values, and the CSS's. */
const FAR = [100, 60, 20];
const STUDENTS = () => [
  { text: L("Ingrid · finished", "Ingrid · ferdig"), value: FAR[0] },
  { text: L("Lars · 3 of 5", "Lars · 3 av 5"), value: FAR[1] },
  { text: L("Sofie · 1 of 5", "Sofie · 1 av 5"), value: FAR[2] },
];

const stage = () =>
  k.stage(
    [
      k.win({
        bar: L("Courses", "Kurs"),
        side: [L("Courses", "Kurs"), L("Course sales", "Kurssalg"), L("Settings", "Innstillinger")],
        parts: [
          { kind: "title", title: L("Sourdough at home", "Surdeig hjemme"), aside: L("Published", "Publisert"), asideTone: "accent", asidePill: true },
          { kind: "briefing", icon: "users", title: L("Students", "Elever"), lines: 0 },
          { kind: "rings", items: STUDENTS() },
          {
            kind: "rows",
            icon: "video",
            title: L("Lessons", "Leksjoner"),
            half: true,
            boxed: true,
            items: [
              { text: L("Your starter · free preview", "Surdeigsstarteren · gratis"), tone: "accent" },
              { text: L("The first dough · 12 min", "Den første deigen · 12 min"), tone: "neutral" },
              { text: L("Shaping · 10 min", "Forming · 10 min"), tone: "neutral" },
            ],
          },
          {
            kind: "rows",
            icon: "creditCard",
            title: L("Course sales", "Kurssalg"),
            half: true,
            boxed: true,
            items: [
              { text: L("Ingrid · paid today", "Ingrid · betalt i dag"), tone: "success" },
              { text: L("Lars · paid yesterday", "Lars · betalt i går"), tone: "success" },
              { text: L("Sofie · paid Monday", "Sofie · betalt mandag"), tone: "success" },
            ],
          },
        ],
        alt: L(
          "A course in Kaizena Flow: its three students' rings fill to how far each has come, beside the course's lessons with a free preview and its sales.",
          "Et kurs i Kaizena Flow: ringene til de tre elevene fylles til hvor langt hver har kommet, ved siden av kursets leksjoner med en gratis forsmak og salget.",
        ),
        extra: { motion: { enter: { effect: "fade", trigger: "view", speed: "fast" }, scroll: { effect: "scale-down", intensity: "subtle" } } },
      }),
    ],
    { className: "kf-courses" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. Making a course: lessons in order with a video link, text and minutes (C1), a free preview (C1), who may take it (C1 and C2: anyone,
// anyone who gives their email, or paid; members only in a store), read aloud, slides and a presenter (C3b), the AI manager's
// `write_course`, `write_lesson` and `publish_course` (C3), which publishes only as far as the owner lets it.
const MAKE = (): Item[] => [
  {
    icon: "video",
    name: L("Lessons in order", "Leksjoner i rekkefølge"),
    line: L(
      "Each lesson has its video, its text and its minutes. Move them up or down until the order is right.",
      "Hver leksjon har sin video, sin tekst og sine minutter. Flytt dem opp eller ned til rekkefølgen sitter.",
    ),
  },
  {
    icon: "eye",
    name: L("A free first lesson", "En gratis første leksjon"),
    line: L("Mark any lesson as a free preview, and anyone can take it before they buy.", "Merk en hvilken som helst leksjon som gratis forsmak, så kan alle ta den før de kjøper."),
  },
  {
    icon: "lock",
    name: L("Free, for an email, or paid", "Gratis, for en e-post eller betalt"),
    line: L(
      "Choose for each course: free for anyone, free for anyone who gives their email, or one price paid once.",
      "Velg for hvert kurs: gratis for alle, gratis for den som oppgir e-posten sin, eller én pris betalt én gang.",
    ),
  },
  {
    icon: "headphones",
    name: L("Read aloud, with slides", "Lest opp, med lysbilder"),
    line: L(
      "An AI voice reads a lesson aloud and its points turn into slides. An AI presenter can present it too, and learners are told it is AI.",
      "En KI-stemme leser leksjonen høyt, og hovedpunktene blir lysbilder. En KI-presentatør kan også presentere den, og elevene får vite at det er KI.",
    ),
  },
  {
    icon: "sparkles",
    name: L("Written with the AI manager", "Skrevet med KI-sjefen"),
    line: L(
      "Tell it what the course is about. It writes the course and its lessons, and you read them before they go live.",
      "Fortell hva kurset handler om. Den skriver kurset og leksjonene, og du leser dem før de publiseres.",
    ),
  },
];

const make = () =>
  k.list({
    title: L(`Make it once. ${quiet("Teach it every day.")}`, `Lag det én gang. ${quiet("Undervis hver dag.")}`),
    under: [
      { text: L("A course is lessons in order.", "Et kurs er leksjoner i rekkefølge."), bold: true },
      { text: L(" Start with one, and publish when it is ready.", " Start med én, og publiser når det er klart.") },
    ],
    items: MAKE(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. Learners and sales: a one-time code by email, no password (the site's sign-in), *Done, next lesson* (C1), *Your courses* on their
// account (C1), Stripe's own page and back in the course, opened (D1008), *Students* (D998), *Course sales* and a refund of the whole order
// that ends the pass (D1008).
const LEARN = (): Item[] => [
  {
    icon: "mail",
    name: L("No password", "Uten passord"),
    line: L("Learners sign in with a one-time code sent by email.", "Elevene logger inn med en engangskode på e-post."),
  },
  {
    icon: "listChecks",
    name: L("Done, next lesson", "Ferdig, neste leksjon"),
    line: L("One press marks a lesson done and opens the next. Their account keeps where they stopped.", "Ett trykk merker leksjonen som ferdig og åpner den neste. Kontoen husker hvor de slapp."),
  },
  {
    icon: "creditCard",
    name: L("Paid on Stripe", "Betalt med Stripe"),
    line: L(
      "Connect Stripe in Payments. Learners pay on Stripe's own page and land back in the course, opened.",
      "Koble til Stripe under Betalinger. Elevene betaler på Stripes egen side og kommer rett tilbake til kurset, åpent.",
    ),
  },
  {
    icon: "users",
    name: L("Students and sales", "Elever og salg"),
    line: L(
      "See who started or bought each course and how far they are. A full refund is one press away and ends their access.",
      "Se hvem som har startet eller kjøpt hvert kurs, og hvor langt de har kommet. En full refusjon er ett trykk unna og avslutter tilgangen.",
    ),
  },
];

const learn = () =>
  k.band({
    title: L(`Learners keep their place. ${quiet("You see how far they are.")}`, `Elevene beholder plassen sin. ${quiet("Du ser hvor langt de er.")}`),
    under: [
      { text: L("Your courses have a site of their own.", "Kursene dine får en egen side."), bold: true },
      { text: L(" It takes its address from your business's name.", " Den får adressen sin fra navnet på virksomheten din.") },
    ],
    facts: LEARN(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. The shape of a course (C5): sections, headings over the lessons that follow them (D1015); lessons that open days after the learner
// starts or on a date, with an email the morning one opens (D1016); a quiz at a lesson's end, its questions written by the AI from the
// lesson and changed one by one, practice or a step to pass (D1018); a certificate for every lesson done and every quiz passed, its own
// page to print, save as a PDF or share by its link (D1019).
const SHAPE = (): Item[] => [
  {
    icon: "book",
    name: L("Sections", "Deler"),
    line: L("Group the lessons under headings, such as Week 1 and Week 2.", "Del leksjonene inn under overskrifter, for eksempel Uke 1 og Uke 2."),
  },
  {
    icon: "calendar",
    name: L("Lessons that open over time", "Leksjoner som åpner etter hvert"),
    line: L(
      "Open a lesson days after a learner starts, or on a date. They get an email the morning it opens.",
      "La en leksjon åpne noen dager etter at eleven starter, eller på en dato. Eleven får en e-post den morgenen den åpner.",
    ),
  },
  {
    icon: "listChecks",
    name: L("Quizzes", "Quizer"),
    line: L(
      "End a lesson with a quiz. AI writes the questions from the lesson, and you change any of them. Make it practice, or a step they pass to go on.",
      "Avslutt en leksjon med en quiz. KI skriver spørsmålene ut fra leksjonen, og du endrer de du vil. Gjør den til øving, eller til et steg de må bestå for å gå videre.",
    ),
  },
  {
    icon: "award",
    name: L("A certificate at the end", "Et kursbevis til slutt"),
    line: L(
      "Learners who finish every lesson and pass every quiz get a certificate to print, save as a PDF or share by its link.",
      "Elever som fullfører alle leksjonene og består alle quizene, får et kursbevis de kan skrive ut, lagre som PDF eller dele med en lenke.",
    ),
  },
];

const shape = () =>
  k.list({
    title: L(`Lead them to the end. ${quiet("Give them proof they got there.")}`, `Led dem helt i mål. ${quiet("Gi dem bevis på at de kom dit.")}`),
    under: [
      { text: L("A course with a shape.", "Et kurs med en form."), bold: true },
      { text: L(" Sections, lessons that open over time, quizzes and a certificate at the end.", " Deler, leksjoner som åpner etter hvert, quizer og et kursbevis til slutt.") },
    ],
    items: SHAPE(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. Works with: in a store, a course can be for members with a plan (D912, the store's subscriptions), and a page or an article can be
// locked the same way (locked content, D974 to D994). The AI manager: `courses_overview` reads how far the students are, `narrate_course`.
const works = () =>
  k.worksWith({
    pairs: [
      {
        icon: "rotateCcw",
        name: L("Subscriptions", "Abonnementer"),
        line: L("In a store that sells subscriptions, a course can be for members with a plan.", "I en butikk som selger abonnementer, kan et kurs være for medlemmer med en plan."),
        href: "/selling-subscriptions",
        link: L("See subscriptions", "Se abonnementer"),
      },
      {
        icon: "book",
        name: L("Page builder", "Sidebyggeren"),
        line: L(
          "On a store's website, lock a page or an article the same way: for an email, for members or for a price.",
          "På en butikks nettsted låser du en side eller en artikkel på samme måte: for en e-post, for medlemmer eller for en pris.",
        ),
        href: "/page-builder",
        link: L("See the page builder", "Se sidebyggeren"),
      },
    ],
    ai: L("Ask it to write a course on what you know, read it aloud, or tell you how far your students are.", "Be den skrive et kurs om det du kan, lese det høyt, eller fortelle hvor langt elevene har kommet."),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 7. Questions: no store (C4.1), how learners pay (D1008: the account's own Stripe, Stripe's own page), free courses (C1), refunds (D1008),
// how long a bought course stays theirs (C2: for good, or the days the owner sets), certificates (D1019: on unless the owner turns them off
// for a course, withdrawn from *Students*).
const questions = () =>
  k.questions({
    items: [
      {
        q: L("Do I need an online store?", "Trenger jeg en nettbutikk?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          { text: L(" Courses works on its own, on a course site of your own. Learners sign in, buy and take the course there.", " Kurs fungerer alene, på en egen kursside. Elevene logger inn, kjøper og tar kurset der.") },
        ],
      },
      {
        q: L("How do learners pay?", "Hvordan betaler elevene?"),
        a: [
          { text: L("On Stripe's own page.", "På Stripes egen side."), bold: true },
          { text: L(" Connect your Stripe account in Payments, and the course opens as soon as they have paid.", " Koble til Stripe-kontoen din under Betalinger, så åpner kurset seg så snart de har betalt.") },
        ],
      },
      {
        q: L("How long is a course theirs?", "Hvor lenge har de kurset?"),
        a: [
          { text: L("For good, or for the days you choose.", "For alltid, eller i så mange dager du velger."), bold: true },
          { text: L(" They can go through it again whenever they like.", " De kan gå gjennom det igjen når de vil.") },
        ],
      },
      {
        q: L("Can I refund a learner?", "Kan jeg refundere en elev?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          { text: L(" Course sales refunds the whole purchase, and the learner's access ends.", " Kurssalg refunderer hele kjøpet, og tilgangen til eleven avsluttes.") },
        ],
      },
      {
        q: L("Do learners get a certificate?", "Får elevene et kursbevis?"),
        a: [
          { text: L("Yes, when they finish.", "Ja, når de er ferdige."), bold: true },
          {
            text: L(
              " Every lesson done and every quiz passed gives them a certificate with their name. Turn it off for a course, or withdraw one, whenever you like.",
              " Når alle leksjonene er gjort og alle quizene bestått, får de et kursbevis med navnet sitt. Du kan slå det av for et kurs, eller trekke tilbake et kursbevis, når du vil.",
            ),
          },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 8. The end: the Courses sign-up, and the plans (the kit's default link).
const end = () =>
  k.end({
    title: L(`Make the first course. ${quiet("Sell it when it's ready.")}`, `Lag det første kurset. ${quiet("Selg det når det er klart.")}`),
    lead: [
      { text: L("Start with the lesson you could teach in your sleep.", "Start med leksjonen du kunne holdt i søvne."), bold: true },
      { text: L(" Free for 14 days.", " Gratis i 14 dager.") },
    ],
    action: SIGN_UP,
  });

// The page's own CSS: the look (inkCss), then the signature touch. A ring is drawn as a conic gradient in the window's own style; here it reads a
// registered custom property (`--kf-ring`, each ring's value) so it can fill. With motion, once the window is in view (`[data-fx-in]`), each ring
// fills from nothing to its value, one after the other. The track is the window's own fill colour (app-preview-view.tsx, `FILL`).
const C = ".kf-courses .kz-app-preview";
const RING = `${C} .grid-cols-3>div>span.size-16`;
const FILL = "color-mix(in srgb,var(--muted) 20%,transparent)";
const OWN = [
  // The builder's CSS takes no "<": the escape `\3c ` writes it inside the quotes.
  `@property --kf-ring{syntax:"\\3c percentage>";inherits:false;initial-value:0%}`,
  `${RING}{background:conic-gradient(var(--accent) var(--kf-ring),${FILL} 0)!important}`,
  FAR.map((value, i) => `${C} .grid-cols-3>div:nth-child(${i + 1})>span.size-16{--kf-ring:${value}%}`).join(""),
  `@keyframes kf-ring{from{--kf-ring:0%}}`,
  `@media (prefers-reduced-motion:no-preference){`,
  FAR.map((_, i) => `.kf-courses [data-fx-in] .grid-cols-3>div:nth-child(${i + 1})>span.size-16{animation:kf-ring 1.6s ${0.4 + i * 0.5}s cubic-bezier(.3,.7,.3,1) both}`).join(""),
  `}`,
];

function build() {
  return inkPageDoc({
    title: L("Online courses", "Nettkurs"),
    slug: "online-courses",
    seo: {
      title: L("Sell online courses on your own course site | Kaizena Flow", "Selg nettkurs på en egen kursside | Kaizena Flow"),
      description: L(
        "Online courses with video lessons, quizzes and a certificate at the end, for one price paid on Stripe. No online store needed. 14 days free.",
        "Nettkurs med videoleksjoner, quizer og kursbevis til slutt, for én pris betalt med Stripe. Ingen nettbutikk trengs. 14 dager gratis.",
      ),
    },
    rows: [hero(), stage(), make(), learn(), shape(), works(), questions(), end()],
    css: inkCss(...OWN),
  });
}

export const onlineCoursesPage = () => k.bilingual(build);

// Kaizena Flow (the window's side title) reads the same in Norwegian.
inkChecks("online-courses", onlineCoursesPage, { sameInNb: 1 });

it("leads to the Courses sign-up and fills its rings only in view", () => {
  const page = JSON.stringify(onlineCoursesPage());
  expect(page).toContain("/sign-up/extensions?with=courses");
  expect(page).not.toContain('"href":"#');
  expect(page).toContain('"trigger":"view"');
  const css = onlineCoursesPage().css as string;
  expect(css).toContain("prefers-reduced-motion:no-preference");
  // Without motion each ring stands at its value.
  for (const value of FAR) expect(css).toContain(`--kf-ring:${value}%`);
});
