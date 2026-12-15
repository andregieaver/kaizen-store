import "server-only";

import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { lockKind, splitAtGate, unlockBlocks, type RowGate } from "@/lib/content-lock";
import { consentCookieName, decodeConsent } from "@/lib/cookie-consent";
import { PLATFORM_TIME_ZONE } from "@/lib/dates";
import { decodeFreeReads, encodeFreeReads, FREE_READS_DAYS, freeReadMonth, freeReadOf, freeReadsCookieName, withFreeRead } from "@/lib/free-reads";
import { t } from "@/lib/i18n";
import { lockText } from "@/lib/lock-text";
import type { Market } from "@/lib/markets";
import { parsePageContent } from "@/lib/page-content";
import { PLATFORM_LANGS, type PlatformLang } from "@/lib/platform-lang";

import { companyKey, platformMember, storeMember, storePass } from "./content-lock";
import { createSignInCode, startSession, verifySignInCode } from "./customers";
import { experimentOfPage } from "./experiments-read";
import { houseStoreId } from "./house-customers";
import { log } from "./log";
import { setAccountSubscription } from "./marketing-subscribers";
import { owned } from "./owned";
import { marketIn } from "./shop";
import { sendSignInCode } from "./shopper-emails";
import { getCourseSiteStore, getOpenStore, storeSlugOf, type Store } from "./stores";
import { typedRow } from "./typed-rows";

/**
 * Opening a page's lock (D974, D979, D981, `docs/locked-content.md`): signing in with the store's own code (D28), as My account does, so
 * nothing is added to who a customer is and there is no new cookie. The email key opens with the code; the members key with the code of a
 * reader who holds a plan, the pass key with that of a reader who bought the page (`content-lock.ts`). Loaded by `/api/unlock` and the
 * page's *Pay* (`publishedLock()`) alone.
 */

/** What the email box sends: the page's owner (a store's id, or null for Kaizena Flow's own), its market or language, and a step. */
export const unlockRequest = z.object({
  store: z.uuid().nullable(),
  market: z.string().max(40).nullable(),
  /** Kaizena Flow's own pages: the language the page is drawn in. */
  lang: z.enum(PLATFORM_LANGS).optional(),
  /** The page whose lock the box stands on; or, for a course's box (D995), the course. */
  page: z.uuid().optional(),
  course: z.uuid().optional(),
  step: z.enum(["email", "code"]),
  email: z.email().max(254),
  code: z.string().max(20).optional(),
  /** The reader ticked the newsletter box (only where the box offers it). */
  news: z.boolean().optional(),
}).refine((request) => (request.page === undefined) !== (request.course === undefined), { message: "A page or a course." });
export type UnlockRequest = z.infer<typeof unlockRequest>;

/**
 * The email box's next step: the code was sent, the lock is open, the reader is signed in but holds no plan that opens it (`member`, D979),
 * or what went wrong in the reader's words.
 */
export type UnlockAnswer = { step: "code" | "member"; message: string } | { step: "open" } | { step: "email" | "code"; error: string };

/** The store a lock signs its readers in to, the market its code email is written for, and the reader's language. */
type SignIn = { store: Store; market: Market; lang: string };

/** A page's lock as published: its gate and its email box's newsletter offer, or null when no page of the owner's that `where` picks is locked. */
async function lockWhere(owner: string | null, where: SQL): Promise<{ gate: RowGate; news: { offered: boolean; text: string | null } } | null> {
  const row = await typedRow(
    z.object({ published: z.unknown() }),
    sql`select published from commerce.pages
        where ${owned(owner)} and ${where} and published_at is not null and lock_keys is not null limit 1`,
  );
  const content = row ? parsePageContent(row.published) : null;
  const gate = content ? splitAtGate(content.rows).gate : null;
  const box = gate ? unlockBlocks(gate)[0] : undefined;
  if (!gate?.gate || !box) return null;
  // A members lock (D979) and a paid one (D981) offer no newsletter box: their box signs members and buyers in.
  return { gate: gate.gate, news: { offered: box.news !== false && lockKind(gate.gate) === "email", text: box.newsText ?? null } };
}

/**
 * The lock of the page the email box stands on: the page's own, or that of a version of it a running A/B test (D148) draws under its id.
 * The page's *Pay* reads it too (D981): the pass it sells is the published lock's, never one a form names.
 */
export async function publishedLock(owner: string | null, pageId: string) {
  const own = await lockWhere(owner, sql`id = ${pageId}::uuid`);
  if (own || !owner) return own;
  const slugs = ((await experimentOfPage(owner, pageId))?.variants ?? []).flatMap((v) => (v.slug ? [v.slug] : []));
  if (slugs.length === 0) return null;
  return lockWhere(owner, sql`type = 'variant' and slug in (${sql.join(slugs.map((slug) => sql`${slug}`), sql`, `)})`);
}

/**
 * A published course's gate (D995, `docs/courses.md`), as its email box opens it: the store's course (Kaizena Flow's own are its own store's),
 * null when it is not published or anyone may take it. Its box offers no newsletter: a course's learners are asked nothing more.
 */
export async function courseLock(owner: string | null, courseId: string): Promise<{ gate: RowGate; news: { offered: boolean; text: string | null } } | null> {
  if (!owner) return null;
  const row = await typedRow(
    z.object({ gate: z.unknown() }),
    sql`select gate from commerce.courses where store_id = ${owner}::uuid and id = ${courseId}::uuid and status = 'published' and gate is not null`,
  );
  const { readGate } = await import("@/lib/courses");
  const gate = row ? readGate(row.gate) : null;
  return gate ? { gate, news: { offered: false, text: null } } : null;
}

async function signInPlace(request: UnlockRequest): Promise<SignIn | null> {
  if (request.store) {
    const slug = await storeSlugOf(request.store);
    // A workspace's course site (D1005) signs its learners in too.
    const store = slug ? await getCourseSiteStore(slug) : null;
    const market = store ? marketIn(store, request.market) : undefined;
    return store && market ? { store, market, lang: market.lang } : null;
  }
  // Kaizena Flow's own pages sign readers in to its own store (D467), whose code email is written in the page's language where it can be.
  const house = await houseStoreId();
  const slug = house ? await storeSlugOf(house) : null;
  const store = slug ? await getOpenStore(slug) : null;
  if (!store) return null;
  const lang: PlatformLang = request.lang ?? "en";
  const market = store.markets.find((m) => m.lang === lang) ?? store.markets[0];
  return market ? { store, market, lang } : null;
}

/**
 * One step of opening a lock. `email`: a code is emailed (the same answer whatever the address, so it reveals no account), at most five an
 * hour. `code`: a right code signs the reader in (the customer made on first sign-in, as My account does), keeps the newsletter consent if
 * they ticked it and the box offers it, and counts one unlock for the page. A members lock (D979) opens only for a reader who holds one of
 * its plans; one who holds none stays signed in and is told so, so the plan they then choose is theirs.
 */
export async function unlockStep(request: UnlockRequest): Promise<{ status: number; answer: UnlockAnswer }> {
  const [lock, place] = await Promise.all([
    request.course ? courseLock(request.store, request.course) : request.page ? publishedLock(request.store, request.page) : null,
    signInPlace(request),
  ]);
  const lang = place?.lang ?? request.lang ?? "en";
  const words = t(lang);
  if (!lock || !place) return { status: 404, answer: { step: request.step, error: lockText(lang).failed } };
  const { store, market } = place;
  if (request.step === "email") {
    const code = await createSignInCode(store.id, request.email);
    if (!code) return { status: 429, answer: { step: "email", error: words.account.tooManyCodes } };
    await sendSignInCode(store.id, market.code, market.locale, request.email, code);
    return { status: 200, answer: { step: "code", message: words.account.codeSent(request.email) } };
  }
  const code = (request.code ?? "").replace(/\D/g, "");
  const customerId = code.length === 6 ? await verifySignInCode(store.id, request.email, code) : null;
  if (!customerId) return { status: 400, answer: { step: "code", error: words.account.wrongCode } };
  await startSession(store.id, customerId);
  if (!lock.gate.keys.includes("email") && !(await holdsAfterSignIn(lock.gate, request, store, customerId))) {
    // Signed in, but neither a plan nor the page bought opens it: they stay signed in, so the plan or the page they then buy is theirs.
    return { status: 200, answer: { step: "member", message: lockKind(lock.gate) === "pass" ? lockText(lang).noPass : lockText(lang).noPlan } };
  }
  if (request.news && lock.news.offered) {
    await setAccountSubscription(store.id, customerId, true, {
      text: lock.news.text ?? words.news.consent(store.name),
      locale: market.locale,
      marketCode: market.code,
      source: "form",
    });
  }
  if (request.page) await countUnlock(request.page);
  log("info", "lock.opened", { ...(request.course ? { course: request.course } : { page: request.page }), store: request.store ?? "platform", news: Boolean(request.news && lock.news.offered) });
  return { status: 200, answer: { step: "open" } };
}

/**
 * Whether the reader the code just signed in holds a lock's members or pass key. Kaizena Flow's own pages (its own store's too, D484) are opened
 * by a Kaizena Flow plan, found by the address the code proved; a store's by one of its plans, or by a paid order of the page's pass (D981),
 * a guest's order among them, as the sign-in claimed it, or by what their company's main account holds when the lock lets companies in (D993).
 */
async function holdsAfterSignIn(gate: RowGate, request: UnlockRequest, store: Store, customerId: string): Promise<boolean> {
  const platform = store.house || !request.store;
  if (gate.keys.includes("members")) {
    const member = platform ? await platformMember({ email: request.email }, gate.plans) : await storeMember(store.id, customerId, gate.plans);
    if (member) return true;
  }
  if (gate.keys.includes("pass") && gate.pass !== undefined && !platform && (await storePass(store.id, customerId, gate.pass))) return true;
  // A whole company (D993): what its main account holds opens it for its people.
  return !platform && companyKey(store.id, customerId, gate);
}

/**
 * Counts one opening of a page for today, in its store's time zone (Kaizena Flow's for its own pages): an unlock, or a page opened free
 * (D990). The only writer of `page_unlocks`.
 */
async function countUnlock(pageId: string, free = false): Promise<void> {
  const [unlocks, frees] = free ? [0, 1] : [1, 0];
  await db().execute(sql`
    insert into commerce.page_unlocks (page_id, store_id, day, unlocks, free_reads)
    select p.id, p.store_id, (now() at time zone coalesce(s.time_zone, ${PLATFORM_TIME_ZONE}))::date, ${unlocks}::int, ${frees}::int
      from commerce.pages p left join commerce.stores s on s.id = p.store_id
     where p.id = ${pageId}::uuid
    on conflict (page_id, day) do update
      set unlocks = commerce.page_unlocks.unlocks + excluded.unlocks, free_reads = commerce.page_unlocks.free_reads + excluded.free_reads
  `);
}

/** A page opened free (D990), as `FreeReadKeeper` sends it: the page's owner (a store's id, or null for Kaizena Flow's own) and the page. */
export const freeReadRequest = z.object({ free: z.literal(true), store: z.uuid().nullable(), page: z.uuid() });
export type FreeReadRequest = z.infer<typeof freeReadRequest>;

/** The cookies of the request and its answer, as a route handler has them (`next/headers`). */
type CookieJar = {
  get(name: string): { value: string } | undefined;
  set(name: string, value: string, options: { maxAge: number; path: string; sameSite: "lax"; secure: boolean; httpOnly: boolean }): unknown;
};

/**
 * Keeps a page the reader opened free (D990): only while the page's published lock lets readers open pages free, the reader allows preference
 * cookies on the site, and the month has room or already holds the page. The page goes into the site's free pages cookie (readable in the
 * browser, so the consent manager deletes it with the choice) and counts one for the page and the day, once a month a reader. Answers 204, 403
 * without consent, 404 without such a lock, 409 when the month's are read.
 */
export async function recordFreeRead(request: FreeReadRequest, jar: CookieJar, secure: boolean, now = new Date()): Promise<number> {
  const lock = await publishedLock(request.store, request.page);
  if (!lock?.gate.free) return 404;
  const preferences = decodeConsent(jar.get(consentCookieName(request.store))?.value)?.choices.preferences === true;
  if (!preferences) return 403;
  const month = freeReadMonth(now);
  const name = freeReadsCookieName(request.store);
  const marks = decodeFreeReads(jar.get(name)?.value, month);
  const read = freeReadOf(marks, request.page, lock.gate.free, true);
  if (!read.open) return 409;
  if (!read.counts) return 204;
  jar.set(name, encodeFreeReads(month, withFreeRead(marks, request.page)), { maxAge: FREE_READS_DAYS * 86_400, path: "/", sameSite: "lax", secure, httpOnly: false });
  await countUnlock(request.page, true);
  log("info", "lock.free_read", { page: request.page, store: request.store ?? "platform" });
  return 204;
}
