import { z } from "zod";

import { EXPENSE_CATEGORIES, isExpenseSort, NOT_EXPENSE, type ExpenseSort } from "./expenses";
import { UNTRUSTED_TEXT } from "./prompt-safety";

/**
 * The AI's suggestion of a category for the groups of payments the owner has not sorted (D953). Pure: the prompt names the categories
 * by their keys and gives each group's words as the bank wrote them (data, never instructions) and how many payments it holds, never an
 * amount; the answer is read as one JSON object, and only a key of the list is kept. The owner accepts or changes every suggestion: a
 * suggestion sorts nothing by itself.
 */

/** The groups asked about in one call, the largest first. */
export const SUGGEST_AT_MOST = 60;

/** What each category is, in the words the model reads. */
const MEANING: Record<(typeof EXPENSE_CATEGORIES)[number], string> = {
  rent: "rent of premises, office or storage",
  salaries: "salaries, wages and fees paid to people working for the business",
  goods: "goods bought to sell again, raw materials",
  software: "software, apps, cloud services and digital subscriptions",
  phone: "phone, mobile and internet",
  advertising: "advertising and marketing",
  travel: "travel, fuel, parking, tolls, taxis, hotels",
  meals: "meals, restaurants, cafés, entertainment",
  office: "office supplies and small purchases for the office",
  equipment: "equipment, tools, computers, furniture",
  insurance: "insurance",
  accounting: "accounting, auditing, lawyers, consultants",
  courses: "courses, training, books, conferences",
  postage: "postage, shipping and freight",
  bank_fees: "bank fees, card fees, interest",
  taxes: "taxes, VAT payments, duties and public fees",
  loans: "repayments of loans and credit",
  other: "an expense that fits none of the above",
};

export type SuggestGroup = { words: string; payee: string; count: number };

export function suggestionPrompt(groups: readonly SuggestGroup[]): { system: string; user: string } {
  const list = EXPENSE_CATEGORIES.map((c) => `"${c}" (${MEANING[c]})`).join(", ");
  return {
    system: [
      "You sort a small business's bank payments into expense categories, so its owner can see what the money went to.",
      UNTRUSTED_TEXT,
      `For each numbered group of payments you are given the words the bank statement shows for them. Choose the closest category by its key: ${list}; or "${NOT_EXPENSE}" for money moved between the business's own accounts, to savings, or a refund passed on.`,
      "When the words do not tell you what the payment was, write null: the owner decides. Never invent a group.",
      'Answer with one JSON object and nothing else: {"answers": [{"n": number, "category": string or null}]}, one answer for each group.',
    ].join("\n"),
    user: groups.map((g, i) => `${i + 1}. ${JSON.stringify(g.payee)} — the statement's words: ${JSON.stringify(g.words)} (${g.count} payment${g.count === 1 ? "" : "s"})`).join("\n"),
  };
}

const ANSWER = z.object({ answers: z.array(z.object({ n: z.number().int(), category: z.string().nullable() })) });

/** The model's answer as each group's suggestion, by its place in the list (from 0); groups it left out, or gave no key of the list, have none. */
export function parseSuggestions(text: string, count: number): Map<number, ExpenseSort> {
  const found = new Map<number, ExpenseSort>();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return found;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.slice(start, end + 1));
  } catch {
    return found;
  }
  const answer = ANSWER.safeParse(parsed);
  if (!answer.success) return found;
  for (const a of answer.data.answers) {
    if (a.n < 1 || a.n > count || !isExpenseSort(a.category) || found.has(a.n - 1)) continue;
    found.set(a.n - 1, a.category);
  }
  return found;
}
