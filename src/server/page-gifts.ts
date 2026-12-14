import "server-only";

import { randomBytes } from "node:crypto";

import { sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";

import { db } from "@/db/client";
import { blogPath } from "@/lib/blogs";
import { cookiesTag } from "@/lib/cache-tags";
import { GIFT_MAX_DAYS, GIFTS_PER_PAGE, giftCookieName, giftPath, giftTokensOf, isGiftToken, type GiftState, type PageGiftItem } from "@/lib/page-gifts";
import { marketOrigin, marketUrl, storeBase, storeHref } from "@/lib/paths";
import { previewTokenHash } from "@/lib/preview-token";
import { siteUrl } from "@/lib/site";

import type { Account } from "./auth";
import { owned } from "./owned";
import { refreshTag } from "./refresh";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * Gift links (D992, `docs/locked-content.md`): the only writer of `commerce.page_gifts`. A gift opens one locked page or article of a store,
 * or of Kaizena Flow's own site (`storeId` null), for whoever has its link, until it ends (a week to a year) or is stopped. The token is made
 * here and handed back once; the database keeps only its SHA-256 (as a preview link's, `preview-token.ts`), so neither the list nor a leak of
 * the table opens anything. `giftByToken()` is the route's one reader of a token, `giftNow()` the page's.
 */

/** A new token: `gf_` and 32 random bytes in base64url. */
const newGiftToken = (): string => `gf_${randomBytes(32).toString("base64url")}`;

const isUuid = (value: string) => z.uuid().safeParse(value).success;

export type MadeGift = { ok: true; id: string; token: string; expiresAt: string } | { ok: false; problem: "missing" | "too_many" };

/** Makes a gift of one of the site's pages or articles, good for `days` (1 to 365). The token is in the answer only. */
export async function makeGift(account: Account, storeId: string | null, page: { id: string; type: "page" | "article" }, days: number): Promise<MadeGift> {
  if (!isUuid(page.id) || !Number.isInteger(days) || days < 1 || days > GIFT_MAX_DAYS) return { ok: false, problem: "missing" };
  const found = await typedRow(
    z.object({ live: col.int }),
    sql`
      select (select count(*)::int from commerce.page_gifts g where g.page_id = p.id and g.revoked_at is null and g.expires_at > now()) as live
      from commerce.pages p
      where p.id = ${page.id}::uuid and ${owned(storeId, sql`p.store_id`)} and p.type = ${page.type}
    `,
  );
  if (!found) return { ok: false, problem: "missing" };
  if (found.live >= GIFTS_PER_PAGE) return { ok: false, problem: "too_many" };
  const token = newGiftToken();
  const row = await typedRow(
    z.object({ id: col.uuid, expires_at: col.timestamp }),
    sql`
      insert into commerce.page_gifts (store_id, page_id, token_hash, expires_at, created_by)
      values (${storeId}::uuid, ${page.id}::uuid, ${previewTokenHash(token)}, now() + make_interval(days => ${days}::int), ${account.id}::uuid)
      returning id, expires_at
    `,
  );
  const { audit } = await import("./auth");
  await audit(account.id, storeId, "website.page_gift_made", { gift: row!.id, page: page.id, days }, { area: "website", target: { type: page.type, id: page.id } });
  // The site's cookie list names the gift cookie while a gift works (`siteFacts().gifts`).
  refreshTag(cookiesTag(storeId));
  return { ok: true, id: row!.id, token, expiresAt: row!.expires_at };
}

/** Stops one of a page's gifts; true when it was still good. */
export async function stopGift(account: Account, storeId: string | null, pageId: string, giftId: string): Promise<boolean> {
  if (!isUuid(pageId) || !isUuid(giftId)) return false;
  const rows = await db().execute(sql`
    update commerce.page_gifts set revoked_at = now(), revoked_by = ${account.id}::uuid
    where id = ${giftId}::uuid and page_id = ${pageId}::uuid and ${owned(storeId)} and revoked_at is null
    returning id
  `);
  if (rows.length === 0) return false;
  const { audit } = await import("./auth");
  await audit(account.id, storeId, "website.page_gift_stopped", { gift: giftId, page: pageId }, { area: "website" });
  refreshTag(cookiesTag(storeId));
  return true;
}

/** A page's gifts that are good, and those that ended in the last 60 days, newest first: until when, how often followed, by whom. */
export async function listGifts(storeId: string | null, pageId: string): Promise<PageGiftItem[]> {
  if (!isUuid(pageId)) return [];
  const rows = await typedRows(
    z.object({ id: col.uuid, created_at: col.timestamp, expires_at: col.timestamp, by: col.textOrNull, live: col.bool, revoked_at: col.timestampOrNull, opens: col.int }),
    sql`
      select g.id, g.created_at, g.expires_at, nullif(a.name, '') as by, (g.revoked_at is null and g.expires_at > now()) as live, g.revoked_at, g.opens
      from commerce.page_gifts g
      left join commerce.accounts a on a.id = g.created_by
      where g.page_id = ${pageId}::uuid and ${owned(storeId, sql`g.store_id`)} and coalesce(g.revoked_at, g.expires_at) > now() - interval '60 days'
      order by g.created_at desc, g.id desc
      limit 40
    `,
  );
  return rows.map((r) => ({ id: r.id, createdAt: r.created_at, expiresAt: r.expires_at, by: r.by, live: r.live, revokedAt: r.revoked_at, opens: r.opens }));
}

/** What a followed token names: its site and page (to send the reader on to), and whether it is still good. */
export type GiftOpen = {
  id: string;
  storeId: string | null;
  storeSlug: string | null;
  /** The page's path inside a market of its store (`/about`, `/blog/news`, `/blogs/journal/news`), or on Kaizena Flow's own site. */
  path: string;
  live: boolean;
};

/**
 * The route's one reader of a token: the gift it names, good or ended, while its site is open (a store active), its page counted once more
 * when it is good. Anything else is null, whatever the reason, so a visitor learns nothing from a wrong token.
 */
export async function giftByToken(token: unknown): Promise<GiftOpen | null> {
  if (!isGiftToken(token)) return null;
  const row = await typedRow(
    z.object({ id: col.uuid, store_id: col.uuid.nullable(), store_slug: col.textOrNull, slug: col.text, type: z.enum(["page", "article"]), blog: col.textOrNull, live: col.bool }),
    sql`
      with found as (
        select g.id, g.store_id, g.page_id, (g.revoked_at is null and g.expires_at > now()) as live
        from commerce.page_gifts g
        where g.token_hash = ${previewTokenHash(token)}
      ), counted as (
        -- Run once whether or not the select reads it (a data-modifying WITH): a good gift's opens count one more.
        update commerce.page_gifts set opens = opens + 1 where id = (select id from found where live) returning id
      )
      select f.id, f.store_id, s.slug as store_slug, p.slug, p.type, b.handle as blog, f.live
      from found f
      join commerce.pages p on p.id = f.page_id
      left join commerce.stores s on s.id = f.store_id
      -- An article in another of the store's blogs (D341) is at that blog's address.
      left join commerce.blogs b on p.type = 'article' and b.store_id = f.store_id and not b.main and b.id::text = p.published ->> 'blogId'
      where f.store_id is null or s.status = 'active'
    `,
  );
  if (!row) return null;
  const base = row.type === "article" ? blogPath(row.blog ? { main: false, handle: row.blog } : { main: true, handle: "" }) : "";
  return { id: row.id, storeId: row.store_id, storeSlug: row.store_slug, path: `${base}/${row.slug}`, live: row.live };
}

/**
 * Whether the reader of this request was given this page (D992): `open` while a gift in their gift cookie is good, `ended` when the cookie
 * holds only gifts of the page that ended or were stopped, else null. Read inside the locked rows' hole only, after `holdsKey()`; the
 * database is asked only when the cookie holds a token.
 */
export async function giftNow(owner: string | null, pageId: string): Promise<GiftState> {
  const tokens = giftTokensOf((await cookies()).get(giftCookieName(owner))?.value);
  if (tokens.length === 0) return null;
  const hashes = `{${tokens.map(previewTokenHash).join(",")}}`;
  const row = await typedRow(
    z.object({ live: col.bool }),
    sql`
      select bool_or(revoked_at is null and expires_at > now()) as live
      from commerce.page_gifts
      where token_hash = any(${hashes}::text[]) and page_id = ${pageId}::uuid and ${owned(owner)}
      having count(*) > 0
    `,
  );
  return row ? (row.live ? "open" : "ended") : null;
}

/** The main market of a store, as its pages' addresses start (the builder's own, `siteBase`); null for a store that is gone. */
async function mainMarket(storeSlug: string): Promise<string | null> {
  const { getStore } = await import("./stores");
  return (await getStore(storeSlug))?.markets[0]?.slug ?? null;
}

/**
 * A gift's link as its giver copies it: on the host of the page's main market (a store's own domain, a language's, or Kaizena Flow's), so the
 * cookie it leaves is where the page is read.
 */
export async function giftLinkUrl(storeSlug: string | null, token: string): Promise<string> {
  const market = storeSlug ? await mainMarket(storeSlug) : null;
  const origin = storeSlug && market ? marketOrigin(storeSlug, market) : siteUrl();
  return `${origin}${giftPath(token)}`;
}

/** Where a followed gift sends its reader: the page in its store's main market, or on Kaizena Flow's own site. */
export async function giftPageUrl(gift: Pick<GiftOpen, "storeSlug" | "path">): Promise<string> {
  if (!gift.storeSlug) return `${siteUrl()}${gift.path}`;
  const market = await mainMarket(gift.storeSlug);
  return market ? marketUrl(gift.storeSlug, market, gift.path) : storeHref(gift.storeSlug, storeBase(gift.storeSlug) || "/");
}
