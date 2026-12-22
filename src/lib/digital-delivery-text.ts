/**
 * What a buyer reads about digital goods without a file (D1073), which the store delivers itself: the consent and the right of withdrawal
 * before buying (D1075), then on the order's page, in My account and in the confirmation. Hand-written in the storefront's languages.
 */

/** The tick at checkout, approved by the owner on 22 December 2026: the right ends when delivery begins, not when the order is paid (CRD Art. 16(m)). */
const CONSENT = {
  en: "I agree that the store delivers the digital content before the 14-day withdrawal period ends, and understand that I lose the right of withdrawal once delivery has begun.",
  nb: "Jeg samtykker i at butikken leverer det digitale innholdet før angrefristen på 14 dager er ute, og forstår at angreretten faller bort når leveringen har begynt.",
  sv: "Jag samtycker till att butiken levererar det digitala innehållet innan ångerfristen på 14 dagar har löpt ut, och förstår att ångerrätten upphör när leveransen har påbörjats.",
  da: "Jeg giver samtykke til, at butikken leverer det digitale indhold, inden fortrydelsesfristen på 14 dage er udløbet, og er indforstået med, at fortrydelsesretten bortfalder, når leveringen er begyndt.",
};

/** The product page's line on the right of withdrawal, approved with it. */
const WITHDRAWAL = {
  en: "The right of withdrawal ends once delivery has begun, if you agreed to delivery before the withdrawal period ends.",
  nb: "Angreretten faller bort når leveringen har begynt, hvis du har samtykket til levering før angrefristen er ute.",
  sv: "Ångerrätten upphör när leveransen har påbörjats, om du har samtyckt till leverans innan ångerfristen har löpt ut.",
  da: "Fortrydelsesretten bortfalder, når leveringen er begyndt, hvis du har givet samtykke til levering, inden fortrydelsesfristen er udløbet.",
};

const TEXT = {
  en: "The store delivers this to you directly, not as a download here. Contact the store if you wonder how.",
  nb: "Butikken leverer dette direkte til deg, ikke som en nedlasting her. Kontakt butikken hvis du lurer på hvordan.",
  sv: "Butiken levererar detta direkt till dig, inte som en nedladdning här. Kontakta butiken om du undrar hur.",
  da: "Butikken leverer dette direkte til dig, ikke som en download her. Kontakt butikken, hvis du er i tvivl om hvordan.",
};

const DELIVERED = {
  en: "Delivered by the store on {day}",
  nb: "Levert av butikken {day}",
  sv: "Levererat av butiken {day}",
  da: "Leveret af butikken {day}",
};

/** The sentence in a page's or an order's language; another language reads English. */
const said = (words: typeof TEXT, lang: string): string => words[lang as keyof typeof TEXT] ?? words.en;

export const deliveredByStore = (lang: string): string => said(TEXT, lang);
/** With the day in the store's time zone, written as the market writes it. */
export const deliveredOn = (lang: string, at: string, locale: string, timeZone: string): string =>
  said(DELIVERED, lang).replace("{day}", new Date(at).toLocaleDateString(locale, { dateStyle: "long", timeZone }));
export const storeDeliversConsent = (lang: string): string => said(CONSENT, lang);

/** Two sentences beside one tick when a basket or a product has both: `other` is what its downloads or passes ask, null when it has none. */
export const withStoreDelivers = (other: string | null, lang: string): string => [other, storeDeliversConsent(lang)].filter(Boolean).join(" ");
export const storeDeliversWithdrawal = (other: string | null, lang: string): string => [other, said(WITHDRAWAL, lang)].filter(Boolean).join(" ");
