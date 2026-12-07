"use server";

import { refresh } from "next/cache";

import type { FormState } from "@/components/admin/action-form";
import type { AiEvalResult, AiImageTestResult, AiTestResult, AiVisionCheckResult } from "@/components/admin/ai-provider-form";
import { aiFormValues } from "@/lib/ai-provider";
import { AiError, ownConnection, removeAiSettings, saveAiSettings, testAi } from "@/server/ai";
import type { AgentEvalOutcome } from "@/components/admin/agent-eval-button";
import { runAgentEval } from "@/server/agent-eval";
import { testPicture } from "@/server/ai-pictures";
import { checkVisionFor } from "@/server/ai-vision";
import { setAiAutonomyPaused } from "@/server/ai-pause";
import { savePlatformAssistantKeep } from "@/server/assistant-retention";
import { requirePlatformAdmin } from "@/server/auth";
import { runUnderstandingEval } from "@/server/query-understanding";
import { fillWords } from "@/lib/admin-fill";
import { adminLangOf } from "@/lib/admin-lang";
import { SETTINGS_WORDS } from "@/lib/admin-words/settings";
import { ASSISTANT_KEEP, ASSISTANT_KEEP_MONTHS } from "@/lib/assistant-keep";
import { PLATFORM_TOOLS_WORDS } from "@/lib/admin-words/platform-tools";
import type { Account } from "@/server/auth";
import { OwnerToolError } from "@/server/owner-tool-error";
import { removeSpeedKey, saveSpeedKey } from "@/server/site-speed";
import { saveSearchSettings } from "@/server/web-search-settings";

/** Pauses or starts again every AI that acts on its own, platform-wide (PSI AST-07); a platform admin's alone, audited. */
export async function setAiPauseAction(_state: FormState, formData: FormData): Promise<FormState> {
  const account = await requirePlatformAdmin();
  const w = PLATFORM_TOOLS_WORDS[adminLangOf(account.adminLocale)].ai.pause;
  const paused = formData.get("paused") === "on";
  await setAiAutonomyPaused(account, paused);
  refresh();
  return { status: "ok", messages: [paused ? w.pausedDone : w.resumedDone] };
}

/** How long Kaizena Flow's own AI manager conversations are kept (D945): a platform admin's choice, an empty field the default. */
export async function savePlatformAssistantKeepAction(_state: FormState, formData: FormData): Promise<FormState> {
  const account = await requirePlatformAdmin();
  const w = SETTINGS_WORDS[adminLangOf(account.adminLocale)].ai.keep;
  const result = await savePlatformAssistantKeep(account, formData.get("months"));
  if (!result.ok) return { status: "error", messages: [fillWords(w.invalid, ASSISTANT_KEEP)] };
  refresh();
  return { status: "ok", messages: [fillWords(w.saved, { months: result.months ?? ASSISTANT_KEEP_MONTHS })] };
}

/** Kaizena Flow's web search service for the AI's research (D329). */
export async function saveWebSearchAction(_state: FormState, formData: FormData): Promise<FormState> {
  const account = await requirePlatformAdmin();
  try {
    await saveSearchSettings(account, { provider: String(formData.get("provider") ?? ""), apiKey: String(formData.get("api_key") ?? ""), enabled: formData.get("enabled") === "on" });
  } catch (error) {
    if (error instanceof OwnerToolError) return { status: "error", messages: [error.message] };
    throw error;
  }
  refresh();
  return { status: "ok", messages: [PLATFORM_TOOLS_WORDS[adminLangOf(account.adminLocale)].ai.webSearchSaved] };
}

/** The platform's Chrome UX Report key for site speed (D905 M5c): saved, or removed when the form says so. */
export async function saveSiteSpeedAction(_state: FormState, formData: FormData): Promise<FormState> {
  const account = await requirePlatformAdmin();
  const w = PLATFORM_TOOLS_WORDS[adminLangOf(account.adminLocale)].ai;
  try {
    if (formData.get("intent") === "remove") {
      await removeSpeedKey(account);
      refresh();
      return { status: "ok", messages: [w.speedRemoved] };
    }
    await saveSpeedKey(account, { apiKey: String(formData.get("api_key") ?? "") });
  } catch (error) {
    if (error instanceof OwnerToolError) return { status: "error", messages: [error.message] };
    throw error;
  }
  refresh();
  return { status: "ok", messages: [w.webSearchSaved] };
}

const wordsOf = (account: Account) => PLATFORM_TOOLS_WORDS[adminLangOf(account.adminLocale)].aiActions;

/** Kaizen's AI provider and models (D73): the default for every store. */
export async function savePlatformAiAction(_state: FormState, formData: FormData): Promise<FormState> {
  const account = await requirePlatformAdmin();
  const result = await saveAiSettings(account.id, null, aiFormValues(formData));
  if (!result.ok) return { status: "error", messages: result.problems };
  refresh();
  return { status: "ok", messages: [wordsOf(account).saved] };
}

export async function testPlatformAiAction(): Promise<AiTestResult> {
  const account = await requirePlatformAdmin();
  const connection = await ownConnection(null);
  return connection ? testAi(connection) : { error: wordsOf(account).saveFirst };
}

export async function removePlatformAiAction(): Promise<{ ok: true } | { ok: false; problems: string[] }> {
  const account = await requirePlatformAdmin();
  await removeAiSettings(account.id, null);
  refresh();
  return { ok: true };
}

/** The query-understanding eval (D75) against Kaizen's saved text model. */
export async function evalPlatformAiAction(): Promise<AiEvalResult> {
  const account = await requirePlatformAdmin();
  const connection = await ownConnection(null);
  if (!connection?.textModel) return { error: wordsOf(account).textFirst };
  return runUnderstandingEval(connection);
}

/**
 * The agents' safety eval (PSI 2026-10-24, AST-09) against Kaizena Flow's saved text model: the shopper chat and the AI manager with
 * their real prompts and tools, every tool answered from a script, played on a fixed store (D391: so a run is of one prompt version). The
 * run is kept per model with its recording, which CI replays.
 */
export async function evalPlatformAgentsAction(): Promise<AgentEvalOutcome> {
  const account = await requirePlatformAdmin();
  const connection = await ownConnection(null);
  if (!connection?.textModel) return { error: wordsOf(account).textFirst };
  try {
    const result = await runAgentEval({ ...connection, usage: { storeId: null, feature: "ai_test", accountId: account.id } }, account);
    refresh();
    return result;
  } catch (error) {
    if (error instanceof AiError) return { error: error.message };
    throw error;
  }
}

/** One test picture from Kaizen's saved picture model (D92), not kept. */
export async function testPlatformImageAction(): Promise<AiImageTestResult> {
  const account = await requirePlatformAdmin();
  const connection = await ownConnection(null);
  return connection ? testPicture(connection) : { ok: false, message: wordsOf(account).saveFirst };
}

/** Whether a model (typed in the form, or the saved one) looks at pictures, tried with Kaizen's saved provider and key (D163). */
export async function checkPlatformVisionAction(model: string): Promise<AiVisionCheckResult> {
  await requirePlatformAdmin();
  return checkVisionFor(await ownConnection(null), model);
}
