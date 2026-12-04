/**
 * A button's *Discount* words (D932) in both languages: `claimChoicesAction()` answers them with the store's codes. Never import this from
 * a "use client" file: it holds both languages.
 */
import type { AdminLang } from "../admin-lang";
import { claimCodeEn, type ClaimCodeMessages } from "../admin-messages/claim-code.en";
import { claimCodeNb } from "../admin-messages/claim-code.nb";

export const CLAIM_CODE_WORDS: Record<AdminLang, ClaimCodeMessages> = { en: claimCodeEn, nb: claimCodeNb };
