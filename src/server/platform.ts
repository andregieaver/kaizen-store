import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { isExtensionId, type ExtensionId } from "@/lib/extensions";
import { limitRefusal } from "@/lib/usage-format";
import { LIMIT_REFUSALS } from "@/lib/usage-labels";
import { ACCESS_EMAIL_KINDS, accessEmail, requestLang, requestLocale, type AccessEmailKind } from "@/lib/access-emails";
import { renderEmail } from "@/lib/email-layout";
import type { PlatformLang } from "@/lib/platform-lang";
import { slugProblem } from "@/lib/slug";
import { emailSignInLink } from "@/lib/supabase/mailer";

import { starterRefusal } from "@/lib/store-starters";

import { checkOwnerStores, forgetLimits } from "./limits";
import { activeAccount, audit, type Account } from "./auth";
import { col, typedRow } from "./typed-rows";
import { sendEmail } from "./email";
import { markDemoContent } from "./demo-content";
import { applyDesignPreset, isOfferedDesign } from "./design-presets";
import { log } from "./log";
import { staleTag } from "./refresh";
import { notifyReferralOpened, usableReferralCode } from "./referrals";
import { storeIdTag, storeTag } from "./stores";
import { PROMPT_MIN } from "@/lib/dream-factory";
import { PLATFORM_LEGAL_SLUGS } from "@/lib/platform-legal-slugs";
import { cleanAdSignals, type AdSignals } from "@/lib/ad-signals";

type Row = Record<string, unknown>;

export type AccessRequestInput = {
  name: string;
  email: string;
  storeName: string;
  message: string;
  /** The referral code the sign-up came with (D131): from the link's address or form, else the cookie kept after consent. */
  referralCode?: string | null;
  /** The plan code the sign-up came with (D934, `/sign-up?code=`): kept only when it is offered (`usablePlanCode()`), else dropped without a word. */
  planCode?: string | null;
  /** The store template chosen (D175): a published starter's id, else nothing (the Standard store). */
  starterId?: string | null;
  /** The design profile chosen (D176): a published profile's id, else nothing (the template's own look). */
  designPresetId?: string | null;
  /** One of its presets (`docs/theme-showcase-phase-1.md` step 4), by key; kept only when its published version has it. */
  designVariation?: string | null;
  /** The language the form was sent in (D312 P6): its emails are written in it. English when left out. */
  lang?: PlatformLang;
  /**
   * What the sign-up ticked (D748 E7): an online store (the default) and the extensions to start a trial of. Without a store, the request
   * is approved into a workspace in `country` (a country Kaizena Flow sells in), and needs at least one extension.
   */
  wantsStore?: boolean;
  extensions?: readonly ExtensionId[];
  country?: string | null;
  /** A domain the requester holds here, to connect to the store on approval (D317 decision 3). */
  domain?: string | null;
  /** The Dream Factory (D409): build the store with AI from `message` when it is made; kept only with a description long enough to build from. */
  dream?: boolean;
  /** Sent from the sign-up form under the sentence that links the terms and the privacy notice (PSI REG-02): recorded with the terms' version. */
  termsAccepted?: boolean;
  /**
   * *Keep this store* (D457 S2): the sandbox the request is made from, already opened by its pass. Kept on a new request only while the
   * sandbox is open; a request merged into one pending for the address keeps what that one named.
   */
  sandboxId?: string | null;
  /** Where the person first came from (C2, D522): the house store's first touch, classified; kept only with consent, else nothing. */
  firstTouch?: { channel: string; source: string; campaign: string } | null;
  /**
   * Sign-ups as ad conversions (C2, D523): the ad platforms' ids the browser held, kept only when the person had allowed marketing cookies on
   * Kaizena Flow's site (`signupAdSignals()`); null without that consent, and then this sign-up never sends anything.
   */
  adSignals?: AdSignals | null;
};

/** The preset key when the design profile's published version has a preset of that key, else null (SQL, beside the profile's id). */
const publishedVariation = (presetId: unknown, key: string | null | undefined) => sql`(
  select v ->> 'key' from commerce.design_presets d, jsonb_array_elements(coalesce(d.snapshot -> 'variations', '[]'::jsonb)) v
  where d.id = ${presetId ?? null}::uuid and d.published and v ->> 'key' = ${key ?? null} limit 1
)`;

/**
 * Records a request to join the beta. A second request from an email that
 * already has one pending is quietly merged, so the form never reveals who
 * has asked before. A referral code (D131) is kept with the request when it is
 * a real one of a referrer who is not blocked; any other is dropped without a
 * word, so the form reveals nothing about codes either. Approving the request
 * makes the referral, in SQL. A store template (D175) and a design profile
 * (D176) are kept only when they are published ones; any other value is dropped
 * the same way.
 */
export async function createAccessRequest(
  input: AccessRequestInput,
  /** `quiet`: no "received" email (a self-serve sign-up, D359, sends its confirmation instead). */
  options: { quiet?: boolean } = {},
): Promise<void> {
  const referralCode = await usableReferralCode(input.referralCode);
  // What was ticked (D748 E7): known extensions only; a request for no store asks for at least one, else it is a store's.
  const extensions = [...new Set((input.extensions ?? []).filter(isExtensionId))];
  const wantsStore = input.wantsStore !== false || extensions.length === 0;
  const [made] = await db().execute<Row>(sql`
    insert into commerce.access_requests (email, name, store_name, message, referral_code, starter_id, design_preset_id, design_variation, locale, domain, dream,
      terms_accepted_at, terms_version, sandbox_id, first_channel, first_source, first_campaign, ad_consent_at, ad_signals,
      wants_store, extensions, country, plan_discount_id)
    values (${input.email}, ${input.name}, ${input.storeName}, ${input.message}, ${referralCode},
      (select st.id from commerce.store_starters st where st.id = ${input.starterId ?? null}::uuid and st.published and st.kind = 'content'),
      (select d.id from commerce.design_presets d where d.id = ${input.designPresetId ?? null}::uuid and d.published),
      ${publishedVariation(input.designPresetId, input.designVariation)}, ${requestLocale(input.lang ?? "en")},
      ${input.domain && /^[a-z0-9.-]{3,253}$/.test(input.domain) ? input.domain : null},
      ${Boolean(input.dream) && input.message.trim().length >= PROMPT_MIN},
      ${input.termsAccepted === true ? sql`now()` : sql`null`},
      ${input.termsAccepted === true
        ? sql`(select to_char(coalesce(p.published_at, p.updated_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') from commerce.pages p
                where p.store_id is null and p.type = 'page' and p.slug = ${PLATFORM_LEGAL_SLUGS.terms} and p.published is not null)`
        : sql`null`},
      (select x.id from commerce.sandboxes x where x.id = ${input.sandboxId ?? null}::uuid and x.state = 'open'),
      ${input.firstTouch?.channel ?? null}, ${input.firstTouch ? input.firstTouch.source || null : null}, ${input.firstTouch ? input.firstTouch.campaign || null : null},
      ${input.adSignals ? sql`now()` : sql`null`}, ${input.adSignals ? JSON.stringify(cleanAdSignals(input.adSignals)) : null}::jsonb,
      ${wantsStore}, ${`{${extensions.join(",")}}`}::text[], (select c.code from commerce.countries c where c.code = ${input.country ?? null}),
      ${input.planCode ? (await import("./plan-claim")).usablePlanCode(input.planCode) : sql`null::uuid`})
    on conflict ((lower(email))) where status = 'pending' do nothing
    returning id
  `);
  // A merged second request sends nothing again; the form says the same either way.
  if (made && !options.quiet) await sendAccessEmail("received", String(made.id));
}

/**
 * One of a request's emails (D312 P6), in the language it was made in, once per request and kind. Best effort: the request, the approval
 * or the refusal stands whatever the email does.
 */
export async function sendAccessEmail(kind: AccessEmailKind, requestId: string, url?: string): Promise<void> {
  try {
    const row = await typedRow(
      z.object({ email: col.text, name: col.text, store_name: col.text, locale: col.textOrNull, wants_store: col.bool }),
      sql`select email, name, store_name, locale, wants_store from commerce.access_requests where id = ${requestId}::uuid`,
    );
    if (!row) return;
    const email = renderEmail(accessEmail(kind, requestLang(row.locale), { name: row.name, storeName: row.store_name, url, workspace: !row.wants_store }));
    await sendEmail({
      storeId: null,
      kind: ACCESS_EMAIL_KINDS[kind],
      to: row.email,
      email,
      fromName: "Kaizena Flow",
      // A confirmation is sent again for each sign-up (a new link each time), so its key carries the link's own end.
      idempotencyKey: kind === "confirm" && url ? `access-confirm:${requestId}:${url.slice(-12)}` : `access-${kind}:${requestId}`,
    });
  } catch (error) {
    log("error", "platform.access_email_failed", {}, error);
  }
}

export type AccessRequest = {
  id: string;
  email: string;
  name: string;
  storeName: string;
  message: string;
  status: "pending" | "approved" | "declined";
  createdAt: string;
  decidedAt: string | null;
  storeSlug: string | null;
  /** True when this email already has an account (e.g. staff in a store). */
  hasAccount: boolean;
  /** The store template the requester chose (D175), or null for the Standard store. */
  starterId: string | null;
  starterTitle: string | null;
  /** The design profile the requester chose (D176), or null for the template's own look. */
  designPresetId: string | null;
  designTitle: string | null;
  /** The profile's preset chosen with it (`docs/theme-showcase-phase-1.md` step 4), by key; null for its own look. */
  designVariation: string | null;
  /** Made with *Keep this store* (D457 S2) from a sandbox still open: approving it takes that store over, whatever is chosen above. */
  keepsSandbox: boolean;
};

/** Pending requests first (oldest first), then the 20 latest decisions. */
export async function listAccessRequests(): Promise<AccessRequest[]> {
  const rows = await db().execute<Row>(sql`
    (select r.*, s.slug as store_slug, st.title as starter_title, dp.title as design_title, exists (
       select 1 from commerce.accounts a where lower(a.email) = lower(r.email)
     ) as has_account, exists (
       select 1 from commerce.sandboxes x where x.id = r.sandbox_id and x.state = 'open' and x.expires_at > now()
     ) as keeps_sandbox
     from commerce.access_requests r
     left join commerce.stores s on s.id = r.store_id
     left join commerce.store_starters st on st.id = r.starter_id
     left join commerce.design_presets dp on dp.id = r.design_preset_id
     where r.status = 'pending' and not (r.self_serve and r.confirmed_at is null)
     order by r.created_at)
    union all
    (select r.*, s.slug as store_slug, st.title as starter_title, dp.title as design_title, exists (
       select 1 from commerce.accounts a where lower(a.email) = lower(r.email)
     ) as has_account, exists (
       select 1 from commerce.sandboxes x where x.id = r.sandbox_id and x.state = 'open' and x.expires_at > now()
     ) as keeps_sandbox
     from commerce.access_requests r
     left join commerce.stores s on s.id = r.store_id
     left join commerce.store_starters st on st.id = r.starter_id
     left join commerce.design_presets dp on dp.id = r.design_preset_id
     where r.status <> 'pending'
     order by r.decided_at desc
     limit 20)
  `);
  return rows.map((row) => ({
    id: String(row.id),
    email: String(row.email),
    name: String(row.name),
    storeName: String(row.store_name),
    message: String(row.message ?? ""),
    status: row.status as AccessRequest["status"],
    createdAt: new Date(String(row.created_at)).toISOString(),
    decidedAt: row.decided_at ? new Date(String(row.decided_at)).toISOString() : null,
    storeSlug: row.store_slug ? String(row.store_slug) : null,
    hasAccount: Boolean(row.has_account),
    starterId: row.starter_id ? String(row.starter_id) : null,
    starterTitle: row.starter_title ? String(row.starter_title) : null,
    designPresetId: row.design_preset_id ? String(row.design_preset_id) : null,
    designTitle: row.design_title ? String(row.design_title) : null,
    designVariation: row.design_variation ? String(row.design_variation) : null,
    keepsSandbox: Boolean(row.keeps_sandbox),
  }));
}

export async function countPendingRequests(): Promise<number> {
  const [row] = await db().execute<Row>(sql`
    select count(*)::int as n from commerce.access_requests where status = 'pending' and not (self_serve and confirmed_at is null)
  `);
  return Number(row?.n ?? 0);
}

export async function isSlugTaken(slug: string): Promise<boolean> {
  const [row] = await db().execute<Row>(sql`
    select 1 as taken from commerce.stores where slug = ${slug}
  `);
  return Boolean(row);
}

export type ApproveResult =
  | {
      ok: true;
      slug: string;
      email: string;
      invited: boolean;
      /** The design profile chosen (D176): applied, or why not (the store is made all the same, with its template's look). */
      design: { title: string | null; problem: string | null } | null;
      storeId: string;
      /** The requester's domain (D317): connected to the new store, or why not (the store is made all the same). */
      domain: { name: string; connected: boolean; problem: string | null } | null;
      /**
       * What the requester chose that was no longer offered at approval (D177): the store template (the store was made from the Standard
       * store) and the design profile (the store keeps its template's own look), by title.
       */
      fellBack: { starter: string | null; design: string | null };
      /** How many trials of the extensions the sign-up ticked started (D748 E7). */
      trials?: number;
      /** The request ticked no store (D748 E7): `storeId` is its account's workspace. */
      workspace?: true;
    }
  | { ok: false; problems: string[] };

/**
 * Approves a request: account, store copied from the store template chosen
 * (D175: the requester's, or the one the admin changed it to; null is the
 * Standard store) and the decision, in one database transaction; then emails
 * a sign-in link. `commerce.starter_source()` refuses a template the admin
 * chose that is not offered, so nothing is created then; one the requester
 * chose that was unpublished or archived since gives way to the Standard
 * store (D177, `fellBack`), as an unoffered design profile gives way to the
 * template's own look.
 *
 * A store a person approved (the Requests page, or the AI manager in an admin's name) starts the same free trial as a self-serve one
 * (`grantTrial()`, once an account), so its owner is asked to choose a plan when it ends; a self-serve sign-up starts its own in
 * `confirmSelfSignup()`, and a workspace has the extensions' trials instead.
 */
export async function approveAccessRequest(
  /** The platform admin approving; null for a self-serve sign-up the person confirmed themselves (D359). */
  admin: Account | null,
  requestId: string,
  slug: string,
  storeName: string,
  origin: string,
  /** The store template to copy: an id, null for the Standard store, or left out to keep the requester's choice. */
  starterId?: string | null,
  /** The design profile to apply after (D176): an id, null for the template's own look, or left out to keep the requester's choice. */
  designPresetId?: string | null,
  /** With a design profile the admin chose: its preset's key (`docs/theme-showcase-phase-1.md` step 4), null for its own look. */
  designVariation: string | null = null,
): Promise<ApproveResult> {
  const made = await approveRequest(admin, requestId, slug, storeName, origin, starterId, designPresetId, designVariation);
  // The plan code the sign-up came with (D934), saved for the store's first plan. Best effort: the store stands without it.
  if (made.ok && !made.workspace) {
    // Loaded here (the route-load budget): the pages that reach this file never call it.
    const { keepRequestPlanCode } = await import("./plan-claim");
    await keepRequestPlanCode(requestId, made.storeId, admin?.id ?? (await requesterOf(requestId))).catch((error) =>
      log("error", "approval.plan_code_failed", { storeId: made.storeId }, error),
    );
  }
  if (made.ok && admin && !made.workspace) {
    try {
      await (await import("./store-trial")).grantTrial(made.storeId, admin.id, "approval");
    } catch (error) {
      // The store is made and approved all the same; the trial can be given from its page.
      log("error", "approval.trial_failed", { storeId: made.storeId }, error);
    }
  }
  return made;
}

async function approveRequest(
  admin: Account | null,
  requestId: string,
  slug: string,
  storeName: string,
  origin: string,
  starterId?: string | null,
  designPresetId?: string | null,
  designVariation: string | null = null,
): Promise<ApproveResult> {
  // A sign-up for extensions only (D748 E7): its workspace, not a store.
  if (await wantsNoStore(requestId)) return approveWorkspace(admin, requestId, origin);
  const problem = slugProblem(slug);
  if (problem) return { ok: false, problems: [`Store address: ${problem}`] };
  if (!storeName.trim()) return { ok: false, problems: ["Enter a store name."] };
  // *Keep this store* (D457 S2): a request made from a sandbox still open takes that store over; one whose sandbox has ended is approved
  // the usual way, from a template.
  if (await namesOpenSandbox(requestId)) {
    const kept = await adoptRequestSandbox(admin, requestId, slug, storeName.trim(), origin);
    if (kept) return kept;
  }
  // A profile the admin chose that is not offered is refused in plain words before anything is made.
  if (designPresetId && !(await isOfferedDesign(designPresetId))) {
    return { ok: false, problems: ["That theme is not offered any more. Choose another."] };
  }
  // What the requester chose (D175, D176), to say what gave way when it is no longer offered (D177).
  const [asked] = await db().execute<Row>(sql`
    select r.locale, r.starter_id, st.title as starter_title, commerce.starter_offered_source(r.starter_id) is not null as starter_offered,
           r.design_preset_id, d.title as design_title
    from commerce.access_requests r
    left join commerce.store_starters st on st.id = r.starter_id
    left join commerce.design_presets d on d.id = r.design_preset_id
    where r.id = ${requestId}::uuid
  `);

  let email: string;
  let storeId: string;
  let chosenDesign: string | null;
  let chosenVariation: string | null;
  try {
    const row = await db().transaction(async (tx) => {
      if (starterId !== undefined) {
        // An id that is not a published template is refused here in plain words (store_starters.not_offered), before anything is kept.
        if (starterId) await tx.execute(sql`select commerce.starter_source(${starterId}::uuid)`);
        await tx.execute(sql`
          update commerce.access_requests set starter_id = ${starterId}::uuid
           where id = ${requestId}::uuid and status = 'pending' and starter_id is distinct from ${starterId}::uuid
        `);
      }
      if (designPresetId !== undefined) {
        // The profile and its preset together (a preset the published version lacks is dropped, as at sign-up).
        await tx.execute(sql`
          update commerce.access_requests
             set design_preset_id = ${designPresetId}::uuid, design_variation = ${publishedVariation(designPresetId, designVariation)}
           where id = ${requestId}::uuid and status = 'pending'
        `);
      }
      const [approved] = await tx.execute<Row>(sql`
        select commerce.approve_access_request(
          ${requestId}::uuid, ${slug}, ${storeName.trim()}, ${admin?.id ?? null}::uuid
        ) as store_id,
        (select email from commerce.access_requests where id = ${requestId}::uuid) as email,
        (select design_preset_id from commerce.access_requests where id = ${requestId}::uuid) as design_preset_id,
        (select design_variation from commerce.access_requests where id = ${requestId}::uuid) as design_variation
      `);
      return approved;
    });
    email = String(row.email);
    storeId = String(row.store_id);
    chosenDesign = row.design_preset_id ? String(row.design_preset_id) : null;
    chosenVariation = row.design_variation ? String(row.design_variation) : null;
  } catch (error) {
    return { ok: false, problems: [approvalProblem(error, slug)] };
  }
  // A profile the requester chose that was unpublished or archived since gives way to the template's own look (D177), and the admin is told.
  // (Also when the admin left the choice empty on a request whose profile is gone: the request page offers none in its place.)
  const askedDesign = asked?.design_preset_id ? String(asked.design_preset_id) : null;
  const designGone = askedDesign !== null && !designPresetId && !(await isOfferedDesign(askedDesign));
  const designFellBack = designGone ? (asked?.design_title ? String(asked.design_title) : "A theme") : null;
  if (designGone && chosenDesign === askedDesign) chosenDesign = null;
  // The store template likewise: approval made the store from the Standard store (`approve_access_request()`).
  const starterFellBack =
    !starterId && asked?.starter_id && !asked.starter_offered ? (asked.starter_title ? String(asked.starter_title) : "A demo store") : null;
  // The design profile chosen (D176), applied right after the store is made; a failure leaves the store with its template's look.
  // Applied in the admin's name, or the new owner's when they confirmed a self-serve sign-up (D359).
  const actor = admin?.id ?? (await requesterOf(requestId));
  const design = chosenDesign && actor ? await applyChosenDesign(storeId, chosenDesign, actor, chosenVariation) : null;
  // What the store template brought is its demo content, removable in one press from the store's Home (`docs/theme-showcase-phase-1.md` 4b).
  await markNewStore(storeId);
  // A store that came through a referral (D131, made by the approval itself): its referrer hears it is open. Best effort.
  await notifyReferralOpened(storeId).catch(() => null);
  // The new owner's admin starts in the request's language, unless they have chosen one already (D312 P6, A0).
  await db()
    .execute(sql`
      update commerce.accounts a set admin_locale = r.locale
      from commerce.access_requests r
      where r.id = ${requestId}::uuid and r.locale is not null and lower(a.email) = lower(r.email) and a.admin_locale is null
    `)
    .catch(() => null);
  await sendAccessEmail("approved", requestId, `${origin}/admin/sign-in`);
  const domain = await connectRequestDomain(requestId, storeId);

  return {
    ok: true,
    slug,
    email,
    invited: await emailSignInLink(email, origin, asked?.locale ? String(asked.locale) : null),
    design,
    storeId,
    domain,
    fellBack: { starter: starterFellBack, design: designFellBack },
    // The trials of the extensions the sign-up ticked beside its store (D748 E7), loaded here: the catalogue is no page's that lists requests.
    trials: await (await import("./workspace-signup")).startChosenTrials(requestId),
  };
}

/** Whether a pending request ticked no store (D748 E7): it is approved into a workspace. */
async function wantsNoStore(requestId: string): Promise<boolean> {
  const row = await typedRow(
    z.object({ none: col.bool }),
    sql`select not wants_store as none from commerce.access_requests where id = ${requestId}::uuid and status = 'pending'`,
  );
  return row?.none === true;
}

/**
 * Approves a sign-up for extensions only into its account's workspace (`approveWorkspaceRequest()`, which starts the trials it ticked),
 * then as an approval: the owner's admin in the request's language, the approval and a sign-in link emailed.
 */
async function approveWorkspace(admin: Account | null, requestId: string, origin: string): Promise<ApproveResult> {
  const { approveWorkspaceRequest } = await import("./workspace-signup");
  const made = await approveWorkspaceRequest(admin, requestId);
  if (!made.ok) return made;
  const row = await typedRow(
    z.object({ slug: col.text, locale: col.textOrNull }),
    sql`select s.slug, r.locale from commerce.access_requests r join commerce.stores s on s.id = r.store_id where r.id = ${requestId}::uuid`,
  );
  await db()
    .execute(sql`
      update commerce.accounts a set admin_locale = r.locale
      from commerce.access_requests r
      where r.id = ${requestId}::uuid and r.locale is not null and lower(a.email) = lower(r.email) and a.admin_locale is null
    `)
    .catch(() => null);
  await sendAccessEmail("approved", requestId, `${origin}/admin/sign-in`);
  return {
    ok: true,
    slug: String(row?.slug ?? ""),
    email: made.email,
    invited: await emailSignInLink(made.email, origin, row?.locale ? String(row.locale) : null),
    design: null,
    storeId: made.storeId,
    domain: null,
    fellBack: { starter: null, design: null },
    workspace: true,
  };
}

/** Whether a pending request names a sandbox that is still open (D457 S2). */
async function namesOpenSandbox(requestId: string): Promise<boolean> {
  const [row] = await db().execute<Row>(sql`
    select 1 as open from commerce.access_requests r join commerce.sandboxes x on x.id = r.sandbox_id
     where r.id = ${requestId}::uuid and r.status = 'pending' and x.state = 'open' and x.expires_at > now()
  `);
  return Boolean(row);
}

/**
 * Approves a request made from a sandbox by taking that store over (D457 S2, `commerce.adopt_sandbox()`): the account made or found,
 * the store at its new address and name with the person as its owner, private until they open it, the sandbox kept. Then as an approval:
 * the store's cache under both addresses refreshed, the owner's admin in the request's language, the approval and a sign-in link
 * emailed. Null when the sandbox ended in the meantime, so the request is approved the usual way.
 */
async function adoptRequestSandbox(admin: Account | null, requestId: string, slug: string, storeName: string, origin: string): Promise<ApproveResult | null> {
  const [before] = await db().execute<Row>(sql`
    select s.slug, r.email, r.locale from commerce.access_requests r
      join commerce.sandboxes x on x.id = r.sandbox_id join commerce.stores s on s.id = x.store_id
     where r.id = ${requestId}::uuid
  `);
  let storeId: string;
  try {
    const [made] = await db().execute<Row>(sql`select commerce.adopt_sandbox(${requestId}::uuid, ${slug}, ${storeName}, ${admin?.id ?? null}::uuid) as store_id`);
    storeId = String(made.store_id);
  } catch (error) {
    if (describe(error).includes("sandboxes.not_open")) return null;
    return { ok: false, problems: [approvalProblem(error, slug)] };
  }
  const email = String(before?.email ?? "");
  // Stale, not refreshed: the confirmation's press must not draw its page again, whose link it has just used up.
  if (before?.slug) staleTag(storeTag(String(before.slug)));
  staleTag(storeTag(slug));
  // The one moment a store's address changes: what `storeSlugOf()` kept for it is the sandbox's.
  staleTag(storeIdTag(storeId));
  // The sandbox's allowances are gone with it (`adopt_sandbox()`): the store's plan's limits from now on.
  forgetLimits(storeId);
  const owner = await requesterOf(requestId);
  await audit(owner, storeId, "store.sandbox_kept", { requestId }, { area: "settings", target: { type: "store", id: storeId } });
  await db()
    .execute(sql`
      update commerce.accounts a set admin_locale = r.locale
      from commerce.access_requests r
      where r.id = ${requestId}::uuid and r.locale is not null and lower(a.email) = lower(r.email) and a.admin_locale is null
    `)
    .catch(() => null);
  await sendAccessEmail("approved", requestId, `${origin}/admin/sign-in`);
  log("info", "sandbox.kept", { storeId });
  return {
    ok: true,
    slug,
    email,
    invited: await emailSignInLink(email, origin, before?.locale ? String(before.locale) : null),
    design: null,
    storeId,
    domain: null,
    fellBack: { starter: null, design: null },
  };
}

/** The account a request's approval made or found for its address. */
async function requesterOf(requestId: string): Promise<string | null> {
  const [row] = await db().execute<Row>(sql`
    select a.id from commerce.access_requests r join commerce.accounts a on lower(a.email) = lower(r.email) where r.id = ${requestId}::uuid
  `);
  return row ? String(row.id) : null;
}

/**
 * Applies the design profile chosen for a store just made (D176), with its preset (`docs/theme-showcase-phase-1.md` step 4), never
 * throwing: the store stays whatever happens. A preset its published version no longer has gives way to the profile's own look.
 */
async function applyChosenDesign(
  storeId: string,
  presetId: string,
  accountId: string,
  variation: string | null = null,
): Promise<{ title: string | null; problem: string | null }> {
  try {
    const [preset] = await db().execute<Row>(sql`
      select title, ${publishedVariation(presetId, variation)} as variation, (
        select v ->> 'name' from jsonb_array_elements(coalesce(snapshot -> 'variations', '[]'::jsonb)) v where v ->> 'key' = ${variation} limit 1
      ) as variation_name
      from commerce.design_presets where id = ${presetId}::uuid
    `);
    const kept = preset?.variation ? String(preset.variation) : null;
    const result = await applyDesignPreset(storeId, presetId, accountId, {}, kept);
    const title = preset ? (kept && preset.variation_name ? `${String(preset.title)} · ${String(preset.variation_name)}` : String(preset.title)) : null;
    return { title, problem: result.ok ? null : result.problems.join(" ") };
  } catch (error) {
    log("error", "platform.theme_apply_failed", {}, error);
    return { title: null, problem: "The theme could not be applied." };
  }
}

/**
 * Marks a store just made's demo content, after its design is applied, so a change the design made is not taken for the owner's. Never
 * throwing: a store left unmarked only lacks *Remove demo content*.
 */
async function markNewStore(storeId: string): Promise<void> {
  await markDemoContent(storeId).catch((error) => log("error", "platform.demo_content_mark_failed", {}, error));
}

function approvalProblem(error: unknown, slug: string): string {
  const text = describe(error);
  const starter = starterRefusal(text);
  if (starter) return starter;
  if (text.includes("stores_slug_unique")) return `The address ${slug} is taken. Choose another.`;
  if (text.includes("already")) return "This request has already been decided.";
  if (text.includes("disabled")) return "That person's account is disabled.";
  if (text.includes("template")) return "There is no template store to copy.";
  return "The store could not be created. Nothing was changed; try again.";
}

function describe(error: unknown): string {
  const parts: string[] = [];
  for (let e: unknown = error; e && parts.length < 5; e = (e as { cause?: unknown }).cause) {
    const record = e as { message?: unknown; constraint_name?: unknown };
    if (typeof record.message === "string") parts.push(record.message);
    if (typeof record.constraint_name === "string") parts.push(record.constraint_name);
  }
  return parts.join(" ");
}

export async function declineAccessRequest(admin: Account, requestId: string): Promise<void> {
  const [row] = await db().execute<Row>(sql`
    update commerce.access_requests
       set status = 'declined', decided_by = ${admin.id}::uuid, decided_at = now()
     where id = ${requestId}::uuid and status = 'pending'
    returning email
  `);
  if (!row) return;
  await audit(admin.id, null, "platform.access_declined", { email: String(row.email) });
  await sendAccessEmail("declined", requestId);
}

/** How many stores one person may own; platform admins have no limit. */
export const MAX_STORES_PER_OWNER = 10;

export type CreateStoreResult =
  | { ok: true; slug: string; storeId: string; design: { title: string | null; problem: string | null } | null }
  | { ok: false; problems: string[] };

/**
 * An owner creates another store: a copy of the store template chosen (D175:
 * a published starter's id) or of the demo template (null, the Standard
 * store), with them as owner, like an approved request. The source is decided
 * by `commerce.starter_source()`, so no other store can be passed. Only people
 * who already own a store (or run the platform) can, so the beta stays
 * invite-only.
 */
export async function createStoreForOwner(
  account: Account,
  name: string,
  slug: string,
  starterId: string | null = null,
  /** The design profile to apply once the store is made (D176): a published profile's id, or null for the template's own look. */
  designPresetId: string | null = null,
  /** Its preset (`docs/theme-showcase-phase-1.md` step 4), by key; null for its own look. */
  designVariation: string | null = null,
): Promise<CreateStoreResult> {
  const problems: string[] = [];
  if (!name.trim()) problems.push("Enter a store name.");
  const problem = slugProblem(slug);
  if (problem) problems.push(`Store address: ${problem}`);
  if (designPresetId && !(await isOfferedDesign(designPresetId))) problems.push("That theme is not offered any more. Choose another.");
  if (problems.length > 0) return { ok: false, problems };

  const owned = await typedRow(
    z.object({ n: col.int, workspace: col.bool }),
    sql`
      select count(*) filter (where not s.workspace)::int as n, coalesce(bool_or(s.workspace), false) as workspace
        from commerce.store_members m
        join commerce.stores s on s.id = m.store_id
       where m.account_id = ${account.id}::uuid and m.role = 'owner' and m.disabled_at is null
         -- A workspace (D748 E7) is no store: never counted against the stores an owner may have.
         and s.status <> 'closed' and not (s.is_template or s.starter or s.sandbox or s.house)
    `,
  );
  const count = owned?.n ?? 0;
  // A workspace's owner (D748 E7) opens their account's first store from Add to your account, with the plan's free trial.
  const firstFromWorkspace = count === 0 && owned?.workspace === true;
  if (!account.platformAdmin && count === 0 && !firstFromWorkspace) {
    return { ok: false, problems: ["Only store owners can create more stores. Ask for a store at /sign-up."] };
  }
  if (!account.platformAdmin && count >= MAX_STORES_PER_OWNER) {
    return { ok: false, problems: [`You can own up to ${MAX_STORES_PER_OWNER} stores. Contact Kaizena Flow for more.`] };
  }
  // The plan's stores per owner (D314), under the ceiling above; a platform admin is never limited.
  if (!account.platformAdmin) {
    const room = await checkOwnerStores(account.id);
    if (!room.ok) return { ok: false, problems: [limitRefusal("stores_owned", room.limit, LIMIT_REFUSALS)] };
  }
  if (await isSlugTaken(slug)) return { ok: false, problems: [`The address ${slug} is taken. Choose another.`] };

  try {
    await db().execute(sql`
      select commerce.clone_store(
        commerce.starter_source(${starterId}::uuid), ${slug}, ${name.trim()}, ${account.id}::uuid
      )
    `);
  } catch (error) {
    return { ok: false, problems: [approvalProblem(error, slug)] };
  }
  const [store] = await db().execute<Row>(sql`select id from commerce.stores where slug = ${slug}`);
  const storeId = String(store.id);
  await audit(account.id, storeId, "store.created_by_owner", { slug, name: name.trim(), starter: starterId, design: designPresetId, preset: designVariation });
  // The design profile chosen (D176), applied right after; a failure leaves the store with its template's look.
  const design = designPresetId ? await applyChosenDesign(storeId, designPresetId, account.id, designVariation) : null;
  await markNewStore(storeId);
  if (firstFromWorkspace) await (await import("./store-trial")).grantTrial(storeId, account.id, "workspace");
  return { ok: true, slug, storeId, design };
}

/**
 * The domain a request was made for (D317 decision 3, *Start a store on {domain}*): once the store is made, the requester's domain is linked
 * to it and connected, as *Your domains* does (`linkDomain()`: only a domain the requester's account holds, within the plan's room). Never
 * throws: the store stands whatever happens, and the admin is told.
 */
async function connectRequestDomain(requestId: string, storeId: string): Promise<{ name: string; connected: boolean; problem: string | null } | null> {
  try {
    const [row] = await db().execute<Row>(sql`
      select r.domain, a.id as account_id from commerce.access_requests r join commerce.accounts a on lower(a.email) = lower(r.email)
       where r.id = ${requestId}::uuid and r.domain is not null
    `);
    if (!row) return null;
    const account = await activeAccount(String(row.account_id));
    if (!account) return { name: String(row.domain), connected: false, problem: "The requester's account is not active." };
    const { linkDomain } = await import("./domain-account");
    const linked = await linkDomain(account, String(row.domain), storeId);
    return linked.ok ? { name: String(row.domain), connected: linked.connected, problem: null } : { name: String(row.domain), connected: false, problem: linked.problems.join(" ") };
  } catch (error) {
    log("error", "platform.domain_connect_failed", {}, error);
    return null;
  }
}
