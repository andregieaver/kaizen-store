"use server";

import { refresh } from "next/cache";

import type { FormState } from "@/components/admin/action-form";
import { fillWords } from "@/lib/admin-fill";
import { INRIVER_WORDS } from "@/lib/admin-words/inriver";
import type { FieldChoice } from "@/lib/field-mapping";
import { chooseInriverChannel, connectInriver, disconnectInriver, getInriverConnection, saveInriverChoices, saveInriverMapping } from "@/server/inriver";
import { csvContextFor } from "@/server/product-data";
import { getEditorContext } from "@/server/products";
import { copyFingerprint } from "@/lib/inriver-copy";
import { advanceInriverCopy, archiveGoneInriver, startInriverCopy } from "@/server/inriver-copy";
import { checkPermission } from "@/server/permissions";
import { storeAction } from "@/server/store-action";

/**
 * inRiver (D925): the owner's actions on the inRiver page. A connection keeps an API key to the store's product information and decides
 * what reaches the store's catalogue, so only an owner connects, chooses the channel, saves the mapping or disconnects, as with every
 * integration (D41). The server answers codes; the words are the page's catalogue's.
 */
/** A refusal or a problem, in one line or several. */
const refusal = (...messages: string[]): FormState => ({ status: "error", messages });
const asOwner = (store: string, action: string) => ({ store, key: "owner" as const, action: `inriver.${action}`, answer: (message: string) => refusal(message) });

/** Connect, or replace the key: the pasted key and, under Customise, the host. */
export async function connectInriverAction(storeSlug: string, _state: FormState, form: FormData): Promise<FormState> {
  return storeAction(asOwner(storeSlug, "connect"), async (member, lang) => {
    const w = INRIVER_WORDS[lang];
    const result = await connectInriver(member.account.id, member.store.id, { key: String(form.get("key") ?? ""), host: String(form.get("host") ?? "") });
    if (!result.ok) return refusal(w.connectProblems[result.problem]);
    refresh();
    return { status: "ok", messages: [w.connected] };
  });
}

/** The webshop channel. */
export async function chooseChannelAction(storeSlug: string, channelId: string): Promise<FormState> {
  return storeAction(asOwner(storeSlug, "channel"), async (member, lang) => {
    const w = INRIVER_WORDS[lang];
    const chosen = await chooseInriverChannel(member.account.id, member.store.id, channelId);
    if (!chosen.ok) return refusal(w.chooseProblems[chosen.problem]);
    refresh();
    const connection = await getInriverConnection(member.store.id);
    return { status: "ok", messages: [fillWords(w.channelChosen, { name: connection?.channelName ?? "" })] };
  });
}

/** Looks right: the mapping the page showed, checked again against inRiver's model and the store before it is kept. */
export async function saveMappingAction(storeSlug: string, _state: FormState, form: FormData): Promise<FormState> {
  return storeAction(asOwner(storeSlug, "save_mapping"), async (member, lang) => {
    const w = INRIVER_WORDS[lang];
    let raw: unknown = null;
    try {
      raw = JSON.parse(String(form.get("mapping") ?? ""));
    } catch {
      return refusal(w.saveProblems.not_a_mapping);
    }
    const ctx = await csvContextFor(member.store, await getEditorContext(member.store));
    const saved = await saveInriverMapping(member.account.id, member.store.id, raw, ctx);
    if (!saved.ok) {
      const lines = saved.problems?.map((p) => w.mappingProblems[p.code as keyof typeof w.mappingProblems] ?? p.code) ?? [];
      return refusal(w.saveProblems[saved.problem], ...lines);
    }
    refresh();
    return { status: "ok", messages: [w.saved] };
  });
}

/** Disconnect: the key and the mapping are forgotten; the store's products stay as they are. */
export async function disconnectInriverAction(storeSlug: string): Promise<FormState> {
  return storeAction(asOwner(storeSlug, "disconnect"), async (member, lang) => {
    await disconnectInriver(member.account.id, member.store.id);
    refresh();
    return { status: "ok", messages: [INRIVER_WORDS[lang].disconnected] };
  });
}

/** Bring my products: the copy started, and its first step taken. */
export async function startCopyAction(storeSlug: string): Promise<FormState> {
  return storeAction(asOwner(storeSlug, "copy"), async (member, lang) => {
    const w = INRIVER_WORDS[lang];
    const started = await startInriverCopy(member);
    if (!started.ok) return refusal(w.startProblems[started.problem]);
    await advanceInriverCopy(member, await csvContextFor(member.store, await getEditorContext(member.store)));
    refresh();
    return { status: "ok", messages: [fillWords(w.bringing, { done: 0, total: started.products })] };
  });
}

/** One step of the copy, asked by the open page while it moves (`RefreshWhile`); answers the copy's fingerprint, so the page redraws when it changed. */
export async function advanceCopyAction(storeSlug: string): Promise<string | null> {
  const member = await checkPermission(storeSlug, "owner");
  if (!member) return null;
  return copyFingerprint(await advanceInriverCopy(member, await csvContextFor(member.store, await getEditorContext(member.store))));
}

/** *Archive them*: the products that left the channel archived through the import, and the first step taken. */
export async function archiveGoneAction(storeSlug: string): Promise<FormState> {
  return storeAction(asOwner(storeSlug, "archive"), async (member, lang) => {
    const w = INRIVER_WORDS[lang];
    const started = await archiveGoneInriver(member);
    if (!started.ok) return refusal(started.problem === "storage" ? w.waiting.storage : w.startProblems[started.problem]);
    await advanceInriverCopy(member, await csvContextFor(member.store, await getEditorContext(member.store)));
    refresh();
    return { status: "ok", messages: [w.archiving] };
  });
}

const ownerOf = (value: FormDataEntryValue | null): "source" | "store" => (value === "store" ? "store" : "source");
const keptBy = (value: FormDataEntryValue | null): "source" | "store" | "off" => (value === "store" || value === "off" ? value : "source");

/** *Every field*: each inRiver field's target and owner as chosen (`target:{field}`, `owner:{field}`), and pictures' and categories' owners. */
export async function saveChoicesAction(storeSlug: string, _state: FormState, form: FormData): Promise<FormState> {
  return storeAction(asOwner(storeSlug, "save_choices"), async (member, lang) => {
    const w = INRIVER_WORDS[lang];
    const choices: Record<string, FieldChoice> = {};
    for (const [name, value] of form.entries()) {
      if (!name.startsWith("target:") || typeof value !== "string") continue;
      const field = name.slice("target:".length);
      choices[field] = { target: value, owner: ownerOf(form.get(`owner:${field}`)) };
    }
    const ctx = await csvContextFor(member.store, await getEditorContext(member.store));
    const saved = await saveInriverChoices(member.account.id, member.store.id, { choices, pictures: keptBy(form.get("pictures")), categories: keptBy(form.get("categories")) }, ctx);
    if (!saved.ok) {
      const lines = saved.problems?.map((p) => w.mappingProblems[p.code as keyof typeof w.mappingProblems] ?? p.code) ?? [];
      return refusal(w.saveProblems[saved.problem], ...lines);
    }
    refresh();
    return { status: "ok", messages: [w.saved] };
  });
}
