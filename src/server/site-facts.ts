import "server-only";

import { sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";

import { readDb } from "@/db/client";
import { cookieNoteInput, parseScannedItems, type CookieNote, type ScannedItem } from "@/lib/cookie-scan";
import { REFERRAL_DEFAULTS } from "@/lib/referrals";
import { cookiesTag, pagesTag, experimentsTag, storeTag } from "@/lib/cache-tags";
import { extensionLife } from "@/lib/extensions";

import { affiliateCapture, affiliateTag } from "./affiliates";
import { chatTag } from "./chat-agent";
import { owned } from "./owned";
import { rememberedModalExists } from "./page-modals";
import { offeredLangs, PLATFORM_NAVIGATION_TAG } from "./platform-navigation";
import { recommendTag } from "./recommend-settings";
import { REFERRALS_TAG } from "./referrals";
import { col, typedRow } from "./typed-rows";

/**
 * What a site's frame asks about its optional features, in one statement (bloat review step 2.18, DQ-7): `siteCookies()` read it with nine
 * readers one after another, one per feature whether the site used it or not. It folds the store's features and visit counting with heatmaps
 * and recordings (`storeFeatures()`, tag `cookiesTag`), whether the chat agent is on (`getChatAgent()`, `chatTag`), whether a published
 * pop-up remembers being closed (`usesRememberedModals()`, `pagesTag`) or a published page asks about a first visit (D933, `pagesTag`), a store's referral and creator programmes (`affiliateSite()`,
 * `affiliateTag`) or Kaizena Flow's referral program (`referralPublicSettings()`, `REFERRALS_TAG`), recommendations (`getRecommendSettings()`,
 * `recommendTag`), running A/B tests (`storeHasExperiments()`, `experimentsTag`), Kaizena Flow's languages (`getPlatformLangs()`,
 * `PLATFORM_NAVIGATION_TAG`), and the latest finished scan with the owner's notes (`siteFindings()`, `cookiesTag`). It keeps exactly the
 * tags of the readers it folds, so a switch of any feature refreshes it as it refreshed them; a new feature the banner must know about adds a
 * field here and its tag, not a read. The per-feature readers stay for their own screens and parts.
 */

export { cookiesTag } from "@/lib/cache-tags";

export type SiteFacts = {
  /** The store's features (D178); null for Kaizena Flow's own site. */
  features: string[] | null;
  visitCounting: boolean;
  /** Heatmaps and recordings (D656), a store's only. */
  heatmaps: boolean;
  recordings: boolean;
  /** The chat agent is on (D81). */
  chat: boolean;
  /** A published pop-up remembers being closed (D121). */
  modals: boolean;
  /** A published page asks about a first visit (D933), so the site keeps one once a visitor allows preferences. */
  firstVisit: boolean;
  /** A published lock lets readers open pages free each month (D990), so the site keeps them once a visitor allows preferences. */
  freeReads: boolean;
  /** A gift link to one of the site's pages still works (D992), so a visitor who follows it keeps it in a necessary cookie. */
  gifts: boolean;
  /** A store's published page is opened by a plan or by buying it (D994), so a buyer brought back to it keeps the order in a necessary cookie. */
  paid: boolean;
  /** Kaizena Flow's referral program (D131); null for a store. */
  referral: { enabled: boolean; cookieDays: number } | null;
  /** A store's referral or creator link capture (D131, D386); null for Kaizena Flow. */
  affiliate: { capture: boolean; captureDays: number } | null;
  /** Recommendations are on (D139). */
  recommendations: boolean;
  /** A test is running (D148). */
  experiments: boolean;
  /** How many languages Kaizena Flow's own site is offered in (D312); 0 for a store. */
  platformLangs: number;
  scanItems: ScannedItem[];
  notes: CookieNote[];
};

const FACTS = z.object({
  features: z.array(z.string()).nullable(),
  slug: col.textOrNull,
  extension_facts: z.unknown(),
  visit_counting: col.bool,
  heatmaps: col.bool,
  recordings: col.bool,
  chat: col.bool,
  modals: col.bool,
  first_visit: col.bool,
  free_reads: col.bool,
  gifts: col.bool,
  paid: col.bool,
  referral: z.object({ enabled: z.boolean().nullable(), cookieDays: z.number().nullable() }).nullable(),
  affiliate_on: col.bool,
  affiliate_days: col.int,
  creators_on: col.bool,
  creator_days: col.int,
  recommendations: col.bool,
  experiments: col.bool,
  locales: z.unknown(),
  scan_items: z.unknown(),
  notes: z.array(z.unknown()),
});

/**
 * Whether one of the site's published pages has a part shown by a *First visit* condition (D933), anywhere in it (a row, a column, a
 * component, a pop-up's row): the pages' tag already refreshes this statement when a page is published.
 */
function firstVisitAsked(storeId: string | null) {
  return sql`exists (
      select 1 from commerce.pages
      where ${owned(storeId)} and published is not null and jsonb_path_exists(published, '$.** ? (@.fact == "firstVisit")')
    )`;
}

/** Whether one of the site's published pages has a lock with free pages a month (D990): only locked pages are looked into (`lock_keys`). */
function freeReadsOffered(storeId: string | null) {
  return sql`exists (
      select 1 from commerce.pages
      where ${owned(storeId)} and lock_keys is not null and published is not null and jsonb_path_exists(published -> 'rows', '$[*].gate.free')
    )`;
}

export async function siteFacts(storeId: string | null): Promise<SiteFacts> {
  "use cache";
  // A week until a tag is refreshed (D1024, tag-writers.scan.test.ts); a store's facts no longer than until its A/B tests' extension stops
  // by date (below). A gift link that runs out by date leaves its cookie named until the next refresh: the list may name a cookie too many,
  // never one too few.
  if (storeId === null) cacheLife("tagged");
  if (storeId === null) cacheTag(cookiesTag(null), chatTag(null), pagesTag(null), REFERRALS_TAG, PLATFORM_NAVIGATION_TAG);
  else cacheTag(cookiesTag(storeId), chatTag(storeId), pagesTag(storeId), affiliateTag(storeId), recommendTag(storeId), experimentsTag(storeId));
  const store = storeId === null ? null : sql`${storeId}::uuid`;
  const row = await typedRow(
    FACTS,
    sql`
      select
        ${store ? sql`st.features` : sql`null::text[]`} as features,
        ${store ? sql`st.slug` : sql`null::text`} as slug,
        ${store ? sql`case when ab.running then commerce.store_extension_facts(${store}) end` : sql`null::jsonb`} as extension_facts,
        ${store ? sql`coalesce(st.visit_counting, false)` : sql`false`} as visit_counting,
        ${store ? sql`coalesce(st.heatmaps, false)` : sql`false`} as heatmaps,
        ${store ? sql`coalesce(st.recordings, false)` : sql`false`} as recordings,
        exists (select 1 from commerce.chat_agents where ${owned(storeId)} and enabled) as chat,
        ${rememberedModalExists(storeId)} as modals,
        ${firstVisitAsked(storeId)} as first_visit,
        ${freeReadsOffered(storeId)} as free_reads,
        exists (select 1 from commerce.page_gifts where ${owned(storeId)} and revoked_at is null and expires_at > now()) as gifts,
        ${store ? sql`exists (select 1 from commerce.pages where ${owned(storeId)} and (lock_keys @> '["pass"]' or lock_keys @> '["members"]'))` : sql`false`} as paid,
        ${store ? sql`null::jsonb` : sql`(select jsonb_build_object('enabled', r.enabled, 'cookieDays', r.cookie_days) from commerce.referral_program() r)`} as referral,
        ${store ? sql`coalesce(commerce.affiliate_program_on(${store}), false)` : sql`false`} as affiliate_on,
        ${store ? sql`coalesce((select cookie_days from commerce.affiliate_settings where store_id = ${store}), 30)` : sql`30`}::int as affiliate_days,
        ${store ? sql`coalesce(commerce.creator_program_on(${store}), false)` : sql`false`} as creators_on,
        ${store ? sql`coalesce((select cookie_days from commerce.creator_settings where store_id = ${store}), 30)` : sql`30`}::int as creator_days,
        ${store ? sql`coalesce((select enabled from commerce.recommendation_settings where store_id = ${store}), false)` : sql`false`} as recommendations,
        ${store ? sql`ab.running` : sql`false`} as experiments,
        ${store ? sql`null::text[]` : sql`(select locales from commerce.platform_settings limit 1)`} as locales,
        (select items from commerce.cookie_scans
         where coalesce(store_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(${storeId}::uuid, '00000000-0000-0000-0000-000000000000'::uuid) and status = 'done'
         order by finished_at desc limit 1) as scan_items,
        (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'name', name, 'domain', domain, 'category', category, 'provider', provider, 'purpose', purpose) order by name), '[]'::jsonb)
         from commerce.cookie_notes where ${owned(storeId)}) as notes
      from (select 1) one
      ${
        store
          ? // `offset 0` keeps the check one evaluation: the extension facts are read only behind a running test (D1024).
            sql`left join commerce.stores st on st.id = ${store}
              cross join lateral (
                select exists (select 1 from commerce.experiments where store_id = ${store} and status = 'running' and commerce.extension_on(store_id, 'ab_testing')) as running
                offset 0
              ) ab`
          : sql``
      }
    `,
    readDb(),
  );
  if (!row) throw new Error("siteFacts: the statement returned no row");
  // The store's own switches (its features, visit counting, heatmaps and recordings) follow its tag.
  if (row.slug) cacheTag(storeTag(row.slug));
  if (storeId !== null) {
    // `extension_on()` stops by date, and only a running test waits on it: with none, nothing does (D1024).
    const life = row.experiments ? extensionLife(row.extension_facts, "ab_testing") : null;
    if (life) cacheLife(life);
    else cacheLife("tagged");
  }
  return {
    features: storeId === null ? null : (row.features ?? []).map(String),
    visitCounting: row.visit_counting,
    heatmaps: row.heatmaps,
    recordings: row.recordings,
    chat: row.chat,
    modals: row.modals,
    firstVisit: row.first_visit,
    freeReads: row.free_reads,
    gifts: row.gifts,
    paid: row.paid,
    referral:
      storeId === null ? { enabled: Boolean(row.referral?.enabled), cookieDays: Number(row.referral?.cookieDays ?? REFERRAL_DEFAULTS.cookieDays) } : null,
    affiliate:
      storeId === null
        ? null
        : affiliateCapture({ on: row.affiliate_on, creators: row.creators_on, cookieDays: row.affiliate_days, creatorDays: row.creator_days }),
    recommendations: row.recommendations,
    experiments: row.experiments,
    platformLangs: storeId === null ? offeredLangs(row.locales).length : 0,
    scanItems: parseScannedItems(row.scan_items),
    notes: row.notes.flatMap((note) => {
      const parsed = cookieNoteInput.safeParse(note);
      return parsed.success ? [parsed.data] : [];
    }),
  };
}
