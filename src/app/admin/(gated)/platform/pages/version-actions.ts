"use server";

import { platformActionWords } from "@/server/platform-site-words";

import { z } from "zod";

import { PAGE_TYPES, type PageType } from "@/lib/page-content";
import type { CssVersionItem } from "@/lib/css-versions";
import type { PageVersionItem } from "@/lib/page-versions";
import { requirePlatform } from "@/server/auth";
import { listCssVersions, readCssVersion } from "@/server/css-versions";
import { listVersions, readVersion } from "@/server/page-versions";
import { notePresence } from "@/server/page-presence";
import { baseOf, type PagePresence } from "@/lib/page-presence";

/** Kaizena Flow's own page's versions (D305); see the store's action. */
export async function platformPageVersionsAction(type: PageType, id: string): Promise<PageVersionItem[]> {
  await requirePlatform("website");
  if (!PAGE_TYPES.includes(type) || !z.uuid().safeParse(id).success) return [];
  return listVersions(null, id, type);
}

export async function platformPageVersionAction(type: PageType, id: string, version: string): Promise<{ ok: true; content: string } | { ok: false; problem: string }> {
  await requirePlatform("website");
  if (!PAGE_TYPES.includes(type) || !z.uuid().safeParse(id).success || !z.uuid().safeParse(version).success) return { ok: false, problem: (await platformActionWords()).unknownVersion };
  const content = await readVersion(null, id, type, version);
  return content ? { ok: true, content: JSON.stringify(content) } : { ok: false, problem: (await platformActionWords()).versionGone };
}

/** The page builder's beat on Kaizena Flow's own page (D987); see the store's action. */
export async function platformPagePresenceAction(type: PageType, id: string, base: string | null, leaving: boolean): Promise<PagePresence | null> {
  const admin = await requirePlatform("website");
  if (!PAGE_TYPES.includes(type) || !z.uuid().safeParse(id).success) return null;
  return notePresence(admin, null, id, type, base === null ? undefined : baseOf({ base }), leaving === true);
}

/** Kaizena Flow's own CSS's versions (D385). */
export async function platformCssVersionsAction(): Promise<CssVersionItem[]> {
  await requirePlatform("website");
  return listCssVersions(null);
}

/** One version of Kaizena Flow's own CSS, to hold in the CSS panel (nothing is saved here). */
export async function platformCssVersionAction(version: string): Promise<{ ok: true; css: string } | { ok: false; problem: string }> {
  await requirePlatform("website");
  const css = await readCssVersion(null, version);
  return css === null ? { ok: false, problem: "This version is no longer kept." } : { ok: true, css };
}
