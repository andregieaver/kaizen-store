/**
 * The TV board page's words in both languages (D1014, in step 0.7's shape). Server code reads them as TV_BOARD_WORDS[lang]. Never import
 * this from a "use client" file: it holds both languages.
 */
import type { AdminLang } from "../admin-lang";
import { tvBoardEn, type TvBoardMessages } from "../admin-messages/tv-board.en";
import { tvBoardNb } from "../admin-messages/tv-board.nb";

export const TV_BOARD_WORDS: Record<AdminLang, TvBoardMessages> = { en: tvBoardEn, nb: tvBoardNb };
