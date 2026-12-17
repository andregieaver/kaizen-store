/**
 * The words of bringing in Tripletex's invoices (D494, D1044) in both languages, in the shape of bloat review step 0.7. Server code reads
 * them as TRIPLETEX_INVOICES_WORDS[lang]. Never import this from a "use client" file: it holds both languages.
 */
import type { AdminLang } from "../admin-lang";
import { tripletexInvoicesEn, type TripletexInvoicesMessages } from "../admin-messages/tripletex-invoices.en";
import { tripletexInvoicesNb } from "../admin-messages/tripletex-invoices.nb";

export const TRIPLETEX_INVOICES_WORDS: Record<AdminLang, TripletexInvoicesMessages> = { en: tripletexInvoicesEn, nb: tripletexInvoicesNb };
