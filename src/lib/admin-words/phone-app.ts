/**
 * The phone app's and the installed admin's words in both languages (D919, D920). Server code reads them as PHONE_APP_WORDS[lang] on Your
 * account and hands the cards their strings. Never import this from a "use client" file: it holds both languages.
 */
import type { AdminLang } from "../admin-lang";
import { phoneAppEn, type PhoneAppMessages } from "../admin-messages/phone-app.en";
import { phoneAppNb } from "../admin-messages/phone-app.nb";

export const PHONE_APP_WORDS: Record<AdminLang, PhoneAppMessages> = { en: phoneAppEn, nb: phoneAppNb };
