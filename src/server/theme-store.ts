import "server-only";

import { sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";

import { readDb } from "@/db/client";
import { parseDesignSnapshot, type DesignSnapshot } from "@/lib/design-presets";
import { variationSnapshot, variationsOf } from "@/lib/design-variations";
import {
  cardPicture,
  inLanguage,
  readListing,
  shownLooks,
  swatchOf,
  themeChangelog,
  themeFeatures,
  themeLooks,
  themeSectionStyles,
  type ChangelogEntry,
  type ThemeContent,
  previewNeighbours,
  type ThemeStoreCard,
  type ThemeSwatch,
  type ThemeVersion,
} from "@/lib/theme-store";
import { DESIGN_WORDS } from "@/lib/admin-words/design";
import type { PlatformLang } from "@/lib/platform-lang";
import { platformText } from "@/lib/platform-text";
import { themeHighlights } from "@/lib/theme-highlights";
import type { LookShots } from "@/lib/theme-shots";
import type { ThemePrice } from "@/lib/theme-prices";

import { DESIGNS_TAG } from "./design-presets";
import { STARTERS_TAG, publishedContents } from "./store-starters";
import { lookOf, themeShotsFor } from "./theme-shots";
import { themePrices } from "./theme-prices";

/**
 * The theme store's reads (phase 3 of `docs/theme-store.md`, `docs/theme-phase-3.md`): published, unarchived themes that have an
 * address and a readable snapshot, in the platform's order. Cached under `DESIGNS_TAG`, which every publish, unpublish, archive and listing
 * change refreshes. Only what a visitor may see: no workspace, no store, no counts of who uses a theme.
 */

type Row = Record<string, unknown>;

const cardOf = (
  row: Row,
  snapshot: DesignSnapshot,
  contents: ReadonlyMap<string, ThemeContent>,
  shots: ReadonlyMap<string, LookShots>,
  prices: ReadonlyMap<string, ThemePrice[]>,
): ThemeStoreCard => {
  const presets = variationsOf(snapshot).map((v) => ({ key: v.key, name: v.name }));
  const listing = readListing(row.listing);
  const id = String(row.id);
  // Its looks' photographs (`docs/theme-showcase-phase-2.md` step 1), each on the theme's own content (D275) once it is published: the first
  // with a photograph at a computer's width gives the card and the share image, and the highlights are its own look's.
  // Each look in its own colours (D275): the swatch its preset is chosen by.
  const looks = themeLooks(String(row.title), presets, contents.get(id) ?? null).map((look) => ({
    ...look,
    shots: look.showcase ? (shots.get(lookOf(id, look.key)) ?? null) : null,
    swatch: swatchOf(variationSnapshot(snapshot, look.key) ?? snapshot),
  }));
  const lead = shownLooks(looks).find((look) => look.shots?.computer)?.shots?.computer ?? null;
  return {
    id,
    slug: String(row.slug),
    title: String(row.title),
    summary: String(row.summary ?? ""),
    pictureUrl: row.picture_url ? String(row.picture_url) : null,
    madeCard: lead?.card?.url ?? null,
    madeShare: lead?.share?.url ?? null,
    highlights: themeHighlights(String(row.title), looks[0]?.showcase ? looks[0].shots?.highlights : undefined, listing.highlights, listing.own),
    presets,
    looks,
    listing,
    features: themeFeatures(snapshot),
    swatch: swatchOf(snapshot),
    prices: prices.get(id) ?? [],
  };
};

/** Every theme in the store, as the list shows them. */
export async function themeStoreCards(): Promise<ThemeStoreCard[]> {
  "use cache";
  cacheLife("tagged");
  cacheTag(DESIGNS_TAG, STARTERS_TAG);
  return loadCards();
}

/**
 * The themes before and after one in the full-screen preview (D285, `previewNeighbours()`), by their address and name; cached per theme
 * as its page is, so a theme published later has them on its first visit.
 */
export async function themePreviewNeighbours(slug: string): Promise<{ previous: { slug: string; title: string }; next: { slug: string; title: string } } | null> {
  "use cache";
  cacheLife("tagged");
  cacheTag(DESIGNS_TAG, STARTERS_TAG);
  // Read here, not from `themeStoreCards()`: a theme published after the shared list was cached would have no neighbours on its first
  // visit (bloat review step 0.20 tried the shared list; e2e/theme-store.spec.ts:118 and :146 failed in CI on afc6d749).
  const around = previewNeighbours(await loadCards(), slug);
  return around && { previous: { slug: around.previous.slug, title: around.previous.title }, next: { slug: around.next.slug, title: around.next.title } };
}

/** A look's thumbnail where a store chooses a theme (the store's Design, the platform's store page): its photograph, else its colours. */
export type LookThumb = { key: string | null; picture: string | null; swatch: ThemeSwatch };

/**
 * Each published theme's looks as thumbnails, by the theme's id: its own look's card picture (the admin's picture, else the one made from
 * its photograph, `cardPicture()`), each preset's photograph on its demo store where made, and every look's colours for one without.
 */
export async function themeLookThumbs(): Promise<Map<string, LookThumb[]>> {
  const cards = await themeStoreCards();
  return new Map(
    cards.map((card) => [
      card.id,
      [
        { key: null, picture: cardPicture(card), swatch: card.swatch },
        ...card.presets.map((preset) => {
          const look = card.looks.find((l) => l.key === preset.key);
          return { key: preset.key, picture: look?.shots?.computer?.card?.url ?? null, swatch: look?.swatch ?? card.swatch };
        }),
      ],
    ]),
  );
}

/**
 * Every theme in the store as it is now, not as cached (the page builder's sandbox, D457 S4: *Try another look* lists and checks the themes
 * per request, on a page visited too seldom to need the cache, so a theme published since the cache was filled is there at once).
 */
export async function themeStoreCardsNow(): Promise<ThemeStoreCard[]> {
  return loadCards();
}

async function loadCards(): Promise<ThemeStoreCard[]> {
  const contents = await publishedContents();
  const rows = await readDb().execute<Row>(sql`
    select id, slug, title, summary, picture_url, listing, snapshot from commerce.design_presets
    where published and archived_at is null and slug is not null
    order by position, lower(title), id
  `);
  const ids = rows.map((row) => String(row.id));
  const [shots, prices] = await Promise.all([themeShotsFor(ids), themePrices(ids)]);
  return rows.flatMap((row) => {
    const snapshot = parseDesignSnapshot(row.snapshot);
    return snapshot ? [cardOf(row, snapshot, contents, shots, prices)] : [];
  });
}

export type ThemeStorePage = ThemeStoreCard & {
  description: string;
  sectionStyles: string[];
  /** Its section styles by their own names, for a page in another language to name the core ones in it (D312 P3). */
  sectionStyleNames: string[];
  changelog: ChangelogEntry[];
  /** The same changelog in the site's other languages (D312 P3), each where its words are written. */
  changelogIn: Partial<Record<PlatformLang, ChangelogEntry[]>>;
  /** The latest version's number and date, for the page and the sitemap. */
  version: number | null;
  updatedAt: string | null;
  /** Who made it (D344): an outside author's name as shown, or null for Kaizena Flow's own. */
  author: string | null;
  /** How many real stores have it installed, live or not (D344), as of the page's last refresh. */
  stores: number;
};

/** One theme's page, by its address; null when it is not in the store. */
/** A theme's page in `lang` (D312 P3): its own words (`inLanguage()`) and its changelog where they are written in it. */
export function themePageIn(page: ThemeStorePage, lang: PlatformLang): ThemeStorePage {
  return { ...inLanguage(page, lang), changelog: page.changelogIn[lang] ?? page.changelog };
}

/** The versions a theme's changelog shows, newest first (bloat review step 2.19). */
const THEME_VERSIONS = 50;

export async function themeStorePage(slug: string): Promise<ThemeStorePage | null> {
  "use cache";
  cacheLife("tagged");
  cacheTag(DESIGNS_TAG, STARTERS_TAG);
  const [row] = await readDb().execute<Row>(sql`
    select p.id, p.slug, p.title, p.summary, p.description, p.picture_url, p.listing, p.snapshot, p.published_at, p.author_name,
           (select count(distinct i.store_id)::int from commerce.store_theme_installs i join commerce.stores s on s.id = i.store_id
             where i.preset_id = p.id and s.status = 'active' and not (s.is_template or s.starter or s.sandbox or s.house)) as stores
      from commerce.design_presets p
    where p.slug = ${slug} and p.published and p.archived_at is null
  `);
  const snapshot = row ? parseDesignSnapshot(row.snapshot) : null;
  if (!row || !snapshot) return null;
  // The newest THEME_VERSIONS versions and the one before them, whose snapshot the oldest shown is compared with (bloat review step
  // 2.19): a theme published many times reads a bounded changelog. The snapshots stay: *What's new* is the difference between two.
  const versionRows = await readDb().execute<Row>(sql`
    select number, published_at, notes, snapshot from commerce.design_preset_versions where preset_id = ${String(row.id)}::uuid
    order by number desc limit ${THEME_VERSIONS + 1}
  `);
  const versions: ThemeVersion[] = versionRows.flatMap((v) => {
    const shot = parseDesignSnapshot(v.snapshot);
    return shot ? [{ number: Number(v.number), publishedAt: new Date(String(v.published_at)).toISOString(), notes: v.notes ? String(v.notes) : null, snapshot: shot }] : [];
  });
  const latest = versions[0] ?? null;
  const shown = (entries: ChangelogEntry[]) => entries.slice(0, THEME_VERSIONS);
  return {
    ...cardOf(row, snapshot, await publishedContents(), await themeShotsFor([String(row.id)]), await themePrices([String(row.id)])),
    description: String(row.description ?? ""),
    sectionStyles: themeSectionStyles(snapshot),
    sectionStyleNames: Object.keys(snapshot.theme.settings.sectionStyles ?? {}),
    changelog: shown(themeChangelog(versions)),
    changelogIn: { nb: shown(themeChangelog(versions, { ...platformText("nb").themeStore.changelog, whatsNew: DESIGN_WORDS.nb.whatsNew })) },
    version: latest?.number ?? null,
    updatedAt: latest?.publishedAt ?? (row.published_at ? new Date(String(row.published_at)).toISOString() : null),
    author: row.author_name ? String(row.author_name) : null,
    stores: Number(row.stores ?? 0),
  };
}
