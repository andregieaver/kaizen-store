/**
 * What a buyer reads about digital goods without a file (D1073), which the store delivers itself: on the order's page, in My account and in
 * the confirmation. Hand-written in the storefront's languages.
 */

const TEXT = {
  en: "The store delivers this to you directly, not as a download here. Contact the store if you wonder how.",
  nb: "Butikken leverer dette direkte til deg, ikke som en nedlasting her. Kontakt butikken hvis du lurer på hvordan.",
  sv: "Butiken levererar detta direkt till dig, inte som en nedladdning här. Kontakta butiken om du undrar hur.",
  da: "Butikken leverer dette direkte til dig, ikke som en download her. Kontakt butikken, hvis du er i tvivl om hvordan.",
};

/** The sentence in a page's or an order's language; another language reads English. */
export const deliveredByStore = (lang: string): string => TEXT[lang as keyof typeof TEXT] ?? TEXT.en;

/** What staff read on such an order in the admin, in the admin's languages. */
export const DELIVER_YOURSELF = {
  en: "{products}: no file to download, so deliver it to the customer yourself.",
  nb: "{products}: ingen fil å laste ned, så lever det til kunden selv.",
};
