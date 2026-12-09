// A theme's page (`/themes/{theme}`), made again in ink on 9 December 2026 from the approved site map (docs/site-pages/site-map.md, *The
// pages*: "Design. The template drawn for every theme; its components stay, the words and frame become ink"). Every theme's page draws the
// PLATFORM's own page (store_id null) bound to the place `theme` in `commerce.platform_page_roles` (row ff052ec7-c8e7-41e0-be47-06e8cf3024f4,
// slug `theme-page`, read 9 December 2026), not the house store's stray copy. Built from that row and NOT saved: the lead decides where it
// goes (the page.json is left in the temporary folder).
//
// Design only. The six theme store parts stay as the row has them (D285, src/lib/theme-store-parts.ts): `stage` with its class
// `display-screens`, `live`, `highlights`, `pictures`, `features` and `details`, with the same block ids, headings, lines and `{theme}`
// placeholder, and their Norwegian. What changes is the frame: each part is a row of its own on ink (the route leaves out a row whose part
// has nothing for the theme, `themePartsWith()`, so a theme without highlights shows no empty band), *What you get* raised on Graphite, the
// parts' headings in Mona Sans, and the end every ink page has, back to all the themes. The search engine words stay empty: the route writes
// the theme's own (`themeMetadata()`).
//
// It cannot be previewed here: the parts draw only for a theme the address names, and the local database has no published themes or
// platform page roles, so `/themes/{theme}` is a 404 locally.
import { expect, it } from "vitest";

import { GRAPHITE, INK, MIST, PAPER, SEAM } from "./batch-b-kit";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite } from "./ink-rows";
import { pad } from "./parts";

const k = inkSite("theme-page");
const { L, id } = k;

/** A row of one part on ink (or raised on Graphite), the width of the theme's previews. */
const partRow = (block: Record<string, unknown>, o: { top?: number; bottom?: number; graphite?: boolean; seam?: boolean } = {}) => ({
  id: id(),
  type: "row",
  layout: "1",
  contentMax: 1200,
  style: pad(o.top ?? 88, 24, o.bottom ?? 88),
  background: { type: "color", color: o.graphite ? GRAPHITE : INK },
  ...(o.graphite || o.seam
    ? { border: { style: "solid", color: SEAM, width: { top: 1, left: 0, right: 0, bottom: o.graphite ? 1 : 0 } } }
    : {}),
  at: { sm: { contentMax: 480, style: pad(Math.min(o.top ?? 88, 64), 16, Math.min(o.bottom ?? 88, 64)) } },
  columns: [{ id: id(), blocks: [{ className: "kf-part", ...block }] }],
});

// The platform row's six parts, their ids, words and Norwegian as it holds them.
const stage = () => partRow({ id: "e8259e0d-c41d-48ec-a96e-2f9b6777facd", type: "themeStore", part: "stage", className: "kf-part display-screens" }, { top: 112, bottom: 72 });

const live = () =>
  partRow(
    {
      id: "1a5a4e5c-a5d8-45ae-b6f8-422ce240fe4d",
      type: "themeStore",
      part: "live",
      heading: L("See it live", "Se det i bruk"),
      text: L("Demo stores wearing {theme}, with their own words, pictures and products.", "Demobutikker med {theme}, med egne tekster, bilder og produkter."),
    },
    { seam: true },
  );

const highlights = () => partRow({ id: "7bf587e2-622b-4333-af2a-071f5992d173", type: "themeStore", part: "highlights", heading: L("Highlights", "Høydepunkter") }, { seam: true });

const pictures = () => partRow({ id: "4245e56b-b701-4a92-8ba2-a9ebb6246fbe", type: "themeStore", part: "pictures" }, { top: 24 });

const features = () =>
  partRow(
    {
      id: "2400900d-8ef6-48d7-b2ba-8b2a69bdbcfa",
      type: "themeStore",
      part: "features",
      heading: L("What you get", "Dette får du"),
      text: L("Your words, pictures and products stay as they are when you switch.", "Tekstene, bildene og produktene dine blir som de er når du bytter."),
    },
    { graphite: true, top: 96, bottom: 96 },
  );

const details = () => partRow({ id: "a271fc3d-c350-484e-b1a1-daafb505df88", type: "themeStore", part: "details", heading: L("Details", "Detaljer") }, { top: 72, bottom: 96 });

const end = () =>
  k.end({
    title: L("Make it yours.", "Gjør det til ditt."),
    lead: [
      { text: L("Use it on your store, and change anything in the page builder.", "Bruk det på butikken din, og endre hva som helst i sidebyggeren."), bold: true },
      // TRIAL_DAYS (D420), `selfServe.intro`.
      { text: L(" Flow is free for 14 days.", " Flow er gratis i 14 dager.") },
    ],
    link: { text: L("See every theme", "Se alle temaene"), href: "/themes" },
  });

/** The parts' headings in the look's type: Mona Sans in Paper, their lines in Mist (the parts draw in the theme's colours, turned to ink). */
export const PAGE_CSS = inkCss(
  `.kf-part :is(h1,h2,h3){font-family:"Mona Sans",ui-sans-serif,system-ui,sans-serif;color:${PAPER};letter-spacing:-.025em}`,
  `.kf-part p{color:${MIST}}`,
);

function build() {
  return inkPageDoc({
    title: L("A theme's page", "Side for et tema"),
    // The platform row's address (`theme-page`), which leads to its place.
    slug: "theme-page",
    // Empty, as the row has it: a theme's page carries the theme's own title and summary (`themeMetadata()`).
    seo: { title: "", description: "" },
    rows: [stage(), live(), highlights(), pictures(), features(), details(), end()],
    css: PAGE_CSS,
  });
}

export const themePagePage = () => k.bilingual(build);

inkChecks("theme-page", themePagePage, { sameInNb: 0 });

it("keeps the platform row's six parts, their ids, words and {theme}, each in a row of its own", () => {
  const page = themePagePage();
  const json = JSON.stringify(page);
  for (const part of ["stage", "live", "highlights", "pictures", "features", "details"]) expect(json).toContain(`"part":"${part}"`);
  expect(json).toContain("display-screens");
  expect(json).toContain("{theme}");
  for (const blockId of ["e8259e0d", "1a5a4e5c", "7bf587e2", "4245e56b", "2400900d", "a271fc3d"]) expect(json).toContain(`"id":"${blockId}-`);
  const parts = (page.rows as { columns: { blocks: { type: string }[] }[] }[]).filter((row) => row.columns[0].blocks.some((block) => block.type === "themeStore"));
  expect(parts.every((row) => row.columns.length === 1 && row.columns[0].blocks.length === 1)).toBe(true);
  expect(page.translations["nb-NO"]["block.1a5a4e5c-a5d8-45ae-b6f8-422ce240fe4d.text"]).toBe("Demobutikker med {theme}, med egne tekster, bilder og produkter.");
});
