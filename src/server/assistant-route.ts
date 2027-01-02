import "server-only";

import { revalidateTag } from "next/cache";
import { after } from "next/server";
import { z } from "zod";

import { adminLangOf } from "@/lib/admin-lang";
import { ASSISTANT_WORDS } from "@/lib/admin-words/assistant";
import { readJson } from "@/lib/read-json";

import { actionAdminLang } from "./admin-request-lang";
import { AiError, aiFor, speakText } from "./ai";
import { sameSite } from "@/lib/same-site";
import { delegateLive, endLiveCall, LiveVoiceError, saveLiveTurns, startLiveSession } from "./live-voice";
import { requestStop, STOP_POLL_MS, stopRequestedSince } from "./assistant-stop";
import { log } from "./log";
import { runTurn, type AssistantEvent, type Principal } from "./owner-assistant";

/** The longest body of a message, a stop, a spoken piece or a call's offer, and of a call's turns (the whole call may come at once), in characters. */
const BODY_MAX = 50_000;
const TURNS_MAX = 500_000;

/** The request's JSON, or null for one too long or not JSON: each route's own check then refuses it in its own words. */
async function bodyOf(request: Request, max = BODY_MAX): Promise<unknown> {
  const read = await readJson(request, max);
  return read.ok ? read.value : null;
}

const turnInput = z.object({
  conversationId: z.uuid().nullable(),
  message: z.string().trim().min(1).max(4000),
  /** The admin page the person is on. */
  path: z.string().max(500).nullish(),
  /** Said in voice mode: the answer is read aloud. */
  voice: z.boolean().optional(),
});

/** The refusals people read, in their admin's language (D312 A10). */
function refusals(principal: Principal) {
  return ASSISTANT_WORDS[adminLangOf(principal.account.adminLocale ?? null)].errors;
}

/**
 * A message to the AI manager (D94, D103), answered as a stream of events,
 * one JSON object per line: the text as it is written, the tools it uses,
 * pages it opens, approvals it asks for, and the saved answer. What was
 * lasting in it is learned once the answer is sent. From the admin itself
 * only; the route has checked who is asking.
 */
export async function assistantTurn(request: Request, principal: Principal): Promise<Response> {
  if (!sameSite(request)) return new Response("Forbidden", { status: 403 });
  const w = refusals(principal);
  // The assistant works through the owner's tools, which sell and publish: it is off while the store is not open (D171).
  if (principal.store && principal.store.status !== "active") return Response.json({ error: w.storeClosed }, { status: 403 });
  const input = turnInput.safeParse(await bodyOf(request));
  if (!input.success) return Response.json({ error: w.unreadable }, { status: 400 });

  // Learning runs after the answer: registered now, while the request is in scope.
  const tasks: (() => Promise<unknown>)[] = [];
  const encoder = new TextEncoder();
  let output: ReadableStreamDefaultController<Uint8Array> | null = null;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      output = controller;
    },
  });
  const close = () => {
    try {
      output?.close();
    } catch {
      // Already closed, or the person has gone.
    }
  };

  // The turn is the request's own work, not the page's (PSI AGT-03): a page closed or a connection lost no longer stops it. It finishes
  // and is kept under `after()`, and shows when the conversation is opened again. Stop, pressed on purpose, marks the conversation; the
  // turn is stopped at its next check of the mark.
  const stop = new AbortController();
  const startedAt = new Date();
  let conversationId = input.data.conversationId;
  let polling: ReturnType<typeof setInterval> | null = null;
  const watch = () => {
    if (polling || !conversationId) return;
    const id = conversationId;
    polling = setInterval(() => {
      stopRequestedSince(id, startedAt)
        .then((stopped) => {
          if (stopped) stop.abort();
        })
        .catch(() => {});
    }, STOP_POLL_MS);
  };
  watch();
  const emit = (event: AssistantEvent) => {
    if (event.type === "conversation") {
      conversationId = event.id;
      watch();
    }
    try {
      output?.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
    } catch {
      // The person has gone; the turn still finishes and is kept.
    }
  };
  const turn = (async () => {
    try {
      await runTurn({
        member: principal,
        conversationId: input.data.conversationId,
        message: input.data.message,
        emit,
        invalidate: (tag) => revalidateTag(tag, "max"),
        signal: stop.signal,
        path: input.data.path,
        voice: input.data.voice === true,
        later: (task) => tasks.push(task),
      });
    } catch (error) {
      log("error", "ai_manager.route_turn_failed", {}, error);
      emit({ type: "error", message: w.failed });
    } finally {
      if (polling) clearInterval(polling);
      close();
    }
  })();
  after(async () => {
    await turn;
    for (const task of tasks) await task();
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}

const stopInput = z.object({ conversationId: z.uuid() });

/** Stop, pressed on purpose (PSI AGT-03): the person's running turn in this conversation stops at its next check. */
export async function assistantStop(request: Request, principal: Principal): Promise<Response> {
  if (!sameSite(request)) return new Response("Forbidden", { status: 403 });
  const input = stopInput.safeParse(await bodyOf(request));
  if (!input.success) return Response.json({ error: refusals(principal).unreadable }, { status: 400 });
  const marked = await requestStop(principal, input.data.conversationId);
  return marked ? new Response(null, { status: 204 }) : new Response("Not found", { status: 404 });
}

const speechInput = z.object({ text: z.string().trim().min(1).max(600) });

/**
 * One piece of the AI manager's answer, spoken (D104): voice mode sends
 * each sentence as it is written and plays the pieces in turn, so speech
 * starts before the answer is done. MP3, with the site's own voice (D73).
 * The route has checked who is asking.
 */
export async function assistantSpeech(request: Request, storeId: string | null, accountId: string): Promise<Response> {
  if (!sameSite(request)) return new Response("Forbidden", { status: 403 });
  const w = ASSISTANT_WORDS[await actionAdminLang()].errors;
  const input = speechInput.safeParse(await bodyOf(request));
  if (!input.success) return Response.json({ error: w.nothingToSay }, { status: 400 });
  const connection = await aiFor(storeId, { feature: "ai_manager", accountId });
  if (!connection?.speechModel || !connection.speechVoice) return Response.json({ error: w.noVoice }, { status: 409 });
  try {
    const audio = await speakText(connection, input.data.text);
    return new Response(audio, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
  } catch (error) {
    if (!(error instanceof AiError)) throw error;
    return Response.json({ error: error.message }, { status: 502 });
  }
}

// Live voice (D105) --------------------------------------------------------------------------

const liveStart = z.object({ sdp: z.string().min(10).max(20_000).startsWith("v="), conversationId: z.uuid().nullish() });

/** Starts a live voice call for the person the route admitted: the page's WebRTC offer in, the provider's answer out. */
export async function liveSessionResponse(request: Request, principal: Principal): Promise<Response> {
  if (!sameSite(request)) return new Response("Forbidden", { status: 403 });
  const input = liveStart.safeParse(await bodyOf(request));
  if (!input.success) return Response.json({ error: refusals(principal).callUnreadable }, { status: 400 });
  try {
    return Response.json(await startLiveSession(principal, { sdp: input.data.sdp, conversationId: input.data.conversationId ?? null }), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof LiveVoiceError) return Response.json({ error: error.message }, { status: 502 });
    throw error;
  }
}

/** Runs what the call handed over as a turn of the AI manager; always something to say, since silence on a live call is worse. */
export async function liveDelegateResponse(request: Request, principal: Principal): Promise<Response> {
  if (!sameSite(request)) return new Response("Forbidden", { status: 403 });
  const body = (await bodyOf(request, TURNS_MAX)) as { conversationId?: unknown; turns?: unknown; path?: unknown } | null;
  const tasks: (() => Promise<unknown>)[] = [];
  after(async () => {
    for (const task of tasks) await task();
  });
  try {
    const result = await delegateLive(
      principal,
      { conversationId: body?.conversationId, turns: body?.turns, path: typeof body?.path === "string" ? body.path.slice(0, 500) : null },
      (tag) => revalidateTag(tag, "max"),
      (task) => tasks.push(task),
    );
    if (!result) return Response.json({ error: refusals(principal).unknownConversation }, { status: 404 });
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    log("error", "live_voice.delegate_failed", {}, error);
    return Response.json({ speak: "That didn't go through on my side. Tell them it failed and offer to try again.", navigate: [], approvals: [], failed: true });
  }
}

/** Keeps finished turns of a call; also sent as a beacon when the page closes, so no content type is asked for. */
export async function liveTranscriptResponse(request: Request, principal: Principal): Promise<Response> {
  if (!sameSite(request)) return new Response("Forbidden", { status: 403 });
  const read = await readJson(request, TURNS_MAX);
  if (!read.ok) return Response.json({ error: "Bad request." }, { status: 400 });
  const body = read.value as { conversationId?: unknown; turns?: unknown } | null;
  const saved = await saveLiveTurns(principal, body?.conversationId, body?.turns);
  if (saved === null) return Response.json({ error: "Unknown conversation." }, { status: 404 });
  // The page's last message also says how long the call was (usage, D106).
  const ended = body as { sessionId?: unknown; seconds?: unknown } | null;
  if (ended?.sessionId !== undefined) await endLiveCall(principal, ended.sessionId, ended.seconds);
  return Response.json({ saved });
}
