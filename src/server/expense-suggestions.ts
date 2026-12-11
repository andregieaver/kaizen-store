import "server-only";

import { parseSuggestions, SUGGEST_AT_MOST, suggestionPrompt } from "@/lib/expense-suggestions";
import { ruleWordsOf } from "@/lib/expenses";
import { todayIn } from "@/lib/analytics-period";
import { plainWords } from "@/lib/recurring-costs";

import { aiFor, completeText, type AiConnection } from "./ai";
import { audit, type Membership } from "./auth";
import { expensesView, keepSuggestions } from "./expenses";
import { log } from "./log";

/**
 * The AI suggests a category for the groups of payments the owner has not sorted (D953, `src/lib/expense-suggestions.ts`): the largest
 * groups without a suggestion whose words can be known again, asked in one call to the store's model, metered as `expense_sorting` for
 * the store and the person who asked. Each answer is kept as a suggestion (`expense_rules.by = 'ai'`) that sorts nothing until the owner
 * accepts it. Audited with how many were asked and kept.
 */
export async function suggestExpenseCategories(
  member: Membership,
  deps: { connection?: AiConnection | null } = {},
): Promise<{ ok: true; count: number } | { ok: false; problem: "no_ai" | "failed" }> {
  const store = member.store;
  const today = todayIn(new Date(), store.timeZone);
  const view = await expensesView(store, { year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) }, today);
  const asked = view.groups.filter((g) => g.guess === null && ruleWordsOf(plainWords(g.words)) !== null).slice(0, SUGGEST_AT_MOST);
  if (asked.length === 0) return { ok: true, count: 0 };
  const connection = deps.connection === undefined ? await aiFor(store.id, { feature: "expense_sorting", accountId: member.account.id }) : deps.connection;
  if (!connection) return { ok: false, problem: "no_ai" };
  const prompt = suggestionPrompt(asked.map((g) => ({ words: g.words, payee: g.payee, count: g.lines.length })));
  let text: string;
  try {
    ({ text } = await completeText(
      connection,
      [
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user },
      ],
      { maxTokens: 1500, timeoutMs: 45_000, temperature: 0 },
    ));
  } catch (error) {
    log("warn", "expenses.suggest_failed", { storeId: store.id, groups: asked.length }, error);
    return { ok: false, problem: "failed" };
  }
  const answers = parseSuggestions(text, asked.length);
  const kept = await keepSuggestions(
    store.id,
    [...answers].map(([i, category]) => ({ words: asked[i].words, category })),
  );
  await audit(member.account.id, store.id, "expenses.suggested", { asked: asked.length, kept });
  return { ok: true, count: kept };
}

/** Whether the store has a model to suggest with: the page offers the button, or says why not. */
export async function canSuggest(member: Membership): Promise<boolean> {
  return (await aiFor(member.store.id, { feature: "expense_sorting", accountId: member.account.id })) !== null;
}
