/**
 * The words of the AI manager's answer pictures in both languages (D1012): handed to the chat beside its own (`assistantAnswer`), with its
 * start call and on its full page, never with every screen.
 */
import type { AdminLang } from "../admin-lang";
import { answerEn, type AnswerMessages } from "../admin-messages/answer.en";
import { answerNb } from "../admin-messages/answer.nb";

export const ANSWER_WORDS: Record<AdminLang, AnswerMessages> = { en: answerEn, nb: answerNb };
