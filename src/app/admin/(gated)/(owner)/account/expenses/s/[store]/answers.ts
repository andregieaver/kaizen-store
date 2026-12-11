import "server-only";

import { refresh } from "next/cache";

import type { FormState } from "@/components/admin/action-form";
import { EXPENSES_WORDS } from "@/lib/admin-words/expenses";
import type { Membership } from "@/server/auth";
import { storeAction } from "@/server/store-action";

/**
 * How Expenses' actions answer (D953, D957): each runs for the store's owner only, through `storeAction()` (key `owner`), and answers in
 * the owner's language, a refusal as the form's error and a success as its line, after the page is drawn again.
 */

export type ExpensesWords = (typeof EXPENSES_WORDS)["en"];

export const refused = (messages: string[]): FormState => ({ status: "error", messages });

export const done = (message: string): FormState => {
  refresh();
  return { status: "ok", messages: [message] };
};

/** A form's fields as the parsers read them. */
export const fields = (formData: FormData) => Object.fromEntries([...formData.keys()].map((k) => [k, formData.get(k)]));

/** Runs an Expenses action for the store's owner (`storeAction()`, key `owner`): anyone else is refused in their words, a failure logged. */
export const asOwner = (slug: string, action: string, run: (member: Membership, w: ExpensesWords) => Promise<FormState>): Promise<FormState> =>
  storeAction({ store: slug, key: "owner", action, answer: (message) => refused([message]) }, (member, lang) => run(member, EXPENSES_WORDS[lang]));
