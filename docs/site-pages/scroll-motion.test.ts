// Scroll motion (`/page-builder/scroll-motion`, new on 12 December 2026): the owner asked for a show page of every scroll motion effect
// the page builder has, made spectacular. Every moving thing on it is a builder setting on a row, column or component (D128's scroll
// effects and background effects, D961's scroll paths, D534's layers with depth), never code of its own, so the page is what the builder
// does: open it in the builder, turn on *Preview motion*, and the canvas moves as the page does.
//
// The ink look (docs/site-design.md, section 0) holds, with one change the page's subject asks for: here motion is the point, so parts move
// as the page scrolls throughout, where other pages move only their hero and windows. Nothing moves by itself, and visitors who ask for
// less motion see every part still in its place (`prefers-reduced-motion`, motion.css). Its one crafted thing is the chorus: four words
// as large as the screen allows, each coming in on its own scroll path and leaving on another.
//
// Every line's source is beside it: the effects' names and hints are the builder's (SCROLL_EFFECTS and BACKGROUND_EFFECTS in
// src/lib/motion.ts, their Norwegian in src/lib/admin-messages/blocks.nb.ts `motion.terms` and `motion.hints`); the scroll path's ways,
// waypoints and eases are its Motion tab's (`blocksPanel.scrollPath`, the presets in src/lib/motion-path.ts); D961 and
// docs/scroll-paths.md say what a path does.
import { expect, it } from "vitest";

import { FROM_THE_RIGHT, type PartMotion, type ScrollPath, type ScrollPose } from "../../src/lib/motion";
import { PATH_PRESETS_IN, PATH_PRESETS_OUT } from "../../src/lib/motion-path";
import { BACKDROP, GRAPHITE, INK, MIST, PAPER, SEAM, STONE, px } from "./ink";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet } from "./ink-rows";
import { margin, pad } from "./parts";

const k = inkSite("scroll-motion");
const { L, id } = k;

/** The free try: `/admin/try`, a store of the visitor's own with no account (D457). */
const TRY = "/admin/try";

/** A part's motion: a scroll path from a pose, with the rest of the path's settings. */
const path = (from: ScrollPose, rest: Omit<ScrollPath, "in"> = {}): PartMotion => ({ scroll: { effect: "path", path: { in: from, ...rest } } });
/** A part's motion: one of the fixed scroll effects, at the strength the page shows them at. */
const effect = (name: string, intensity = "strong") => ({ scroll: { effect: name, intensity } }) as PartMotion;

const border = { style: "solid", color: SEAM, width: { top: 1, left: 1, right: 1, bottom: 1 } };

/**
 * A specimen: a Graphite tile (a column) that does what it names, with its icon, its name and the builder's own line for it. `motion`
 * is the column's; `extra` adds to the column (a background that moves, a height).
 */
const tile = (icon: string, name: string, line: string, motion: PartMotion | undefined, extra: Record<string, unknown> = {}) => ({
  id: id(),
  radius: 20,
  border,
  background: { type: "color", color: GRAPHITE },
  style: pad(28, 28, 30),
  at: { sm: { style: pad(24, 20, 26) } },
  ...(motion ? { motion } : {}),
  blocks: [
    { ...k.named(icon, name), iconSize: "lg", gap: 14, typography: { text: { color: PAPER, size: px(21), weight: 600 } } },
    k.words([{ text: line }], { size: 16, extra: { style: margin(-4, 0, 0, 0) } }),
  ],
  ...extra,
});

/** A section's head: its headline and the paragraph under it, in a column of its own over the tiles. */
const head = (title: string, under: { text: string; bold?: boolean }[]) => ({ id: id(), style: pad(0, 0, 24), blocks: [k.headline(title), k.under(under)] });

/**
 * A section: its head on the first line, then lines of tiles (`lines`, the count on each), on Ink; on a tablet the tiles two or three to a
 * line (`tablet`), on a phone one under another.
 */
const section = (o: { head: ReturnType<typeof head>; tiles: unknown[]; lines: string[]; tablet: string[]; htmlId?: string; top?: number }) => ({
  id: id(),
  type: "row",
  layout: "1",
  moreLines: o.lines,
  ...(o.htmlId ? { htmlId: o.htmlId } : {}),
  gap: 20,
  contentMax: 1200,
  style: pad(o.top ?? 120, 24, 40),
  background: { type: "color", color: INK },
  at: { md: { gap: 16, moreLines: o.tablet }, sm: { gap: 16, contentMax: 440, style: pad(72, 20, 24) } },
  columns: [o.head, ...o.tiles],
});

const hero = () =>
  k.hero({
    // D961: a path runs backwards when the page is scrolled up.
    title: L(`Pages that move as you scroll. ${quiet("And back again.")}`, `Sider som beveger seg når du ruller. ${quiet("Og tilbake igjen.")}`),
    lead: [
      // SCROLL_EFFECTS (D128) on rows, columns and components; the scroll path's hint (D961).
      {
        text: L(
          "Every row, column and component can slide, fade, grow and turn as the page scrolls.",
          "Hver rad, kolonne og komponent kan gli, tone inn, vokse og dreie seg når siden rulles.",
        ),
        bold: true,
      },
      // The Motion tab: names to choose, numbers one step away; no code.
      { text: L(" Choose it in the page builder, with no code. Then scroll down this page, and back up.", " Velg det i sidebyggeren, uten kode. Rull så nedover denne siden, og opp igjen.") },
    ],
    action: { label: L("Try the page builder", "Prøv sidebyggeren"), href: TRY },
    link: { text: L("See the page builder", "Se sidebyggeren"), href: "/page-builder" },
  });

/**
 * The owner's example (D961): the builder's own Motion tab in a window that does what it says, coming in from the right while it fades in
 * and grows to its size, in place in the middle of the screen. The window's words are the Motion tab's.
 */
const example = () =>
  k.stage([
    k.win({
      bar: L("Motion", "Bevegelse"),
      side: [L("Motion", "Bevegelse"), L("Layout", "Oppsett"), L("Design", "Utseende"), L("Visibility", "Synlighet")],
      sideTitle: L("Column", "Kolonne"),
      parts: [
        { kind: "title", title: L("While scrolling", "Mens siden rulles"), aside: L("Scroll path", "Rullebane"), asidePill: true },
        {
          kind: "rows",
          icon: "arrowRight",
          title: L("Comes in from the right", "Kommer inn fra høyre"),
          boxed: true,
          items: [
            { text: L("Starts when it comes into view", "Starter når den kommer til syne"), tone: "accent" },
            { text: L("Is in place in the middle of the screen", "Er på plass midt på skjermen"), tone: "accent" },
            { text: L("Moves as far as the page is scrolled, and back again", "Beveger seg like langt som siden rulles, og tilbake igjen"), tone: "neutral" },
            { text: L("Stays in place as it leaves", "Blir stående når den forsvinner"), tone: "neutral" },
          ],
        },
      ],
      alt: L(
        "The page builder's Motion tab with a scroll path chosen: it comes in from the right, starts as it comes into view and is in place in the middle of the screen.",
        "Sidebyggerens fane Bevegelse med en rullebane valgt: den kommer inn fra høyre, starter når den kommer til syne og er på plass midt på skjermen.",
      ),
      settle: false,
      extra: { motion: path(FROM_THE_RIGHT) },
    }),
    k.words(
      [
        { text: L("This window is set to do what it says.", "Dette vinduet er stilt inn til å gjøre det det sier."), bold: true },
        { text: L(" Scroll back up a little and watch it go back the way it came.", " Rull litt opp igjen, og se det gå tilbake samme vei.") },
      ],
      { size: 15, align: "center", extra: { className: "kf-two kf-center kf-measure", style: margin(40, 0, 0, 0) } },
    ),
  ]);

/**
 * The chorus, the page's one crafted thing: four words as large as the screen allows, each on a scroll path of its own, in and out
 * (D961). *Slide* crosses from the left and leaves to the right, *Fade* comes out of a blur, *Grow* from a third of its size and past
 * its size on the way out, *Turn* turns upright and on. The quiet words are Stone.
 */
const chorus = () => {
  const word = (text: string, align: "left" | "right", motion: PartMotion) =>
    k.heading(2, text, 168, {
      extra: {
        className: "kf-word",
        typography: {
          text: {
            family: "Mona Sans",
            color: PAPER,
            size: px(168),
            weight: 600,
            lineHeight: { unit: "", value: 0.92 },
            letterSpacing: { unit: "em", value: -0.05 },
            align,
          },
        },
        at: { md: { typography: { text: { size: px(120) } } }, sm: { typography: { text: { size: px(68) } } } },
        motion,
      },
    });
  return {
    id: id(),
    type: "row",
    layout: "1",
    htmlId: "chorus",
    contentMax: 1200,
    style: pad(80, 24, 80),
    background: { type: "color", color: INK },
    at: { sm: { contentMax: 440, style: pad(48, 20, 48) } },
    columns: [
      {
        id: id(),
        blocks: [
          word(L("Slide.", "Gli."), "left", path({ x: -520, opacity: 0 }, { out: { x: 520, opacity: 0 } })),
          word(quiet(L("Fade.", "Ton.")), "right", path({ opacity: 0, blur: 28 }, { out: { opacity: 0, blur: 28 } })),
          word(L("Grow.", "Voks."), "left", path({ scale: 30, opacity: 0 }, { ease: "bounce", out: { scale: 160, opacity: 0 } })),
          word(quiet(L("Turn.", "Drei.")), "right", path({ y: 140, rotate: -24, opacity: 0 }, { out: { y: -140, rotate: 24, opacity: 0 } })),
        ],
      },
    ],
  };
};

/** The seven ways in (PATH_PRESETS_IN, `blocksPanel.scrollPath.presetsIn`): each tile comes in the way it is named. */
const waysIn = () =>
  section({
    htmlId: "ways-in",
    head: head(L(`Seven ways in. ${quiet("One press each.")}`, `Sju veier inn. ${quiet("Ett trykk hver.")}`), [
      { text: L("Choose how a part comes in, and between which two points of the screen.", "Velg hvordan en del kommer inn, og mellom hvilke to punkter på skjermen."), bold: true },
      // `scrollPath.reverses`.
      { text: L(" It moves exactly as far as the page is scrolled, so scrolling up plays it backwards.", " Den beveger seg nøyaktig like langt som siden rulles, så den går baklengs når du ruller opp.") },
    ]),
    lines: ["4", "3"],
    tablet: ["2", "2", "2", "1"],
    tiles: [
      tile("arrowRight", L("From the left", "Fra venstre"), L("Slides in from the left as it fades in and grows to its size.", "Glir inn fra venstre mens den toner inn og vokser til sin størrelse."), path(PATH_PRESETS_IN.left)),
      tile("arrowRight", L("From below", "Nedenfra"), L("Rises into its place as it fades in.", "Stiger opp på plass mens den toner inn."), path(PATH_PRESETS_IN.below)),
      tile("arrowRight", L("From above", "Ovenfra"), L("Comes down into its place as it fades in.", "Kommer ned på plass mens den toner inn."), path(PATH_PRESETS_IN.above)),
      tile("arrowRight", L("From the right", "Fra høyre"), L("Slides in from the right as it fades in and grows to its size.", "Glir inn fra høyre mens den toner inn og vokser til sin størrelse."), path(PATH_PRESETS_IN.right)),
      tile("plus", L("Grow in", "Vokser inn"), L("Grows from small to its size as it fades in.", "Vokser fra liten til sin størrelse mens den toner inn."), path(PATH_PRESETS_IN.zoom)),
      tile("rotateCcw", L("Turn in", "Dreier inn"), L("Turns upright as it rises and fades in.", "Dreier seg rett mens den stiger og toner inn."), path(PATH_PRESETS_IN.turn)),
      tile("eye", L("Into focus", "Inn i fokus"), L("Sharpens from a blur as it fades in.", "Blir skarp fra uskarp mens den toner inn."), path(PATH_PRESETS_IN.focus)),
    ],
  });

/**
 * The waypoints (SCROLL_WAYPOINTS, `scrollPath.waypoints`): three tiles that rise from below together and arrive at three points, so they
 * land one after another as the page scrolls.
 */
const waypoints = () =>
  section({
    htmlId: "waypoints",
    head: head(L(`Five points on the screen. ${quiet("You choose two.")}`, `Fem punkter på skjermen. ${quiet("Du velger to.")}`), [
      { text: L("A part starts at one point and is in place at a later one.", "En del starter ved ett punkt og er på plass ved et senere."), bold: true },
      {
        text: L(
          " The points are when it comes into view, is fully in view, is in the middle of the screen, starts to leave, and is gone.",
          " Punktene er når den kommer til syne, er helt synlig, er midt på skjermen, begynner å forsvinne og er ute av syne.",
        ),
      },
    ]),
    lines: ["3"],
    tablet: ["3"],
    tiles: [
      tile("clock", L("Fully in view", "Helt synlig"), L("In place as soon as all of it can be seen.", "På plass så snart hele den kan ses."), path({ y: 220, opacity: 0 }, { to: "inside", ease: "even" })),
      tile("clock", L("The middle of the screen", "Midt på skjermen"), L("In place as it reaches the middle. The usual choice.", "På plass når den når midten. Det vanlige valget."), path({ y: 220, opacity: 0 }, { ease: "even" })),
      tile("clock", L("Starts to leave", "Begynner å forsvinne"), L("Still on its way until it starts to leave the screen.", "Fortsatt på vei helt til den begynner å forlate skjermen."), path({ y: 220, opacity: 0 }, { to: "leaves", ease: "even" })),
    ],
  });

/** The five ways out (PATH_PRESETS_OUT): each tile rises in, then leaves its own way as it leaves the screen. */
const waysOut = () => {
  const out = (pose: ScrollPose) => path({ y: 60, opacity: 0 }, { out: pose });
  return section({
    htmlId: "ways-out",
    head: head(L(`Five ways out. ${quiet("As it leaves the screen.")}`, `Fem veier ut. ${quiet("Når den forlater skjermen.")}`), [
      // `scrollPath.goesOut`, `goesOutHint`.
      { text: L("Switch on Goes out as it leaves, and a part goes on moving after it has arrived.", "Slå på Går ut når den forsvinner, så fortsetter en del å bevege seg etter at den har kommet."), bold: true },
      { text: L(" Keep scrolling, and watch these five go.", " Fortsett å rulle, og se disse fem gå.") },
    ]),
    lines: ["5"],
    tablet: ["3", "2"],
    tiles: [
      tile("arrowRight", L("Up and away", "Opp og bort"), L("Rises and fades as it leaves.", "Stiger og toner bort når den forsvinner."), out(PATH_PRESETS_OUT.up)),
      tile("arrowRight", L("Out to the left", "Ut til venstre"), L("Slides away to the left.", "Glir bort mot venstre."), out(PATH_PRESETS_OUT.left)),
      tile("minus", L("Shrink away", "Krymper bort"), L("Gets smaller as it fades.", "Blir mindre mens den toner bort."), out(PATH_PRESETS_OUT.shrink)),
      tile("eye", L("Fade away", "Toner bort"), L("Fades where it stands.", "Toner bort der den står."), out(PATH_PRESETS_OUT.fade)),
      tile("arrowRight", L("Out to the right", "Ut til høyre"), L("Slides away to the right.", "Glir bort mot høyre."), out(PATH_PRESETS_OUT.right)),
    ],
  });
};

/**
 * The nine fixed scroll effects (SCROLL_EFFECTS, D128) beside a headline that stays in view (a sticky column), each tile doing what it is
 * named as it passes, at the strength *Strong*. Their lines are the builder's hints.
 */
const nine = () =>
  k.list({
    htmlId: "effects",
    title: L(`Nine more effects. ${quiet("One choice each.")}`, `Ni effekter til. ${quiet("Ett valg hver.")}`),
    under: [
      { text: L("Not every part needs a path.", "Ikke alle deler trenger en bane."), bold: true },
      // MOTION_INTENSITIES.
      { text: L(" These follow the scroll on their own, as gently or as boldly as you choose: subtle, medium or strong.", " Disse følger rullingen av seg selv, så forsiktig eller tydelig du vil: svak, middels eller sterk.") },
    ],
    blocks: [
      {
        id: id(),
        type: "columns",
        layout: "2",
        moreLines: ["2", "2", "2", "1"],
        gap: 20,
        columns: [
          tile("mountain", L("Parallax", "Parallakse"), L("Drifts slower than the page.", "Glir saktere enn siden."), effect("parallax")),
          tile("rocket", L("Reverse parallax", "Omvendt parallakse"), L("Drifts faster than the page.", "Glir raskere enn siden."), effect("parallax-fast")),
          tile("arrowRight", L("Drift left", "Gli mot venstre"), L("Slides sideways as the page scrolls.", "Glir sidelengs når siden rulles."), effect("drift-left")),
          tile("arrowRight", L("Drift right", "Gli mot høyre"), L("Slides the other way.", "Glir den andre veien."), effect("drift-right")),
          tile("eye", L("Fade with scroll", "Ton med rulling"), L("Fades in on the way in, out on the way out.", "Toner inn på vei inn, ut på vei ut."), effect("fade-scroll")),
          tile("sparkles", L("Focus with scroll", "Skarpere med rulling"), L("Sharpens as it comes into view.", "Blir skarpere når den kommer til syne."), effect("blur-scroll")),
          tile("plus", L("Grow with scroll", "Voks med rulling"), L("Grows as it comes into view.", "Vokser når den kommer til syne."), effect("scale-up")),
          tile("minus", L("Settle with scroll", "Legg seg med rulling"), L("Shrinks to its size as it comes into view.", "Krymper til sin størrelse når den kommer til syne."), effect("scale-down")),
          tile("rotateCcw", L("Turn with scroll", "Drei med rulling"), L("Turns slightly as the page scrolls.", "Dreier litt når siden rulles."), effect("rotate")),
        ],
      },
    ],
  });

/**
 * The backgrounds (BACKGROUND_EFFECTS, the scroll group): four panels on the window's backdrop, each background moving its own way while
 * the words on it stay.
 */
const backgrounds = () => {
  const panel = (icon: string, name: string, line: string, motion: string) =>
    tile(icon, name, line, undefined, {
      background: { ...BACKDROP, focus: { x: 50, y: 0 } },
      backgroundMotion: { effect: motion, intensity: "strong" },
      // Tall, with the words at its foot: the background's move is what is shown.
      style: pad(210, 28, 30),
      at: { sm: { style: pad(150, 20, 26) } },
    });
  return section({
    htmlId: "backgrounds",
    head: head(L(`Backgrounds move too. ${quiet("Behind the words.")}`, `Bakgrunner beveger seg også. ${quiet("Bak ordene.")}`), [
      { text: L("A row's or a column's background has scroll effects of its own,", "En rads eller kolonnes bakgrunn har egne rulleeffekter,"), bold: true },
      { text: L(" while what it holds stays where it is.", " mens det den holder blir der det er.") },
    ]),
    lines: ["4"],
    tablet: ["2", "2"],
    tiles: [
      panel("mountain", L("Parallax", "Parallakse"), L("The background moves slower than the page.", "Bakgrunnen beveger seg saktere enn siden."), "parallax"),
      panel("plus", L("Zoom with scroll", "Zoom med rulling"), L("Grows as the page scrolls.", "Vokser når siden rulles."), "zoom-scroll"),
      panel("sparkles", L("Focus with scroll", "Skarpere med rulling"), L("Sharpens as it comes into view.", "Blir skarpere når den kommer til syne."), "blur-scroll"),
      panel("eye", L("Fade with scroll", "Ton med rulling"), L("Fades in as it comes into view.", "Toner inn når den kommer til syne."), "fade-scroll"),
    ],
  });
};

const questions = () =>
  k.questions({
    items: [
      {
        q: L("Do I need to write code?", "Må jeg skrive kode?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          // The Motion tab (D128); *Customise the path* (D961).
          {
            text: L(
              " Choose an effect on the Motion tab of any row, column or component. Every number of a path is under Customise the path.",
              " Velg en effekt i fanen Bevegelse på en rad, kolonne eller komponent. Alle tallene i en bane ligger under Tilpass banen.",
            ),
          },
        ],
      },
      {
        q: L("Can I see it while I build?", "Kan jeg se det mens jeg bygger?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          // MotionPreviewToggle (builder.en.ts `motion.preview`); the Motion tab's scroll box (`blocks.motion.scrollInside`).
          {
            text: L(
              " Turn on Preview motion above the page and scroll it. The Motion tab also has a small box to scroll while you choose.",
              " Slå på Forhåndsvis bevegelse over siden og rull den. Fanen Bevegelse har også en liten boks å rulle i mens du velger.",
            ),
          },
        ],
      },
      {
        q: L("What about visitors who prefer less motion?", "Hva med besøkende som vil ha mindre bevegelse?"),
        a: [
          { text: L("They see every part still, in its place.", "De ser hver del stille, på sin plass."), bold: true },
          // motion.css: every effect sits in `prefers-reduced-motion: no-preference`.
          { text: L(" Their device's setting for less motion is always followed.", " Innstillingen for mindre bevegelse på enheten deres følges alltid.") },
        ],
      },
      {
        q: L("Does it slow the page down?", "Gjør det siden tregere?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          // D961, docs/scroll-paths.md: CSS scroll timelines; the runtime's fallback where a browser has none.
          {
            text: L(
              " The browser moves the parts itself as it scrolls, with no script on the page. Where a browser cannot, a small script does it.",
              " Nettleseren flytter delene selv mens den ruller, uten skript på siden. Der en nettleser ikke kan det, gjør et lite skript det.",
            ),
          },
        ],
      },
    ],
  });

/**
 * The end, on a backdrop with depth (D534, D584): a grid far behind, dots between and stars close, each travelling at its own speed as the
 * page scrolls, over a horizon's arc. Neutral colours only: Seam and Stone, the stars Paper and faint.
 */
const end = () => {
  const row = k.end({
    title: L(`Make your pages move. ${quiet("Scroll by scroll.")}`, `Få sidene dine til å bevege seg. ${quiet("Rull for rull.")}`),
    lead: [
      { text: L("No card and no account.", "Uten kort og uten konto."), bold: true },
      { text: L(" Try the page builder on a store of your own, and keep it when you like it.", " Prøv sidebyggeren i en egen butikk, og behold den når du liker den.") },
    ],
    action: { label: L("Try the page builder", "Prøv sidebyggeren"), href: TRY },
  });
  return {
    ...row,
    style: pad(180, 24, 200),
    backgroundLayers: [
      { id: id(), type: "pattern", pattern: "grid", color: SEAM, size: 64, fade: "edges", scroll: -40, opacity: 70 },
      { id: id(), type: "pattern", pattern: "dots", color: STONE, size: 36, fade: "edges", scroll: -10, opacity: 35 },
      { id: id(), type: "horizon", color: "#3a3d4a", fill: INK, y: 86, curve: "gentle", scroll: -25 },
      { id: id(), type: "pattern", pattern: "stars", color: PAPER, size: 180, scroll: 60, opacity: 55 },
    ],
  };
};

/** The chorus's words and the tiles' own look: the words never wrap, and a tile's name keeps the headlines' family. */
const OWN_CSS = [`.kf-word{white-space:nowrap}`, `#chorus .kf-quiet{color:${STONE}}`, `#effects [data-kz-text=body]{color:${MIST}}`];

export const PAGE_CSS = inkCss(...OWN_CSS);

function build() {
  return inkPageDoc({
    title: L("Scroll motion", "Bevegelse når du ruller"),
    slug: "page-builder/scroll-motion",
    seo: {
      title: L("Scroll motion in the page builder: Kaizena Flow", "Bevegelse ved rulling i sidebyggeren: Kaizena Flow"),
      description: L(
        "Rows, columns and components that slide, fade, grow and turn as the page scrolls, and run back on the way up. No code.",
        "Rader, kolonner og komponenter som glir, toner, vokser og dreier når siden rulles, og går tilbake på vei opp. Uten kode.",
      ),
    },
    rows: [hero(), example(), chorus(), waysIn(), waypoints(), waysOut(), nine(), backgrounds(), questions(), end()],
    css: PAGE_CSS,
  });
}

export const scrollMotionPage = () => k.bilingual(build);

inkChecks("scroll-motion", scrollMotionPage, { sameInNb: 0 });

it("moves only by the builder's own settings: every scroll effect, every way in and out, and the background effects", () => {
  const page = JSON.stringify(scrollMotionPage());
  for (const name of ["parallax", "parallax-fast", "drift-left", "drift-right", "fade-scroll", "scale-up", "scale-down", "blur-scroll", "rotate", "path"]) {
    expect(page, name).toContain(`"effect":"${name}"`);
  }
  for (const name of ["zoom-scroll"]) expect(page, name).toContain(`"effect":"${name}"`);
  for (const pose of [...Object.values(PATH_PRESETS_IN), ...Object.values(PATH_PRESETS_OUT)]) expect(page).toContain(JSON.stringify(pose));
  expect(page).not.toContain("<script");
  expect(page).toContain(`"href":"${TRY}"`);
});
