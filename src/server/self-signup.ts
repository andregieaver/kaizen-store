import "server-only";

import { createHash, createHmac, randomBytes } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";
import { cacheLife, cacheTag, updateTag } from "next/cache";

import { db } from "@/db/client";
import { passwordProblem } from "@/lib/password";
import { requestLang } from "@/lib/access-emails";
import { platformPath, type PlatformLang } from "@/lib/platform-lang";
import { parseKey } from "@/lib/secret-box";
import { siteUrl } from "@/lib/site";
import { slugProblem, suggestSlug } from "@/lib/slug";

import { audit, passMembership, type Account } from "./auth";
import { afterAnswer } from "./after-answer";
import { offerLinkByEmail } from "./kaizen-life-accounts";
import { log } from "./log";
import { TRIAL_DAYS, writeTrial } from "./store-trial";
import { col, typedRow } from "./typed-rows";
import { adminAuth } from "./supabase-admin";
import { approveAccessRequest, createAccessRequest, isSlugTaken, sendAccessEmail, type AccessRequestInput } from "./platform";
import { sameEmail } from "@/lib/email-address";

type Row = Record<string, unknown>;

/**
 * Self-serve sign-up (wave 9 unit F, D359, `docs/wave-9-platform.md` section 3, F): while the platform's switch is on
 * (`platform_settings.self_serve_signup`, written only by `setSelfServe()`), `/sign-up` keeps the request as ever and emails a link to confirm
 * the address; the page the link opens has a button, and the press makes the account and the store through the approval's own path
 * (`approveAccessRequest()` with no admin, so `commerce.approve_access_request()`), then starts the store's trial. Nothing is made by opening
 * the link. At most `SIGNUPS_PER_ADDRESS_DAY` sign-ups an address a day and `SIGNUPS_PER_NETWORK_HOUR` a network an hour, counted under keyed
 * hashes in `commerce.chat_usage` (never the address or the network); the answer is the same whether a sign-up was counted, refused or merged.
 */

export const SIGNUPS_PER_ADDRESS_DAY = 3;
export const SIGNUPS_PER_NETWORK_HOUR = 20;
export const CONFIRM_HOURS = 24;
/** Requests never confirmed are deleted this many days after their link ended. */
export const UNCONFIRMED_KEPT_DAYS = 7;

/** Whether self-serve sign-up is on. Off when the database cannot say. */
export async function selfServeOn(): Promise<boolean> {
  try {
    const [row] = await db().execute<Row>(sql`select coalesce((select self_serve_signup from commerce.platform_settings limit 1), false) as on`);
    return Boolean(row?.on);
  } catch (error) {
    log("error", "self_signup.setting_failed", {}, error);
    return false;
  }
}

/** The cache tag of the switch as the sign-up page reads it. */
export const SIGNUP_TAG = "self-signup";

/** The switch for the sign-up page's words, cached under `SIGNUP_TAG` (the page stays prerendered); `selfServeOn()` decides. */
export async function selfServeShown(): Promise<boolean> {
  "use cache";
  cacheLife("hours");
  cacheTag(SIGNUP_TAG);
  return selfServeOn();
}

/** Turns self-serve sign-up on or off (platform admins), audited. */
export async function setSelfServe(admin: Account, on: boolean): Promise<void> {
  await db().execute(sql`update commerce.platform_settings set self_serve_signup = ${on}`);
  await audit(admin.id, null, "platform.self_serve_signup_set", { on });
  updateTag(SIGNUP_TAG);
}

/** A counter's bucket: an HMAC with a key made from the settings key for this use alone, else (tests, a build) a plain hash. */
export function signupBucket(kind: "address" | "network", value: string, env: string | undefined = process.env.SETTINGS_ENCRYPTION_KEY): string {
  const plain = value.trim().toLowerCase();
  const key = parseKey(env);
  const digest = key
    ? createHmac("sha256", createHmac("sha256", key).update("kaizen:self-signup").digest()).update(`${kind}|${plain}`).digest("hex")
    : createHash("sha256").update(`kaizen:self-signup|${kind}|${plain}`).digest("hex");
  return `signup:${kind[0]}:${digest.slice(0, 32)}`;
}

/** Counts one sign-up for the address and the network, and says whether both are still within their limits. A failure to count refuses. */
export async function takeSignupSlot(email: string, network: string | null): Promise<boolean> {
  try {
    const day = sql`date_trunc('day', now())`;
    const hour = sql`date_trunc('hour', now())`;
    const [address] = await db().execute<Row>(sql`
      insert into commerce.chat_usage (store_id, bucket, "window", count) values (null, ${signupBucket("address", email)}, ${day}, 1)
      on conflict (store_id, bucket, "window") do update set count = commerce.chat_usage.count + 1 returning count
    `);
    let networkCount = 0;
    if (network) {
      const [row] = await db().execute<Row>(sql`
        insert into commerce.chat_usage (store_id, bucket, "window", count) values (null, ${signupBucket("network", network)}, ${hour}, 1)
        on conflict (store_id, bucket, "window") do update set count = commerce.chat_usage.count + 1 returning count
      `);
      networkCount = Number(row?.count ?? 0);
    }
    return Number(address?.count ?? 0) <= SIGNUPS_PER_ADDRESS_DAY && networkCount <= SIGNUPS_PER_NETWORK_HOUR;
  } catch (error) {
    log("error", "self_signup.count_failed", {}, error);
    return false;
  }
}

const hashOf = (token: string) => createHash("sha256").update(token).digest("hex");
const isToken = (token: string) => /^[A-Za-z0-9_-]{43}$/.test(token);

/** The page a confirmation link opens, in the request's language. */
export const confirmPath = (lang: PlatformLang, token: string) => platformPath(lang, `/sign-up/confirm/${token}`);

/**
 * A sign-up while the switch is on: within the limits, the request is kept (`createAccessRequest()`, merged with one pending for the
 * address) and marked self-serve with a new link, emailed to the address. Never says which happened.
 */
export async function startSelfSignup(
  input: AccessRequestInput,
  network: string | null,
  /** The Dream Factory's drill (D409) is handed the link's token, as the email would hand it to a person; nothing else is. */
  options: { onToken?: (token: string) => void } = {},
): Promise<void> {
  if (!(await takeSignupSlot(input.email, network))) {
    log("warn", "self_signup.limited", {});
    return;
  }
  await createAccessRequest(input, { quiet: true });
  const token = randomBytes(32).toString("base64url");
  const [row] = await db().execute<Row>(sql`
    update commerce.access_requests
       set self_serve = true, confirm_hash = ${hashOf(token)}, confirm_expires_at = now() + make_interval(hours => ${CONFIRM_HOURS})
     where lower(email) = lower(${input.email}) and status = 'pending'
    returning id, locale
  `);
  if (!row) return;
  options.onToken?.(token);
  await sendAccessEmail("confirm", String(row.id), `${siteUrl()}${confirmPath(requestLang(row.locale as string | null), token)}`);
  log("info", "self_signup.started", { requestId: String(row.id) });
}

/**
 * What the confirmation page shows for a link: the store's (or the business's) name, the request's language and whether it asks for no store
 * (a sign-up for extensions, D748 E7), or null for a link that does not work.
 */
export async function confirmationOf(token: string): Promise<{ storeName: string; lang: PlatformLang; workspace: boolean } | null> {
  if (!isToken(token)) return null;
  const row = await typedRow(
    z.object({ store_name: col.text, locale: col.textOrNull, wants_store: col.bool }),
    sql`
      select store_name, locale, wants_store from commerce.access_requests
      where confirm_hash = ${hashOf(token)} and status = 'pending' and self_serve and confirm_expires_at > now()
    `,
  );
  return row ? { storeName: row.store_name, lang: requestLang(row.locale), workspace: !row.wants_store } : null;
}

/** A free store address from the store's name: the name's own, else with a number, else with a random end. */
export async function freeSlug(storeName: string): Promise<string> {
  const suggested = suggestSlug(storeName) || "store";
  // `try` and addresses starting `try-` are the page builder's sandboxes' (D457): a store named so gets `my-` before its name.
  const base = suggested === "try" || suggested.startsWith("try-") ? `my-${suggested}`.slice(0, 40).replace(/-+$/, "") : suggested;
  const stem = base.slice(0, 34).replace(/-+$/, "");
  if (base.length >= 3 && !slugProblem(base) && !(await isSlugTaken(base))) return base;
  for (let n = 2; n <= 9; n++) if (!(await isSlugTaken(`${stem}-${n}`))) return `${stem}-${n}`;
  return `${stem}-${randomBytes(3).toString("hex")}`;
}

export type ConfirmResult =
  | { ok: true; storeName: string; password: boolean; workspace: boolean }
  | { ok: false; problem: "unknown" | "off" | "failed" | "password"; workspace?: boolean };

/** Sets the new owner's password in Supabase Auth (an account confirmed by our own link); false when it could not be set. Injectable for tests. */
export type SetOwnerPassword = (email: string, password: string) => Promise<boolean>;

/** Through Supabase Auth's admin API: a new user with the address confirmed, or the existing one's password set. Never throws. */
export const setOwnerPasswordWithSupabase: SetOwnerPassword = async (email, password) => {
  const client = adminAuth();
  if (!client.ok) return false;
  try {
    const made = await client.admin.createUser({ email, password, email_confirm: true });
    if (!made.error) return true;
    // An address Supabase already knows (an earlier magic-link sign-in): its password is set instead, found among the users by address.
    for (let page = 1; page <= 20; page++) {
      const listed = await client.admin.listUsers({ page, perPage: 200 });
      if (listed.error) return false;
      const user = listed.data.users.find((u) => sameEmail(u.email ?? "", email));
      if (user) return !(await client.admin.updateUserById(user.id, { password })).error;
      if (listed.data.users.length < 200) return false;
    }
    return false;
  } catch (error) {
    log("error", "self_signup.password_failed", {}, error);
    return false;
  }
};

/**
 * The press on the confirmation page: the link is used once (claimed before anything is made), then, with the switch still on, the store
 * is made through the approval's own path and its trial started. Off, or when making the store fails, the request stays pending (confirmed)
 * for a platform admin, and the person is told.
 */
export async function confirmSelfSignup(
  token: string,
  options: { password?: string | null; setPassword?: SetOwnerPassword } = {},
): Promise<ConfirmResult> {
  if (!isToken(token)) return { ok: false, problem: "unknown" };
  // A password chosen at sign-up (wave 10 unit F, D369) is checked before the link is used, so a weak one can be put right on the same page.
  const password = (options.password ?? "").trim() === "" ? null : String(options.password);
  if (password) {
    const [request] = await db().execute<Row>(sql`
      select email from commerce.access_requests
      where confirm_hash = ${hashOf(token)} and status = 'pending' and self_serve and confirm_expires_at > now()
    `);
    if (!request) return { ok: false, problem: "unknown" };
    if (passwordProblem(password, String(request.email))) return { ok: false, problem: "password" };
  }
  const [claimed] = await db().execute<Row>(sql`
    update commerce.access_requests set confirmed_at = now(), confirm_hash = null
     where confirm_hash = ${hashOf(token)} and status = 'pending' and self_serve and confirm_expires_at > now()
    returning id, store_name, locale, message, dream, wants_store
  `);
  if (!claimed) return { ok: false, problem: "unknown" };
  const requestId = String(claimed.id);
  const storeName = String(claimed.store_name);
  const workspace = claimed.wants_store === false;
  if (!(await selfServeOn())) return { ok: false, problem: "off", workspace };
  try {
    const slug = await freeSlug(storeName);
    const made = await approveAccessRequest(null, requestId, slug, storeName, siteUrl());
    if (!made.ok) {
      log("error", "self_signup.store_failed", { requestId, problems: made.problems.length });
      return { ok: false, problem: "failed", workspace };
    }
    // A store's own trial; a workspace (D748 E7) has no store to try, only the extensions' trials its approval started.
    if (!made.workspace) await writeTrial(made.storeId);
    const [owner] = await db().execute<Row>(sql`select id from commerce.accounts where lower(email) = lower(${made.email})`);
    await audit(owner ? String(owner.id) : null, made.storeId, "store.self_signup", { requestId, trialDays: TRIAL_DAYS }, { area: "settings", target: { type: "store", id: made.storeId } });
    log("info", "self_signup.store_made", { requestId, storeId: made.storeId });
    // The password is set after the store is made: a failure leaves the owner the emailed link, and never undoes the store.
    const passwordSet = password ? await (options.setPassword ?? setOwnerPasswordWithSupabase)(made.email, password) : false;
    if (password && !passwordSet) log("warn", "self_signup.password_not_set", { requestId });
    // The Dream Factory (D409): the store is built from what they said they will sell. A run that cannot start never undoes the store.
    if (claimed.dream === true && owner) await startDreamFromSignup(slug, String(owner.id), String(claimed.message ?? ""), requestId);
    // The confirmation link proved the address: linked to the Kaizen Life user with the same verified email, if there is one (3.3).
    if (owner) afterAnswer(() => offerLinkByEmail(String(owner.id), made.email));
    return { ok: true, storeName, password: passwordSet, workspace: Boolean(made.workspace) };
  } catch (error) {
    log("error", "self_signup.store_failed", { requestId }, error);
    return { ok: false, problem: "failed", workspace };
  }
}

/** Starts the store's Dream Factory run in its new owner's name; logged, never thrown. */
async function startDreamFromSignup(slug: string, ownerId: string, prompt: string, requestId: string): Promise<void> {
  try {
    const member = await passMembership(slug, ownerId);
    // Loaded here, not at the top: the Dream Factory reaches the owner assistant, orders and tax, and the sign-up's actions are in
    // every site page's chunks (D935 made the room this way).
    const { startDreamRun } = await import("./dream-factory");
    const started = member ? await startDreamRun(member, prompt) : { ok: false as const, problem: "no owner" };
    if (!started.ok) log("warn", "self_signup.dream_not_started", { requestId });
  } catch (error) {
    log("error", "self_signup.dream_failed", { requestId }, error);
  }
}

/** Self-serve requests never confirmed, deleted `days` (the retention rule's, `UNCONFIRMED_KEPT_DAYS` its seed) after their link ended. */
export async function pruneUnconfirmedSignups(days: number = UNCONFIRMED_KEPT_DAYS): Promise<number> {
  const gone = await db().execute<Row>(sql`
    delete from commerce.access_requests
     where status = 'pending' and self_serve and confirmed_at is null
       and confirm_expires_at < now() - make_interval(days => ${days})
    returning id
  `);
  return gone.length;
}

/** Self-serve requests waiting for their address to be confirmed, for the platform's requests page. */
export async function unconfirmedCount(): Promise<number> {
  const [row] = await db().execute<Row>(sql`
    select count(*)::int as n from commerce.access_requests where status = 'pending' and self_serve and confirmed_at is null
  `);
  return Number(row?.n ?? 0);
}


