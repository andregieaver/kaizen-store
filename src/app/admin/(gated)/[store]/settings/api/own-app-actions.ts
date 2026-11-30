"use server";

import { refresh } from "next/cache";

import { OWN_APP_WORDS } from "@/lib/admin-words/own-app";
import { storeAction } from "@/server/store-action";
import { connectOwnApp, linkProduct, removeOwnApp, setAppPaths } from "@/server/store-apps";

/**
 * A plan's own app (D922): the card under a plan's product, beside the store's other tokens and endpoints (Apps and API) because it makes
 * both: owners only (D355). Connecting answers the signing secret and the token once, for the card to show; nothing shows them again.
 */

export type ConnectAnswer =
  | { status: "ok"; messages: []; secret: string; token: string; appId: string }
  | { status: "error"; messages: string[]; fields?: Record<string, string> };

type Refusal = { status: "error"; messages: string[]; fields?: Record<string, string> };

const refused = (message: string, field?: string): Refusal => ({ status: "error", messages: [message], ...(field ? { fields: { [field]: message } } : {}) });

const FIELD_OF: Partial<Record<string, string>> = { name: "name", app_url: "appUrl", events_url: "eventsUrl", address: "eventsUrl", paths: "appPaths" };

export async function connectOwnAppAction(storeSlug: string, productId: string, form: FormData): Promise<ConnectAnswer> {
  return storeAction({ store: storeSlug, key: "owner", action: "own_app.connect", answer: (message): ConnectAnswer => refused(message) }, async (owner, lang): Promise<ConnectAnswer> => {
    const made = await connectOwnApp(owner, {
      name: String(form.get("name") ?? ""),
      appUrl: String(form.get("appUrl") ?? ""),
      eventsUrl: String(form.get("eventsUrl") ?? ""),
      appPaths: String(form.get("appPaths") ?? ""),
      productId,
    });
    if (!made.ok) return refused(OWN_APP_WORDS[lang].problems[made.problem], FIELD_OF[made.problem]);
    // No refresh here: the page would draw the linked app at once and take away the secrets before they are copied. *Done*
    // (`ownAppShownAction()`) refreshes it.
    return { status: "ok", messages: [], secret: made.secret, token: made.token, appId: made.id };
  });
}

/** *Done* once the secrets are copied: the page is drawn again with the linked app (the action refreshes, never the card). */
export async function ownAppShownAction(storeSlug: string): Promise<Refusal | void> {
  return storeAction({ store: storeSlug, key: "owner", action: "own_app.shown", answer: (message): Refusal | void => refused(message) }, async (): Promise<Refusal | void> => {
    refresh();
  });
}

export async function linkOwnAppAction(storeSlug: string, productId: string, appId: string, on: boolean): Promise<Refusal | void> {
  return storeAction({ store: storeSlug, key: "owner", action: "own_app.link", answer: (message): Refusal | void => refused(message) }, async (owner, lang): Promise<Refusal | void> => {
    if (!(await linkProduct(owner, appId, productId, on))) return refused(OWN_APP_WORDS[lang].problems.gone);
    refresh();
  });
}

export async function appPathsAction(storeSlug: string, appId: string, form: FormData): Promise<Refusal | void> {
  return storeAction({ store: storeSlug, key: "owner", action: "own_app.paths", answer: (message): Refusal | void => refused(message) }, async (owner, lang): Promise<Refusal | void> => {
    const saved = await setAppPaths(owner, appId, String(form.get("appPaths") ?? ""));
    if (saved === "paths") return refused(OWN_APP_WORDS[lang].problems.paths, "appPaths");
    if (saved === "gone") return refused(OWN_APP_WORDS[lang].problems.gone);
    refresh();
  });
}

export async function removeOwnAppAction(storeSlug: string, appId: string): Promise<Refusal | void> {
  return storeAction({ store: storeSlug, key: "owner", action: "own_app.remove", answer: (message): Refusal | void => refused(message) }, async (owner, lang): Promise<Refusal | void> => {
    if (!(await removeOwnApp(owner, appId))) return refused(OWN_APP_WORDS[lang].problems.gone);
    refresh();
  });
}
