import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { CONTENT_MAX_MAX, CONTENT_MAX_MIN } from "@/lib/page-content";
import { withBoxTab } from "@/lib/site-box-tab";
import { THEME_TEMPLATE_KEYS, type StoreTheme, type ThemeSettings, type ThemeTemplate } from "@/lib/theme";
import { siteBoxSchema, storeThemeInput, themeSettingsSchema } from "@/lib/theme-schema";
import { colourLibrarySchema } from "@/lib/colour-library-schema";
import { sectionStylesSchema, themeElementsSchema, themeFontFamilies } from "@/lib/theme-elements";
import { themeHoverSchema } from "@/lib/hover-timing-schema";

import { parseSiteFonts } from "@/lib/fonts-schema";

import type { LookVersionKind } from "@/lib/look-versions";

import { audit, type Account } from "./auth";
import { keepLookVersion } from "./look-versions";
import { platformTheme } from "./platform-navigation";
import { findFont, installFonts } from "./fonts";
import { refreshStoreById } from "./stores";

/**
 * A store's design (D60): the theme its storefront shows (`stores.theme`)
 * and the themes it has saved under a name (`commerce.store_themes`).
 */

type Row = Record<string, unknown>;

export type SavedTheme = { id: string; name: string; base: ThemeTemplate; settings: ThemeSettings; updatedAt: string };

export const THEME_NAME_MAX = 60;

const problemsOf = (error: z.ZodError) => [...new Set(error.issues.map((i) => i.message))];

/** A theme's fonts must be in Google Fonts, and are installed before any page uses them. */
async function readyFonts(settings: ThemeSettings): Promise<string[]> {
  const families = themeFontFamilies(settings);
  const unknown = families.filter((family) => !findFont(family));
  if (unknown.length > 0) return unknown.map((family) => `${family} is not in Google Fonts.`);
  const installed = await installFonts(families);
  return installed.ok ? [] : [installed.problem];
}

/** A store's saved themes, by name. */
export async function listSavedThemes(storeId: string): Promise<SavedTheme[]> {
  const rows = await db().execute<Row>(sql`
    select id, name, base, settings, updated_at from commerce.store_themes
    where store_id = ${storeId}::uuid order by lower(name)
  `);
  return rows.flatMap((row) => {
    const settings = themeSettingsSchema.safeParse(row.settings);
    const base = THEME_TEMPLATE_KEYS.find((key) => key === row.base);
    return settings.success && base
      ? [{ id: String(row.id), name: String(row.name), base, settings: settings.data, updatedAt: new Date(String(row.updated_at)).toISOString() }]
      : [];
  });
}

/**
 * A store's theme as it may be kept (D60): checked by its schema, its fonts installed, and a saved theme it names kept only while it is the
 * store's own. Shared by the live theme's save and an installed theme's (D244), so both keep exactly the same.
 */
export async function checkStoreTheme(storeId: string, input: unknown): Promise<{ ok: true; theme: StoreTheme } | { ok: false; problems: string[] }> {
  const parsed = storeThemeInput.safeParse(input);
  if (!parsed.success) return { ok: false, problems: problemsOf(parsed.error) };
  const fontProblems = await readyFonts(parsed.data.settings);
  if (fontProblems.length > 0) return { ok: false, problems: fontProblems };
  // A saved theme from another store is none of this one's.
  const theme = { ...parsed.data };
  if (theme.savedId) {
    const [own] = await db().execute<Row>(sql`
      select 1 from commerce.store_themes where id = ${theme.savedId}::uuid and store_id = ${storeId}::uuid
    `);
    if (!own) theme.savedId = null;
  }
  return { ok: true, theme };
}

/** Puts a theme on the storefront: a template's, a saved one's or the owner's own settings. */
export async function saveStoreTheme(
  account: Account,
  storeId: string,
  input: unknown,
  /** What saved it, for its version (D340): Design settings unless said. */
  kind: LookVersionKind = "design",
): Promise<{ ok: true; theme: StoreTheme } | { ok: false; problems: string[] }> {
  const checked = await checkStoreTheme(storeId, input);
  if (!checked.ok) return checked;
  const { theme } = checked;
  // The look as this save leaves it is kept as a version in the same transaction (D340), so a version is never missing or extra.
  await db().transaction(async (tx) => {
    await tx.execute(sql`update commerce.stores set theme = ${JSON.stringify(theme)}::jsonb where id = ${storeId}::uuid`);
    await keepLookVersion(tx, { store: storeId, kind, theme, account: account.id });
  });
  await audit(account.id, storeId, "store.theme_updated", { base: theme.base, savedId: theme.savedId });
  await refreshStoreById(storeId);
  return { ok: true, theme };
}

const hexColour = z.string().regex(/^#[0-9a-fA-F]{6}$/, "A colour is written as # and six hex digits, like #1f2937.").transform((v) => v.toLowerCase());

/** What the page builder's Theme tab sends (D182): the elements, the content width and the body background. */
const themeTabInput = z.object({
  elements: themeElementsSchema.optional(),
  sections: sectionStylesSchema,
  maxWidth: z.number().int().min(CONTENT_MAX_MIN).max(CONTENT_MAX_MAX).nullable(),
  background: z.object({ light: hexColour, dark: hexColour }),
  hover: themeHoverSchema,
  box: siteBoxSchema.nullable().optional(),
});

/**
 * Saves what the page builder's Theme tab holds and nothing else of the theme (the rest of it, being edited in Design at the same time,
 * stays as it is): the elements, the content width and the body background of both colour sets.
 */
export async function saveThemeTab(
  account: Account,
  store: { id: string; theme: StoreTheme },
  input: unknown,
): Promise<{ ok: true; theme: StoreTheme } | { ok: false; problems: string[] }> {
  const settings = themeTabSettings(store.theme.settings, input);
  if (!settings.ok) return settings;
  return saveStoreTheme(account, store.id, { base: store.theme.base, savedId: store.theme.savedId, settings: settings.settings }, "theme_tab");
}

/** A theme's settings with what the page builder's Theme tab sent laid in (D182): the same for a store and for Kaizen (D235). */
function themeTabSettings(current: ThemeSettings, input: unknown): { ok: true; settings: ThemeSettings } | { ok: false; problems: string[] } {
  const parsed = themeTabInput.safeParse(input);
  if (!parsed.success) return { ok: false, problems: problemsOf(parsed.error) };
  const { elements, sections, maxWidth, background, hover, box } = parsed.data;
  return { ok: true, settings: withBoxTab(current, { elements: elements ?? {}, sections: sections ?? {}, maxWidth, background, hover, box }) };
}

/** A theme's settings with its saved colours and gradients replaced (D183): the same for a store and for Kaizen (D235). */
function librarySettings(current: ThemeSettings, input: unknown): { ok: true; settings: ThemeSettings } | { ok: false; problems: string[] } {
  const parsed = colourLibrarySchema.safeParse(input);
  if (!parsed.success) return { ok: false, problems: problemsOf(parsed.error) };
  const { library: _before, ...rest } = current;
  void _before;
  const empty = parsed.data.colours.length === 0 && parsed.data.gradients.length === 0;
  return { ok: true, settings: { ...rest, ...(!empty && { library: parsed.data }) } };
}

/** Saves the store's saved colours and gradients (D183) and nothing else of the theme. */
export async function saveThemeLibrary(
  account: Account,
  store: { id: string; theme: StoreTheme },
  input: unknown,
): Promise<{ ok: true; theme: StoreTheme } | { ok: false; problems: string[] }> {
  const settings = librarySettings(store.theme.settings, input);
  if (!settings.ok) return settings;
  return saveStoreTheme(account, store.id, { base: store.theme.base, savedId: store.theme.savedId, settings: settings.settings }, "colours");
}

/**
 * A theme for Kaizena Flow's own site, checked as a store's is (`checkStoreTheme()`): the same schema and fonts that Google Fonts has. Kaizena
 * Flow keeps no saved themes, so `savedId` is always null. Used for its live theme and for an installed one that is not live (D252).
 */
export async function checkPlatformTheme(input: unknown): Promise<{ ok: true; theme: StoreTheme } | { ok: false; problems: string[] }> {
  const parsed = storeThemeInput.safeParse(input);
  if (!parsed.success) return { ok: false, problems: problemsOf(parsed.error) };
  const fontProblems = await readyFonts(parsed.data.settings);
  if (fontProblems.length > 0) return { ok: false, problems: fontProblems };
  return { ok: true, theme: { ...parsed.data, savedId: null } };
}

/**
 * Kaizen's own theme (D235, `platform_settings.theme`), written as a store's is: checked by the same schema and kept in a
 * store's shape. Its fonts stay `platform_settings.fonts` (the Fonts page), laid over it when read.
 */
async function savePlatformTheme(account: Account, settings: ThemeSettings): Promise<{ ok: true; theme: StoreTheme } | { ok: false; problems: string[] }> {
  const checked = await checkPlatformTheme({ base: "minimal", savedId: null, settings });
  if (!checked.ok) return checked;
  const { theme } = checked;
  await db().execute(sql`update commerce.platform_settings set theme = ${JSON.stringify(theme)}::jsonb where id`);
  await audit(account.id, null, "platform.theme_updated", {});
  return { ok: true, theme };
}

/** Kaizen's theme as it is now, read fresh (not the site's cached copy). */
async function platformThemeNow(): Promise<StoreTheme> {
  const [row] = await db().execute<Row>(sql`select theme, fonts from commerce.platform_settings where id`);
  return platformTheme(row?.theme, parseSiteFonts(row?.fonts));
}

/** What Kaizen's page builder's Theme tab sends (D235): as `saveThemeTab()`, into Kaizen's theme. */
export async function savePlatformThemeTab(account: Account, input: unknown) {
  const settings = themeTabSettings((await platformThemeNow()).settings, input);
  return settings.ok ? savePlatformTheme(account, settings.settings) : settings;
}

/** Kaizen's saved colours and gradients (D235): as `saveThemeLibrary()`, into Kaizen's theme. */
export async function savePlatformThemeLibrary(account: Account, input: unknown) {
  const settings = librarySettings((await platformThemeNow()).settings, input);
  return settings.ok ? savePlatformTheme(account, settings.settings) : settings;
}

const savedThemeInput = z.object({
  /** Null saves a new theme; an id updates that one. */
  id: z.uuid().nullable(),
  name: z
    .string()
    .trim()
    .min(1, "Give the theme a name.")
    .max(THEME_NAME_MAX, `Keep the theme's name under ${THEME_NAME_MAX} characters.`),
  base: z.enum(THEME_TEMPLATE_KEYS),
  settings: themeSettingsSchema,
});

/** Saves the settings under a name, as a new theme or over one of the store's own. */
export async function saveSavedTheme(
  account: Account,
  storeId: string,
  input: unknown,
): Promise<{ ok: true; theme: SavedTheme } | { ok: false; problems: string[] }> {
  const parsed = savedThemeInput.safeParse(input);
  if (!parsed.success) return { ok: false, problems: problemsOf(parsed.error) };
  const { id, name, base, settings } = parsed.data;
  const fontProblems = await readyFonts(settings);
  if (fontProblems.length > 0) return { ok: false, problems: fontProblems };
  const json = JSON.stringify(settings);
  try {
    const [row] = id
      ? await db().execute<Row>(sql`
          update commerce.store_themes
          set name = ${name}, base = ${base}, settings = ${json}::jsonb, updated_at = now()
          where id = ${id}::uuid and store_id = ${storeId}::uuid
          returning id, updated_at
        `)
      : await db().execute<Row>(sql`
          insert into commerce.store_themes (store_id, name, base, settings, created_by)
          values (${storeId}::uuid, ${name}, ${base}, ${json}::jsonb, ${account.id}::uuid)
          returning id, updated_at
        `);
    if (!row) return { ok: false, problems: ["That theme is gone. Save it as a new one."] };
    await audit(account.id, storeId, id ? "store.saved_theme_updated" : "store.saved_theme_created", { id: row.id, name });
    return {
      ok: true,
      theme: { id: String(row.id), name, base, settings, updatedAt: new Date(String(row.updated_at)).toISOString() },
    };
  } catch (error) {
    const code = (error as { cause?: { code?: string }; code?: string }).cause?.code ?? (error as { code?: string }).code;
    if (code === "23505") {
      return { ok: false, problems: [`The store already has a theme called “${name}”. Choose another name.`] };
    }
    throw error;
  }
}

/** Deletes one of the store's saved themes; the storefront keeps its look, no longer tied to it. */
export async function deleteSavedTheme(account: Account, storeId: string, id: string): Promise<boolean> {
  if (!z.uuid().safeParse(id).success) return false;
  const [row] = await db().execute<Row>(sql`
    delete from commerce.store_themes where id = ${id}::uuid and store_id = ${storeId}::uuid returning name
  `);
  if (!row) return false;
  await db().execute(sql`
    update commerce.stores set theme = jsonb_set(theme, '{savedId}', 'null'::jsonb)
    where id = ${storeId}::uuid and theme ->> 'savedId' = ${id}
  `);
  await audit(account.id, storeId, "store.saved_theme_deleted", { id, name: row.name });
  await refreshStoreById(storeId);
  return true;
}
