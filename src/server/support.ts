import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { sql, type SQL } from "drizzle-orm";

import { db } from "@/db/client";
import { PLATFORM_TIME_ZONE } from "@/lib/admin-date";
import type { OpeningHours } from "@/lib/opening-hours";
import { parseOpeningHours } from "@/lib/opening-hours-schema";
import { deskAvailability, type AgentPresence, type Availability } from "@/lib/support-hours";
import {
  AI_REASON_MAX,
  CONTACT_CHANGES_MAX,
  EMAILS_MAX,
  END_AFTER_MINUTES,
  FORM_MESSAGES,
  HUMAN_IDLE_END_HOURS,
  MESSAGE_MAX,
  NOTIFY_AFTER_MINUTES,
  ONLINE_SECONDS,
  QUEUE_GIVE_UP_DAYS,
  RATING_COMMENT_MAX,
  TRANSCRIPT_DAYS_DEFAULT,
  TRANSCRIPT_DAYS_OFF,
  TRANSCRIPT_DAYS_SENSITIVE,
  type ConversationStatus,
  type FormMessages,
  type Handler,
  type MessageAuthor,
  type SupportMode,
  type EscalationCategory,
} from "@/lib/support-rules";
import { REFUSALS, type Refusal, type SupportEvent } from "@/lib/support-state";
import type { ToneBand } from "@/lib/support-tone";
import { isCustomerAction, type CustomerActionKind } from "@/lib/support-actions";
import type { ConversationRef, VisitorAction, VisitorMessage, VisitorMessageData, VisitorState } from "@/lib/support-visitor";

import { avatarPictureUrl } from "@/lib/avatar";

import { aiRoomFor } from "./extras";
import type { Desk } from "./support-desk";
import { owned } from "./owned";
import { publicVar } from "@/lib/public-env";

/** Kaizen's own desk keeps Norway's time (its company's). */
export const KAIZEN_TIME_ZONE = PLATFORM_TIME_ZONE;

type Row = Record<string, unknown>;
type Tx = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];
type Executor = Pick<Tx, "execute">;

/**
 * Support conversations (D216, `docs/support.md` 5.2): a desk's settings, its conversations and their messages. Every function takes
 * a `Desk` (`support-desk.ts`), so the caller's check was made, and every query names the desk's store. Messages are written only
 * through `commerce.support_add_message()` and a conversation's state only through `commerce.support_transition()`; their refusals
 * come back as `SupportError` with the code of 4.2.
 */

export class SupportError extends Error {
  constructor(readonly code: Refusal) {
    super(code);
    this.name = "SupportError";
  }
}

/** The database's refusal code in an error (Drizzle wraps the driver's error, so the chain of causes is walked), or null. */
export function supportCode(error: unknown): Refusal | null {
  for (let e: unknown = error, depth = 0; e && depth < 5; e = (e as { cause?: unknown }).cause, depth++) {
    const message = (e as { message?: unknown }).message;
    if (typeof message === "string") {
      const code = REFUSALS.find((r) => message === r || message.startsWith(`${r}\n`) || message.endsWith(`: ${r}`));
      if (code) return code;
    }
  }
  return null;
}

async function guarded<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    const code = supportCode(error);
    if (code) throw new SupportError(code);
    throw error;
  }
}

const deskIs = (desk: Desk, column: SQL) => (desk.storeId ? sql`${column} = ${desk.storeId}::uuid` : sql`${column} is null`);
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const iso = (value: unknown) => (value instanceof Date ? value.toISOString() : new Date(String(value)).toISOString());

// The desk -----------------------------------------------------------------------------------------------------------------------

export type DeskSettings = {
  mode: SupportMode;
  transcriptDays: number;
  endAfterMinutes: number;
  emailFollowup: boolean;
  channelKey: string;
  /** How a person is named to customers: their first name, or the desk's name (D216, 2.10). */
  agentNaming: "first_name" | "desk";
  /** When people answer, in the desk's time zone; null: whenever someone is online (2.3). */
  hours: OpeningHours | null;
  /** Email the desk's people after a conversation has waited this long (2.9). */
  notifyAfterMinutes: number;
  /** Customers' messages are scored for tone (2.6), and the lines of the alert and of the hand-over to a person (the AI first), or null for off. */
  toneOn: boolean;
  toneAlert: number | null;
  toneHandoff: number | null;
  /** Ended conversations are summarised by the AI (2.7, step 7). */
  summariesOn: boolean;
  /**
   * The store handles health or other sensitive information (PSI REG-11, AST-08): no AI reads its customers' conversations. Tone, summaries and
   * the silent partner stay off, people answer emails and the site chat (`chatContext()`), and the AI manager reads no conversation's words.
   */
  sensitive: boolean;
  /** The silent partner may help this desk's people (2.5, step 8). */
  partner: boolean;
  /** The customer actions the AI may propose (4.4, step 10); null: all of them. The owner's alone to change. */
  aiActions: CustomerActionKind[] | null;
  /** Where a store's email form sends its messages while the desk is on (D382). */
  formMessages: FormMessages;
  /** The AI answers an email about the sender's own orders (`docs/100-day-challenge.md` B1); never for a sensitive store. */
  emailOrders: boolean;
  /** The AI answers a store's form messages while the desk works AI first (`docs/100-day-challenge.md` B2, D797); never for a sensitive store. */
  formAi: boolean;
};

/** The desk's settings, made on its first conversation with support off (S5): the chat agent alone, as before. */
export async function ensureDesk(desk: Desk): Promise<DeskSettings> {
  await db().execute(sql`
    insert into commerce.support_settings (store_id) values (${desk.storeId}::uuid)
    on conflict on constraint support_settings_store_key do nothing
  `);
  return (await deskSettings(desk))!;
}

/** A settings row as the code reads it (also from the cached read in `chat-agent.ts`). */
export function settingsOf(row: Row): DeskSettings {
  return {
    // A store whose account does not have the AI support desk (D748) is a desk switched off: the shop's chat assistant answers alone.
    mode: row.desk_on === false ? "off" : (String(row.mode) as SupportMode),
    transcriptDays: Number(row.transcript_days),
    endAfterMinutes: Number(row.end_after_minutes),
    emailFollowup: Boolean(row.email_followup),
    channelKey: String(row.channel_key),
    agentNaming: row.agent_naming === "desk" ? "desk" : "first_name",
    hours: row.hours ? parseOpeningHours(row.hours) : null,
    notifyAfterMinutes: Number(row.notify_after_minutes ?? NOTIFY_AFTER_MINUTES.default),
    toneOn: row.sensitive !== true && (row.tone_on === undefined ? true : Boolean(row.tone_on)),
    toneAlert: row.tone_alert === null || row.tone_alert === undefined ? null : Number(row.tone_alert),
    toneHandoff: row.tone_handoff === null || row.tone_handoff === undefined ? null : Number(row.tone_handoff),
    summariesOn: row.sensitive !== true && (row.summaries_on === undefined ? true : Boolean(row.summaries_on)),
    sensitive: row.sensitive === true,
    // A store that handles sensitive information (PSI AST-08): no AI reads its conversations, the silent partner included.
    partner: row.sensitive !== true && (row.partner === undefined ? true : Boolean(row.partner)),
    aiActions: Array.isArray(row.ai_actions) ? (row.ai_actions as string[]).filter(isCustomerAction) : null,
    formMessages: (FORM_MESSAGES as readonly string[]).includes(String(row.form_messages)) ? (String(row.form_messages) as FormMessages) : "inbox_and_email",
    emailOrders: row.sensitive !== true && row.email_orders === true,
    formAi: row.sensitive !== true && row.form_ai === true,
  };
}

/** The desk's settings, or null before its first conversation. */
export async function deskSettings(desk: Desk): Promise<DeskSettings | null> {
  const [row] = await db().execute<Row>(
    sql`select *, (store_id is null or commerce.extension_on(store_id, 'support_desk')) as desk_on from commerce.support_settings where ${deskIs(desk, sql`store_id`)}`,
  );
  return row ? settingsOf(row) : null;
}

// Conversations ------------------------------------------------------------------------------------------------------------------

export type Conversation = {
  id: string;
  storeId: string | null;
  status: ConversationStatus;
  handler: Handler;
  customerId: string | null;
  messageSeq: number;
  endedAt: string | null;
  channelKey: string;
  locale: string;
  assigneeId: string | null;
  /** In the queue since (for the place in line). */
  queuedAt: string | null;
  /** The email the visitor left for answers (typed, never proof), and how often they changed it. */
  contactEmail: string | null;
  contactChanges: number;
  emailCount: number;
  /** The customer's answer to "Did we help?" after the end (2.1, step 7). */
  rating: "good" | "bad" | null;
};

function toConversation(row: Row): Conversation {
  return {
    id: String(row.id),
    storeId: row.store_id ? String(row.store_id) : null,
    status: String(row.status) as ConversationStatus,
    handler: String(row.handler) as Handler,
    customerId: row.customer_id ? String(row.customer_id) : null,
    messageSeq: Number(row.message_seq),
    endedAt: row.ended_at ? iso(row.ended_at) : null,
    channelKey: String(row.channel_key),
    locale: String(row.locale),
    assigneeId: row.assignee_id ? String(row.assignee_id) : null,
    queuedAt: row.queued_at ? iso(row.queued_at) : null,
    contactEmail: row.contact_email ? String(row.contact_email) : null,
    contactChanges: Number(row.contact_changes ?? 0),
    emailCount: Number(row.email_count ?? 0),
    rating: row.rating === "good" || row.rating === "bad" ? row.rating : null,
  };
}

const CONVERSATION_COLUMNS = sql`id, store_id, status, handler, customer_id, message_seq, ended_at, channel_key, locale, assignee_id, queued_at, contact_email, contact_changes, email_count, rating`;

/** A new conversation on the visitor's site, started as the desk's mode says; its token is given once and kept only as a hash. */
export async function openConversation(
  desk: Desk,
  input: { mode: SupportMode; locale: string; market: string | null; pagePath: string | null; customerId: string | null },
): Promise<{ conversation: Conversation; token: string }> {
  const token = randomBytes(24).toString("base64url");
  // An account at its cap for use beyond its allowances (D880): its AI takes no new conversation, a person does.
  const people = input.mode === "people" || (desk.storeId !== null && !(await aiRoomFor(desk.storeId)));
  const [row] = await guarded(() =>
    db().execute<Row>(sql`
      insert into commerce.support_conversations (store_id, source, handler, token_hash, customer_id, market, locale, page_path)
      values (${desk.storeId}::uuid, 'site', ${people ? "queue" : "ai"}, ${sha256(token)}, ${desk.storeId ? input.customerId : null}::uuid,
        ${input.market}, ${input.locale.slice(0, 16)}, ${input.pagePath?.slice(0, 300) ?? null})
      returning ${CONVERSATION_COLUMNS}
    `),
  );
  return { conversation: toConversation(row), token };
}

/**
 * The visitor's conversation on this desk when the token is its own (the tab's, or the newest answer email's link), else null
 * (another site's, a wrong or replaced token, or one that is gone).
 */
export async function visitorConversation(desk: Desk, ref: ConversationRef): Promise<Conversation | null> {
  const hash = sha256(ref.token);
  const [row] = await db().execute<Row>(sql`
    select ${CONVERSATION_COLUMNS} from commerce.support_conversations
    where id = ${ref.id}::uuid and ${deskIs(desk, sql`store_id`)} and (token_hash = ${hash} or email_token_hash = ${hash}) and anonymised_at is null
  `);
  return row ? toConversation(row) : null;
}

/** The conversation an answer email's link opens (its token alone; the newest email's only), on this desk, or null. */
export async function conversationByEmailToken(desk: Desk, token: string): Promise<Conversation | null> {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  const [row] = await db().execute<Row>(sql`
    select ${CONVERSATION_COLUMNS} from commerce.support_conversations
    where email_token_hash = ${sha256(token)} and ${deskIs(desk, sql`store_id`)} and anonymised_at is null
  `);
  return row ? toConversation(row) : null;
}

/**
 * A new link for the conversation's answer emails: a fresh token whose hash replaces the last one, so only the newest email's link
 * opens it (the token itself is never kept, 2.3).
 */
export async function newEmailToken(desk: Desk, conversationId: string): Promise<string> {
  const token = randomBytes(24).toString("base64url");
  await db().execute(sql`
    update commerce.support_conversations set email_token_hash = ${sha256(token)}
    where id = ${conversationId}::uuid and ${deskIs(desk, sql`store_id`)}
  `);
  return token;
}

/** The AI's words when it handed the conversation to a person (2.3), shown to staff as text. */
export async function setAiReason(desk: Desk, conversationId: string, reason: string, escalation: EscalationCategory | null = null): Promise<void> {
  await db().execute(sql`
    update commerce.support_conversations set ai_reason = ${reason.slice(0, AI_REASON_MAX)}, escalation = ${escalation}
    where id = ${conversationId}::uuid and ${deskIs(desk, sql`store_id`)}
  `);
}

/**
 * The customer's rating of an ended conversation (2.1, step 7): good or bad, with an optional comment of at most
 * `RATING_COMMENT_MAX` characters; they may change it while the transcript is kept. False when the conversation is not ended.
 */
export async function setRating(desk: Desk, conversationId: string, rating: "good" | "bad", comment: string | null): Promise<boolean> {
  const rows = await db().execute<Row>(sql`
    update commerce.support_conversations set rating = ${rating}, rating_comment = ${comment ? comment.slice(0, RATING_COMMENT_MAX) : null}
    where id = ${conversationId}::uuid and ${deskIs(desk, sql`store_id`)} and status = 'ended' and anonymised_at is null
    returning id
  `);
  return rows.length > 0;
}

export type ContactResult = { ok: true } | { ok: false; reason: "off" | "changes" };

/**
 * The email (and name) the visitor left for answers (2.3): typed, never proof, used only to send the answers. At most
 * `CONTACT_CHANGES_MAX` changes a conversation; a desk without email follow-up takes none.
 */
export async function setContact(desk: Desk, conversationId: string, settings: Pick<DeskSettings, "mode" | "emailFollowup">, contact: { name: string | null; email: string }): Promise<ContactResult> {
  if (settings.mode === "off" || !settings.emailFollowup) return { ok: false, reason: "off" };
  const rows = await db().execute<Row>(sql`
    update commerce.support_conversations set contact_email = ${contact.email}, contact_name = ${contact.name}, contact_changes = contact_changes + 1
    where id = ${conversationId}::uuid and ${deskIs(desk, sql`store_id`)} and anonymised_at is null and contact_changes < ${CONTACT_CHANGES_MAX}
    returning id
  `);
  return rows.length > 0 ? { ok: true } : { ok: false, reason: "changes" };
}

/** Ties a conversation to the customer who signed in since it started (a store's desk only; never moves it to another customer). */
export async function claimForCustomer(desk: Desk, conversationId: string, customerId: string): Promise<void> {
  if (!desk.storeId) return;
  await db().execute(sql`
    update commerce.support_conversations set customer_id = ${customerId}::uuid
    where id = ${conversationId}::uuid and store_id = ${desk.storeId}::uuid and customer_id is null and anonymised_at is null
  `);
}

/** Writes a message (`support_add_message()`); null when the database dropped it (an answer from the AI after a person took over). */
export async function addMessage(
  desk: Desk,
  conversationId: string,
  author: MessageAuthor,
  accountId: string | null,
  body: string,
  extra: { kind?: string; data?: unknown; action?: string; tools?: string[] } = {},
): Promise<{ id: string; seq: number } | null> {
  await assertOnDesk(desk, conversationId);
  const words = author === "system" ? "" : body.slice(0, MESSAGE_MAX[author]);
  const [row] = await guarded(() =>
    db().execute<Row>(sql`
      select * from commerce.support_add_message(${conversationId}::uuid, ${author}, ${accountId}::uuid, ${words}, ${extra.kind ?? null},
        ${extra.data === undefined ? null : JSON.stringify(extra.data)}::jsonb, ${extra.action ?? null}::uuid,
        ${extra.tools ? JSON.stringify(extra.tools) : null}::jsonb)
    `),
  );
  return row?.id ? { id: String(row.id), seq: Number(row.seq) } : null;
}

export type TransitionActor = { kind: "customer" | "ai" | "system" } | { kind: "agent"; id: string; name: string };

/** A change of who answers (`support_transition()`), returning the new handler. */
export async function transition(desk: Desk, conversationId: string, event: SupportEvent, actor: TransitionActor, extra: { target?: string | null; reason?: string | null } = {}): Promise<Handler> {
  await assertOnDesk(desk, conversationId);
  const [row] = await guarded(() =>
    db().execute<Row>(sql`
      select commerce.support_transition(${conversationId}::uuid, ${event}, ${actor.kind}, ${actor.kind === "agent" ? actor.id : null}::uuid,
        ${extra.target ?? null}::uuid, ${extra.reason ?? null}, ${actor.kind === "agent" ? actor.name : null}) as handler
    `),
  );
  return String(row.handler) as Handler;
}

async function assertOnDesk(desk: Desk, conversationId: string): Promise<void> {
  const [row] = await db().execute<Row>(sql`select 1 from commerce.support_conversations where id = ${conversationId}::uuid and ${deskIs(desk, sql`store_id`)}`);
  if (!row) throw new SupportError("support_gone");
}

// What the visitor sees -----------------------------------------------------------------------------------------------------------

/** A message's data as the visitor gets it: the prompt version an AI answer was written under (D391) stays with the desk. */
function visitorData(data: unknown): { data?: VisitorMessageData } {
  if (!data || typeof data !== "object") return {};
  const { prompt: _version, ...rest } = data as VisitorMessageData & { prompt?: string };
  void _version;
  return Object.keys(rest).length > 0 ? { data: rest } : {};
}

/** The messages after `after` that the visitor may see: never a note or the partner's help (a scan test holds the condition). */
export async function visitorFeed(desk: Desk, conversationId: string, after: number, limit = 100): Promise<VisitorMessage[]> {
  const rows = await db().execute<Row>(sql`
    select m.seq, m.author, m.body, m.kind, m.data, m.created_at, a.id as action_id, a.summary as action_summary, a.confirmer as action_confirmer,
      case when a.status = 'proposed' and a.expires_at < now() then 'expired' else a.status end as action_status
    from commerce.support_messages m
    left join commerce.support_actions a on a.id = m.action_id and m.author = 'ai'
    where m.conversation_id = ${conversationId}::uuid and ${deskIs(desk, sql`m.store_id`)} and m.seq > ${after}
      and m.author in ('customer', 'ai', 'agent', 'system')
    order by m.seq limit ${limit}
  `);
  return rows.map((r) => ({
    seq: Number(r.seq),
    author: String(r.author) as VisitorMessage["author"],
    body: String(r.body),
    ...(r.kind ? { kind: String(r.kind) } : {}),
    ...visitorData(r.data),
    ...(r.action_id
      ? { action: { id: String(r.action_id), summary: String(r.action_summary), status: String(r.action_status) as VisitorAction["status"], confirmer: String(r.action_confirmer) as VisitorAction["confirmer"] } }
      : {}),
    at: iso(r.created_at),
  }));
}

/** The visitor has looked at the conversation now (shown to staff later, and for the email follow-up). */
export async function markSeen(desk: Desk, conversationId: string): Promise<void> {
  await db().execute(sql`update commerce.support_conversations set visitor_seen_at = now() where id = ${conversationId}::uuid and ${deskIs(desk, sql`store_id`)}`);
}

/** What the visitor's state needs beyond the conversation: where it stands in line, whether anyone can answer, and the follow-up email. */
export type VisitorExtras = {
  agent?: AgentIdentity | null;
  queuePosition?: number | null;
  available?: boolean;
  /** Where answers will be emailed: the email the visitor left, or a signed-in customer's own. */
  followupEmail?: string | null;
};

/** The conversation's state as the visitor's widget draws it; `agent` is the person who has it, as customers see them. */
export function visitorState(
  conversation: Pick<Conversation, "status" | "handler" | "emailCount"> & Partial<Pick<Conversation, "rating" | "channelKey">>,
  settings: DeskSettings,
  signedIn: boolean,
  extras: VisitorExtras = {},
): VisitorState {
  const open = conversation.status === "open";
  const followup = settings.mode !== "off" && settings.emailFollowup;
  return {
    status: conversation.status,
    handler: conversation.handler,
    mode: settings.mode,
    agent: open && conversation.handler === "human" ? (extras.agent ?? null) : null,
    queue: open && conversation.handler === "queue" && extras.queuePosition ? { position: extras.queuePosition } : null,
    available: open && conversation.handler === "queue" ? (extras.available ?? true) : true,
    emailLeft: followup ? Math.max(0, EMAILS_MAX - conversation.emailCount) : 0,
    signedIn,
    emailFollowup: followup,
    followupEmail: followup ? (extras.followupEmail ?? null) : null,
    rating: conversation.rating ?? null,
    // The conversation's realtime topic while it waits for or is with a person (4.6, step 12): the token was just checked.
    channel: open && conversation.handler !== "ai" && conversation.channelKey ? `sc:${conversation.channelKey}` : null,
  };
}

/** The conversation's place in the desk's queue (1 is next), or null when it is not waiting. */
export async function queuePosition(desk: Desk, conversation: Pick<Conversation, "id" | "status" | "handler" | "queuedAt">): Promise<number | null> {
  if (conversation.status !== "open" || conversation.handler !== "queue" || !conversation.queuedAt) return null;
  // Compared in the database: a time read into JavaScript loses its microseconds.
  const [row] = await db().execute<Row>(sql`
    select count(*)::int as n from commerce.support_conversations c,
      (select queued_at, id from commerce.support_conversations where id = ${conversation.id}::uuid) me
    where ${deskIs(desk, sql`c.store_id`)} and c.status = 'open' and c.handler = 'queue' and c.anonymised_at is null
      and (c.queued_at < me.queued_at or (c.queued_at = me.queued_at and c.id <= me.id))
  `);
  return Math.max(1, Number(row?.n ?? 1));
}

/** The desk's people as presence knows them (online or away, and when last seen). */
export async function deskPresence(desk: Desk): Promise<AgentPresence[]> {
  const rows = await db().execute<Row>(sql`select status, last_seen_at from commerce.support_agents where ${deskIs(desk, sql`store_id`)}`);
  return rows.map((r) => ({ status: r.status === "online" ? "online" : "away", lastSeenAt: r.last_seen_at ? new Date(iso(r.last_seen_at)) : null }));
}

/** The desk's time zone: its store's, or Kaizen's. */
export async function deskTimeZone(desk: Desk): Promise<string> {
  if (!desk.storeId) return KAIZEN_TIME_ZONE;
  const [row] = await db().execute<Row>(sql`select time_zone from commerce.stores where id = ${desk.storeId}::uuid`);
  return row?.time_zone ? String(row.time_zone) : KAIZEN_TIME_ZONE;
}

/** Whether the desk can answer now (2.3): someone online, inside its hours. */
export async function availabilityOf(desk: Desk, settings: Pick<DeskSettings, "hours">, now: Date = new Date()): Promise<Availability> {
  const [agents, timeZone] = await Promise.all([deskPresence(desk), deskTimeZone(desk)]);
  return deskAvailability({ agents, now, hours: settings.hours, timeZone });
}

export const channelOf = (conversation: Pick<Conversation, "channelKey">) => `sc:${conversation.channelKey}`;

/** A conversation's realtime topic (4.6, step 12), for staff who were let read it. */
export async function conversationChannel(desk: Desk, id: string): Promise<string> {
  const [row] = await db().execute<Row>(sql`select channel_key from commerce.support_conversations where id = ${id}::uuid and ${deskIs(desk, sql`store_id`)}`);
  return row ? `sc:${String(row.channel_key)}` : "";
}

/** The desks' realtime topics (`sd:{key}`, step 12), for staff who were let read them. */
export async function deskChannels(desks: Desk[]): Promise<string[]> {
  const rows = await db().execute<Row>(sql`select channel_key from commerce.support_settings c where ${onDesks(desks)}`);
  return rows.map((row) => `sd:${String(row.channel_key)}`);
}

/** What the AI is given of the conversation: the last messages of the customer, the AI and people, oldest first (never notes or system lines). */
export async function historyForAi(desk: Desk, conversationId: string, limit: number): Promise<{ author: "customer" | "ai" | "agent"; body: string }[]> {
  const rows = await db().execute<Row>(sql`
    select author, body from commerce.support_messages
    where conversation_id = ${conversationId}::uuid and ${deskIs(desk, sql`store_id`)} and author in ('customer', 'ai', 'agent')
    order by seq desc limit ${limit}
  `);
  return rows.reverse().map((r) => ({ author: String(r.author) as "customer" | "ai" | "agent", body: String(r.body) }));
}

// Ending, anonymising and deleting -------------------------------------------------------------------------------------------------

/**
 * Ends the conversations whose time is up (the five-minute dispatcher): with the AI, nobody has written for the desk's
 * `end_after_minutes` (30 by default); with a person, nobody has written for `HUMAN_IDLE_END_HOURS`; in the queue, nobody took it
 * for `QUEUE_GIVE_UP_DAYS` (2.3). Ended by the system with reason `timeout`.
 */
export async function endIdleConversations(now: Date = new Date(), limit = 500): Promise<number> {
  const at = sql`${now.toISOString()}::timestamptz`;
  const rows = await db().execute<Row>(sql`
    select c.id from commerce.support_conversations c
    -- Column to column: both sides may be null (the platform's rows); no parameter to branch on.
    left join commerce.support_settings s on s.store_id is not distinct from c.store_id
    where c.status = 'open' and c.anonymised_at is null and (
      (c.handler = 'ai' and c.last_message_at < ${at} - make_interval(mins => coalesce(s.end_after_minutes, ${END_AFTER_MINUTES.default})))
      or (c.handler = 'human' and c.last_message_at < ${at} - make_interval(hours => ${HUMAN_IDLE_END_HOURS}))
      or (c.handler = 'queue' and coalesce(c.queued_at, c.created_at) < ${at} - make_interval(days => ${QUEUE_GIVE_UP_DAYS})))
    order by c.last_message_at limit ${limit}
  `);
  let ended = 0;
  for (const row of rows) {
    try {
      await db().execute(sql`select commerce.support_transition(${String(row.id)}::uuid, 'end', 'system', null, null, 'timeout', null)`);
      ended++;
    } catch (error) {
      // Someone else ended or took it in the meantime: nothing to do.
      if (!supportCode(error)) throw error;
    }
  }
  return ended;
}

/**
 * Anonymises conversations (3.5): an open one is ended first; its messages and actions are deleted (application code, the D162 rule);
 * the personal fields are cleared and `anonymised_at` set. Kept: the dates, the source, the handler, the tone number, the outcome,
 * the topics, the rating and the counts. The retention step and the erasure share it.
 */
export async function anonymiseConversations(executor: Executor, ids: string[]): Promise<number> {
  if (ids.length === 0) return 0;
  const list = sql`array[${sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `)}]`;
  const open = await executor.execute<Row>(sql`select id from commerce.support_conversations where id = any(${list}) and status = 'open' and anonymised_at is null`);
  for (const row of open) {
    await executor.execute(sql`select commerce.support_transition(${String(row.id)}::uuid, 'end', 'system', null, null, 'system', null)`);
  }
  await executor.execute(sql`delete from commerce.support_messages where conversation_id = any(${list})`);
  await executor.execute(sql`delete from commerce.support_actions where conversation_id = any(${list})`);
  const done = await executor.execute<Row>(sql`
    update commerce.support_conversations set
      contact_name = null, contact_email = null, page_path = null, ai_reason = null, rating_comment = null, brief = null,
      summary = case when summary is null then null else summary - 'text' - 'followUp' end,
      customer_id = null, requester_id = null, about_store_id = null, token_hash = null, email_token_hash = null,
      reply_key = null, email_subject = null, email_message_id = null, anonymised_at = now()
    where id = any(${list}) and anonymised_at is null
    returning id
  `);
  return done.length;
}

/**
 * Conversations whose transcript has passed its period, oldest first: the desk's own (support off: one day; else its 30, 60 or 90
 * days, at most 30 while the store handles sensitive information) or the retention rule's (`support_transcripts`), whichever ends first.
 */
export async function transcriptsDue(now: Date, ruleCutoff: Date, limit: number): Promise<string[]> {
  const rows = await db().execute<Row>(sql`
    select c.id from commerce.support_conversations c
    -- Column to column: both sides may be null (the platform's rows); no parameter to branch on.
    left join commerce.support_settings s on s.store_id is not distinct from c.store_id
    where c.status = 'ended' and c.anonymised_at is null
      and (c.ended_at < ${ruleCutoff.toISOString()}::timestamptz
        or c.ended_at < ${now.toISOString()}::timestamptz - make_interval(days =>
          case when coalesce(s.mode, 'off') = 'off' then ${TRANSCRIPT_DAYS_OFF}::int
               when s.sensitive then least(s.transcript_days, ${TRANSCRIPT_DAYS_SENSITIVE}::int)
               else coalesce(s.transcript_days, ${TRANSCRIPT_DAYS_DEFAULT}::int) end))
    order by c.ended_at limit ${limit}
  `);
  return rows.map((r) => String(r.id));
}

/** Deletes anonymised conversations that ended before the records' cutoff (`support_records`, 24 months by default). */
export async function deleteOldRecords(cutoff: Date, limit = 5000): Promise<number> {
  const rows = await db().execute<Row>(sql`
    delete from commerce.support_conversations where id in (
      select id from commerce.support_conversations
      where anonymised_at is not null and coalesce(ended_at, anonymised_at) < ${cutoff.toISOString()}::timestamptz
      limit ${limit})
    returning id
  `);
  return rows.length;
}

// Staff: the inbox (D216, step 3) ---------------------------------------------------------------------------------------------------

/** The inbox's tabs (2.4): waiting for a person, the agent's own, with the AI, every open one, and ended ones. */
export const INBOX_TABS = ["waiting", "mine", "ai", "open", "ended"] as const;
export type InboxTab = (typeof INBOX_TABS)[number];

export type InboxFilters = { tab: InboxTab; q?: string; storeId?: string | null; tone?: ToneBand; topic?: string };

/** A tone band as a condition on a conversation alias `c` (2.6's edges). */
function toneBandCondition(band: ToneBand): SQL {
  switch (band) {
    case "very_bad":
      return sql`c.tone <= -60`;
    case "bad":
      return sql`c.tone between -59 and -20`;
    case "neutral":
      return sql`c.tone between -19 and 19`;
    case "good":
      return sql`c.tone between 20 and 59`;
    case "very_good":
      return sql`c.tone >= 60`;
  }
}

export type InboxRow = {
  id: string;
  /** The store's slug and name at the owner's level; null on a single desk. */
  store: { slug: string; name: string } | null;
  status: ConversationStatus;
  handler: Handler;
  source: "site" | "admin" | "email" | "form";
  /** Who wrote: the customer's or the account's name, else their email, else "Visitor" and four letters of the id. */
  who: string;
  email: string | null;
  signedIn: boolean;
  /** The last message's first line (a customer's, the AI's or a person's). */
  preview: string;
  lastMessageAt: string;
  /** In the queue since, for "Waiting 3 min". */
  queuedAt: string | null;
  assignee: { id: string; name: string } | null;
  tone: number | null;
  unread: boolean;
  summaryTitle: string | null;
  endedAt: string | null;
  /** The tone fell to the desk's alert line (or by 40) and the conversation is still open (2.6). */
  toneAlert: boolean;
  /** An ended conversation's summary outcome and topics (step 7). */
  outcome: string | null;
  topics: string[];
};

const PREVIEW_MAX = 140;
const LIST_MAX = 100;

/** The desks' ids as a SQL condition on a conversation alias `c` (Kaizen's desk is `store_id is null`). */
function onDesks(desks: Desk[]): SQL {
  const ids = desks.map((d) => d.storeId).filter((id): id is string => id !== null);
  const kaizen = desks.some((d) => d.storeId === null);
  const parts: SQL[] = [];
  if (ids.length > 0) parts.push(sql`c.store_id = any(array[${sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `)}])`);
  if (kaizen) parts.push(sql`c.store_id is null`);
  return parts.length === 0 ? sql`false` : sql`(${sql.join(parts, sql` or `)})`;
}

function tabCondition(tab: InboxTab, accountId: string): SQL {
  switch (tab) {
    case "waiting":
      return sql`c.status = 'open' and c.handler = 'queue'`;
    case "mine":
      return sql`c.status = 'open' and c.handler = 'human' and c.assignee_id = ${accountId}::uuid`;
    case "ai":
      return sql`c.status = 'open' and c.handler = 'ai'`;
    case "open":
      return sql`c.status = 'open'`;
    case "ended":
      return sql`c.status = 'ended'`;
  }
}

/** Words to search for, escaped for `ilike` (a person's name, an email, a summary's title). */
const likeOf = (q: string) => `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;

export const visitorLabel = (id: string) => `Visitor ${id.replace(/-/g, "").slice(0, 4).toUpperCase()}`;

/**
 * The inbox's search as a condition on a conversation `c`, its signed-in customer `cu` and its requester `ra`: who it is with (a name or an
 * email), the summary's title, or an email's subject. The inbox's list and the page finder (ecosystem plan E2.2, D713) ask the same.
 */
export function inboxSearch(q: string): SQL {
  const like = likeOf(q);
  return sql`(cu.name ilike ${like} or cu.email ilike ${like} or c.contact_name ilike ${like} or c.contact_email ilike ${like}
    or ra.name ilike ${like} or ra.email ilike ${like} or c.summary->>'title' ilike ${like} or c.email_subject ilike ${like})`;
}

/**
 * The inbox's list for one or several desks (the owner's level), newest first (the queue oldest first), at most 100 rows. Never an
 * anonymised conversation. A row is unread for the account when it has messages after the last the account read.
 */
export async function staffList(desks: Desk[], accountId: string, filters: InboxFilters): Promise<InboxRow[]> {
  const q = filters.q?.trim().slice(0, 100);
  const storeOnly = filters.storeId ? sql`and c.store_id = ${filters.storeId}::uuid` : sql``;
  const toneOnly = filters.tone ? sql`and ${toneBandCondition(filters.tone)}` : sql``;
  const topicOnly = filters.topic ? sql`and c.summary->'topics' ? ${filters.topic}` : sql``;
  const search = q ? sql`and ${inboxSearch(q)}` : sql``;
  const order = filters.tab === "waiting" ? sql`c.queued_at asc nulls last, c.created_at asc` : sql`c.last_message_at desc`;
  const rows = await db().execute<Row>(sql`
    select c.id, c.status, c.handler, c.source, c.last_message_at, c.queued_at, c.tone, c.tone_alert_at, c.ended_at, c.message_seq, c.customer_id,
      c.summary->>'title' as summary_title, c.summary->>'outcome' as outcome, c.summary->'topics' as topics,
      s.slug as store_slug, s.name as store_name,
      coalesce(nullif(cu.name, ''), nullif(c.contact_name, ''), nullif(ra.name, '')) as who_name,
      coalesce(cu.email, c.contact_email, ra.email) as who_email,
      a.id as assignee_id, coalesce(nullif(a.name, ''), a.email) as assignee_name,
      coalesce(rd.last_read_seq, 0) as last_read,
      (select m.body from commerce.support_messages m
        where m.conversation_id = c.id and m.author in ('customer', 'ai', 'agent') order by m.seq desc limit 1) as preview
    from commerce.support_conversations c
    left join commerce.stores s on s.id = c.store_id
    left join commerce.customers cu on cu.store_id = c.store_id and cu.id = c.customer_id
    left join commerce.accounts ra on ra.id = c.requester_id
    left join commerce.accounts a on a.id = c.assignee_id
    left join commerce.support_reads rd on rd.conversation_id = c.id and rd.account_id = ${accountId}::uuid
    where ${onDesks(desks)} and c.anonymised_at is null and ${tabCondition(filters.tab, accountId)} ${storeOnly} ${toneOnly} ${topicOnly} ${search}
    order by ${order}
    limit ${LIST_MAX}
  `);
  const several = desks.length > 1;
  return rows.map((r) => ({
    id: String(r.id),
    store: several && r.store_slug ? { slug: String(r.store_slug), name: String(r.store_name) } : null,
    status: String(r.status) as ConversationStatus,
    handler: String(r.handler) as Handler,
    source: String(r.source) as InboxRow["source"],
    who: r.who_name ? String(r.who_name) : r.who_email ? String(r.who_email) : visitorLabel(String(r.id)),
    email: r.who_email ? String(r.who_email) : null,
    signedIn: Boolean(r.customer_id),
    preview: firstLine(r.preview ? String(r.preview) : ""),
    lastMessageAt: iso(r.last_message_at),
    queuedAt: r.queued_at ? iso(r.queued_at) : null,
    assignee: r.assignee_id ? { id: String(r.assignee_id), name: String(r.assignee_name) } : null,
    tone: r.tone == null ? null : Number(r.tone),
    unread: Number(r.message_seq) > Number(r.last_read),
    summaryTitle: r.summary_title ? String(r.summary_title) : null,
    endedAt: r.ended_at ? iso(r.ended_at) : null,
    toneAlert: r.status === "open" && r.tone_alert_at !== null,
    outcome: r.outcome ? String(r.outcome) : null,
    topics: Array.isArray(r.topics) ? r.topics.map(String) : [],
  }));
}

/** When a tone alert was last raised on the desks' open conversations (the inbox notifies when it moves), or null. */
export async function lastToneAlert(desks: Desk[]): Promise<string | null> {
  if (desks.length === 0) return null;
  const [row] = await db().execute<Row>(sql`
    select max(c.tone_alert_at) as at from commerce.support_conversations c
    where ${onDesks(desks)} and c.status = 'open' and c.anonymised_at is null
  `);
  return row?.at ? iso(row.at) : null;
}

const firstLine = (text: string) => {
  const line = text.split(/\r?\n/).find((l) => l.trim()) ?? "";
  return line.length > PREVIEW_MAX ? `${line.slice(0, PREVIEW_MAX - 1)}…` : line;
};

/** How many conversations wait for a person on the desks (the tabs' badges). */
export async function waitingCount(desks: Desk[]): Promise<number> {
  if (desks.length === 0) return 0;
  const [row] = await db().execute<Row>(sql`
    select count(*)::int as n from commerce.support_conversations c
    where ${onDesks(desks)} and c.status = 'open' and c.handler = 'queue' and c.anonymised_at is null
  `);
  return Number(row?.n ?? 0);
}

/** How many of the account's own open conversations have a customer message after the last it read (the inbox's alerts, 2.9). */
export async function mineUnreadCount(desks: Desk[], accountId: string): Promise<number> {
  if (desks.length === 0) return 0;
  const [row] = await db().execute<Row>(sql`
    select count(*)::int as n from commerce.support_conversations c
    left join commerce.support_reads rd on rd.conversation_id = c.id and rd.account_id = ${accountId}::uuid
    where ${onDesks(desks)} and c.status = 'open' and c.handler = 'human' and c.assignee_id = ${accountId}::uuid and c.anonymised_at is null
      and exists (select 1 from commerce.support_messages m where m.conversation_id = c.id and m.author = 'customer' and m.seq > coalesce(rd.last_read_seq, 0))
  `);
  return Number(row?.n ?? 0);
}

/** A message as staff see it: every author, notes and the partner's help included, with the person who wrote it. */
export type StaffMessage = {
  seq: number;
  author: MessageAuthor;
  body: string;
  kind: string | null;
  data: unknown;
  /** The agent's or note writer's name. */
  by: string | null;
  tone: number | null;
  toneLabel: string | null;
  /** Which tools an AI answer used, by name. */
  tools: string[];
  at: string;
};

export type StaffConversation = {
  id: string;
  /** Its store; `timeZone` is the store's, so its times are on the store's clock (D786). */
  store: { slug: string; name: string; timeZone?: string } | null;
  status: ConversationStatus;
  handler: Handler;
  source: "site" | "admin" | "email" | "form";
  who: string;
  email: string | null;
  signedIn: boolean;
  /** The signed-in customer's account (ecosystem plan E1.1); the inbox hands it on only to people who may read customers. */
  customerId: string | null;
  locale: string;
  market: string | null;
  pagePath: string | null;
  assignee: { id: string; name: string } | null;
  tone: number | null;
  startedAt: string;
  endedAt: string | null;
  endedBy: string | null;
  handoffReason: string | null;
  summary: { title: string; text: string; outcome: string; topics: string[]; followUp: string | null; edited: boolean } | null;
  /** Where its summary stands: `pending` (on its way), `failed`, `skipped` (no AI), `none` (still open) or `done`. */
  summaryStatus: string;
  /** The AI's brief of the conversation so far, with the message number it was made at. */
  brief: { text: string; seq: number } | null;
  rating: string | null;
  ratingComment: string | null;
  /** The last customer message the silent partner answered, and whether its assignee paused it here (step 8). */
  partnerSeq: number;
  partnerPaused: boolean;
  messageSeq: number;
  /** The desk scores customers' messages (support and tone on): a customer message without a score is *not measured*. */
  toneMeasured: boolean;
  toneAlertAt: string | null;
  /**
   * A conversation by email or form (D332, D382): a customer of the store has the address it was written from. Never proof of who wrote
   * (the address was typed), nothing is tied by it, and the inbox shows it only to people who may read customers.
   */
  addressCustomer: string | null;
  messages: StaffMessage[];
};

/** A conversation on the desk for staff, with its messages after `after` (at most 200), or null when it is not the desk's or is gone. */
export async function staffConversation(desk: Desk, conversationId: string, after = 0): Promise<StaffConversation | null> {
  const [c] = await db().execute<Row>(sql`
    select c.*, s.slug as store_slug, s.name as store_name, s.time_zone as store_zone,
      coalesce(nullif(cu.name, ''), nullif(c.contact_name, ''), nullif(ra.name, '')) as who_name,
      coalesce(cu.email, c.contact_email, ra.email) as who_email,
      coalesce(nullif(a.name, ''), a.email) as assignee_name,
      coalesce(ss.mode, 'off') <> 'off' and coalesce(ss.tone_on, true) as tone_measured,
      case when c.source in ('email', 'form') and c.customer_id is null and c.contact_email is not null then
        (select x.id from commerce.customers x where x.store_id = c.store_id and lower(x.email) = lower(c.contact_email) limit 1)
      end as address_customer
    from commerce.support_conversations c
    left join commerce.stores s on s.id = c.store_id
    left join commerce.customers cu on cu.store_id = c.store_id and cu.id = c.customer_id
    left join commerce.accounts ra on ra.id = c.requester_id
    left join commerce.accounts a on a.id = c.assignee_id
    left join commerce.support_settings ss on ${owned(desk.storeId, sql`ss.store_id`)}
    where c.id = ${conversationId}::uuid and ${deskIs(desk, sql`c.store_id`)} and c.anonymised_at is null
  `);
  if (!c) return null;
  const messages = await db().execute<Row>(sql`
    select m.seq, m.author, m.body, m.kind, m.data, m.tone, m.tone_label, m.tools, m.created_at, coalesce(nullif(a.name, ''), a.email) as by_name
    from commerce.support_messages m left join commerce.accounts a on a.id = m.account_id
    where m.conversation_id = ${conversationId}::uuid and m.seq > ${after}
    order by m.seq limit 200
  `);
  const summary = c.summary as { title?: unknown; text?: unknown; outcome?: unknown; topics?: unknown; followUp?: unknown; editedAt?: unknown } | null;
  const brief = c.brief as { text?: unknown; seq?: unknown } | null;
  return {
    id: String(c.id),
    store: c.store_slug ? { slug: String(c.store_slug), name: String(c.store_name), timeZone: c.store_zone ? String(c.store_zone) : undefined } : null,
    status: String(c.status) as ConversationStatus,
    handler: String(c.handler) as Handler,
    source: String(c.source) as StaffConversation["source"],
    who: c.who_name ? String(c.who_name) : c.who_email ? String(c.who_email) : visitorLabel(String(c.id)),
    email: c.who_email ? String(c.who_email) : null,
    signedIn: Boolean(c.customer_id),
    customerId: c.customer_id ? String(c.customer_id) : null,
    locale: String(c.locale),
    market: c.market ? String(c.market) : null,
    pagePath: c.page_path ? String(c.page_path) : null,
    assignee: c.assignee_id ? { id: String(c.assignee_id), name: String(c.assignee_name) } : null,
    tone: c.tone == null ? null : Number(c.tone),
    startedAt: iso(c.created_at),
    endedAt: c.ended_at ? iso(c.ended_at) : null,
    endedBy: c.ended_by ? String(c.ended_by) : null,
    handoffReason: c.handoff_reason ? String(c.handoff_reason) : null,
    summary:
      summary && typeof summary.title === "string"
        ? {
            title: summary.title,
            text: String(summary.text ?? ""),
            outcome: String(summary.outcome ?? ""),
            topics: Array.isArray(summary.topics) ? summary.topics.map(String) : [],
            followUp: typeof summary.followUp === "string" ? summary.followUp : null,
            edited: typeof summary.editedAt === "string",
          }
        : null,
    summaryStatus: String(c.summary_status ?? "none"),
    brief: brief && typeof brief.text === "string" ? { text: brief.text, seq: Number(brief.seq ?? 0) } : null,
    rating: c.rating ? String(c.rating) : null,
    ratingComment: c.rating_comment ? String(c.rating_comment) : null,
    partnerSeq: Number(c.partner_seq ?? 0),
    partnerPaused: Boolean(c.partner_paused),
    messageSeq: Number(c.message_seq),
    toneMeasured: Boolean(c.tone_measured),
    toneAlertAt: c.tone_alert_at ? iso(c.tone_alert_at) : null,
    addressCustomer: c.address_customer ? String(c.address_customer) : null,
    messages: messages.map((m) => ({
      seq: Number(m.seq),
      author: String(m.author) as MessageAuthor,
      body: String(m.body),
      kind: m.kind ? String(m.kind) : null,
      data: m.data ?? null,
      by: m.by_name ? String(m.by_name) : null,
      tone: m.tone == null ? null : Number(m.tone),
      toneLabel: m.tone_label ? String(m.tone_label) : null,
      tools: Array.isArray(m.tools) ? (m.tools as { name?: unknown }[]).map((t) => String(t?.name ?? "")).filter(Boolean) : [],
      at: iso(m.created_at),
    })),
  };
}

/** The account has read the conversation up to `seq` (never back). */
export async function markRead(desk: Desk, conversationId: string, accountId: string, seq: number): Promise<void> {
  await assertOnDesk(desk, conversationId);
  await db().execute(sql`
    insert into commerce.support_reads (conversation_id, account_id, last_read_seq) values (${conversationId}::uuid, ${accountId}::uuid, ${Math.max(0, Math.floor(seq))})
    on conflict (conversation_id, account_id) do update set last_read_seq = greatest(commerce.support_reads.last_read_seq, excluded.last_read_seq)
  `);
}

// How a person is shown to customers ----------------------------------------------------------------------------------------------

/** A person as customers see them (2.4, S11): a name (never an email) and their own uploaded picture, or none. */
export type AgentIdentity = { name: string; picture: string | null };

/**
 * The name and picture customers see for a person of the desk: the name they chose for support, else their first name (or the
 * desk's name when the desk says so), never their email; the picture only if they uploaded one (a Gravatar would be looked up from
 * their email, so it is never shown to customers).
 */
export async function agentIdentity(desk: Desk, accountId: string, settings?: Pick<DeskSettings, "agentNaming"> | null): Promise<AgentIdentity> {
  const [row] = await db().execute<Row>(sql`
    select a.name, a.avatar_path, ag.display_name, s.name as store_name,
      (select agent_naming from commerce.support_settings ss where ${deskIs(desk, sql`ss.store_id`)}) as naming
    from commerce.accounts a
    left join commerce.support_agents ag on ag.account_id = a.id and ${deskIs(desk, sql`ag.store_id`)}
    left join commerce.stores s on s.id = ${desk.storeId}::uuid
    where a.id = ${accountId}::uuid
  `);
  const deskName = row?.store_name ? String(row.store_name) : "Kaizena Flow";
  const naming = settings?.agentNaming ?? (row?.naming === "desk" ? "desk" : "first_name");
  const first = String(row?.name ?? "").trim().split(/\s+/)[0] ?? "";
  const name = row?.display_name ? String(row.display_name) : naming === "desk" ? deskName : first || deskName;
  const supabaseUrl = publicVar.supabaseUrl();
  const picture = naming !== "desk" && row?.avatar_path && supabaseUrl ? avatarPictureUrl(supabaseUrl, String(row.avatar_path)) : null;
  return { name: name.slice(0, 40), picture };
}

// Presence ------------------------------------------------------------------------------------------------------------------------

export type Presence = { status: "online" | "away"; maxChats: number; partner: boolean; displayName: string | null };

const presenceOf = (row: Row | undefined): Presence =>
  row
    ? { status: row.status === "online" ? "online" : "away", maxChats: Number(row.max_chats), partner: Boolean(row.partner), displayName: row.display_name ? String(row.display_name) : null }
    : { status: "away", maxChats: 5, partner: true, displayName: null };

/** The account's presence on a desk (away until they say otherwise). */
export async function presence(desk: Desk, accountId: string): Promise<Presence> {
  const [row] = await db().execute<Row>(sql`select * from commerce.support_agents where ${deskIs(desk, sql`store_id`)} and account_id = ${accountId}::uuid`);
  return presenceOf(row);
}

/** Online or away on the desks; the open inbox's heartbeat keeps an online agent counted as online (`ONLINE_SECONDS`). */
export async function setPresence(desks: Desk[], accountId: string, status: "online" | "away"): Promise<void> {
  for (const desk of desks) {
    await db().execute(sql`
      insert into commerce.support_agents (store_id, account_id, status, last_seen_at) values (${desk.storeId}::uuid, ${accountId}::uuid, ${status}, now())
      on conflict on constraint support_agents_key do update set status = excluded.status, last_seen_at = now()
    `);
  }
}

/** The person's own *Partner on / off* (2.5): on every desk given, kept with their presence (default on). */
export async function setAgentPartner(desks: Desk[], accountId: string, on: boolean): Promise<void> {
  for (const desk of desks) {
    await db().execute(sql`
      insert into commerce.support_agents (store_id, account_id, partner) values (${desk.storeId}::uuid, ${accountId}::uuid, ${on})
      on conflict on constraint support_agents_key do update set partner = excluded.partner
    `);
  }
}

/** *Pause the partner here* (2.5): only the person who has the conversation; false when it is not theirs. */
export async function setPartnerPaused(desk: Desk, conversationId: string, accountId: string, paused: boolean): Promise<boolean> {
  const rows = await db().execute<Row>(sql`
    update commerce.support_conversations set partner_paused = ${paused}
    where id = ${conversationId}::uuid and ${deskIs(desk, sql`store_id`)} and status = 'open' and handler = 'human' and assignee_id = ${accountId}::uuid
    returning id
  `);
  return rows.length > 0;
}

/** The open inbox says the agent is still there (every `HEARTBEAT_SECONDS`). */
export async function heartbeat(desks: Desk[], accountId: string): Promise<void> {
  for (const desk of desks) {
    await db().execute(sql`
      update commerce.support_agents set last_seen_at = now() where ${deskIs(desk, sql`store_id`)} and account_id = ${accountId}::uuid
    `);
  }
}

/** How many of the desk's people are online now: switched on and seen in the last `ONLINE_SECONDS`. */
export async function onlineCount(desk: Desk): Promise<number> {
  const [row] = await db().execute<Row>(sql`
    select count(*)::int as n from commerce.support_agents
    where ${deskIs(desk, sql`store_id`)} and status = 'online' and last_seen_at > now() - make_interval(secs => ${ONLINE_SECONDS})
  `);
  return Number(row?.n ?? 0);
}

/** How many of the desk's conversations are open now (the settings page's note on changing who answers). */
export async function openConversationCount(desk: Desk): Promise<number> {
  const [row] = await db().execute<Row>(sql`
    select count(*)::int as n from commerce.support_conversations where ${deskIs(desk, sql`store_id`)} and status = 'open' and anonymised_at is null
  `);
  return Number(row?.n ?? 0);
}
