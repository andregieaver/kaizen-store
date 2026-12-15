import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { normaliseTvCode, tvCodeFrom, TV_CODE_MINUTES, TV_NAME_MAX, isTvLang, isTvTheme, type TvLang, type TvTheme } from "@/lib/tv-board";

import { audit, type Membership } from "./auth";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * TVs paired to a store (D1014, `commerce.tv_screens`, written only here). A TV that opens `/tv` is given a secret it keeps in an httpOnly
 * cookie (`TV_COOKIE`) and a six-character code it shows; both are kept only as SHA-256 hashes. A member who may change the store's analytics
 * types the code in the admin (`connectScreen()`), and from then on the TV's cookie reads the store's board. Nothing on the TV can name
 * another store or reach the admin: the cookie opens the board and nothing else. Disconnect deletes the row, and the TV asks for a new code.
 */

/** The TV's cookie: its secret, for `/api/tv` only. */
export const TV_COOKIE = "kaizen_tv";
/** A TV keeps its cookie as long as a browser allows one (400 days), renewed as it is used. */
export const TV_COOKIE_DAYS = 400;
/** A TV that never got connected is forgotten after this. */
const WAITING_HOURS = 24;

const SECRET = /^[A-Za-z0-9_-]{43}$/;
const hashOf = (value: string) => createHash("sha256").update(value).digest("hex");
export const isTvSecret = (value: unknown): value is string => typeof value === "string" && SECRET.test(value);

/** The cookie as a route sets it: httpOnly, for `/api/tv` only, sent on the TV's own requests. */
export function tvCookie(secret: string, secure: boolean) {
  return { name: TV_COOKIE, value: secret, httpOnly: true, secure, sameSite: "strict", path: "/api/tv", maxAge: TV_COOKIE_DAYS * 86_400 } as const;
}

export type StartedScreen = { secret: string; code: string; expiresAt: string };

/**
 * A code for a TV: a new one for a TV still waiting (its secret kept), else a new TV. A TV that is connected keeps its store and gets no
 * code (null). A clash of codes (one in a few hundred million) is tried again.
 */
export async function startScreen(secret: unknown): Promise<StartedScreen | null> {
  await db().execute(sql`delete from commerce.tv_screens where store_id is null and created_at < now() - make_interval(hours => ${WAITING_HOURS})`);
  const known = isTvSecret(secret)
    ? await typedRow(z.object({ id: col.uuid, connected: col.bool }), sql`select id, store_id is not null as connected from commerce.tv_screens where secret_hash = ${hashOf(secret)}`)
    : null;
  if (known?.connected) return null;
  const kept = known && isTvSecret(secret) ? secret : null;
  for (let attempt = 0; ; attempt++) {
    const code = tvCodeFrom(randomBytes(6));
    const expires = sql`now() + make_interval(mins => ${TV_CODE_MINUTES})`;
    try {
      if (kept && known) {
        const row = await typedRow(
          z.object({ expires_at: col.timestamp }),
          sql`update commerce.tv_screens set code_hash = ${hashOf(code)}, code_expires_at = ${expires}
              where id = ${known.id}::uuid and store_id is null returning code_expires_at as expires_at`,
        );
        if (row) return { secret: kept, code, expiresAt: row.expires_at };
        return null;
      }
      const fresh = randomBytes(32).toString("base64url");
      const row = await typedRow(
        z.object({ expires_at: col.timestamp }),
        sql`insert into commerce.tv_screens (secret_hash, code_hash, code_expires_at) values (${hashOf(fresh)}, ${hashOf(code)}, ${expires})
            returning code_expires_at as expires_at`,
      );
      if (row) return { secret: fresh, code, expiresAt: row.expires_at };
    } catch (error) {
      if (attempt >= 2) throw error;
    }
  }
}

export type ScreenOf = { id: string; storeId: string | null; theme: TvTheme; lang: TvLang; codeExpiresAt: string | null; renew: boolean };

const SCREEN = z.object({
  id: col.uuid,
  store_id: col.textOrNull,
  theme: col.text,
  lang: col.text,
  code_expires_at: col.timestampOrNull,
  renew: col.bool,
});

/**
 * The TV behind a cookie, or null for none. Marks it seen at most once a minute; `renew` says it was, and its cookie is set again then, so a
 * TV left on never loses it.
 */
export async function screenOf(secret: unknown): Promise<ScreenOf | null> {
  if (!isTvSecret(secret)) return null;
  const row = await typedRow(
    SCREEN,
    sql`
      with seen as (
        update commerce.tv_screens set last_seen_at = now()
        where secret_hash = ${hashOf(secret)} and store_id is not null and (last_seen_at is null or last_seen_at < now() - interval '1 minute')
        returning id
      )
      select s.id, s.store_id::text, s.theme, s.lang, s.code_expires_at, exists (select 1 from seen) as renew
      from commerce.tv_screens s where s.secret_hash = ${hashOf(secret)}
    `,
  );
  if (!row) return null;
  return {
    id: row.id,
    storeId: row.store_id,
    theme: isTvTheme(row.theme) ? row.theme : "ink",
    lang: isTvLang(row.lang) ? row.lang : "en",
    codeExpiresAt: row.code_expires_at,
    renew: row.renew,
  };
}

export type ConnectInput = { code: unknown; theme: unknown; lang: unknown; name: unknown };
export type ConnectOutcome = { ok: true; id: string; name: string } | { ok: false; problem: "code" };

/**
 * Connect: the TV showing `code` becomes the store's, with its look, language and name (`TV {n}` when none is given). Only a code still
 * waiting and not ended; the caller checks the member may change analytics and counts the try (`tv_connect`).
 */
export async function connectScreen(member: Membership, input: ConnectInput): Promise<ConnectOutcome> {
  const code = normaliseTvCode(input.code);
  if (!code) return { ok: false, problem: "code" };
  const theme: TvTheme = isTvTheme(input.theme) ? input.theme : "ink";
  const lang: TvLang = isTvLang(input.lang) ? input.lang : "en";
  const typed = typeof input.name === "string" ? input.name.trim().slice(0, TV_NAME_MAX) : "";
  const row = await typedRow(
    z.object({ id: col.uuid, name: col.text }),
    sql`
      update commerce.tv_screens set store_id = ${member.store.id}::uuid, connected_at = now(), connected_by = ${member.account.id}::uuid,
        code_hash = null, code_expires_at = null, theme = ${theme}, lang = ${lang},
        name = case when ${typed} <> '' then ${typed}
          else 'TV ' || ((select count(*) from commerce.tv_screens t where t.store_id = ${member.store.id}::uuid) + 1)::text end
      where code_hash = ${hashOf(code)} and store_id is null and code_expires_at > now()
      returning id, name
    `,
  );
  if (!row) return { ok: false, problem: "code" };
  await audit(member.account.id, member.store.id, "analytics.tv_connected", { screen: row.id, theme, lang }, { area: "analytics", target: { type: "tv_screen", id: row.id } });
  return { ok: true, id: row.id, name: row.name };
}

export type ScreenRow = { id: string; name: string; theme: TvTheme; lang: TvLang; connectedAt: string; lastSeenAt: string | null };

const SCREEN_ROW = z.object({ id: col.uuid, name: col.text, theme: col.text, lang: col.text, connected_at: col.timestamp, last_seen_at: col.timestampOrNull });

/** The store's TVs, first connected first. */
export async function listScreens(storeId: string): Promise<ScreenRow[]> {
  const rows = await typedRows(
    SCREEN_ROW,
    sql`select id, name, theme, lang, connected_at, last_seen_at from commerce.tv_screens where store_id = ${storeId}::uuid order by connected_at, id limit 100`,
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    theme: isTvTheme(r.theme) ? r.theme : "ink",
    lang: isTvLang(r.lang) ? r.lang : "en",
    connectedAt: r.connected_at,
    lastSeenAt: r.last_seen_at,
  }));
}

/** A TV's look, language or name changed; the TV shows it at its next read. */
export async function updateScreen(member: Membership, id: unknown, input: { theme?: unknown; lang?: unknown; name?: unknown }): Promise<boolean> {
  if (!z.uuid().safeParse(id).success) return false;
  const theme = isTvTheme(input.theme) ? input.theme : null;
  const lang = isTvLang(input.lang) ? input.lang : null;
  const name = typeof input.name === "string" && input.name.trim() !== "" ? input.name.trim().slice(0, TV_NAME_MAX) : null;
  const row = await typedRow(
    z.object({ id: col.uuid }),
    sql`
      update commerce.tv_screens set theme = coalesce(${theme}, theme), lang = coalesce(${lang}, lang), name = coalesce(${name}, name)
      where id = ${id as string}::uuid and store_id = ${member.store.id}::uuid returning id
    `,
  );
  if (!row) return false;
  await audit(member.account.id, member.store.id, "analytics.tv_changed", { screen: row.id, theme, lang }, { area: "analytics", target: { type: "tv_screen", id: row.id } });
  return true;
}

/** Disconnect: the TV is forgotten, and asks for a new code at its next read. Its name, or null when the store has no such TV. */
export async function disconnectScreen(member: Membership, id: unknown): Promise<string | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const row = await typedRow(
    z.object({ id: col.uuid, name: col.text }),
    sql`delete from commerce.tv_screens where id = ${id as string}::uuid and store_id = ${member.store.id}::uuid returning id, name`,
  );
  if (!row) return null;
  await audit(member.account.id, member.store.id, "analytics.tv_disconnected", { screen: row.id }, { area: "analytics", target: { type: "tv_screen", id: row.id } });
  return row.name;
}
