/**
 * The expenses area's words in both languages (D953, in bloat review step 0.7's shape). Server code reads them as EXPENSES_WORDS[lang].
 * Never import this from a "use client" file: it holds both languages.
 */
import type { AdminLang } from "../admin-lang";
import { expensesEn, type ExpensesMessages } from "../admin-messages/expenses.en";
import { expensesNb } from "../admin-messages/expenses.nb";

export const EXPENSES_WORDS: Record<AdminLang, ExpensesMessages> = { en: expensesEn, nb: expensesNb };
