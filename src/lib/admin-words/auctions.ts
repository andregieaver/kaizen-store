/**
 * The auctions screen's words in both languages (D1062). Server code reads them as AUCTIONS_WORDS[lang]. Never import this from a
 * "use client" file: it holds both languages.
 */
import type { AdminLang } from "../admin-lang";
import { auctionsEn, type AuctionsMessages } from "../admin-messages/auctions.en";
import { auctionsNb } from "../admin-messages/auctions.nb";

export const AUCTIONS_WORDS: Record<AdminLang, AuctionsMessages> = { en: auctionsEn, nb: auctionsNb };
